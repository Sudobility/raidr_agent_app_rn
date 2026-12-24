"""Retest affected scenarios and compare them with their original campaign receipts."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import re
import subprocess
from typing import Callable, NamedTuple

from site_budget import retest_budget
from batch import EngineGate, ROOT, current_result, save


def scenario_source():
    return os.environ.get("E2E_SCENARIOS", str(ROOT / "scripts/e2e/scenarios-10000.json"))


def score(record, code):
    if code not in (0, 1) or record.get("infrastructure") or "results" not in record:
        return None
    answered = record["results"] > 0
    return {"results": record["results"], "answered": answered,
            "passed": answered and code == 0, "failedChecks": record.get("failedChecks", [])}


class RetestPlan(NamedTuple):
    ids: list
    saved: set
    verify: Callable
    select: Callable


def live_retest(campaign, output, affected, controls, api, *, gate=None,
                script="scripts/e2e.ts", scenarios=None, resume=False, prepare_only=False):
    from manifest_gate import held_cases
    output.mkdir(parents=True, exist_ok=True)
    environment = {**os.environ, "E2E_SCENARIOS": str(scenarios or scenario_source())}
    completed = output / "completed"
    if resume:
        completed.mkdir(exist_ok=True)
    ids = list(dict.fromkeys([*affected, *controls]))
    saved = {i for i in ids if resume and (completed / f"{i}.json").exists()
             and (output / f"{i}.json").exists()}
    checked, held = set(saved), set()

    def select(blocked):
        # Recheck a repeated ID only once its earlier build has published.
        ready = set(ids) - checked - blocked
        if ready:
            held.update(held_cases(campaign, ready))
            checked.update(ready)
        unused = set()
        if affected and held.issuperset(affected):
            unused = set(controls) - saved - held
        if ready and held:
            save(output / "manifest-hold.json", json.dumps({
                "waitingForManifest": sorted(held), "unusedControls": sorted(unused)
            }, indent=2) + "\n")
            print(f"Held {len(held)} zero-result cases for published manifests", flush=True)
        elif ready and resume:
            (output / "manifest-hold.json").unlink(missing_ok=True)
        eligible = checked - held - unused
        # Do not run controls until at least one target is eligible.
        if affected and eligible.isdisjoint(affected):
            eligible = set()
        return eligible, held | unused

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
                code = subprocess.run(["bun", "run", str(script), "--batch-retry",
                                       f"--id={ident}", f"--api={api}", f"--report={report}",
                                       f"--site-budget={retest_budget(before)}"],
                                      cwd=ROOT, env=environment, stdout=log,
                                      stderr=subprocess.STDOUT, timeout=300).returncode
            except subprocess.TimeoutExpired:
                code = 124
        after = json.loads(report.read_text()) if report.exists() else {}
        if gate and code == 4:
            gate.database_unavailable.set()
        return {"id": ident, "control": ident in controls, "exitCode": code,
                "before": score(before, int(baseline_code)), "after": score(after, code)}

    def compare(ident):
        try:
            if gate is None:
                return run(ident)
            result = None

            def attempt():
                nonlocal result
                result = run(ident)
                return result["exitCode"] == 3 or (
                    result["exitCode"] in (0, 1) and result["after"] is None)

            gate.run(ident, attempt)
            if gate.database_unavailable.is_set():
                raise SystemExit(4)
            return result
        except (OSError, ValueError) as error:
            return {"id": ident, "control": ident in controls, "exitCode": None,
                    "before": None, "after": None, "error": str(error)}

    def verify(ident):
        receipt = completed / f"{ident}.json"
        if resume and receipt.exists() and (output / receipt.name).exists():
            return json.loads(receipt.read_text())
        result = compare(ident)
        if resume and result.get("after") is not None:
            save(receipt, json.dumps(result))
        return result

    if prepare_only:
        return RetestPlan(ids, saved, verify, select)
    allowed, _ = select(set())
    eligible = [i for i in ids if i in allowed or i in saved]
    with ThreadPoolExecutor(max_workers=int(os.environ.get("E2E_RETEST_WORKERS", "2"))) as pool:
        results = list(pool.map(verify, eligible))
    return publish_comparison(output, results)


def publish_comparison(output, results):
    save(output / "comparison.json", json.dumps(results, indent=2) + "\n")
    for result in results:
        print(f"Live retest {result['id']}: {result['before']} -> {result['after']}", flush=True)
    return results


def affected_cases(directory, manifest, report, cases):
    """Only accept earlier cases whose campaign receipt still matches the request."""
    current = set(manifest["receipts"])
    attempted = set(report.get("attempted", []))
    for ident in report["retest"]:
        if ident not in current:
            if cases is None:
                cases = {case["id"]: case for case in json.loads(Path(scenario_source()).read_text())}
            case = cases.get(ident)
            if not case or not current_result(directory, case):
                report["deferred"].append(f"{ident}: no matching campaign receipt for live retest")
                continue
            if ident not in attempted and (directory / f"{ident}.result").read_text().split()[1:] == ["0", "DONE_ITEMS"]:
                continue
        yield ident


def record_comparison(report, output, results):
    hold = output / "manifest-hold.json"
    if hold.exists():
        skipped = json.loads(hold.read_text())
        report.update(skipped)
        report["deferred"].append("Waiting for new or corrected manifests: " +
                                  ", ".join(skipped["waitingForManifest"]))
    scores = {r["id"]: r["after"] for r in results}
    for fix in report.get("fixes", []):
        targets = set(fix["attempted"])
        scored = [scores[i] for i in targets if scores.get(i) is not None]
        fix["outcome"] = dict(targets=len(targets), unscored=len(targets) - len(scored),
                              answered=sum(r["answered"] for r in scored),
                              passed=sum(r["passed"] for r in scored))
    for result in results:
        if result["after"] is None:
            report["deferred"].append(f"{result['id']} had no live score in {output}; retry needed")
        elif not result["after"]["passed"]:
            report["deferred"].append(f"{result['id']} did not verify a full pass in {output}")
    report["liveComparison"] = str(output / "comparison.json") if results else None


def finish_fix(manifest_path, agent_report, api=None, cases=None, *, enqueue=None):
    manifest = json.loads(manifest_path.read_text())
    report = json.loads(agent_report.read_text())
    directory = manifest_path.parent
    campaign = Path(manifest.get("campaign", directory))
    # Keep omitted failures visible even when the fixer returns a partial report.
    covered = {token.rstrip(".") for token in re.findall(r"[\w.-]+", " ".join(report["deferred"]))}
    # Older fixers supplied only retest. A focused check never gates a live attempt.
    nested = [i for fix in report.get("fixes", []) for i in fix["attempted"]]
    report["attempted"] = list(dict.fromkeys([*report.get("attempted", []), *nested]))
    report["retest"] = list(dict.fromkeys([*report.get("attempted", []), *report.get("retest", [])]))
    covered.update(report["retest"])
    for group in manifest.get("groups", []):
        missing = [ident for ids in group.get("byLanguage", {}).values()
                   for ident in ids if ident not in covered]
        if missing:
            report["deferred"].append(
                f"Still needs review ({group['category']}, {group['reason']}): {', '.join(missing)}")
    if report.get("manifestCorrections"):
        records = directory / "manifest-corrections"
        records.mkdir(exist_ok=True)
        save(records / f"{manifest['throughNs']}.json", json.dumps(report["manifestCorrections"]))
    if report["retest"]:
        controls = manifest["controls"]
        affected = list(affected_cases(campaign, manifest, report, cases))
        if affected and enqueue:
            report["queued"] = enqueue(manifest, report, affected, controls, api)
        elif affected:
            output = directory / "fix-retests" / str(manifest["throughNs"])
            try:
                results = live_retest(campaign, output, affected, controls,
                                      api or os.getenv("RAIDR_E2E_RETEST_API", "http://localhost:8071"),
                                      gate=EngineGate(directory))
            except (OSError, ValueError) as error:
                results = []
                report["deferred"].append(f"Live retest could not finish: {error}")
            record_comparison(report, output, results)
    elif report["status"] == "verified":
        report["deferred"].append("Verified focused checks; no affected live scenario IDs were supplied.")
    save(directory / "fix-last-attempt.json", json.dumps(report, indent=2) + "\n")
    print(f"Checkpoint retest {report['status']}: {report['summary']}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("agent_report", type=Path)
    args = parser.parse_args()
    finish_fix(args.manifest, args.agent_report)
