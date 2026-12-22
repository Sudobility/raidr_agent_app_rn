#!/usr/bin/env python3
"""Wait for crawl jobs to publish manifests, then rerun the affected scenarios."""

import argparse
import json
from pathlib import Path
import re
import time
from urllib.request import urlopen

from batch import save
from live_retest import live_retest


def wait_for_crawls(catalog, jobs, interval):
    terminal = {}
    while len(terminal) < len(jobs):
        for ident in jobs:
            if ident in terminal:
                continue
            try:
                with urlopen(f"{catalog.rstrip('/')}/api/v1/crawl-jobs/{ident}", timeout=15) as response:
                    job = json.load(response)["data"]
            except (OSError, ValueError, KeyError) as error:
                print(f"Crawl status unavailable for {ident}: {error}", flush=True)
                continue
            if job["status"] in {"completed", "failed"}:
                terminal[ident] = {"origin": job["origin"], "status": job["status"],
                                   "published": (job.get("result") or {}).get("api_hosts", []),
                                   "error": job.get("error")}
                print(f"Crawl {job['origin']} {job['status']}", flush=True)
        if len(terminal) < len(jobs):
            time.sleep(interval)
    return terminal


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("cases", nargs="+")
    cli.add_argument("--job", action="append", required=True)
    cli.add_argument("--catalog", required=True)
    cli.add_argument("--campaign", type=Path, required=True)
    cli.add_argument("--results", type=Path, required=True)
    cli.add_argument("--api", default="http://localhost:8071")
    args = cli.parse_args()
    if any(not re.fullmatch(r"[\w.-]+", value) for value in [*args.cases, *args.job]):
        cli.error("invalid crawl job or scenario ID")
    if any(not (args.campaign / f"{ident}.result").is_file() for ident in args.cases):
        cli.error("each case needs an original campaign receipt")
    args.results.mkdir(parents=True, exist_ok=True)
    job_file = args.results / "crawls.json"
    save(job_file, json.dumps({"jobs": args.job, "cases": args.cases, "status": "waiting"}) + "\n")
    jobs = wait_for_crawls(args.catalog, set(args.job), 30)
    save(job_file, json.dumps({"jobs": jobs, "cases": args.cases, "status": "complete"}, indent=2) + "\n")
    if not any(job["published"] for job in jobs.values() if job["status"] == "completed"):
        print("No usable manifests were published. The cases remain deferred.", flush=True)
        raise SystemExit(1)
    live_retest(args.campaign.resolve(), args.results.resolve(), args.cases, [], args.api)
