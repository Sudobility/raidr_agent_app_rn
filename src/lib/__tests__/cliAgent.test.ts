/**
 * Tests the CLI agent-step caller: it parses a decision from Claude Code's JSON
 * envelope and from Codex's JSONL `agent_message` event, invokes codex with
 * `--skip-git-repo-check`, surfaces a codex failure event (e.g. a usage limit),
 * maps an auth failure to "log in in Terminal", and reports when no CLI/bridge
 * is available.
 */

import {
  createCliAgentStepCaller,
  decisionTextFromStdout,
  extractJsonObject,
  CliNotLoggedInError,
  CliUnavailableError,
} from '../cliAgent';
import type {
  CliAgentBridge,
  CliRunResult,
} from '@/native/cliAgent';
import type { AgentPromptInput } from '../agentEngine/types';

const INPUT: AgentPromptInput = {
  goal: 'g',
  tools: [{ name: 't', description: 'd', inputSchema: {}, kind: 'read' }],
  memoryDigest: '',
  observations: [],
};

function bridge(result: CliRunResult): CliAgentBridge & { run: jest.Mock } {
  const run = jest.fn(async () => result);
  return { isAvailable: async () => true, run };
}

const DECISION = JSON.stringify({
  thought: 'looked',
  action: { tool: 't', args: { x: 1 } },
  done: false,
});

/** A codex `exec --json` stream (JSONL) whose agent_message carries `answer`. */
const codexStream = (answer: string) =>
  [
    JSON.stringify({ type: 'thread.started', thread_id: 't1' }),
    JSON.stringify({ type: 'turn.started' }),
    JSON.stringify({
      type: 'item.completed',
      item: { type: 'agent_message', text: answer },
    }),
    JSON.stringify({ type: 'turn.completed' }),
  ].join('\n');

describe('extractJsonObject', () => {
  it('returns the first balanced object, ignoring braces in strings', () => {
    expect(extractJsonObject('noise {"a": "}{"} tail')).toBe('{"a": "}{"}');
    expect(extractJsonObject('none here')).toBeNull();
  });
});

describe('decisionTextFromStdout', () => {
  it('unwraps claude --output-format json', () => {
    const stdout = JSON.stringify({ result: `here: ${DECISION}` });
    expect(decisionTextFromStdout('claude', stdout)).toBe(DECISION);
  });
  it('reads the codex JSONL agent_message, not the first lifecycle event', () => {
    // The first JSON object in the stream is `thread.started`; the decision is
    // in the agent_message text.
    expect(decisionTextFromStdout('codex', codexStream(`here: ${DECISION}`))).toBe(
      DECISION
    );
  });
  it('returns null for a codex stream with no agent_message', () => {
    const stdout = [
      JSON.stringify({ type: 'thread.started', thread_id: 't1' }),
      JSON.stringify({ type: 'turn.failed', error: { message: 'boom' } }),
    ].join('\n');
    expect(decisionTextFromStdout('codex', stdout)).toBeNull();
  });
});

describe('createCliAgentStepCaller', () => {
  it('parses a claude decision', async () => {
    const b = bridge({
      stdout: JSON.stringify({ result: DECISION }),
      stderr: '',
      exitCode: 0,
    });
    const caller = createCliAgentStepCaller({ kind: 'claude', getBridge: () => b });
    const out = await caller.decide(INPUT);
    expect(out).toEqual({
      thought: 'looked',
      action: { tool: 't', args: { x: 1 } },
      done: false,
    });
    // Claude is invoked with the JSON output format on stdin.
    expect(b.run).toHaveBeenCalledWith(
      'claude',
      ['-p', '--output-format', 'json'],
      expect.stringContaining('GOAL: g'),
      expect.any(Number)
    );
  });

  it('parses a codex decision and invokes it with --skip-git-repo-check', async () => {
    const b = bridge({ stdout: codexStream(DECISION), stderr: '', exitCode: 0 });
    const caller = createCliAgentStepCaller({ kind: 'codex', getBridge: () => b });
    const out = await caller.decide(INPUT);
    expect(out.action).toEqual({ tool: 't', args: { x: 1 } });
    // codex reads the prompt from stdin (no `-`) and needs the trust-check skip.
    expect(b.run).toHaveBeenCalledWith(
      'codex',
      ['exec', '--json', '--skip-git-repo-check'],
      expect.stringContaining('GOAL: g'),
      expect.any(Number)
    );
  });

  it('surfaces a codex failure event (e.g. a usage limit) over "no decision"', async () => {
    const stdout = [
      JSON.stringify({ type: 'thread.started', thread_id: 't1' }),
      JSON.stringify({ type: 'error', message: "You've hit your usage limit." }),
      JSON.stringify({
        type: 'turn.failed',
        error: { message: "You've hit your usage limit." },
      }),
    ].join('\n');
    const b = bridge({ stdout, stderr: '', exitCode: 0 });
    const caller = createCliAgentStepCaller({ kind: 'codex', getBridge: () => b });
    await expect(caller.decide(INPUT)).rejects.toThrow(/usage limit/);
  });

  it('maps an auth failure to CliNotLoggedInError', async () => {
    const b = bridge({
      stdout: '',
      stderr: 'Error: not logged in. Run `claude` to authenticate.',
      exitCode: 1,
    });
    const caller = createCliAgentStepCaller({ kind: 'claude', getBridge: () => b });
    await expect(caller.decide(INPUT)).rejects.toBeInstanceOf(
      CliNotLoggedInError
    );
  });

  it('reports when no CLI bridge is available', async () => {
    const caller = createCliAgentStepCaller({
      kind: 'codex',
      getBridge: () => null,
    });
    await expect(caller.decide(INPUT)).rejects.toBeInstanceOf(
      CliUnavailableError
    );
  });

  it('errors clearly on a non-zero exit that is not an auth problem', async () => {
    const b = bridge({ stdout: '', stderr: 'segfault', exitCode: 139 });
    const caller = createCliAgentStepCaller({ kind: 'codex', getBridge: () => b });
    await expect(caller.decide(INPUT)).rejects.toThrow(/139/);
  });
});
