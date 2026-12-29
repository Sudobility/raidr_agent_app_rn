/**
 * Sites screen — pick which sites the run should call.
 *
 * Candidates arrive ranked best-first, each with the reason it was suggested,
 * grouped under their first label. Each row shows the site's icon and its
 * domain (not the catalog's API title). Each label's sites are tiles: one
 * column when the window is narrow, a grid when wide; Next stays in a fixed
 * footer. Each site has a toggle, all on to start (up to the run's cap of
 * 8), whatever the selection mode: a `single` / `best` request still gets one
 * result, picked from every site's. Signing in is decided
 * in the next step: "Next" goes to Prepare, which works out which chosen
 * sites need it.
 */

import { methodOf } from '@/lib/intentSources';
import React, { useCallback, useEffect } from 'react';
import { View } from 'react-native';
import { Text, Button } from '@sudobility/components-rn';
import { SectionLabel, SiteToggleCard } from '@sudobility/raidr_agent_ui';
import { useTranslation } from 'react-i18next';
import { useSelectionStore } from '@sudobility/raidr_agent_lib';
import type { CandidateSite } from '@sudobility/raidr_agent_types';
import Screen from '@/components/layout/Screen';
import TileGrid from '@/components/layout/TileGrid';
import { useRunFlowStore } from '@/stores/runFlowStore';
import {
  canAddMore,
  groupByLabel,
  isNextEnabled,
  MAX_SELECTED_SITES,
  nextSelection,
  siteDomain,
} from '@/lib/sites';
import { trackScreenView, trackButtonClick } from '@/analytics';
import type { SitesScreenProps } from '@/navigation/types';

export default function SitesScreen({ navigation }: SitesScreenProps) {
  const { t } = useTranslation();

  const candidates = useRunFlowStore(s => s.candidates);
  const mode = useRunFlowStore(s => s.intent?.selection ?? 'all');
  const selected = useSelectionStore(s => s.selected);
  const select = useSelectionStore(s => s.select);

  useEffect(() => {
    trackScreenView('Sites');
  }, []);

  const groups = groupByLabel(candidates);
  const nextEnabled = isNextEnabled(selected);
  const roomForMore = canAddMore(selected);

  const choose = useCallback(
    (apiHost: string) => {
      const current = useSelectionStore.getState().selected;
      const next = nextSelection(current, apiHost);
      for (const host of current) {
        if (!next.has(host)) {
          select(host, false);
        }
      }
      for (const host of next) {
        if (!current.has(host)) {
          select(host, true);
        }
      }
    },
    [select]
  );

  const handleNext = useCallback(() => {
    trackButtonClick('sites_next', { selection: mode, count: selected.size });
    navigation.navigate('Prepare');
  }, [navigation, mode, selected.size]);

  const renderRow = (site: CandidateSite) => {
    const checked = selected.has(site.apiHost);
    const disabled = !checked && !roomForMore;
    const domain = siteDomain(site);
    return (
      <SiteToggleCard
        key={site.apiHost}
        domain={domain}
        {...(site.iconUrl ? { iconUrl: site.iconUrl } : {})}
        {...(site.reason ? { reason: site.reason } : {})}
        {...(site.description ? { description: site.description } : {})}
        meta={`${t(`sites.methods.${methodOf(site)}`)} · ${t('sites.tools', { count: site.toolCount })}`}
        checked={checked}
        disabled={disabled}
        onToggle={() => choose(site.apiHost)}
        testID={`site-toggle-${site.apiHost}`}
      />
    );
  };

  return (
    <Screen
      title={t('sites.title')}
      layout='list'
      footer={
        <Button
          variant='primary'
          disabled={!nextEnabled}
          onPress={handleNext}
          accessibilityLabel={t('sites.next')}
          testID='sites-next'
        >
          {t('sites.next')}
        </Button>
      }
    >
      {candidates.length === 0 ? (
        <Text size='base' color='muted' className='py-8 text-center'>
          {t('sites.empty')}
        </Text>
      ) : (
        <>
          <Text size='sm' color='muted' className='mb-4'>
            {t('sites.pickMany', { max: MAX_SELECTED_SITES })}
          </Text>
          {groups.map(group => (
            <View key={group.label || 'other'} className='mb-6'>
              <SectionLabel>{group.label || t('sites.otherLabel')}</SectionLabel>
              <TileGrid>{group.sites.map(renderRow)}</TileGrid>
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}
