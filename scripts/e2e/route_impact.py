"""Collect one offline routing input per case using the scorekeeper's evidence."""
import json
from pathlib import Path
import re
import sys

from round2 import BASELINE, FIRST, latest_results, load, round1_comparisons, write


def from_log(text, lang):
    # Legacy transcripts omit intent name, result kind and slots. Do not
    # invent them or treat a partial match as a recorded tool ranking.
    line = re.search(r'^    intent: what=(.*?) selection=(\S+) labels=(.*?) location_needed=(true|false)$',
                     text, re.MULTILINE)
    context = re.search(r'^    when=(.*?) where=(.*?) who=', text, re.MULTILINE)
    if not line or not context:
        return None
    hosts = re.search(r'^    intent hosts: (.+)$', text, re.MULTILINE)
    language = re.search(r'^  . intent language is \S+ — (\S+)', text, re.MULTILINE)
    try:
        intent = dict(what=json.loads(line[1]), selection=line[2], labels=line[3].split(','),
                      location_needed=line[4] == 'true', when=json.loads(context[1]),
                      where=json.loads(context[2]), language=language[1] if language else lang)
    except ValueError:
        return None
    return intent, hosts[1].split(', ') if hosts and hosts[1] != '(none)' else [], []


def routing_inputs():
    cases = {r["id"]: r for r in load(FIRST.with_suffix(".json"))}
    latest = latest_results(cases, BASELINE, round1_comparisons())
    if latest.keys() != cases.keys():
        raise ValueError("Incomplete Round 1 evidence")
    for ident, (_, passed, source) in latest.items():
        case = cases[ident]
        directory = BASELINE if source == "receipt" else Path(source).parent
        plan = directory / (ident + ".plan.json")
        steps = load(plan).get("steps", {}) if plan.exists() else {}
        response = steps.get("/intent", {}).get("data") or {}
        route = steps.get("/route", {})
        intent = response.get("intent")
        if intent and json.loads(route.get("request") or "{}").get("request") == case["request"]:
            hosts = [c["apiHost"] for c in response.get("candidates", [])
                     if c.get("executionMethod", "site_api") == "site_api"]
            servers = [dict(apiHost=s["apiHost"], satisfied=s.get("satisfied"),
                            tools=[dict(name=t["name"]) for t in s["tools"]])
                       for s in (route.get("data") or {}).get("servers", [])]
            evidence = "plan"
        else:
            log = directory / (ident + ".log")
            row = from_log(log.read_text(errors="replace"), case["lang"]) if log.exists() else None
            if not row:
                continue
            intent, hosts, servers = row
            evidence = "partial"
        yield dict(id=ident, request=case["request"], lang=case["lang"], country=case.get("country"),
                   passed=passed, intent=intent, hosts=hosts, servers=servers, evidence=evidence)


def include_changes(report, changes):
    # Keep declared attempts (including reverted fixes). Add other failures
    # whose hints or ranked sites changed on exactly the same offline input.
    listed = set(report["attempted"])
    listed.update(i for fix in report["fixes"] for i in fix["attempted"])
    extra = [r for r in changes if not r["passed"] and r["id"] not in listed]
    report["routeControls"] = [r["id"] for r in changes if r["passed"] and r["id"] not in listed]
    report["routeImpact"] = [{k: r[k] for k in ("id", "evidence", "passed")} for r in changes]
    if extra:
        ids = [r["id"] for r in extra]
        hosts = sorted({host for r in extra for key in ("hints", "selected")
                        for host in set(r["after"][key]) - set(r["before"][key])})
        report["attempted"].extend(ids)
        report["fixes"].append(dict(stage="route", scope="targeted", hosts=hosts, attempted=ids,
                                    summary="Additional changed routes found in the full campaign replay."))
    return report


if __name__ == "__main__":
    if len(sys.argv) == 1:
        json.dump(list(routing_inputs()), sys.stdout, ensure_ascii=False)
    else:
        delta, output = map(Path, sys.argv[1:])
        write(output, include_changes(load(output), load(delta)))
