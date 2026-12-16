# Brief: translate one language's requests

You are translating short requests that people type into a consumer
assistant app ("Find a dentist near me open on Saturday"). Your input file
is a JSON object of `id: English request`. Write a JSON object with the
same ids and the request in your target language.

Rules:
- Write what a native speaker in that country would naturally type: short,
  everyday, not a word-for-word rendering. Keep it one sentence or phrase.
- Keep the meaning, including any time ("tonight", "this weekend") and
  any limit ("under 50", "cheapest"). For a monetary budget, use a rounded
  amount in the target locale’s currency and name the currency. Preserve the
  purchasing intent and any per-hour, per-night or per-month qualifier. Keep
  nonmonetary limits such as time, distance and percentages as written.
- Keep the placeholders `{city}` and `{city2}` exactly as they are, each
  the same number of times as in the English. They are replaced later by
  city names in your language, so put them where a city name reads
  naturally (with the right particle or preposition around them).
- Keep global names as people write them in your language (iPhone,
  Netflix, Bitcoin). Do not add country-specific brands or institutions.
- Use the script and spelling of the target: zh is Simplified Chinese as
  written in Singapore, zh-hant is Traditional Chinese as written in
  Taiwan, es must read naturally in both Spain and Mexico, pt is Brazilian
  Portuguese, ru is Russian, uk is Ukrainian.
- Every id in the input must be in the output; add none.

Write the output file with a script or the Write tool, then check it with
python3: it parses, has exactly the input's ids, no value is empty or
still English, and each value has the same placeholders as its English.
Fix what the check finds. Report only: the path, the count, and anything
you could not satisfy.
