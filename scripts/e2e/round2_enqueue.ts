/** Submit new Round 2 origins only. Read history from the verified queue, write via the crawler API. */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "../../../raidr_api/node_modules/postgres";
import { RaidrApiClient } from "../../../raidr_crawler/src/publish/client";

type Candidate = { origin: string; priority: number; languages: string[]; cases: string[] };
type Decision = { origin: string; outcome: string; id?: string; priority?: number };
const dir = resolve("scripts/e2e/results/round-2/sites");
const plan = JSON.parse(readFileSync(dir + "/plan.json", "utf8")) as {jobs: Candidate[]};
const execute = process.argv.includes("--apply");
const log = dir + "/submissions.jsonl";
const decisions = new Map<string, Decision>();
if (existsSync(log)) {
  for (const line of readFileSync(log, "utf8").trim().split("\n").filter(Boolean)) {
    const record: Decision = JSON.parse(line);
    decisions.set(record.origin, record);
  }
}
function record(row: Decision) {
  appendFileSync(log, JSON.stringify(row) + "\n");
  decisions.set(row.origin, row);
}

const config = readFileSync("../raidr_crawler/.env", "utf8");
function setting(key: string) {
  const value = config.match(new RegExp("^" + key + "=(.+)$", "m"))?.[1]?.trim().replace(/^["']|["']$/g, "");
  if (!value) throw Error("Missing crawler setting " + key);
  return value;
}
const baseUrl = setting("RAIDR_API_URL");
const apiKey = setting("RAIDR_API_KEY");
const api = new RaidrApiClient({baseUrl, apiKey});
const headers = {"x-api-key": apiKey};
if (!process.env.DATABASE_URL) throw Error("Missing queue database URL");
const sql = postgres(process.env.DATABASE_URL, {max: 1, connect_timeout: 10});
const canonical = (url: string) => "https://" + new URL(url).hostname.replace(/^www\./, "");

async function history(candidates: Candidate[]) {
  const known = new Set<string>();
  for (let offset = 0; offset < candidates.length; offset += 500) {
    const batch = candidates.slice(offset, offset + 500);
    const names = batch.flatMap(j => [j.origin.slice(8), "www." + j.origin.slice(8)]);
    const urls = names.flatMap(h => ["https://" + h, "http://" + h]);
    const seen = await sql`
      SELECT origin FROM crawl_jobs WHERE origin IN ${sql(urls)}
      UNION SELECT origin FROM sites WHERE last_crawled_at IS NOT NULL AND origin IN ${sql(urls)}
      UNION SELECT 'https://' || api_host AS origin FROM api_manifests WHERE api_host IN ${sql(names)}`;
    for (const row of seen) known.add(canonical(row.origin));
  }
  return known;
}

async function main() {
  const shortlist = plan.jobs.filter(j => !decisions.has(j.origin));
  for (const j of plan.jobs) {
    if (![999,1000].includes(j.priority) || !j.cases.length || !j.languages.length ||
        !/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,24}$/.test(j.origin) ||
        canonical(j.origin) !== j.origin) throw Error("Invalid candidate");
  }
  if (new Set(plan.jobs.map(j=>j.origin)).size !== plan.jobs.length) throw Error("Duplicate origin");
  const res = await fetch(baseUrl + "/api/v1/crawl-jobs?limit=5", {headers, signal: AbortSignal.timeout(15000)});
  if (!res.ok) throw Error("Queue read failed " + res.status);
  const jobs = (await res.json()).data as Array<{id:string}>;
  if (!jobs.length) throw Error("No queue identity sample");
  const check = await sql`SELECT id FROM crawl_jobs WHERE id IN ${sql(jobs.map(j => j.id))}`;
  if (check.length !== jobs.length) throw Error("Queue and API do not match");
  const known = await history(shortlist);
  const fresh = shortlist.filter(j => !known.has(j.origin));
  console.log({candidates:plan.jobs.length, seen:known.size, new:fresh.length});
  if (!execute) {
    writeFileSync(dir + "/preview.json", JSON.stringify(fresh));
    return;
  }
  for (const origin of known) record({origin, outcome:"already-known"});
  // If subsequent blocks add a preferred language, upgrade only our own pending submissions.
  for (const job of plan.jobs) {
    const prev = decisions.get(job.origin);
    if (prev?.outcome !== "queued" || !prev.id || prev.priority !== 999 || job.priority !== 1000) continue;
    const [live] = await sql`SELECT id FROM crawl_jobs WHERE id=${prev.id} AND origin=${job.origin}
      AND status='pending' AND priority=999 AND requested_by='e2e-round-2'`;
    if (live) {
      try {
        await api.updateJob(prev.id, {priority:1000});
        record({...prev, priority:1000});
      } catch (error) { if (!/409/.test(String(error))) throw error; }
    }
  }
  for (const priority of [1000, 999]) {
    const targets = fresh.filter(j=>j.priority===priority);
    for (let i=0; i<targets.length; i+=32) {
      const batch = targets.slice(i,i+32);
      const taken = await history(batch);
      for (const origin of taken) record({origin, outcome:"already-known"});
      const origins = batch.map(j=>j.origin).filter(origin=>!taken.has(origin));
      if (!origins.length) continue;
      const reply = await api.enqueue({origins, priority, mode:"api", requested_by:"e2e-round-2"});
      for (const r of reply) record({origin:r.origin, outcome:r.outcome, id:r.job?.id, priority:r.job?.priority});
      if (reply.length !== origins.length) throw Error("Incomplete response");
    }
  }
  console.log("Distinct new jobs:", [...decisions.values()].filter(j=>j.outcome==="queued").length);
}

try { await main(); } finally { await sql.end(); }
