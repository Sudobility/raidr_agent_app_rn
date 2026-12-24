# Use-case end-to-end failures (working tracker)

Running the consumer use-case suites (`scripts/e2e/scenarios-1000/3000`) through the
real agent flow (`/intent → /prepare → /runs`) and recording cases that return
**0 results** or crash, with a root-cause tag so we can fix in batches.

Harness: `E2E_SCENARIOS=<file> bun run e2e:suite --api=http://localhost:<port> --require-results`
Per-scenario transcripts + records land in `scripts/e2e/results/<timestamp>/` (gitignored).

## Fix and retest

Start the local test API with `bun run e2e:api`. It uses Claude Code subscription
authentication and listens on port 8071, the default for the single runner, suite,
and batch. ShapeShyft renders the prompts.
Use `RAIDR_E2E_ENGINE=cloud bun run e2e:api` for an explicit hosted-model comparison.

Use the saved campaign to find a shared failure before spending model calls. The selector skips
outages and stale requests and interleaves all matches across languages. Supply `--limit` only
when you want a diagnostic sample. Keep retest batches in a
separate results directory so they can be compared with the campaign receipts.

```bash
python3 scripts/e2e/batch.py --status --results scripts/e2e/results/loop-10000/results.d
python3 scripts/e2e/select_failures.py --check 'form needs nothing typed'
python3 scripts/e2e/select_failures.py --outcome RUN_ZERO
```

Verify code changes with `scripts/e2e/harness.test.js` and the relevant app or backend tests first.
For a live probe, `--through=intent|route|prepare` stops at the failing step. `--reuse-plan=FILE`
can replay upstream steps for a Route or Prepare check, and `--through=run --reuse-plan=FILE`
can replay all three planning steps for a Run check. Add `--refresh-from=route` or
`--refresh-from=prepare` to rerun a changed stage and its downstream steps. Live reuse requires
matching inputs and a capture less than ten minutes old.

`batch.py --ids-file FILE --results DIR` resumes a batch by receipt and saves a `*.plan.json`
for failures with captured planning data. A batch runs up to eight scenarios in parallel by
default. Set `P` to override the worker count. Add `--through intent`, `--through route`, or
`--through prepare` to test one stage across a batch. Its receipts go to a separate subdirectory.
For a coverage batch with many categories, try `--interleave-categories` to spread adjacent
requests across categories. The flag keeps each category's internal order and uses the same
case IDs, checkpoints, and site budget. Leave it off for a targeted batch with a deliberate order.

