import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock
import time
import unittest

from batch import EngineGate, campaign_status, current_result, interleave_categories, main, run_case
from live_retest import live_retest
from select_failures import select
from unittest.mock import patch


class BatchTest(unittest.TestCase):
    def test_deferred_attempts_survive_a_database_stop_and_retry_startup_failure(self):
        from batch import fix_checkpoint, save
        from subprocess import CompletedProcess
        with TemporaryDirectory() as d:
            root = Path(d)
            cases = {i: {"id": i, "request": i} for i in ("attempt", "investigation")}
            for ident in cases:
                (root / f"{ident}.result").write_text(f"{ident}\t1\tPREPARE\n")
                (root / f"{ident}.log").write_text(f'━━ {ident}: "{ident}"\n')
            calls = []

            def execute(args, **kwargs):
                calls.append(args[0])
                if args[0] == "fixer":
                    Path(kwargs["env"]["RAIDR_E2E_FIX_REPORT"]).write_text(json.dumps({
                        "status": "deferred", "summary": "Focused check inconclusive",
                        "attempted": ["attempt", "attempt"],
                        "deferred": ["attempt needs live evidence", "investigation needs a crawl"],
                    }))
                    return CompletedProcess(args, 0)
                self.assertIn("--id=attempt", args)
                if len(calls) == 2:
                    return CompletedProcess(args, 4)
                if len(calls) == 3:
                    kwargs["stdout"].write("Test sign-in unavailable")
                    return CompletedProcess(args, 1)
                report = Path(next(a[9:] for a in args if a.startswith("--report=")))
                report.write_text('{"results":2}')
                return CompletedProcess(args, 0)

            with patch("batch.subprocess.run", side_effect=execute):
                with self.assertRaises(SystemExit) as stopped:
                    fix_checkpoint(root, cases, "fixer", 0, current_result, save, root)
                self.assertEqual(stopped.exception.code, 4)
                self.assertTrue((root / "fix-awaiting-retest.json").exists())
                self.assertFalse((root / "fix-checkpoint.json").exists())
                with patch("live_retest.EngineGate", return_value=EngineGate(root, 0.01, 0.02)):
                    fix_checkpoint(root, cases, "fixer", 0, current_result, save, root)
            self.assertEqual(calls, ["fixer", "bun", "bun", "bun"])
            self.assertFalse((root / "fix-awaiting-retest.json").exists())
            attempt = json.loads((root / "fix-last-attempt.json").read_text())
            self.assertEqual(attempt["retest"], ["attempt"])
            comparison, = json.loads(Path(attempt["liveComparison"]).read_text())
            self.assertTrue(comparison["after"]["passed"])

    def test_partial_fixer_report_keeps_unreviewed_failures_visible(self):
        from live_retest import finish_fix
        with TemporaryDirectory() as d:
            root = Path(d)
            review = root / "fix-pending.json"
            review.write_text(json.dumps({"groups": [{
                "category": "travel", "reason": "unsupported",
                "byLanguage": {"en": ["case-1", "case-10"], "es": ["case-2.es"]},
            }]}))
            report = root / "fix.json"
            report.write_text(json.dumps({"status": "deferred", "summary": "Needs evidence",
                                          "deferred": ["Awaiting a crawl for case-10, case-2.es."]}))
            finish_fix(review, report)
            saved = json.loads((root / "fix-last-attempt.json").read_text())
            self.assertEqual(saved["deferred"][1:], ["Still needs review (travel, unsupported): case-1"])

    def test_checkpoint_retests_all_affected_sites_and_matching_earlier_failures(self):
        from batch import fix_checkpoint, save
        from subprocess import CompletedProcess
        with TemporaryDirectory() as d:
            root = Path(d)
            failures = [f"site-{i}" for i in range(8)]
            controls = [f"pass-{i}" for i in range(6)]
            older = ["earlier", "stale", "passing"]
            cases = {}
            for i, ident in enumerate(older + failures + controls):
                lang = f"lang-{i % 6}"
                cases[ident] = {"id": ident, "request": ident, "lang": lang}
                outcome = "0\tDONE_ITEMS" if ident in controls + ["passing"] else "1\tPREPARE"
                receipt = root / f"{ident}.result"
                receipt.write_text(f"{ident}\t{outcome}\n")
                if ident in older:
                    os.utime(receipt, (1, 1))
                request = "old" if ident == "stale" else ident
                (root / f"{ident}.log").write_text(f'━━ {ident}: "{request}"\n')
                (root / f"{ident}.json").write_text(json.dumps({
                    "results": int(ident in controls), "siteBudget": 8 if ident == "earlier" else 3,
                }))
            source = root / "cases.json"
            source.write_text(json.dumps(list(cases.values())))

            def execute(args, **kwargs):
                if args[0] == "fixer":
                    review = json.loads(Path(args[1]).read_text())
                    group, = review["groups"]
                    self.assertCountEqual(sum(group["byLanguage"].values(), []), failures)
                    self.assertCountEqual(review["controls"], controls)
                    Path(kwargs["env"]["RAIDR_E2E_FIX_REPORT"]).write_text(json.dumps({
                        "status": "verified", "summary": "Shared fix", "deferred": [],
                        "attempted": failures[:5] + ["site-0"],
                        "retest": failures[4:] + older + ["site-0", "pass-0", "unknown"],
                    }))
                else:
                    ident = next(a[5:] for a in args if a.startswith("--id="))
                    self.assertIn("--api=http://test", args)
                    self.assertIn("--site-budget=8" if ident == "earlier" else "--site-budget=5", args)
                    report = Path(next(a[9:] for a in args if a.startswith("--report=")))
                    report.write_text("{" if ident == "site-2" else '{"results":1}')
                return CompletedProcess(args, 0)

            with patch.dict(os.environ, {"E2E_SCENARIOS": str(source)}), \
                    patch("batch.subprocess.run", side_effect=execute):
                fix_checkpoint(root, cases, "fixer", 1000000000, current_result, save, root, "http://test")
            attempt = json.loads((root / "fix-last-attempt.json").read_text())
            comparisons = json.loads(Path(attempt["liveComparison"]).read_text())
            self.assertCountEqual([r["id"] for r in comparisons if r["control"]], controls)
            self.assertCountEqual([r["id"] for r in comparisons if not r["control"]], failures + ["earlier"])
            for ident in ("stale", "unknown", "site-2"):
                self.assertTrue(any(ident in item for item in attempt["deferred"]))

    def test_live_retest_compares_the_same_case_without_replacing_the_baseline(self):
        from subprocess import CompletedProcess
        with TemporaryDirectory() as d:
            root = Path(d)
            receipt = root / "sample.result"
            receipt.write_text("sample\t1\tDONE_ITEMS\n")
            (root / "sample.json").write_text(json.dumps({"results": 3, "siteBudget": 3}))

            def execute(args, **kwargs):
                self.assertIn("--id=sample", args)
                self.assertIn("--site-budget=5", args)
                self.assertFalse(any(flag.startswith("--through=") for flag in args))
                report = Path(next(arg[9:] for arg in args if arg.startswith("--report=")))
                report.write_text(json.dumps({"results": 2, "failedChecks": []}))
                return CompletedProcess(args, 0)

            with patch("live_retest.subprocess.run", side_effect=execute):
                results = live_retest(root, root / "retest", ["sample"], [], "http://example")
            self.assertFalse(results[0]["before"]["passed"])
            self.assertTrue(results[0]["after"]["passed"])
            self.assertEqual(receipt.read_text(), "sample\t1\tDONE_ITEMS\n")

    def test_checkpoint_separates_empty_runs_with_only_successful_http_calls(self):
        from checkpoint import failure_kind

        record = dict(outcome="RUN_ZERO", stage="run", results=0, callStatuses={"200": 2, "206": 1})
        self.assertEqual(failure_kind(record), "zero results with only HTTP 2xx calls")
        self.assertEqual(record["outcome"], "RUN_ZERO")
        for calls in ({}, {"200": 0}, {"200": 1, "404": 1}, {"error": 1}):
            self.assertEqual(failure_kind(dict(record, callStatuses=calls)), "RUN_ZERO")

    def test_checkpoint_groups_only_exclusively_forbidden_calls(self):
        from checkpoint import failure_kind

        for outcome in ("RUN_ALLFAIL", "OTHER"):
            record = dict(outcome=outcome, stage="run", results=0, callStatuses={"403": 2})
            self.assertEqual(failure_kind(record), "all recorded calls returned HTTP 403")
            self.assertEqual(record["outcome"], outcome)
            for calls in ({}, {"403": 0}, {"403": 1, "400": 4}):
                self.assertEqual(failure_kind(dict(record, callStatuses=calls)), outcome)

    def test_interleaving_preserves_category_order_and_single_category_cases(self):
        ids = ["a1", "a2", "b1", "b2", "b3", "c1", "misc"]
        cases = {ident: {"category": ident[0]} for ident in ids if ident != "misc"}
        cases["misc"] = {}
        self.assertEqual(list(interleave_categories(ids, cases)),
                         ["a1", "b1", "c1", "misc", "a2", "b2", "b3"])

    def test_checkpoint_defers_unverified_findings_and_runs_remaining_waves(self):
        from subprocess import CompletedProcess
        with TemporaryDirectory() as d:
            root = Path(d)
            fixtures = root / "cases.json"
            fixtures.write_text(json.dumps([{"id": i, "request": i} for i in ("old", "next", "later")]))
            (root / "old.result").write_text("old\t1\tPREPARE\n")
            (root / "old.log").write_text('━━ old: "old"\n')
            manifests = []
            calls = []

            def execute(args, **kwargs):
                if args[0] == str(Path(sys.executable).resolve()):
                    manifests.append(json.loads(Path(args[1]).read_text()))
                    (root / "fix-last-attempt.json").write_text(json.dumps({
                        "status": "verified", "summary": "One check passed",
                        "deferred": ["old needs a live Run"],
                    }))
                    return CompletedProcess(args, 0)
                ident = next(a[5:] for a in args if a.startswith("--id="))
                calls.append(ident)
                kwargs["stdout"].write(f'━━ {ident}: "{ident}"\n')
                report = Path(next(a[9:] for a in args if a.startswith("--report=")))
                report.write_text('{"stage":"done","results":1}')
                return CompletedProcess(args, 0)

            argv = ["batch.py", "--results", d, "--wave-size", "1",
                    "--fix-command", sys.executable]
            with patch("sys.argv", argv), patch.dict(os.environ, {"E2E_SCENARIOS": str(fixtures), "FORCE": ""}), \
                    patch("batch.subprocess.run", side_effect=execute):
                main()
                main()
            self.assertEqual(calls, ["next", "later"])
            self.assertEqual(len(manifests), 1)
            self.assertEqual(manifests[0]["receipts"], ["next", "old"])
            self.assertEqual(manifests[0]["controls"], ["next"])
            self.assertFalse((root / "fix-pending.json").exists())
            deferred, = (root / "fix-deferred").glob("*.json")
            record = json.loads(deferred.read_text())
            self.assertEqual(record["deferred"], ["old needs a live Run"])
            self.assertEqual(record["status"], "verified")
            self.assertEqual(record["review"], manifests[0])
            self.assertEqual(json.loads((root / "fix-checkpoint.json").read_text())["receipts"], 1)

    def test_checkpoint_recovers_a_paused_review_without_rerunning_the_fixer(self):
        from batch import fix_checkpoint, save
        with TemporaryDirectory() as d:
            root = Path(d)
            (root / "fix-pending.json").write_text(json.dumps({"throughNs": 100, "receipts": ["case"]}))
            (root / "fix-last-attempt.json").write_text(json.dumps({
                "status": "blocked", "summary": "Requires a live retest",
            }))
            with patch("batch.subprocess.run") as run:
                fix_checkpoint(root, {}, Path(sys.executable), 0, current_result, save, root)
                run.assert_not_called()
            self.assertFalse((root / "fix-pending.json").exists())
            deferred = json.loads((root / "fix-deferred" / "100.json").read_text())
            self.assertEqual(deferred["deferred"], ["Requires a live retest"])

    def test_database_error_stops_dispatch_without_recording_a_result(self):
        from subprocess import CompletedProcess
        with TemporaryDirectory() as d:
            root = Path(d)
            fixtures = root / "cases.json"
            fixtures.write_text('[{"id":"first","request":"first"},{"id":"second","request":"second"}]')
            argv = ["batch.py", "--results", str(root)]
            calls = []

            def run(args, **kwargs):
                calls.append(next(a[5:] for a in args if a.startswith("--id=")))
                return CompletedProcess(args, 4)

            with patch("sys.argv", argv), patch.dict(os.environ, {"E2E_SCENARIOS": str(fixtures), "P": "1"}), \
                    patch("batch.subprocess.run", side_effect=run), self.assertRaises(SystemExit) as stopped:
                main()
            self.assertEqual(stopped.exception.code, 4)
            self.assertEqual(calls, ["first"])
            self.assertFalse((root / "first.result").exists())

    def test_campaign_status_keeps_unscored_cases_pending_and_splits_languages(self):
        with TemporaryDirectory() as d:
            directory = Path(d)
            cases = [{"id": ident, "lang": lang, "request": ident} for ident, lang in
                     [("answered", "es"), ("outage", "es"), ("empty", "ja")]]
            for ident, code, outcome in [("answered", 0, "DONE_ITEMS"),
                                         ("outage", 3, "INFRA"), ("empty", 0, "RUN_ZERO")]:
                (directory / (ident + ".result")).write_text(f"{ident}\t{code}\t{outcome}\n")
                (directory / (ident + ".log")).write_text(f'━━ {ident}: "{ident}"\n')
            status = campaign_status(directory, cases)
            self.assertEqual(status["total"], {
                "total": 3, "pending": 1, "recorded": 2,
                "DONE_ITEMS": 1, "RUN_ZERO": 1, "answeredWithPassingChecks": 1,
            })
            self.assertEqual(status["languages"]["es"]["pending"], 1)
            self.assertEqual(status["languages"]["ja"]["RUN_ZERO"], 1)

    def test_partial_batch_keeps_its_receipts_out_of_full_campaign(self):
        from subprocess import CompletedProcess
        with TemporaryDirectory() as d:
            root = Path(d)
            fixtures = root / "cases.json"
            fixtures.write_text('[{"id":"sample","request":"local museums"}]')
            argv = ["batch.py", "--results", str(root), "--through", "intent",
                    "--site-budget", "8"]

            def run(args, **kwargs):
                self.assertIn("--through=intent", args)
                self.assertIn("--site-budget=8", args)
                self.assertFalse(any(a.startswith("--reuse-plan=") for a in args))
                kwargs["stdout"].write('━━ sample: "local museums"\n')
                report = Path(next(a[9:] for a in args if a.startswith("--report=")))
                report.write_text('{"stage":"partial","through":"intent"}')
                return CompletedProcess(args, 0)

            with patch("sys.argv", argv), patch.dict(os.environ, {"E2E_SCENARIOS": str(fixtures)}), \
                    patch("batch.subprocess.run", side_effect=run):
                main()
            self.assertFalse((root / "sample.result").exists())
            self.assertEqual((root / "through-intent" / "sample.result").read_text(),
                             "sample\t0\tSTAGE_PASS\n")

    def test_fix_selection_uses_current_product_failures_and_spreads_locales(self):
        with TemporaryDirectory() as d:
            directory = Path(d)
            cases = []
            for ident, lang, code, prompt in [
                ("one", "en", 1, "now"), ("two", "en", 1, "now"),
                ("outage", "ja", 3, "now"), ("stale", "ja", 1, "old"),
                ("three", "ja", 1, "now"),
            ]:
                cases.append({"id": ident, "lang": lang, "request": "now"})
                (directory / (ident + ".result")).write_text(f"{ident}\t{code}\tPREPARE\n")
                (directory / (ident + ".log")).write_text(f'━━ {ident}: "{prompt}"\n  ✗ required field\n')
            ids = select(cases, directory, "required field", "PREPARE", None, None, 2)
            self.assertEqual(list(ids), ["one", "three"])
            self.assertEqual(list(select(cases, directory, "required field", "PREPARE", None, None)),
                             ["one", "three", "two"])

    def test_replay_file_retries_startup_failure_and_skips_completed_ids_on_resume(self):
        from subprocess import CompletedProcess
        with TemporaryDirectory() as d:
            root = Path(d)
            fixtures = root / "cases.json"
            fixtures.write_text(json.dumps([{"id": i, "request": i} for i in ("blocked", "unrelated")]))
            manifest = root / "retry.ids"
            manifest.write_text("blocked\n")
            calls = []

            def execute(cmd, **kwargs):
                ident = next(a[5:] for a in cmd if a.startswith("--id="))
                calls.append(ident)
                if len(calls) == 1:
                    kwargs["stdout"].write("Test sign-in unavailable")
                    return CompletedProcess(cmd, 1)
                report = Path(next(a[9:] for a in cmd if a.startswith("--report=")))
                report.write_text(json.dumps({"id": ident, "stage": "done", "results": 1}))
                kwargs["stdout"].write(f'━━ {ident}: "{ident}"\nAll checks passed\n')
                return CompletedProcess(cmd, 0)

            status_file = root / "status.json"
            argv = ["batch.py", "--results", str(root), "--ids-file", str(manifest),
                    "--wave-size", "1", "--status-file", str(status_file)]
            with patch("sys.argv", argv), patch.dict(os.environ, {"E2E_SCENARIOS": str(fixtures), "FORCE": ""}), \
                    patch("batch.EngineGate", return_value=EngineGate(root, 0.01, 0.02)), \
                    patch("batch.subprocess.run", side_effect=execute):
                main()
                main()
                manifest.write_text("")
                with self.assertRaises(SystemExit):
                    main()
            self.assertEqual(calls, ["blocked", "blocked"])
            self.assertFalse((root / "unrelated.result").exists())
            self.assertEqual(json.loads(status_file.read_text())["total"]["pending"], 1)

    def test_workers_share_one_probe_after_a_restart(self):
        with TemporaryDirectory() as d:
            directory = Path(d)
            EngineGate(directory).postpone("yesterday", 0)
            lock = Lock()
            attempts = 0
            active = 0
            overlapped_during_outage = False

            def attempt():
                nonlocal attempts, active, overlapped_during_outage
                with lock:
                    attempts += 1
                    number = attempts
                    active += 1
                    if number <= 3 and active != 1:
                        overlapped_during_outage = True
                time.sleep(0.01)
                with lock:
                    active -= 1
                return number < 3

            def worker(i):
                EngineGate(directory, 0.01, 0.04).run(str(i), attempt)

            with ThreadPoolExecutor(max_workers=4) as pool:
                list(pool.map(worker, range(4)))
            self.assertEqual(attempts, 6)  # four completed, two failed probes
            self.assertFalse(overlapped_during_outage)
            self.assertFalse((directory / "engine-outage.json").exists())

    def test_retries_outage_without_replacing_existing_evidence(self):
        with TemporaryDirectory() as d:
            directory = Path(d)
            case = {"id": "example", "request": "current"}
            receipt = directory / "example.result"
            log = directory / "example.log"
            receipt.write_text("example\t3\tOTHER\n")
            log.write_text('━━ example: "current"\n')
            self.assertFalse(current_result(directory, case))
            receipt.write_text("example\t0\tDONE_ITEMS\n")
            log.write_text('━━ example: "old"\n')
            self.assertFalse(current_result(directory, case))
            attempts = []

            def run(args, **kwargs):
                from subprocess import CompletedProcess
                attempts.append(args)
                self.assertIn("old", log.read_text())
                self.assertIn("DONE_ITEMS", receipt.read_text())
                if len(attempts) == 1:
                    kwargs["stdout"].write("engine process exited")
                    return CompletedProcess(args, 3)
                kwargs["stdout"].write('━━ example: "current"\n')
                report = Path(next(a[9:] for a in args if a.startswith("--report=")))
                report.write_text(json.dumps({"results": 0, "stage": "run",
                                              "stageDetail": "sites ran but returned 0 items"}))
                plan = Path(next(a.removeprefix("--reuse-plan=") for a in args if a.startswith("--reuse-plan=")))
                plan.write_text('{"kind":"raidr-e2e-plan-v1"}')
                return CompletedProcess(args, 0)

            with patch("batch.subprocess.run", side_effect=run):
                run_case(directory, case, "http://example", False, EngineGate(directory, 0.01, 0.02))
                run_case(directory, case, "http://example", False, EngineGate(directory))
            self.assertEqual(len(attempts), 2)
            self.assertEqual(receipt.read_text(), "example\t0\tRUN_ZERO\n")
            self.assertTrue((directory / "example.plan.json").is_file())
            self.assertEqual(json.loads((directory / "example.json").read_text()), {
                "id": "example", "exitCode": 0, "outcome": "RUN_ZERO", "results": 0,
                "stage": "run", "stageDetail": "sites ran but returned 0 items",
            })
            self.assertTrue(current_result(directory, case))
            self.assertIn("engine process exited", (directory / "example.infra.log").read_text())
