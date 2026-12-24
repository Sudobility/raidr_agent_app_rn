"""Rank shared Round 1 failures and select comparable controls before each fix."""
from collections import defaultdict
import json
from pathlib import Path
import re
import sys

from improve_round1 import evidence
from round1_pipeline import pending_jobs
from round1_regressions import prior_blockers, publish
from site_budget import CAMPAIGN_BUDGETS
from round2 import (BASELINE, FIRST, IMPROVEMENTS, OUT, latest_results, load,
                    round1_comparisons, write)


CALL = re.compile(r"([\w.-]+)/([\w.-]+)→(\d+|error)")


def selected_sites(log):
    selection = re.search(r"POST /prepare (.*?) \(\d+ ms\)", log)
    return selection[1].split(", ") if selection else []


def signals(log, outcome):
    """A repeated call in one case is one piece of evidence, even after retries."""
    calls = {call for line in log.splitlines() if line.strip().startswith("calls:")
             for call in CALL.findall(line)}
    if outcome not in ("RUN_ZERO", "RUN_ALLFAIL", "OTHER"):
        return set()
    return {(host, tool, status if not status.startswith('2') else '2xx without results')
            for host, tool, status in calls if not status.startswith('2') or outcome == 'RUN_ZERO'}


def failed_calls(row, log):
    """Keep request evidence separate from conclusions about the failure."""
    if "callDetails" in row:
        return row["callDetails"]
    return [dict(apiHost=h, tool=t, **({"httpStatus": int(s)} if s.isdigit() else {"status": s}))
            for line in log.splitlines() if line.strip().startswith("calls:")
            for h, t, s in CALL.findall(line)]


def call_group(call):
    status = call.get("httpStatus")
    if status is None:
        return "no HTTP status"
    if status in {400, 405, 406, 415, 422}:
        return "inspect method, parameters and encoding"
    if status in {401, 403}:
        return "HTTP 401 or 403"
    if status == 404:
        return "HTTP 404"
    if 200 <= status < 300:
        return "2xx with failed tool" if call.get("status") == "error" else "2xx without results"
    return f"HTTP {status}"


def control_candidates(cases, latest, campaign, members, fixes=()):
    """Use an full pass with a recorded campaign budget as the reference for every control."""
    paths = defaultdict(dict)
    uncovered = set(members)
    def add(key, ids, hosts=(), broad=False):
        targets = {i for i in ids if i in members}
        if not targets:
            return
        uncovered.difference_update(targets)
        languages = {cases[i]["lang"] for i in targets}
        if broad:
            languages = {case["lang"] for case in cases.values()}
        for lang in languages:
            local = {i for i in targets if cases[i]["lang"] == lang} or targets
            paths[lang][key] = (set(hosts), {(cases[i]["category"], cases[i].get("country")) for i in local})

    common = set()
    for n, fix in enumerate(fixes):
        if fix.get("scope") == "global" and not fix.get("hosts"):
            common.update(fix["attempted"])
        else:
            add(n, fix["attempted"], fix.get("hosts", []))
    add("global", common, broad=True)
    add("other", uncovered)
    best = {}
    for ident, (stamp, passed, source) in latest.items():
        case = cases[ident]
        lang = case["lang"]
        if not passed or lang not in paths or ident in members:
            continue
        report = campaign / f"{ident}.json"
        if not report.exists():
            continue
        row = load(report)
        if (row.get("siteBudget") not in CAMPAIGN_BUDGETS or row.get("through", "run") != "run"
                or row.get("infrastructure") or row.get("failedChecks") or not row.get("results")
                or row.get("request") != case["request"] or row.get("lang") != lang
                or (campaign / f"{ident}.result").read_text().split()[1:] != ["0", "DONE_ITEMS"]):
            continue
        if source != "receipt":
            row = load(Path(source).parent / report.name)
        for key, (hosts, categories) in paths[lang].items():
            match = max((case["category"] == category, case.get("country") == country)
                        for category, country in categories)
            ran = len(hosts.intersection(row.get("ran", [])))
            returned = len(hosts.intersection(row.get("resultSites", {})))
            candidate = (ran, returned, *match, stamp, ident)
            best[lang, key] = max(best.get((lang, key), ()), candidate)
    return sorted({entry[-1] for entry in best.values()})