For the fix-and-retest campaign, add `--wave-size 120 --fix-command scripts/e2e/fix-checkpoint.sh`.
At the end of each wave, the batch drains its workers and passes the fixer every current receipt
since the last reviewed timestamp, with all failed IDs grouped by reason, category and language.
Attempt as many fixes as the evidence supports across all sites. Check every
language variant of the use case and reuse the settings across other applicable
intents, sites and categories. Follow [the settings and replay workflow](../../docs/fixing.md#reuse-each-fix-across-languages). Prioritize shared code paths,
then continue through smaller groups and individual failures. Look for the same causes across
languages and earlier waves. Use `--fix-since` with
a Unix timestamp in nanoseconds when resuming an existing manually reviewed campaign. The
default fixer uses local Codex for app and harness edits and checks. It moves on when a finding
requires another checkout, a live retest, or additional evidence. The batch saves the deferred
items, case IDs, and review manifest under `fix-deferred/` in its results directory and dispatches
the next wave. The review cutoff advances so deferred findings do not repeatedly block dispatch.
Measure each fix on the same affected cases and previously passing controls. The primary metric
is cases that return results and pass every check. Cases returning any results are the secondary
metric. A stage-only retest can verify the defect but does not measure either campaign outcome.
List every case targeted by an attempted fix in `attempted`, including earlier waves and fixes
that failed local checks or remain deferred. The checkpoint runner saves these targets in
`fix-awaiting-retest.json` and repeats each distinct case end to end with a passing control per
available checkpoint language. An interrupted batch resumes the saved attempts. `fix-retests/`
holds the comparison and transcripts, preserving the original campaign receipts.

Live E2E scenarios try up to five sites by default, with no automatic widening. Use
`--site-budget=8` with the single runner, suite, or batch for a wider check. Use a separate
results directory for a wider batch so existing receipts do not skip the retests.
Given the same scenario file, API URL and scenario ID,
`--replay-plan=FILE --through=prepare` rechecks a captured Run plan without authentication, network
requests, or model calls. A missing or mismatched response fails the replay. Use a fresh live
sample after changes to prompts, routing, the catalog, or site behavior.

For a large live campaign against a local `raidr_agent_api`, `AI_INTENT_SHORTLIST=1` uses
catalog routing to recall labels for Intent and caps the vocabulary at 256. Check multilingual
recall against a subset of existing results before starting a coverage batch. Set
`AI_INTENT_CONTEXT` only for an isolated prompt comparison. These settings are opt-in.

## Root-cause tags
- `stale-manifest` — catalog serves a pre-fix manifest (version path `/{id}/`, public key
  mislabeled as login). Code is fixed; needs the site re-processed + republished.
- `auth-gated` — site genuinely needs a user sign-in (401), no anonymous path.
- `no-extract` — tool returned 200 but no results were extracted (schema/extraction gap).
- `no-candidates` — routing/catalog returned no runnable site for the request.
- `redirect` — site 3xxّ'd the call (often same as stale-manifest or a missing header).
- `other` — see note.

## Process (per user, 2026-12-03)
When a site needs re-crawling or re-parsing: **fix the root cause in the crawler and/or API first,
then add the site back to the queue** with `raidr-crawler enqueue <origin>` (or `enqueue <origin>
--reuse` to re-parse its saved bundle without re-crawling). The worker fleet re-crawls/re-parses and
republishes with the fix — do NOT hand-`rewrite`/publish each site. (Deploy caveat: the worker must
be running the fixed crawler/processor/raidr_types for the enqueue to help.)
For a test that needs a new manifest, record the scenario ID and the crawl job IDs.
`retest_after_crawl.py` waits for those jobs, checks that at least one published a manifest,
then repeats the original test end to end into a separate results directory. Use the same
catalog that the E2E API reads from. A delivered crawl without a manifest remains deferred.

## Known blocker (affects most cases)
The live catalog was **not** re-crawled after the crawler/processor fixes, so nearly every
site with a numbered-version API or a public app key is still broken in the catalog. These get
enqueued (above) once their root cause is confirmed. Until the queue drains, `stale-manifest`
dominates and is not separately actionable per use case.

## Systemic issues found (fix once, helps many cases)

### S1 — planner could not fill collapsed `body` object inputs (HIGH impact) — FIXED (option B)
The UTCP projection collapsed a multi-field JSON body into one wrapper object input `body`, which
the planner could not populate, so POST-body searches went out empty → 0 results. FIX: gave UTCP a
native multi-field body — `body_fields` (plural) in `UtcpHttpCallTemplate`, handled in
`raidr_types/src/upstream.ts buildUtcpRequest`, and emitted by `raidr_api/src/utcp/project.ts` as
top-level inputs (so the planner fills top-level `query`/`geo` directly, matching
`buildUpstreamRequest`). VERIFIED end-to-end: resy `search_venues` → 200 and the run returns real
SF Chinese restaurants (HK Lounge Bistro, Dragon Well, Mission Chinese). Tests added in
`raidr_types/src/upstream.test.ts`. DEPLOY: `raidr_types` must be released and `raidr_api` +
`raidr_agent_api` bumped (locally I rebuilt `raidr_types` and staged its `dist` into both, and run
agent_api on :8041 to pick it up).

### S4 — results often have no page link; extraction is run-to-run variable (MED) — OPEN
resy hits carry `url_slug`/location but not a full venue URL, and the extractor won't build URLs, so
`sourceUrl` comes back "" (answered-without-link). Also the same request extracted 3 results one run
and 0 another (planner/extractor non-determinism). Watch across the suite; may need a per-site URL
template or a steadier extraction prompt.

### S2 — `rewrite --no-claude` degrades tool names (LOW impact) — OPEN
Republishing with `--no-claude` names tools mechanically from the path (`search_3_venuesearch`,
`list_3_collections`) instead of claude's `search_venues`. Cosmetic + may slightly hurt tool/candidate
selection. Fix: re-publish affected sites without `--no-claude` (reuses cached descriptions; cheap).

### S3 — candidate selection is non-deterministic (MED impact) — WATCH
The same request selected `api.resy.com` on one run and omitted it the next (model-driven label →
candidate ranking). May also be sensitive to a site's labels (which the `--no-claude` republish can
change). Watch whether good sites get dropped from candidates.

