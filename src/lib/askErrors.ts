/**
 * Maps an Ask-flow failure to the i18n key for its headline.
 *
 * The signal is the failed *step*, not the (server-authored, unstable) message:
 * only the `understand` step means the request itself couldn't be parsed, so
 * "rephrase it" (`ask.error`) is right only there. A `route`/`prepare` failure
 * is a service/availability problem — e.g. the backend's routing/embedding
 * service being down — which the user should simply retry (`ask.errorRouting`),
 * never rephrase. Anything that isn't a tagged {@link AgentFlowError} (a network
 * drop, an auth precondition) gets a generic retry (`ask.errorGeneric`).
 */
import { AgentFlowError } from './agentFlow';

export function askErrorKey(error: Error | null | undefined): string {
  if (error instanceof AgentFlowError) {
    return error.step === 'understand' ? 'ask.error' : 'ask.errorRouting';
  }
  return 'ask.errorGeneric';
}
