"""Resume a native E2E batch. Exit 3 from e2e.ts pauses dispatch across workers."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time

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

    def postpone(self, scenario, delay):
        save(self.state, json.dumps({"scenario": scenario, "delay": delay,
                                     "nextProbe": time.time() + delay}) + "\n")

    def run(self, scenario, attempt):
        """attempt returns True only when infrastructure prevented scoring."""
        while True:
            with locked(self.lock):
                if self.state.exists():
                    state = json.loads(self.state.read_text())
                    wait = state["nextProbe"] - time.time()
                    if wait <= 0:
                        # Only this worker can probe until the attempt finishes.
                        if not attempt():
                            self.state.unlink()
                            print(f"Engine recovered on {scenario}", flush=True)
                            return
                        self.postpone(scenario, min(self.max_delay, 2 * state["delay"]))
                        continue
                else:
                    wait = None
            if wait is not None:
                time.sleep(min(wait, self.initial_delay))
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


def run_case(directory, case, api, force, gate):
    ident = case["id"]
    with locked(directory / (ident + ".lock")):
        if not force and current_result(directory, case):
            return
        with tempfile.TemporaryDirectory(dir=directory) as temp:
            report = Path(temp) / "report.json"
            log = Path(temp) / "transcript.log"

            def attempt():
                report.unlink(missing_ok=True)
                with log.open("w") as output:
                    try:
                        rc = subprocess.run(
                            ["bun", "run", "scripts/e2e.ts", "--batch-retry", "--id=" + ident,
                             "--api=" + api, "--report=" + str(report)],
                            cwd=ROOT, stdout=output, stderr=subprocess.STDOUT,
                            timeout=300,
                        ).returncode
                    except subprocess.TimeoutExpired:
                        rc = 124
                transcript = log.read_text(errors="replace")
                data = json.loads(report.read_text()) if report.exists() else {}
                # Authentication or startup can fail before e2e.ts writes a
                # scenario report. Such a failure cannot close a pending retry.
                timed_out_in_case = rc == 124 and any(
                    line.startswith("━━ " + ident + " ") or line.startswith("━━ " + ident + ":")
                    for line in transcript.splitlines()
                )
                if rc == 3 or (not data and (not timed_out_in_case or NETWORK_FAILURE.search(transcript))):
                    save(directory / (ident + ".infra.log"), transcript)
                    return True
                stage = data.get("stage")
                if rc == 124:
                    outcome = "TIMEOUT"
                elif data.get("results", 0) > 0:
                    outcome = "DONE_ITEMS"
                elif stage == "prepare":
                    outcome = "PREPARE"
                elif stage == "run" and data.get("stageDetail", "").startswith("every site failed"):
                    outcome = "RUN_ALLFAIL"
                elif stage == "run" and data.get("stageDetail", "").startswith("sites ran but returned 0 items"):
                    outcome = "RUN_ZERO"
                else:
                    outcome = "OTHER"
                os.replace(log, directory / (ident + ".log"))
                save(directory / (ident + ".result"), f"{ident}\t{rc}\t{outcome}\n")
                return False

            gate.run(ident, attempt)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", nargs="*")
    parser.add_argument("--ids-file", type=Path, help="Run only the scenario IDs listed in this file, one per line.")
    parser.add_argument("--api", default="http://localhost:8071")
    parser.add_argument("--results", required=True, type=Path)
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
    directory = args.results.resolve()
    directory.mkdir(parents=True, exist_ok=True)
    gate = EngineGate(directory)
    with ThreadPoolExecutor(max_workers=int(os.environ.get("P", "3"))) as pool:
        list(pool.map(lambda i: run_case(directory, cases[i], args.api, bool(os.getenv("FORCE")), gate), ids))
    print("PASS COMPLETE", flush=True)


if __name__ == "__main__":
    main()
