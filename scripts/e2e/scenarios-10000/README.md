# The 10,000-scenario set

About 2,500 common consumer use cases (190 categories, 13 each), each asked
in four locales (language + city), for about 10,000 scenarios.

- `categories.json`: the categories.
- `locales.json`: the locales (language, country, city, time zone, point,
  a second city for trips, and both cities' names in the language).
- `usecases/batch*.json`: the use cases in English. A request may hold
  `{city}` (the user's city) and `{city2}` (another city, for trips).
- `translations/<lang>.json`: the requests in each other language, by id,
  with the placeholders kept.
- `build.py`: checks the parts and writes `../scenarios-10000.json`.
- `translations/<lang>.filled.json`: for a language whose city names change
  form by case (Ukrainian, Russian; one locale each), the requests with the
  cities already written in. `build.py` uses it in place of the placeholders.
