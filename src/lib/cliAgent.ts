/**
 * The agentic model step — CLI route (a local Claude Code / Codex install).
 *
 * Builds the same decision prompt the on-device caller uses, runs it through
 * the chosen CLI via the native bridge, and parses one `{thought, action, done,
 * respond}` decision out of the CLI's output. No API key and no server: the
 * CLI uses whatever the user logged into in Terminal.
 *
 * Failure handling, per the product decision:
 * - CLI/bridge not present (mobile, not installed) → {@link CliUnavailableError}.
 * - CLI runs but isn't authenticated → {@link CliNotLoggedInError} ("log in in
 *   Terminal"); the app does not build an in-app login.
 */

import { buildPrompt, coerce, SYSTEM_PROMPT } from './agentEngine/caller';
import type { AgentStepCaller } from './agentEngine/types';
import {
  getCliAgentBridge,
  type CliAgentBridge,
  type CliAgentKind,
} from '@/native/cliAgent';

const CLI_TIMEOUT_MS = 120_000;

export class CliUnavailableError extends Error {
  constructor(kind: CliAgentKind) {
    super(
      `${kind === 'claude' ? 'Claude Code' : 'Codex'} is not available on this device.`
    );
    this.name = 'CliUnavailableError';
  }
}

export class CliNotLoggedInError extends Error {
  constructor(kind: CliAgentKind) {
    const cmd = kind === 'claude' ? 'claude' : 'codex';
    super(`Open Terminal and run \`${cmd}\` to log in, then try again.`);
    this.name = 'CliNotLoggedInError';
  }
}

/** Reads like "not authenticated" in the CLI's output. */
function looksLikeAuthError(text: string): boolean {
  return /not logged in|log ?in|sign ?in|authenticat|unauthori[sz]ed|API[_ ]?key|credential|401/i.test(
    text
  );
}

/** The CLI invocation (args) per agent. Both read the prompt from stdin. */
function invocation(kind: CliAgentKind): { args: string[] } {
  if (kind === 'claude') {
    // `-p` prints one headless answer; the JSON envelope carries it in `result`.
    return { args: ['-p', '--output-format', 'json'] };
  }
  // Codex reads the prompt from stdin when no PROMPT arg is given (a `-` would
  // be taken as the literal prompt, not a stdin marker). `--json` streams JSONL
  // events. `--skip-git-repo-check` is required because the app's working
  // directory is not a trusted git repo, and codex otherwise refuses to run
  // ("Not inside a trusted directory…") before the model is ever called.
  return { args: ['exec', '--json', '--skip-git-repo-check'] };
}

