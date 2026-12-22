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
    def test_live_retest_compares_the_same_case_without_replacing_the_baseline(self):
        from subprocess import CompletedProcess
        with TemporaryDirectory() as d:
            root = Path(d)
            receipt = root / "sample.result"
            receipt.write_text("sample\t1\tDONE_ITEMS\n")
            (root / "sample.json").write_text(json.dumps({"results": 3, "siteBudget": 3}))

            def execute(args, **kwargs):
                self.assertIn("--id=sample", args)
                self.assertIn("--site-budget=3", args)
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
