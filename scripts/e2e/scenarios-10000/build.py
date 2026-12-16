#!/usr/bin/env python3
"""Check the parts of the 10,000 set and write ../scenarios-10000.json.

Each use case is asked in four locales: one English-speaking one and three
others, chosen by rotation so every locale gets an even share. A locale
whose language has no translation for a use case yet is reported and left
out, so the set can be built while translations are still arriving.

usage: build.py [--plan]   (--plan prints, per language, the ids it needs)
"""
import json, re, sys
from pathlib import Path

HERE = Path(__file__).parent
PER_CATEGORY = 13
PLACEHOLDER = re.compile(r"\{(city2?)\}")

def load(name):
    return json.loads((HERE / name).read_text(encoding="utf-8"))

def main():
    categories = load("categories.json")
    locales = load("locales.json")
    english = [l for l in locales if l["lang"] == "en"]
    others = [l for l in locales if l["lang"] != "en"]

    cases, errors = [], []
    for path in sorted((HERE / "usecases").glob("batch[0-9]*.json")):
        if path.name.endswith(".categories.json"):
            continue
        cases += json.loads(path.read_text(encoding="utf-8"))
    by_category = {}
    seen_ids, seen_text = set(), {}
    for case in cases:
        cid, cat, req = case.get("id"), case.get("category"), case.get("request", "")
        if cat not in categories:
            errors.append(f"{cid}: unknown category {cat}")
        if cid in seen_ids:
            errors.append(f"{cid}: repeated id")
        seen_ids.add(cid)
        key = re.sub(r"[^a-z0-9{} ]", "", req.lower()).strip()
        if key in seen_text:
            errors.append(f"{cid}: same request as {seen_text[key]}")
        seen_text[key] = cid
        if set(PLACEHOLDER.findall(req)) != set(re.findall(r"\{(\w+)\}", req)):
            errors.append(f"{cid}: unknown placeholder in {req!r}")
        if case.get("place") not in ("none", "near", "city", "route"):
            errors.append(f"{cid}: place is {case.get('place')!r}")
        by_category.setdefault(cat, []).append(case)
    for cat in categories:
        n = len(by_category.get(cat, []))
        if n != PER_CATEGORY:
            errors.append(f"{cat}: {n} use cases, want {PER_CATEGORY}")

    translations, filled = {}, {}
    for lang in sorted({l["lang"] for l in others}):
        path = HERE / "translations" / f"{lang}.json"
        translations[lang] = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        # A language whose city names change form by case (Ukrainian, Russian)
        # has one locale: its requests are kept with the cities written in.
        done = HERE / "translations" / f"{lang}.filled.json"
        if done.exists():
            filled[lang] = json.loads(done.read_text(encoding="utf-8"))

    scenarios, needed, missing = [], {}, 0
    for i, case in enumerate(cases):
        chosen = [english[i % len(english)]] + [others[(i * 3 + k) % len(others)] for k in range(3)]
        for locale in chosen:
            lang = locale["lang"]
            if lang == "en":
                text = case["request"]
            else:
                needed.setdefault(lang, []).append(case["id"])
                text = translations[lang].get(case["id"])
                if not text:
                    missing += 1
                    continue
                if lang in filled:
                    text = filled[lang].get(case["id"])
                    if not text or "{" in text:
                        errors.append(f"{case['id']} [{lang}]: no filled request")
                        continue
                elif sorted(PLACEHOLDER.findall(text)) != sorted(PLACEHOLDER.findall(case["request"])):
                    errors.append(f"{case['id']} [{lang}]: placeholders differ from the English")
                    continue
            en = lang == "en"
            text = text.replace("{city2}", locale["city2"] if en else locale["city2Local"])
            text = text.replace("{city}", locale["city"] if en else locale["cityLocal"])
            scenarios.append({
                "id": f"{case['id']}.{lang}-{locale['country'].lower()}-{re.sub(r'[^a-z]', '', locale['city'].lower())[:6]}",
                "category": case["category"],
                "request": text,
                "country": locale["country"],
                "timeZone": locale["timeZone"],
                "location": {"latitude": locale["latitude"], "longitude": locale["longitude"]},
                "lang": lang,
            })

    if "--plan" in sys.argv:
        (HERE / "translations" / "needed.json").write_text(
            json.dumps(needed, indent=1), encoding="utf-8")
        print({lang: len(ids) for lang, ids in needed.items()})
    for e in errors[:60]:
        print("error:", e)
    ids = [s["id"] for s in scenarios]
    assert len(ids) == len(set(ids)), "scenario ids repeat"
    out = HERE.parent / "scenarios-10000.json"
    out.write_text(json.dumps(scenarios, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(cases)} use cases, {len(scenarios)} scenarios written, "
          f"{missing} waiting on a translation, {len(errors)} errors")
    sys.exit(1 if errors else 0)

main()
