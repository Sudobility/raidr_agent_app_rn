#!/usr/bin/env bun
/**
 * End-to-end check of the agent flow against a running API, the way the app
 * drives it: `POST /intent` → `POST /route` → `POST /prepare` → `POST /runs`
 * (UI message stream) → `GET /runs/:id`.
 *
 *   bun run e2e                          # every scenario
 *   bun run e2e --only=events            # scenarios whose id contains "events"
 *   bun run e2e --id=recipe-single --lang=ja   # one scenario, asked in Japanese
 *   bun run e2e --api=http://localhost:8038   # override the local E2E API
 *   bun run e2e --dump=/tmp/e2e         # also write each run's stream parts as JSON
 *   bun run e2e --id=recipe-single --through=run --reuse-plan=/tmp/recipe-plan.json
 *   bun run e2e --id=recipe-single --through=prepare --replay-plan=/tmp/recipe-plan.json
 *   bun run e2e --request="…" --sites=humanitix.com,api.luma.com
 *   bun run e2e --id=recipe-single --site-budget=8
 *   bun run e2e --request="Comedy in Sydney" --country=AU --tz=Australia/Sydney --lat=-33.87 --lng=151.21
 *
 * Environment (`.env`):
 *   E2E_ID_TOKEN            A Firebase ID token to use as is. Otherwise:
 *   E2E_REFRESH_TOKEN       A refresh token (the suite saves one): no password check.
 *   E2E_EMAIL, E2E_PASSWORD An email/password account to sign in as (no
 *                           service account needed). Otherwise a token is
 *                           minted for the uid E2E_UID (default
 *                           `raidr-agent-e2e`) from the service account
 *                           (FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).
 *   FIREBASE_WEB_API_KEY    The project's web API key (for either sign-in).
 *
 * Exits 3 on a confirmed infrastructure failure or 1 for other failed checks. Every check is printed with ✓ / ✗.
 */
import { canonicalResult } from '../src/lib/resultLinks';
import { instructionIntent } from '../src/lib/discoverySettings';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { DATABASE_UNAVAILABLE, isDatabaseUnavailableResponse } from '@sudobility/types';
import type {
  AgentIntent,
  AgentRouteResult,
  CandidateSite,
  IntentResponse,
  PrepareResponse,
  ResultItem,
  RunDetail,
  SiteContext,
  SiteStatusData,
} from '@sudobility/raidr_agent_types';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { getEnv } from './lib/env-helper';
import { openPlanFixture } from './lib/e2e-plan-fixture';
import { isPlaceField, scenarioPlace } from './lib/e2e-city';
import { createPhotonLookup, reversePhoton, withCurrentSearchCity, type PhotonLookup } from '../src/lib/photon';
import {
  groundEventIntent, isEventSearch, isNearbyEventSearch, locateVenue,
  nearbyEventRadiusKm, nearbyEventResults, venueLookup,
} from '../src/lib/eventLocation';
import { hasResultCoordinates } from '../src/lib/resultLocation';
import { answerForm, exampleAnswers } from './lib/e2e-form-fill';
import { judgeRelevance, type Relevance } from './lib/e2e-judge';
import {defaultSites, legacySites} from '../src/lib/siteBudget.json';
import { craftIntent } from '../src/lib/craftIntent';
import { historyRange } from '../src/lib/historyRange';
import { withinLabelLimit } from '../src/lib/intentLimits';
import { requestLanguage } from '../src/lib/requestLanguage';
import { preferGermanDivingGuide, catalogHints, isBeautyAppointment, preferNamedPlaceSearch, preferStudyGroupSearch, preferLocalVendors, preferNearbySearch, preferProductSearch, preferReadTools, localStorageIntent, rankLocalDirectory, routeHosts } from '../src/lib/routeHosts';
import { checkForm, preparedDraft, restorePreparedSearch } from '../src/lib/prepare';

interface Scenario {
  id: string;
  /** Group for `--only=<category>` and the suite's report. */
  category?: string;
  request: string;
  country: string;
  timeZone: string;
  location: { latitude: number; longitude: number };
  /** The selection the intent should get, when the request makes it clear. */
  selection?: AgentIntent['selection'];
  /**
   * The language `request` is already written in (a key of LANGUAGES). A
   * set that mixes languages says it per scenario; `--lang` still wins.
   */
  lang?: string;
}

/** The scenarios: everyday consumer requests, by category (`scripts/e2e/scenarios.json`). */
const SCENARIOS: Scenario[] = JSON.parse(
  readFileSync(
    process.env.E2E_SCENARIOS ??
      new URL('./e2e/scenarios.json', import.meta.url),
    'utf8'
  )
) as Scenario[];

// `E2E_FLAGS="--judge --no-host-rules"` adds options to every case of a batch,
// which starts this script itself and passes only its own.
const args = [
  ...process.argv.slice(2),
  ...(process.env.E2E_FLAGS?.split(/\s+/).filter(Boolean) ?? []),
];
const flag = (name: string) =>
  args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
/** A boolean `--name` flag (no value). */
const has = (name: string) => args.includes(`--${name}`);
// `--no-host-rules` skips the hand-written routing and selection rules
// (src/lib/routeHosts.ts), to measure whether a rule still earns its place.
const hostRules = !has('no-host-rules');
const API = (flag('api') ?? 'http://localhost:8071') + '/api/v1';
const only = flag('only');
/** Exactly this scenario id (the suite runs one per process). */
const exactId = flag('id');
const through = flag('through');
// The API accepts at most eight primary sites. E2E uses a tighter default.
const siteBudgetFlag = flag('site-budget');
const siteBudget = Number(siteBudgetFlag ?? defaultSites);
const chosenSites = flag('sites')
  ?.split(',')
  .map(host => host.trim())
  .filter(Boolean);
const explicitSites = [...new Set(chosenSites ?? [])];
if (
  !Number.isInteger(siteBudget) || siteBudget < 1 || siteBudget > 8 ||
  explicitSites.length > siteBudget
) {
  console.error('--site-budget must be 1–8 and cover all explicitly selected sites.');
  process.exit(2);
}
if (
  through !== undefined &&
  (!exactId ||
    flag('request') !== undefined ||
    !['intent', 'route', 'prepare', 'run'].includes(through))
) {
  console.error('--through=intent|route|prepare|run requires an exact --id.');
  process.exit(2);
}
const partial = through !== undefined && through !== 'run';
const fixtureFile = flag('reuse-plan');
const replayFile = flag('replay-plan');
const planningPaths = ['/intent', '/route', '/prepare'];
const refreshFrom = flag('refresh-from');
const refreshIndex = planningPaths.indexOf('/' + refreshFrom);
if (
  fixtureFile !== undefined &&
  (!fixtureFile ||
    (through !== 'route' && through !== 'prepare' && through !== 'run'))
) {
  console.error(
    '--reuse-plan needs a file and --through=route|prepare|run.'
  );
  process.exit(2);
}
if (replayFile !== undefined && (!replayFile || !partial || fixtureFile)) {
  console.error(
    '--replay-plan needs a recorded Run plan and --through=intent|route|prepare.'
  );
  process.exit(2);
}
if (refreshFrom !== undefined && (through !== 'run' || !fixtureFile || refreshIndex < 0)) {
  console.error('--refresh-from=intent|route|prepare needs --through=run and --reuse-plan.');
  process.exit(2);
}
let planFixture: ReturnType<typeof openPlanFixture> | undefined;
/** Write this scenario's outcome as JSON here (one scenario per run). */
const reportFile = flag('report');
// Live comparisons must execute every stage even on restart. Record the
// selected tools alongside the report for offline diagnosis of regressions.
const captureFile = has('batch-retry') && exactId && !partial && reportFile?.endsWith('.json')
  ? reportFile.slice(0, -5) + '.plan.json'
  : undefined;
/** Run the request in this language (`scripts/e2e/translations/<lang>.json`); en when absent. */
const requestedLang = flag('lang');

