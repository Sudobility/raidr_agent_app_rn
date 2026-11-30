/**
 * T-rn.2 — acceptance gate for the /route feature in the RN app.
 *
 * Exercises the Ask flow exactly as `AskScreen.handleGo` drives it: a typed
 * request → `understandIntent` (for the intent) + `POST /route` (for the
 * servers/tools) → the run-flow store. Asserts that the servers the
 * Sites/Prepare screens render are the ones `/route` returned (NOT the old
 * rank-sites path), that the full routed bundle is kept for auth, and that a
 * server whose auth is not `satisfied` surfaces its login domain + hint.
 *
 * Credential paths: the RN retrieval pipeline is cloud-only — the in-app local
 * retrieval path was removed (the local CLI engines drive the autonomous loop,
 * not this structured flow), so this covers the cloud path, which is the only
 * retrieval path the app has. The device→client contract is mocked so the test
 * runs without a live backend.
 */
// runTransport (pulled in by agentFlow) imports react-native-fetch-api, an
// ESM-only module Jest can't transform; the Ask flow only needs the routing path.
jest.mock('react-native-fetch-api', () => ({ fetch: jest.fn() }));

import type {
  RaidrAgentClient,
  TokenGetter,
} from '@sudobility/raidr_agent_client';
import type {
  AgentIntent,
  AgentRouteResult,
  IntentResponse,
} from '@sudobility/raidr_agent_types';
import type { BaseResponse } from '@sudobility/types';
import {
  routeRequest,
  routedServersToCandidates,
  understandRequest,
} from './agentFlow';
import { useRunFlowStore } from '../stores/runFlowStore';

const ok = <T>(data: T): BaseResponse<T> => ({
  success: true,
  data,
  timestamp: new Date().toISOString(),
});

const intent = {
  selection: 'all',
  resultKind: 'list',
  location_needed: false,
  query: 'search for songs',
} as unknown as AgentIntent;

const bundle: AgentRouteResult = {
  request: 'search for songs',
  servers: [
    {
      apiHost: 'api.suno.com',
      title: 'Suno',
      description: 'Make and find songs',
      labels: ['music'],
      authStyle: 'bearer',
      satisfied: false,
      loginDomain: 'suno.com',
      authHint: 'Copy the bearer token after signing in',
      tools: [
        {
          name: 'search_songs',
          description: 'Search songs',
          reason: 'ranked',
          score: 0.8,
        },
        { name: 'login', description: 'Sign in', reason: 'dependency' },
      ],
    },
    {
      apiHost: 'api.open.com',
      title: 'Open',
      description: 'Public listings',
      labels: ['music'],
      authStyle: 'none',
      satisfied: true,
      tools: [{ name: 'list', description: 'List', reason: 'ranked' }],
    },
  ],
};

/** A client whose /intent returns the intent and whose /route returns the bundle. */
function mockClient(): { client: RaidrAgentClient; routeCalls: unknown[] } {
  const routeCalls: unknown[] = [];
  const client = {
    understandIntent: async () =>
      ok<IntentResponse>({
        intent,
        candidates: [],
      } as unknown as IntentResponse),
    route: async (body: unknown) => {
      routeCalls.push(body);
      return ok(bundle);
    },
  } as unknown as RaidrAgentClient;
  return { client, routeCalls };
}

const getToken: TokenGetter = async () => 'tok';

describe('Ask flow routes with /route (T-rn.2 acceptance, cloud path)', () => {
  beforeEach(() => useRunFlowStore.getState().clear());

  it('stores the /route servers as candidates + the routed bundle', async () => {
    const { client, routeCalls } = mockClient();

    // Exactly what AskScreen.handleGo does: understand (intent), then route.
    const { intent: got } = await understandRequest(client, getToken, {
      request: 'search for songs',
    });
    const routed = await routeRequest(client, getToken, {
      request: 'search for songs',
    });
    const candidates = routedServersToCandidates(routed);
    useRunFlowStore
      .getState()
      .setFlow('search for songs', got, candidates, routed, null);

    // /route was asked for this request.
    expect(routeCalls[0]).toEqual({ request: 'search for songs' });

    const state = useRunFlowStore.getState();
    // Sites/Prepare render these — the /route servers, in /route's order.
    expect(state.candidates.map(c => c.apiHost)).toEqual([
      'api.suno.com',
      'api.open.com',
    ]);
    // The site "why" is the top RANKED tool, and tool counts carry over.
    expect(state.candidates[0]!.reason).toBe('Search songs');
    expect(state.candidates[0]!.toolCount).toBe(2);
    // The full bundle is kept for the auth blocks.
    expect(state.routed?.servers).toHaveLength(2);
  });

  it('surfaces the login domain + hint for an unsatisfied auth group', async () => {
    const { client } = mockClient();
    const routed = await routeRequest(client, getToken, {
      request: 'search for songs',
    });
    useRunFlowStore
      .getState()
      .setFlow('search for songs', intent, routedServersToCandidates(routed), routed, null);

    const unsatisfied = (useRunFlowStore.getState().routed?.servers ?? []).filter(
      s => !s.satisfied
    );
    expect(unsatisfied.map(s => s.apiHost)).toEqual(['api.suno.com']);
    expect(unsatisfied[0]!.loginDomain).toBe('suno.com');
    expect(unsatisfied[0]!.authHint).toBeTruthy();
  });
});
