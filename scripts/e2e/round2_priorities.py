"""Match remaining Round 2 cases to pending crawl jobs using site research."""
from collections import Counter, defaultdict
import re
from urllib.parse import urlsplit

from batch import ROOT, current_result
from round2 import BASELINE, HERE, OUT, RESULTS, load, priority, write

# Match only the countries targeted by each historical research pool.
MARKETS = {"en": "US", "fr": "FR", "de": "DE", "es": "ES", "pt": "BR",
           "it": "IT", "ja": "JP", "ko": "KR"}


def host(origin):
    return (urlsplit(origin).hostname or "").removeprefix("www.")


def rank(pending, remaining, researched, discovered, preferred=()):
    candidates = defaultdict(list)
    for job in pending:
        if job["mode"] in {"full", "api"}:
            candidates[host(job["origin"])].append(job)
    # The queue can contain both www and bare origins. Promote just one.
    for name, jobs in candidates.items():
        if len(jobs) > 1:
            candidates[name] = [max(jobs, key=lambda j: (j["priority"], j["origin"] == "https://" + name))]
    matches = {}
    index = defaultdict(list)
    cases = {r["id"]: r for r in remaining}
    for row in remaining:
        index[row["country"], row["category"]].append(row["id"])

    def link(domain, ids, source):
        for job in candidates.get(domain, []):
            for ident in ids:
                if ident not in cases:
                    continue
                item = matches.setdefault(job["id"], dict(job, sources=set(), cases=set()))
                item["cases"].add(ident)
                item["sources"].add(source)

    for domain, country, category, evidence in researched:
        link(domain, index[country, category], evidence)
    for domain, ident in discovered:
        link(domain, [ident], "case discovery")
    for domain, ident in preferred:
        link(domain, [ident], "intent candidate")
    plan = []
    for item in matches.values():
        ids = sorted(item["cases"])
        sources = sorted(item["sources"])
        locales = sorted({cases[i]["lang"] + "-" + cases[i]["country"] for i in ids})
        # Original rows have a request already. Missing language slots are untested.
        gaps = sum("request" in cases[i] for i in ids)
        target = priority(cases[i]["lang"] for i in ids)
        plan.append(dict(item, cases=ids, sources=sources, locales=locales, priorCases=gaps,
                         target=target))
    return sorted(plan, key=lambda x: (-x["target"], -x["priorCases"], -len(x["cases"]), x["origin"]))


def research():
    sites = []
    for line in (HERE / "round2-sources.txt").read_text().splitlines():
        if line and not line.startswith("#"):
            country, category, *domains = line.split()
            for domain in domains:
                sites.append((domain, country, category, "regional provider"))
    path = ROOT.parent / "raidr_crawler/research/2026-10-20/category-language-provenance.json"
    for category, pools in load(path).items():
        for lang, rows in pools.items():
            if lang not in MARKETS:
                continue
            for row in rows:
                domain = host(row["site"])
                suffix = domain.split(".")[-1].upper()
                if len(suffix) == 2 and suffix != MARKETS[lang] and suffix not in {"IO", "AI", "TV"}:
                    continue
                sites.append((domain, MARKETS[lang], category, "category research"))
    loop = RESULTS / "optimized-fix-loop"
    direct = [(host(url), i) for i, urls in load(loop / "zero-result-direct-sources.json").items()
              for url in urls]
    for path in loop.glob("zero-result-*discovery*.json"):
        for ident, rows in load(path).items():
            for row in rows:
                if isinstance(row, dict) and row.get("host"):
                    direct.append((row["host"].lower().removeprefix("www."), ident))
    preferred = []
    for row in load(OUT / "remaining.json"):
        if "request" not in row or not current_result(BASELINE, row):
            continue
        log = (BASELINE / (row["id"] + ".log")).read_text(errors="replace")
        for hosts in re.findall(r"^    intent hosts: (.*)", log, re.M):
            preferred.extend((name.removeprefix("www."), row["id"]) for name in hosts.split(", "))
    return sites, direct, preferred


if __name__ == "__main__":
    pending = load(OUT / "pending.json")
    updated = {j["id"]: j["priority"] for path in OUT.glob("promoted*.json") for j in load(path)}
    audit = OUT / "tier-audit.json"
    if audit.exists():
        updated.update({j["id"]: j["priority"] for j in load(audit)})
    for job in pending:
        job["priority"] = updated.get(job["id"], job["priority"])
    plan = rank(pending, load(OUT / "remaining.json"), *research())
    write(OUT / "priority-preview.json", plan)
    changes = [r for r in plan if r["target"] > r["priority"]]
    print(len(plan), "matches,", len(changes), "raises", Counter(r["target"] for r in changes))
    print(Counter(l for r in changes for l in r["locales"]))
    print(len({i for r in changes for i in r["cases"]}), "distinct candidate cases")