/**
 * The languages the e2e requests come in: the BCP 47 tag the intent should
 * report, and for non-Latin scripts (and Vietnamese' marks) a pattern the
 * user-facing text (site reasons, result summaries) must contain.
 */
const LANGUAGES: Record<string, { tag: string; script?: RegExp }> = {
  en: { tag: 'en' },
  de: { tag: 'de' },
  es: { tag: 'es' },
  fr: { tag: 'fr' },
  it: { tag: 'it' },
  pt: { tag: 'pt' },
  sv: { tag: 'sv' },
  ru: { tag: 'ru', script: /[\u0400-\u04FF]/ },
  uk: { tag: 'uk', script: /[\u0400-\u04FF]/ },
  ja: { tag: 'ja', script: /[\u3040-\u30FF\u4E00-\u9FFF]/ },
  ko: { tag: 'ko', script: /[\uAC00-\uD7AF]/ },
  th: { tag: 'th', script: /[\u0E00-\u0E7F]/ },
  vi: {
    tag: 'vi',
    script: /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i,
  },
  zh: { tag: 'zh', script: /[\u4E00-\u9FFF]/ },
  'zh-hant': { tag: 'zh-Hant', script: /[\u4E00-\u9FFF]/ },
};
if (requestedLang && !Object.hasOwn(LANGUAGES, requestedLang)) {
  console.error(
    `Unknown --lang=${requestedLang}; one of ${Object.keys(LANGUAGES).join(', ')}`
  );
  process.exit(2);
}

// --- Result-language detection (dependency-free), a quality signal ----------
// "Answered" (results > 0) is quality-blind: a Croatian or Korean result for an
// English request counts, though it is useless to the user. This tells whether
// a result's own text is in the language the request was asked in.
/** Clearly non-Latin scripts: Greek, Cyrillic, Hebrew, Arabic, Devanagari,
 * Thai, Hiragana/Katakana, CJK, Hangul. A Latin-language request wants none. */
const FOREIGN_SCRIPT = /[Ͱ-ϿЀ-ӿ֐-׿؀-ۿऀ-ॿ฀-๿぀-ヿ㐀-鿿가-힯]/gu;
// Common function words per Latin language. The test languages (the `tag`s in
// LANGUAGES) plus the foreign Latin languages that show up as junk results
// (Croatian, Polish, Dutch, Turkish, Czech, Romanian, Indonesian), so those are
// identified and rejected rather than passing as "undetermined".
const STOPWORDS: Record<string, string[]> = {
  en: [
    'the',
    'and',
    'of',
    'to',
    'in',
    'is',
    'for',
    'on',
    'with',
    'that',
    'are',
    'this',
    'from',
    'how',
    'what',
    'best',
    'near',
    'your',
  ],
  es: [
    'el',
    'la',
    'de',
    'que',
    'en',
    'los',
    'las',
    'por',
    'con',
    'para',
    'una',
    'un',
    'del',
    'es',
    'su',
    'más',
    'cómo',
    'qué',
  ],
  de: [
    'der',
    'die',
    'das',
    'und',
    'den',
    'von',
    'mit',
    'ist',
    'für',
    'auf',
    'ein',
    'eine',
    'nicht',
    'wie',
    'was',
    'beste',
  ],
  fr: [
    'de',
    'en',
    'ne',
    'pas',
    'un',
    'prix',
    'le',
    'la',
    'les',
    'des',
    'et',
    'une',
    'est',
    'du',
    'dans',
    'pour',
    'que',
    'qui',
    'sur',
    'avec',
    'au',
    'comment',
    'meilleur',
  ],
  it: [
    'il',
    'di',
    'che',
    'un',
    'una',
    'per',
    'con',
    'del',
    'della',
    'sono',
    'non',
    'le',
    'gli',
    'come',
    'più',
    'molto',
    'tra',
    'sui',
    'migliore',
  ],
  pt: [
    'de',
    'perto',
    'muito',
    'pouco',
    'pouquíssimo',
    'que',
    'do',
    'da',
    'em',
    'um',
    'uma',
    'para',
    'com',
    'não',
    'os',
    'as',
    'por',
    'no',
    'na',
    'dos',
    'como',
    'mais',
    'melhor',
  ],
  sv: [
    'och',
    'att',
    'det',
    'som',
    'på',
    'är',
    'av',
    'för',
    'med',
    'den',
    'till',
    'ett',
    'om',
    'inte',
    'hur',
    'bästa',
  ],
  hr: [
    'je',
    'su',
    'se',
    'za',
    'od',
    'da',
    'ne',
    'što',
    'ili',
    'koji',
    'kako',
    'nije',
    'ovaj',
    'najnovije',
    'vijesti',
  ],
  pl: [
    'nie',
    'się',
    'jest',
    'oraz',
    'dla',
    'przez',
    'który',
    'jak',
    'czy',
    'tego',
    'tym',
    'które',
    'najnowsze',
    'wiadomości',
  ],
  nl: [
    'het',
    'een',
    'van',
    'met',
    'voor',
    'niet',
    'dat',
    'zijn',
    'aan',
    'op',
    'te',
    'hoe',
    'beste',
  ],
  tr: [
    've',
    'bir',
    'bu',
    'için',
    'ile',
    'çok',
    'daha',
    'olan',
    'gibi',
    'nasıl',
    'haberler',
  ],
  cs: ['se', 'na', 'že', 'které', 'pro', 'jak', 'není', 'nejnovější', 'zprávy'],
  ro: ['și', 'la', 'în', 'cu', 'pentru', 'care', 'este', 'nu', 'mai', 'cele'],
  id: [
    'yang',
    'dan',
    'di',
    'untuk',
    'dengan',
    'ini',
    'pada',
    'adalah',
    'tidak',
    'berita',
  ],
};
/** Best-guess Latin language of `text` (argmax of stopword hits), or null when
 * no language reaches 2 hits — too little evidence to call it. */
function latinLangOf(text: string, expected: string): string | null {
  const words = new Set(text.toLowerCase().match(/[a-zà-öø-ÿğış]{2,}/g) ?? []);
  if (words.size < 4) return null;
  let best: string | null = null;
  let bestN = 1;
  for (const [l, sw] of Object.entries(STOPWORDS)) {
    const n = sw.reduce((a, w) => a + (words.has(w) ? 1 : 0), 0);
    // Shared words like "de" and "para" cannot break a Spanish/Portuguese
    // tie. Keep rejecting requests outside the highest-scoring languages.
    if (n > bestN || (best !== null && n === bestN && l === expected)) {
      bestN = n;
      best = l;
    }
  }
  return best;
}
/** Whether a result's text reads as the request's language. Non-Latin requests
 * need their script; Latin requests reject foreign-script text and any text
 * confidently identified as a different Latin language. Undetermined text (too
 * short, or function-word-sparse like a product listing) gets the benefit. */
function resultInRequestLanguage(
  text: string,
  language: { tag: string; script?: RegExp }
): boolean {
  const t = text.trim();
  if (t.length < 3) return true;
  if (language.script) return language.script.test(t);
  const letters = (t.match(/\p{L}/gu) ?? []).length;
  const foreign = (t.match(FOREIGN_SCRIPT) ?? []).length;
  if (letters > 0 && foreign / letters > 0.2) return false;
  const guess = latinLangOf(t, language.tag);
  return guess === null || guess === language.tag;
}
/** The translated requests for `lang`, by scenario id. */
const TRANSLATIONS: Record<string, string> =
  !requestedLang || requestedLang === 'en'
    ? {}
    : (JSON.parse(
        readFileSync(
          new URL(`./e2e/translations/${requestedLang}.json`, import.meta.url),
          'utf8'
        )
      ) as Record<string, string>);

/** Whether a reported language tag is the expected one (zh-Hant also as zh-TW / zh-HK). */
function sameLanguage(reported: string | undefined, expected: string): boolean {
  if (!reported) return false;
  const r = reported.toLowerCase();
  const e = expected.toLowerCase();
  if (e === 'zh-hant') return /^zh-(hant|tw|hk|mo)/.test(r);
  if (e === 'zh') return r === 'zh' || /^zh-(hans|cn|sg)/.test(r);
  return r === e || r.startsWith(`${e}-`);
}
const dump = flag('dump');

