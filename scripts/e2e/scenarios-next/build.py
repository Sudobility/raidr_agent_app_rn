#!/usr/bin/env python3
"""Build the separate second round from the first round's translations and new requests."""

import argparse
from collections import Counter, defaultdict, deque
import json
from pathlib import Path
import re
import unicodedata
from zoneinfo import ZoneInfo


HERE = Path(__file__).resolve().parent
FIRST = HERE.parent / "scenarios-10000"
LOCALE_FIELDS = ("lang", "country", "city", "timeZone", "latitude", "longitude",
                 "cityLocal", "city2", "city2Local")
PLACEHOLDER = re.compile(r"\{(city2?)\}")


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", text).encode(
        "ascii", "ignore").decode().lower()).strip("-")


def scenario(case_id, category, text, locale):
    text = PLACEHOLDER.sub(lambda match: locale[match[1] + "Local"], text)
    lang, country = locale["lang"], locale["country"]
    return {"id": f"r2-{case_id}.{lang}-{country.lower()}-{slug(locale['city'])}",
            "category": category, "request": text, "country": country,
            "timeZone": locale["timeZone"], "location": {
                "latitude": locale["latitude"], "longitude": locale["longitude"]
            }, "lang": lang}


def request_key(row, place):
    text = "".join(ch for ch in unicodedata.normalize("NFKC", row["request"]).casefold()
                   if ch.isalnum())
    location = tuple(row["location"].values()) if place != "none" else ()
    return row["lang"], row["country"], text, location


def prepare_candidates(base, existing, original_locales, new_locales, new_requests):
    old_variants = {(row["id"].rsplit(".", 1)[0], row["lang"], row["country"],
                     row["location"]["latitude"], row["location"]["longitude"])
                    for row in existing}
    seen = {request_key(row, base[row["id"].rsplit(".", 1)[0]]["place"])
            for row in existing}
    languages = {locale["lang"] for locale in original_locales}
    translated = {lang: load(FIRST / "translations" / f"{lang}.json")
                  for lang in languages - {"en"}}
    authored = []
    localized = defaultdict(lambda: defaultdict(deque))

    def add(case_id, category, place, text, locale, pool):
        row = scenario(case_id, category, text, locale)
        key = request_key(row, place)
        if key not in seen:
            seen.add(key)
            pool.append(row)

    for case in new_requests:
        for locale in original_locales + new_locales:
            if "cities" in case and locale["city"] not in case["cities"]:
                continue
            lang = locale["lang"]
            text = case["requests"].get(lang)
            if text:
                add(case["id"], case["category"], case["place"], text, locale, authored)

    for index, case in enumerate(base.values()):
        # Vary the first locale considered so same-country global questions do
        # not always go to the first eligible city in the configuration.
        offset = index % len(new_locales)
        for locale in new_locales[offset:] + new_locales[:offset]:
            lang = locale["lang"]
            text = (case["request"] if lang == "en" else translated[lang].get(case["id"]))
            if not text:
                continue
            variant = (case["id"], lang, locale["country"], locale["latitude"], locale["longitude"])
            if variant in old_variants:
                continue
            # Existing RU/UK translations with named cities were inflected for
            # their original locale. Only reuse requests without city names.
            if lang in {"ru", "uk"} and PLACEHOLDER.search(case["request"]):
                continue
            add(case["id"], case["category"], case["place"], text, locale,
                localized[case["category"]][(lang, locale["country"], locale["city"])])
    return authored, localized


def interleave(queues):
    ready = deque(queues)
    while ready:
        queue = ready.popleft()
        item = next(queue, None)
        if item is not None:
            yield item
            ready.append(queue)


def build(count):
    base = {case["id"]: case
            for path in sorted((FIRST / "usecases").glob("batch[0-9].json"))
            for case in load(path)}
    original = load(FIRST / "locales.json")
    locale_rows = load(HERE / "locales.json")
    if any(len(row) != len(LOCALE_FIELDS) for row in locale_rows):
        raise ValueError("An additional locale has the wrong number of fields")
    additional = [dict(zip(LOCALE_FIELDS, row)) for row in locale_rows]
    first_round = load(FIRST.with_suffix(".json"))
    authored, localized = prepare_candidates(base, first_round, original, additional,
                                             load(HERE / "requests.json"))
    authored_by_category = defaultdict(list)
    for row in authored:
        authored_by_category[row["category"]].append(row)
    def in_category(category):
        yield from authored_by_category[category]
        yield from interleave(iter(queue) for queue in localized[category].values())

    rows = []
    for row in interleave(in_category(category) for category in localized):
        rows.append(row)
        if len(rows) == count:
            break
    if len(rows) != count:
        raise ValueError(f"Expected {count} cases, generated {len(rows)}")

    zones = {row["timeZone"] for row in rows}
    for zone in zones:
        ZoneInfo(zone)
    ids = {row["id"] for row in rows}
    existing_ids = {row["id"] for row in first_round}
    if len(ids) != count or ids & existing_ids:
        raise ValueError("Scenario IDs overlap or repeat")
    if {row["lang"] for row in rows} != {row["lang"] for row in first_round}:
        raise ValueError("The next round must cover the same languages")
    if {row["category"] for row in rows} != {row["category"] for row in first_round}:
        raise ValueError("The next round must cover the same categories")
    for row in rows:
        if (not re.fullmatch(r"[\w.-]+", row["id"]) or not 2 <= len(row["request"]) <= 500
                or "{" in row["request"] or "}" in row["request"]
                or not re.fullmatch(r"[A-Z]{2}", row["country"])
                or not -90 <= row["location"]["latitude"] <= 90
                or not -180 <= row["location"]["longitude"] <= 180):
            raise ValueError(f"Invalid scenario: {row['id']}")
    authored_ids = {row["id"] for row in authored}
    return rows, len(ids & authored_ids)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--output", type=Path, default=HERE.parent / "scenarios-next.json")
    args = cli.parse_args()
    records, new_count = build(10_000)
    args.output.write_text(json.dumps(records, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(records)} scenarios ({new_count} from new requests) across "
          f"{len({row['country'] for row in records})} countries")
    print(dict(sorted(Counter(row["lang"] for row in records).items())))
