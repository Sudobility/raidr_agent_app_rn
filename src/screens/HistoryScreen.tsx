/**
 * History screen — past runs.
 *
 * Lists previous runs newest-first (`GET /runs`): the request text, a status
 * badge, site/result counts and the date — a list when narrow, tiles when
 * wide. Tapping one opens the saved run.
 */

import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Text, Spinner } from '@sudobility/components-rn';
import { RunSummaryCard } from '@sudobility/raidr_agent_ui';
import { useTranslation } from 'react-i18next';
import { useRuns } from '@sudobility/raidr_agent_client';
import Screen from '@/components/layout/Screen';
import TileGrid from '@/components/layout/TileGrid';
import { useApi } from '@/context/ApiContext';
import { useAuth } from '@/context/AuthContext';
import { trackScreenView } from '@/analytics';
import type { HistoryScreenProps } from '@/navigation/types';

export default function HistoryScreen({ navigation }: HistoryScreenProps) {
  const { t } = useTranslation();

  const { networkClient, baseUrl } = useApi();
  const { getToken } = useAuth();
  const runsQuery = useRuns(networkClient, baseUrl, getToken);

  useEffect(() => {
    trackScreenView('History');
  }, []);

  const runs = runsQuery.data ?? [];

  return (
    <Screen title={t('history.title')} layout='list' hideBack>
      {runsQuery.isLoading ? (
        <View className='items-center py-8'>
          <Spinner size='large' />
        </View>
      ) : runsQuery.isError ? (
        <Text size='sm' color='danger' className='px-1'>
          {t('history.error')}
        </Text>
      ) : runs.length === 0 ? (
        <Text size='base' color='muted' className='px-1'>
          {t('history.empty')}
        </Text>
      ) : (
        <TileGrid>
          {runs.map(runItem => (
            <RunSummaryCard
              key={runItem.id}
              request={runItem.request}
              status={runItem.status}
              siteCount={runItem.siteCount}
              resultCount={runItem.resultCount}
              createdAt={runItem.createdAt}
              onClick={() =>
                navigation.navigate('HistoryRun', {
                  runId: runItem.id,
                  request: runItem.request,
                })
              }
            />
          ))}
        </TileGrid>
      )}
    </Screen>
  );
}
