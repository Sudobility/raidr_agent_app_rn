/**
 * The top of a `single` / `best` run's results: `@sudobility/raidr_agent_ui`'s
 * `BestResult` with the app's site name, location map and analytics.
 */

import React from 'react';
import { BestResult as UiBestResult } from '@sudobility/raidr_agent_ui';
import type { ResultItem } from '@sudobility/raidr_agent_types';
import { useResultDetailProps } from './ResultDetailView';

interface BestResultProps {
  item: ResultItem;
  reason: string;
  /** How many results the run has in all. */
  total: number;
  onSeeAll: () => void;
  locationRequest?: boolean;
}

export default function BestResult({
  item,
  reason,
  total,
  onSeeAll,
  locationRequest = false,
}: BestResultProps) {
  const detail = useResultDetailProps(item, locationRequest);
  return (
    <UiBestResult
      item={item}
      reason={reason}
      total={total}
      onSeeAll={onSeeAll}
      {...detail}
    />
  );
}
