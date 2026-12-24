/**
 * `--judge`: does what a run returned actually answer the request?
 *
 * The suite's checks pass any results in the right language, so three
 * encyclopedia articles pass "how do online auctions work". This asks the
 * local Claude Code CLI to read the request beside the returned results and
 * say how many are a real answer. The verdict is written to the report and
 * never fails a case: scores stay comparable with earlier receipts.
 */
import { execFile } from 'node:child_process';

export interface JudgedResult {
  site: string;
  title: string;
  summary?: string;
}

export interface Relevance {
  /** Whether the results, taken together, answer the request. */
  answers: boolean;
  /** How many of the judged results are relevant to it. */
  relevant: number;
  /** How many results were judged. */
  of: number;
  reason: string;
}

/** Most results shown to the judge. */
export const JUDGED_RESULTS = 8;

export function judgePrompt(request: string, results: JudgedResult[]): string {
  const shown = results.slice(0, JUDGED_RESULTS).map((r, i) =>
    `${i + 1}. [${r.site}] ${r.title}${r.summary ? ` — ${r.summary.slice(0, 240)}` : ''}`);
  return [
    'A user asked an assistant the request below, and the assistant returned the numbered results.',
    'Judge strictly from the user\'s side: a result is relevant only if it is the thing asked for',
    '(the product, place, event, listing or page that answers the question), in the place and for',
    'the constraints named. A general article on the topic does not answer a request for specific',
    'options, prices, places or times.',
    '',
    `Request: ${request}`,
    '',
    'Results:',
    ...shown,
    '',
    'Reply with one line of JSON and nothing else:',
    '{"answers": true|false, "relevant": <count of relevant results>, "reason": "<one short sentence>"}',
  ].join('\n');
}

/** The verdict in a model reply, or null when it holds none. */
export function parseVerdict(text: string, of: number): Relevance | null {
  const match = /\{[^{}]*"answers"[^{}]*\}/.exec(text);
  if (!match) return null;
  try {
    const raw = JSON.parse(match[0]) as Record<string, unknown>;
    if (typeof raw.answers !== 'boolean') return null;
    const relevant = Number(raw.relevant);
    return {
      answers: raw.answers,
      relevant: Number.isFinite(relevant) ? Math.max(0, Math.min(of, Math.round(relevant))) : 0,
      of,
      reason: typeof raw.reason === 'string' ? raw.reason.slice(0, 200) : '',
    };
  } catch {
    return null;
  }
}

/** One prompt to the local Claude Code CLI, on the subscription login (no API key). */
export function askClaude(prompt: string, timeoutMs: number): Promise<string> {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.ANTHROPIC_BASE_URL;
  return new Promise((resolve, reject) => {
    execFile('claude', ['-p', prompt, '--model', 'haiku'],
      { env, timeout: timeoutMs, maxBuffer: 1 << 20 },
      (error, stdout) => (error ? reject(error) : resolve(stdout)));
  });
}

/** The verdict for a run's results, or the reason there is none. */
export async function judgeRelevance(
  request: string,
  results: JudgedResult[],
  ask: (prompt: string, timeoutMs: number) => Promise<string> = askClaude,
  timeoutMs = 60_000
): Promise<Relevance | { error: string }> {
  const of = Math.min(results.length, JUDGED_RESULTS);
  try {
    return parseVerdict(await ask(judgePrompt(request, results), timeoutMs), of)
      ?? { error: 'The judge gave no verdict' };
  } catch (error) {
    return { error: error instanceof Error ? error.message.slice(0, 200) : String(error) };
  }
}