## Per-site failure map (from the 1,000-case run, interim @240 records) — the path to 100%

Use the site counts to find shared defects across providers. "cand" = times a candidate; "produced" =
results it yielded. High cand + 0 produced = top levers.

### Cluster A — public key not captured (Bug B too narrow) → broaden detector, then enqueue
Sites tagged `auth: api_key Bearer ${API_KEY}` with NO static public key, that (like resy) almost
certainly ship a public app key anonymous browsers use. The crawler's `detectPublicKeyHeader` only
matches resy's exact shape; it misses other header schemes AND query-param keys.
- `redsky.target.com` (cand 28, 0 produced) — Target's redsky API uses a public **query-param** key
  (`?key=…`), not a Bearer header. Needs: (1) broaden detection to query-param public keys, (2) a
  way to bake a static **query param** (today only static headers are baked). Then enqueue.
- `seatgeek.com` (14, 0), `feverup.com` (14, 0), `www.cvs.com` (23, 0) — Bearer-tagged; check for a
  public token literal in their JS and bake as a static header (resy-style), then enqueue.
WHAT TO DO: broaden the crawler's public-key detector (header schemes + query-param keys), add a
static-query-param bake path (manifest + project.ts + buildUtcpRequest), re-enqueue these sites.

### Cluster B — wrong endpoints captured (crawl quality) → improve crawl interaction
The crawl recorded account/cart/write/login endpoints, not the site's search/data API.
- `www.amazon.com` (cand 20, 0) — captured `cart/add-to-cart`, `x-api-csrf-token`; no product search.
- `brownbook.net` (14, 0) — captured `business/endorsement/make` (a write), not business search.
- `wunderground.com` (10, 0) — captured `passwordless/email/magic-link` (login), not weather.
WHAT TO DO: the crawl must exercise the site's SEARCH flow (type a query, submit) so the data API is
observed; otherwise these sites can't serve the use case and should be dropped as candidates. Harder;
some (amazon product search) have no clean public API — those categories need better candidate sites.

### Cluster C — done but 0 produced (extraction / wrong data) → inspect response + extraction
Calls return 200 but extraction yields nothing: `www.bettycrocker.com` (10 done, 0), `megalista.com`
(12, 0), `dggo.dollargeneral.com` (12, 0), some `www.tasteatlas.com`. WHAT TO DO: inspect each tool's
200 body — either the tool returns non-result data (wrong tool) or the extractor misses its shape
(S4). Fix extraction prompt/shape or drop the tool.

### Cluster D — genuinely hard → may need different candidate sites
`kayak.com`/`www.kayak.com` (flights: ajax polling), amazon search. These may never work via the
captured API; the flights/shopping categories likely need better anonymous-API candidate sites added
to the catalog.

### Working well (for contrast)
`www.walgreens.com` (produced 1279), `rx.costco.com` (157), `snatchfy.com` (38), `api.mrkiit.com`
(30), `api.open-meteo.com` (24) — anonymous JSON APIs the crawler captured cleanly.

## Failures

| # | scenario id | request | tag | site(s) / note |
|---|-------------|---------|-----|----------------|
| 1 | restaurants-sf-chinese (ad-hoc) | Find the best Chinese restaurants in San Francisco | RESOLVED (via api.resy.com) | FIXED end-to-end: crawler fixes republished resy manifest; S1 fix lets the planner fill geo/query; run returns real SF Chinese restaurants (HK Lounge Bistro, Dragon Well, Mission Chinese). Residual: no page links (S4), and non-resy candidates still weak — restaurant-ranking.com→401 (auth-gated), doordash→403 (bot-wall), restaurantguru no-extract (needs its own re-process). |
