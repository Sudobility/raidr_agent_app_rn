/**
 * The Ask error headline is chosen by the failed step, so a routing/embedding
 * outage reads as "try again" rather than the misleading "rephrase it".
 */
// agentFlow (via AgentFlowError) pulls in runTransport → react-native-fetch-api,
// an ESM-only module Jest can't transform; this logic needs none of it.
jest.mock('react-native-fetch-api', () => ({ fetch: jest.fn() }));

import { askErrorKey } from './askErrors';
import { AgentFlowError } from './agentFlow';

describe('askErrorKey', () => {
  it('asks the user to rephrase only when understanding the request failed', () => {
    expect(askErrorKey(new AgentFlowError('bad intent', 'understand'))).toBe(
      'ask.error'
    );
  });

  it('treats a routing outage as a retry, not a rephrase', () => {
    const outage = new AgentFlowError(
      'raidr /route: Routing is temporarily unavailable (embedding service)',
      'route'
    );
    expect(askErrorKey(outage)).toBe('ask.errorRouting');
  });

  it('treats a prepare failure as a retry too', () => {
    expect(askErrorKey(new AgentFlowError('prep failed', 'prepare'))).toBe(
      'ask.errorRouting'
    );
  });

  it('falls back to a generic retry for untyped errors', () => {
    expect(askErrorKey(new Error('Network request failed'))).toBe(
      'ask.errorGeneric'
    );
    expect(askErrorKey(null)).toBe('ask.errorGeneric');
  });
});
