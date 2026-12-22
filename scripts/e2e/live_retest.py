"""Run a small live sample and compare it with its original campaign receipts."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import subprocess

from batch import ROOT, save


def score(record, code):
    if code not in (0, 1) or record.get("infrastructure") or "results" not in record:
        return None
    answered = record["results"] > 0
    return {"results": record["results"], "answered": answered,
            "passed": answered and code == 0, "failedChecks": record.get("failedChecks", [])}


def live_retest(campaign, output, affected, controls, api):
    output.mkdir(parents=True, exist_ok=True)
    environment = {**os.environ, "E2E_SCENARIOS": os.environ.get(
        "E2E_SCENARIOS", str(ROOT / "scripts/e2e/scenarios-10000.json")
    )}

    def run(ident):
        _, baseline_code, baseline_outcome = (campaign / f"{ident}.result").read_text().split()
        original = campaign / f"{ident}.json"
        before = json.loads(original.read_text()) if original.exists() else (
            {"results": 0} if baseline_outcome == "RUN_ZERO" else {}
        )
        report = output / f"{ident}.json"
        report.unlink(missing_ok=True)
        with (output / f"{ident}.log").open("w") as log:
            try:
                code = subprocess.run(["bun", "run", "scripts/e2e.ts", "--batch-retry",
                                       f"--id={ident}", f"--api={api}", f"--report={report}",
                                       f"--site-budget={before.get('siteBudget', 3)}"],
                                      cwd=ROOT, env=environment, stdout=log,
                                      stderr=subprocess.STDOUT, timeout=300).returncode
            except subprocess.TimeoutExpired:
                code = 124
        after = json.loads(report.read_text()) if report.exists() else {}
        return {"id": ident, "control": ident in controls, "exitCode": code,
                "before": score(before, int(baseline_code)), "after": score(after, code)}

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(run, dict.fromkeys([*affected, *controls])))
    save(output / "comparison.json", json.dumps(results, indent=2) + "\n")
    for result in results:
        print(f"Live retest {result['id']}: {result['before']} -> {result['after']}", flush=True)
    return results


def finish_fix(manifest_path, agent_report):
    manifest = json.loads(manifest_path.read_text())
    report = json.loads(agent_report.read_text())
    directory = manifest_path.parent
    if report["status"] == "verified":
        receipt_ids = set(manifest["receipts"])
        controls = manifest["controls"][:1]
        affected = list(dict.fromkeys(ident for ident in report.get("retest", [])
                                     if ident in receipt_ids and ident not in controls))[:4]
        if affected:
            output = directory / "fix-retests" / str(manifest["throughNs"])
            try:
                results = live_retest(directory, output, affected, controls,
                                      os.getenv("RAIDR_E2E_RETEST_API", "http://localhost:8071"))
            except (OSError, ValueError) as error:
                results = []
                report["deferred"].append(f"Live retest could not finish: {error}")
            for result in results:
                if not result["after"] or not result["after"]["passed"]:
                    report["deferred"].append(f"{result['id']} did not verify a full pass in {output}")
            report["liveComparison"] = str(output / "comparison.json") if results else None
        else:
            report["deferred"].append("Verified focused checks; no affected live scenario IDs were supplied.")
    save(directory / "fix-last-attempt.json", json.dumps(report, indent=2) + "\n")
    print(f"Checkpoint retest {report['status']}: {report['summary']}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("agent_report", type=Path)
    args = parser.parse_args()
    finish_fix(args.manifest, args.agent_report)
