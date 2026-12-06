#!/usr/bin/env bun
/**
 * The e2e suite: every scenario in `scripts/e2e/scenarios.json` (200 everyday
 * consumer requests in 20 categories) through `scripts/e2e.ts`, several at a
 * time, against a running API — then one report and a comparison with the
 * saved baseline, so a later change that breaks a request shows up.
 *
 *   bun run e2e:suite                         # everything, 4 at a time
 *   bun run e2e:suite --only=weather          # one category (or ids containing it)
 *   bun run e2e:suite --concurrency=6 --timeout=600
 *   bun run e2e:suite --update-baseline       # record this run as the baseline
 *   bun run e2e:suite --api=http://localhost:8038
 *   bun run e2e:suite --lang=ja               # every request asked in Japanese
 *   bun run e2e:suite --lang=all              # English + every translation
 *   E2E_SCENARIOS=/path/to/scenarios.json bun run e2e:suite --require-results
 *
 * Languages: `--lang=<code>` (comma-separated, or `all`) asks each request
 * in that language, from `scripts/e2e/translations/<code>.json`. The
 * language checks (intent language, site reasons, result summaries) are
 * counted per language; baseline keys are `<code>:<id>` (plain id for en).
 *
 * Output: `scripts/e2e/results/<timestamp>/<lang>/` (gitignored) with one
 * `<id>.log` (the e2e transcript) and `<id>.json` (`ScenarioRecord`) per
 * scenario, `summary.json`, and `summary.md` (per category: answered,
 * results, links, regressions). The baseline (`scripts/e2e/baseline.json`,
 * committed) keeps, per scenario, its result count and the sites that
 * answered.
 *
 * A **regression** is a scenario that had results in the baseline and has
 * none now; the suite exits 1 when there is one. Results vary between runs
 * (live sites, model answers), so a drop in count alone is reported, not
 * failed. Pass --require-results to also exit 1 when any request returns no
 * results or crashes before producing a report.
 */
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

interface Scenario {
  id: string;
  category?: string;
  request: string;
}

/** What `e2e.ts --report` writes for one scenario. */
interface ScenarioRecord {
  id: string;
  lang?: string;
  category?: string;
  request: string;
  candidates: string[];
  ran: string[];
  formAsks: string[];
  siteStatus: Record<string, string>;
  callStatuses: Record<string, number>;
  results: number;
  withPageUrl: number;
  resultSites: Record<string, number>;
  sample: Array<{ site: string; title: string; pageUrl: string }>;
  failedChecks: string[];
  ms: number;
}

interface BaselineEntry {
  results: number;
  sites: string[];
}

const args = process.argv.slice(2);
const flag = (name: string) =>
  args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const has = (name: string) => args.includes(`--${name}`);

const HERE = new URL("./e2e/", import.meta.url).pathname;
const SCENARIOS: Scenario[] = JSON.parse(
  readFileSync(
    process.env.E2E_SCENARIOS ?? join(HERE, "scenarios.json"),
    "utf8"
  )
);
const BASELINE_FILE = join(HERE, "baseline.json");
const only = flag("only");
const concurrency = Number(flag("concurrency") ?? 4);
const timeoutMs = Number(flag("timeout") ?? 600) * 1000;
const api = flag("api");
/** Forwarded to each scenario's /route call to tune raidr_api's topServers cut. */
const maxServers = flag("max-servers");
/** Opt-in: send country to /route (service-area filter). Off by default. */
const countryFilter = has("country-filter");

const chosen = SCENARIOS.filter(
  s => !only || s.category === only || s.id.includes(only)
);

const TRANSLATED = readdirSync(join(HERE, "translations"))
  .filter(f => f.endsWith(".json"))
  .map(f => f.slice(0, -5))
  .sort();
const langFlag = flag("lang") ?? "en";
const langs = langFlag === "all" ? ["en", ...TRANSLATED] : langFlag.split(",");
for (const l of langs) {
  if (l !== "en" && !TRANSLATED.includes(l)) {
    console.error(
      `No translations for --lang=${l}; have en, ${TRANSLATED.join(", ")}`
    );
    process.exit(2);
  }
}
const translations = new Map<string, Record<string, string>>(
  langs.map(l => [
    l,
    l === "en"
      ? {}
      : (JSON.parse(
          readFileSync(join(HERE, "translations", `${l}.json`), "utf8")
        ) as Record<string, string>),
  ])
);
const requestIn = (lang: string, s: Scenario) =>
  translations.get(lang)?.[s.id] ?? s.request;

