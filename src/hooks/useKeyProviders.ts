/**
 * Catalog APIs that need the user's own API key (`GET /key-providers`). The
 * list is built on the server from each manifest's auth, so the API Keys
 * screen offers a key field per provider with no hard-coded list: a newly
 * indexed key-based API shows up here automatically.
 */

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { KeyProvider } from '@sudobility/raidr_agent_types';
import { useAgentClient } from '@/hooks/useAgentClient';
import { useAuth } from '@/context/AuthContext';
import { connectedHosts, indexByHost } from '@/lib/keyProviders';

export interface KeyProviders {
  providers: KeyProvider[];
  /** The provider for an API host, or undefined if it is not a known key API. */
  byHost: (apiHost: string) => KeyProvider | undefined;
  /** Wait for any in-flight catalog load on the first request after launch. */
  connected: (hosts: string[]) => Promise<string[]>;
  isLoading: boolean;
  isError: boolean;
}

export function useKeyProviders(): KeyProviders {
  const client = useAgentClient();
  const { getToken } = useAuth();
  const result = useQuery({
    queryKey: ['key-providers'],
    queryFn: async (): Promise<KeyProvider[]> => {
      const response = await client.listKeyProviders((await getToken()) ?? '');
      if (!response.success || !response.data) {
        throw new Error(response.error || 'Could not load API providers');
      }
      return response.data;
    },
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
  const providers = useMemo(() => result.data ?? [], [result.data]);
  const byHost = useMemo(() => indexByHost(providers), [providers]);
  const connected = async (hosts: string[]) => {
    if (!hosts.length) return [];
    const catalog =
      result.data ?? (await result.refetch({ cancelRefetch: false })).data;
    return connectedHosts(catalog ?? [], hosts);
  };
  return {
    providers,
    byHost,
    connected,
    isLoading: result.isLoading,
    isError: result.isError,
  };
}
