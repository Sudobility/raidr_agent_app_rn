#!/usr/bin/env python3
"""Pick a fixed, spread-out sample of scenario IDs for quick before-and-after runs.

A full round takes days. This sample takes one use case from every category in
every language in turn, so each language and each category carries about the
same weight as in the full set. The choice depends only on the scenario file,
the size and the seed, so the same command always yields the same IDs.

    python3 -B scripts/e2e/benchmark_sample.py --size 500 > scripts/e2e/benchmark-500.ids
    python3 scripts/e2e/batch.py --ids-file scripts/e2e/benchmark-500.ids \\
        --results scripts/e2e/results/benchmark/NAME

Use a new results directory for each build being compared.
"""
import argparse
import hashlib
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def rank(seed, text):
    """A stable pseudo-random order that does not depend on file order."""
    return hashlib.sha256(f"{seed}:{text}".encode()).hexdigest()


def sample(scenarios, size, seed="benchmark-1"):
    cells = defaultdict(list)
    for scenario in scenarios:
        cells[(scenario["lang"], scenario["category"])].append(scenario["id"])
    for ids in cells.values():
        ids.sort(key=lambda case: rank(seed, case))
    languages = sorted({lang for lang, _ in cells})
    # Visit categories in a different stable order for each language, so a
    # small sample does not take the same few categories everywhere.
    queues = {
        lang: sorted((cat for own, cat in cells if own == lang),
                     key=lambda cat: rank(seed, f"{lang}/{cat}"))
        for lang in languages
    }
    weight = {lang: sum(len(cells[(lang, cat)]) for cat in queues[lang]) for lang in languages}
    total = sum(weight.values())
    size = min(size, total)
    # Each language gets its share of the full set, to the nearest case.
    quota = {lang: size * weight[lang] // total for lang in languages}
    for lang in sorted(languages, key=lambda l: -(size * weight[l] % total))[:size - sum(quota.values())]:
        quota[lang] += 1
    picked = []
    for lang in languages:
        depth, taken = 0, 0
        while taken < quota[lang]:
            before = taken
            for cat in queues[lang]:
                ids = cells[(lang, cat)]
                if depth < len(ids) and taken < quota[lang]:
                    picked.append(ids[depth])
                    taken += 1
            if taken == before:
                break
            depth += 1
    return sorted(picked)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--scenarios", type=Path, default=ROOT / "scenarios-10000.json")
    parser.add_argument("--size", type=int, default=500)
    parser.add_argument("--seed", default="benchmark-1")
    args = parser.parse_args()
    for case in sample(json.loads(args.scenarios.read_text()), args.size, args.seed):
        print(case)


if __name__ == "__main__":
    main()