/** One scenario in one language. */
interface Job {
  s: Scenario;
  lang: string;
  key: string;
}
const keyOf = (lang: string, id: string) =>
  lang === "en" ? id : `${lang}:${id}`;
const jobs: Job[] = langs.flatMap(lang =>
  chosen.map(s => ({ s, lang, key: keyOf(lang, s.id) }))
);

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const OUT = join(HERE, "results", stamp);
for (const l of langs) mkdirSync(join(OUT, l), { recursive: true });
console.log(
  `${chosen.length} scenarios × ${langs.length} language(s) (${langs.join(", ")}), ` +
    `${concurrency} at a time → ${OUT}`
);

// ---- One sign-in for the whole suite ----------------------------------------
// Each scenario signing in on its own hit Firebase's password-verification
// quota after ~40 scenarios. The suite signs in once (E2E_EMAIL/E2E_PASSWORD),
// hands the ID token to every scenario (E2E_ID_TOKEN) and refreshes it before
// it expires (an hour).

const WEB_KEY = process.env.FIREBASE_WEB_API_KEY ?? "";
let token = process.env.E2E_ID_TOKEN ?? "";
// A stored refresh token avoids password sign-ins (and their quota) entirely.
let refresh = process.env.E2E_REFRESH_TOKEN ?? "";
let tokenAt = token ? Date.now() : 0;
const TOKEN_LIFETIME_MS = 50 * 60 * 1000;

async function signIn(): Promise<void> {
  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  if (!email || !password || !WEB_KEY) {
    if (token) return; // E2E_ID_TOKEN given: use it as is.
    throw new Error(
      "Set E2E_EMAIL, E2E_PASSWORD and FIREBASE_WEB_API_KEY (or E2E_ID_TOKEN)"
    );
  }
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${WEB_KEY}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const body = (await res.json()) as {
    idToken?: string;
    refreshToken?: string;
    error?: unknown;
  };
  if (!body.idToken)
    throw new Error(`Sign-in failed: ${JSON.stringify(body.error)}`);
  token = body.idToken;
  refresh = body.refreshToken ?? "";
  tokenAt = Date.now();
  if (refresh) rememberRefreshToken(refresh);
}

/** Keep the refresh token in `.env` (gitignored) so later suites never sign in by password. */
function rememberRefreshToken(value: string): void {
  const envFile = new URL("../.env", import.meta.url).pathname;
  if (!existsSync(envFile)) return;
  const text = readFileSync(envFile, "utf8");
  const line = `E2E_REFRESH_TOKEN=${value}`;
  writeFileSync(
    envFile,
    /^E2E_REFRESH_TOKEN=.*$/m.test(text)
      ? text.replace(/^E2E_REFRESH_TOKEN=.*$/m, line)
      : `${text.replace(/\n?$/, "\n")}${line}\n`
  );
}

