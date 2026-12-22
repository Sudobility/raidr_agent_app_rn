"""Match zero-result scenarios to public crawl seeds from existing site research."""

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from batch import ROOT, current_result, save


# Use the closest existing source collections for categories added after the study.
RELATED = {
    "entertainment": "movies tv_streaming theater nightlife festivals",
    "concerts": "music",
    "podcasting": "podcasts",
    "hobbies": "video_games board_games arts_crafts sewing_knitting collectibles",
    "events": "museums weddings parties birthdays religion_community kids_activities party_supplies",
    "restaurants": "coffee_cafes bakeries food_delivery takeout",
    "groceries": "meal_kits farmers_markets wine_beer_spirits",
    "recipes": "cooking_techniques diets_nutrition",
    "transit": "trains buses ride_hailing",
    "cars": "car_rental",
    "travel": "road_trips cruises travel_documents",
    "outdoor": "cycling camping hiking winter_sports water_sports",
    "hotels": "vacation_rentals",
    "tech": "electronics phones computers cameras smart_home wearables software_apps audio_gear printers_office",
    "health": "doctors mental_health hospitals_urgent_care sleep physiotherapy womens_health mens_health kids_health",
    "pharmacies": "medications",
    "finance": "personal_loans credit_cards mortgages investing retirement budgeting crypto currency_exchange",
    "learning": "universities online_courses language_learning tutoring test_prep scholarships",
    "jobs": "career_advice resumes_interviews freelancing",
    "housing": "real_estate_buying renting",
    "furniture": "interior_design storage",
    "home_repair": "renovation plumbing_electrical pest_control diy_tools",
    "utilities": "energy_solar",
    "home_safety": "security_systems",
    "gardening": "landscaping",
    "clothing": "fashion shoes jewelry watches tailoring_alterations",
    "beauty": "cosmetics hair_salons spas tattoos",
    "vision": "eyewear",
    "fitness": "running yoga swimming martial_arts",
    "sports": "team_sports golf tennis_racket",
    "pet_care": "pets_adoption dog_training aquariums_birds",
    "books": "writing_publishing",
    "shopping": "kitchen_tools used_goods auctions coupons_deals price_tracking returns_warranty toys baby_products office_supplies",
    "digital_services": "subscriptions",
    "childcare": "baby_parenting",
    "eldercare": "senior_living",
    "volunteering": "charity_donations",
}
CATEGORY_SOURCE = {category: group for group, categories in RELATED.items()
                   for category in categories.split()}
MARKET_HINTS = {"en": "US", "es": "ES", "fr": "FR", "de": "DE", "it": "IT",
                "pt": "BR", "ja": "JP", "ko": "KR", "zh": "CN"}
MARKET_TLDS = {"UK": "GB", "EU": None}
BLOCKED_LABELS = {"ads", "analytics", "auth", "captcha", "cdn", "files", "login",
                  "static", "tracking"}


def load(path):
    return json.loads(path.read_text())


def origin(url):
    parsed = urlsplit(url)
    host = parsed.hostname or ""
    if (parsed.scheme not in {"https", "http"} or parsed.username or parsed.password
            or not re.fullmatch(r"[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,63}", host)
            or host.split(".")[0] in BLOCKED_LABELS
            or host.endswith((".example", ".internal", ".test", ".local", ".invalid"))):
        return None
    return f"https://{host}"


def key(site):
    return urlsplit(site).hostname.removeprefix("www.")


def match_sources(case, place, sites, attempted):
    lang = case.get("lang", "en").split("-")[0]
    country = case["country"]
    local = place in {"near", "city", "route"}
    candidates = []
    for row in sites.get(lang, []):
        site = origin(row["site"])
        if not site or key(site) in attempted:
            continue
        tld = key(site).rsplit(".", 1)[1].upper()
        market = MARKET_TLDS.get(tld, tld)
        if len(tld) == 2 and tld not in {"AI", "CO", "IO", "ME", "TV"} and market != country:
            continue
        if local and MARKET_HINTS.get(lang) != country and market != country:
            continue
        candidates.append((site, row.get("source", "research")))
    return candidates


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--research", type=Path, required=True)
    cli.add_argument("--results", type=Path, required=True)
    cli.add_argument("--output", type=Path, required=True)
    cli.add_argument("--direct-sources", type=Path)
    args = cli.parse_args()
    source = ROOT / "scripts/e2e/scenarios-10000"
    places = {row["id"]: row["place"] for file in (source / "usecases").glob("batch[0-9].json")
              for row in load(file)}
    provenance = load(args.research / "category-language-provenance.json")
    direct = load(args.direct_sources) if args.direct_sources else {}
    groups = {}
    result_cases = {}

    for case in load(source.with_suffix(".json")):
        ident = case["id"]
        receipt = args.results / f"{ident}.result"
        if not receipt.exists() or receipt.read_text().split()[-1] != "RUN_ZERO":
            continue
        if not current_result(args.results, case):
            continue
        category = case["category"]
        place = places[ident.rsplit(".", 1)[0]]
        details = receipt.with_suffix(".json")
        ran = load(details).get("ran", []) if details.exists() else re.findall(
            r"^    site (\S+):", receipt.with_suffix(".log").read_text(), re.M)
        attempted = {key(f"https://{host}") for host in ran}
        pool = provenance.get(category) or provenance.get(CATEGORY_SOURCE.get(category), {})
        candidates = match_sources(case, place, pool, attempted)
        candidates.extend((site, "direct") for url in direct.get(ident, [])
                          if (site := origin(url)) and key(site) not in attempted)
        result_cases[ident] = {"category": category, "country": case["country"],
                               "lang": case.get("lang", "en"), "request": case["request"],
                               "sites": []}
        for site, evidence in candidates:
            canonical = key(site)
            entry = groups.setdefault(canonical, {"origin": site, "cases": [], "categories": [],
                                                   "priority": 900, "sources": []})
            if ident not in entry["cases"]:
                entry["cases"].append(ident)
                result_cases[ident]["sites"].append(entry["origin"])
            if category not in entry["categories"]:
                entry["categories"].append(category)
            if evidence not in entry["sources"]:
                entry["sources"].append(evidence)
            if evidence == "direct":
                entry["priority"] = 1000

    jobs = sorted(groups.values(),
                  key=lambda row: (-row["priority"], -len(row["cases"]), row["origin"]))
    misses = Counter(row["category"] for row in result_cases.values() if not row["sites"])
    save(args.output, json.dumps({"cases": result_cases, "jobs": jobs}, ensure_ascii=False) + "\n")
    print(f"{len(jobs)} unique crawl candidates for {len(result_cases)-sum(misses.values())}/{len(result_cases)} zero-result cases")
    print("Largest source gaps:", misses.most_common(15))


if __name__ == "__main__":
    main()
