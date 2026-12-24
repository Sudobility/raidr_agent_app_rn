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

export type GuidedProvider = KeyProvider & {
  freePlan?: boolean;
  categories?: string[];
  pricingUrl?: string;
};

export function visibleProviders(
  providers: GuidedProvider[],
  category: string,
  search: string
) {
  const terms = search.trim().toLowerCase().split(/\s+/);
  return providers.filter(p => {
    if (category === 'other' ? p.freePlan : !p.freePlan) return false;
    if (
      category !== 'free' &&
      category !== 'other' &&
      !p.categories?.includes(category)
    )
      return false;
    const text = [p.title, p.apiHost, p.description, ...(p.categories ?? [])]
      .join(' ')
      .toLowerCase();
    return terms.every(term => text.includes(term));
  });
}

// Only disclose the names of reviewed providers that have a saved key.
export function connectedHosts(providers: GuidedProvider[], saved: string[]) {
  return providers
    .filter(p => p.freePlan && saved.includes(p.apiHost))
    .map(p => p.apiHost)
    .slice(0, 64);
}