let failures = 0;
/** What one scenario did, for `--report` and the suite's summary. */
interface ScenarioRecord {
  id: string;
  category?: string;
  /** The language the request was asked in. */
  lang: string;
  request: string;
  labels: string[];
  candidates: string[];
  siteBudget?: number;
  ran: string[];
  unsupported: string[];
  signInRequired?: string[];
  /** Required fields still empty after E2E answered the form: these block the run. */
  formAsks: string[];
  /** Required fields E2E answered as the user would; the app asks for them on Prepare. */
  formFilled?: string[];
  /** Fields answered with a typical example because only the person could know them. */
  formExamples?: string[];
  siteStatus: Record<string, string>;
  callStatuses: Record<string, number>;
  callDetails: Array<{
    apiHost: string;
    tool: string;
    status?: string;
    httpStatus?: number;
    durationMs?: number;
    argumentNames: string[];
  }>;
  results: number;
  mapPins?: number;
  /** Results whose text is in the request's language (a quality signal: a
   * non-empty result in Croatian for an English request is not a useful
   * answer). `usefulResults >= ceil(results/2)` is the bar the suite scores. */
  usefulResults: number;
  withPageUrl: number;
  resultSites: Record<string, number>;
  insecurePages?: Array<{ site: string; resultIndex: number; origin: string; sourceTool?: string; tools: string[] }>;
  sample: Array<{ site: string; title: string; pageUrl: string }>;
  failedChecks: string[];
  /** Where the scenario ended, for one-glance triage: intent | route |
   * prepare | run | done | threw. Set from the record after the run, so it
   * covers every exit path. {@link brokeAt} explains it. */
  stage: string;
  /** Human reason for {@link stage}, e.g. "no candidates routed" or
   * "sites ran but returned 0 items (calls 200×1, 400×4)". */
  stageDetail: string;
  /** A diagnostic that exercises only the requested prefix of the E2E flow. */
  through?: string;
  infrastructure?: string;
  infrastructureCode?: string;
  /** `--judge`: whether the results answer the request. Never scored. */
  relevance?: Relevance | { error: string };
  ms: number;
}
let record: ScenarioRecord | null = null;

/**
 * Where a scenario ended and why, derived purely from its record so it covers
 * every exit path (an early `return` leaves the later fields at their defaults).
 * This is the "where did it break" signal: a 0-result run is a routing miss
 * (no candidates), a selection miss (candidates but none runnable), a site
 * failure (calls errored), or a genuine empty answer (calls OK, no items) —
 * and the console now says which, instead of only "results: 0".
 */
function brokeAt(r: ScenarioRecord): { stage: string; detail: string } {
  if (r.infrastructure)
    return { stage: 'infrastructure', detail: r.infrastructure };
  const fc = r.failedChecks;
  const codes =
    Object.entries(r.callStatuses)
      .map(([k, v]) => `${k}×${v}`)
      .join(', ') || 'none';
  const threw = fc.find(c => c.endsWith(' threw'));
  if (threw) return { stage: 'threw', detail: threw };
  if (fc.some(c => c.startsWith('POST /intent')))
    return { stage: 'intent', detail: 'intent call failed' };
  if (fc.some(c => c.startsWith('POST /route')))
    return { stage: 'route', detail: 'route call failed' };
  if (r.candidates.length === 0)
    return { stage: 'route', detail: 'no candidates routed' };
  if (fc.some(c => c.startsWith('POST /prepare')))
    return { stage: 'prepare', detail: 'prepare call failed' };
  if (r.formAsks.length > 0)
    return {
      stage: 'prepare',
      detail: `form needs user input: ${r.formAsks.join(', ')}`,
    };
  if (r.ran.length === 0)
    return {
      stage: 'prepare',
      detail: r.signInRequired?.length
        ? `supported sites require sign-in: ${r.signInRequired.join(', ')}`
        : `no selected site supports the request: ${r.unsupported.join(', ')}`,
    };
  if (r.results > 0) {
    const sites = Object.entries(r.resultSites)
      .map(([h, n]) => `${h}:${n}`)
      .join(', ');
    return { stage: 'done', detail: `${r.results} results (${sites})` };
  }
  const failed = Object.entries(r.siteStatus)
    .filter(([, st]) => st === 'failed')
    .map(([h]) => h);
  if (failed.length > 0 && failed.length === r.ran.length)
    return {
      stage: 'run',
      detail: `every site failed: ${failed.join(', ')} (calls ${codes})`,
    };
  // Any 2xx is an answer (Home Depot's suggestions come back as 206).
  const answered = Object.entries(r.callStatuses).some(
    ([code, n]) => /^2\d\d$/.test(code) && n > 0
  );
  if (!answered && Object.keys(r.callStatuses).length > 0)
    return { stage: 'run', detail: `no successful call (calls ${codes})` };
  return {
    stage: 'run',
    detail: `sites ran but returned 0 items (calls ${codes})` +
      (failed.length ? ` — failed sites: ${failed.join(', ')}` : ''),
  };
}
function check(ok: boolean, label: string, detail?: unknown): boolean {
  if (!ok) {
    failures++;
    record?.failedChecks.push(label);
  }
  const extra =
    detail === undefined
      ? ''
      : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`;
  console.log(`  ${ok ? '✓' : '✗'} ${label}${extra.slice(0, 400)}`);
  return ok;
}

async function idToken(): Promise<string> {
  const given = getEnv('E2E_ID_TOKEN');
  if (given) return given;
  const webKey = getEnv('FIREBASE_WEB_API_KEY');
  if (!webKey) throw new Error('Set E2E_ID_TOKEN or FIREBASE_WEB_API_KEY');
  // A refresh token (saved by the suite) needs no password check.
  const refreshToken = getEnv('E2E_REFRESH_TOKEN');
  if (refreshToken) {
    const res = await fetch(
      `https://securetoken.googleapis.com/v1/token?key=${webKey}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
      }
    );
    const body = (await res.json()) as { id_token?: string };
    if (body.id_token) return body.id_token;
  }
  const email = getEnv('E2E_EMAIL');
  const password = getEnv('E2E_PASSWORD');
  if (email && password) {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${webKey}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      }
    );
    const body = (await res.json()) as { idToken?: string; error?: unknown };
    if (!body.idToken)
      throw new Error(`Sign-in failed: ${JSON.stringify(body.error)}`);
    return body.idToken;
  }
  if (!getApps().length) {
    initializeApp({
      credential: cert({
        projectId: getEnv('FIREBASE_PROJECT_ID')!,
        clientEmail: getEnv('FIREBASE_CLIENT_EMAIL')!,
        privateKey: getEnv('FIREBASE_PRIVATE_KEY')!.replace(/\\n/g, '\n'),
      }),
    });
  }
  const custom = await getAuth().createCustomToken(
    getEnv('E2E_UID', 'raidr-agent-e2e')!
  );
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${webKey}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: custom, returnSecureToken: true }),
    }
  );
  const body = (await res.json()) as { idToken?: string; error?: unknown };
  if (!body.idToken)
    throw new Error(`Token exchange failed: ${JSON.stringify(body.error)}`);
  return body.idToken;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** A provider-balance/quota error is not transient: retrying wastes calls. */
