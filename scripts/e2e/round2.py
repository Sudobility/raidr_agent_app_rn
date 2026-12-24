"""Build the full language matrix and run only cases without a matching pass."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time

from site_budget import BUDGET, LEGACY_BUDGET, CAMPAIGN_BUDGETS
from batch import ROOT, current_result, locked, run_outcome, save, summarize_cases

HERE = Path(__file__).resolve().parent
FIRST = HERE / "scenarios-10000"
RESULTS = HERE / "results"
BASELINE = RESULTS / "loop-10000/results.d"
IMPROVEMENTS = RESULTS / "round-1-improvements"
OUT = RESULTS / "round-2"

PRIMARY = frozenset("en es zh zh-hant ja fr ko de it".split())


def priority(languages):
    return 1000 if PRIMARY.intersection(languages) else 999

SCRIPTS = {"ja": "[ぁ-ヿ一-鿿]", "ko": "[가-힣]", "zh": "[一-鿿]", "zh-hant": "[一-鿿]",
           "ru": "[А-я]", "uk": "[А-я]", "th": "[ก-๛]"}


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, data):
    save(path, json.dumps(data, ensure_ascii=False, indent=1) + "\n")


def matrix():
    """Retain every original row verbatim. Rotate only missing language slots."""
    base = [c for f in sorted((FIRST / "usecases").glob("batch[0-9].json")) for c in load(f)]
    locales = defaultdict(list)
    for loc in load(FIRST / "locales.json"):
        locales[loc["lang"]].append(loc)
    first = load(FIRST.with_suffix(".json"))
    original = {(r["id"].split(".")[0], r["lang"]): r for r in first}
    if len(original) != len(first) or len(first) != 9880 or len(base) != 2470 or len(locales) != 15:
        raise ValueError("Unexpected Round 1 coverage")
    rows, missing = [], defaultdict(dict)
    rotation = Counter()
    for case in base:
        for lang, choices in locales.items():
            key = (case["id"], lang)
            if key in original:
                rows.append(original.pop(key))
                continue
            loc = choices[rotation[lang] % len(choices)]
            rotation[lang] += 1
            city = re.sub("[^a-z]", "", loc["city"].lower())[:6]
            ident = f"{case['id']}.{lang}-{loc['country'].lower()}-{city}"
            missing[(lang, loc["country"])][ident] = case["request"]
            rows.append(dict(id=ident, category=case["category"], lang=lang, country=loc["country"],
                             timeZone=loc["timeZone"], location=dict(latitude=loc["latitude"],
                                                                   longitude=loc["longitude"])))
    if original or len({r["id"] for r in rows}) != 37050 or rotation["en"]:
        raise ValueError("Missing or duplicate use case/language pair")
    return rows, missing


def valid(lang, source, text):
    if (not isinstance(text, str) or not 2 <= len(text.strip()) <= 500 or "\n" in text
            or text.casefold().strip() == source.casefold().strip()):
        return False
    if lang in SCRIPTS and not re.search(SCRIPTS[lang], text):
        return False
    if lang in ("uk", "ru"):
        # Case endings vary with prepositions.
        stems = ("Ки", "Льв") if lang == "uk" else ("Алмат", "Астан")
        return not re.search("[{}]", text) and all(
            token not in source or stem in text for token, stem in zip(("{city}", "{city2}"), stems))
    return sorted(re.findall(r"\{city2?\}", source)) == sorted(re.findall(r"\{[^}]*\}", text)) and not re.search(
        "[{}]", re.sub(r"\{city2?\}", "", text))


def translate_batch(locale, requests):
    lang, country = locale
    names = {"zh": "Simplified Chinese (Singapore)", "zh-hant": "Traditional Chinese (Taiwan)",
             "pt": "Brazilian Portuguese", "uk": "Ukrainian", "ru": "Russian"}
    instruction = "Keep {city} and {city2} exactly as written, with identical counts."
    if lang == "uk":
        instruction = "Replace {city} with Київ and {city2} with Львів using correct Ukrainian case endings."
    if lang == "ru":
        instruction = "Replace {city} with Алматы and {city2} with Астана using correct Russian case endings."
    prompt = f"""Translate these short consumer search requests into {names.get(lang, lang)} for country {country}.
