"""Keep the active local Round 1 repairs and Round 2 coverage running."""
import argparse
from datetime import datetime
import fcntl
import os
import re
import socket
import subprocess
import time

from batch import ROOT
from round2 import IMPROVEMENTS, OUT, RESULTS, load, write

STOP = RESULTS / "stop-watch"
STATE = RESULTS / "watch-status.json"
SCREEN = "/usr/bin/screen"
RETESTS = {"priority": ("raidr-priority-retests", "priority-tests.lock"),
           "followup": ("raidr-priority-followup", "followup-tests.lock"),
           "intent2": ("raidr-intent2-retests", "intent-verify.lock")}


def busy(path):
    if not path.exists():
        return False
    with path.open("r") as handle:
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return True
    return False


def listening(port):
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=3):
            return True
    except ConnectionRefusedError:
        return False
    # A timeout isn't evidence the port is free. Retry on the next tick.


def sessions():
    listing = subprocess.run([SCREEN, "-ls"], capture_output=True, text=True, timeout=15)
    # macOS screen returns 1 even for a valid listing containing stale sockets.
    if listing.returncode and not re.search(r"(?:No|\d+) Sockets? (?:found )?in ", listing.stdout):
        raise RuntimeError("Cannot check local screen sessions")
    return set(re.findall(r"^\s*\d+\.([\w-]+)\s+\((?:Detached|Attached)\)",
                          listing.stdout, re.MULTILINE))


def pending_retests(directory):
    names = set()
    for path in (directory / "fix-retests").glob("*/progress.json"):
        group = path.parent.name.partition("-")[0]
        if group in RETESTS and not (path.parent / "comparison.json").exists():
            names.add(group)
    return names


def commands(first, second, extra):
    """Return only the services still needed by these campaigns."""
    jobs = {}

    def server(name, port, command, log, cwd=ROOT):
        jobs[name] = (port, None, cwd, ["/bin/bash", "-c", 'exec "$@" >> "$LOG" 2>&1',
                                        "server", *command], {"PORT": str(port), "LOG": str(log)})

    def runner(name, lock, script):
        jobs[name] = (None, lock, ROOT, ["/bin/bash", str(script)], {})

    if first:
        server("raidr-e2e-api", 8071, ["/bin/bash", "scripts/e2e/start-api.sh"],
               RESULTS / "optimized-fix-loop/claude-coverage-api.log")
        runner("raidr-round1-pipeline", IMPROVEMENTS / "campaign.lock", IMPROVEMENTS / "continue.sh")
    if first or extra:
        jobs["raidr-round1-score-update"] = (
            None, IMPROVEMENTS / "score-refresh.lock", ROOT,
            ["/bin/bash", "-c", 'exec python3 -B -u scripts/e2e/refresh_round1.py >> "$LOG" 2>&1'],
            {"LOG": str(IMPROVEMENTS / "score-refresh.log")})
    if second or extra:
        server("raidr-priority-api", 8083, ["/bin/bash", "scripts/e2e/start-api.sh"],
               IMPROVEMENTS / "priority-api.log")
    if second:
        runner("raidr-round2-coverage", OUT / "planning.lock", ROOT / "scripts/e2e/round2-background.sh")
    for group in sorted(extra):
        name, lock = RETESTS[group]
        runner(name, IMPROVEMENTS / lock, IMPROVEMENTS / f"verify-{group}.sh")
    if jobs:
        server("raidr-status-8099", 8099, ["bun", "run", "scripts/monitor_server.ts"],
               RESULTS / "dashboard.log", ROOT.parent / "raidr_crawler")
    return jobs


def inspect(jobs, active):
    missing = []
    for name, (port, lock, _, _, _) in jobs.items():
        if port and listening(port):
            continue
        if lock and busy(lock):
            continue
        if name not in active:
            missing.append(name)
    return missing


def watch(once=False):
    absent, retry = set(), {}
    while not STOP.exists():
        try:
            first = load(IMPROVEMENTS / "status.json").get("phase") != "complete"
            second = load(OUT / "status.json").get("phase") != "complete"
            jobs = commands(first, second, pending_retests(IMPROVEMENTS))
            missing = set(inspect(jobs, sessions()))
            if once:
                print("Monitoring", sorted(jobs), "Missing", sorted(missing), flush=True)
                return
            # Require two consecutive misses and honor the wrappers' own retry loops.
            for name in sorted(missing & absent):
                if STOP.exists() or time.monotonic() < retry.get(name, 0):
                    continue
                if name not in inspect({name: jobs[name]}, sessions()):
                    continue
                _, _, cwd, command, extra = jobs[name]
                retry[name] = time.monotonic() + 300
                print(datetime.now(), "Resuming", name, flush=True)
                subprocess.run([SCREEN, "-dmS", name, *command], check=True, timeout=20, cwd=cwd,
                               env={**os.environ, "RAIDR_E2E_ENGINE": "claude", **extra})
            absent = missing
            write(STATE, dict(checkedAt=time.time(), watching=sorted(jobs), missing=sorted(missing)))
            if not jobs:
                return
        except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as error:
            if once:
                raise
            print(datetime.now(), "Will check again", error, flush=True)
        time.sleep(60)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check once without restarting anything")
    args = parser.parse_args()
    if args.check:
        watch(True)
    else:
        with (RESULTS / "watch.lock").open("a") as handle:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            watch()
