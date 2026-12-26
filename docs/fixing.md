# Improving E2E results

The primary measure is the share of checked scenarios that return results **and pass every check**. Track the share that returns any results separately. Use the same scenario IDs, requests, locales, and site budget when comparing a fix with its baseline.

Review every failure in each fix phase. Attempt as many independent fixes as the evidence supports, without a quota on sites, cases, languages, or code changes. Start with shared causes that affect many requests. After each fix or blocker, continue through the remaining groups and isolated failures. Check earlier waves for the same defect and include all affected cases in verification. Keep the main campaign and crawl queue moving while individual findings await evidence, publication, or deployment.

## December 25, 2026 failure review

Round 1 stood at 9,446 of 9,880 passing (95.6%). Of the 434 failures, 379 were last run before the December 24 fixes went live and had not been tried since, because the fixer treats a case with no code change of its own as reviewed. The other 55 ran on the new code and showed what is still broken.

**Stale failures are retested in bulk.** A change that is not tied to one case (the web search, form answers, the Nominatim wait) never reaches the cases the fixer already closed. After such a change, list every failing case from the latest comparable results and run them as one batch under `fix-retests/`, the same way as the [zero-result retests](#zero-result-retests). Round 2 needs the same step: its runner never repeats a case that has a receipt, so 946 of its 965 failures were stale.

**The web search found the pages and the result step threw them away.** In 35 runs the search ran two or three times and the run still ended empty. The result step is written for one site's own records, where "an item must be the kind of thing asked for": read that way, a page listing this month's book signings is not a book signing. The step is now told that web results are pages, and that a page about the thing, or one that lists it, is a match.

**Photon was unreachable for long stretches.** Every Photon call failed for 14 hours on December 23 and again from 19:00 UTC on December 24 to 01:13 UTC on December 25, each after three attempts and six seconds. Calls before and after those windows succeeded at the same rate of use, so no limit of ours explains it. Eleven of the 55 failures were "near me" requests in that second window. A retest outside the window was the fix then. Photon now runs on [our own server](#photon-at-photonsudobilitycom), which the agent APIs use from their next restart. Check for a window like this before reading a rise in map failures as a regression:

```sql
select date_trunc('hour', created_at) as hour, count(*) as calls,
       count(*) filter (where status = 'ok') as answered
from raidr_agent.run_calls
where api_host = 'photon.komoot.io' and created_at > now() - interval '3 days'
group by 1 order by 1;
```

**Requests ended where nothing could run.** Three small groups stopped before Run with no way forward:

- Route returned no site at all (8 cases, such as "how much food to buy for 30 guests").
- Every site that could serve the request asked for a sign-in (22 cases, such as library fines).
- Route turned the request down as invalid (1 case). The device's own rules had added a seventh label to the intent, and the API takes six. The error said "request must be 2-500 characters".

The first two now get the web search (see [Web search fallback](#web-search-fallback-brave)). The label list is cut to six on the device, keeping the labels the rules added, and the error names the field.

**A failed log write failed the site.** The API records each call in `run_calls`. When that insert failed, the error surfaced as the site's own failure ("Failed query: insert into ..."). The record is bookkeeping, so the error is now logged and the site carries on.

**One pass in eight rests on the web search alone.** Of the passes that list their result sites, 6,881 came from catalog sites and 1,041 from `search.raidr.app` only. The share is 4-7% for the United States locales and 11-18% elsewhere. Production has no search key yet, so these are the requests a user there would see fail. Each time a search returned a page, the site it came from was sorted into one of four groups:

| The answering site | Share of 10,543 |
| --- | ---: |
| Is not in the catalog | 58.5% |
| Is in the catalog and was not run for the request | 39.3% |
| Ran and returned nothing | 1.4% |
| Ran and failed | 0.7% |

Three actions followed, all through the crawl queue at priority 989 with `requested_by` set to `agent-web-answers`:

- **Missing sites.** The 1,307 sites that answered at least two requests and have no catalog entry were sent to the queue: 899 were added, 281 were already waiting and moved up, 122 had been crawled in the meantime and 5 are blocked after a failed headed crawl. The API now queues each answering site as it happens (see [Web search fallback](#web-search-fallback-brave)).
- **Old captures.** Of the catalog sites that answered at least two requests without being run, 376 hold an entry made by a crawler older than 0.1.60, the version that added listing-page and feed tools. Their entries hold sign-up, consent and comment-count calls and nothing that lists content, so Route had no reason to pick them. They were queued for a forced re-crawl.
- **Current captures.** Another 220 were captured by 0.1.60 or later and were still not run. These are mostly publications whose tools list the latest articles and cannot search, so a request for "the best stand mixer" has no tool to call. A search tool for such sites is crawler work that is still open.

To repeat the count, export the web results per run from `raidr_agent.results` (`api_host = 'search.raidr.app'`), the sites of each run from `raidr_agent.run_sites`, and the hosts and `source->>'crawlerVersion'` of `api_manifests` from the catalog database, then join them outside the database: the two are separate.

## December 24, 2026 failure review

Round 1 stood at 7,397 of 9,880 passing (74.9%). Of the 2,483 failures, 1,868 ended during Run, 402 stopped at Prepare and 205 had no report. Four causes each covered many cases and none depends on a single site.

**A crawl replaced the Photon place search.** At 06:59 UTC a crawl of a water-utility map published its own five routes as `photon.komoot.io`, because the map's code names Photon's search URL. From then on Prepare called Photon unsupported in 219 of the day's 1,265 receipts. The catalog entry was restored at 18:57 UTC from `curated/photon.komoot.io` in `raidr_crawler`. Two crawler changes keep it from recurring: a crawl no longer replaces a manifest ingested from an API's own reference (twelve hosts, among them Photon, Nominatim and Overpass), and a URL on another domain that merely ends in `/api` no longer takes a site's relative paths.

**Cases waited on the shared Nominatim allowance until they timed out.** Nominatim ran in 654 of the 1,868 Run failures. A run sent up to six wordings of one search, seven in ten answers came back empty, and every worker of every campaign shares four lookups a minute. One lookup waited 125 seconds for its turn. All six timeouts in the benchmark retest were waits on Nominatim. See [Nominatim pacing](#nominatim-pacing) for the two limits that now apply.

**Tools that never answer kept being called.** In seven days, 351 tools on 184 sites were refused in run after run without one answer: 4,906 calls, touching 2,406 of 35,688 site runs. A help-centre tool answered 404 in all 537 runs that tried it. In 561 site runs every call went to such a tool. Another 358 tools were refused only with 401 or 403. These tools are now blacklisted and their sites queued for a new crawl. See [Tools left out of a site](#tools-left-out-of-a-site).

**A site's "where is the visitor" tool answered for the server.** A request for events "near me" from Stockholm searched San Francisco, because the events site's `get_place_from_request` reads the place from the connection and every call leaves from the agent API. These tools are now left out.

**Most zero-result cases are parked.** The [zero-result hold](#zero-result-retests) keeps 1,786 cases pending until a manifest changes. Fixes that do not change a manifest, such as the web search fallback, form answers and the changes above, are never retested on them, so the score cannot show their effect.

The benchmark retest of formerly failing cases, run before the Nominatim and tool changes were live, passed 37 of the first 45: 22 from sites and 15 from the web search alone.

## December 23, 2026 failure review

**Most failures repeat across languages.** The 2,700 Round 1 failures covered 1,271 use cases. Of these failures, 2,208 (81.8%) had a failing translation of the same use case. All four tested versions failed for 185 use cases. Some translations stopped at different stages. Start with shared provider selection and request preparation, then verify the individual markets.

### Why map providers appear so often · 20:32 PST

The API adds both Nominatim and Photon as preferred candidates for a broad range of requests. The effect starts before the E2E scheduler. The scheduler changes the order of cases and leaves provider selection to the application and API.

| Stage in the latest recorded run | Round 1 (9,880 cases) | Round 2 (1,810 fresh cases) |
| --- | ---: | ---: |
| Intent suggested either provider | 1,134 | 232 |
| Route included either provider | 3,517 | 626 |
| Prepare received either provider | 3,367 | 566 |
| Recorded a call to either provider | 2,744 | 362 |
| Recorded calls to both | 1,767 | 227 |
| At least one map provider supplied results | 1,915 | 306 |
| Only map providers supplied results | 1,536 | 248 |

Count each case once per row using intent hosts, routed candidates, selected sites, call details and result sources. Older runs use transcript summaries. A recorded tool call can use a cache. Incomplete calls on timed-out requests may be absent from final call summaries. The table covers historical builds and budgets, so it measures observed usage across the campaign. It cannot isolate the effect of any single rule.

1. **The API broadens the request.** In the sibling agent API, `src/services/generalSources.ts` adds both hosts for nearby wording or any matching label, including `hotels`, `fitness`, `local-*` and `*-directory`. The original purpose was to find nearby businesses when topic matches returned unrelated sites. Nominatim searches by words and area. Photon supports nearby names and categories. Both work without a user key.
2. **The catalog boosts those hosts.** The agent's `/route` sends them as `knownHosts`. In `raidr_api/src/routes/route.ts` this forces consideration, adds a +1 ranking bonus and bypasses the usual relevance threshold. Region filtering and later performance ranking still apply. In 1,632 of 2,744 Round 1 cases with map calls, neither host appeared in the original intent list.
3. **Selection can pair them again.** [App routing](../src/lib/routeHosts.ts) adds place hints for several kinds of local requests. [E2E selection](../scripts/e2e.ts) can promote Photon alongside Nominatim in the first three sites before filling the five-site budget. In 1,767 Round 1 cases with both called, both contributed items in 672, Nominatim alone in 362, Photon alone in 287 and neither in 446. A contribution means the provider returned at least one item. It does not establish that the two providers gave distinct answers.

For `baby_parenting-01.en-us-newyor`, the request asked for groups meeting this week. The intent suggested event sources. Nominatim was added and called, yet Eventbrite supplied all three results. For `tech-11.en-gb-london`, the user asked for a computer store with a graphics card in stock. Product search returned 429. The two directories returned 43 places and the checks passed without establishing stock. This exposes a gap in the success measure.

**Next experiment.** Separate locating a place from proving availability, stock, price, schedules or eligibility. Give a specialist operation priority for those constraints. Test one suitable directory first for place discovery, then try a second when coverage is inadequate. Replay across all languages and check the 287 Photon-only contributions in paired runs before reducing its use. Measure unique useful results, satisfaction of explicit constraints, timeouts and calls per case. Keep existing publication holds and provider limits.

### Runner status at 19:25:14 PST

- **Round 1** · 9,880 checked, 7,185 with results (72.72%) and 7,183 full passes (72.70%). The failure breakdown includes 1,661 empty runs, 651 Prepare stops, 376 all-site failures, 2 results with failed checks, 0 timeouts and 7 other failures.
- **Round 2** · 1,731 checked, 1,202 with results (69.44%) and 1,195 full passes (69.04%). The failure breakdown includes 295 empty runs, 130 Prepare stops, 30 all-site failures, 7 results with failed checks, 71 timeouts and 3 other failures. The last queue refresh carried 7,180 Round 1 passes. 28,139 pairs remain pending.
- **Fixer** · Pass 31 had reviewed 619 cases and queued 24 distinct targets this pass. Its last checkpoint listed 11 unfinished batches and 76 pending targets across passes. Those counts refresh at checkpoints.
- **Scheduler** · Round 2 resumed with two workers at 19:14. The Round 1 retester and score reader switched at checkpoint `1798082389780713000` at 19:23. The eight-worker pool published completed cases from batches `1798080673335122000` and `1798080766625867000` while `1798080374474077000` was still open. For example, `kids_activities-03.es-mx-mexico` progressed from unsupported selection to zero items. It still needs a qualifying manifest before another live attempt.
- **Verification** · The monitor reported both runners, the score reader, both APIs and the dashboard present at 19:24:18 PST. All 71 Python harness tests passed, including cooldown handling, repeated-version ordering, publication holds, score publication, restart recovery and Round 2 refills while a provider call is active.

**Why four new passes yielded a net gain of three.** The multilingual batch also lost one previously recovered control, bringing open regressions to 238 at 19:25. For `kitchen_tools-04.en-gb-london` (“Best stand mixer for bread dough”), the previous three-site run returned 25 products from Debenhams, including stand mixers. The five-site run omitted Debenhams from its candidates. Six TechRadar article and deals calls returned HTTP 200 with no extracted items. The provider mix changed along with the budget, so the budget alone cannot explain the loss. Compare the two saved routes and product-search capabilities offline, inspect the raw responses for omitted products, and hold the live retry until a relevant new or corrected manifest is published. Retest the original UK request and the other affected languages with all checks enabled.

The status above is a point-in-time reading. The breakdown below uses an earlier snapshot so its counts reconcile.

### Score snapshot at 19:21 PST

The table counts one case per use case and language. Round 1 uses the latest comparable full run for each original request. Round 2 includes only new receipts collected by the background runner. The 7,180 carried passes are excluded from both Round 2 rates.

| Outcome | Round 1 | Round 2 fresh runs |
| --- | ---: | ---: |
| Checked | 9,880 | 1,726 |
| Returned results | 7,182 (72.69%) | 1,201 (69.58%) |
| Passed every check | 7,180 (72.67%) | 1,194 (69.18%) |
| Failed or timed out | 2,700 | 532 |
| ↳ Ran and returned zero items | 1,656 | 295 |
| ↳ Stopped at Prepare | 655 | 126 |
| ↳ All sites failed | 380 | 30 |
| ↳ Returned items but failed checks | 2 | 7 |
| ↳ Timed out | 0 | 71 |
| ↳ Other | 7 | 3 |

Round 2 had 28,144 pending out of 29,870 pairs requiring fresh coverage. Adding the 7,180 carried passes gives 8,906 of 37,050 pairs covered across 15 languages. The first 1,726 fresh runs span only 13 categories, with failures in 115 use cases. Their mix differs from Round 1. The 71 timeouts count as checked in Round 2. A timed-out Round 1 retest leaves its earlier score in place.

**Budget caveat.** Only one of the 2,700 outstanding Round 1 failures had an explicit five-site report at this snapshot. Of 655 Prepare stops, 603 used three sites, 51 had no recorded budget and one used five. Of 380 all-site failures, 295 used three and 85 lacked a recorded budget. Measure the effect of five sites on comparable live retests. The archived failures alone cannot tell us how often the larger budget helps.

### Why the score stopped moving

Frozen batch `1798080140694344000` finished ten attempts. Four targets and two controls timed out with Nominatim in progress. Three controls passed again and one target failed. The batch produced **zero new passes**. Two preceding batches each recovered one target. In the next batch, the Thai charity search lost its socket during a map call and the Traditional Chinese search also stalled. The engine treated a socket failure as an infrastructure outage, which delayed unrelated work during the recovery probe.

The old Round 1 queue waited for every case in an earlier build. The old Round 2 queue placed translations next to one another, which could occupy both workers with the same provider. The [provider queue](../scripts/e2e/provider_queue.py) now checks shared availability and admits other requests while a predicted dependency waits. A case can still reach a paced API unexpectedly. See [Nominatim pacing](#nominatim-pacing) for the unchanged request limits.

At the first Round 1 queue inspection, all seven outstanding cases in the oldest batch looked map-dependent. Later batches had 47 eligible cases with no predicted dependency. Round 2 resumed at 1,702 checked. The German and French `hotels-04` cases at positions 48 and 49 completed ahead of 35 earlier requests. The first 24 additional receipts included 20 Prepare stops and four empty runs. There were no additional timeouts or full passes in that interval. Reordering makes work available sooner. The outcomes still depend on the selected tools and required inputs. A later hotel request reached Nominatim despite the prediction. Check the live transcript when diagnosing an individual delay.

**Early live verification.** The multilingual settings batch produced full passes for four targets while the charity batch remained open. The Italian mortgage calculator returned 14 results, the Spanish and French loan calculator requests returned 24 and 40, and the Russian accounting software request returned 28. All four included app listings. Inspect whether a request seeks a calculator or a computed payment. Returning a calculator listing can pass the existing checks without calculating a payment. Preserve that distinction when evaluating result quality.

### Prepare and routing

Round 1 had 416 of 655 Prepare stops in use cases that stopped at Prepare in more than one language. Count each request once in the following breakdown, assigning a combined input and sign-in failure to missing input.

| Primary blocker | Round 1 | Round 2 | Next repair and verification |
| --- | ---: | ---: | --- |
| None of the selected sites supports the request | 412 | 72 | Check the operations of lower-ranked candidates against the request. Replay the ranking with five sites and verify the chosen operation live. Queue a crawl where coverage is missing. |
| Input needed | 172 | 50 | Reuse supplied information and authorized context. Prefer tools that can answer with the available fields. Ask for genuinely missing details. |
| Sign-in required without another input blocker | 70 | 4 | Prefer an equivalent public operation when available. Preserve authentication boundaries. |
| Prepare request failed | 1 | 0 | Inspect the saved response for `clothing-02.ko-kr-seoul` and replay the failed stage. |

- **Ranking has room to improve.** Of the 412 unsupported selections, 361 picked exactly three sites. In 328 cases a three-site report listed additional candidates. In Round 2, 64 of the 72 unsupported cases also had more candidates than the three selected. Check whether those candidates have a usable operation before expanding a rule. A ticket search may be unable to compare platform fees, and a place search cannot establish school eligibility. In 151 unsupported cases the selection included Wikipedia, Nominatim or Photon. Their presence alone does not identify the cause.
- **Location, dates and search terms recur.** In 120 of 172 input stops, at least one missing field was a location, origin, destination or travel date. Individual fields included location (67), start date (33), keyword (26), origin (25) and destination (23). One case also needed sign-in. All four `hotels-09` variants asked for location. All four `books-11` requests referred to “this book” without a title. Resolve a real contextual reference or request the title.
- **General questions often reach transaction forms.** Seven Round 2 translations of `hotels-11` asked whether booking directly was cheaper and stopped for booking details. Eight `housing-13` requests about inspection costs asked for location or address. Ten `sports-12` variants requested a keyword for a local home game and ticket prices. Test shared settings for informational price guidance, local event discovery and exact bookings separately. Preserve dates, teams and locations that users provide.
- **All seven Round 1 “Other” cases had no routed candidates.** Review discovery labels and catalog coverage first. Round 2 had one empty route, one run with seven 404s and one exception.

### All-site failures and timeouts

Half of the 380 Round 1 all-site failures had a Nominatim 629 or a Photon error without a recorded HTTP status. **187** had the Nominatim signal, **127** the Photon signal and **124** both. In 140 cases, the only recorded calls were to one or both of those map services. Across all 380 cases, 187 belonged to use cases with an all-site failure in more than one language. All four `tennis_racket-08` translations for table tennis clubs and all four `jewelry-13` translations for custom jewelers encountered 629. Keep the shared cooldown. Check specialist directories and alternate providers for equivalent operations, then retest the affected translations when eligible.

The following evidence overlaps because a case can call multiple sites. Counts use distinct cases, so retries of one operation do not inflate a row.

| Call evidence in all-site failures | Round 1 | Round 2 | Investigation |
| --- | ---: | ---: | --- |
| No HTTP status on at least one call | 151 | 5 | Inspect the transport error, time spent waiting and tool execution. |
| HTTP 401 or 403 | 141 | 11 | Verify access requirements and the availability of a public alternative. |
| HTTP 404 | 74 | 9 | Compare the path and identifier substitutions with the captured request. |
| HTTP 400, 405, 406, 415 or 422 | 20 | 6 | Check the method, arguments, body and encoding against the operation schema. |
| HTTP 2xx recorded despite all sites failing | 4 | 0 | Examine the final tool status and response processing. |
| No recorded calls | 3 | 0 | Read the transcript for failures before the first request. |

Repeated examples include FindGlocal 403 in nine cases, Brownbook 404 in eight and Citi offer pricing 401 in seven. Three Korean Round 2 housing requests hit Dabang 400s and three cases hit Zigbang listing 404s. Inspect generated operations together. The [earlier parser replay](#round-1-investigation-on-december-23-2026) confirmed a missing path identifier defect on other sites. No single parser defect explains all these signals.

All 71 Round 2 timeouts mentioned Nominatim in their transcripts. In 43 the last recorded state of a Nominatim call was still running. The remaining 28 lack that evidence. Timeouts clustered in local searches (35), learning (22) and housing (14). Check the unfinished stage and provider timing before retrying the original request. Keep the timeout separate from an empty result.

### Empty results and failed checks

Of 1,656 Round 1 empty runs, 1,070 belonged to use cases that returned zero items in multiple languages. Across all empty runs, 615 showed only 2xx responses, 990 mixed a 2xx with errors or missing statuses, and 51 had no recorded calls. For Round 2 the corresponding counts were 143, 146 and 6. A successful HTTP response may contain an empty list, metadata or items that extraction missed. Compare saved arguments, raw items when available and extracted items before choosing a repair.

- In 248 Round 1 empty cases the only recorded calls were to Nominatim or Photon. Check whether a specialist provider can answer the requested operation.
- Eventbrite help suggestions returned 404 in 126 empty cases. In 100 of those, event search also recorded a 2xx. Separate ancillary calls from event search and inspect the search filters and response shape. A help endpoint failure alone cannot explain the empty search.
- Round 2 empty runs clustered in sports (54), news (45), housing (39) and jobs (34). TheSportsDB appeared in 35 empty runs, including 33 with a successful HTTP response for events on a day. Check date, league and time zone interpretation.
- The [manifest gate](#zero-result-retests) held 1,594 Round 1 empty cases. Another 62 had qualifying evidence for a publication retest. Keep all other empty cases on hold until their exact use case and locale receive a relevant new or corrected manifest.
- The two Round 1 cases with results but failed checks were `parties-03.de-de-berlin` (output language) and `teens-11.ko-kr-seoul` (HTTPS page links). The seven Round 2 cases split into three output-language failures, one intent-language failure and three HTTPS failures. Verify localized source selection and valid canonical page links. Preserve the checks.

### Regressions at 19:21 PST and next verification

Round 1 gained 840 cases and lost 200 of the original 6,540 passes, a net gain of 640. Another 37 cases first passed during follow-up and later failed. These make **237 open regressions**. The first failure appeared on a control in 214 cases and a targeted retest in 23. That identifies where a loss became visible. Establish cause by comparing the last passing operation with the failing one.

- **182 empty results** included 100 after a provider change, 23 after a tool change, 39 with call errors and 20 requiring response or extraction review. Follow the manifest gate.
- **55 other regressions** comprised 20 unsupported selections, 11 missing inputs, 19 provider cooldown signals, two failed checks and one each for access, transport and request or endpoint errors. At the review, 32 needed repair, 21 needed investigation and two had retests queued.
- Compare saved routes and requests for all affected languages, batch independent settings changes together, and retest every eligible target plus relevant passing controls. Use the [regression report](#regression-review) for individual reasons, next actions and retest conditions.

The counts above come from the original receipts, the latest validated comparisons, Round 2 `results.d`, and the regression export. Use the [current status files](#measuring-progress) for live totals. The earlier 451-case investigation and December 22 snapshot below are historical comparisons.

## Reuse each fix across languages

For every repair, review the use case across all 15 languages. The Round 1 review includes the original requests in `focus.translationPeers`, grouped by use case. Check other categories and sites that use the same operations. Prefer capabilities, intent labels, constraints and settings over language-specific branches. When wording matters, use localized concepts and check paraphrases and counterexamples. Preserve local availability, user choices, authentication and required inputs. Keep provider-specific restrictions when the evidence requires them.

For nonlocal discovery, edit [discovery settings](../src/lib/discoverySettings.ts). A setting pairs a capability and its required search operation with intents, label groups, concepts and optional slot restrictions. Verify it against available tools and against sites missing the tool. Add translated positive and negative tests in [discoverySettings.test.ts](../src/lib/discoverySettings.test.ts).

The Round 1 launcher captures routing inputs before editing and compares the same inputs afterward. `routeImpact` lists the cases whose provider hints or ranked hosts changed. Archived plans support ranking checks. Older transcripts only support partial comparisons. The launcher includes additional changed failures in the retest batch, keeps changed passes as controls, and enforces the publication gate at dispatch. A change to the offline route needs a live test to verify the outcome.

The [site budget](../src/lib/siteBudget.json) sets the automatic limit to five. The existing priority rules choose the leading sites. Additional slots come from the remaining distinct candidates. Historical three-site runs remain scored, and replays preserve their original selections. Inspect both budgets when interpreting a recovery or regression. The larger search may contribute to a changed outcome.

## Three causes to fix

### 1. No suitable tool is available

Check whether the live catalog has a tool that can perform the requested operation in the scenario's location and language, with the access and inputs available to the user. A relevant site name or category is weak evidence. Check the tool itself. If a suitable tool exists and was omitted from the candidates, investigate selection under cause 2.

- Queue new sites when the catalog lacks the capability. Prefer sites with evidence of a usable search, lookup, or other requested operation. Prioritize jobs by the number of failed cases they could unblock and the strength of the match to their markets and languages.
- Reuse an existing crawl bundle when it contains the calls needed to fix parsing or regenerate a manifest. Schedule a fresh crawl when the relevant workflow was never captured, when the saved capture is stale, or when the site has changed. Apply the crawler or parser fix before reprocessing affected sites.
- Save the scenario IDs, origins, crawl job IDs, and expected tools. After publication, verify that the relevant tool is available in the catalog used by the E2E API, then retest the original requests. A completed job without a relevant published tool leaves the case open.
- Record the browser mode and reason for crawler failures. Retry a failed headless crawl with headed Chrome. After a headed failure, keep the recorded reason, such as load failure or access block, and require the explicit boolean `force` flag to enqueue it again.

The existing crawl planners, enqueue script, and [crawl queue watcher](../scripts/e2e/retest_crawl_queue.py) link jobs with cases and trigger retests after a job publishes. Use [the single-job watcher](../scripts/e2e/retest_after_crawl.py) for a specific publication dependency.

### 2. A suitable tool exists, but the wrong tool is selected

Trace the request through Intent, Route, site selection, and Prepare. Check where the right tool was lost and whether the selected tools could meet the full request. For example, a map search may find nearby preschools, while checking openings requires an availability source.

- **Crawler and manifest.** Describe tools by user-facing operation, supported entities and filters, results, geography, language, and prerequisites where the evidence supports them. Use observed UI actions, request and response shapes, call sites, and documentation. Keep the description tied to what the endpoint actually does. The crawler's `src/pipeline/manifest.ts` currently builds many observed-tool descriptions from the HTTP method, path, and returned fields, which gives selection little information about the tool's purpose.
- **Intent, Route, and Prepare.** Preserve the requested operation, result type, location, language, and hard constraints across stages. Rank by the capability of the specific tool, whether required inputs can be supplied, and recent reliability when evidence is available. Check for candidates with redundant capabilities before they fill the five slots.
- **Verification.** Check the expected tool or capability in an offline replay where captured inputs allow it. Use a fresh live probe when Intent, Route, or a published description changed. Run the full flow to verify the scenario outcome.

The five-site default applies to a single retrieval request. It places no limit on the number of sites investigated or fixed in a checkpoint. Use the opt-in eight-site run on a comparison sample to see whether a workable tool sits below the cutoff. Confirm ranking fixes with the default budget.

### 3. The right tool is selected but its call fails

Compare the generated call with a successful observed call for the same operation. Look for missing or incorrect arguments, encoding issues, stale request templates, authentication requirements, and temporary upstream failures. A status code is a clue. Read the recorded call details before assigning a cause.

- **Recover parameter semantics during parsing.** Capture where each parameter goes (path, query, body, or header), its wire name and type, and how the originating UI supplies it. Record the meaning, requiredness, units, format, defaults, allowed values, ranges, and dependencies when supported by evidence. Distinguish user-supplied values, derived values, and values produced by prerequisite calls. A few observed examples alone establish neither a complete enum nor an allowed range.
- **Publish the executable schema.** Keep the description, input schema, and request template consistent through publication. Include representative examples with credentials and personal data removed. The crawler's `src/pipeline/manifest.ts` and `src/pipeline/apidoc.ts` already capture parts of the input and call evidence. Check what survives projection into the tool the agent actually receives.
- **Generate and validate arguments.** Fill required inputs from the request or supported context. Validate the typed arguments and the serialized call against the published schema. If a genuine user input is missing, surface the required input. Verify parameter changes with focused request-construction checks, then rerun the original scenarios.
- **Inspect successful calls with zero results.** Compare the requested filters, upstream result count, and extracted result count. An overly restrictive query calls for an argument or selection fix. An upstream response with valid items but no extracted results calls for an extraction fix. A valid empty response may need a different source or reflect no available match.

## How the automated fix-and-retest loop works

### Start or resume a campaign

Run this from the repository root with the E2E API available. Replace `CASE_IDS_FILE` with the campaign's list of scenario IDs, one per line. Omit `--ids-file CASE_IDS_FILE` to use the entire scenario set.

```sh
python3 scripts/e2e/batch.py \
  --ids-file CASE_IDS_FILE \
  --results scripts/e2e/results/loop-10000/results.d \
  --wave-size 120 \
  --status-file scripts/e2e/results/optimized-fix-loop/status.json \
  --fix-command scripts/e2e/fix-checkpoint.sh
```

The command uses eight concurrent scenarios and a five-site budget by default. `P` overrides concurrency. `--wave-size` sets how many queued IDs are dispatched between checkpoints. Choose a wave large enough to reveal recurring failures, including across languages. Add `--interleave-categories` to a broad run to spread categories across waves.

To resume, use the same scenario source, ID list, and results directory. The runner skips current receipts whose logged request matches the scenario, and reuses the saved checkpoint cutoff. For a campaign previously reviewed by hand, set `--fix-since` to the last reviewed Unix timestamp in nanoseconds when enabling automated fixes for the first time. Once a checkpoint exists, its saved cutoff takes precedence.

### Nominatim pacing

Start both local E2E APIs with `scripts/e2e/start-api.sh` on the same machine. They share `scripts/e2e/results/provider-pacing/nominatim.sqlite` across workers, rounds, and restarts. Keep this file in place while the campaigns run. The [public Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/) limits recurring scripts to four requests per minute. The API sends one lookup at a time and waits at least 15.1 seconds after it finishes before sending another. This includes retries and redirect hops. Unrelated sites can run in parallel.

The API reuses successful anonymous JSON lookups for 24 hours. HTTP 429, 503, or 629 pauses new lookups for at least five minutes and longer when requested by `Retry-After`. Check both API logs for `[nominatim] dispatch`, `cache hit`, `backing off`, and `no turn free`.

Two limits keep a case from spending its five minutes in the queue:

- **A lookup waits 30 seconds for its turn.** After that, or at once during a cool-off that lasts longer, the call fails with a plain reason and the run goes on with its other sites. The web search fallback still has time to run.
- **One site of a run sends three lookups.** Reused answers are free and do not count. The planner is told not to call the site again. Run `bun scripts/test-nominatim-pacing.ts` in the sibling `raidr_agent_api` repository to verify shared pacing and caching without calling the public service.

The Round 1 improvement runner and background Round 2 runner use [provider_queue.py](../scripts/e2e/provider_queue.py) to predict which cases need a paced API. A prior call in any language flags the use case across languages. Round 1 also considers the hosts targeted by a fix or publication. A candidate listing alone does not count as a call. A shared dispatch lock admits one predicted case per provider across the two runners when the API cooldown expires. While that lock is busy or the API is cooling down, free workers take other cases. A new route may still call a paced API unexpectedly. The API enforces the limit even on a prediction miss.

### Web search fallback (Brave)

The agent API has a built-in web search that runs only when the sites return nothing. It appears as `search.raidr.app` with one tool, `search_web`, and returns page titles, links and short excerpts from the [Brave Search API](https://brave.com/search/api/). It never takes a site's place. It steps in at three points:

- **Sites.** When Intent or Route finds no site at all, `search.raidr.app` is the one site offered. The request would otherwise end at an empty list.
- **Prepare.** When no selected site or alternate can serve the request, Prepare adds `search.raidr.app` as the one site to run. When sites can serve it but every one of them needs a sign-in, Prepare adds `search.raidr.app` beside them and keeps their form fields, so a person who does not sign in still gets an answer.
- **Run.** When every site has run and none returned a result, the run searches the web before it ends. A run that is given `search.raidr.app` together with other sites holds it back the same way, so signing in to a site that then answers costs no search.

Two things follow a search:

- **Results are pages.** The result step is told that each web result is a page on another site and that a page about the thing asked for, or one that lists it, is a match. Without that note it dropped every page in about 3% of searches.
- **Answering sites are queued for crawling.** The sites whose pages a search returned as results go to the crawl queue at priority 989 with `requested_by` set to `agent-web-answers`: ahead of the bulk fill, behind a re-crawl. A site already crawled is left alone and one already waiting moves up. This needs `RAIDR_CRAWL_KEY`, as in [Tools left out of a site](#tools-left-out-of-a-site). To see what the searches have asked for:

  ```sql
  select status, count(*) from crawl_jobs
  where requested_by = 'agent-web-answers' group by 1;
  ```

  A site that was already waiting keeps its first requester and only moves up, so this count leaves it out.

Settings:

- **E2E uses the Claude Code CLI.** `scripts/e2e/start-api.sh` sets `RAIDR_WEB_FALLBACK_SEARCH=claude` when the engine is `claude`, so the search runs through the CLI's own web search on the Claude Code subscription and spends no Brave quota. Links come from the search's raw results. A link the model adds on its own is dropped. `RAIDR_WEB_FALLBACK_MODEL` picks the model (default `haiku`). A search takes about ten seconds. Production has no CLI, so a pass that rests on `search.raidr.app` shows what a search fallback would add there, not what users get today.
- **Production uses Brave.** Set `BRAVE_SEARCH_API_KEY` in the environment of each agent API and restart it. Without a key or the CLI setting neither step happens. The same key already serves the optional site discovery search during Intent, which the CLI setting does not affect.
- **Turn it off.** Set `RAIDR_WEB_FALLBACK=0` and restart. Use this for a comparison run against receipts collected before the fallback existed.
- **Cost.** Only requests that would otherwise end empty search, at least once each. With Brave each search is a paid query; with the CLI it counts against the subscription's usage limits. That was about a third of Round 1 cases. Check the plan's monthly quota against the campaign size before enabling it for a full round.
- **Scoring.** A case answered only by `search.raidr.app` passes the existing checks. Track these passes separately in `resultSites`, as with Wikipedia and OpenStreetMap, so gains from the fallback stay distinguishable from gains in site coverage.

The implementation is in the sibling `raidr_agent_api` under `src/services/webFallback.ts`, `src/services/claudeSearch.ts`, `src/services/search.ts` and the `search.raidr.app` entry in `src/services/intentProviders.ts`.

### Form answers in E2E

When a request leaves a required field open, such as a city for "hotels with a roll-in shower", the app asks for it on the Prepare screen and keeps Run disabled until the user answers. E2E has no user, so it answers in the user's place and then runs. Earlier such a case failed at Prepare with "the form needs nothing typed before Run".

- **How it answers.** `scripts/e2e.ts` passes the open required fields to the local Claude Code CLI with the scenario's request, language, country, time zone, position and date. The reply is what that person would type: their city for an unnamed place, words from the request for a keyword, an option value for a choice. The implementation is in `scripts/lib/e2e-form-fill.ts`.
- **Personal details get an example.** The first answer leaves out what only the person could know: their phone model, their street, a parcel number. The app would wait for the user there. E2E asks once more for a typical example (a widely sold model, a real address near the scenario's position, a correctly formatted number) so the run can go ahead. A yes/no field is a consent or a choice and is never answered this way.
- **Checks still apply.** Each answer goes through the app's own form rules. A field that fails them stays open and the case fails as before.
- **In the report.** `formFilled` lists the fields E2E answered, which are the ones the app would ask a user for. `formExamples` lists those answered with an example. `formAsks` lists only the fields still open.
- **Turn it off.** `E2E_FLAGS="--no-form-fill"` restores the old behavior for a comparison with earlier receipts.

### Tools left out of a site

The agent API removes two kinds of tool from a site before Prepare and Run see it. Both rules read the tool and its record, never the site's name.

**Tools that never answer are blacklisted.** A tool refused on every call most likely has a wrong or incomplete definition. The cycle has three steps:

1. **Blacklist.** Every call is recorded. A tool refused at least five times in three or more runs during the last seven days, with no call answered, goes into `raidr_agent.tool_blocks` with a fingerprint of its definition and is no longer offered. The API log shows `[tools] <host>: blacklisted <tools>`.
2. **Queue the site.** The site goes into the crawl queue to be crawled and parsed again: `force`, mode `api`, priority 990, requested by `agent-refused-tools`. A site is queued for this at most once a week. A manifest written by hand or ingested from an API reference is not queued, because a crawl may not replace it. It needs a person.
3. **Compare the new definition.** When the catalog has a different fingerprint for the tool, it comes off the blacklist and is tried again. Its record starts over, so earlier refusals no longer count. The same definition stays blacklisted. The log shows `new definition, trying again`.

Details:

- **What counts as refused.** 400, 404, 405, 406, 410, 422 and redirects count on every site. 401 and 403 count only on a site that offers no sign-in, where nobody could do better. On a site with a sign-in the tool may work for a signed-in user, so it stays. 429 and 5xx never count.
- **What the fingerprint covers.** The tool's request and inputs, and the site's base URL, fixed headers and credential style. Descriptions are left out, because their wording changes on every parse while the call does not.
- **Retest after 30 days.** A blacklisted tool is tried again after 30 days even with an unchanged definition, in case the site fixed its side. Five more refusals blacklist it again and queue the site again. Set `RETEST_DAYS` in the source to change this.
- **The crawl key.** Queueing needs `RAIDR_CRAWL_KEY`, and `RAIDR_CRAWL_URL` when the queue is not on `RAIDR_API_URL`. `scripts/e2e/start-api.sh` takes both from the sibling `raidr_crawler/.env`, so the E2E APIs queue into the same local queue the crawl workers read. Without a key the tool is still blacklisted and the site waits. It is queued by the first API that has a key. With the key set, the API also queues sites named during Intent that the catalog lacks, at the lowest priority.
- **Review the list.** `select api_host, tool, blocked_at, released_at, requeued_at from raidr_agent.tool_blocks order by blocked_at desc`. A row with `released_at` set was taken off. A null `requeued_at` means the site still waits for a crawl.

The implementation is in `src/services/toolTrackRecord.ts` and `src/services/crawlQueue.ts` of `raidr_agent_api`.

**Tools that report the caller's place are dropped.** A tool that takes nothing and returns the visitor's inferred place, or is named for it (`place_from_request`, `location_by_ip`), would answer with the server's city. The user's position and the place in the request already reach the planner. The implementation is in `src/services/callerPlaceTools.ts`.

### Self-hosted maps

The public Nominatim and Photon servers cannot carry campaign or production traffic. Nominatim's limit forces the pacing above, and Photon often fails to answer. Photon now runs on our own server. Nominatim is still the public one.

#### Photon at photon.sudobility.com

A planet index runs at `https://photon.sudobility.com` (50.118.250.189, SSH alias `photon`), set up on December 25, 2026. It replaces `photon.komoot.io` for every agent API that has these two settings in its environment:

```sh
PHOTON_URL=https://photon.sudobility.com
PHOTON_KEY=<PHOTON_KEY from /etc/caddy/photon.env on the server>
```

Both are in `raidr_agent_api/.env` on the campaign machine. **An API reads them at start, so one that was already running keeps calling the public server until it is restarted.** The catalog and tools stay unchanged, and path and query are kept.

- **Who can reach it.** The server answers only a request that comes from a listed address and carries the key in `X-Photon-Key`. Everything else gets 403, and port 443 is closed to other addresses at the firewall. The listed addresses are 50.118.250.188 (the `api.raidr.dev` server) and 142.254.89.97 (the campaign machine).
- **When an address changes.** The campaign machine is on a home connection. If its calls start to time out, compare `curl https://api.ipify.org` with the list, then change the address in both places on the server: the `remote_ip` line of `/etc/caddy/Caddyfile` (`sudo systemctl reload caddy`) and the firewall (`sudo ufw status numbered`, `sudo ufw delete N`, `sudo ufw allow from NEW_IP to any port 443 proto tcp`). A new agent API host is added the same way.
- **Devices and other clients.** They cannot reach the server, so the agent API serves place search to signed-in users: `GET /api/v1/photon/api` and `GET /api/v1/photon/reverse` take Photon's own query string and return its GeoJSON unchanged. Each user gets 60 calls a minute (`PHOTON_RATE_LIMIT_PER_MINUTE`). Without `PHOTON_URL` the two routes answer 503. The app's local mode does not use them yet and still calls the public server.
- **Nominatim is no longer added by default.** With Photon on our own server, `localPlaceSources` in `src/services/generalSources.ts` adds only Photon to a local request. Nominatim stays in the catalog for Route to rank. Expect fewer Nominatim calls, and fewer waits on its allowance, after the restart.
- **Reading the call log.** `run_calls.api_host` still says `photon.komoot.io` after the switch. Use the restart time to tell the two servers apart in the [outage query](#december-25-2026-failure-review).
- **Check it.** On the server, `curl "http://127.0.0.1:2322/status"` shows the index date. From a listed address:

  ```sh
  curl -H "X-Photon-Key: $PHOTON_KEY" "https://photon.sudobility.com/api?q=berlin&limit=1"
  ```

  A 403 means the address or the key is wrong. A 502 means Photon itself is down: `sudo systemctl status photon`, `sudo journalctl -u photon -n 50`.
- **Verified.** A search near Stockholm, a reverse lookup in New York and a Japanese name search each answered through the agent API route in under a second, and a call without the key got 403. No E2E case has run against it yet. Run one local-search case after the restart before relying on it for a round.

How the server is built, for a rebuild or a second one:

1. Ubuntu 24.04 with 4 cores, 35 GB of memory and a 502 GB disk. The index takes 92 GB unpacked and the download is 64 GB, streamed straight into `tar` so the archive is never stored.
2. Java 21 and `photon-1.3.0.jar` from the [komoot/photon releases](https://github.com/komoot/photon/releases), in `/opt/photon`, owned by the `photon` user.
3. The index is `photon-db-planet-1.0-latest.tar.bz2` from the [Photon download service](https://download1.graphhopper.com/public/), unpacked to `/opt/photon/photon_data`. It took 1 hour 50 minutes. The data was imported on December 19, 2026. It holds local names plus English, German and French, so `lang` takes `default`, `en`, `de` or `fr` and any other value gets a 400.
4. `photon.service` runs `java -Xms8g -Xmx8g -jar photon-1.3.0.jar serve -data-dir /opt/photon -listen-ip 127.0.0.1 -listen-port 2322 -j 4`. Photon listens on the machine only.
5. Caddy holds the certificate and checks address and key before passing a request on (`/etc/caddy/Caddyfile`, key in `/etc/caddy/photon.env`). Port 80 stays open to everyone because the certificate renewal needs it. It serves nothing else.
6. All three services start on boot.

**The index does not update itself.** To refresh it, stop `photon`, move `photon_data` aside, download the current archive the same way and start the service again. The server is down for the length of the download unless the new index is unpacked in another directory first, which the disk has room for.

#### Other hosts

`RAIDR_HOST_OVERRIDES` sends calls for any other public API host to an instance you run. Nominatim pacing is skipped for an overridden host. An entry for `photon.komoot.io` here wins over `PHOTON_URL`, and no key is sent to it.

```sh
RAIDR_HOST_OVERRIDES={"nominatim.openstreetmap.org":"http://MAPS_HOST:8080"}
```

**Nominatim is optional.** The planet needs about 1 TB of SSD, at least 64 GB of memory and several days of import, so it does not fit on the Photon server. Hosting it removes rate-limit refusals and pacing delays. It does not change searches that already answer with no matches, because the data is the same. The [mediagis/nominatim](https://github.com/mediagis/nominatim-docker) Docker image runs the import from a `PBF_URL`. Copy the image tag and volume path from its README. Test with `curl "http://localhost:8080/search?q=berlin&format=json"`.

- Keep an import and the servers off the machine running the campaigns. The load produces the same false regressions as heavy crawls.
- Nominatim has no authentication. Restrict its port to the agent API hosts.
- Show “© OpenStreetMap contributors” wherever these results reach users.

### Zero-result retests

Keep cases whose latest comparable run ended in `RUN_ZERO` pending until their exact use case and locale gain a new site manifest or a corrected manifest addresses the empty response. Keep working on Prepare stops, failed site calls, results with failed checks, and other actionable failures. A site that returned a valid empty result differs from a run where every site failed.

The driver reads active manifests from the configured catalog and matches crawler bundles to the case IDs in the Round 2 site plan and the zero-result crawl plans. A new site must have tools, match the case, and have been crawled after the empty run. Queue entries, unrelated publications, ordinary routing changes and unchanged recrawls do not qualify. For a confirmed manifest defect, record the scenario ID, host, tool, cause, correction and exact catalog `updated_at` in `manifestCorrections`. The tool must appear in the failed run, and the correction must be published after it.

The driver writes the current holds to `manifest-wait.json` and eligible evidence to `manifest-ready.json` in the Round 1 improvement directory. A batch's `manifest-hold.json` lists skipped targets and unused controls. Held cases retain their last score. Publication retests share the queue with ordinary fixes. Another empty result requires new evidence. Round 2 keeps these pairs pending while continuing first-time coverage in all languages.

### What happens at each checkpoint

1. **Run a wave.** `batch.py` runs the queued cases through the full flow and saves each scored case as a `.result` receipt, a `.json` report, and a `.log` transcript. It also saves a `.plan.json` for failures when planning data is available. When the wave drains, it writes the optional status snapshot.
2. **Review all new evidence.** `checkpoint.py` scans current campaign receipts written after the last reviewed cutoff, including receipts from outside the wave. In `fix-pending.json`, each reason and category group lists every failed ID under `byLanguage`. The manifest includes a passing control per language where available. A checkpoint with no failure groups advances without launching the fixer.
3. **Fix shared causes.** Local Codex scans all failing reports, then uses plans and transcripts to diagnose each pattern. Prefer shared app or harness changes, test them with focused checks and matching offline replays, and search the campaign for other affected sites. List every case targeted by a fix in `attempted`, including earlier waves and any changes that failed focused checks, were reverted, or remain inconclusive. Also group unresolved IDs by cause in `deferred` with the evidence still needed. Cases investigated without an attempted change go in `deferred` alone. The default launcher gives the fixer 30 minutes. Local Claude Code handles the E2E model calls by default. The hosted E2E path is opt-in.
4. **Retest the original cases.** Before live execution, the runner saves the fixer report in `fix-awaiting-retest.json`. Regardless of the overall fix status, `live_retest.py` reruns each eligible attempted ID plus passing controls. The zero-result rule applies to frozen batches and controls too. It also honors older reports that use `retest`. A restart during retests reuses the saved targets for that checkpoint. Earlier failures must have a campaign receipt matching the current request. Live retests run outside the fixer's timeout, two at a time by default (`E2E_RETEST_WORKERS`), with five minutes per case. Startup and engine outages pause dispatch for a backoff probe. Database outages leave the checkpoint pending for restart. They use the same E2E API and the current five-site campaign budget. Explicit diagnostic budgets remain separate. Review `fix-retests/<throughNs>/comparison.json` and its accompanying reports and logs for recoveries and regressions.
5. **Save the checkpoint and continue.** `fix-last-attempt.json` holds the latest fixer report. Unresolved findings, live cases that still fail, and fixer timeouts go under `fix-deferred/` with the review manifest. `fix-checkpoint.json` records the new cutoff. Deferred items remain available for follow-up while the next wave starts. A restart can recover a pending checkpoint from a matching completed fixer report or review its receipts again if the earlier attempt did not finish.

### Round 1 follow-up

Keep the E2E API and test account available. From the app root, run `python3 -B -u scripts/e2e/improve_round1.py --wait` to start or resume the follow-up. The process waits for the original 9,880 cases, the last checkpoint and its live retests, and the final batch completion log entry. The campaign lock prevents overlapping reviews.

The follow-up uses the latest matching live score for each case. It groups unresolved requests by failure cause and category across languages, prioritizing Prepare stops, results with failed checks, all-site failures and other failures. Original members of these groups that now fail during Run retain priority. Each review includes whole groups, aiming for about 120 failures to keep the evidence manageable. Shared fixes can reach outside the current review. Retest every eligible attempted case with the current campaign budget and include passing controls. Apply the zero-result rule below at dispatch. Previously recovered cases stay out of the failure list unless they regress.

Before each follow-up fix, `round1_focus.py` scans the latest failed requests across the campaign. Within each priority cohort it ranks groups by the number of distinct cases sharing a missing input, specific failed check or provider call pattern. Lost passes carry extra weight. The generic unsupported-site check alone does not identify a shared cause. The blockers list includes older cases whose checks exist only in transcripts. The `focus.json` file lists the matching IDs. A repeated error identifies a pattern worth investigating. Several providers can contribute to one failure, and a successful HTTP response can legitimately contain no matches.

Controls require an original full pass with an explicit three- or five-site budget and a passing latest result. After the fixer has identified the actual targets, select a passing control per repair and affected language where available. Prefer previously executed hosts, then contributing hosts, category, market and recent confirmation. Pool controls across unconditional changes affecting all languages. A host-specific change stays targeted even if the implementation works in every language. Historical cases with no recorded budget stay in the original score. Inspect how many sites they actually tried before attributing a later loss to a change.

The original receipts remain unchanged. Under `scripts/e2e/results/round-1-improvements/`, `initial-passes.json` records the starting set, `reviews/` saves each review for restart, and `status.json` reports gains and regressions since the follow-up began. The dashboard reads aggregate counts from `scores.json` and compares both full passes and returned results to the original baseline. Failure totals and per-language counts use those same latest comparable runs. A completed review means each remaining failure received a review or a recorded deferral. Check `fix-deferred/` for unresolved work. The follow-up ends without starting Round 2.

A checkpoint can contain multiple fixes. Each entry in `fixes` records a summary, stage, scope, hosts and attempted IDs. Combine their IDs with top-level `attempted` and legacy `retest`, including unsuccessful attempts. Overlapping targets run once per build. Each fix in `verified.json` records targeted, answered, passed and unscored totals. These totals can overlap and describe the combined build. To isolate a causal effect, compare separate builds.

Each Round 1 checkpoint queues all attempted cases and controls in `fix-retests/<checkpoint>/job.json`. The bundle in `runner.mjs` freezes the local harness and its app imports. The matching requests are saved in `scenarios.json`. External packages, the API and provider responses remain live. One fixer coordinates edits and can run focused checks in parallel. The Round 1 driver defaults to eight live workers (`--retest-workers`) shared across frozen batches. A later batch can start while an earlier one waits for a provider. If a case is present in multiple builds, including as a control, its earlier version must finish before that particular case can run again. Unrelated cases in the same batch can proceed. Check `pendingRetests` in `focus.json` before revisiting a failure whose prior fix is still being tested.

On restart the worker uses `completed/` to skip already scored cases for that version. A case affected by a later fix runs again in the new batch. The score reader uses `partial-comparison.json` to count finished cases while other cases wait. The final `comparison.json` supersedes it for that build. An unfinished case never contributes a score. In continuous mode the driver keeps fixing unrelated failures even when several passes have retests in progress. It leaves an affected case out of the next review until its pending versions finish. If a new shared repair also changes that case, include it in the new batch. When every open case is awaiting a result, the driver checks again after the next batch completes.

Add `--continuous` to keep improving Round 1. Within the priority cohorts the driver visits groups with cases that have no prior targeted job first. Each review lists these IDs under `withoutPriorAttempt`. The `priorBlockers` list in `focus.json` links each case to its latest specific deferral when available. Check the current evidence and pursue the next available diagnostic or repair before deferring the case again. For every unresolved case, record the attempted repair or a specific reason and next step in `deferred`. After all groups have had a turn, a focused follow-up collects cases that received neither. A generic “Still needs review” entry leaves the case open. Deferred failures remain eligible on subsequent passes.

In `status.json`, `attemptedThisPass` counts distinct targets queued in the current pass, including those outside the review that identified a shared repair. Controls are excluded. `reviewedWithoutAttempt` counts reviewed cases with no targeted job this pass. `missingDisposition` counts reviewed failures with neither a targeted job nor a case-specific deferral, excluding targets already awaiting verification. Use `scores.json` for actual results.

The cursor in `pass-state.json` keeps restarts on the same pass. With no queued retests, a new high in verified passes can start another pass. Otherwise the driver sets `waitingForEvidence` and checks every five minutes for new scored comparisons or changes to routing, form preparation, agent flow or the harness. To finish at a pass boundary, create `stop-after-pass` in the improvement directory. The driver drains outstanding retests and recalculates the score. Remove the file before resuming continuous operation. Round 2 runs separately.

Live comparison runs record fresh plan files alongside their reports, including when a control fails. A retry makes new requests at every stage. For regressions, compare the previous contributing sites with the new selection in `focus.json` and inspect the saved plan when it is available.

### Regression review

Open `scripts/e2e/results/round-1-improvements/regressions.html` to search by case, request, provider or tool. Each review refreshes the report and the CSV and JSON exports alongside it. To rebuild from completed comparisons without making live calls, run `python3 -B scripts/e2e/round1_regressions.py`.

Each entry follows a passing run through the first failure and the latest failure. A full pass closes that episode. A subsequent loss opens another. Filter by **Initial pass** to reconcile open losses with the dashboard. **Later pass** covers cases that first passed during follow-up. The first failing run can be a control or a target. That distinction identifies where the loss was observed and cannot prove which change caused it.

For every loss, check the evidence against the earlier review. Compare candidates, selected sites, supported operations, arguments, responses and contributing sites. Verify that earlier results actually answered the request. Record the specific failure, next repair, required evidence and retest condition. Keep the original checks, location and language. Use the five-site campaign budget and flag legacy passes with unknown budgets. Include every targeted case in the repair batch. Keep empty results on hold until the manifest gate releases that exact case. Inspect still-failing comparisons again before repeating a repair.

Run `python3 -B -u scripts/e2e/refresh_round1.py` alongside a review to update the dashboard between checkpoints. Every 15 seconds it checks both partial and final comparisons and uses the same score validation as the driver. Only completed cases with a matching report can change the score. It skips the checkpoint status update if the checkpoint changed during the scan.

### Investigating all-site failures

Use `focus.json` → `allSitesFailed` to group failed calls and locate their transcripts. New E2E reports include `callDetails` with tool, host, final tool status, HTTP status when available, elapsed milliseconds and argument names. Argument values stay out of this diagnostic field. Older logs may lack timing and tool status.

1. Separate cases with no recorded call, calls with no HTTP status, HTTP errors and 2xx responses with failed tools. A case may involve several groups. Check timeouts and manual lookup failures before debugging an upstream parser.
2. Compare the captured request and JavaScript call site against the catalog entry. Verify the HTTP method, all required path substitutions, query names, repeated keys, encoding, headers and body. For example, a product lookup that appends a SKU must retain the path segment. Calling the collection URL can give a 404.
3. Compare actual arguments with the schema, then examine the response and tool outcome. An HTTP 200 alone does not establish usable data. Respect rate limits and authentication requirements.
4. Replay saved evidence and test the generated request. Rerun every affected scenario on one frozen build. Check that the changed tool ran before attributing a recovery. Isolated local schema experiments stay separate from the dashboard until the normal catalog serves the corrected operation.

#### Round 1 investigation on December 23, 2026

The 451 all-site failures in the initial snapshot had 405 saved plans and 1,706 recorded calls across 446 cases. The other five transcripts showed three timeouts and two 502s during manual lookup. Counts below overlap because a case can try several tools.

| Evidence | Distinct cases |
| --- | ---: |
| Nominatim status 629 | 204 |
| Photon error without an HTTP status | 130 |
| Either of those map signals | 207 |
| HTTP 403 | 129 |
| HTTP 404 | 92 |
| HTTP 400, 405, 406, 415 or 422 | 25 |
| At least one HTTP 200 | 4 |

The crawl replay found calls like `'/api/products/'.concat(n)` where the caller binds `n` to a SKU. The old parser treated this as a collection endpoint. The same issue affected a content lookup on Baemin. The corrected parser includes the identifier and separates query arguments. The request builder rejected missing identifiers and encoded a test value correctly for all six affected templates.

Two isolated experiments used the original budgets. The first tested 12 requests linked to Factor75, Brave or MyFitnessPal, with a local Factor75 query field. Five passed. The second tested all eight unresolved requests matched to the broken path templates on Factor75, EveryPlate, HelloFresh and Baemin. Seven passed using other tools. Across both batches, 10 of 18 distinct scenarios passed on their latest attempt. The runs do not establish a live recovery caused by the parser. No corrected detail tool ran with a real identifier. The shared catalog still needs regenerated manifests and verification after publication. Local evidence is under `scripts/e2e/results/parser-replay-dec23/` and `scripts/e2e/results/parser-paths-dec23/`.

### Catalog work, targeted retests, and outages

- **Catalog fixes run alongside the batch.** For a missing-tool or stale-manifest finding, record the affected case IDs, origins, and job IDs in the crawl plan. Queue or reprocess the sites through the crawler. The checkpoint fixer records these findings as deferred. The separate crawl watcher polls job status and retests mapped cases after publication. Verify that the expected tool is actually available. If a first publication leaves a case failing and a later crawl fixes the gap, schedule another targeted retest. The watcher tracks cases it has already retested.
- **Keep diagnosis cheap.** Reuse recorded plans and focused tests for selection, request construction, and extraction. For live diagnosis, stop at the failing stage or refresh from the earliest stage changed by the fix. Run the original failures end to end once the focused evidence supports the change. Use passing controls and keep the retest output separate from the campaign baseline.
- **Resume after infrastructure errors.** For transient engine or connection errors, the batch records the outage and retries with a single backoff probe before resuming parallel dispatch. A shared database-unavailable error stops the batch with exit code `4` and leaves unfinished cases pending. Restart the same campaign after recovery. Keep outage attempts out of product failure counts and continue work that can be verified offline.

## Measuring progress

- Report checked and pending cases, cases with results, full passes, and the major failure counts. Use checked cases as the denominator and include the total suite size. Compare locale rates where they reveal coverage gaps.
- Keep the original campaign receipts unchanged. The baseline `batch.py --status` command reads only these receipts. The Round 1 dashboard uses `scripts/e2e/results/round-1-improvements/scores.json`, which combines them with matching live retests by scenario, request, language and accepted budget. A later comparable failure can reopen a pass.
- Read `round-1-improvements/status.json` under `scripts/e2e/results/` for the fix cursor and pending jobs, and `round-2/status.json` for fresh checks and carried passes. The monitor writes `watch-status.json`. Check the latest receipts and logs for progress even if the pass count stays flat.
- A local check or stage-only probe verifies a particular behavior. Count a recovery toward the full-pass measure only after a matching live run returns results and passes every check.

### December 22, 2026 campaign snapshot

The campaign had **9,414 of 9,880** checked across 15 languages. **6,384 (67.8%)** returned results and **6,247 (66.4%)** passed every check. The receipt outcomes included 1,604 zero-result runs, 828 Prepare stops, and 549 runs where every attempted site failed.

- 415 zero-result or all-site-failure cases ran only Nominatim, Photon, or both. Check whether a specialist tool can fulfill the rest of the request.
- 545 zero-result cases had only HTTP 2xx calls. Use response evidence to distinguish valid empty responses, bad arguments, and extraction gaps.
- 525 Prepare stops were classified as unsupported selections, and 188 required form input. Inspect both tool capability and the availability of required values.
- 268 all-site failures included recorded status `629`. Trace the underlying call before changing retry behavior.
- 51 distinct cases had a saved live comparison that went from failing to passing while the baseline receipt still showed a failure. This count describes saved recoveries and is separate from the campaign pass rate above.

## Quick benchmark

A full round takes days. To judge a change in hours, run the fixed 500-case sample in [benchmark-500.ids](../scripts/e2e/benchmark-500.ids). It takes use cases from every category in every language in proportion to the full set, and [benchmark_sample.py](../scripts/e2e/benchmark_sample.py) regenerates the same list from the scenario file. With 500 cases a pass rate carries a margin of about four points either way, so use it to rank changes and confirm the winner on a full round.

```sh
python3 scripts/e2e/batch.py --ids-file scripts/e2e/benchmark-500.ids \
  --results scripts/e2e/results/benchmark/NAME
```

Use a new results directory for each build. Follow the [measurement rules](#measuring-progress): keep heavy crawls off the machine, and compare runs made with the same budget and options.

`E2E_FLAGS` adds harness options to every case of a batch. Options that change what is measured:

| Option | Effect |
| --- | --- |
| `--judge` | Asks the local Claude Code CLI whether the results answer the request and writes `relevance` (`answers`, `relevant`, `of`, `reason`) to the report. It never fails a case, so scores stay comparable. It adds one model call per case with results. |
| `--no-host-rules` | Skips the hand-written routing and selection rules in [routeHosts.ts](../src/lib/routeHosts.ts). Compare against a normal run to see whether a rule still earns its place before removing it. |
| `--no-alternates` | Sends no alternates to Prepare, as runs did before December 23. |

```sh
E2E_FLAGS="--judge" python3 scripts/e2e/batch.py --ids-file scripts/e2e/benchmark-500.ids \
  --results scripts/e2e/results/benchmark/NAME
```

## Commands and references

Run from the repository root. Start the local E2E API with `bun run e2e:api` when it is needed and no instance is already serving the run.

```sh
python3 scripts/e2e/batch.py --status --results scripts/e2e/results/loop-10000/results.d
python3 scripts/e2e/select_failures.py --outcome RUN_ZERO
python3 scripts/e2e/select_failures.py --outcome PREPARE
bun run e2e --id=CASE_ID --through=prepare --replay-plan=PLAN_FILE
bun run e2e --id=CASE_ID --through=run --reuse-plan=PLAN_FILE --refresh-from=prepare
python3 scripts/e2e/batch.py --ids-file AFFECTED_AND_CONTROL_IDS --results RETEST_DIR
```

Replace the placeholders with the recorded IDs and paths. Offline replay requires matching recorded inputs. Live plan reuse requires matching inputs and a capture less than ten minutes old. Set `E2E_SCENARIOS` when using a scenario file other than the default campaign. Use a separate results directory for an opt-in eight-site comparison.

See the [existing failure tracker](../scripts/e2e/usecase-failures.md) for harness details, the [checkpoint implementation](../scripts/e2e/checkpoint.py) for receipt grouping, and the [live retest helper](../scripts/e2e/live_retest.py) for before-and-after comparisons.
