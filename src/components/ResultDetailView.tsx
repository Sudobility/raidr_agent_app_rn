/**
 * The full answer for one result: `@sudobility/raidr_agent_ui`'s
 * `ResultDetailView` with what only the app has — the site's domain (from
 * its badge), the location section (a native map) and the analytics of its
 * buttons. `useResultDetailProps` is shared with {@link BestResult}.
 */

import React, { useCallback } from 'react';
import { Linking } from 'react-native';
import {
  ResultDetailView as UiResultDetailView,
  type ResultDetailViewProps as UiProps,
} from '@sudobility/raidr_agent_ui';
import type { ResultItem } from '@sudobility/raidr_agent_types';
import { trackButtonClick } from '@/analytics';
import { useSiteBadges } from '@/hooks/useSiteBadges';
import ResultLocation from './ResultLocation';

export function useResultDetailProps(
  item: ResultItem,
  locationRequest: boolean
): Pick<UiProps, 'siteName' | 'location' | 'onOpenUrl'> {
  // The site's domain (`luma.com`), as on the cards; the catalog title
  // ("Luma API") only until the domain is known.
  const siteName =
    useSiteBadges([item.apiHost])[item.apiHost]?.domain ?? item.siteTitle;
  const onOpenUrl = useCallback((url: string, kind: 'site' | 'source') => {
    trackButtonClick(kind === 'site' ? 'result_open_site' : 'result_view_source');
    Linking.openURL(url).catch(() => {
      // Ignore: the OS reports its own failure to open the URL.
    });
  }, []);
  return {
    siteName,
    onOpenUrl,
    ...(locationRequest ? { location: <ResultLocation item={item} /> } : {}),
  };
}

interface ResultDetailViewProps {
  item: ResultItem;
  /** Why this result was picked as the best one. */
  reason?: string;
  locationRequest?: boolean;
}

export default function ResultDetailView({
  item,
  reason,
  locationRequest = false,
}: ResultDetailViewProps) {
  const detail = useResultDetailProps(item, locationRequest);
  return (
    <UiResultDetailView
      item={item}
      {...(reason ? { reason } : {})}
      {...detail}
    />
  );
}
