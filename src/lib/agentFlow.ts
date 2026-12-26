/**
 * The agent (one-shot retrieval) flow's calls to raidr_agent_api. The
 * understand → prepare → run pipeline always runs in the cloud (the raidr
 * engine): the in-app own-key path was removed, and the local CLI engines
 * (Claude Code / Codex) power the autonomous + long-lasting agent loop, not the
 * structured retrieval pipeline.
 *
 * Every raidr_agent_client call of the flow is made here, so a change in the
 * client's API touches this file only.
 */

import { instructionIntent } from './discoverySettings';
import { craftIntent } from './craftIntent';
import { historyRange } from './historyRange';
import { requestLanguage } from './requestLanguage';
import { withinLabelLimit } from './intentLimits';
import { groundEventIntent } from './eventLocation';
import { agentPhoton } from './photon';
import type {
  RaidrAgentClient,
  TokenGetter,
} from '@sudobility/raidr_agent_client';
import type {
  AgentIntent,
  AgentRouteRequest,
  AgentRouteResult,
  CandidateSite,
  IntentRequest,
  IntentResponse,
  PrepareRequest,
  PrepareResponse,
  RunRequest,
} from '@sudobility/raidr_agent_types';
import type { BaseResponse } from '@sudobility/types';
import { startRun, type RunCallbacks, type RunHandle } from './runTransport';

/** Which pipeline step a {@link AgentFlowError} came from. */
export type AgentFlowStep = 'understand' | 'route' | 'prepare';

/**
 * A failure returned by one of the agent-flow steps, tagged with the step it
 * came from. The step — not the (server-authored, unstable) message — is what
 * the UI branches on: only `understand` means the request itself couldn't be
 * parsed (so "rephrase" is the right advice); `route`/`prepare` failures are
 * service/availability problems where the user should just retry. The raw
 * server message is preserved verbatim (so `.rejects.toThrow(serverError)` and
 * the error-detail line keep working).
 */
export class AgentFlowError extends Error {
  constructor(
    message: string,
    readonly step: AgentFlowStep
  ) {
    super(message);
    this.name = 'AgentFlowError';
  }
}

function unwrap<T>(
  response: BaseResponse<T>,
  what: string,
  step: AgentFlowStep
): T {
  if (!response.success || response.data == null) {
    throw new AgentFlowError(response.error || `${what} failed`, step);
  }
  return response.data as T;
}

async function requiredToken(getToken: TokenGetter): Promise<string> {
  const token = await getToken();
  if (!token) {
    throw new Error('Sign in first');
  }
  return token;
}

/** Ask step: the intent and the ranked candidate sites (`POST /intent`). */
export async function understandRequest(
  client: RaidrAgentClient,
  getToken: TokenGetter,
  body: IntentRequest & { connectedProviders?: string[] }
): Promise<IntentResponse & { targetCountry?: string }> {
  const response = unwrap(
    await client.understandIntent(body, await requiredToken(getToken)),
    'Understanding the request',
    'understand'
  );
  const intent = requestLanguage(historyRange(instructionIntent(craftIntent(response.intent, body.request), body.request), body.request), body.request, body.locale);
  // The rules above add labels; the server takes six (lib/intentLimits).
  return { ...response, intent: withinLabelLimit(intent, response.intent?.labels) };
}

/**
 * Ask step (routing): one call that picks the API manifests/tools for the typed
 * request (`POST /route`), each server flagged with whether the user can already
 * use it and where to sign in. Replaces the understand+rank front half; its
 * servers feed the Sites screen and its tools feed Prepare.
 */
export async function routeRequest(
  client: RaidrAgentClient,
  getToken: TokenGetter,
  body: AgentRouteRequest & {
    connectedProviders?: string[];
    intent?: AgentIntent;
    targetCountry?: string;
  }
): Promise<AgentRouteResult> {
  return unwrap(
    await client.route(body, await requiredToken(getToken)),
    'Routing the request',
    'route'
  );
}

/**
 * Map a `/route` bundle onto the `CandidateSite[]` the Sites/Prepare screens
 * consume. The full {@link AgentRouteResult} is kept in the run-flow store for
 * the auth blocks (sign-in domains); this is just the chosen set. Mirrors
 * `routeSites` in `@sudobility/raidr_agent_lib`.
 */
export function routedServersToCandidates(
  result: AgentRouteResult
): CandidateSite[] {
  return result.servers.map(server => {
    const top =
      server.tools.find(t => t.reason === 'ranked') ?? server.tools[0];
    const candidate: CandidateSite = {
      ...('executionMethod' in server
        ? { executionMethod: server.executionMethod }
        : {}),
      apiHost: server.apiHost,
      title: server.title,
      description: server.description,
      labels: server.labels,
      siteOrigins: [],
      toolCount: server.tools.length,
      authStyle: server.authStyle,
    };
    if (top) candidate.reason = (top.description || top.name).slice(0, 160);
    return candidate;
  });
}

/** Prepare step: per-site plans and the merged form (`POST /prepare`). */
export async function prepareRequest(
  client: RaidrAgentClient,
  getToken: TokenGetter,
  body: PrepareRequest
): Promise<PrepareResponse> {
  return unwrap(
    await client.prepare(body, await requiredToken(getToken)),
    'Preparing the sites',
    'prepare'
  );
}

/** Run step: stream the run (`POST /runs`). */
export async function startAgentRun(
  client: RaidrAgentClient,
  getToken: TokenGetter,
  runRequest: RunRequest,
  callbacks: RunCallbacks
): Promise<RunHandle> {
  const intent = await groundEventIntent(agentPhoton(client, getToken), runRequest.intent, runRequest.location);
  return startRun(client, getToken, { ...runRequest, intent }, callbacks);
}
