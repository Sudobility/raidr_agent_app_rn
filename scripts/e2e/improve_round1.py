"""Review unresolved Round 1 cases after the final coverage checkpoint."""
import argparse
from collections import Counter, defaultdict
import os
from pathlib import Path
import re
import time

from batch import ROOT, current_result, locked, run_outcome, save
from checkpoint import failure_kind, fix_checkpoint
from round2 import (BASELINE, FIRST, HERE, IMPROVEMENTS, RESULTS, latest_results,
                    load, round1_comparisons, write)


def coverage_done(loop, campaign, total):
    try:
        counts = load(loop / "status.json")["total"]
        if counts["total"] != total or counts["recorded"] != total or counts.get("pending"):
            return False
        if any((campaign / name).exists() for name in ("fix-pending.json", "fix-awaiting-retest.json")):
            return False
        with (loop / "coverage.log").open("rb") as log:
            log.seek(max(0, os.fstat(log.fileno()).st_size - 128))
            return log.read().splitlines()[-1:] == [b"BATCH COMPLETE"]
    except FileNotFoundError:
        return False


def evidence(ident, source):
    receipt = BASELINE / (ident + ".result")
    if source == "receipt":
        report = receipt.with_suffix(".json")
        return receipt.read_text().split()[2], load(report) if report.exists() else {}, report
    report = Path(source).parent / (ident + ".json")
    data = load(report)
    outcome = run_outcome(data)
    return outcome, data, report


def next_review(cases, latest, reviewed, cutoff, wave_size=120, *, prioritize=None, attempted=()):
    """Keep related failures together, even when a group crosses the wave boundary."""
    groups = defaultdict(lambda: defaultdict(list))
    priority = set()
    controls = defaultdict(list)
    reasons = Counter()
    outcomes, reports = {}, {}
    for ident, (_, passed, source) in latest.items():
        case = cases[ident]
        lang = case["lang"]
        if passed:
            controls[lang].append(ident)
        elif ident not in reviewed:
            outcome, record, report = evidence(ident, source)
            reason = failure_kind(dict(record, outcome=outcome))
            # Keep the original priority cohorts in scope if a retest moved
            # their failure downstream. A successful recovery stays closed.
            if outcome in {"PREPARE", "DONE_ITEMS", "OTHER", "RUN_ALLFAIL"}:
                priority.add(ident)
            elif source != "receipt":
                receipt = BASELINE / (ident + ".result")
                if receipt.exists():
                    _, code, original = receipt.read_text().split()
                    if original in {"PREPARE", "OTHER"} or (original == "DONE_ITEMS" and code != "0"):
                        priority.add(ident)
            reasons[reason] += 1
            groups[reason, case["category"], ident in priority][lang].append(ident)
            outcomes[ident] = outcome
            if source != "receipt":
                reports[ident] = str(report)
    if not groups:
        return None

    ordered = list(groups)
    def rank(key):
        return (-reasons[key[0]], key[0], -sum(map(len, groups[key].values())), key[1])

    ordered.sort(key=rank)
    if prioritize is not None:
        from round1_focus import focus, rank_groups
        unreviewed = {i: latest[i] for i in outcomes}
        details = focus({"receipts": list(outcomes)}, unreviewed, prioritize)
        ordered = [g["key"] for g in rank_groups(
            [dict(key=k, byLanguage=groups[k]) for k in ordered], details)]
    # Preserve the priority cohorts and shared-cause ranking. Within each
    # cohort, visit groups that still lack a targeted repair first.
    ordered.sort(key=lambda key: (not key[2], all(
        i in attempted for ids in groups[key].values() for i in ids)))
    ids, clusters = [], []
    for reason, category, focused in ordered:
        if ids and focused != ordered[0][2]:
            break
        languages = groups[reason, category, focused]
        members = [i for values in languages.values() for i in values]
        ids.extend(members)
        clusters.append(dict(reason=reason, category=category, count=len(members), byLanguage=languages))
        if len(ids) >= wave_size:
            break
    active = {(cases[i]["lang"], cases[i]["category"]) for i in ids}
    checks = []
    for lang in sorted({lang for lang, _ in active}):
        if controls[lang]:
            checks.append(min(controls[lang], key=lambda i: ((lang, cases[i]["category"]) not in active, i)))
    return dict(fromNs=cutoff, throughNs=max(cutoff + 1, time.time_ns()), campaign=str(BASELINE),
                withoutPriorAttempt=[i for i in ids if i not in attempted],
                receipts=ids, outcomes=Counter(outcomes[i] for i in ids), groups=clusters,
                controls=checks, latestReports={i: reports[i] for i in ids if i in reports})


