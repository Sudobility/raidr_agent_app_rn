"""Resume a native E2E batch. Exit 3 from e2e.ts pauses dispatch across workers."""
import argparse
from collections import Counter, defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from threading import Event
import time

from checkpoint import fix_checkpoint
from site_budget import BUDGET

ROOT = Path(__file__).resolve().parents[2]
NETWORK_FAILURE = re.compile(
    r"API not reachable|socket connection was closed|ECONNREFUSED|ConnectionRefused|"
    r"ENOTFOUND|ETIMEDOUT|ECONNRESET|Unable to connect|securetoken\.googleapis\.com"
)


@contextmanager
def locked(path):
    with path.open("a") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield


def save(path, contents):
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as f:
        f.write(contents)
    os.replace(f.name, path)


class EngineGate:
    def __init__(self, directory, initial_delay=60, max_delay=900):
        self.state = directory / "engine-outage.json"
        self.lock = directory / "engine-outage.lock"
        self.initial_delay = initial_delay
        self.max_delay = max_delay
        self.database_unavailable = Event()

    def postpone(self, scenario, delay):
        save(self.state, json.dumps({"scenario": scenario, "delay": delay,
                                     "nextProbe": time.time() + delay}) + "\n")

    def run(self, scenario, attempt):
        """attempt returns True only when infrastructure prevented scoring."""
        while not self.database_unavailable.is_set():
            with locked(self.lock):
                if self.database_unavailable.is_set():
                    return
                if self.state.exists():
                    state = json.loads(self.state.read_text())
                    wait = state["nextProbe"] - time.time()
                    if wait <= 0:
                        # Only this worker can probe until the attempt finishes.
                        if not attempt():
                            if not self.database_unavailable.is_set():
                                self.state.unlink()
                                print(f"Engine recovered on {scenario}", flush=True)
                            return
                        self.postpone(scenario, min(self.max_delay, 2 * state["delay"]))
                        continue
                else:
                    wait = None
            if wait is not None:
                self.database_unavailable.wait(min(wait, self.initial_delay))
                continue

            # Normal operation: concurrent calls are made outside the lock.
            if not attempt():
                return
            with locked(self.lock):
                if not self.state.exists():
                    self.postpone(scenario, self.initial_delay)
                    print(f"Engine outage on {scenario}; pausing batch dispatch", flush=True)


def current_result(directory, case):
    receipt = directory / (case["id"] + ".result")
    if not receipt.exists():
        return False
    fields = receipt.read_text().strip().split("\t")
    if len(fields) != 3 or fields[0] != case["id"] or fields[1] == "3":
        return False
    transcript = directory / (case["id"] + ".log")
    if not transcript.exists():
        return False
    with transcript.open(errors="replace") as f:
        for line in f:
            if line.startswith("━━ "):
                return line.rstrip("\n").endswith(': "' + case["request"] + '"')
    return False


def run_outcome(data):
    if data.get("results", 0) > 0:
        return "DONE_ITEMS"
    if data.get("stage") == "prepare":
        return "PREPARE"
    if data.get("stage") == "run":
        detail = data.get("stageDetail") or ""
        if detail.startswith("every site failed"):
            return "RUN_ALLFAIL"
        if detail.startswith("sites ran but returned 0 items"):
            return "RUN_ZERO"
    return "OTHER"


def campaign_status(directory, cases):
    def lookup(case):
        if current_result(directory, case):
            receipt = directory / (case["id"] + ".result")
            _, exit_code, outcome = receipt.read_text().strip().split("\t")
            return outcome, exit_code == "0" and outcome == "DONE_ITEMS"
    return summarize_cases(cases, lookup)


def summarize_cases(cases, lookup):
    by_language = defaultdict(Counter)
    for case in cases:
        counts = by_language[case.get("lang", "en")]
        counts["total"] += 1
        result = lookup(case)
        if result is None:
            counts["pending"] += 1
            continue
        counts["recorded"] += 1
        outcome, passed = result
        counts[outcome] += 1
        if passed:
            counts["answeredWithPassingChecks"] += 1
    total = Counter()
    for counts in by_language.values():
        total.update(counts)
    return {"total": total, "languages": dict(sorted(by_language.items()))}


def interleave_categories(ids, cases):
    by_category = defaultdict(deque)
    for ident in ids:
        by_category[cases[ident].get("category")].append(ident)
    categories = deque(by_category.values())
    while categories:
        category = categories.popleft()
        yield category.popleft()
        if category:
            categories.append(category)


