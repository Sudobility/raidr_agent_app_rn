"""Find providers per use case and locale, including previously passing cases."""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit
from zipfile import ZipFile
import argparse
import json
import re
import subprocess
import time

from batch import ROOT, locked
from round2 import FIRST, HERE, OUT, RESULTS, load, matrix, model_json, priority, write

WORK = OUT / "sites"
CACHE = WORK / "suggestions"
BLOCKED = {"localhost", "example", "invalid", "test", "internal", "local", "onion", "home", "arpa"}
NON_PROVIDERS = {"google.com", "bing.com", "duckduckgo.com", "yahoo.com", "facebook.com",
                 "instagram.com", "tiktok.com", "x.com", "youtube.com", "reddit.com", "example.com",
                 "example.net", "example.org", "localhost.localdomain"}


def domain(s):
    if not isinstance(s, str):
        return None
    host = s.strip().lower().removeprefix("www.")
    if (len(host) > 253 or not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}", host)
            or host.split(".")[-1] in BLOCKED or host in NON_PROVIDERS
            or re.search(r"(?:^|[.-])(?:cdn|login|auth|api|ads|admin|mail|static|tracker|stage|staging[a-z]*|dev|sandbox|test|internal|preprod|localhost|vpn)(?:[.-]|$)", host)):
        return None
    return host


def prompts(rows):
    base = {c["id"]: c["request"] for f in sorted((FIRST / "usecases").glob("batch[0-9].json"))
            for c in load(f)}
    locations = {(l["lang"], l["country"], l["latitude"], l["longitude"]): l
                 for l in load(FIRST / "locales.json")}
    for row in rows:
        loc = locations[row["lang"], row["country"], row["location"]["latitude"], row["location"]["longitude"]]
        request = base[row["id"].split(".")[0]].replace("{city}", loc["city"]).replace("{city2}", loc["city2"])
        yield [row["lang"], row["country"], loc["city"], request]


def suggest(chunk):
    items = chunk["items"]
    index = chunk["index"]
    path = CACHE / f"{index:04d}.json"
    if path.exists() and load(path)["items"] == items:
        return
    prompt = """Select the most relevant real public provider websites for EACH consumer request.
Each row contains the target language, country, user city and a description in English.
Return only JSON mapping each numeric string key to an ordered array of leading provider
hostnames (usually 3 to 5, fewer if uncertain). No explanations or URLs. Prefer direct local
providers, relevant searchable catalogs and official sources with the requested operation.
Consider each request separately. Prefer native-language service in the given market. Respect
city and geography. Avoid global search engines, social media, domains you are uncertain of,
login-only services, API hosts and guessed localized subdomains. Use [] if unknown.
""" + json.dumps({str(i): row for i, row in enumerate(items)}, ensure_ascii=False)
    delay = 10
    while True:
        try:
            response = model_json(prompt)
            values = [response[str(i)] for i in range(len(items))]
            if not all(isinstance(v, list) for v in values):
                raise ValueError("Invalid provider list")
            hosts = [list(dict.fromkeys(h for name in v if (h := domain(name)))) for v in values]
            write(path, dict(items=items, hosts=hosts))
            print(f"Saved provider lists for block {index} ({len(hosts)} pairs)", flush=True)
            return
        except (OSError, ValueError, KeyError, subprocess.TimeoutExpired) as error:
            print(index, type(error).__name__, "retrying in", delay, flush=True)
            time.sleep(delay)
            delay = min(600, delay * 2)


