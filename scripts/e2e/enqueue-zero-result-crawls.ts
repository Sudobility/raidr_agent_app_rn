import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { RaidrApiClient } from "../../../raidr_crawler/src/publish/client";

type Seed = { origin: string; priority: number; cases: string[]; force?: boolean };
type Submission = {
  origin: string; outcome: string; id?: string; priority?: number;
  lastFailure?: { jobId: string; reason: string | null };
};

const [planFile, output] = process.argv.slice(2);
const apiKey = process.env.RAIDR_API_KEY;
if (!planFile || !output || !apiKey) {
  throw new Error("Supply a crawl plan, an output log, and the configured crawler environment");
}
const { jobs } = JSON.parse(readFileSync(planFile, "utf8")) as { jobs: Seed[] };
const api = new RaidrApiClient({
  baseUrl: process.env.RAIDR_API_URL ?? "https://api.raidr.app",
  apiKey,
});
const recorded = new Map<string, Submission>();
if (existsSync(output)) {
  for (const line of readFileSync(output, "utf8").split("\n").filter(Boolean)) {
    const row = JSON.parse(line) as Submission;
    recorded.set(row.origin, row);
  }
}

await api.checkDatabaseReadiness();
const groups = new Map<string, Seed[]>();
for (const job of jobs) {
  if (recorded.has(job.origin)) continue;
  const key = JSON.stringify([job.priority, Boolean(job.force)]);
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key)!.push(job);
}
for (const pending of groups.values()) {
  const { priority, force } = pending[0];
  for (let offset = 0; offset < pending.length; offset += 32) {
    const tranche = pending.slice(offset, offset + 32);
    const results = await api.enqueue({
      origins: tranche.map(job => job.origin), priority, mode: "api", ...(force ? { force } : {}),
      requested_by: "e2e-zero-results",
    });
    // The current catalog server does not raise priority on duplicate POSTs.
    for (let i = 0; i < results.length; i += 4) {
      await Promise.all(results.slice(i, i + 4).map(async result => {
        let job = result.job;
        let outcome: string = result.outcome;
        if (outcome === "blocked-after-headed-failure") {
          const entry = { origin: result.origin, outcome,
                          ...(job ? { lastFailure: { jobId: job.id, reason: job.error } } : {}) };
          appendFileSync(output, `${JSON.stringify(entry)}\n`);
          recorded.set(entry.origin, entry);
          return;
        }
        if (job?.status === "pending" && job.priority < priority) {
          try {
            job = await api.updateJob(job.id, { priority });
            outcome = "promoted";
          } catch (error) {
            if (!/→ 409\b/.test(String(error))) throw error;
            outcome = "claimed-during-promotion";
          }
        }
        const entry = { origin: result.origin, outcome, id: job?.id, priority: job?.priority };
        appendFileSync(output, `${JSON.stringify(entry)}\n`);
        recorded.set(entry.origin, entry);
      }));
    }
    console.log(`Catalog dispositions recorded for ${recorded.size} of ${jobs.length} sources`);
  }
}