const isFatalLlmError = (text: string) =>
  /insufficient balance|insufficient_quota|payment required|^claude [\w-]+ exited \d+: you(?:['’]ve| have) hit your (?:usage )?limit\b|\bHTTP\s+402\b/i.test(
    text
  );
const isEngineExit = (text: string) =>
  /^(?:claude|codex) [\w-]+ exited \d+\b/i.test(text);
const isProviderGatewayFailure = (text: string) =>
  /^ShapeShyft\b[^\n]*?\bfailed \(HTTP (?:502|503|504|52[0-7])\)/i.test(text);

class DatabaseUnavailableError extends Error {
  constructor(path: string) {
    super(`${path}: Raidr database unavailable`);
  }
}

async function call<T>(
  token: string,
  method: string,
  path: string,
  body?: unknown,
  attempt = 1
): Promise<{ status: number; data?: T; error?: string; ms: number }> {
  const started = Date.now();
  const stepIndex = planningPaths.indexOf(path);
  const beforeRun = stepIndex >= 0;
  const upstreamFixture =
    beforeRun && (replayFile || path !== '/' + through)
      ? planFixture
      : undefined;
  const captured = refreshIndex < 0 || stepIndex < refreshIndex
    ? upstreamFixture?.read(path, body)
    : undefined;
  // Preserve empty routes for offline diagnostics, but retry them live.
  const retryEmptyRoute = !replayFile && path === '/route' &&
    (captured as { servers?: unknown[] } | undefined)?.servers?.length === 0;
  if (captured !== undefined && !retryEmptyRoute) {
    console.log(`    replaying captured ${path}`);
    return { status: 200, ms: 0, data: captured as T };
  }
  if (replayFile) throw new Error(`No matching recorded response for ${path}`);
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch (networkErr) {
    // A dropped connection is transient: back off and retry.
    if (attempt < 3) {
      await sleep(500 * attempt);
      return call<T>(token, method, path, body, attempt + 1);
    }
    if (beforeRun && record)
      record.infrastructure = `${path}: connection failed after ${attempt} attempts`;
    return { status: 0, ms: Date.now() - started, error: String(networkErr) };
  }
  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    data?: T;
    error?: string;
  };
  if (isDatabaseUnavailableResponse(json)) throw new DatabaseUnavailableError(path);
  if (json.success) {
    if (json.data !== undefined)
      upstreamFixture?.capture(path, body, json.data);
    return {
      status: res.status,
      ms: Date.now() - started,
      data: json.data as T,
    };
  }
  const error = json.error ?? `HTTP ${res.status}`;
  // Only explicit upstream signals identify an outage. A generic 500 could
  // be a product bug, even if it took as long as a typical upstream timeout.
  const fatal = res.status === 402 || isFatalLlmError(error);
  let outage: string | undefined;
  if (beforeRun) {
    if (fatal) outage = 'provider quota exhausted';
    else if (isEngineExit(error)) outage = 'engine process exited';
    else if (isProviderGatewayFailure(error)) outage = 'provider gateway unavailable';
    else if (error === 'Intent label recall unavailable')
      outage = 'catalog label recall unavailable';
    else if (
      [408, 504].includes(res.status) ||
      (res.status >= 500 && /\b(?:timed out|timeout)\b/i.test(error))
    )
      outage = 'upstream timeout';
  }
  const transient =
    !fatal && (Boolean(outage) || res.status === 429 || res.status >= 500);
  const attempts = outage ? (has('batch-retry') ? 1 : 2) : 3;
  if (transient && attempt < attempts) {
    console.log(
      `    retrying ${method} ${path} after ${outage ?? `HTTP ${res.status}`}`
    );
    await sleep(500 * attempt);
    return call<T>(token, method, path, body, attempt + 1);
  }
  if (outage && record)
    record.infrastructure = `${path}: ${outage} (HTTP ${res.status}, attempts: ${attempt})`;
  return { status: res.status, ms: Date.now() - started, error };
}

interface StreamPart {
  type: string;
  id?: string;
  data?: unknown;
  errorText?: string;
}

/** POST /runs and read the UI message stream (SSE `data:` lines) to the end. */
async function streamRun(
  token: string,
  body: unknown
): Promise<{ status: number; parts: StreamPart[]; ms: number }> {
  const started = Date.now();
  console.log('    Run request started');
  const res = await fetch(`${API}/runs`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  console.log(`    Run headers HTTP ${res.status} after ${Date.now() - started} ms`);
  const parts: StreamPart[] = [];
  if (!res.ok || !res.body) {
    const error = await res.text();
    const response = await new Response(error).json().catch(() => null);
    if (isDatabaseUnavailableResponse(response)) throw new DatabaseUnavailableError('/runs');
    console.log(`    ${error}`);
    return { status: res.status, parts, ms: Date.now() - started };
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let nl: number;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const part = JSON.parse(payload) as StreamPart;
        parts.push(part);
        // Preserve progress if the batch deadline interrupts the stream.
        if (['data-call', 'data-site-status', 'data-run'].includes(part?.type)) {
          const d = part.data as Record<string, unknown> | undefined;
          console.log('    Run progress ' + JSON.stringify({
            ms: Date.now() - started, type: part.type,
            host: d?.apiHost, tool: d?.tool, status: d?.status,
            httpStatus: d?.httpStatus, argumentNames: Object.keys(d?.arguments ?? {}).sort(),
          }));
        }
      } catch {
        // Not JSON; ignore.
      }
    }
  }
  return { status: res.status, parts, ms: Date.now() - started };
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** Match the app's local ISO timestamp in the scenario's time zone. */
function scenarioNow(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'longOffset',
  }).formatToParts(date);
  const time = Object.fromEntries(parts.map(p => [p.type, p.value]));
  const offset = time.timeZoneName!.slice(3) || '+00:00';
  return `${time.year}-${time.month}-${time.day}T${time.hour}:${time.minute}:${time.second}${offset}`;
}

