import { agentPhoton } from '@/lib/photon';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ResultItem } from '@sudobility/raidr_agent_types';
import { useApi } from '@/context/ApiContext';
import { useAuth } from '@/context/AuthContext';
import { useAgentClient } from './useAgentClient';
import { locateVenue, venueLookup, type VenueLookup } from '@/lib/eventLocation';
import { hasResultCoordinates } from '@/lib/resultLocation';
import type { Coordinates } from '@/stores/runFlowStore';

const CONCURRENT_LOOKUPS = 3;

export function useEventLocations(
  items: ResultItem[],
  enabled: boolean,
  area?: string,
  near?: Coordinates | null
): { items: ResultItem[]; locating: boolean } {
  const client = useAgentClient();
  const { getToken } = useAuth();
  const { baseUrl, userId } = useApi();
  const biasLat = near?.latitude.toFixed(2);
  const biasLon = near?.longitude.toFixed(2);
  const { byId, unique } = useMemo(() => {
    const lookupKeys = new Map<string, string>();
    const venues = new Map<string, VenueLookup>();
    if (enabled) {
      for (const item of items) {
        if (hasResultCoordinates(item)) continue;
        const venue = venueLookup(item, area);
        if (!venue) continue;
        const key = JSON.stringify(venue);
        lookupKeys.set(item.id, key);
        venues.set(key, venue);
      }
    }
    return { byId: lookupKeys, unique: venues };
  }, [area, enabled, items]);
  const lookup = useQuery({
    queryKey: ['event-venues', baseUrl, userId, biasLat, biasLon, [...unique.keys()].sort()],
    enabled: enabled && !!userId && unique.size > 0,
    staleTime: 10 * 60 * 1000,
    retry: false,
    queryFn: async ({ signal }) => {
      const requests = [...unique];
      const points: Record<string, Coordinates> = {};
      for (let i = 0; i < requests.length && !signal.aborted; i += CONCURRENT_LOOKUPS) {
        await Promise.all(requests.slice(i, i + CONCURRENT_LOOKUPS).map(async ([key, venue]) => {
          const point = await locateVenue(agentPhoton(client, getToken), venue, signal, near).catch(() => null);
          if (point) points[key] = point;
        }));
      }
      return points;
    },
  });

  const located = useMemo(() => {
    const points = lookup.data;
    if (!points) return items;
    return items.map(item => {
      const key = byId.get(item.id);
      const point = key ? points?.[key] : undefined;
      return point ? { ...item, location: point } : item;
    });
  }, [byId, items, lookup.data]);

  return { items: located, locating: lookup.isLoading };
}
