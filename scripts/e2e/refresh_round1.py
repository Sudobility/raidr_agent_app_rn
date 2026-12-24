"""Publish completed Round 1 comparisons during long-running fix checkpoints."""
import time

from batch import locked
from round1_regressions import publish
from round2 import (BASELINE, FIRST, IMPROVEMENTS, latest_results, load,
                    round1_comparisons, write)


def refresh(cases, comparisons, directory=IMPROVEMENTS, *, latest=None):
    """Update scores during a review or its final drain. The driver owns phase and progress."""
    status = directory / "status.json"
    pending = directory / "fix-pending.json"
    if not status.exists():
        return False
    row = load(status)
    if row.get("phase") != "reviewing" or row.get("total") != len(cases):
        return False
    key = load(pending)["throughNs"] if pending.exists() else None
    checkpoint = directory / "fix-checkpoint.json"
    cutoff = load(checkpoint)["throughNs"] if checkpoint.exists() else 0
    if (key is None and not row.get("drainingRetests")) or (key is not None and key <= cutoff):
        return False
    initial = set(load(directory / "initial-passes.json"))
    if len(initial) != row["initialPassed"] or not initial.issubset(cases):
        return False
    if latest is None:
        latest = latest_results(cases, BASELINE, comparisons)
    if latest.keys() != cases.keys():
        return False
    passes = {i for i, (_, passed, _) in latest.items() if passed}
    cursor = directory / "pass-state.json"
    after = load(cursor)["afterNs"] if cursor.exists() else 0
    reviewed = set()
    for path in (directory / "reviews").glob("*.json"):
        review = load(path)
        if after < review["throughNs"] <= cutoff:
            reviewed.update(review["receipts"])
    if len(reviewed) != row["reviewed"]:
        return False
    updated = dict(row, passed=len(passes), recovered=len(passes - initial),
                   regressed=len(initial - passes), remaining=len(cases.keys() - passes - reviewed))
    if (row != load(status) or (load(pending)["throughNs"] if pending.exists() else None) != key
            or (checkpoint.exists() and load(checkpoint)["throughNs"] != cutoff)):
        return False
    if updated != row:
        write(status, updated)
        print("Published completed comparisons", updated, flush=True)
    return True


def watch():
    cases = {case["id"]: case for case in load(FIRST.with_suffix(".json"))}
    previous = None
    pending_scores = None
    complete = 0
    with locked(IMPROVEMENTS / "score-refresh.lock"):
        while True:
            try:
                status = IMPROVEMENTS / "status.json"
                complete = complete + 1 if load(status).get("phase") == "complete" else 0
                # Allow the continuous driver to take over from the first pass.
                if complete >= 3:
                    return
                paths = round1_comparisons()
                version = {p: p.stat().st_mtime_ns for p in paths}
                if previous != version:
                    scores = {}
                    history = {}
                    latest = latest_results(cases, BASELINE, paths, scores=scores, history=history)
                    if latest.keys() == cases.keys():
                        # Results can change even when the full pass count stays flat.
                        write(IMPROVEMENTS / "scores.json", scores)
                        if (IMPROVEMENTS / "initial-passes.json").exists():
                            publish(cases, history)
                        previous = version
                        pending_scores = latest
                    else:
                        pending_scores = None
                if pending_scores is not None and refresh(cases, paths, latest=pending_scores):
                    pending_scores = None
            except (OSError, ValueError, KeyError) as error:
                print("Score refresh will retry", error, flush=True)
            time.sleep(15)


if __name__ == "__main__":
    watch()
