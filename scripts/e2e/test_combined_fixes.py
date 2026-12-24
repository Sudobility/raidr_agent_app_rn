from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

from improve_round1 import improve, repair_history
from live_retest import finish_fix, record_comparison
from round1_focus import call_group, control_candidates, failed_calls, rank_groups
from round1_pipeline import RetestPipeline
from round2 import load, write


class CombinedFixTest(unittest.TestCase):
    def test_diagnostics_use_final_tool_status_or_legacy_calls_without_inventing_causes(self):
        calls = failed_calls({}, "    calls: h/t→422, h/t→error, h/map→629\n  title: h/t→200")
        self.assertEqual([call_group(c) for c in calls],
                         ["inspect method, parameters and encoding", "no HTTP status", "HTTP 629"])
        row = dict(callDetails=[dict(apiHost="h", tool="t", status="error", httpStatus=200)])
        self.assertEqual(call_group(failed_calls(row, "calls: h/t→200")[0]), "2xx with failed tool")

    def test_all_targets_share_one_build_and_partial_results_stay_visible(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            cases = {i: dict(id=i, request=i, lang="en") for i in "abcde"}
            (root / "e.result").write_text("e\t0\tDONE_ITEMS\n")
            (root / "e.log").write_text('━━ e: "e"\n')
            write(root / "pending", dict(receipts=list("abcd"), throughNs=1, controls=[]))
            write(root / "agent", dict(status="deferred", summary="two fixes", deferred=[],
                 attempted=["a"], retest=["d"], fixes=[
                    dict(attempted=["a", "b", "b"]), dict(attempted=["b", "c", "e"])]))
            pipeline = RetestPipeline(root, cases)
            try:
                with patch("round1_pipeline.subprocess.run") as build:
                    finish_fix(root / "pending", root / "agent", "local", cases, enqueue=pipeline.enqueue)
                    build.assert_called_once()
                out = root / "fix-retests/1"
                job = load(out / "job.json")
                self.assertEqual(job["affected"], list("abced"))
                self.assertCountEqual([c["id"] for c in load(out / "scenarios.json")], cases.keys())
                results = [dict(id=i, after=dict(passed=i == "b", answered=i != "a")) for i in "abcd"]
                results.append(dict(id="e", after=None))
                record_comparison(job["report"], out, results)
                first, second = job["report"]["fixes"]
                self.assertEqual(first["outcome"], dict(targets=2, passed=1, answered=1, unscored=0))
                self.assertEqual(second["outcome"], dict(targets=3, passed=1, answered=2, unscored=1))
            finally:
                pipeline.close()

    def test_select_controls_for_real_provider_paths_and_pool_global_checks(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            cases, latest = {}, {}
            for i, lang, host in [("x","en","shop"), ("y","en","map"), ("z","de","shop"),
                                  ("a","en","shop"), ("b","en","map"), ("c","fr","map"),
                                  ("d","de","shop"), ("e","en","other")]:
                cases[i] = dict(id=i, request=i, lang=lang, category="books")
                latest[i] = (len(cases), i not in "xy", "receipt")
                write(root / f"{i}.json", dict(cases[i], siteBudget=3, results=5, ran=[host]))
                (root / f"{i}.result").write_text(f"{i}\t0\tDONE_ITEMS\n")
            fixes = [dict(attempted=["x"], hosts=["shop"], scope="global"),
                     dict(attempted=["y"], hosts=["map"], scope="targeted")]
            self.assertEqual(control_candidates(cases, latest, root, set("xy"), fixes), ["a","b"])
            broad = [dict(attempted=[i], hosts=[], scope="global") for i in "xy"]
            self.assertEqual(control_candidates(cases, latest, root, set("xy"), broad), ["c","d","e"])

    def test_shared_failures_across_categories_can_outrank_isolated_regression(self):
        groups = [dict(byLanguage={"en": ["lost"]}), dict(byLanguage={"fr": ["f"], "de": ["d"]})]
        details = dict(regressions={"lost": {}}, shared=[
            dict(host="shop", tool="items", status="400", inReview=2, ids=list("fdeab"))])
        self.assertEqual(rank_groups(groups, details), groups[::-1])

    def test_distinguish_attempts_from_controls_and_generic_deferrals(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            for stamp, affected in [(1, ["old"]), (2, ["a"]), (3, ["future"])]:
                job = root / f"fix-retests/{stamp}/job.json"
                job.parent.mkdir(parents=True)
                write(job, dict(affected=affected, controls=["control"]))
            (root / "fix-deferred").mkdir()
            write(root / "fix-deferred/2.json", dict(deferred=[
                "Still needs review (books, PREPARE): b", "c.zh-sg — provider requires login"]))
            prior, attempted, explained = repair_history(root, 1, 2)
            self.assertEqual(prior, {"old", "a"})
            self.assertEqual(attempted, {"a"})
            self.assertIn("c.zh-sg", explained)
            self.assertNotIn("b", explained)

    def test_continuous_pass_skips_inflight_targets_until_verification(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "reviews").mkdir()
            cases = {i: dict(id=i, category="books", lang="en") for i in "abc"}
            latest = {i: (3, i == "a", "receipt") for i in cases}
            for i in cases:
                (root / f"{i}.result").write_text(f"{i}\t1\tPREPARE\n")
            write(root / "initial-passes.json", [])
            write(root / "pass-state.json", dict(number=5, afterNs=1, best=3))
            write(root / "reviews/2.json", dict(throughNs=2, receipts=list("abc")))
            (root / "fix-deferred").mkdir()
            write(root / "fix-deferred/2.json", dict(deferred=["c needs a searchable catalog"]))
            write(root / "fix-checkpoint.json", dict(throughNs=2))
            job = root / "fix-retests/1/job.json"
            job.parent.mkdir(parents=True)
            write(job, dict(affected=["b"]))
            pipeline = Mock(futures={job: Mock()})
            pipeline.inflight.return_value = RetestPipeline.inflight(pipeline)
            with patch("improve_round1.BASELINE", root), patch("improve_round1.IMPROVEMENTS", root), \
                    patch("improve_round1.latest_results", return_value=latest), \
                    patch("improve_round1.round1_comparisons", return_value=[]), \
                    patch("improve_round1.fix_checkpoint", side_effect=InterruptedError) as checkpoint:
                with self.assertRaises(InterruptedError):
                    improve(cases, continuous=True, pipeline=pipeline)
                self.assertEqual(checkpoint.call_args.kwargs["review"]["receipts"], ["c"])
                self.assertEqual(load(root / "status.json")["passNumber"], 6)
                pipeline.drain.assert_not_called()
                pipeline.wait_next.assert_not_called()

    def test_follow_up_omissions_once_before_advancing(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "reviews").mkdir()
            (root / "fix-deferred").mkdir()
            cases = {i: dict(id=i, category="books", lang="en") for i in "abcd"}
            latest = {i: (1, i == "a", "receipt") for i in cases}
            for i in cases:
                (root / f"{i}.result").write_text(f"{i}\t1\tPREPARE\n")
            write(root / "initial-passes.json", ["a"])
            write(root / "reviews/2.json", dict(throughNs=2, receipts=list("abcd")))
            write(root / "fix-checkpoint.json", dict(throughNs=2))
            write(root / "fix-deferred/2.json", dict(deferred=["c needs login", "Still needs review: d"]))
            job = root / "fix-retests/2/job.json"
            job.parent.mkdir(parents=True)
            write(job, dict(affected=["b"]))
            pipeline = Mock(futures={job: Mock()})
            pipeline.inflight.return_value = {"b"}
            waves = []

            def record(*args, review, **kwargs):
                waves.append(review)
                if len(waves) > 1:
                    raise InterruptedError
                write(root / "fix-checkpoint.json", dict(throughNs=review["throughNs"]))

            with patch("improve_round1.BASELINE", root), patch("improve_round1.IMPROVEMENTS", root), \
                    patch("improve_round1.latest_results", return_value=latest), \
                    patch("improve_round1.round1_comparisons", return_value=[]), \
                    patch("improve_round1.fix_checkpoint", side_effect=record):
                with self.assertRaises(InterruptedError):
                    improve(cases, continuous=True, pipeline=pipeline)
            self.assertTrue(waves[0]["followUp"])
            self.assertEqual(waves[0]["receipts"], ["d"])
            self.assertCountEqual(waves[1]["receipts"], ["c", "d"])
            self.assertNotIn("followUp", waves[1])