def blockers(outcome, record, transcript):
    """Recover missing check information from pre-JSON campaign logs."""
    if outcome not in {"PREPARE", "DONE_ITEMS", "OTHER"}:
        return set()
    failures = record.get("failedChecks") or re.findall(
        r"^  ✗ (.+?)(?: — .*?)?$", transcript, re.MULTILINE)
    fields = record.get("formAsks")
    if fields is None:
        match = re.search(r"^  ✗ the form needs nothing typed before Run — (\[.*?\])$",
                          transcript, re.MULTILINE)
        if match:
            try:
                fields = json.loads(match[1])
            except ValueError:
                pass
    issues = {f"missing input: {f}" for f in fields or [] if isinstance(f, str)}
    for check in failures:
        if check == "the form needs nothing typed before Run" and fields:
            continue
        if check.startswith("POST /"):
            check = check.split()[1]
        elif check.startswith(("intent language is ", "results are in ")):
            check = check.rsplit(" ", 1)[0]
        issues.add(check)
    if not issues and record.get("stage") == "run":
        issues.add("run: " + (record.get("stageDetail") or "unknown").split(" (")[0])
    return issues


def focus(manifest, latest, initial):
    members = set(manifest["receipts"])
    affected = defaultdict(set)
    causes = defaultdict(set)
    all_failed = {}
    regressions = {}
    for ident, (_, passed, source) in latest.items():
        if passed:
            continue
        outcome, record, report = evidence(ident, source)
        log = report.with_suffix(".log")
        transcript = log.read_text(errors='replace') if log.exists() else ""
        if outcome == "RUN_ALLFAIL":
            calls = failed_calls(record, transcript)
            all_failed[ident] = dict(log=str(log), calls=calls,
                                     groups=sorted({call_group(c) for c in calls}) or ["no recorded call"])
        for cause in blockers(outcome, record, transcript):
            causes[cause].add(ident)
        for signal in signals(transcript, outcome):
            affected[signal].add(ident)
        if ident in initial:
            original = BASELINE / f'{ident}.json'
            original_log = (BASELINE / f'{ident}.log').read_text(errors='replace')
            prior = load(original) if original.exists() else {}
            current = selected_sites(transcript)
            plan = report.with_suffix(".plan.json")
            regressions[ident] = dict(outcome=outcome, latest=str(log),
                                      latestPlan=str(plan) if plan.exists() else None,
                                      originalBudget=prior.get("siteBudget"),
                                      originalSites=selected_sites(original_log), latestSites=current,
                                      originalResultSites=prior.get("resultSites", {}),
                                      omittedResultSites=sorted(host for host, count in prior.get("resultSites", {}).items()
                                                                if count and current and host not in current))
    ranked = []
    for (host, tool, status), ids in affected.items():
        if len(ids) < 2:
            continue
        ranked.append(dict(host=host, tool=tool, status=status, count=len(ids),
                           inReview=len(members & ids), ids=sorted(ids)))
    ranked.sort(key=lambda r: (-r['count'], r['host'], r['tool'], r['status']))
    checks = [dict(cause=cause, count=len(ids), inReview=len(members & ids), ids=sorted(ids))
              for cause, ids in causes.items() if members & ids]
    checks.sort(key=lambda item: (-item["count"], item["cause"]))
    return dict(regressions=regressions, shared=ranked, blockers=checks, allSitesFailed=all_failed)