async function runScenario(token: string, base: Scenario): Promise<void> {
  record = null;
  const lang = requestedLang ?? base.lang ?? 'en';
  const language = LANGUAGES[lang];
  if (!language || !Object.hasOwn(LANGUAGES, lang))
    throw new Error(`unknown scenario language: ${lang}`);
  const needsTranslation = lang !== (base.lang ?? 'en');
  const translated = needsTranslation ? TRANSLATIONS[base.id] : undefined;
  if (needsTranslation && !translated)
    throw new Error(`no ${lang} translation for ${base.id}`);
  const s: Scenario = translated ? { ...base, request: translated } : base;
  console.log(
    `\n━━ ${s.id}${lang === 'en' ? '' : ` [${lang}]`}: "${s.request}"`
  );
  record = {
    id: s.id,
    ...(through ? { through } : {}),
    ...(s.category ? { category: s.category } : {}),
    lang,
    request: s.request,
    labels: [],
    candidates: [],
    ...(!replayFile || siteBudgetFlag !== undefined ? { siteBudget } : {}),
    ran: [],
    unsupported: [],
    formAsks: [],
    siteStatus: {},
    callStatuses: {},
    callDetails: [],
    results: 0,
    usefulResults: 0,
    withPageUrl: 0,
    resultSites: {},
    sample: [],
    failedChecks: [],
    stage: 'intent',
    stageDetail: '',
    ms: 0,
  };
  const rec = record;

  // 1. Understand (intent only) + route (candidates) — exactly as the app's Ask
  // screen does: `/intent` yields the intent object (selection, location need),
  // and `/route` picks the servers/tools. The app discards `/intent`'s own
  // candidates and feeds the Sites screen from `/route`
  // (`routedServersToCandidates` in agentFlow.ts), so the harness does the same.
  const planFile = replayFile ?? fixtureFile ?? captureFile;
  if (planFile) {
    planFixture = openPlanFixture(
      planFile,
      JSON.stringify([API, s, lang, replayFile ? 'run' : through ?? 'run']),
      replayFile ? 'replay' : fixtureFile ? 'reuse' : 'record'
    );
    planFixture.commit();
  }
  const now = scenarioNow(new Date(planFixture?.now ?? Date.now()), s.timeZone);
  const intentRes = await call<IntentResponse>(token, 'POST', '/intent', {
    request: s.request,
    country: s.country,
    locale: `${language.tag}-${s.country}`,
    timeZone: s.timeZone,
    now,
  });
  if (
    !check(
      !!intentRes.data,
      `POST /intent (${intentRes.ms} ms)`,
      intentRes.error
    )
  )
    return;
  // As the app does (agentFlow.understandRequest), label limit included.
  let intent = withinLabelLimit(
    requestLanguage(historyRange(instructionIntent(craftIntent(intentRes.data!.intent, s.request), s.request), s.request), s.request, `${language.tag}-${s.country}`),
    intentRes.data!.intent.labels
  );
  rec.labels = intent.labels;
  // `/intent`'s own candidate hosts — the model's best-known providers for the
  // request (plan-search + knownSites), e.g. lu.ma / eventbrite for tech events.
  // The Sites screen feeds off `/route`, so the app (and this harness) pass
  // these to `/route` as `knownHosts`: raidr_api then force-recalls them into
  // the routed bundle with their real tools and auth, so a model-named
  // canonical provider actually reaches Prepare/Run instead of being dropped.
  const {targetCountry} = intentRes.data! as IntentResponse & {targetCountry?:string};
  const sources = (intentRes.data!.candidates ?? []) as Array<{apiHost:string; executionMethod?:string}>;
  const intentHosts = sources.map(c => c.apiHost);
  const siteHosts = sources.filter(c => !c.executionMethod || c.executionMethod === 'site_api').map(c => c.apiHost);
  const providerHosts = sources.filter(c => c.executionMethod === 'site_mcp' || c.executionMethod === 'free_api').map(c => c.apiHost);
  console.log(
    `    intent: what=${JSON.stringify(intent.what)} selection=${intent.selection} labels=${intent.labels.join(',')} location_needed=${intent.location_needed}`
  );
  console.log(
    `    when=${JSON.stringify(intent.when)} where=${JSON.stringify(intent.where)} who=${JSON.stringify(intent.who)}`
  );
  // Which providers the model named: without this a canonical site missing
  // from the routed list cannot be told apart from one the model never named.
  console.log(`    intent hosts: ${intentHosts.join(', ') || '(none)'}`);
  check(intent.labels.length > 0, 'intent has labels');
  check(
    sameLanguage(intent.language, language.tag),
    `intent language is ${language.tag}`,
    intent.language ?? '(none)'
  );
  if (s.selection)
    check(
      intent.selection === s.selection,
      `selection is ${s.selection}`,
      intent.selection
    );

  if (partial && rec.failedChecks.length) return;
  planFixture?.commit();
  if (through === 'intent') return;

  // Candidates come from `/route`, mapped like `routedServersToCandidates`.
  // Experiment toggles (both OFF by default, so a plain run mirrors the app):
  //  --country-filter  send the request's country, so raidr_api-side filtering
  //                    (and the agent's service-area filter) drops foreign
  //                    sites. NOTE: measured net-negative on the answered
  //                    metric — it removes useful English sites (BBC for news)
  //                    and the metric is quality-blind — so it is opt-in.
  //  --max-servers=N   tune raidr_api's Stage-1 `topServers` cut.
  const maxServersFlag = flag('max-servers');
  const maxServers = maxServersFlag ? Number(maxServersFlag) : undefined;
  const recordedRoute = replayFile && planFixture?.recordedRequest<{intent?: unknown; knownHosts?: string[]; resultKind?: string}>('/route');
  const routeRes = await call<AgentRouteResult>(token, 'POST', '/route', {
    request: s.request,
    ...(!recordedRoute || recordedRoute.intent ? { intent } : {}),
    ...(targetCountry && !has('no-country') ? { targetCountry } : {}),
    // The intent's resolved catalog labels: raidr_api uses them as a label
    // recall arm + ranking signal, so category-right hosts surface however the
    // request is phrased (as the app does from its /intent call).
    ...(intent.labels.length > 0 ? { labels: intent.labels } : {}),
    // Sent by default, exactly as the app does (AskScreen passes the device
    // country to every `/route` call): raidr_api maps it to `region` and the
    // agent's `/route` also runs the `/intent` service-area filter, so sites
    // that cannot serve the user's country are dropped instead of being run and
    // returning 0 (a US recipe routed to a Swedish grocer, "warriors game" to a
    // Vietnamese ticket site). `--no-country` turns it off (A/B); gating it
    // behind a flag made the suite route far more foreign junk than the app.
    ...(has('no-country') || !s.country ? {} : { country: s.country }),
    // The request's language, always sent: raidr_api treats it as a SOFT,
    // language-flexible-aware signal (a global English site, or one with a lang
    // param, is never penalised), so unlike the hard country filter it targets
    // foreign-language junk (a Spanish-only recipe site for an English query)
    // without removing useful global sites.
    language: language.tag,
    // Lets the server judge each site's record for this kind of result.
    // Replays send what the capture sent.
    ...((recordedRoute ? recordedRoute.resultKind : intent.resultKind)
      ? { resultKind: recordedRoute ? recordedRoute.resultKind : intent.resultKind }
      : {}),
    ...(maxServers ? { maxServers } : {}),
    // The model's best-known providers from `/intent`, force-recalled by
    // raidr_api so canonical sites (lu.ma, eventbrite, vividseats…) survive.
    // Only the top few are sent: the model's most-confident picks earn a run
    // slot, while the rest of the slots stay with `/route`'s proven recall, so a
    // handful of weak/foreign `/intent` names (flashscore, ticketbox.vn) cannot
    // crowd out a site that already works. `--no-known` turns it off (A/B);
    // `--known-cap=N` tunes how many are sent (default matches the app).
    // `--known-hosts=a.com,b.com` overrides the /intent-derived set (diagnostic:
    // test whether raidr_api can force-recall specific canonical providers).
    ...(() => {
      if (has('no-known')) return {};
      const override = flag('known-hosts')
        ?.split(',')
        .map(h => h.trim())
        .filter(Boolean);
      if (override?.length) return { knownHosts: override };
      const cap = flag('known-cap') ? Number(flag('known-cap')) : defaultSites;
      // Older captures predate the fallback. Replay their original route.
      if (recordedRoute) return recordedRoute.knownHosts ? { knownHosts: recordedRoute.knownHosts } : {};
      const hosts = hostRules
        ? catalogHints(routeHosts(intent.intent, siteHosts, intent.labels, intent.resultKind,
            intent.what, intent.language, s.request), { ...intent, requestText: s.request }, has('no-country') ? undefined : s.country, cap)
        : siteHosts;
      const knownHosts = [...new Set([...hosts.slice(0, cap), ...providerHosts])].slice(0, 24);
      return knownHosts.length && cap > 0 ? { knownHosts } : {};
    })(),
  });
  if (
    !check(!!routeRes.data, `POST /route (${routeRes.ms} ms)`, routeRes.error)
  )
    return;
  const originalServers = routeRes.data!.servers;
  if (hostRules && !replayFile && !explicitSites.length && !has('no-known') && flag('known-hosts') === undefined) {
    routeRes.data!.servers = preferReadTools(rankLocalDirectory(originalServers, intent,
      has('no-country') ? undefined : s.country), { ...intent, requestText: s.request }, intentHosts);
  }
  const directoryPromoted = originalServers !== routeRes.data!.servers;
  intent = localStorageIntent(intent, routeRes.data!.servers);
  const candidates: CandidateSite[] = routeRes.data!.servers.map(server => {
    const top =
      server.tools.find(t => t.reason === 'ranked') ?? server.tools[0];
    const c = {
      apiHost: server.apiHost,
      title: server.title,
      description: server.description,
      labels: server.labels,
      siteOrigins: [] as string[],
      toolCount: server.tools.length,
      authStyle: server.authStyle,
    } as CandidateSite & { reason?: string };
    if (top) c.reason = (top.description || top.name).slice(0, 160);
    return c;
  });
  rec.candidates = candidates.map(c => c.apiHost);
  planFixture?.commit();
  if (
    !check(
      candidates.length > 0,
      `candidates routed`,
      candidates.map(c => c.apiHost)
    )
  )
    return;
  for (const c of candidates.slice(0, 6))
    console.log(
      `    • ${c.apiHost} — ${(c as CandidateSite & { reason?: string }).reason ?? ''}`
    );

  if (through === 'route') return;

  // Offline replay retains the original site selection and alternates.
  const rankedHosts = [...new Set(candidates.map(c => c.apiHost))];
  const recordedSelection = replayFile && siteBudgetFlag === undefined && !explicitSites.length
    ? planFixture?.recordedRequest<{ sites: string[]; alternates?: string[] }>('/prepare')
    : undefined;
  // The hand-written selection rules below apply to live, unpinned runs only.
  const tuned = hostRules && !recordedSelection && !explicitSites.length;
  let picked = recordedSelection?.sites ??
    (explicitSites.length ? explicitSites : rankedHosts.slice(0, Math.min(siteBudget, legacySites)));
  if (tuned && intent.location_needed &&
      intent.labels.includes('bible-study') && intent.labels.includes('community')) {
    picked = preferStudyGroupSearch(picked, intentHosts, routeRes.data!.servers);
  }
  // Local classes and custom orders can be classified as events or products.
  if (tuned && picked.length === 3 &&
      (intent.location_needed || intent.where?.kind === 'place')) {
    picked = preferLocalVendors(picked, intentHosts, routeRes.data!.servers, intent.labels);
  }
  if (tuned && picked.length === 3 &&
      ((intent.resultKind === 'place' &&
        (intent.location_needed || intent.intent === 'club_search' ||
         (intent.where?.kind === 'place' && intent.labels.includes('business-directory') &&
          intent.labels.includes('retail')))) || isBeautyAppointment(intent.labels))) {
    picked = preferNearbySearch(picked, intentHosts, routeRes.data!.servers, intent.labels);
  }
  if (tuned && picked.length === 3 &&
      intent.resultKind === 'product' && !has('no-known') && flag('known-hosts') === undefined) {
    picked = preferProductSearch(picked, intentHosts.slice(0, Number(flag('known-cap') ?? defaultSites)),
      routeRes.data!.servers, intent.labels);
  }
  // A city in the request can make GPS unnecessary for place searches.
  if (tuned && intent.resultKind === 'place' &&
      intent.location_needed === false && !has('no-known') && flag('known-hosts') === undefined) {
    picked = preferNamedPlaceSearch(picked, intentHosts.slice(0, Number(flag('known-cap') ?? defaultSites)),
      routeRes.data!.servers);
  }
  // Route can append a requested nearby search provider after unrelated catalogs.
  const nearby = 'photon.komoot.io';
  if (tuned && picked.length === 3 &&
      intent.resultKind === 'place' && !has('no-known') && flag('known-hosts') === undefined &&
      !directoryPromoted && intentHosts.slice(0, Number(flag('known-cap') ?? defaultSites)).includes(nearby) &&
      picked.slice(0, 2).includes('nominatim.openstreetmap.org') &&
      !intentHosts.includes(picked[2]) && !picked.includes(nearby) && rankedHosts.includes(nearby)) {
    picked[2] = nearby;
  }
  if (tuned && !flag('known-hosts') &&
      /\bTauchschein\b/i.test(s.request) && intent.language === 'de') {
    picked = preferGermanDivingGuide(picked, intent.intent, language.tag, routeRes.data!.servers);
  }
  // Avoid a second Wikipedia edition when Vietnamese article search is available.
  if (tuned && language.tag === 'vi' &&
      intent.resultKind === 'article' && !intent.location_needed &&
      picked.includes('vi.wikipedia.org') && picked.includes('en.wikipedia.org') &&
      !picked.includes('vietnamnet.vn') && routeRes.data!.servers.some(server =>
        server.apiHost === 'vietnamnet.vn' && server.tools.some(t => t.name === 'search_articles'))) {
    picked = picked.map(host => host === 'en.wikipedia.org' ? 'vietnamnet.vn' : host);
  }
  // Career guidance can rank course catalogs and job boards ahead of article search.
  if (tuned && picked.length === 3 &&
      intent.location_needed === false && intent.resultKind === 'article' &&
      (intent.intent === 'career_guidance' || intent.intent === 'career_advice')) {
    const articles = routeRes.data!.servers.find(server =>
      server.tools.some(tool => tool.name === 'search_articles'));
    if (articles && !picked.includes(articles.apiHost)) picked[2] = articles.apiHost;
  }
  // For medical information without a location, reserve the second place-search
  // slot for article search when the route offers it.
  if (tuned && intent.location_needed === false &&
      intent.labels.includes('medical-information')) {
    const places = picked.filter(host =>
      host === 'photon.komoot.io' || host === 'nominatim.openstreetmap.org');
    if (places.length === 2) {
      const articles = routeRes.data!.servers.find(server =>
        !picked.includes(server.apiHost) && server.tools.some(t => t.name === 'search_articles'));
      if (articles) picked[picked.indexOf(places[1])] = articles.apiHost;
    }
  }
  // Keep search-capable providers when making room for direct app discovery.
  if (tuned && picked.length > 1 &&
      (intent.labels.includes('software-downloads') ||
       /(?:^|_)app_(?:search|recommendation)$/.test(intent.intent ?? ''))) {
    const servers = routeRes.data!.servers;
    const catalog = servers.find(s => s.tools.some(t => t.name === 'search_apps'));
    if (catalog && !picked.includes(catalog.apiHost)) {
      for (let i = picked.length - 1; i > 0; i--) {
        const server = servers.find(s => s.apiHost === picked[i]);
        if (server?.tools.some(t => t.name.startsWith('search_'))) continue;
        picked[i] = catalog.apiHost;
        break;
      }
    }
  }
  // Preserve the existing priority slots, then fill the wider selection
  // from distinct ranked candidates. Explicit selections and replays are exact.
  if (!recordedSelection && !explicitSites.length && siteBudget > legacySites) {
    picked = [...new Set([...picked, ...rankedHosts.slice(legacySites)])].slice(0, siteBudget);
  }
  const location = intent.location_needed ? s.location : undefined;
  const livePhoton = createPhotonLookup(API, async () => token);
  const placeLookups = new Map<string, ReturnType<PhotonLookup>>();
  const photon: PhotonLookup = (path, parameters, signal) => {
    const key = '/photon/' + path;
    const lookupKey = JSON.stringify([key, parameters]);
    const pending = placeLookups.get(lookupKey);
    if (pending) return pending;
    const lookup = async () => {
      const captured = refreshIndex < 0 || replayFile ? planFixture?.read(key, parameters) : undefined;
      if (captured !== undefined) return captured as Awaited<ReturnType<PhotonLookup>>;
      if (replayFile) return null;
      const places = await livePhoton(path, parameters, signal).catch(() => null);
      if (places) planFixture?.capture(key, parameters, places);
      return places;
    };
    const result = lookup();
    placeLookups.set(lookupKey, result);
    return result;
  };
  const grounded = await groundEventIntent(photon, intent, location);
  if (grounded.where?.kind === 'current' && grounded !== intent && !grounded.where.places.length)
    console.log('    Photon did not resolve the current locality');
  intent = grounded;
  // As the app does: the candidates ranked below the chosen sites, which the
  // server prepares when too few of the chosen ones can serve the request.
  // An explicit site list is exact. `--no-alternates` restores the old runs.
  const alternates = recordedSelection
    ? recordedSelection.alternates
    : explicitSites.length || has('no-alternates')
      ? undefined
      : rankedHosts.filter(host => !picked.includes(host)).slice(0, 24);

  // 3. Prepare.
  const prepRes = await call<PrepareResponse>(token, 'POST', '/prepare', {
    request: s.request,
    intent,
    sites: picked,
    // Replay compares the serialized body, including an explicit empty list.
    ...(alternates && (recordedSelection || alternates.length) ? { alternates } : {}),
    ...(location ? { location } : {}),
  });
  if (
    !check(
      !!prepRes.data,
      `POST /prepare ${picked.join(', ')} (${prepRes.ms} ms)`,
      prepRes.error
    )
  )
    return;
  const prepared = restorePreparedSearch(prepRes.data!, intent, routeRes.data?.servers ?? [], s.request, picked, targetCountry || has('no-country') ? undefined : s.country);
  prepared.form = await withCurrentSearchCity(prepared.form, intent, photon, location);
  planFixture?.commit();
  for (const p of prepared.sites)
    console.log(
      `    • ${p.apiHost}: login=${p.login} tools=[${p.tools.join(', ')}]${p.unsupported ? ` unsupported: ${p.unsupported}` : ''}`
    );
  console.log(
    `    form: ${prepared.form.map(f => `${f.name}:${f.type}${f.required ? '*' : ''}${f.default !== undefined ? `=${JSON.stringify(f.default)}` : ''}`).join(' ') || '(none)'}`
  );
  check(
    prepared.sites.every(p => p.unsupported || p.tools.length > 0),
    'every supported site has tools'
  );
  check(
    new Set(prepared.form.map(f => f.name)).size === prepared.form.length,
    'form field names are unique'
  );
  // Use the same initial values and validation that enable Run in the app.
  rec.unsupported = prepared.sites
    .filter(p => p.unsupported)
    .map(p => p.apiHost);
  const currentLocation =
    // Any request that needs a position and names no place of its own.
    intent.location_needed && intent.where?.kind !== 'place'
      ? location
      : undefined;
  let draft = preparedDraft(prepared, intent, currentLocation);
  let form = checkForm(prepared.form, draft);
  // The app asks the user for what the request left open. E2E answers as the
  // scenario's user would (lib/e2e-form-fill); `--no-form-fill` leaves it open.
  const open = prepared.form.filter(f => form.errors[f.name] === 'required');
  if (open.length > 0 && !has('no-form-fill')) {
    const placeFields = open.filter(field =>
      ['text', 'select', 'multiselect', 'number'].includes(field.type) && isPlaceField(field)
    );
    const named = placeFields.map(field => [field, scenarioPlace([], intent, field)] as const);
    const needsPlace = named.some(([, value]) => !value);
    const places = needsPlace ? await reversePhoton(photon, s.location) : null;
    const geographic = Object.fromEntries(named.flatMap(([field, provided]) => {
      const value = provided ?? scenarioPlace(places ?? [], intent, field);
      return value ? [[field.name, value]] : [];
    }));
    if (needsPlace && !places?.length) console.log('    Photon returned no place for the simulated position');
    planFixture?.commit();
    const user = {
      intent: intent.intent,
      request: s.request,
      lang,
      country: s.country,
      timeZone: s.timeZone,
      today: now.slice(0, 10),
    };
    const answers = await answerForm(user, open);
    draft = { ...draft, ...answers, ...geographic };
    form = checkForm(prepared.form, draft);
    // What only the person could know (such as their phone model) is
    // still open. The app would wait for them; here the stand-in gives a
    // typical example so the run can go ahead.
    const personal = open.filter(f => form.errors[f.name] === 'required');
    if (personal.length > 0) {
      const examples = await exampleAnswers(user, personal);
      if (Object.keys(examples).length > 0) {
        draft = { ...draft, ...examples };
        form = checkForm(prepared.form, draft);
        rec.formExamples = personal.map(f => f.name).filter(name => !form.errors[name]);
      }
    }
    rec.formFilled = open.map(f => f.name).filter(name => !form.errors[name]);
    if (rec.formFilled.length > 0)
      console.log(`    answered for the user: ${rec.formFilled.map(name => `${name}=${JSON.stringify(draft[name])}`).join(' ')}`);
  }
  rec.formAsks = Object.keys(form.errors);
  check(
    form.valid,
    'the form needs nothing typed before Run',
    rec.formAsks
  );

  // No site tokens in e2e: `required` sites are skipped, like an unsigned user.
  const runnable = prepared.sites.filter(
    p => !p.unsupported && p.login !== 'required'
  );
  rec.signInRequired = prepared.sites
    .filter(p => !p.unsupported && p.login === 'required')
    .map(p => p.apiHost);
  rec.ran = runnable.map(p => p.apiHost);
  if (
    !check(
      runnable.length > 0,
      runnable.length === 0 && rec.signInRequired.length === 0
        ? 'a selected site supports the request'
        : 'a site can run without signing in'
    ) ||
    !form.valid
  )
    return;
  if (through === 'prepare') return;

  // 4. Run.
  const { inputs } = form;
  const run = await streamRun(token, {
    request: s.request,
    intent,
    ...(location ? { location } : {}),
    sites: runnable.map(p => ({ apiHost: p.apiHost, tools: p.tools })),
    inputs,
  }).catch(error => {
    // A dropped API stream leaves the outcome unknown. Let the batch gate
    // retry the scenario instead of publishing a product regression.
    if (record && error instanceof Error &&
        /socket connection was closed|ECONNRESET|ECONNREFUSED|Unable to connect|ConnectionRefused|fetch failed/i.test(error.message)) {
      record.infrastructure = `/runs: ${error.message}`;
    }
    throw error;
  });
  check(run.status === 200, `POST /runs stream (${run.ms} ms)`, run.status);
  if (dump) {
    const { mkdirSync, writeFileSync } = await import('node:fs');
    mkdirSync(dump, { recursive: true });
    writeFileSync(
      `${dump}/${s.id}.json`,
      JSON.stringify({ intent, prepared, inputs, parts: run.parts }, null, 2)
    );
  }
  const byType = (t: string) => run.parts.filter(p => p.type === t);
  const runParts = byType('data-run').map(
    p => p.data as { runId: string; status: string; resultCount?: number }
  );
  const last = runParts.at(-1);
  check(last?.status === 'done', 'run finished', last);
  for (const e of byType('error'))
    check(false, 'stream error part', e.errorText);
  const statuses = new Map<string, SiteStatusData>();
  for (const p of byType('data-site-status')) {
    const d = p.data as SiteStatusData;
    if (d.status === 'failed' && d.message === DATABASE_UNAVAILABLE)
      throw new DatabaseUnavailableError('/runs');
    statuses.set(d.apiHost, d);
  }
  for (const [host, st] of statuses) {
    console.log(
      `    site ${host}: ${st.status}${st.message ? ` (${st.message})` : ''}`
    );
    rec.siteStatus[host] = st.status;
  }
  const calls = byType('data-call').map(
    p =>
      p.data as {
        tool: string;
        status?: string;
        httpStatus?: number;
        apiHost: string;
        arguments?: Record<string, unknown>;
        durationMs?: number;
      }
  );
  const finalCalls = new Map<string, (typeof calls)[number]>();
  byType('data-call').forEach(p =>
    finalCalls.set(
      p.id ?? JSON.stringify(p.data),
      p.data as (typeof calls)[number]
    )
  );
  console.log(
    `    calls: ${[...finalCalls.values()].map(c => `${c.apiHost}/${c.tool}→${c.httpStatus ?? c.status ?? '?'}`).join(', ') || '(none)'}`
  );
  for (const c of finalCalls.values()) {
    // Preserve the distinction between an HTTP response and a failed tool.
    // Store only argument names. Provider values can include private data.
    rec.callDetails.push({
      apiHost: c.apiHost,
      tool: c.tool,
      status: c.status,
      httpStatus: c.httpStatus,
      durationMs: c.durationMs,
      argumentNames: Object.keys(c.arguments ?? {}).sort(),
    });
    const key = String(c.httpStatus ?? c.status ?? '?');
    rec.callStatuses[key] = (rec.callStatuses[key] ?? 0) + 1;
  }
  const results = byType('data-result').map(p => canonicalResult(p.data as ResultItem));
  if (isEventSearch(intent)) {
    const area = intent.where?.places.find(place => place.role === 'area')?.name ??
      (intent.where?.kind === 'place' ? intent.where.places[0]?.name : undefined);
    const venues = new Map<string, Awaited<ReturnType<typeof locateVenue>>>();
    for (const result of results) {
      if (hasResultCoordinates(result)) continue;
      const venue = venueLookup(result, area);
      if (!venue) continue;
      const key = JSON.stringify(venue);
      if (!venues.has(key))
        venues.set(key, await locateVenue(livePhoton, venue, undefined, location).catch(() => null));
      const point = venues.get(key);
      if (point) result.location = point;
    }
    rec.mapPins = location && isNearbyEventSearch(intent)
      ? nearbyEventResults(results, location, nearbyEventRadiusKm(intent)).length
      : results.filter(hasResultCoordinates).length;
    console.log(`    map pins: ${rec.mapPins}/${results.length}`);
  }
  console.log(`    results: ${results.length}`);
  rec.results = results.length;
  if (results.length === 0) {
    const providerFailure = [...statuses.values()].find(
      ({ status, message }) =>
        status === 'failed' &&
        message !== undefined &&
        (isEngineExit(message) ||
          isProviderGatewayFailure(message) ||
          (/^ShapeShyft\b/i.test(message) && isFatalLlmError(message)))
    );
    if (providerFailure) rec.infrastructure = `/runs: ${providerFailure.message}`;
  }
  rec.withPageUrl = results.filter(r => r.pageUrl).length;
  for (const r of results)
    rec.resultSites[r.apiHost] = (rec.resultSites[r.apiHost] ?? 0) + 1;
  rec.sample = results
    .slice(0, 5)
    .map(r => ({ site: r.apiHost, title: r.title, pageUrl: r.pageUrl ?? '' }));
  if (results.length > 0) {
    const written = results.map(
      r =>
        `${r.title ?? ''} ${r.summary ?? ''} ${r.fields.map(f => `${f.label} ${f.value}`).join(' ')}`
    );
    const inLang = written.filter(t => resultInRequestLanguage(t, language));
    rec.usefulResults = inLang.length;
    // A useful answer has its results in the request's language, not just any
    // non-empty result (a foreign-language site is not a useful answer).
    check(
      inLang.length >= Math.ceil(written.length / 2),
      `results are in ${lang}`,
      written.find(t => !resultInRequestLanguage(t, language))?.slice(0, 120)
    );
  }
  for (const r of results.slice(0, 5))
    console.log(
      `      - [${r.apiHost}] ${r.title} | pageUrl=${r.pageUrl || "''"}`
    );
  if (has('judge') && results.length > 0) {
    rec.relevance = await judgeRelevance(s.request, results.map(r => ({
      site: r.apiHost, title: r.title ?? '', summary: r.summary ?? undefined,
    })));
    console.log(`    relevance: ${JSON.stringify(rec.relevance)}`);
  }

  // Page URLs: '' or on the result site's own domain.
  const contexts = new Map<string, SiteContext | undefined>();
  for (const host of new Set(results.map(r => r.apiHost))) {
    const ctx = await call<SiteContext>(
      token,
      'GET',
      `/sites/${encodeURIComponent(host)}/context`
    );
    contexts.set(host, ctx.data);
  }
  const offSite = results.filter(r => {
    if (!r.pageUrl) return false;
    const h = hostOf(r.pageUrl);
    const origins =
      (
        contexts.get(r.apiHost)?.manifest as
          { siteOrigins?: string[] } | undefined
      )?.siteOrigins ?? [];
    const hosts = origins.map(o => hostOf(o)).filter(Boolean) as string[];
    return (
      !h ||
      (hosts.length > 0 && !hosts.some(x => h === x || h.endsWith(`.${x}`)))
    );
  });
  check(
    offSite.length === 0,
    "page URLs are on the site's own domain",
    offSite.map(r => r.pageUrl)
  );
  // A failing link may be outside the five-item sample. Keep its position
  // and origin without logging credentials, paths or query parameters.
  results.forEach((r, resultIndex) => {
    if (!r.pageUrl || r.pageUrl.startsWith('https://')) return;
    let origin = 'invalid';
    try {
      origin = new URL(r.pageUrl).origin;
    } catch {
      // Malformed URLs must still fail validation.
    }
    (rec.insecurePages ??= []).push({
      site: r.apiHost,
      resultIndex,
      origin,
      // Host-level calls are only candidates. A result ref identifies its operation.
      sourceTool: r.source?.tool || undefined,
      tools: [...new Set(rec.callDetails.filter(c => c.apiHost === r.apiHost).map(c => c.tool))],
    });
  });
  check(!rec.insecurePages?.length, 'page URLs are https', rec.insecurePages);
  const withUrl = results.filter(r => r.pageUrl).length;
  console.log(`    page URLs: ${withUrl}/${results.length}`);

  const best = byType('data-best')
    .map(p => p.data as { resultId: string; reason: string })
    .at(-1);
  if (intent.selection !== 'all' && results.length > 0) {
    check(!!best, 'a best result is picked', best);
    if (best)
      check(
        results.some(r => r.id === best.resultId),
        'best id is one of the results'
      );
  }

  // 5. History.
  if (last?.runId) {
    const detail = await call<RunDetail>(token, 'GET', `/runs/${last.runId}`);
    check(!!detail.data, 'GET /runs/:id', detail.error);
    if (detail.data) {
      check(
        detail.data.results.length === results.length,
        'history has every result',
        `${detail.data.results.length}/${results.length}`
      );
      if (best)
        check(
          detail.data.best?.resultId === best.resultId,
          'history keeps the best pick'
        );
    }
  }
}

