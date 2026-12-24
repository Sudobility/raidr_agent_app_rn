from pathlib import Path
from subprocess import CompletedProcess
from tempfile import TemporaryDirectory
from threading import Event
import unittest
from unittest.mock import patch

from improve_round1 import improve
from round1_pipeline import RetestPipeline, pending_jobs
from round2 import campaign, load, write


class PipelineTest(unittest.TestCase):
    def test_uncommitted_jobs_wait_and_database_failure_keeps_later_versions_queued(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            cases = {"a": dict(id="a", request="a")}
            pipeline = RetestPipeline(root, cases)
            try:
                with patch("round1_pipeline.subprocess.run"):
                    for key in (1, 2):
                        pipeline.enqueue(dict(throughNs=key, campaign=str(root)),
                                         dict(deferred=[]), ["a"], [], "local")
                write(root / "status.json", dict(phase="complete"))
                with patch("round2.IMPROVEMENTS", root), self.assertRaises(SystemExit):
                    campaign([], True)
                pipeline.dispatch(0)
                self.assertFalse(pipeline.futures)
                with patch("round1_pipeline.live_retest", side_effect=SystemExit(4)) as retest:
                    pipeline.dispatch(2)
                    with self.assertRaises(SystemExit) as stopped:
                        pipeline.drain()
                    self.assertEqual(stopped.exception.code, 4)
                    retest.assert_called_once()
            finally:
                pipeline.close()
            self.assertEqual(len(pending_jobs(root)), 2)

    def test_next_fix_during_live_retest_and_drain_before_completion(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            out = root / "followup"
            out.mkdir()
            cases = {str(i): dict(id=str(i), category="music" if i < 120 else "food",
                                  request=str(i), lang="en") for i in range(121)}
            for i in cases:
                (root / f"{i}.result").write_text(f"{i}\t1\tPREPARE\n")
                (root / f"{i}.log").write_text(f'━━ {i}: "{i}"\n')
            started = Event()
            next_fix = Event()
            reviews, tested = [], []

            def execute(args, **kwargs):
                if args[0] == 'bun' and args[1] == 'build':
                    Path(args[-1].split('=', 1)[1]).write_text(str(len(reviews)))
                elif str(args[0]).endswith("fix-checkpoint.sh"):
                    review = load(Path(args[1]))
                    reviews.append(review["throughNs"])
                    if len(reviews) == 2:
                        self.assertTrue(started.wait(5))
                        self.assertEqual(load(out / "status.json")["phase"], "reviewing")
                        next_fix.set()
                    write(Path(kwargs["env"]["RAIDR_E2E_FIX_REPORT"]),
                          dict(status="verified", summary="test", attempted=review["receipts"], deferred=[]))
                else:
                    ident = next(a[5:] for a in args if a.startswith("--id="))
                    version = Path(args[2]).read_text()
                    if version == "1":
                        started.set()
                        self.assertTrue(next_fix.wait(5))
                    self.assertEqual(version, "2" if ident == "120" else "1")
                    saved = load(Path(kwargs["env"]["E2E_SCENARIOS"]))
                    self.assertIn(ident, [r["id"] for r in saved])
                    tested.append(ident)
                    report = Path(next(a[9:] for a in args if a.startswith("--report=")))
                    write(report, dict(cases[ident], results=1, siteBudget=3))
                return CompletedProcess(args, 0)

            pipeline = RetestPipeline(out, cases)
            try:
                with patch("improve_round1.BASELINE", root), patch("improve_round1.IMPROVEMENTS", out), \
                        patch("improve_round1.round1_comparisons",
                              side_effect=lambda: out.glob("fix-retests/*/comparison.json")), \
                        patch("batch.subprocess.run", side_effect=execute):
                    improve(cases, pipeline=pipeline)
            finally:
                next_fix.set()
                pipeline.close()
            self.assertEqual(len(reviews), 2)
            self.assertCountEqual(tested, list(cases))
            self.assertEqual(tested[-1], "120")
            self.assertEqual(pending_jobs(out), [])
            self.assertEqual(load(out / "status.json")["passed"], 121)
            self.assertEqual(load(out / "status.json")["phase"], "complete")

    def test_restart_uses_saved_version_and_only_retries_missing_scores(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            cases = {i: dict(id=i, request=i) for i in ("a", "b")}
            for i in cases:
                (root / f"{i}.result").write_text(f"{i}\t1\tPREPARE\n")
            manifest = dict(throughNs=1, campaign=str(root))
            pipeline = RetestPipeline(root, cases)
            with patch("round1_pipeline.subprocess.run") as build:
                path = Path(pipeline.enqueue(manifest, dict(deferred=[]), ["a"], ["b"], "local"))
                pipeline.enqueue(manifest, dict(deferred=[]), ["a"], ["b"], "local")
                build.assert_called_once()
            pipeline.close()
            out = path.parent
            (out / "completed").mkdir()
            write(out / "a.json", {"results": 1})
            write(out / "completed/a.json", dict(id="a", before=None, after={"passed": True}))

            def run(args, **kwargs):
                self.assertIn("--id=b", args)
                write(out / "b.json", dict(results=0))
                return CompletedProcess(args, 1)

            resumed = RetestPipeline(root, cases)
            try:
                with patch("batch.subprocess.run", side_effect=run) as command:
                    resumed.dispatch(1)
                    resumed.drain()
                    command.assert_called_once()
            finally:
                resumed.close()
            self.assertEqual(len(load(out / "comparison.json")), 2)
            self.assertIn("b did not verify", load(root / "fix-deferred/1.json")["deferred"][0])