def repair_history(directory, after, cutoff):
    """A queued target is an attempt. A control, scan or generic deferral is not."""
    prior, current, explained = set(), set(), set()
    for path in (directory / "fix-retests").glob("*/job.json"):
        if not path.parent.name.isdigit() or int(path.parent.name) > cutoff:
            continue
        affected = load(path).get("affected", [])
        prior.update(affected)
        if int(path.parent.name) > after:
            current.update(affected)
    for path in (directory / "fix-deferred").glob("*.json"):
        if not path.stem.isdigit() or not after < int(path.stem) <= cutoff:
            continue
        for reason in load(path).get("deferred", []):
            if not reason.startswith("Still needs review"):
                explained.update(token.rstrip(".") for token in re.findall(r"[\w.-]+", reason))
    return prior, current, explained


def evidence_version(latest):
    # Do not wake on the driver's own status, logs or review manifests.
    files = [ROOT / path for path in ("src/lib/routeHosts.ts", "src/lib/prepare.ts",
                                      "src/lib/agentFlow.ts", "scripts/e2e.ts")]
    return [max(stamp for stamp, _, _ in latest.values()),
            *[p.stat().st_mtime_ns if p.exists() else 0 for p in files]]


def improve(cases, continuous=False, pipeline=None):
    history = IMPROVEMENTS / "reviews"
    history.mkdir(exist_ok=True)
    status = IMPROVEMENTS / "status.json"
    state = IMPROVEMENTS / "fix-checkpoint.json"
    initial = IMPROVEMENTS / "initial-passes.json"
    cursor = IMPROVEMENTS / "pass-state.json"
    stop = IMPROVEMENTS / "stop-after-pass"
    while True:
        cutoff = load(state)["throughNs"] if state.exists() else 0
        scores = {}
        runs = {}
        latest = latest_results(cases, BASELINE, round1_comparisons(), scores=scores, history=runs)
        if latest.keys() != cases.keys():
            raise RuntimeError("Incomplete or stale Round 1 evidence")
        if scores:
            write(IMPROVEMENTS / "scores.json", scores)
        waiting = {}
        ready = {}
        if pipeline and continuous:
            from manifest_gate import zero_runs, refresh
            zeros = zero_runs(BASELINE, latest)
            ready = refresh(zeros, IMPROVEMENTS) if zeros else {}
            waiting = {i: z["stamp"] for i, z in zeros.items() if i not in ready}
            write(IMPROVEMENTS / "manifest-ready.json", ready)
            write(IMPROVEMENTS / "manifest-wait.json", waiting)
        if pipeline:
            pipeline.dispatch(cutoff, latest=latest)
            if ready and not stop.exists():
                pipeline.published(BASELINE, ready)
        passes = {i for i, (_, passed, _) in latest.items() if passed}
        if not initial.exists():
            write(initial, sorted(passes))
        start = set(load(initial))
        # The dashboard measures net change from the starting set. Also
        # prioritize later recoveries that regressed in a subsequent batch.
        ever_passed = start | {i for i, entries in runs.items() if any(e[1] for e in entries)}
        cycle = load(cursor) if cursor.exists() else dict(number=1, afterNs=0, best=len(start))
        reviewed, revisited = set(), set()
        review = None
        for path in sorted(history.glob("*.json")):
            previous = load(path)
            if previous["throughNs"] <= cycle["afterNs"]:
                continue
            if previous["throughNs"] <= cutoff:
                reviewed.update(previous["receipts"])
                if previous.get("followUp"):
                    revisited.update(previous["receipts"])
            else:
                review = previous
                break
        blocked = pipeline.inflight() if pipeline and continuous else set()
        prior, attempted, explained = repair_history(IMPROVEMENTS, cycle["afterNs"], cutoff)
        parked = set(waiting) | set(ready)
        missing = reviewed - passes - attempted - explained - blocked - parked
        if review is None:
            review = next_review(cases, latest, reviewed | blocked | parked, cutoff,
                                 prioritize=ever_passed if cycle["number"] > 1 else None, attempted=prior)
            # A broad scan can omit cases. Give them a focused follow-up after
            # all groups have had a turn, without starving later groups.
            if not review and continuous and pipeline and missing - revisited and not stop.exists():
                review = next_review(cases, latest, cases.keys() - (missing - revisited), cutoff,
                                     prioritize=ever_passed, attempted=prior)
                if review:
                    review["followUp"] = True
            if review:
                write(history / f"{review['throughNs']}.json", review)
        snapshot = dict(phase="reviewing" if review else "complete", total=len(cases),
                        passNumber=cycle["number"],
                        initialPassed=len(start), passed=len(passes), recovered=len(passes - start),
                        regressed=len(start - passes), reviewed=len(reviewed),
                        attemptedThisPass=len(attempted),
                        reviewedWithoutAttempt=len(reviewed - attempted),
                        waitingForManifest=len(waiting), manifestReady=len(ready),
                        missingDisposition=len(missing),
                        remaining=len(cases.keys() - passes - reviewed),
                        remainingActionable=len(cases.keys() - passes - reviewed - parked - blocked))
        if pipeline and pipeline.futures:
            snapshot["retestBatches"] = len(pipeline.futures)
            snapshot["pendingTargets"] = len(blocked)
            if not review:
                if continuous and not stop.exists() and len(passes) < len(cases):
                    # Only the targets awaiting a verdict are blocked. A slow
                    # batch from any earlier pass must not stall other fixes.
                    if cutoff > cycle["afterNs"] and cases.keys() - passes - blocked - parked:
                        write(cursor, dict(number=cycle["number"] + 1, afterNs=cutoff,
                                           best=max(len(passes), cycle["best"])))
                        continue
                    write(status, dict(snapshot, phase="reviewing", waitingForRetest=True))
                    pipeline.wait_next()
                    continue
                write(status, dict(snapshot, phase="reviewing", drainingRetests=True))
                pipeline.drain()
                continue  # Rescore before deciding whether to start another pass.
        if not review and continuous and len(passes) < len(cases) and not stop.exists():
            version = evidence_version(latest)
            if len(passes) > cycle["best"] or cycle.get("waitingOn", version) != version:
                # Advance only the pass boundary. Preserve the checkpoint cursor,
                # pending retests, original receipts and every previous review.
                write(cursor, dict(number=cycle["number"] + 1, afterNs=cutoff,
                                   best=max(len(passes), cycle["best"])))
                continue
            if "waitingOn" not in cycle:
                write(cursor, dict(cycle, waitingOn=version))
            snapshot.update(phase="reviewing", waitingForEvidence=True)
            write(status, snapshot)
            print("Waiting for changed code or new live results", snapshot, flush=True)
            time.sleep(300)
            continue
        write(status, snapshot)
        print(snapshot, flush=True)
        if review is None:
            return
        options = {"enqueue": pipeline.enqueue} if pipeline else {}
        fix_checkpoint(IMPROVEMENTS, cases, HERE / "fix-checkpoint.sh", 0, current_result,
                       save, ROOT, review=review, **options)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--wait", action="store_true", help="Wait for the coverage batch and final retests.")
    parser.add_argument("--continuous", action="store_true",
                        help="Revisit unresolved Round 1 cases after gains or fresh evidence.")
    parser.add_argument("--retest-workers", type=int, default=8)
    args = parser.parse_args()
    if args.retest_workers < 1:
        parser.error("--retest-workers must be positive")
    os.environ["E2E_RETEST_WORKERS"] = str(args.retest_workers)
    source = FIRST.with_suffix(".json")
    cases = {case["id"]: case for case in load(source)}
    os.environ["E2E_SCENARIOS"] = str(source)
    IMPROVEMENTS.mkdir(parents=True, exist_ok=True)
    with locked(IMPROVEMENTS / "campaign.lock"):
        loop = RESULTS / "optimized-fix-loop"
        if not coverage_done(loop, BASELINE, len(cases)):
            if not args.wait:
                raise SystemExit("Round 1 coverage or its final checkpoint is still running")
            print("Waiting for Round 1 coverage and final retests", flush=True)
            write(IMPROVEMENTS / "status.json", {"phase": "waiting"})
            while not coverage_done(loop, BASELINE, len(cases)):
                time.sleep(15)
        with locked(BASELINE / "fix-checkpoint.lock"):
            from round1_pipeline import RetestPipeline
            pipeline = RetestPipeline(IMPROVEMENTS, cases)
            try:
                improve(cases, continuous=args.continuous, pipeline=pipeline)
            finally:
                pipeline.close()


if __name__ == "__main__":
    main()
