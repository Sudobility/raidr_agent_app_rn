# Brief: write the use cases for one batch

You are writing test requests for a consumer assistant app. A user types a
request; the app finds websites that can answer it (listings, prices,
schedules, availability, facts) and shows results. Each request you write
will be asked from many countries and translated into many languages.

For every category in your batch's category file, write exactly 13 use
cases: the 13 things real people most often ask for in that category.

Rules for each request:
- One natural sentence or phrase a person would type, 4 to 16 words, in
  plain English. Vary the phrasing across the 13 (question, "Find ...",
  "Compare ...", a bare phrase like "Cheap flights to {city2} next month").
- It must be answerable from public websites without the user's own
  account: finding, comparing, looking up, checking availability, prices,
  hours, schedules, how-to facts. No "my orders", no "write me a poem",
  no chit-chat.
- It must make sense in any country. Do not name institutions, chains,
  brands, leagues, laws, currencies or units that belong to one country
  (no DMV, IRS, 401k, zip code, Walmart, NFL, dollars, miles). Say it
  generically ("renew a driving licence", "a supermarket", "the local
  football league"). Global things are fine (iPhone, Netflix, Champions
  League, Olympics, Bitcoin).
- Places: either no place at all, or "near me" / "nearby" / "in my area",
  or the placeholder {city} for the user's own city, or {city2} for another
  city (use {city} and {city2} together for a trip between them). Never
  write a real place name.
- Within a category the 13 must be clearly different needs, and across
  them mix: about 4 local ("near me" or {city}), about 6 with no place,
  and where it fits about 3 with a time or a price limit ("tonight",
  "this weekend", "tomorrow", "under 50", "cheapest").
- No two requests in your whole batch may be near-duplicates.

Output: one JSON file, an array of objects, in category order:

  {"id": "<category>-01", "category": "<category>", "request": "...",
   "place": "none" | "near" | "city" | "route"}

- id is the category name, a hyphen, and 01 to 13.
- place says which kind the request is: "none" (no place), "near" (near
  me / nearby / in my area), "city" ({city} only), "route" ({city} and
  {city2}, or {city2} as a destination).

Write the file with the Write tool to the output path you are given, then
check it: it must parse as JSON, hold 13 entries per category with ids
01 to 13, and contain no real place names. Run a short python3 check and
fix what it finds. Report only: the path, the entry count, and anything
you could not satisfy.