/** A token with at least ~10 minutes left: refreshed (not re-signed-in) when old. */
async function freshToken(): Promise<string> {
  if (token && Date.now() - tokenAt < TOKEN_LIFETIME_MS) return token;
  if (refresh) {
    const res = await fetch(
      `https://securetoken.googleapis.com/v1/token?key=${WEB_KEY}`,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refresh)}`,
      }
    );
    const body = (await res.json()) as {
      id_token?: string;
      refresh_token?: string;
    };
    if (body.id_token) {
      token = body.id_token;
      refresh = body.refresh_token ?? refresh;
      tokenAt = Date.now();
      return token;
    }
  }
  await signIn();
  return token;
}

await freshToken();

/** One scenario in its own process; resolves when it ends or times out. */
async function runOne(job: Job): Promise<void> {
  const idToken = await freshToken();
  return runWithToken(job, idToken);
}

function runWithToken({ s, lang }: Job, idToken: string): Promise<void> {
  const dir = join(OUT, lang);
  return new Promise(resolve => {
    const child = spawn(
      "bun",
      [
        "run",
        new URL("./e2e.ts", import.meta.url).pathname,
        `--id=${s.id}`,
        `--lang=${lang}`,
        `--report=${join(dir, `${s.id}.json`)}`,
        ...(api ? [`--api=${api}`] : []),
        ...(maxServers ? [`--max-servers=${maxServers}`] : []),
        ...(countryFilter ? ["--country-filter"] : []),
      ],
      {
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, E2E_ID_TOKEN: idToken },
      }
    );
    const log: Buffer[] = [];
    child.stdout.on("data", d => log.push(d));
    child.stderr.on("data", d => log.push(d));
    const timer = setTimeout(() => {
      log.push(Buffer.from(`\n✗ timed out after ${timeoutMs / 1000} s\n`));
      child.kill("SIGKILL");
    }, timeoutMs);
    child.on("close", () => {
      clearTimeout(timer);
      writeFileSync(join(dir, `${s.id}.log`), Buffer.concat(log));
      resolve();
    });
  });
}

// Circuit breaker: if this many runs in a row come back with no intent labels,
// the LLM provider is almost certainly down (e.g. a ShapeShyft endpoint whose
// provider wallet is empty — DeepSeek returns 402 "Insufficient Balance"). A
// genuine no-candidate request still has labels, so an empty-label streak this
// long means the pipeline is broken, not that the catalog lacks sites. Abort
// loudly rather than logging the rest of the suite as empty records.
const ABORT_AFTER_EMPTY = 20;
let next = 0;
let finished = 0;
let emptyStreak = 0;
let aborted = false;
await Promise.all(
  Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
    while (next < jobs.length && !aborted) {
      const job = jobs[next++]!;
      await runOne(job);
      finished++;
      const file = join(OUT, job.lang, `${job.s.id}.json`);
      let labels = 0;
      try {
        labels = (JSON.parse(readFileSync(file, "utf8")) as ScenarioRecord)
          .labels.length;
      } catch {
        labels = 0; // no record written: count it against the streak
      }
      emptyStreak = labels > 0 ? 0 : emptyStreak + 1;
      if (emptyStreak >= ABORT_AFTER_EMPTY) aborted = true;
      process.stdout.write(`\r${finished}/${jobs.length} done`);
    }
  })
);
console.log("");
if (aborted) {
  console.error(
    `\n✗ ABORTED after ${emptyStreak} runs in a row returned no intent — the ` +
      `LLM provider is almost certainly down. Check the ShapeShyft raidr-agent ` +
      `endpoint's provider balance (DeepSeek 402 "Insufficient Balance"). ` +
      `${finished}/${jobs.length} ran before aborting.`
  );
  process.exit(3);
}

// ---- Summary ---------------------------------------------------------------

const records = new Map<string, ScenarioRecord | null>();
for (const { s, lang, key } of jobs) {
  const file = join(OUT, lang, `${s.id}.json`);
  records.set(
    key,
    existsSync(file)
      ? (JSON.parse(readFileSync(file, "utf8")) as ScenarioRecord)
      : null
  );
}
const baseline: Record<string, BaselineEntry> = existsSync(BASELINE_FILE)
  ? JSON.parse(readFileSync(BASELINE_FILE, "utf8"))
  : {};

const regressions: string[] = [];
const improvements: string[] = [];
for (const { key } of jobs) {
  const now = records.get(key)?.results ?? 0;
  const before = baseline[key];
  if (before && before.results > 0 && now === 0) regressions.push(key);
  if (before && before.results === 0 && now > 0) improvements.push(key);
}

const byCategory = new Map<string, Scenario[]>();
for (const s of chosen) {
  const c = s.category ?? "other";
  byCategory.set(c, [...(byCategory.get(c) ?? []), s]);
}

/** Checks about answering in the request's language (see e2e.ts). */
const LANGUAGE_CHECK =
  /^(intent language is|site reasons are in|result summaries are in)/;
const languageMisses = (r: ScenarioRecord | null | undefined) =>
  [...new Set(r?.failedChecks ?? [])].filter(c => LANGUAGE_CHECK.test(c))
    .length;

