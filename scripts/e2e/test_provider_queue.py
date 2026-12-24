from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import time
import unittest
from unittest.mock import patch

from provider_queue import ProviderHistory, ReadyQueue
from round2 import alongside_round1, load, write

HOST = "nominatim.openstreetmap.org"


class ProviderQueueTest(unittest.TestCase):
    def test_cooldown_and_other_round_never_block_ready_cases(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            db = sqlite3.connect(root / "nominatim.sqlite")
            self.addCleanup(db.close)
            db.execute("CREATE TABLE slot(id INTEGER, next_ms INTEGER)")
            db.execute("INSERT INTO slot VALUES (1, ?)", (int(time.time()*1000)+300000,))
            db.commit()
            history = ProviderHistory()
            first, second = ReadyQueue(history, root), ReadyQueue(history, root)
            for q in (first, second):
                q.add("places.ja", "a")
                q.add("news.es", "b")
            (root / "places.en.log").write_text('Run progress {"type":"data-call","host":"' + HOST + '"}')
            write(root / "news.fr.json", {"candidates": [HOST], "ran": ["news.test"]})
            history.read(root, "places.en")
            history.read(root, "news.fr")
            self.assertEqual(first.take(), ("b", None))
            self.assertEqual(first.take(), (None, None))
            db.execute("UPDATE slot SET next_ms = 0")
            db.commit()
            item, lease = first.take()
            self.assertEqual(item, "a")
            self.assertEqual(second.take(), ("b", None))
            self.assertEqual(second.take(), (None, None))
            lease.close()
            item, lease = second.take()
            self.assertEqual(item, "a")
            lease.close()
            self.assertFalse(first or second)

    def test_round2_looks_past_full_blocked_wave_and_preserves_every_pair(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            rows = [dict(id="places.en", lang="en", request="Places")]
            rows += [dict(id=f"places.lang{i}", lang=str(i)) for i in range(121)]
            rows += [dict(id="news.de", lang="de")]
            write(root / "matrix.json", [dict(r, request=r.get("request", r["id"])) for r in rows])
            write(root / "places.en.json", dict(ran=[HOST]))
            seen = []

            def run(directory, case, *_):
                i = case["id"]
                self.assertIn(case, load(root / "wave.json"))
                seen.append(i)
                (directory / f"{i}.log").write_text(f'━━ {i}: "{i}"\n')
                (directory / f"{i}.result").write_text(f"{i}\t0\tDONE_ITEMS\n")
                write(directory / f"{i}.json", dict(case, siteBudget=5))

            from provider_queue import try_slot
            with patch("round2.OUT", root), patch("round2.BASELINE", root), \
                    patch("round2.round1_comparisons", return_value=[]), \
                    patch("round2.latest_results", return_value={"places.en": (1, True, "receipt")}), \
                    patch("provider_queue.try_slot", side_effect=lambda d, p: try_slot(root, p) if seen else None), \
                    patch("batch.run_case", side_effect=run), patch("round2.test_account"), \
                    patch("builtins.print"), patch.dict("os.environ", {}):
                alongside_round1(rows, 1, "local")
            self.assertEqual(seen[0], "news.de")
            self.assertCountEqual(seen, [r["id"] for r in rows[1:]])

    def test_mixed_versions_publish_ready_results_while_slow_sibling_waits(self):
        from round1_pipeline import RetestPipeline
        from round2 import round1_comparisons
        from threading import Event
        from subprocess import CompletedProcess
        from provider_queue import try_slot
        with TemporaryDirectory() as tmp, patch.dict("os.environ", {"E2E_RETEST_WORKERS": "1"}):
            root = Path(tmp)
            cases = {i: dict(id=i, lang="en", request=i) for i in ("map.en", "news.en", "books.en", "shop.en")}
            for i in cases:
                (root / (i+".result")).write_text(f"{i}\t1\tPREPARE\n")
            write(root / "map.en.json", dict(ran=[HOST]))
            pipeline = RetestPipeline(root, cases)
            with patch("round1_pipeline.freeze"):
                for v, targets in enumerate((["map.en", "news.en"], ["map.en", "shop.en"], ["books.en"]), 1):
                    pipeline.enqueue(dict(throughNs=v, campaign=str(root)), dict(deferred=[]),
                                     targets, [], "local")
            seen = []
            allow = Event()

            def execute(args, **kwargs):
                i = next(arg[5:] for arg in args if arg.startswith("--id="))
                report = Path(next(arg[9:] for arg in args if arg.startswith("--report=")))
                seen.append((report.parent.name, i))
                write(report, dict(cases[i], results=1))
                return CompletedProcess(args, 0)

            with patch("provider_queue.try_slot", side_effect=lambda d, p: try_slot(root, p) if allow.is_set() else None), \
                    patch("batch.subprocess.run", side_effect=execute), patch("round2.IMPROVEMENTS", root), \
                    patch("round2.BASELINE", root / "original"), patch("round2.RESULTS", root):
                try:
                    pipeline.dispatch(3)
                    first, second, third = pipeline.futures.values()
                    third.result(timeout=5)
                    self.assertFalse(first.done() or second.done())
                    partial = root / "fix-retests/1/partial-comparison.json"
                    self.assertIn(partial, round1_comparisons())
                    self.assertEqual([r["id"] for r in load(partial)], ["news.en"])
                    allow.set()
                    pipeline.drain()
                    self.assertNotIn(partial, round1_comparisons())
                    self.assertEqual(len(round1_comparisons()), 3)
                    self.assertEqual(seen, [("1","news.en"), ("2","shop.en"), ("3","books.en"),
                                            ("1","map.en"), ("2","map.en")])
                finally:
                    allow.set()
                    pipeline.close()

    def test_delayed_case_rechecks_zero_result_and_suppresses_unused_controls(self):
        from live_retest import live_retest
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            out = root / "version2"
            plan = live_retest(root, out, ["map.en"], ["control.en"], "local",
                               prepare_only=True, resume=True)
            self.assertEqual(plan.select({"map.en"}), (set(), set()))
            # Version 1 just finished, so version 2 now needs new evidence.
            (root / "map.en.result").write_text("map.en\t0\tRUN_ZERO\n")
            self.assertEqual(plan.select(set()), (set(), {"map.en", "control.en"}))
            self.assertEqual(load(out / "manifest-hold.json"),
                             dict(waitingForManifest=["map.en"], unusedControls=["control.en"]))

    def test_round2_refills_without_waiting_for_active_provider(self):
        from threading import Event
        from provider_queue import try_slot
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            rows = [dict(id="map.en", lang="en", request="map"), dict(id="map.ja", lang="ja")]
            rows += [dict(id=f"news{i}.de", lang="de") for i in range(121)]
            write(root / "matrix.json", [dict(r, request=r.get("request", r["id"])) for r in rows])
            write(root / "map.en.json", dict(callDetails=[dict(apiHost=HOST)]))
            refilled = Event()
            seen = []

            def run(directory, case, *_):
                i = case["id"]
                seen.append(i)
                if i == "map.ja":
                    self.assertTrue(refilled.wait(5))
                    self.assertIn(case, load(root / "wave.json"))
                if i == "news120.de":
                    refilled.set()
                (directory / f"{i}.log").write_text(f'━━ {i}: "{i}"\n')
                (directory / f"{i}.result").write_text(f"{i}\t0\tDONE_ITEMS\n")
                write(directory / f"{i}.json", dict(case, siteBudget=5))

            with patch("round2.OUT", root), patch("round2.BASELINE", root), \
                    patch("round2.round1_comparisons", return_value=[]), \
                    patch("round2.latest_results", return_value={"map.en": (1, True, "receipt")}), \
                    patch("provider_queue.try_slot", side_effect=lambda d, p: try_slot(root, p)), \
                    patch("batch.run_case", side_effect=run), patch("round2.test_account"), \
                    patch("builtins.print"), patch.dict("os.environ", {}):
                alongside_round1(rows, 2, "local")
            self.assertCountEqual(seen, [r["id"] for r in rows[1:]])
            self.assertEqual(load(root / "status.json")["total"]["recorded"], 122)
