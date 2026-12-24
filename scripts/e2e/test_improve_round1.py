from pathlib import Path
from subprocess import CompletedProcess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from improve_round1 import coverage_done, improve, next_review
from round2 import campaign, load, write


class ImprovementTest(unittest.TestCase):
    def test_continue_only_on_gains_or_fresh_evidence_and_resume_the_pass(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            cases = {i: dict(id=i, category="books", lang="en") for i in ("a", "b")}
            latest = {i: (1, False, "receipt") for i in cases}
            for i in cases:
                (root / f"{i}.result").write_text(f"{i}\t1\tRUN_ZERO\n")
                (root / f"{i}.log").write_text("")
            waves = []

            def checkpoint(*args, review):
                waves.append(review["receipts"])
                latest["a"] = (2, True, "receipt")
                write(root / "fix-checkpoint.json", dict(throughNs=review["throughNs"]))

            with patch("improve_round1.BASELINE", root), patch("improve_round1.IMPROVEMENTS", root), \
                    patch("improve_round1.latest_results", return_value=latest), \
                    patch("improve_round1.round1_comparisons", return_value=[]), \
                    patch("improve_round1.fix_checkpoint", side_effect=checkpoint), \
                    patch("improve_round1.time.sleep", side_effect=InterruptedError):
                for _ in range(2):
                    with self.assertRaises(InterruptedError):
                        improve(cases, continuous=True)
                self.assertEqual(waves, [["a", "b"], ["b"]])
                self.assertTrue(load(root / "status.json")["waitingForEvidence"])
                latest["b"] = (3, False, "receipt")
                with self.assertRaises(InterruptedError):
                    improve(cases, continuous=True)
                self.assertEqual(waves[-1], ["b"])
                self.assertEqual(len(waves), 3)
                self.assertEqual(load(root / "pass-state.json")["number"], 3)
                (root / "stop-after-pass").touch()
                improve(cases, continuous=True)
                self.assertEqual(load(root / "status.json")["phase"], "complete")
                self.assertEqual(len(list((root / "reviews").glob("*.json"))), 3)

    def test_wait_for_last_checkpoint_even_when_all_cases_recorded(self):
        with TemporaryDirectory() as directory:
            p = Path(directory)
            write(p / "status.json", {"total": {"recorded": 2, "total": 2}})
            (p / "coverage.log").write_text("BATCH COMPLETE\nChecked 2/2\n")
            self.assertFalse(coverage_done(p, p, 2))
            (p / "coverage.log").write_text("BATCH COMPLETE\n")
            for name in ("fix-pending.json", "fix-awaiting-retest.json"):
                (p / name).touch()
                self.assertFalse(coverage_done(p, p, 2))
                (p / name).unlink()
            self.assertTrue(coverage_done(p, p, 2))
            self.assertFalse(coverage_done(p, p, 3))

    def test_plan_allowed_but_round_two_cannot_launch_during_repairs(self):
        with TemporaryDirectory() as directory, patch("round2.IMPROVEMENTS", Path(directory)), \
                patch("round2.plan") as plan:
            for phase in ("waiting", "reviewing"):
                write(Path(directory) / "status.json", {"phase": phase})
                with self.assertRaisesRegex(SystemExit, "improvement pass"):
                    campaign([], True)
            plan.assert_not_called()
            campaign([], False)
            plan.assert_called_once()

    def test_repair_across_languages_and_include_regressed_control_on_restart(self):
        with TemporaryDirectory() as directory:
            baseline = Path(directory)
            out = baseline / "improvements"
            out.mkdir()
            cases = {}
            for i, lang in [("a", "en"), ("b", "de"), ("c", "en")]:
                cases[i] = dict(id=i, category="music", lang=lang, request=i)
                (baseline / f"{i}.log").write_text(f'━━ {i}: "{i}"\n')
                result = "0\tDONE_ITEMS" if i == "c" else "1\tPREPARE"
                (baseline / f"{i}.result").write_text(f"{i}\t{result}\n")
                write(baseline / f"{i}.json", dict(cases[i], results=int(i == "c")))
            reviews = []

            def execute(args, **kwargs):
                if str(args[0]).endswith("fix-checkpoint.sh"):
                    review = load(Path(args[1]))
                    reviews.append(review["receipts"])
                    write(Path(kwargs["env"]["RAIDR_E2E_FIX_REPORT"]),
                          dict(status="verified", summary="checked", attempted=reviews[-1], deferred=[]))
                    return CompletedProcess(args, 0)
                ident = next(a[5:] for a in args if a.startswith("--id="))
                report = Path(next(a[9:] for a in args if a.startswith("--report=")))
                passed = ident != "c" or len(reviews) > 1
                write(report, dict(cases[ident], results=int(passed), stage="run"))
                return CompletedProcess(args, int(not passed))

            with patch("improve_round1.BASELINE", baseline), patch("improve_round1.IMPROVEMENTS", out), \
                    patch("improve_round1.round1_comparisons",
                          side_effect=lambda: out.glob("fix-retests/*/comparison.json")), \
                    patch("batch.subprocess.run", side_effect=execute):
                first = next_review(cases, {"a": (1, False, "receipt"), "b": (1, False, "receipt")},
                                    set(), 0, wave_size=1)
                self.assertEqual(first["receipts"], ["a", "b"])
                improve(cases)
                improve(cases)
            self.assertEqual(reviews, [["a", "b"], ["c"]])
            status = load(out / "status.json")
            self.assertEqual(status["phase"], "complete")
            self.assertEqual(status["passed"], 3)
            self.assertEqual(status["recovered"], 2)
            self.assertEqual((baseline / "a.result").read_text(), "a\t1\tPREPARE\n")
            self.assertFalse((baseline / "fix-checkpoint.json").exists())

    def test_priority_cohorts_follow_unresolved_cases_across_stage_changes(self):
        with TemporaryDirectory() as tmp:
            p = Path(tmp)
            cases, latest = {}, {}
            retest = p / "again"
            retest.mkdir()
            for i, code, label in [("partial", 1, "DONE_ITEMS"), ("other", 1, "OTHER"),
                                   ("moved", 1, "PREPARE"), ("blocked", 1, "PREPARE"),
                                   ("general", 1, "RUN_ZERO"), ("lost", 0, "DONE_ITEMS")]:
                cases[i] = dict(id=i, lang="en", category="weather")
                (p / f"{i}.result").write_text(f"{i}\t{code}\t{label}\n")
                latest[i] = (1, False, "receipt")
                if i in ("moved", "lost"):
                    write(retest / f"{i}.json", dict(stage="run", results=0,
                          stageDetail="sites ran but returned 0 items"))
                    latest[i] = (2, False, str(retest / "comparison.json"))
            with patch("improve_round1.BASELINE", p):
                first = next_review(cases, latest, set(), 0)
                self.assertEqual(set(first["receipts"]), {"partial", "other", "moved", "blocked"})
                second = next_review(cases, latest, set(first["receipts"]), 1)
                self.assertEqual(set(second["receipts"]), {"general", "lost"})
