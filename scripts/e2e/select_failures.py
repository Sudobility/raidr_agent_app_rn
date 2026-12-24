"""Print matching failing campaign IDs for a fix, using only local receipts."""
import argparse
import json
from collections import defaultdict, deque
from pathlib import Path

from batch import ROOT, current_result


def select(cases, directory, check, outcome, category, language, limit=None):
    by_language = defaultdict(deque)
    for case in cases:
        lang = case.get("lang", "en")
        if (language and lang != language) or (category and case.get("category") != category):
            continue
        ident = case["id"]
        receipt = directory / (ident + ".result")
        if not receipt.exists():
            continue
        fields = receipt.read_text().strip().split("\t")
        if len(fields) != 3 or fields[1] not in ("0", "1") or (outcome and fields[2] != outcome):
            continue
        if fields[1:] == ["0", "DONE_ITEMS"] or not current_result(directory, case):
            continue
        if check:
            log = (directory / (ident + ".log")).read_text(errors="replace")
            if not any(line.lstrip().startswith("✗ ") and check.casefold() in line.casefold()
                       for line in log.splitlines()):
                continue
        by_language[lang].append(ident)

    # Interleave locales so one language cannot fill every slot in a small sample.
    groups = deque(by_language.values())
    while groups and limit != 0:
        group = groups.popleft()
        yield group.popleft()
        if group:
            groups.append(group)
        if limit is not None:
            limit -= 1


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    base = ROOT / "scripts/e2e"
    cli.add_argument("--scenarios", type=Path, default=base / "scenarios-10000.json")
    cli.add_argument("--results", type=Path, default=base / "results/loop-10000/results.d")
    cli.add_argument("--check", help="Text in a failed assertion")
    cli.add_argument("--outcome", help="Receipt outcome, for example RUN_ZERO")
    cli.add_argument("--category")
    cli.add_argument("--lang")
    cli.add_argument("--limit", type=int, help="Optional sample size. Defaults to all matches.")
    args = cli.parse_args()
    if not (args.check or args.outcome) or (args.limit is not None and args.limit < 1):
        cli.error("supply --check or --outcome and use a positive --limit if specified")
    ids = select(json.loads(args.scenarios.read_text()), args.results, args.check,
                 args.outcome, args.category, args.lang, args.limit)
    for ident in ids:
        print(ident)
