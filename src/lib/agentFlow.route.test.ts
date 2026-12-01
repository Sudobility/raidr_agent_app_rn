/**
 * Integration of the routing step at the RN layer: a typed request flows through
 * routeRequest → RaidrAgentClient.route → (agent_api → raidr_api) → the ranked
 * bundle the Sites/Prepare screens render. The client is mocked so the test
 * exercises the device→client contract without a live backend.
 */
// runTransport (pulled in by agentFlow) imports react-native-fetch-api, an
// ESM-only module Jest can't transform; this step only needs the routing path.
jest.mock('react-native-fetch-api', () => ({ fetch: jest.fn() }));

import type { RaidrAgentClient } from '@sudobility/raidr_agent_client';
import type { AgentRouteResult } from '@sudobility/raidr_agent_types';
import type { BaseResponse } from '@sudobility/types';
import { routeRequest, AgentFlowError } from './agentFlow';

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
      loginDomain: 'https://suno.com/login',
      authHint: 'Copy the bearer token after signing in',
      tools: [
        { name: 'search_songs', description: 'Search songs', reason: 'ranked', score: 0.8 },
        { name: 'login', description: 'Sign in', reason: 'dependency' },
      ],
    },
  ],
};

function clientReturning(
  response: BaseResponse<AgentRouteResult>
): { client: RaidrAgentClient; calls: Array<[unknown, string]> } {
  const calls: Array<[unknown, string]> = [];
  const client = {
    route: async (body: unknown, token: string) => {
      calls.push([body, token]);
      return response;
    },
  } as unknown as RaidrAgentClient;
  return { client, calls };
}

describe('routeRequest', () => {
  const getToken = async () => 'test-token';

  it('returns the ranked bundle and forwards the request + token', async () => {
    const { client, calls } = clientReturning({ success: true, data: bundle, timestamp: new Date().toISOString() });
    const result = await routeRequest(client, getToken, { request: 'search for songs' });

    expect(result.servers).toHaveLength(1);
    const server = result.servers[0]!;
    expect(server.apiHost).toBe('api.suno.com');
    // Auth is surfaced, not filtered: an unusable server still comes back.
    expect(server.satisfied).toBe(false);
    expect(server.loginDomain).toBe('https://suno.com/login');
    expect(server.tools.map(t => t.name)).toContain('search_songs');
    // Stage-3 dependency came through.
    expect(server.tools.find(t => t.reason === 'dependency')?.name).toBe('login');
    // The request and token reached the client.
    expect(calls[0]![0]).toEqual({ request: 'search for songs' });
    expect(calls[0]![1]).toBe('test-token');
  });

  it('throws when the backend reports failure', async () => {
    const { client } = clientReturning({ success: false, error: 'boom' } as BaseResponse<AgentRouteResult>);
    await expect(
      routeRequest(client, getToken, { request: 'x' })
    ).rejects.toThrow('boom');
  });

  it('tags a routing failure as an AgentFlowError on the route step, verbatim', async () => {
    // The real embedding-outage message the backend surfaces for /route.
    const serverError =
      'raidr /route: Routing is temporarily unavailable (embedding service)';
    const { client } = clientReturning({
      success: false,
      error: serverError,
    } as BaseResponse<AgentRouteResult>);

    const err = await routeRequest(client, getToken, {
      request: 'find me a song',
    }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(AgentFlowError);
    expect((err as AgentFlowError).step).toBe('route');
    // The server message is preserved (powers the error-detail line in the UI).
    expect((err as AgentFlowError).message).toBe(serverError);
  });

  it('falls back to a step-named message when the backend gives none', async () => {
    const { client } = clientReturning({ success: false } as BaseResponse<AgentRouteResult>);
    const err = await routeRequest(client, getToken, { request: 'x' }).catch(
      (e: unknown) => e
    );
    expect(err).toBeInstanceOf(AgentFlowError);
    expect((err as AgentFlowError).message).toBe('Routing the request failed');
  });

  it('requires a signed-in user', async () => {
    const { client } = clientReturning({ success: true, data: bundle, timestamp: new Date().toISOString() });
    await expect(
      routeRequest(client, async () => null, { request: 'x' })
    ).rejects.toThrow('Sign in first');
  });
});
