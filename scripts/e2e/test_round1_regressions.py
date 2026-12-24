import csv
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from round1_regressions import build, publish
from round2 import latest_results, load, write


class RegressionTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.case = dict(id="example", lang="en", request="=test </script>")
        self.cases = {"example": self.case}
        self.runs = []
        write(self.root / "initial-passes.json", [])

    def run_case(self, stamp, count, **changes):
        folder = self.root / str(len(self.runs))
        folder.mkdir()
        report = folder / "example.json"
        record = dict(self.case, stage="run", siteBudget=3, results=count,
                      stageDetail="sites ran but returned 0 items",
                      resultSites={"prior": count} if count else {})
        record.update(changes)
        write(report, record)
        os.utime(report, ns=(stamp, stamp))
        comparison = folder / "comparison.json"
        write(comparison, [dict(id="example", after=dict(results=count, passed=bool(count)))])
        self.runs.append(comparison)

    def history(self):
        history = {}
        latest = latest_results(self.cases, self.root, self.runs, history=history)
        self.assertEqual(latest, latest_results(self.cases, self.root, self.runs))
        self.assertEqual(latest["example"], history["example"][-1])
        return history

    def test_reopens_after_recovery_and_ignores_unscored_results(self):
        self.run_case(10, 0)
        self.run_case(20, 1)
        self.run_case(30, 0, stage="prepare", formAsks=["destination"])
        self.run_case(40, 0, ran=["prior"], callStatuses={"200": 2})
        self.run_case(50, 3)
        self.run_case(60, 1, failedChecks=["page URLs are https"])
        for n, change in enumerate([dict(siteBudget=6), dict(infrastructure=True), dict(lang="es"),
                                    dict(through="prepare"), dict(request="other")]):
            self.run_case(70+n, 2, **change)
        self.runs.reverse()
        history = self.history()
        self.assertEqual(len(history["example"]), 6)
        with patch("round1_regressions.planned_sites", return_value={}):
            active = publish(self.cases, history, self.root, self.root)
        row = active["example"]
        self.assertEqual(row["cohort"], "Later pass")
        self.assertEqual(row["lastPass"]["stamp"], 50)
        self.assertIn("HTTPS", row["nextAction"])
        report = load(self.root / "regressions.json")
        self.assertEqual(report["summary"]["episodes"], 2)
        closed = report["records"][1]
        self.assertEqual(closed["status"], "Recovered")
        self.assertIn("destination", closed["firstReason"])
        self.assertEqual(closed["category"], "Empty response or extraction")
        self.assertIn("200", closed["reason"])
        with (self.root / "regressions.csv").open(encoding="utf-8-sig") as f:
            self.assertTrue(next(csv.DictReader(f))["request"].startswith("'="))
        page = (self.root / "regressions.html").read_text()
        self.assertNotIn(self.case["request"], page)
        self.assertEqual(json.loads(page.split('id="data">')[1].split('</script>')[0]), report)

    def test_zero_requires_proof_for_latest_failure_even_if_queued(self):
        self.run_case(10, 5)
        self.run_case(20, 0, ran=["other"])
        history = self.history()
        path = self.root / "fix-retests/1/job.json"
        path.parent.mkdir(parents=True)
        write(path, dict(affected=["example"]))
        def status(stamp):
            write(self.root / "manifest-ready.json", dict(example=dict(host="other", stamp=stamp)))
            return build(self.cases, history, {"example"}, self.root, self.root)[0]
        held = status(19)
        self.assertEqual(held["status"], "Waiting for manifest")
        self.assertIn("prior", held["reason"])
        self.assertEqual(status(20)["status"], "Manifest ready")

    def test_earliest_record_wins_tie_and_pending_retest_preserves_finding(self):
        self.run_case(10, 1)
        self.run_case(20, 0, stageDetail="every site failed", callDetails=[
            dict(apiHost="nominatim.openstreetmap.org", tool="search", httpStatus=629)])
        self.run_case(20, 2)
        history = self.history()
        self.assertEqual(len(history["example"]), 2)
        path = self.root / "fix-retests/1/job.json"
        path.parent.mkdir(parents=True)
        write(path, dict(affected=["example"]))
        (self.root / "fix-deferred").mkdir()
        write(self.root / "fix-deferred/1.json", dict(deferred=["example needs a lookup"]))
        row, = build(self.cases, history, {"example"}, self.root, self.root)
        self.assertEqual(row["status"], "Retest queued")
        self.assertEqual(row["previousFinding"], "example needs a lookup")
        self.assertIn("629", row["reason"])
        self.assertIn("Retry-After", row["nextAction"])
        self.assertIn("example", row["retest"])