const adHoc = flag('request');
const scenarios: Scenario[] = adHoc
  ? [
      {
        id: 'ad-hoc',
        lang: requestedLang ?? 'en',
        request: adHoc,
        country: flag('country') ?? 'US',
        timeZone: flag('tz') ?? 'America/Los_Angeles',
        location: {
          latitude: Number(flag('lat') ?? 37.7749),
          longitude: Number(flag('lng') ?? -122.4194),
        },
      },
    ]
  : SCENARIOS.filter(
      x =>
        (!exactId || x.id === exactId) &&
        (!only || x.category === only || x.id.includes(only))
    );
if (scenarios.length === 0) {
  console.error('No scenarios match the requested filters.');
  process.exit(2);
}

const token = replayFile ? '' : await idToken();
if (!replayFile) {
  // The API may be restarting between scenarios.
  let health = false;
  for (let attempt = 0; attempt < 30 && !health; attempt++) {
    if (attempt > 0) await sleep(2_000);
    health = await fetch(`${API.replace(/\/api\/v1$/, '')}/health`)
      .then(async r => {
        if (!r.ok && isDatabaseUnavailableResponse(await r.json().catch(() => null))) {
          console.error('Raidr database unavailable. Stopping E2E.');
          process.exit(4);
        }
        return r.ok;
      })
      .catch(() => false);
  }
  if (!health) {
    console.error(`API not reachable at ${API}`);
    process.exit(1);
  }
  console.log(`API ${API}`);
}
let infrastructureFailure = false;
let databaseUnavailable = false;
for (const s of scenarios) {
  const started = Date.now();
  try {
    await runScenario(token, s);
  } catch (error) {
    if (error instanceof DatabaseUnavailableError) {
      databaseUnavailable = true;
      if (record) Object.assign(record, {
        infrastructure: error.message,
        infrastructureCode: DATABASE_UNAVAILABLE,
      });
    }
    check(
      false,
      `${s.id} threw`,
      error instanceof Error ? error.message : String(error)
    );
  }
  if (record) {
    record.ms = Date.now() - started;
    const b =
      partial && !record.infrastructure
        ? {
            stage: 'partial',
            detail: `through ${through}: ${record.failedChecks.length ? record.failedChecks.join(', ') : 'checks passed'}`,
          }
        : brokeAt(record);
    if (record.infrastructure) infrastructureFailure = true;
    record.stage = b.stage;
    record.stageDetail = b.detail;
    // One-glance triage: the line that says *why* a run produced nothing.
    console.log(
      `  ${b.stage === 'done' ? '→' : '⚠'} outcome: ${b.stage} — ${b.detail}`
    );
    if (reportFile) {
      mkdirSync(dirname(reportFile), { recursive: true });
      writeFileSync(reportFile, JSON.stringify(record, null, 2));
    }
  }
  if (databaseUnavailable) break;
}
console.log(
  `\n${failures === 0 ? 'All checks passed' : `${failures} check(s) failed`}`
);
process.exit(databaseUnavailable ? 4 : infrastructureFailure ? 3 : failures === 0 ? 0 : 1);
