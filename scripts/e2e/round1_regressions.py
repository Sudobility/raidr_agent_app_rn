"""Explain every comparable Round 1 pass-to-fail transition and plan its retest."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import csv
import io
import json
import os
import re
import time

from site_budget import BUDGET
from batch import ROOT, run_outcome, save
from manifest_gate import planned_sites
from round1_pipeline import pending_jobs
from round2 import BASELINE, FIRST, IMPROVEMENTS, RESULTS, latest_results, load, round1_comparisons, write


def episodes(entries):
    """Keep both the first failure and latest evidence through repeated failures."""
    passing = None
    first = None
    for entry in entries:
        if entry[1]:
            if first:
                yield passing, first, last, entry
                first = None
            passing = entry
        elif passing:
            first = first or entry
            last = entry
    if first:
        yield passing, first, last, None


def timestamp(stamp):
    return datetime.fromtimestamp(stamp / 1e9, timezone.utc).isoformat(timespec="seconds")


def names(values):
    return ", ".join(dict.fromkeys(values))


def run_role(ident, source):
    if source == "receipt":
        return "Campaign"
    match = next((r for r in load(Path(source)) if r["id"] == ident), {})
    if "control" not in match:
        return "Unknown"
    return "Control" if match["control"] else "Target"


def snapshot(ident, event, baseline):
    stamp, _, source = event
    path = (baseline if source == "receipt" else Path(source).parent) / (ident + ".json")
    data = load(path) if path.exists() else {}
    log = path.with_suffix(".log")
    text = log.read_text(errors="replace") if log.exists() else ""
    selection = re.search(r"POST /prepare (.*?) \(\d+ ms\)", text)
    selected = selection[1].split(", ") if selection else []
    calls = [(c["apiHost"], c["tool"], str(c.get("httpStatus") or c.get("status") or "error"))
             for c in data.get("callDetails", []) if c.get("apiHost") and c.get("tool")]
    if not calls:
        calls = [item for line in text.splitlines() if line.strip().startswith("calls:")
                 for item in re.findall(r"([\w.-]+)/([\w.-]+)→(\d+|error)", line)]
    tools = defaultdict(set)
    for host, tool, code in calls:
        tools[host].add(tool)
    plan = path.with_suffix(".plan.json")
    return dict(stamp=stamp, at=timestamp(stamp), report=os.path.relpath(path, ROOT),
                role=run_role(ident, source),
                plan=os.path.relpath(plan, ROOT) if plan.exists() else None,
                budget=data.get("siteBudget"), selected=selected,
                contributors=data.get("resultSites", {}), results=data.get("results"),
                ran=data.get("ran", []), unsupported=data.get("unsupported", []),
                candidates=data.get("candidates", []), checks=data.get("failedChecks", []),
                fields=data.get("formAsks", []), outcome=run_outcome(data),
                status=data.get("callStatuses", {}), calls=list(dict.fromkeys(calls)),
                tools={k: sorted(v) for k, v in tools.items()},
                intentLanguage=(re.findall(r"✗ intent language is \S+ — ([\w-]+)", text) or ["unknown"])[0],
                disconnected="socket connection was closed unexpectedly" in text)


def diagnose(before, now):
    prior = [h for h, count in before["contributors"].items() if count]
    stage = now["outcome"]
    selected = set(now["selected"] or now["ran"] + now["unsupported"])
    dropped = [h for h in prior if selected and h not in selected]
    unsupported = [h for h in prior if h in now["unsupported"]]
    changed = []
    for h in prior:
        old, new = before["tools"].get(h), now["tools"].get(h)
        if old and new and old != new:
            changed.append(f"{h} switched from {names(old)} to {names(new)}")
    differences = []
    routing = []
    if dropped and now["candidates"]:
        missing = [h for h in dropped if h not in now["candidates"]]
        omitted = [h for h in dropped if h in now["candidates"]]
        if missing:
            differences.append(f"Previous result sources absent from the candidate list include {names(missing)}.")
            routing.append(f"Check intent, catalog coverage and candidate retrieval for {names(missing)}.")
        if omitted:
            differences.append(f"Prepare omitted previous result sources still listed as candidates ({names(omitted)}).")
            routing.append(f"Replay ranking for {names(omitted)} within the {BUDGET}-site budget.")
    elif dropped:
        differences.append(f"Previous result sources missing from Prepare include {names(dropped)}.")
        routing.append(f"Trace {names(dropped)} through candidate retrieval and ranking.")
    if unsupported:
        differences.append(f"Prepare rejected {names(unsupported)}, which supplied results before.")
    if changed:
        differences.append(". ".join(changed) + ".")
    if before["budget"] and now["budget"] and before["budget"] != now["budget"]:
        differences.append(f"The site budget changed from {before['budget']} to {now['budget']}.")
    if before["budget"] is None:
        count = len(before["selected"])
        differences.append(f"The old run selected {count} sites without a recorded budget." if count else
                           "The old site budget is unknown.")
    providers = names(prior) or "the last passing provider"
    errors = [(h, t, c) for h, t, c in now["calls"] if c == "error" or c.isdigit() and int(c) >= 300]
    failed_calls = names(f"{h}/{t} ({c})" for h, t, c in errors)
    codes = set(now["status"]) | {c for _, _, c in errors}
    checks = names(now["checks"])
    if stage == "PREPARE":
        if now["fields"]:
            fields = names(now["fields"])
            kind = "Required input"
            reason = f"Prepare stopped because {fields} required user input."
            action = (f"Replay Prepare and compare how {providers} bound {fields} on the passing run. "
                      "Use only information present in the request or authorized context. "
                      "If unavailable, select a relevant tool that does not require the missing input.")
        elif "sign" in checks:
            kind = "Access required"
            reason = f"Prepare failed the access check ({checks})."
            action = f"Inspect the access requirements for {providers} and find a supported public operation."
        else:
            kind = "Unsupported selection"
            reason = f"Prepare found no usable operation on {names(now['unsupported'] or now['selected']) or 'the selected sites'}."
            action = (f"Compare the passing tools on {providers} with the current selection. "
                      "Check operation and market support, then repair routing or the tool description and replay Prepare.")
    elif stage == "DONE_ITEMS":
        kind = "Failed checks"
        reason = f"{now['results']} results failed validation ({checks})."
        steps = []
        if "intent language" in checks:
            reason += f" Intent reported {now['intentLanguage']}."
            steps.append("Replay Intent against the original text and locale, then correct the language decision.")
        if "results are in" in checks:
            steps.append(f"Compare the output language from {names(now['contributors'])} and prioritize matching editions.")
        if "page URLs" in checks:
            steps.append(f"Trace page URLs from {names(now['contributors'])} to source fields. "
                         "Verify the site's canonical HTTPS link before changing extraction.")
        action = " ".join(steps) or f"Reproduce and repair the failing check on {providers}."
    elif stage == "RUN_ZERO":
        active = names(now["ran"]) or "the selected providers"
        if dropped or unsupported:
            kind = "Empty after provider change"
        elif changed:
            kind = "Empty after tool change"
        elif errors:
            kind = "Empty with call errors"
        else:
            kind = "Empty response or extraction"
        reason = f"{active} produced no items."
        if errors:
            reason += f" The run also recorded {failed_calls}."
        elif now["status"]:
            reason += " Recorded call statuses were " + names(f"{k} × {v}" for k,v in now["status"].items()) + "."
        action = (f"Compare the passing search on {providers} with the latest query and filters offline. "
                  "Inspect saved response items before extraction. Verify the manifest's field mapping if raw items exist, "
                  "or identify a source covering the request if the source itself is empty.")
    elif now["disconnected"]:
        kind = "Interrupted run"
        reason = "The local API socket closed before Run completed."
        action = "Check the API health and retry the interrupted stream through the batch recovery path."
    else:
        reason = ("Every attempted site failed." if stage == "RUN_ALLFAIL" else "Run did not complete successfully.")
        reason += f" Calls recorded {failed_calls}." if failed_calls else f" Inspect {names(now['ran']) or providers}."
        if codes & {"429", "503", "629"}:
            kind = "Provider cooldown signal"
            action = ("Check upstream availability and the shared request budget. Respect the cooldown and "
                      "retry after the provider recovers. Inspect the fallback if the failure repeats.")
            if any(h == "nominatim.openstreetmap.org" for h, _, _ in errors):
                action = ("Check the Nominatim cooldown and the fallback logs separately. "
                          "Verify the shared one-request-per-second limit and respect Retry-After. "
                          "Confirm a relevant fallback works before rerunning the original query.")
        elif codes & {"400", "404", "405", "415", "422"}:
            kind = "Request or endpoint error"
            action = ("Compare the failed operation with the captured working request. Verify method, path, "
                      "required fields and encoding. Replay locally and confirm the corrected operation is published.")
        elif codes & {"401", "403"}:
            kind = "Provider access failure"
            action = "Check public access and authorization requirements. Route to an accessible equivalent if necessary."
        else:
            kind = "Provider or transport failure"
            action = (f"Inspect response and timeout evidence for {names(now['ran']) or providers}. "
                      "Check connectivity and decoding separately before changing requests or retrying.")
    if routing and stage != "DONE_ITEMS":
        action = " ".join([*routing, "Check relevance before restoring a source.", action])
    return kind, " ".join([reason, *differences]), action


def prior_blockers(directory, receipts, cutoff):
    """Give the next fixer the last specific finding for each unresolved ID."""
    remaining = set(receipts)
    findings = []
    paths = [p for p in (directory / "fix-deferred").glob("*.json")
             if p.stem.isdigit() and int(p.stem) < cutoff]
    for path in sorted(paths, key=lambda p: int(p.stem), reverse=True):
        if not remaining:
            break
        for reason in load(path).get("deferred", []):
            if reason.startswith("Still needs review"):
                continue
            ids = remaining.intersection(token.rstrip(".") for token in re.findall(r"[\w.-]+", reason))
            if ids:
                findings.append(dict(ids=sorted(ids), finding=reason, checkpoint=path.stem))
                remaining.difference_update(ids)
    return findings


def schedule(directory):
    pending = defaultdict(list)
    paths = pending_jobs(directory) + list(directory.glob("fix-retests/*/publication.json"))
    for p in paths:
        if (p.parent / "verified.json").exists():
            continue
        job = load(p)
        for ident in job["affected"]:
            pending[ident].append(p.parent.name)
    return pending


def build(cases, history, initial, baseline, directory, sites=None):
    pending = schedule(directory)
    path = directory / "manifest-ready.json"
    ready = load(path) if path.exists() else {}
    previous = {i: item for item in prior_blockers(directory, history, time.time_ns())
                for i in item["ids"]}
    records = []
    for ident, entries in history.items():
        for passed, first, last, recovered in episodes(entries):
            old = snapshot(ident, passed, baseline)
            now = snapshot(ident, last, baseline)
            kind, reason, action = diagnose(old, now)
            opening = now if first == last else snapshot(ident, first, baseline)
            candidates = sorted((sites or {}).get(ident, []))
            queued = pending.get(ident, [])
            if recovered:
                status = "Recovered"
                trigger = "A later comparable run passed all checks. Reopen only on a new failure."
            elif now["outcome"] == "RUN_ZERO":
                proof = ready.get(ident, {})
                if proof.get("stamp") == last[0]:
                    status = "Manifest ready"
                    trigger = f"Verify {proof['host']} supports this request and run after publication."
                else:
                    status = "Waiting for manifest"
                    trigger = ("Hold live tests until a new relevant site or a verified correction to the failed "
                               "manifest is published for this case.")
                    if not candidates:
                        trigger += " Identify a matching provider and link its crawl to this exact scenario."
            elif queued:
                status = "Retest queued"
                trigger = f"Check the live result of batch {names(queued)} before another attempt."
            else:
                status = "Needs investigation" if kind.startswith("Provider") else "Needs repair"
                trigger = "Retest after the provider or fallback is verified." if kind.startswith("Provider") else (
                    "Retest after focused checks verify the repair.")
            case = cases[ident]
            finding = previous.get(ident) if not recovered else None
            records.append(dict(id=ident, language=case["lang"], request=case["request"],
                                cohort="Initial pass" if ident in initial else "Later pass",
                                status=status, category=kind, reason=reason, nextAction=action, trigger=trigger,
                                retest=f"Run {ident} with the original request, locale, location and {BUDGET}-site budget. "
                                       "Require relevant results and every original check to pass.",
                                lastPass=old, firstFailure=opening, latestFailure=now,
                                previousFinding=finding["finding"] if finding else None,
                                findingCheckpoint=finding["checkpoint"] if finding else None,
                                firstReason=diagnose(old, opening)[1], candidateSites=candidates,
                                pendingBatches=queued if not recovered else [],
                                recoveredAt=timestamp(recovered[0]) if recovered else None,
                                recoveryReport=snapshot(ident, recovered, baseline)["report"] if recovered else None))
    return sorted(records, key=lambda r: (bool(r["recoveredAt"]), r["status"] == "Waiting for manifest",
                                         r["category"], r["id"], r["firstFailure"]["stamp"]))


def publish(cases, history, directory=IMPROVEMENTS, baseline=BASELINE):
    initial = set(load(directory / "initial-passes.json"))
    ids = {i for i, entries in history.items() if any(episodes(entries))}
    plans = [RESULTS / "round-2/sites/plan.json", *(RESULTS / "optimized-fix-loop").glob("zero-result-*crawls.json")]
    sites = defaultdict(list)
    if ids:
        for domain, members in planned_sites(plans, ids).items():
            for i in members:
                sites[i].append(domain)
    records = build(cases, history, initial, baseline, directory, sites)
    active = {r["id"]: r for r in records if not r["recoveredAt"]}
    expected = {i for i, rows in history.items() if not rows[-1][1] and any(r[1] for r in rows)}
    if (set(active) != expected or cases.keys() != history.keys()
            or not initial.issubset({i for i, rows in history.items() if any(r[1] for r in rows)})):
        raise ValueError("Regression history is incomplete")
    meta = dict(updated=timestamp(time.time_ns()), episodes=len(records),
                open=len(active), initialLosses=len(initial & active.keys()),
                laterLosses=len(active.keys() - initial), byStatus=Counter(r["status"] for r in active.values()),
                byCause=Counter(r["category"] for r in active.values()),
                firstFailureRole=Counter(r["firstFailure"]["role"] for r in active.values()))
    report = dict(summary=meta, records=records)
    write(directory / "regressions.json", report)
    save(directory / "regressions.csv", spreadsheet(records))
    template = Path(__file__).with_name("regressions.html").read_text()
    embedded = json.dumps(report, ensure_ascii=False).replace("<", "\\u003c")
    save(directory / "regressions.html", template.replace("REPLACE_WITH_REPORT", embedded))
    return active


def spreadsheet(records):
    stream = io.StringIO()
    keys = ["id", "language", "request", "cohort", "status", "category", "reason", "nextAction",
            "trigger", "retest", "previousFinding", "findingCheckpoint", "firstReason", "recoveredAt", "recoveryReport"]
    columns = keys + ["lastPass", "firstFailure", "firstFailureRole", "latestFailure", "previousSources", "latestSites",
                      "calls", "candidateSites", "previousReport", "failureReport", "savedPlan"]
    writer = csv.DictWriter(stream, fieldnames=columns)
    writer.writeheader()
    for r in records:
        old, new = r["lastPass"], r["latestFailure"]
        row = {k:r[k] for k in keys}
        row.update(lastPass=old["at"], firstFailure=r["firstFailure"]["at"], latestFailure=new["at"],
                   firstFailureRole=r["firstFailure"]["role"],
                   previousSources=names(old["contributors"]), latestSites=names(new["selected"]),
                   calls=names(f"{h}/{t} ({c})" for h,t,c in new["calls"]),
                   candidateSites=names(r["candidateSites"]), previousReport=old["report"],
                   failureReport=new["report"], savedPlan=new["plan"])
        writer.writerow({k: "'" + v if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@")) else v
                         for k,v in row.items()})
    return "\ufeff" + stream.getvalue()


if __name__ == "__main__":
    cases = {r["id"]: r for r in load(FIRST.with_suffix(".json"))}
    history = {}
    latest_results(cases, BASELINE, round1_comparisons(), history=history)
    print(f"Published {len(publish(cases, history))} open regressions")
