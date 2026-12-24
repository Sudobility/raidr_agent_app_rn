# Round 2 coverage

The target is one localized request for each of 2,470 use cases in each of 15 languages, or 37,050 pairs. This keeps the 9,880 original scenarios unchanged and adds 27,170 translations. English keeps its original regional rotation. Additional Spanish cases alternate between Spain and Mexico. The separate `scenarios-next.json` corpus contains additional requests and remains available independently.

## Discovery and crawling

Provider discovery covers every pair, including prior passes. The language, country, city and original use case determine which providers the model recommends. The model runs without tools. Its recommendations are estimates of relevance. Before submission the planner checks hostnames against the [Tranco list](https://tranco-list.eu/) and saved provider research. It also uses existing search hits and regional providers. Review `unverified` entries in the plan for providers that need more evidence.

| Priority | Languages |
| --- | --- |
| 1000 | English, Spanish, Chinese (Simplified and Traditional), Japanese, French, Korean, German, Italian |
| 999 | Brazilian Portuguese, Swedish, Thai, Vietnamese, Ukrainian, Russian |

A shared site takes its highest qualifying priority. The submitter checks the crawler API and database are using the same queue. It skips existing jobs in any state, previously crawled sites and catalog hosts. It groups HTTP, HTTPS, bare and www variants. New jobs use API mode without force. If a later block adds a preferred language, the submitter can raise a still-pending job that this run created.

Run commands from the app root. Outputs are under `scripts/e2e/results/round-2/`. Place the [top million archive](https://tranco-list.eu/top-1m.csv.zip) in that directory as `top-1m.csv.zip`. The research and enqueue steps use the sibling crawler and API checkouts.

```sh
python3 -B scripts/e2e/round2_sites.py discover
python3 -B scripts/e2e/round2_sites.py plan
bun --env-file=../raidr_api/.env scripts/e2e/round2_enqueue.ts
```

The last command previews new hosts. To submit new sites as discovery progresses, run `python3 -B scripts/e2e/round2_sites.py submit --watch` in a separate terminal. The watcher finishes after the final block. Restarting discovery reuses completed blocks. The latest record per origin in `sites/submissions.jsonl` gives its disposition. `sites/plan.json` links providers to individual cases. A submitted job still needs to publish a suitable tool before it can resolve a coverage gap.

## Test selection

`python3 -B scripts/e2e/round2.py prepare` generates translations with the local Claude subscription. It saves progress per market and writes `matrix.json` after validating all request slots. `python3 -B scripts/e2e/round2.py plan` independently refreshes `carried.json` and `remaining.json` from the original campaign and its live retests.

The latest matching full result determines whether a pair carries forward. Later regressions reopen a pair. Stale requests, noncampaign budgets, partial checks and outage attempts cannot establish a pass. Keep existing three-site receipts and count new five-site runs. Legacy receipts without a budget use the historical default of three. Keep carried results separate from new Round 2 scores.

## Background coverage

Run `/usr/bin/screen -dmS raidr-round2-coverage /bin/bash scripts/e2e/round2-background.sh` from the app root with the local E2E API available. The launcher defaults to two workers and the updated test API on port 8083. Set `P` to change concurrency or `E2E_API=http://localhost:8071` to use the original local server. The launcher retries after unexpected exits and resumes from saved receipts.

The launcher uses `round2.py run --alongside-round1`. Round 1 keeps its existing fix and retest pipeline. Round 2 collects full runs with a five-site budget in its own `results.d`. It starts with the 27,170 newly translated pairs. After up to 120 completions it checks for new Round 1 comparisons and refreshes the carried passes when they change. The runner keeps a window of up to 120 pending cases per provider queue plus requests still running. It can reach past a long group of translations waiting for a [paced provider](fixing.md#nominatim-pacing) and keep both workers busy on other requests. In-flight requests stay in the scenario file across refills. A completed Round 2 result takes precedence for that pair. A regression in a carried pass puts it back in the queue.

The dashboard reads `status.json` after each completed case. The Round 2 pass and result rates use fresh receipts only. Overall coverage adds the carried passes to freshly checked cases. Each language has 2,470 pairs across carried, checked and pending. The queue in `remaining.json` reflects the beginning of the current wave. See `coverage.log` for progress and recovery messages.

The standalone `python3 -B scripts/e2e/round2.py run` mode still waits for the Round 1 improvement pass to finish before starting its own fix checkpoints. The two modes share the planning lock and cannot dispatch competing workers.

## Keeping the campaigns running

The local monitor checks the two runners, active retest queues, Round 1 score refresher, test APIs and dashboard once a minute. It uses the saved campaign locks, live ports and screen sessions to avoid duplicate launches. It retries a missing component after two consecutive checks and allows five minutes between attempts. Completed queues drop out of the watch list. The monitor also exits when both rounds and their retests finish.

Run `python3 -B scripts/e2e/watch_campaigns.py --check` for a read-only check. Look in `scripts/e2e/results/watch-status.json` for the most recent check and `watch.log` for recovery attempts. The monitor depends on this checkout's saved Round 1 launchers and retest plans. To suspend automatic recovery before intentionally stopping a worker, create `scripts/e2e/results/stop-watch`. This leaves active jobs running.
