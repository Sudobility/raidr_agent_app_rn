import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from round1_focus import control_candidates, focus, prior_blockers, rank_groups, signals
from round2 import write


class FocusTest(unittest.TestCase):
    def test_previous_blockers_select_latest_specific_reason_for_each_current_id(self):
        with TemporaryDirectory() as tmp:
            p = Path(tmp)
            backlog = p / "fix-deferred"
            backlog.mkdir()
            write(backlog / "9.json", dict(deferred=["x.fr, y.es, old.ru — verify provider coverage"]))
            write(backlog / "10.json", dict(deferred=["Still needs review: x.fr", "Bad URL for y.es."]))
            write(backlog / "11.json", dict(deferred=["x.fr — current checkpoint"]))
            result = prior_blockers(p, ["x.fr", "y.es", "new.de"], 11)
            self.assertEqual([(r["checkpoint"], r["ids"]) for r in result],
                             [("10", ["y.es"]), ("9", ["x.fr"])])

    def test_shared_failures_count_cases_not_retries_or_mentions(self):
        log = """    calls: map.example/place→error, map.example/place→error, other.example/find→200
        a result title: fake.example/find→404"""
        self.assertEqual(signals(log, "RUN_ZERO"), {
            ("map.example", "place", "error"), ("other.example", "find", "2xx without results")})
        self.assertEqual(signals(log, "DONE_ITEMS"), set())
        self.assertEqual(signals(log, "RUN_ALLFAIL"), {("map.example", "place", "error")})

    def test_controls_match_budget_language_and_prefer_same_category(self):
        with TemporaryDirectory() as tmp:
            p = Path(tmp)
            cases, latest = {}, {}
            for i, budget, cat, lang in [
                ("target", 3, "books", "en"), ("comparable", 3, "books", "en"),
                ("other", 3, "sports", "en"), ("legacy", None, "books", "en"),
                ("wider", 8, "books", "en"), ("wrong", 3, "books", "de"),
            ]:
                cases[i] = dict(id=i, request=i, category=cat, lang=lang, country="GB")
                latest[i] = (len(cases), i != "target", "receipt")
                write(p / f"{i}.json", dict(cases[i], siteBudget=budget, results=5))
                (p / f"{i}.result").write_text(f"{i}\t0\tDONE_ITEMS\n")
            controls = lambda: control_candidates(cases, latest, p, {"target"})
            self.assertEqual(controls(), ["comparable"])
            latest["comparable"] = (99, False, "retest")
            self.assertEqual(controls(), ["other"])
            (p / "other.result").write_text("other\t1\tDONE_ITEMS\n")
            self.assertEqual(controls(), [])

    def test_focus_includes_prior_waves_but_excludes_recoveries(self):
        with TemporaryDirectory() as tmp:
            p = Path(tmp)
            latest = {}
            for i in ["current", "earlier", "recovered"]:
                latest[i] = (1, i == "recovered", "receipt")
                (p / f"{i}.result").write_text(f"{i}\t1\tRUN_ALLFAIL\n")
                (p / f"{i}.log").write_text("✓ POST /prepare a, b, c, d (52 ms)\n calls: a/search→403, a/search→403\n")
            with patch("round1_focus.BASELINE", p), patch("improve_round1.BASELINE", p):
                data = focus({"receipts": ["current"]}, latest, {"earlier"})
            self.assertEqual(data["regressions"]["earlier"]["originalSites"], list("abcd"))
            entry, = data["shared"]
            self.assertEqual((entry["count"], entry["inReview"]), (2, 1))
            self.assertEqual(entry["ids"], ["current", "earlier"])

    def test_regression_identifies_dropped_result_providers_and_the_fresh_plan(self):
        with TemporaryDirectory() as tmp:
            p = Path(tmp)
            retest = p / "comparison"
            retest.mkdir()
            write(p / "case.json", dict(siteBudget=3, resultSites={"a": 2, "b": 1, "c": 0}))
            (p / "case.log").write_text("✓ POST /prepare a, b, c (12 ms)")
            write(retest / "case.json", dict(results=0, stage="run"))
            write(retest / "case.plan.json", {})
            (retest / "case.log").write_text("✓ POST /prepare d, b, e (13 ms)")
            latest = {"case": (2, False, str(retest / "comparison.json"))}
            with patch("round1_focus.BASELINE", p):
                data = focus({"receipts": []}, latest, {"case"})["regressions"]["case"]
            self.assertEqual(data["omittedResultSites"], ["a"])
            self.assertEqual(data["latestSites"], ["d", "b", "e"])
            self.assertEqual(data["latestPlan"], str(retest / "case.plan.json"))

    def test_priority_preserves_every_group_and_counts_overlapping_calls_once(self):
        groups = [dict(byLanguage={"en": [i]}) for i in ("isolated", "retries", "shared", "lost")]
        details = dict(regressions={"lost": {}}, shared=[
            dict(host="a", tool="places", status="error", inReview=1, ids=["retries", "b"]),
            dict(host="a", tool="places", status="403", inReview=1, ids=["retries", "b"]),
            dict(host="c", tool="items", status="404", inReview=1, ids=["shared", "d", "e"])])
        self.assertEqual(rank_groups(groups, details), list(reversed(groups)))

    def test_prepare_does_not_overwrite_pending_retest_jobs(self):
        from round1_focus import prepare
        from round2 import load
        with TemporaryDirectory() as tmp:
            directory = Path(tmp).resolve()
            baseline = directory / "campaign"
            baseline.mkdir()
            (directory / "reviews").mkdir()
            write(directory / "initial-passes.json", [])
            write(directory / "cases.json", [])
            pending = directory / "fix-pending.json"
            write(pending, dict(campaign=str(baseline), receipts=[], groups=[], throughNs=3))
            jobs = []
            for n in ("1", "2"):
                job = directory / "fix-retests" / n / "job.json"
                job.parent.mkdir(parents=True)
                write(job, dict(report=dict(summary=n), affected=[n], controls=[]))
                jobs.append((job, job.read_bytes()))
            with patch("round1_focus.IMPROVEMENTS", directory), \
                    patch("round1_focus.FIRST", directory / "cases"), \
                    patch("round1_focus.BASELINE", baseline), \
                    patch("round1_focus.round1_comparisons", return_value=[]):
                prepare(pending)
                prepare(pending)
            for path, content in jobs:
                self.assertEqual(path.read_bytes(), content)
            self.assertEqual(load(pending), load(directory / "reviews" / "3.json"))
            self.assertEqual([r["batch"] for r in load(directory / "focus.json")["pendingRetests"]], ["1","2"])

    def test_legacy_form_checks_and_later_language_checks_share_evidence(self):
        from round1_focus import blockers
        log = ('  ✗ the form needs nothing typed before Run — ["location","keyword"]\n'
               '  ✗ results are in fr — example\n      - [example] ✗ fake error\n')
        self.assertEqual(blockers("DONE_ITEMS", {}, log),
                         {"missing input: location", "missing input: keyword", "results are in"})
        self.assertEqual(blockers("OTHER", dict(failedChecks=["POST /intent (61 ms)"]), log),
                         {"/intent", "missing input: keyword", "missing input: location"})
        self.assertEqual(blockers("RUN_ZERO", {}, log), set())
        self.assertEqual(blockers("PREPARE", dict(formAsks=["category"], failedChecks=[
            "the form needs nothing typed before Run"]), log), {"missing input: category"})
