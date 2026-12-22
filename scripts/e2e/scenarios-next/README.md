# Round two E2E scenarios

`../scenarios-next.json` contains 10,000 additional live cases in 15 languages
across 190 categories. The builder mixes new requests with unused language,
country, and city combinations of existing requests. When a request has no
place dependence, changing cities within a country does not create a new case.
The new prompts cover constraints such as time, included baggage, accessibility,
online menu prices, in-store pickup, and walk-up tickets.

- `locales.json` adds locales to the first corpus's locale list. Each row gives
  the language, country, city, IANA time zone, latitude, longitude, local city
  name, paired city, and local paired city name.
- `requests.json` contains newly authored requests by language. When a route or
  activity is relevant only to some cities, `cities` limits its expansion.
- `build.py` reuses the first corpus's translations and validates the resulting
  IDs, request text, and locale data. The order interleaves categories and
  locales. Regenerate with `python3 scripts/e2e/scenarios-next/build.py`.

Keep round two's receipts separate so the first campaign can resume independently.
To inspect the round without calling the model or live sites, run the following.

```sh
E2E_SCENARIOS=scripts/e2e/scenarios-next.json python3 scripts/e2e/batch.py \
  --status --results scripts/e2e/results/loop-next/results.d
```
