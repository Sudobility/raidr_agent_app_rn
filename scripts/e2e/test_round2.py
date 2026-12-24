from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import os
import unittest
from unittest.mock import patch

from round2 import FIRST, load, matrix, priority, selected_passes, valid
from round2_priorities import rank
from round2_sites import blocks, compile_plan, domain


class RoundTwoTest(unittest.TestCase):
    def test_all_pairs_include_the_original_requests_and_are_ranked_even_if_passing(self):
        rows, missing = matrix()
        self.assertEqual(len(rows), 37050)
        self.assertEqual(len({(r["id"].split(".")[0], r["lang"]) for r in rows}), 37050)
        self.assertEqual(set(Counter(r["lang"] for r in rows).values()), {2470})
        self.assertEqual(sum(map(len, missing.values())), 27170)
        original = {r["id"]: r for r in load(FIRST.with_suffix(".json"))}
        self.assertEqual({r["id"]: r for r in rows if "request" in r}, original)
        chunks = list(blocks(rows))
        self.assertEqual(sum(len(b["items"]) for b in chunks), len(rows))
        self.assertEqual(len(chunks[-1]["items"]), 15)

    def test_share_highest_tier_only_across_matching_languages(self):
        for lang in "en es zh zh-hant ja fr ko de it".split():
            self.assertEqual(priority([lang]), 1000)
            self.assertEqual(priority(["th", lang]), 1000)
        self.assertEqual(priority("ru uk th vi pt sv".split()), 999)
        jobs = [dict(id="a", origin="https://example.org", mode="api", priority=950),
                dict(id="b", origin="https://www.example.org", mode="full", priority=999)]
        rows = [dict(id=i, lang=i, country=i, category="news") for i in ("th", "zh-hant")]
        match, = rank(jobs, rows, [], [("example.org", "th"), ("example.org", "zh-hant")])
        self.assertEqual(match["id"], "b")
        self.assertEqual(match["target"], 1000)

    def test_unverified_domains_not_submitted_and_hosts_are_deduplicated(self):
        self.assertEqual(domain("WWW.BBC.CO.UK"), "bbc.co.uk")
        for unsafe in ("127.0.0.1", "portal.local", "login.domain.org", "stage.other.org",
                       "example.com", "user@domain.com", "a.com/b", "a.com:80"):
            self.assertIsNone(domain(unsafe))
        with TemporaryDirectory() as d:
            p = Path(d)
            items = [["th"], ["zh"]]
            (p / "0000.json").write_text(json.dumps({"items": items, "hosts": [
                ["sample.org", "unverified.com"], ["sample.org"]]}))
            with patch("round2_sites.CACHE", p), patch("round2_sites.WORK", p):
                complete = compile_plan([dict(id=i, lang=i) for i in ("th", "zh")], {}, set(),
                                        {"sample.org": 1}, [dict(index=0, items=items)])
            self.assertTrue(complete)
            plan = load(p / "plan.json")
            job, = plan["jobs"]
            self.assertEqual(job["cases"], ["th", "zh"])
            self.assertEqual(job["priority"], 1000)
            self.assertEqual(plan["cases"]["th"]["unverified"], ["unverified.com"])

    def test_skip_success_and_use_latest_comparable_retest(self):
        with TemporaryDirectory() as d:
            p = Path(d)
            case = dict(id="one", request="Väder?", lang="sv")
            (p / "one.log").write_text('━━ one: "Väder?"\n')
            f = p / "one.result"
            f.write_text("one\t0\tDONE_ITEMS\n")
            os.utime(f, (2, 2))
            cases = {"one": case}
            self.assertIn("one", selected_passes(cases, p, []))
            retest = p / "retest"
            retest.mkdir()
            comparison = retest / "comparison.json"
            for request, budget, passed, expected in [
                ("stale", 3, False, True), ("Väder?", 8, False, True),
                ("Väder?", 5, False, False), ("Väder?", 5, True, True),
                ("Väder?", 3, False, False), ("Väder?", 3, True, True),
            ]:
                (retest / "one.json").write_text(json.dumps(dict(case, request=request,
                                                                siteBudget=budget, results=1)))
                comparison.write_text(json.dumps([dict(id="one", after=dict(results=1, passed=passed))]))
                self.assertEqual("one" in selected_passes(cases, p, [comparison]), expected)

    def test_require_localized_requests_and_correct_city_slots(self):
        self.assertTrue(valid("uk", "Weather in {city}", "Погода в Києві"))
        self.assertFalse(valid("uk", "Weather in {city2}", "Погода в Києві"))
        self.assertFalse(valid("fr", "Hotels {city}", "Hôtels"))
        self.assertFalse(valid("ko", "Weather", "Weather"))
        self.assertTrue(valid("fr", "Hotels {city}", "Hôtels à {city}"))

    def test_background_counts_only_fresh_receipts_in_both_rates(self):
        from round2 import coverage_snapshot
        cases = [dict(id=i, lang=lang) for i, lang in (
            ("a", "en"), ("b", "it"), ("c", "it"), ("d", "ja"), ("e", "ja"))]
        # A later Round 1 success for b never double-counts the Round 2 attempt.
        snap = coverage_snapshot(cases, {"a", "b"}, {
            "b": ("DONE_ITEMS", False), "c": ("DONE_ITEMS", True), "d": ("PREPARE", False)})
        self.assertEqual(snap["carried"], {"en": 1})
        self.assertEqual(snap["languages"]["en"], {"total": 0})
        self.assertEqual(snap["total"], dict(total=4, recorded=3, DONE_ITEMS=2,
                         answeredWithPassingChecks=1, PREPARE=1, pending=1))

    def test_background_resumes_and_refreshes_carry_before_overlap(self):
        from round2 import alongside_round1, write
        with TemporaryDirectory() as tmp, patch.dict(os.environ, {"FORCE": "1"}):
            out = Path(tmp)
            original = [dict(id=i, lang="en", request=i) for i in ("passed", "failed")]
            new = [dict(id=f"new{i}", lang="es") for i in range(120)]
            rows = original + new
            write(out / "matrix.json", [dict(r, request=r["id"]) for r in rows])
            comparison = out / "completed.json"
            seen = []

            def evidence(cases, baseline, paths):
                return {i: (1, (i == "passed") != bool(paths), "receipt") for i in cases}

            def run(directory, case, api, force, gate, through, budget):
                self.assertFalse(force)
                self.assertEqual((through, budget), ("run", 5))
                self.assertNotIn("FORCE", os.environ)
                i = case["id"]
                seen.append(i)
                (directory / f"{i}.log").write_text(f'━━ {i}: "{i}"\n')
                (directory / f"{i}.result").write_text(f"{i}\t0\tDONE_ITEMS\n")
                write(directory / f"{i}.json", dict(case, siteBudget=3, through="run"))
                if len(seen) == 120:
                    write(comparison, [])

            with patch("round2.OUT", out), patch("round2.latest_results", side_effect=evidence), \
                    patch("round2.round1_comparisons", side_effect=lambda: [comparison] if comparison.exists() else []), \
                    patch("batch.run_case", side_effect=run), patch("builtins.print"):
                alongside_round1(rows, 1, "http://localhost:8083")
                alongside_round1(rows, 1, "http://localhost:8083")
            self.assertEqual(seen, [r["id"] for r in new] + ["passed"])
            self.assertEqual(load(out / "remaining.json"), [])
            status = load(out / "status.json")
            self.assertEqual(status["phase"], "complete")
            self.assertEqual(status["total"]["recorded"], 121)
            self.assertEqual(status["carried"], {"en": 1})