def blocks(rows):
    items = list(prompts(rows))
    # Include the same three underlying use cases in all 15 languages in a block.
    for pos in range(0, len(rows), 45):
        yield dict(index=pos // 45, items=items[pos:pos+45])


def discover(rows, workers):
    CACHE.mkdir(parents=True, exist_ok=True)
    with locked(WORK / "discovery.lock"), ThreadPoolExecutor(max_workers=workers) as pool:
        list(pool.map(suggest, blocks(rows)))
    print("Provider discovery complete", flush=True)


def evidence(rows):
    """Reuse case-specific discovery and market research, without relying on test outcomes."""
    providers = defaultdict(dict)
    by_market = defaultdict(list)
    trusted = set()
    for case in rows:
        by_market[case["country"], case["category"]].append(case["id"])
    def add(ident, name, source):
        h = domain(name)
        if h:
            trusted.add(h)
            providers[ident].setdefault(h, source)

    loop = RESULTS / "optimized-fix-loop"
    for path in sorted(loop.glob("zero-result-*discovery*.json")):
        for ident, items in load(path).items():
            for hit in items:
                if isinstance(hit, dict):
                    add(ident, hit.get("host"), "case search")
    for ident, urls in load(loop / "zero-result-direct-sources.json").items():
        for url in urls:
            add(ident, urlsplit(url).hostname, "case search")

    for line in (HERE / "round2-sources.txt").read_text().splitlines():
        if line and not line.startswith("#"):
            country, category, *hosts = line.split()
            for ident in by_market[country, category]:
                for h in hosts:
                    add(ident, h, "regional provider")
    from round2_priorities import MARKETS
    research = ROOT.parent / "raidr_crawler/research/2026-10-20"
    for category, by_lang in load(research / "category-language-provenance.json").items():
        for lang, hits in by_lang.items():
            country = MARKETS.get(lang)
            for hit in hits:
                name = urlsplit(hit["site"]).hostname
                if not name or not country:
                    continue
                suffix = name.split(".")[-1].upper()
                if len(suffix) == 2 and suffix not in (country, "AI", "TV", "IO"):
                    continue
                for ident in by_market[country, category]:
                    add(ident, name, "market research")
    return providers, trusted


def compile_plan(rows, providers, trusted, ranks, chunks):
    suggestions = {}
    completed = 0
    for block in chunks:
        path = CACHE / f"{block['index']:04d}.json"
        if path.exists():
            snapshot = load(path)
            if block["items"] != snapshot["items"] or len(snapshot["hosts"]) != len(block["items"]):
                raise ValueError(f"Stale provider cache: {path}")
            for i, hosts in enumerate(snapshot["hosts"]):
                suggestions[block["index"] * 45 + i] = hosts
            completed += 1

    cases = {}
    groups = {}
    for i, row in enumerate(rows):
        ident = row["id"]
        historical = providers.get(ident, {})
        candidates = {}
        for h in suggestions.get(i, []):
            if domain(h) == h and (h in trusted or h in ranks):
                candidates[h] = "market recommendation"
        for h, reason in historical.items():
            if reason == "case search" or (reason == "regional provider" and not candidates):
                candidates.setdefault(h, reason)
        cases[ident] = {"ranked": i in suggestions, "providers": list(candidates),
                        "unverified": [h for h in suggestions.get(i, []) if h not in candidates]}
        for h, reason in candidates.items():
            entry = groups.setdefault(h, {"origin": "https://" + h, "priority": 0, "cases": [],
                                         "languages": set(), "sources": set(), "rank": ranks.get(h)})
            entry["cases"].append(ident)
            entry["languages"].add(row["lang"])
            entry["sources"].add(reason)
            entry["priority"] = priority(entry["languages"])
    for entry in groups.values():
        for key in ("languages", "sources"):
            entry[key] = sorted(entry[key])
    jobs = sorted(groups.values(), key=lambda j: (-j["priority"], -len(j["cases"]), j["origin"]))
    write(WORK / "plan.json", {"cases": cases, "jobs": jobs})
    print(f"{len(cases)} pairs, {len(suggestions)} individually ranked, {len(groups)} distinct hosts, "
          f"{sum(bool(c['providers']) for c in cases.values())} pairs with candidates", flush=True)
    return completed == len(chunks)


def publish(watch, submit):
    WORK.mkdir(parents=True, exist_ok=True)
    rows, _ = matrix()
    providers, trusted = evidence(rows)
    chunks = list(blocks(rows))
    with ZipFile(OUT / "top-1m.csv.zip") as z:
        ranks = {host: int(n) for line in z.read("top-1m.csv").decode().splitlines()
                 for n, host in [line.strip().split(",", 1)]}
    last = -1
    with locked(WORK / "publish.lock"):
        while True:
            count = len(list(CACHE.glob("*.json")))
            if count != last:
                complete = compile_plan(rows, providers, trusted, ranks, chunks)
                if submit:
                    result = subprocess.run(["bun", "--env-file=../raidr_api/.env",
                                             "scripts/e2e/round2_enqueue.ts", "--apply"], cwd=ROOT)
                    if result.returncode:
                        if not watch:
                            raise SystemExit(result.returncode)
                        print("Queue check failed, retrying in 120s", flush=True)
                        time.sleep(120)
                        continue
                if complete or not watch:
                    return
                last = count
            time.sleep(90)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["discover", "plan", "submit"])
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--watch", action="store_true")
    args = parser.parse_args()
    if args.action == "discover":
        discover(matrix()[0], args.workers)
    else:
        publish(args.watch, args.action == "submit")
