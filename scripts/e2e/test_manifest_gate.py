from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import CompletedProcess
import unittest
from unittest.mock import patch

from live_retest import live_retest
from manifest_gate import eligible, publication, held_cases, zero_runs, planned_sites
from round2 import load, write


class ManifestGateTest(unittest.TestCase):
    def test_mixed_batch_holds_only_true_empty_runs_and_suppresses_orphan_controls(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            for ident, outcome in dict(empty="RUN_ZERO", site="RUN_ALLFAIL", form="PREPARE",
                                       checks="DONE_ITEMS", control="DONE_ITEMS").items():
                (root / (ident + ".result")).write_text(f"{ident}\t1\t{outcome}\n")
            calls = []
            def run(args, **kwargs):
                calls.append(next(a[5:] for a in args if a.startswith("--id=")))
                write(Path(next(a[9:] for a in args if a.startswith("--report="))), {"results": 1})
                return CompletedProcess(args, 0)
            with patch("live_retest.subprocess.run", side_effect=run):
                live_retest(root, root/"a", ["empty", "site", "form", "checks"], ["control"], "local")
                self.assertCountEqual(calls, ["form", "site", "checks", "control"])
                calls.clear()
                live_retest(root, root/"b", ["empty"], ["control"], "local")
                self.assertEqual(calls, [])
                self.assertEqual(load(root/"b/manifest-hold.json")["waitingForManifest"], ["empty"])

    def test_latest_comparable_score_overrides_receipt_and_invalidates_old_release(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root/"z.result").write_text("z\t0\tDONE_ITEMS\n")
            (root/"z.log").write_text('━━ z: "query"\n')
            case = dict(id="z", lang="fr", request="query")
            write(root/"cases.json", [case])
            p = root/"retest"
            p.mkdir()
            write(p/"z.json", dict(case, stage="run", results=0, stageDetail="sites ran but returned 0 items"))
            write(p/"comparison.json", [dict(id="z", after=dict(results=0, passed=False))])
            with patch("manifest_gate.BASELINE", root), patch("manifest_gate.IMPROVEMENTS", root), \
                    patch("manifest_gate.FIRST", root/"cases"), \
                    patch("manifest_gate.round1_comparisons", return_value=[p/"comparison.json"]):
                self.assertEqual(held_cases(root, {"z"}), {"z"})
                write(root/"manifest-ready.json", {"z": {"stamp": (p/"z.json").stat().st_mtime_ns}})
                self.assertFalse(held_cases(root, {"z"}))
                write(p/"z.json", dict(case, stage="run", results=0, stageDetail="sites ran but returned 0 items"))
                self.assertEqual(held_cases(root, {"z"}), {"z"})
                write(p/"z.json", dict(case, stage="prepare", results=0))
                self.assertFalse(held_cases(root, {"z"}))

    def test_require_fresh_active_manifest_for_exact_planned_case(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp)/"plan"
            write(path, dict(jobs=[dict(origin="https://www.shop.test", cases=["a.de"])]))
            zero = dict(stamp=1000000000, ran=["old.test"], candidates=[])
            zeros = {"a.de": zero, "a.es": zero}
            sites = planned_sites([path], set(zeros))
            row = dict(tool_count=1, api_host="api.shop.test", updated_at="2026-12-23T10:00:00Z",
                       created_at="2026-12-23T10:00:00Z",
                       source=dict(capturedAt="2026-12-23T09:59:00Z", bundleName="raidr-www.shop.test-20261223-0959.zip"))
            def ready(r):
                item = publication(r)
                return eligible(zeros, sites, {"api.shop.test":item} if item else {}, [])
            self.assertEqual(list(ready(row)), ["a.de"])
            for change in [dict(status="deleted"), dict(tool_count=0), dict(api_host="analytics.test"),
                           dict(api_host="analytics.shop.test"),
                           dict(created_at="2026-01-01T00:00:00Z"), dict(source={})]:
                self.assertFalse(ready(dict(row, **change)))
            zero["stamp"] = 1900000000000000000
            self.assertFalse(ready(row))

    def test_correction_requires_matching_publication_and_failed_call(self):
        with TemporaryDirectory() as tmp:
            log = Path(tmp)/"x.log"
            log.write_text("    calls: shop.test/search→200")
            zeros = {"x":dict(stamp=1000000000, ran=["shop.test"], log=str(log))}
            pub = {"shop.test":dict(host="shop.test", published=5)}
            fix = dict(id="x", host="shop.test", tool="search", cause="wrong query field",
                       correction="use q", updated_at="1970-01-01T00:00:05Z")
            self.assertEqual(list(eligible(zeros, {}, pub, [fix])), ["x"])
            for change in [dict(tool="other"), dict(cause=""), dict(host="other.test"),
                           dict(updated_at="1970-01-01T00:00:04Z")]:
                self.assertFalse(eligible(zeros, {}, pub, [dict(fix, **change)]))

    def test_publication_job_runs_once_per_case_and_published_version(self):
        from round1_pipeline import RetestPipeline
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            cases = {"a": dict(id="a", request="query", lang="ja")}
            proof = dict(stamp=1, reason="new site", published=20)
            pipeline = RetestPipeline(root, cases)
            try:
                with patch("round1_pipeline.subprocess.run"), \
                     patch("round1_pipeline.live_retest", return_value=[]) as run:
                    pipeline.published(root, {"a": proof})
                    pipeline.drain()
                    pipeline.published(root, {"a": proof})
                    pipeline.drain()
                    run.assert_called_once()
                    pipeline.published(root, {"a": dict(proof, stamp=21, published=25)})
                    pipeline.drain()
                    self.assertEqual(run.call_count, 2)
            finally:
                pipeline.close()

    def test_empty_cases_stay_pending_while_other_failures_run(self):
        from improve_round1 import improve
        from round1_pipeline import RetestPipeline
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            out = root/"out"
            out.mkdir()
            cases = {i: dict(id=i, category="news", lang="fr") for i in "abcde"}
            latest = {i: (1, False, "receipt") for i in cases}
            for i, stage in zip(cases, ["PREPARE", "RUN_ZERO", "RUN_ALLFAIL", "DONE_ITEMS", "OTHER"]):
                (root/f"{i}.result").write_text(f"{i}\t1\t{stage}\n")
            pipeline = RetestPipeline(out, cases)
            try:
                with patch("improve_round1.BASELINE", root), patch("improve_round1.IMPROVEMENTS", out), \
                     patch("improve_round1.latest_results", return_value=latest), \
                     patch("improve_round1.round1_comparisons", return_value=[]), \
                     patch("improve_round1.fix_checkpoint", side_effect=InterruptedError) as fixer:
                    with self.assertRaises(InterruptedError):
                        improve(cases, continuous=True, pipeline=pipeline)
                    self.assertCountEqual(fixer.call_args.kwargs["review"]["receipts"], list("acde"))
                    self.assertEqual(load(out/"manifest-wait.json"), {"b":1})
                    self.assertEqual(load(out/"status.json")["waitingForManifest"],1)
            finally:
                pipeline.close()
