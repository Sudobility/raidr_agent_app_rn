"""Hold empty runs until their own providers have new, published evidence."""
from collections import defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import time
from urllib.parse import urlsplit
from urllib.request import urlopen

from batch import ROOT, run_outcome
from round2 import BASELINE, FIRST, IMPROVEMENTS, RESULTS, latest_results, load, round1_comparisons, write


def host(value):
    return (urlsplit(value if "://" in value else "//" + value).hostname or "").removeprefix("www.")


def zero_runs(campaign, latest):
    """Identify RUN_ZERO by the latest comparable full run, including legacy receipts."""
    zeros = {}
    for ident, (stamp, passed, source) in latest.items():
        if passed:
            continue
        if source == "receipt":
            receipt = campaign / (ident + ".result")
            if not receipt.exists() or receipt.read_text().split()[-1] != "RUN_ZERO":
                continue
            path = receipt.with_suffix(".json")
            data = load(path) if path.exists() else {}
        else:
            path = Path(source).parent / (ident + ".json")
            data = load(path)
            if run_outcome(data) != "RUN_ZERO":
                continue
        zeros[ident] = dict(stamp=stamp, ran=data.get("ran", []), candidates=data.get("candidates", []),
                            log=str(path.with_suffix(".log")))
    return zeros


def held_cases(campaign, ids):
    """Recheck at dispatch, including jobs frozen before the hold was introduced."""
    if not ids:
        return set()
    campaign = campaign.resolve()
    if campaign == BASELINE.resolve():
        cases = {r["id"]: r for r in load(FIRST.with_suffix(".json")) if r["id"] in ids}
        latest = latest_results(cases, campaign, round1_comparisons())
        evidence = IMPROVEMENTS / "manifest-ready.json"
    else:
        latest = {}
        evidence = campaign / "manifest-ready.json"
    for ident in ids - latest.keys():
        receipt = campaign / (ident + ".result")
        if receipt.exists():
            latest[ident] = (receipt.stat().st_mtime_ns, False, "receipt")
    zeros = zero_runs(campaign, latest)
    ready = load(evidence) if evidence.exists() else {}
    return {i for i, z in zeros.items() if ready.get(i, {}).get("stamp") != z["stamp"]}


def planned_sites(paths, ids):
    """Exact scenario IDs retain their language and location."""
    sites = defaultdict(set)
    for path in paths:
        if not path.exists():
            continue
        for job in load(path)["jobs"]:
            relevant = ids.intersection(job["cases"])
            if relevant:
                sites[host(job["origin"])].update(relevant)
    return sites


def instant(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()


def publication(row):
    """Only the active catalog, never a queue submission, proves publication."""
    if not row.get("tool_count") or row.get("status", "active") != "active":
        return None
    source = row.get("source") or {}
    updated = instant(row["updated_at"])
    item = dict(host=row["api_host"], published=updated, newSite=False)
    if source.get("capturedAt") and source.get("bundleName") and row.get("created_at"):
        captured = instant(source["capturedAt"])
        created = instant(row["created_at"])
        # Legacy timestamp columns may return server-local creation time as UTC.
        wall = datetime.fromtimestamp(created, tz=timezone.utc).replace(tzinfo=None)
        if abs(wall.timestamp() - updated) < 5:
            created = wall.timestamp()
        match = re.fullmatch(r"raidr-(.+)-\d{8}-\d{4}\.zip", source["bundleName"])
        if match and captured <= updated and abs(created - updated) < 5:
            origin = host(match[1])
            # Do not treat every newly discovered subdomain (e.g. analytics
            # and A/B testing) as a new provider for the planned site.
            if host(item["host"]) in {origin, "api." + origin}:
                item.update(origin=origin, captured=captured, newSite=True)
    return item


def eligible(zeros, sites, publications, corrections):
    ready = {}
    for item in publications.values():
        if not item.get("newSite"):
            continue
        origin = item["origin"]
        api = host(item["host"])
        if api not in {origin, "api." + origin}:
            continue
        for i in sites.get(origin, ()):
            z = zeros.get(i)
            if not z or item["captured"] <= z["stamp"] / 1e9:
                continue
            if api in {host(h) for h in [*z["ran"], *z["candidates"]]}:
                continue
            ready[i] = dict(stamp=z["stamp"], reason="new site", **item)
    for fix in corrections:
        i, api = fix.get("id"), fix.get("host")
        z, item = zeros.get(i), publications.get(api)
        if not z or not item or api not in z["ran"]:
            continue
        if not all(isinstance(fix.get(k), str) and fix[k].strip()
                   for k in ("tool", "cause", "correction", "updated_at")):
            continue
        try:
            published = instant(fix["updated_at"])
        except ValueError:
            continue
        if item["published"] <= z["stamp"] / 1e9 or published != item["published"]:
            continue
        log = Path(z["log"])
        if log.exists() and f'{api}/{fix["tool"]}→' in log.read_text(errors="replace"):
            ready[i] = dict(stamp=z["stamp"], reason="corrected manifest", **item)
    return ready


def catalog_page(offset):
    config = ROOT.parent / "raidr_crawler/.env"
    base = next(line.split("=", 1)[1].strip().strip("\"'") for line in config.read_text().splitlines()
                if line.startswith("RAIDR_API_URL="))
    with urlopen(f"{base.rstrip('/')}/api/v1/manifests?limit=100&offset={offset}", timeout=8) as response:
        return json.load(response)["data"]


def refresh(zeros, directory=IMPROVEMENTS):
    """Poll active summaries newest first, keeping a restart-safe publication cursor."""
    if not zeros or directory != IMPROVEMENTS:
        return {}
    state = IMPROVEMENTS / "catalog-publications.json"
    index = load(state) if state.exists() else {"since": time.time(), "hosts": {}}
    if time.time() - index.get("checked", 0) >= 120:
        offset, newest = 0, index["since"]
        try:
            while True:
                rows = catalog_page(offset)
                for row in rows:
                    stamp = instant(row["updated_at"])
                    newest = max(newest, stamp)
                    if stamp < index["since"]:
                        continue
                    item = publication(row)
                    if item:
                        index["hosts"][item["host"]] = item
                if len(rows) < 100 or instant(rows[-1]["updated_at"]) < index["since"]:
                    break
                offset += len(rows)
            index.update(since=newest, checked=time.time())
            write(state, index)
        except (OSError, ValueError, KeyError, StopIteration) as error:
            print("Catalog refresh deferred", error, flush=True)
            if not state.exists():
                write(state, dict(since=index["since"], hosts={}))
            return {}
    loop = RESULTS / "optimized-fix-loop"
    plans = [RESULTS / "round-2/sites/plan.json", *loop.glob("zero-result-*crawls.json")]
    sites = planned_sites(plans, set(zeros))
    corrections = IMPROVEMENTS / "manifest-corrections.json"
    fixes = load(corrections) if corrections.exists() else []
    for path in (IMPROVEMENTS / "manifest-corrections").glob("*.json"):
        fixes.extend(load(path))
    return eligible(zeros, sites, index["hosts"], fixes)