const answered = jobs.filter(j => (records.get(j.key)?.results ?? 0) > 0);
/** Answered AND most results are in the request's language — a useful answer. */
const isUseful = (r: ScenarioRecord | undefined) => {
  const n = r?.results ?? 0;
  return n > 0 && (r?.usefulResults ?? 0) >= Math.ceil(n / 2);
};
const usefulAnswered = jobs.filter(j => isUseful(records.get(j.key)));
const lines: string[] = [
  `# e2e suite ${stamp}`,
  "",
  `**${answered.length}/${jobs.length}** answered · ` +
    `**${usefulAnswered.length}/${jobs.length}** useful (in-language) · ` +
    `${regressions.length} regression(s) · ${improvements.length} newly answered`,
  "",
];
if (langs.length > 1) {
  lines.push(
    "| Language | Answered | Results | Language misses |",
    "| --- | --- | --- | --- |"
  );
  for (const lang of langs) {
    const recs = chosen.map(s => records.get(keyOf(lang, s.id)));
    const n = recs.filter(r => (r?.results ?? 0) > 0).length;
    const results = recs.reduce((a, r) => a + (r?.results ?? 0), 0);
    const misses = recs.filter(r => languageMisses(r) > 0).length;
    lines.push(`| ${lang} | ${n}/${chosen.length} | ${results} | ${misses} |`);
  }
  lines.push("");
}
const headline = lines.length;
for (const lang of langs) {
  lines.push(
    `## ${lang}`,
    "",
    "| Category | Answered | Useful | Results | With links | Language misses |"
  );
  lines.push("| --- | --- | --- | --- | --- | --- |");
  for (const [cat, list] of byCategory) {
    const recs = list.map(s => records.get(keyOf(lang, s.id)));
    const n = recs.filter(r => (r?.results ?? 0) > 0).length;
    const useful = recs.filter(isUseful).length;
    const results = recs.reduce((a, r) => a + (r?.results ?? 0), 0);
    const links = recs.reduce((a, r) => a + (r?.withPageUrl ?? 0), 0);
    const misses = recs.filter(r => languageMisses(r) > 0).length;
    lines.push(
      `| ${cat} | ${n}/${list.length} | ${useful}/${list.length} | ${results} | ${links} | ${misses} |`
    );
  }
  lines.push("");
}
if (regressions.length > 0) {
  lines.push("## Regressions (had results in the baseline, none now)", "");
  for (const key of regressions) lines.push(`- ${key}`);
  lines.push("");
}
for (const lang of langs) {
  lines.push(`## Every request (${lang})`, "");
  lines.push(
    "| Id | Request | Results | Links | Answered by | Failed checks |"
  );
  lines.push("| --- | --- | --- | --- | --- | --- |");
  for (const s of chosen) {
    const r = records.get(keyOf(lang, s.id));
    const sites = r
      ? Object.entries(r.resultSites)
          .map(([h, n]) => `${h} (${n})`)
          .join(", ")
      : "";
    const failed = r
      ? [...new Set(r.failedChecks)].join("; ")
      : "no report (crashed or timed out)";
    lines.push(
      `| ${s.id} | ${requestIn(lang, s).replace(/\|/g, "/")} | ${r?.results ?? 0} | ${r?.withPageUrl ?? 0} | ${sites} | ${failed.replace(/\|/g, "/")} |`
    );
  }
  lines.push("");
}
writeFileSync(join(OUT, "summary.md"), lines.join("\n") + "\n");
writeFileSync(
  join(OUT, "summary.json"),
  JSON.stringify(
    {
      stamp,
      langs,
      answered: answered.length,
      total: jobs.length,
      regressions,
      improvements,
      scenarios: Object.fromEntries(records),
    },
    null,
    2
  )
);

if (has("update-baseline")) {
  const updated = { ...baseline };
  for (const { key } of jobs) {
    const r = records.get(key);
    updated[key] = {
      results: r?.results ?? 0,
      sites: r ? Object.keys(r.resultSites).sort() : [],
    };
  }
  writeFileSync(BASELINE_FILE, JSON.stringify(updated, null, 2) + "\n");
  console.log(`baseline updated (${jobs.length} scenarios)`);
}

console.log(
  lines
    .slice(0, langs.length > 1 ? headline : headline + 4 + byCategory.size)
    .join("\n")
);
console.log(`\nfull report: ${join(OUT, "summary.md")}`);
if (regressions.length > 0) {
  console.log(
    `\n✗ ${regressions.length} regression(s): ${regressions.join(", ")}`
  );
  process.exit(1);
}
if (has("require-results") && answered.length !== jobs.length) {
  console.log(
    `\n✗ ${jobs.length - answered.length} request(s) returned no result`
  );
  process.exit(1);
}
process.exit(0);
