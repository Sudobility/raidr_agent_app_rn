"""Search the two local metadata indexes. No requests or code execution."""
import argparse
import gzip
import json
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2] / "docs" / "providers"


def matches(terms, site, kinds):
    for kind in kinds:
        with gzip.open(ROOT / (kind + ".jsonl.gz"), "rt", encoding="utf8") as stream:
            for line in stream:
                if not all(term in line.casefold() for term in terms):
                    continue
                row = json.loads(line)
                if site:
                    hosts = [urlsplit(row.get(field, "")).hostname or "" for field in ("website", "endpoint")]
                    if kind == "apis":
                        hosts.append(row["id"].partition(":")[0].lower())
                    if not any(h == site or h.endswith("." + site) for h in hosts):
                        continue
                yield {"source": kind, **row}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("terms", nargs="*")
    parser.add_argument("--site", help="Domain or site URL")
    parser.add_argument("--source", choices=("apis", "mcp"))
    args = parser.parse_args()
    site = ""
    if args.site:
        site = urlsplit(args.site if "://" in args.site else "//" + args.site).hostname
        if not site:
            parser.error("Invalid site")
        site = site.removeprefix("www.")
    elif not args.terms:
        parser.error("Provide search terms or --site")
    kinds = [args.source] if args.source else ["apis", "mcp"]
    for row in matches([s.casefold() for s in args.terms], site, kinds):
        print(json.dumps(row, ensure_ascii=True))
