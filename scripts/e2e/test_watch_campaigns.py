from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from batch import locked
from watch_campaigns import busy, commands, inspect, pending_retests


class CampaignWatchTests(unittest.TestCase):
    def test_never_restarts_finished_work(self):
        self.assertEqual(commands(False, False, set()), {})
        coverage = commands(False, True, set())
        self.assertEqual(set(coverage), {"raidr-round2-coverage", "raidr-priority-api", "raidr-status-8099"})
        self.assertNotIn("raidr-round2-coverage", commands(True, False, {"priority"}))

    def test_live_port_or_runner_lock_survives_a_lost_screen(self):
        with TemporaryDirectory() as t:
            path = Path(t) / "test.lock"
            with locked(path):
                self.assertTrue(busy(path))
            self.assertFalse(busy(path))
        jobs = commands(True, True, {"intent2"})
        with patch("watch_campaigns.busy", return_value=True), patch("watch_campaigns.listening", return_value=True):
            self.assertEqual(inspect(jobs, set()), [])
        with patch("watch_campaigns.busy", return_value=False), patch("watch_campaigns.listening", return_value=False):
            self.assertEqual(inspect(jobs, set(jobs) - {"raidr-round2-coverage"}), ["raidr-round2-coverage"])

    def test_ignore_finished_and_superseded_retests(self):
        with TemporaryDirectory() as t:
            root = Path(t)
            for key in ("intent-local", "intent2-local1", "followup-route", "priority-guide"):
                p = root / "fix-retests" / key
                p.mkdir(parents=True)
                (p / "progress.json").touch()
            (p / "comparison.json").touch()
            self.assertEqual(pending_retests(root), {"intent2", "followup"})

    def test_macos_mixed_screen_listing(self):
        from subprocess import CompletedProcess
        from watch_campaigns import sessions
        listing = "There are screens on:\n\t23.foo\t(Detached)\n\t13.old\t(Dead ???)\n2 Sockets in /tmp.\n"
        with patch("watch_campaigns.subprocess.run", return_value=CompletedProcess([], 1, listing)):
            self.assertEqual(sessions(), {"foo"})

    def test_recheck_and_backoff_before_starting_a_missing_worker(self):
        import watch_campaigns as service
        with TemporaryDirectory() as t:
            root = Path(t)
            (root / "status.json").write_text('{"phase":"running"}')
            active = {"raidr-priority-api", "raidr-e2e-api", "raidr-status-8099",
                      "raidr-round1-pipeline", "raidr-round1-score-update"}
            full = active | {"raidr-round2-coverage"}
            with patch.object(service, "STOP", root / "stop-watch"), \
                    patch.object(service, "IMPROVEMENTS", root), patch.object(service, "OUT", root), \
                    patch.object(service, "STATE", root / "state.json"), \
                    patch.object(service, "sessions", side_effect=[active, full, active, active, active, active]), \
                    patch.object(service, "listening", return_value=True), \
                    patch.object(service.subprocess, "run") as start, \
                    patch.object(service.time, "sleep", side_effect=[None, None, None, None, InterruptedError]):
                with self.assertRaises(InterruptedError):
                    service.watch()
                start.assert_called_once()
                self.assertIn("raidr-round2-coverage", start.call_args.args[0])
                (root / "stop-watch").touch()
                service.watch()
                start.assert_called_once()