def run_case(directory, case, api, force, gate, through="run", site_budget=BUDGET):
    if gate.database_unavailable.is_set():
        return
    ident = case["id"]
    with locked(directory / (ident + ".lock")):
        if not force and current_result(directory, case):
            return
        with tempfile.TemporaryDirectory(dir=directory) as temp:
            report = Path(temp) / "report.json"
            log = Path(temp) / "transcript.log"
            plan = Path(temp) / "plan.json"

            def attempt():
                report.unlink(missing_ok=True)
                with log.open("w") as output:
                    try:
                        rc = subprocess.run(
                            ["bun", "run", "scripts/e2e.ts", "--batch-retry", "--id=" + ident,
                             "--api=" + api, "--report=" + str(report), "--through=" + through,
                             f"--site-budget={site_budget}",
                             *(["--reuse-plan=" + str(plan)] if through != "intent" else [])],
                            cwd=ROOT, stdout=output, stderr=subprocess.STDOUT,
                            timeout=300,
                        ).returncode
                    except subprocess.TimeoutExpired:
                        rc = 124
                transcript = log.read_text(errors="replace")
                data = json.loads(report.read_text()) if report.exists() else {}
                if rc == 4:
                    gate.database_unavailable.set()
                    save(directory / (ident + ".infra.log"), transcript)
                    return False
                # Authentication or startup can fail before e2e.ts writes a
                # scenario report. Such a failure cannot close a pending retry.
                timed_out_in_case = rc == 124 and any(
                    line.startswith("━━ " + ident + " ") or line.startswith("━━ " + ident + ":")
                    for line in transcript.splitlines()
                )
                if rc == 3 or (not data and (not timed_out_in_case or NETWORK_FAILURE.search(transcript))):
                    save(directory / (ident + ".infra.log"), transcript)
                    return True
                if rc == 124:
                    outcome = "TIMEOUT"
                elif through != "run":
                    outcome = "STAGE_PASS" if rc == 0 else "STAGE_FAIL"
                else:
                    outcome = run_outcome(data)
                os.replace(log, directory / (ident + ".log"))
                if through == "run" and plan.exists() and (rc != 0 or outcome != "DONE_ITEMS"):
                    os.replace(plan, directory / (ident + ".plan.json"))
                save(directory / (ident + ".json"), json.dumps({
                    **data, "id": ident, "exitCode": rc, "outcome": outcome,
                }, ensure_ascii=False) + "\n")
                save(directory / (ident + ".result"), f"{ident}\t{rc}\t{outcome}\n")
                return False

            gate.run(ident, attempt)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", nargs="*")
    parser.add_argument("--ids-file", type=Path, help="Run only the scenario IDs listed in this file, one per line.")
    parser.add_argument("--api", default="http://localhost:8071")
    parser.add_argument("--site-budget", type=int, choices=range(1, 9), default=BUDGET,
                        help="Maximum sites tried per scenario (default: %(default)s).")
    parser.add_argument("--results", required=True, type=Path)
    parser.add_argument("--through", choices=("intent", "route", "prepare", "run"), default="run",
                        help="Stop after a stage and track partial results separately.")
    parser.add_argument("--status", action="store_true", help="Summarize current receipts without running any cases.")
    parser.add_argument("--wave-size", type=int, help="Checkpoint progress after this many queued cases.")
    parser.add_argument("--status-file", type=Path, help="Write a campaign-wide status snapshot at each checkpoint.")
    parser.add_argument("--interleave-categories", action="store_true",
                        help="Spread categories across workers while keeping their internal order.")
    parser.add_argument("--fix-command", type=Path,
                        help="Run this executable with a receipt summary after each completed wave.")
    parser.add_argument("--fix-since", type=int,
                        help="Initial reviewed receipt timestamp in Unix nanoseconds, before any saved fix checkpoint.")
    args = parser.parse_args()
    source = Path(os.environ.get("E2E_SCENARIOS", ROOT / "scripts/e2e/scenarios-10000.json")).resolve()
    os.environ["E2E_SCENARIOS"] = str(source)
    cases = {s["id"]: s for s in json.loads(source.read_text())}
    if args.ids_file is not None:
        if args.ids:
            parser.error("use either positional IDs or --ids-file")
        requested = args.ids_file.read_text().splitlines()
        if not requested:
            parser.error("the scenario ID list is empty")
    else:
        requested = args.ids or cases
    ids = list(dict.fromkeys(requested))
    if any(i not in cases or not re.fullmatch(r"[\w.-]+", i) for i in ids):
        parser.error("invalid or unknown scenario ID")
    if args.wave_size is not None and args.wave_size < 1:
        parser.error("--wave-size must be positive")
    if args.fix_command and (args.through != "run" or not args.wave_size or args.status):
        parser.error("--fix-command needs a full run and --wave-size")
    if args.fix_since is not None and (not args.fix_command or args.fix_since < 0):
        parser.error("--fix-since needs --fix-command and a nonnegative timestamp")
    directory = args.results.resolve()
    if args.through != "run":
        directory /= "through-" + args.through
    if args.status:
        print(json.dumps(campaign_status(directory, (cases[i] for i in ids)), indent=2))
        return
    directory.mkdir(parents=True, exist_ok=True)
    if args.status_file:
        args.status_file.parent.mkdir(parents=True, exist_ok=True)
    gate = EngineGate(directory)
    wave_size = args.wave_size or len(ids)
    if (args.fix_command or args.interleave_categories) and not os.getenv("FORCE"):
        ids = [ident for ident in ids if not current_result(directory, cases[ident])]
    if args.interleave_categories:
        ids = list(interleave_categories(ids, cases))

    def process(ident):
        run_case(directory, cases[ident], args.api, bool(os.getenv("FORCE")), gate,
                 args.through, args.site_budget)

    def checkpoint():
        with locked(directory / "fix-checkpoint.lock"):
            fix_checkpoint(directory, cases, args.fix_command.resolve(),
                           args.fix_since or 0, current_result, save, ROOT, args.api)

    if args.fix_command and ((directory / "fix-pending.json").exists() or not ids):
        checkpoint()
    with ThreadPoolExecutor(max_workers=int(os.environ.get("P", "8"))) as pool:
        for offset in range(0, len(ids), wave_size):
            wave = ids[offset:offset + wave_size]
            list(pool.map(process, wave))
            if args.status_file:
                save(args.status_file, json.dumps(campaign_status(directory, cases.values()), indent=2) + "\n")
            if gate.database_unavailable.is_set():
                print("Raidr database unavailable. Stopped the batch; unfinished cases remain pending.", flush=True)
                raise SystemExit(4)
            if args.wave_size:
                print(f"Checked {offset + len(wave)}/{len(ids)} queued cases", flush=True)
            if args.fix_command:
                checkpoint()
    print("BATCH COMPLETE", flush=True)


if __name__ == "__main__":
    main()
