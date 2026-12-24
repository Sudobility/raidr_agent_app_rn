"""Summarize the unreviewed receipts and hand them to the configured fixer."""

from collections import Counter, defaultdict
import json
import os
from pathlib import Path
import subprocess
import tempfile


def failure_kind(record):
    outcome = record["outcome"]
    if outcome in {"RUN_ALLFAIL", "OTHER"} and record.get("stage") == "run":
        calls = record.get("callStatuses") or {}
        if set(calls) == {"403"} and calls["403"] > 0 and record.get("results") == 0:
            return "all recorded calls returned HTTP 403"
    if outcome == "RUN_ZERO" and record.get("stage") == "run" and record.get("results") == 0:
        calls = record.get("callStatuses") or {}
        if calls and all(len(code) == 3 and code.isdigit() and code.startswith("2") and count > 0
                         for code, count in calls.items()):
            return "zero results with only HTTP 2xx calls"
    if outcome == "PREPARE":
        if record.get("formAsks"):
            return "form requires input"
        if record.get("signInRequired"):
            return "sign-in required"
        if record.get("unsupported") and not record.get("ran"):
            return "selected sites unsupported"
    if outcome == "DONE_ITEMS":
        return "results with failed checks"
    return outcome


def read_attempt(path, pending):
    try:
        if path.stat().st_mtime_ns >= pending.stat().st_mtime_ns:
            result = json.loads(path.read_text())
            if (isinstance(result, dict) and result.get("status") in
                    ("verified", "no-action", "deferred", "blocked")
                    and isinstance(result.get("summary"), str)
                    and isinstance(result.get("deferred", []), list)):
                return result
    except (OSError, ValueError):
        pass
    return None


def finish_checkpoint(directory, pending, state, manifest, result, save):
    if result and (result.get("deferred") or result["status"] in {"deferred", "blocked"}):
        backlog = directory / "fix-deferred"
        backlog.mkdir(exist_ok=True)
        result = {**result, "deferred": result.get("deferred") or [result["summary"]]}
        record = backlog / f"{manifest['throughNs']}.json"
        save(record, json.dumps({"review": manifest, **result}, indent=2) + "\n")
        print(f"Checkpoint findings deferred to {record}; continuing dispatch.", flush=True)
    save(state, json.dumps({"throughNs": manifest["throughNs"],
                            "receipts": len(manifest["receipts"])}) + "\n")
    pending.unlink(missing_ok=True)


def new_receipts(directory, cases, cutoff, current_result):
    reviewed = []
    groups = defaultdict(dict)
    counts = Counter()
    controls = {}
    through = cutoff

    for receipt in sorted(directory.glob("*.result")):
        stamp = receipt.stat().st_mtime_ns
        case = cases.get(receipt.stem)
        if stamp <= cutoff or case is None or not current_result(directory, case):
            continue
        ident, code, outcome = receipt.read_text().strip().split("\t")
        through = max(through, stamp)
        reviewed.append(ident)
        counts[outcome] += 1
        lang = case.get("lang", "en")
        if code == "0" and outcome == "DONE_ITEMS":
            controls.setdefault(lang, ident)
            continue
        report = receipt.with_suffix(".json")
        record = json.loads(report.read_text()) if report.exists() else {}
        group = (failure_kind({**record, "outcome": outcome}), case.get("category", "other"))
        groups[group].setdefault(lang, []).append(ident)

    if not reviewed:
        return
    clusters = [
        {"reason": reason, "category": category,
         "count": sum(map(len, languages.values())),
         "byLanguage": languages}
        for (reason, category), languages in groups.items()
    ]
    return {"fromNs": cutoff, "throughNs": through, "receipts": reviewed,
            "outcomes": counts, "groups": sorted(clusters, key=lambda group: -group["count"]),
            "controls": list(controls.values())}


def fix_checkpoint(directory, cases, command, initial_cutoff, current_result, save, root,
                   api="http://localhost:8071", *, review=None, enqueue=None):
    state = directory / "fix-checkpoint.json"
    pending = directory / "fix-pending.json"
    last_attempt = directory / "fix-last-attempt.json"
    awaiting_retest = directory / "fix-awaiting-retest.json"
    cutoff = json.loads(state.read_text())["throughNs"] if state.exists() else initial_cutoff
    if pending.exists():
        previous = json.loads(pending.read_text())
        result = read_attempt(last_attempt, pending)
        if not result and previous["throughNs"] > cutoff and awaiting_retest.exists():
            saved = json.loads(awaiting_retest.read_text())
            if saved["throughNs"] == previous["throughNs"]:
                from live_retest import finish_fix
                finish_fix(pending, awaiting_retest, api, cases, enqueue=enqueue)
                result = read_attempt(last_attempt, pending)
        if result and previous["throughNs"] > cutoff:
            finish_checkpoint(directory, pending, state, previous, result, save)
            awaiting_retest.unlink(missing_ok=True)
            cutoff = previous["throughNs"]
    if review is not None:
        # A follow-up review reuses old evidence. Its own cursor is independent
        # of the timestamps of the original campaign's receipts.
        manifest = review if review["throughNs"] > cutoff else None
    else:
        manifest = new_receipts(directory, cases, cutoff, current_result)
    if not manifest:
        pending.unlink(missing_ok=True)
        return
    save(pending, json.dumps(manifest, indent=2) + "\n")
    result = None
    through = manifest["throughNs"]
    if manifest["groups"]:
        print(f"Checkpoint fix: {len(manifest['receipts'])} receipts, "
              f"{len(manifest['groups'])} failure groups", flush=True)
        error = None
        try:
            with tempfile.TemporaryDirectory(dir=directory) as scratch:
                report = Path(scratch).resolve() / "fix.json"
                completed = subprocess.run(
                    [str(command), str(pending)], cwd=root, timeout=1800,
                    env={**os.environ, "RAIDR_E2E_RETEST_API": api,
                         "RAIDR_E2E_FIX_REPORT": str(report)})
                if completed.returncode:
                    error = f"Checkpoint fixer exited with code {completed.returncode}"
                elif report.is_file():
                    from live_retest import finish_fix
                    # Persist targets before the first request so a restart can replay the
                    # same attempted cases even if the next fixer would pick different ones.
                    targets = {**json.loads(report.read_text()), "throughNs": through}
                    save(awaiting_retest, json.dumps(targets, indent=2) + "\n")
                    finish_fix(pending, awaiting_retest, api, cases, enqueue=enqueue)
                    awaiting_retest.unlink(missing_ok=True)
        except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
            if enqueue and awaiting_retest.exists():
                raise  # Preserve the original targets until the job is durable.
            error = f"Checkpoint fixer could not finish: {exc}"
        result = read_attempt(last_attempt, pending)
        if error and (not result or result["status"] not in {"blocked", "deferred"}):
            result = {"status": "deferred", "summary": error,
                      "deferred": [*(result or {}).get("deferred", []), error]}
    finish_checkpoint(directory, pending, state, manifest, result, save)
