# RaidR crawler

`raidr_crawler` discovers API tools and page routes from websites and publishes them to the catalog in `raidr_api`. `raidr_agent_api` uses that catalog during Intent, Route, Prepare, and Run. The crawler fleet and E2E runner use separate queues.

## Setup and routine commands

Run these commands from the sibling `raidr_crawler` checkout. The crawler uses Bun and Playwright. Set `RAIDR_API_URL` to the intended catalog and configure `RAIDR_API_KEY` in the crawler's local environment. AI-enabled workers use a signed-in Claude Code CLI. Headed jobs need Chrome and a graphical session.

```sh
bunx playwright install chromium

# Capture and analyze locally without creating a queue job or publishing.
bun src/cli.ts run https://www.example.com --no-publish

# Submit a batch, then run a worker under its local supervisor.
bun src/cli.ts enqueue --list sites.txt --mode api --priority 100
mkdir -p raidr-runs/logs
bash scripts/worker-loop.sh w1 >> raidr-runs/logs/supervisor-w1.log 2>&1

# Start the local dashboard in a separate terminal.
bun run status
```

The priority value is an example. Use the priority appropriate to the shared queue. The site list accepts one origin per line. To run multiple workers, give each a unique ID. Stop a worker supervisor gracefully before restarting it so its child can finish the current job.

| Mode | Output |
| --- | --- |
| `full` | API tools, endpoint docs, skills, and page routes. This is the default. |
| `api` | API tools, endpoint docs, and skills. Use it for a missing tool or a manifest fix that the E2E flow needs. |
| `routes` | Page routes only. Use it when the gap is navigation coverage. |
| `audit` | The crawler's passive audit only. It uses a saved bundle when available. |

`run` normally enqueues and works the queue. `enqueue` submits jobs without starting a worker. `work --watch` keeps polling. The supervisor runs one job per Bun process to release memory between sites.

## What the crawler publishes

1. **Capture.** Playwright visits a site and captures pages, network traffic, and JavaScript in a crawl bundle. Headless Chromium is the usual mode. A job can request headed Chrome. Capture evidence includes the requests the site actually made.
2. **Analyze.** The pipeline can recover original source files from source maps where available. It combines calls observed during browsing with endpoint and call-site evidence found in JavaScript. It groups endpoints by API host, which can differ from the site origin. The combined analysis is written to `analysis/analysis.json`.
3. **Describe.** Rules build the initial request mappings from evidence. Claude Code can enrich endpoint schemas, review tool names and descriptions, and assign labels. The pipeline writes `api.json`, `manifest.json`, and `SKILL.md` per API host. For parameter fixes, trace the site's UI action to the observed call and compare the meaning, shape, and encoding with the published schema. For selection fixes, check whether the description states the operation, supported inputs, outputs, and prerequisites.
4. **Validate and publish.** The crawler validates its output and sends it to `raidr_api`. The resulting catalog tools and route index feed the agent. Check for the expected tool in the same catalog used by the E2E API before retesting. A finished crawl can publish zero useful API hosts.

Local per-site output is under `raidr-runs/<site-host>/` by default. It includes the bundle, analysis, publish output, and `report.json`. Check the supervisor log, `run-summary.jsonl`, and `memory.jsonl` for outcomes and resource use. Workers normally clean up per-site output after work. Use `--keep-output` on diagnostic workers when the artifacts are needed.

## Queue, retries, and recovery

- **Claim and lease.** `raidr_api` claims eligible jobs atomically by highest priority, then oldest creation time. A claimed job has a worker ID, attempt number, and lease. By default, the lease lasts 30 minutes and workers heartbeat every five minutes. Expired leases become eligible for reclaim while attempts remain. After three attempts, expiration is terminal.
- **Deduplication and priority.** Enqueue merges an existing pending or crawling job for the origin. A higher priority can raise an existing pending job. A previously crawled origin usually returns `already-crawled`. Use `--force` when fresh capture is intended.
- **Browser failures.** For site-level `failed_to_load` or `access_blocked` failures, the job records the reason and actual browser mode. When the origin is next requested after a headless failure, it is queued with headed Chrome. After a headed site-level failure, enqueue returns `blocked-after-headed-failure` until explicitly forced. Browser launch, publish, and other pipeline failures have separate reasons. Check those before changing browser mode.
- **Infrastructure outages.** The supervisor exits with code `75` when the Claude health check reports that Claude is unavailable and `76` when the crawler receives the shared database-unavailable error. Verify that the dependency and catalog are healthy, then restart the workers. Existing leases govern recovery for jobs already claimed. A transient connection failure while a watch worker is claiming jobs can recover through ordinary polling.
- **Reuse versus fresh capture.** If the required evidence is already in a saved bundle, use `run --reuse --no-publish` to verify the fix locally, then reprocess with the fixed pipeline. The `rewrite` command regenerates from saved analyses when the analysis already contains the needed evidence. Use a fresh crawl if the site's workflow or requests must be observed again. Confirm the needed crawler, processor, shared types, and API versions are running before sending a large reprocessing batch.

## Monitoring and E2E handoff

The local dashboard is at `http://localhost:8099` by default. It reads queue statistics from the crawler's configured API. The queue uses `crawling` as the leased state across the pipeline. The dashboard reads `crawling`, `analyzing`, and `publishing` markers from local worker logs and displays `analyzing` as **parsing**. Use the logs to confirm short phases between dashboard refreshes. For an unfamiliar worker or a restarted job, check its current job ID, attempt, and lease before interpreting the displayed phase.

The **E2E campaign** panel reads the sibling app's `scripts/e2e/results/optimized-fix-loop/status.json` and checks `scripts/e2e/results/loop-10000/results.d/fix-pending.json` for a pending review. The dashboard refreshes every 20 seconds. Counts reflect the last saved wave, and the runner indicator checks for a local `scripts/e2e/batch.py` process. Pass and result rates use checked cases and exclude separate retests. Expand **By language** to compare coverage.

For a different campaign, set `E2E_STATUS_FILE` to the batch's `--status-file` path and `E2E_RESULTS_DIR` to its `--results` directory when starting the monitor. Use absolute paths across checkouts. A custom snapshot without a results directory omits checkpoint details.

For an E2E case waiting on catalog coverage, record the case ID, expected tool capability and locale, origin, and crawl job ID. Prioritize sites that can unblock several cases. The crawl watchers can trigger live retests after publication. Check the produced tool and compare against the original receipt. If the crawler published a tool but Route failed to consider it, follow the selection diagnosis in [the fix-and-retest runbook](fixing.md) and [the intent guide](intent.md).

For more detail, see the [crawler README](../../raidr_crawler/README.md), [pipeline implementation](../../raidr_crawler/src/pipeline/run.ts), [worker lifecycle](../../raidr_crawler/src/pipeline/worker.ts), and [queue API](../../raidr_api/src/routes/crawl-jobs.ts).
