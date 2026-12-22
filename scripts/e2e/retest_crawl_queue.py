#!/usr/bin/env python3
"""Retest original zero-result cases as their replacement sources publish."""

import argparse
from collections import defaultdict
import json
from pathlib import Path
import time
from urllib.request import urlopen

from batch import locked, save
from live_retest import live_retest


def catalog_data(base, path):
    try:
        with urlopen(f"{base.rstrip('/')}/api/v1/crawl-jobs{path}", timeout=15) as response:
            return json.load(response)["data"]
    except (OSError, KeyError, ValueError) as error:
        print(f"Crawl status check deferred: {error}", flush=True)
        return None


def watch(args):
    source_cases = {row["origin"]: row["cases"] for row in json.loads(args.plan.read_text())["jobs"]}
    cursor = 0
    state_file = args.results / "watch-state.json"
    state = json.loads(state_file.read_text()) if state_file.exists() else {"terminal": {}, "retested": {}}
    while True:
        by_job = defaultdict(set)
        for submissions in args.submissions:
            if not submissions.exists():
                continue
            for line in submissions.read_text().splitlines():
                row = json.loads(line)
                if row.get("id"):
                    by_job[row["id"]].update(source_cases.get(row["origin"], []))
        pending = sorted(set(by_job) - state["terminal"].keys())
        recent = catalog_data(args.catalog, "?status=completed&limit=200") or []
        statuses = {job["id"]: job for job in recent if job["id"] in by_job}
        sweep = (pending[cursor:] + pending[:cursor])[:8]
        for ident in sweep:
            if ident not in statuses:
                job = catalog_data(args.catalog, f"/{ident}")
                if job:
                    statuses[ident] = job
        if pending:
            cursor = (cursor + len(sweep)) % len(pending)
        for ident, job in statuses.items():
            if job["status"] in {"completed", "failed"}:
                state["terminal"][ident] = {
                    "status": job["status"], "origin": job["origin"],
                    "published": (job.get("result") or {}).get("api_hosts", []),
                }

        ready = {case for ident, job in state["terminal"].items() if job["published"]
                 for case in by_job.get(ident, ()) if case not in state["retested"]}
        save(state_file, json.dumps(state, indent=2) + "\n")
        for ident in sorted(ready)[:4]:
            output = args.results / ident
            comparison = output / "comparison.json"
            if not comparison.exists():
                live_retest(args.campaign, output, [ident], [], args.api)
            state["retested"][ident] = str(comparison)
            save(state_file, json.dumps(state, indent=2) + "\n")
        print(f"Crawl retest watch: {len(by_job)} jobs, {len(state['terminal'])} finished, "
              f"{len(state['retested'])} cases retested", flush=True)
        time.sleep(30)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plan", type=Path, required=True)
    parser.add_argument("--submissions", type=Path, action="append", required=True)
    parser.add_argument("--catalog", required=True)
    parser.add_argument("--campaign", type=Path, required=True)
    parser.add_argument("--results", type=Path, required=True)
    parser.add_argument("--api", default="http://localhost:8071")
    args = parser.parse_args()
    args.results.mkdir(parents=True, exist_ok=True)
    with locked(args.results / "watch.lock"):
        watch(args)
