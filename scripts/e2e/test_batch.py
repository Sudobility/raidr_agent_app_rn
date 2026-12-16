import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock
import time
import unittest

from batch import EngineGate, current_result, main, run_case
from select_failures import select
from unittest.mock import patch


class BatchTest(unittest.TestCase):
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

            argv = ["batch.py", "--results", str(root), "--ids-file", str(manifest)]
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
                return CompletedProcess(args, 0)

            with patch("batch.subprocess.run", side_effect=run):
                run_case(directory, case, "http://example", False, EngineGate(directory, 0.01, 0.02))
                run_case(directory, case, "http://example", False, EngineGate(directory))
            self.assertEqual(len(attempts), 2)
            self.assertEqual(receipt.read_text(), "example\t0\tRUN_ZERO\n")
            self.assertTrue(current_result(directory, case))
            self.assertIn("engine process exited", (directory / "example.infra.log").read_text())
