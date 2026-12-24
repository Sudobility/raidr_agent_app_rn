/**
 * Run one turn of the general multi-site assistant on-device.
 *
 * Per message: understand the request to pick candidate sites, load the top
 * few sites' tools into one namespaced toolset, then drive the agentic loop
 * ({@link runAgentTask}) across them. Each model decision is routed by
 * {@link resolveAgentStepCaller} (the raidr cloud server key, or a local Claude
 * Code / Codex CLI — no user key); site calls use each site's Keychain token,
 * and the session keeps persistent memory. Prior context is folded in via
 * compaction so the prompt stays bounded.
 */

import type {
  RaidrAgentClient,
  TokenGetter,
} from '@sudobility/raidr_agent_client';
import { intentConnector } from './intentConnector';
import { createSiteSource } from './siteCatalog';
import { understandWithProviders, methodOf } from './intentSources';
import { getDeviceContext } from './deviceContext';
import { createAgentMemory } from './agentMemory';
import { resolveAgentStepCaller } from './agentCaller';
import { runAgentTask } from './agentEngine/loop';
import {
  buildMultiSiteToolset,
  createMultiSiteExecutor,
  siteSlug,
  type SiteAuth,
  type SiteToolset,
} from './agentEngine/multiSite';
import type { AgentEvent, RunAgentTaskResult } from './agentEngine/types';

/** Most sites one assistant turn pulls tools from (keeps the toolset bounded). */
const MAX_ASSISTANT_SITES = 4;

export interface AssistantTurnOptions {
  /** Prior compacted conversation context. */
  context?: string;
  /** Persistent memory namespace (the session id). */
  memoryId: string;
  onEvent?: (event: AgentEvent) => void;
  signal?: AbortSignal;
}

export interface AssistantTurnResult extends RunAgentTaskResult {
  /** The apiHosts whose tools were available this turn. */
  sites: string[];
}

export async function runAssistantTurn(
  client: RaidrAgentClient,
  getToken: TokenGetter,
  message: string,
  options: AssistantTurnOptions
): Promise<AssistantTurnResult> {
  // Pick candidate sites for this message.
  const understood = await understandWithProviders(client, getToken, {
    request: message,
    ...getDeviceContext(),
  });
  const apiHosts = Array.from(
    new Set(understood.candidates.map(c => c.apiHost))
  );

  const catalog = createSiteSource(client, getToken);
  const sites: SiteToolset[] = [];
  const auth: SiteAuth[] = [];
  for (const apiHost of apiHosts) {
    if (sites.length === MAX_ASSISTANT_SITES) break;
    try {
      const context = await catalog.context(apiHost);
      const slug = siteSlug(apiHost);
      sites.push({
        slug,
        apiHost,
        manifest: context.manifest,
        readOnly: methodOf(context) !== 'site_api',
      });
      auth.push({ slug, apiHost });
    } catch {
      // A site whose manifest can't load is simply left out of this turn.
    }
  }

  const tools = buildMultiSiteToolset(sites);
  const connector = intentConnector(client, getToken, catalog, options.signal);
  const executor = createMultiSiteExecutor(connector, auth);

  try {
    const caller = resolveAgentStepCaller(client, getToken, {
      ...(options.signal ? { signal: options.signal } : {}),
    });
    const result = await runAgentTask({
      goal: message,
      tools,
      caller,
      executor,
      memory: createAgentMemory(options.memoryId),
      ...(options.context ? { context: options.context } : {}),
      ...(options.onEvent ? { onEvent: options.onEvent } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
    });
    return { ...result, sites: sites.map(s => s.apiHost) };
  } finally {
    await executor.close();
  }
}
