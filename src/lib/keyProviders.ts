/**
 * Pure helpers over the catalog's key-provider list (from `GET /key-providers`,
 * see {@link ../hooks/useKeyProviders}). No React, so it is cheap to test.
 */
import type { KeyProvider } from '@sudobility/raidr_agent_types';

/** A case-insensitive host → provider lookup over a provider list. */
export function indexByHost(
  providers: readonly KeyProvider[]
): (apiHost: string) => KeyProvider | undefined {
  const map = new Map(providers.map(p => [p.apiHost.toLowerCase(), p]));
  return (apiHost: string) => map.get(apiHost.trim().toLowerCase());
}