Return only a JSON object with identical numeric string keys and translated strings. Never answer the requests.
Keep the intent, constraints, times, quantities and brand names. Write natural, concise native queries.
For monetary limits use rounded equivalents in local currency with the original unit of time.
{instruction}
{json.dumps({str(i): s for i, s in enumerate(requests)}, ensure_ascii=False)}"""
    data = model_json(prompt)
    return [data.get(str(i)) for i in range(len(requests))]


def model_json(prompt):
    # Same tool-free, subscription-only transport used by the local E2E API.
    env = {k: os.environ[k] for k in ("HOME", "PATH", "USER", "LOGNAME", "TMPDIR", "CLAUDE_CONFIG_DIR")
           if k in os.environ}
    with tempfile.TemporaryDirectory() as work:
        result = subprocess.run(["claude", "-p", "--output-format", "json", "--tools", "",
                                 "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
                                 "--setting-sources", "", "--settings", '{"disableAllHooks":true}',
                                 "--no-session-persistence", "--model", "haiku"], input=prompt,
                                text=True, capture_output=True, timeout=240, env=env, cwd=work)
    envelope = json.loads(result.stdout)
    if result.returncode or envelope.get("is_error"):
        raise ValueError("Model service unavailable")
    text = envelope["result"]
    data = json.loads(text[text.index("{"):text.rindex("}") + 1])
    if not isinstance(data, dict):
        raise ValueError("Expected a JSON object")
    return data


def prepare(locale, sources, cache):
    lang, country = locale
    path = cache / f"{lang}-{country}.json"
    saved = load(path) if path.exists() else {}
    todo = [i for i, src in sources.items() if i not in saved or saved[i]["source"] != src
            or not valid(lang, src, saved[i]["text"])]
    failures = 0
    while todo:
        ids = todo[:80]
        try:
            values = translate_batch(locale, [sources[i] for i in ids])
        except (OSError, ValueError, KeyError, subprocess.TimeoutExpired) as exc:
            print(path.name, type(exc).__name__, flush=True)
            values = []
        done = set()
        for ident, text in zip(ids, values):
            if valid(lang, sources[ident], text):
                saved[ident] = {"source": sources[ident], "text": text.strip()}
                done.add(ident)
        if done:
            write(path, saved)
            todo = todo[len(ids):] + [i for i in ids if i not in done]
            print(f"{path.stem}: {len(sources)-len(todo)}/{len(sources)}", flush=True)
            failures = 0
        else:
            failures += 1
            if failures >= 5:
                raise RuntimeError(f"Translation stalled for {path.stem}: {ids[:3]}")
            time.sleep(10 * 2 ** failures)
    return {i: saved[i]["text"] for i in sources}


def build(rows, missing, workers):
    cache = OUT / "translations"
    cache.mkdir(parents=True, exist_ok=True)
    texts = {}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        jobs = [pool.submit(prepare, loc, sources, cache) for loc, sources in missing.items()]
        for job in jobs:
            texts.update(job.result())
    locales = {(l["lang"], l["country"]): l for l in load(FIRST / "locales.json")}
    for row in rows:
        if "request" not in row:
            loc = locales[row["lang"], row["country"]]
            row["request"] = texts[row["id"]].replace("{city}", loc["cityLocal"]).replace(
                "{city2}", loc["city2Local"])
        if not row["request"].strip() or re.search("[{}\n]", row["request"]):
            raise ValueError(f"Invalid request: {row['id']}")
    write(OUT / "matrix.json", rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("prepare", "plan", "run"))
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--alongside-round1", action="store_true",
                        help="Run coverage while Round 1 continues its fix checkpoints.")
    parser.add_argument("--api", choices=["http://localhost:8071", "http://localhost:8083"],
                        default="http://localhost:8071")
    args = parser.parse_args()
    if args.workers < 1 or (args.alongside_round1 and args.action != "run"):
        parser.error("Use positive worker counts and select run for --alongside-round1")
    OUT.mkdir(parents=True, exist_ok=True)
    with locked(OUT / ("campaign.lock" if args.action == "prepare" else "planning.lock")):
        rows, missing = matrix()
        if args.action == "prepare":
            print(f"{len(rows)} pairs, {sum(map(len, missing.values()))} translations to check", flush=True)
            build(rows, missing, args.workers)
            print("Matrix complete", flush=True)
        elif args.alongside_round1:
            alongside_round1(rows, args.workers, args.api)
        else:
            campaign(rows, args.action == "run", api=args.api)


def latest_results(rows, baseline, comparisons, *, scores=None, history=None):
    """Keep the latest comparable full result. A later regression reopens a pair."""
    current = {}
    outcomes = {}
    for ident, case in rows.items():
        if not current_result(baseline, case):
            continue
        receipt = baseline / (ident + ".result")
        report = receipt.with_suffix(".json")
        data = load(report) if report.exists() else {}
        if data.get("siteBudget", LEGACY_BUDGET) not in CAMPAIGN_BUDGETS or data.get("through", "run") != "run":
            continue
        _, code, outcome = receipt.read_text().strip().split("\t")
        passed = code == "0" and outcome == "DONE_ITEMS"
        outcomes[ident] = (outcome, passed)
        current[ident] = (receipt.stat().st_mtime_ns, passed, "receipt")
        if history is not None:
            history[ident] = [current[ident]]
    for comparison in comparisons:
        for result in load(comparison):
            ident = result["id"]
            case = rows.get(ident)
            after = result.get("after")
            if not case or not after or result.get("exitCode", 0) not in (0, 1):
                continue
            report = comparison.parent / (ident + ".json")
            if not report.exists():
                continue
            stamp = report.stat().st_mtime_ns
            newest = stamp > current.get(ident, (0,))[0]
            if not newest and history is None:
                continue
            data = load(report)
            if (data.get("request") != case["request"] or data.get("lang") != case["lang"]
                    or data.get("id") != ident or data.get("through", "run") != "run"
                    or data.get("siteBudget", LEGACY_BUDGET) not in CAMPAIGN_BUDGETS or data.get("infrastructure")
                    or data.get("results") != after.get("results")):
                continue
            passed = bool(after["passed"] and data["results"] > 0 and not data.get("failedChecks"))
            if history is not None:
                history.setdefault(ident, []).append((stamp, passed, str(comparison)))
            if not newest:
                continue
            current[ident] = (stamp, passed, str(comparison))
            outcomes[ident] = (run_outcome(data), passed)
    if history is not None:
        for ident, entries in history.items():
            # Match the strict newer-than rule above. Equal timestamps keep
            # the first scored result and cannot create a second transition.
            by_time = {e[0]: e for e in reversed(entries)}
            history[ident] = [by_time[t] for t in sorted(by_time)]
    if scores is not None:
        scores.update(summarize_cases(rows.values(), lambda case: outcomes.get(case["id"])))
    return current


def selected_passes(rows, baseline, comparisons):
    current = latest_results(rows, baseline, comparisons)
    return {i: source for i, (_, passed, source) in current.items() if passed}


def round1_comparisons():
    loop = RESULTS / "optimized-fix-loop"
    # Each batch contributes exactly one atomic snapshot. Keep the last
    # intermediate file readable by consumers already holding its path.
    snapshots = {p.parent: p for p in IMPROVEMENTS.glob("fix-retests/*/partial-comparison.json")}
    snapshots.update((p.parent, p) for p in IMPROVEMENTS.glob("fix-retests/*/comparison.json"))
    return [*BASELINE.glob("fix-retests/*/comparison.json"),
            *loop.glob("crawl-retests*/*/comparison.json"), *loop.glob("*retest*/comparison.json"),
            *snapshots.values()]


def plan(rows):
    first = {r["id"]: r for r in rows if "request" in r}
    from manifest_gate import zero_runs
    latest = latest_results(first, BASELINE, round1_comparisons())
    passes = {i: source for i, (_, passed, source) in latest.items() if passed}
    held = zero_runs(BASELINE, latest)
    write(OUT / "waiting-for-manifest.json", sorted(held))
    outstanding = [r for r in rows if r["id"] not in passes and r["id"] not in held]
    write(OUT / "carried.json", passes)
    write(OUT / "remaining.json", outstanding)
    print(f"{len(rows)} total, {len(passes)} prior passes, {len(held)} waiting for manifests, "
          f"{len(outstanding)} runnable", flush=True)
    return {r["id"] for r in outstanding}


def test_account(env):
    # Use the local E2E account without passing the API server's other secrets to workers.
    test_env = ROOT.parent / "raidr_agent_api/.env"
    if test_env.is_file() and not env.get("E2E_ID_TOKEN") and not env.get("FIREBASE_WEB_API_KEY"):
        for line in test_env.read_text().splitlines():
            key, _, value = line.partition("=")
            if key in {"FIREBASE_WEB_API_KEY", "E2E_REFRESH_TOKEN", "E2E_EMAIL", "E2E_PASSWORD"}:
                env.setdefault(key, value.strip().strip("\"'"))


def full_matrix(rows):
    full = load(OUT / "matrix.json")
    if len(rows) != len(full) or any(
            any(actual.get(k) != v for k, v in expected.items()) or not actual.get("request")
            for expected, actual in zip(rows, full)):
        raise ValueError("Rebuild the translations for the current suite before running")
    return full


def coverage_snapshot(cases, carried, recorded):
    """Count each pair once. A Round 2 receipt always wins over a later carry."""
    fresh = []
    by_lang = Counter()
    for case in cases:
        ident = case["id"]
        if ident in carried and ident not in recorded:
            by_lang[case["lang"]] += 1
        else:
            fresh.append(case)
    snapshot = summarize_cases(fresh, lambda case: recorded.get(case["id"]))
    for lang in by_lang:
        snapshot["languages"].setdefault(lang, {"total": 0})
    snapshot["carried"] = dict(by_lang)
    return snapshot


def alongside_round1(rows, workers, api):
    """Collect coverage while the Round 1 fixer retains ownership of code changes."""
    from batch import EngineGate, run_case
    from concurrent.futures import FIRST_COMPLETED, wait
    from provider_queue import ProviderHistory, ReadyQueue

    full = full_matrix(rows)
    original = {r["id"]: r for r in rows if "request" in r}
    directory = OUT / "results.d"
    directory.mkdir(exist_ok=True)
    gate = EngineGate(directory)
    recorded = {}
    providers = ProviderHistory()

    def collect(case):
        if not current_result(directory, case):
            return False
        receipt = directory / (case["id"] + ".result")
        report = load(receipt.with_suffix(".json"))
        if (report.get("through", "run") != "run" or report.get("siteBudget", LEGACY_BUDGET) not in CAMPAIGN_BUDGETS
                or report.get("infrastructure")):
            raise ValueError(f"Incompatible Round 2 receipt for {case['id']}")
        ident, code, outcome = receipt.read_text().strip().split("\t")
        providers.read(directory, ident)
        recorded[ident] = outcome, code == "0" and outcome == "DONE_ITEMS"
        return True

    for case in full:
        collect(case)
    carried = {}
    held = {}
    version = None
    # Retain active requests in every atomic scenario snapshot across refills.
    jobs = {}
    scenario_file = OUT / "wave.json"
    test_account(os.environ)
    os.environ["E2E_SCENARIOS"] = str(scenario_file)
    os.environ.pop("FORCE", None)

    def publish(phase):
        snapshot = coverage_snapshot(full, carried, recorded)
        snapshot.update(phase=phase, pid=os.getpid(), workers=workers,
                        waitingForManifest=len(held.keys() - recorded.keys()))
        write(OUT / "status.json", snapshot)
        print(f"{phase}: {len(recorded)} tested, {len(carried)} carried, "
              f"{snapshot['total'].get('pending', 0)} pending", flush=True)

    with ThreadPoolExecutor(max_workers=workers) as pool:
        while True:
            paths = round1_comparisons()
            stamps = {p: p.stat().st_mtime_ns for p in paths}
            if version != stamps:
                latest = latest_results(original, BASELINE, paths)
                if latest.keys() != original.keys():
                    raise ValueError("Missing Round 1 evidence. Retrying before selecting cases.")
                # Round 1 owns the publication-triggered retest. Leave held
                # pairs pending until its next comparable outcome arrives.
                from manifest_gate import zero_runs
                providers.update(BASELINE, latest)
                held = zero_runs(BASELINE, latest)
                write(OUT / "waiting-for-manifest.json", sorted(held.keys() - recorded.keys()))
                carried = {i: source for i, (_, passed, source) in latest.items()
                           if passed and i not in recorded}
                write(OUT / "carried.json", carried)
                write(OUT / "scenarios.json", [r for r in full if r["id"] not in carried])
                version = stamps
            pending = [r for r in full if r["id"] not in carried and r["id"] not in recorded
                       and r["id"] not in held]
            if not pending and not jobs:
                write(OUT / "remaining.json", [])
                if held.keys() - recorded.keys():
                    publish("waiting-for-manifest")
                    time.sleep(120)
                    continue
                publish("complete")
                return
            # Never-tested pairs come first. Stable order rotates languages per use case.
            pending.sort(key=lambda case: case["id"] in original)
            write(OUT / "remaining.json", pending)
            active = {case["id"]: case for case in jobs.values()}
            queue = ReadyQueue(providers)
            wave = list(active.values())
            sizes = Counter()
            for case in pending:
                ident = case["id"]
                if ident in active:
                    continue
                lane = providers.provider(ident)
                if sizes[lane] < 120:
                    sizes[lane] += 1
                    queue.add(ident, case)
                    wave.append(case)
            write(scenario_file, wave)
            publish("running")
            finished = 0
            while (queue or jobs) and finished < 120:
                while len(jobs) < workers and queue:
                    case, lease = queue.take()
                    if case is None:
                        break
                    job = pool.submit(run_case, directory, case, api, False, gate, "run", BUDGET)
                    if lease:
                        print("Paced dispatch", case["id"], flush=True)
                        job.add_done_callback(lambda _, handle=lease: handle.close())
                    jobs[job] = case
                if not jobs:
                    time.sleep(1)
                    continue
                done, _ = wait(jobs, timeout=1 if len(jobs) < workers else None,
                               return_when=FIRST_COMPLETED)
                for job in done:
                    case = jobs.pop(job)
                    job.result()
                    if gate.database_unavailable.is_set():
                        publish("paused")
                        raise SystemExit(4)
                    if not collect(case):
                        raise RuntimeError(f"No matching receipt for {case['id']}")
                    finished += 1
                    publish("running")


def campaign(rows, run, *, api="http://localhost:8071"):
    if not run:
        plan(rows)
        return
    status = IMPROVEMENTS / "status.json"
    from round1_pipeline import pending_jobs
    if (not status.exists() or load(status).get("phase") != "complete" or pending_jobs(IMPROVEMENTS) or
            any((d / name).exists() for d in (BASELINE, IMPROVEMENTS)
                for name in ("fix-pending.json", "fix-awaiting-retest.json"))):
        raise SystemExit("Finish Round 1 and its improvement pass before starting Round 2")
    remaining = plan(rows)
    full = full_matrix(rows)
    queue = [r for r in full if r["id"] in remaining]
    if not queue:
        return
    path = OUT / "scenarios.json"
    write(path, queue)
    env = {**os.environ, "E2E_SCENARIOS": str(path)}
    env.pop("FORCE", None)
    test_account(env)
    subprocess.run([sys.executable, "-B", "-u", "scripts/e2e/batch.py",
                    "--results", str(OUT / "results.d"), "--status-file", str(OUT / "status.json"),
                    "--api", api, "--site-budget", str(BUDGET), "--wave-size", "120",
                    "--fix-command", "scripts/e2e/fix-checkpoint.sh"],
                   cwd=ROOT, env=env, check=True)


if __name__ == "__main__":
    main()