/** The first balanced top-level `{...}` object in `text`, or null. */
export function extractJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start < 0) {
    return null;
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

/**
 * Codex `exec --json` streams one JSON object per line (JSONL): thread/turn
 * lifecycle events, then — on success — an `item.completed` event whose
 * `item.type` is `agent_message`, carrying the model's answer in `item.text`.
 * (Older builds named these `item_type` / `assistant_message`.) Returns the
 * text of the LAST such event, or null when the run produced none.
 */
export function codexAgentMessage(stdout: string): string | null {
  let text: string | null = null;
  for (const line of stdout.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) {
      continue;
    }
    let evt: {
      type?: string;
      item?: { type?: string; item_type?: string; text?: unknown };
    };
    try {
      evt = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (evt.type === 'item.completed' && evt.item) {
      const itemType = evt.item.type ?? evt.item.item_type;
      if (
        (itemType === 'agent_message' || itemType === 'assistant_message') &&
        typeof evt.item.text === 'string'
      ) {
        text = evt.item.text;
      }
    }
  }
  return text;
}

/**
 * A codex `error` / `turn.failed` event's message, when the run failed before
 * answering (e.g. a usage limit — codex still exits 0 under `--json`). Lets the
 * caller surface why instead of a bare "no decision". Last such message, or null.
 */
export function codexErrorMessage(stdout: string): string | null {
  let message: string | null = null;
  for (const line of stdout.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) {
      continue;
    }
    let evt: {
      type?: string;
      message?: unknown;
      error?: { message?: unknown };
    };
    try {
      evt = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (evt.type === 'error' && typeof evt.message === 'string') {
      message = evt.message;
    } else if (
      evt.type === 'turn.failed' &&
      typeof evt.error?.message === 'string'
    ) {
      message = evt.error.message;
    }
  }
  return message;
}

/**
 * Pull the model's decision JSON out of the CLI's stdout. Claude Code's
 * `--output-format json` wraps the answer in `{ result: "<text>" }`; Codex
 * streams JSONL events and carries the answer in the final `agent_message`.
 * Either way the decision is the first JSON object inside that answer text.
 */
export function decisionTextFromStdout(
  kind: CliAgentKind,
  stdout: string
): string | null {
  if (kind === 'claude') {
    const envelope = extractJsonObject(stdout);
    if (envelope) {
      try {
        const parsed = JSON.parse(envelope) as { result?: unknown };
        if (typeof parsed.result === 'string') {
          return extractJsonObject(parsed.result);
        }
      } catch {
        // Not the envelope we expected; fall through to a direct scan.
      }
    }
    return extractJsonObject(stdout);
  }
  // Codex: the decision lives in the agent_message text. Scanning the whole
  // stream would wrongly match the first lifecycle event (`thread.started`).
  const message = codexAgentMessage(stdout);
  return message ? extractJsonObject(message) : null;
}

export interface CliAgentCallerOptions {
  kind: CliAgentKind;
  /** Override the bridge (tests); defaults to {@link getCliAgentBridge}. */
  getBridge?: () => CliAgentBridge | null;
  signal?: AbortSignal;
  timeoutMs?: number;
}

/** An {@link AgentStepCaller} backed by a local CLI coding agent. */
export function createCliAgentStepCaller(
  options: CliAgentCallerOptions
): AgentStepCaller {
  const resolveBridge = options.getBridge ?? getCliAgentBridge;
  const { kind } = options;

  return {
    async decide(input) {
      if (options.signal?.aborted) {
        throw new Error('Cancelled');
      }
      const bridge = resolveBridge();
      if (!bridge) {
        throw new CliUnavailableError(kind);
      }

      const prompt = [
        SYSTEM_PROMPT,
        '',
        buildPrompt(input),
        '',
        'Reply with ONLY a JSON object of this shape (no prose, no code fence):',
        '{"thought": string, "action": {"tool": string, "args": object} | null, "done": boolean, "respond"?: string}',
      ].join('\n');

      const { args } = invocation(kind);
      const result = await bridge.run(
        kind,
        args,
        prompt,
        options.timeoutMs ?? CLI_TIMEOUT_MS
      );

      if (result.exitCode !== 0) {
        const detail = `${result.stderr}\n${result.stdout}`.trim();
        if (looksLikeAuthError(detail)) {
          throw new CliNotLoggedInError(kind);
        }
        throw new Error(
          detail
            ? `${kind} exited ${result.exitCode}: ${detail.slice(0, 300)}`
            : `${kind} exited ${result.exitCode}`
        );
      }

      const decisionText = decisionTextFromStdout(kind, result.stdout);
      if (!decisionText) {
        if (looksLikeAuthError(result.stdout + result.stderr)) {
          throw new CliNotLoggedInError(kind);
        }
        // Codex exits 0 even when it fails before answering (e.g. a usage
        // limit); surface that event's message rather than a bare "no decision".
        const codexErr =
          kind === 'codex' ? codexErrorMessage(result.stdout) : null;
        if (codexErr && looksLikeAuthError(codexErr)) {
          throw new CliNotLoggedInError(kind);
        }
        throw new Error(
          codexErr
            ? `${kind}: ${codexErr}`
            : `${kind} did not return a decision`
        );
      }
      try {
        return coerce(JSON.parse(decisionText));
      } catch {
        throw new Error(`${kind} returned an unreadable decision`);
      }
    },
  };
}