def rank_groups(groups, details):
    """Prefer widespread causes, giving extra weight to lost passes."""
    related = defaultdict(set)
    for signal in details["shared"]:
        if signal["inReview"]:
            for ident in signal["ids"]:
                related[ident].add((signal["host"], signal["tool"], signal["status"]))
    cases = {(s["host"], s["tool"], s["status"]): s["ids"] for s in details["shared"]}

    for item in details.get("blockers", []):
        if item["cause"] == "a selected site supports the request":
            continue  # This symptom alone does not identify a shared repair.
        key = ("check", item["cause"])
        cases[key] = item["ids"]
        for ident in item["ids"]:
            related[ident].add(key)

    def priority(group):
        ids = {i for cohort in group["byLanguage"].values() for i in cohort}
        signals = {s for i in ids for s in related[i]}
        reach = ids.union(*(cases[s] for s in signals))
        lost = len(ids.intersection(details["regressions"]))
        return (len(reach) + 2 * lost, lost, len(group["byLanguage"]), len(ids))

    return sorted(groups, key=priority, reverse=True)


def translation_peers(ids, cases, latest, translations):
    """Expose all locale variants for the reviewed use cases without running them."""
    families = {i.partition(".")[0] for i in ids}
    variants = defaultdict(dict)
    for case in [*translations, *cases.values()]:
        ident = case["id"]
        family = ident.partition(".")[0]
        if family not in families or not case.get("request"):
            continue
        if ident in latest:
            state = "passed" if latest[ident][1] else "failed"
        else:
            state = "outside Round 1"
        variants[family][case["lang"]] = dict(id=ident, request=case["request"], state=state)
    return variants


def prepare(path):
    manifest = load(path)
    if path.parent.resolve() != IMPROVEMENTS or manifest.get("campaign") != str(BASELINE):
        return
    cases = {r["id"]: r for r in load(FIRST.with_suffix(".json"))}
    history = {}
    latest = latest_results(cases, BASELINE, round1_comparisons(), history=history)
    if latest.keys() != cases.keys():
        raise ValueError("Round 1 evidence is incomplete")
    active = publish(cases, history, IMPROVEMENTS, BASELINE)
    details = focus(manifest, latest, set(active))
    details["regressionReport"] = str(IMPROVEMENTS / "regressions.json")
    for ident, entry in details["regressions"].items():
        row = active[ident]
        passing = row["lastPass"]
        entry.update(firstFailureRole=row["firstFailure"]["role"],
                     lastPassReport=passing["report"], lastPassingSites=passing["selected"],
                     lastPassingResultSites=passing["contributors"], lastPassingBudget=passing["budget"])
        entry.update({k: row[k] for k in ("cohort", "category", "reason", "firstReason", "nextAction",
                                         "trigger", "retest", "status", "previousFinding")})
    details["priorBlockers"] = prior_blockers(
        IMPROVEMENTS, [i for i in manifest["receipts"] if not latest[i][1]], manifest["throughNs"])
    translations = OUT / "scenarios.json"
    details["translationPeers"] = translation_peers(
        manifest["receipts"], cases, latest, load(translations) if translations.exists() else [])
    details["pendingRetests"] = []
    for job_path in pending_jobs(IMPROVEMENTS):
        job = load(job_path)
        details["pendingRetests"].append(dict(batch=job_path.parent.name, summary=job["report"]["summary"],
                                              affected=job["affected"], controls=job["controls"]))
    report = IMPROVEMENTS / 'focus.json'
    write(report, details)
    manifest.update(controls=[], focus=str(report), groups=rank_groups(manifest["groups"], details))
    write(path, manifest)
    write(IMPROVEMENTS / 'reviews' / f"{manifest['throughNs']}.json", manifest)
    print(f"Reviewing {len(details['regressions'])} regressions and "
          f"{len(details['shared'])} recurring call patterns. Controls follow fix selection.", flush=True)


if __name__ == "__main__":
    prepare(Path(sys.argv[1]))
