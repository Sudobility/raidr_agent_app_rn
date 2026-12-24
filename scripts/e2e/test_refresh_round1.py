from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from refresh_round1 import refresh
from round2 import load, write


class ScoreRefreshTest(unittest.TestCase):
    def test_only_publish_validated_results_for_the_same_pending_review(self):
        with TemporaryDirectory() as tmp:
            p = Path(tmp)
            status, pending = p / "status.json", p / "fix-pending.json"
            cases = dict(a={}, b={}, c={})
            write(status, dict(phase="reviewing", total=3, initialPassed=1, passed=1,
                               recovered=0, regressed=0, reviewed=1, remaining=1))
            write(p / "initial-passes.json", ["a"])
            write(p / "fix-checkpoint.json", dict(throughNs=1))
            (p / "reviews").mkdir()
            write(p / "reviews/1.json", dict(throughNs=1, receipts=["b"]))
            write(pending, dict(throughNs=2))
            latest = {i: (1, i != "a", "receipt") for i in cases}
            with patch("refresh_round1.latest_results", return_value=latest):
                self.assertTrue(refresh(cases, [], p))
                self.assertEqual(load(status), dict(phase="reviewing", total=3, initialPassed=1,
                                 passed=2, recovered=2, regressed=1, reviewed=1, remaining=1))
                del latest["c"]
                self.assertFalse(refresh(cases, [], p))

            def advance(*args):
                write(pending, dict(throughNs=3))
                return {i: (2, True, "receipt") for i in cases}

            with patch("refresh_round1.latest_results", side_effect=advance):
                self.assertFalse(refresh(cases, [], p))
                self.assertEqual(load(status)["passed"], 2)
            pending.unlink()
            write(status, dict(load(status), drainingRetests=True))
            with patch("refresh_round1.latest_results",
                       return_value={i: (2, True, "receipt") for i in cases}):
                self.assertTrue(refresh(cases, [], p))
                self.assertEqual(load(status)["passed"], 3)
                self.assertEqual(load(status)["phase"], "reviewing")

    def test_latest_answers_include_failed_checks_and_drop_lost_results(self):
        from round2 import latest_results
        with TemporaryDirectory() as tmp:
            p = Path(tmp)
            cases = {i: dict(id=i, lang=i, request="private") for i in ["en", "fr", "de"]}
            retest = p / "batch"
            retest.mkdir()
            comparison = retest / "comparison.json"
            rows = []
            for i, case in cases.items():
                (p / (i + ".log")).write_text(f'━━ {i}: "private"\n')
                baseline = "1\tPREPARE" if i == "en" else "0\tDONE_ITEMS"
                (p / (i + ".result")).write_text(f"{i}\t{baseline}\n")
                n = int(i == "en")
                write(retest / (i + ".json"), dict(case, results=n, stage="run",
                      stageDetail="every site failed", infrastructure=i == "de", failedChecks=["x"]))
                rows.append(dict(id=i, after=dict(results=n, passed=False)))
            write(comparison, rows)
            scores = {}
            latest_results(cases, p, [comparison, comparison], scores=scores)
            self.assertEqual(scores["total"], dict(total=3, recorded=3, DONE_ITEMS=2,
                             answeredWithPassingChecks=1, RUN_ALLFAIL=1))
            self.assertEqual(scores["languages"]["en"]["DONE_ITEMS"], 1)
            self.assertEqual(scores["languages"]["fr"]["RUN_ALLFAIL"], 1)
            self.assertEqual(scores["languages"]["de"]["answeredWithPassingChecks"], 1)
            self.assertNotIn("private", str(scores))
