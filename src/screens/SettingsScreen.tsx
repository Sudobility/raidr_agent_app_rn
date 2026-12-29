/**
 * Settings' master: the section list — Account, Appearance, Credentials (the
 * sites the user is signed in to), Agent Email, Passwords, Claude (the plugin
 * link for this account's API) and App settings, then API Keys.
 *
 * It is the master screen of Settings' master/detail
 * (`src/navigation/SettingsStack.tsx`, `MasterDetailLayout`'s navigator
 * form): choosing an entry calls `showDetail`, which, wide, resets the detail
 * stack beside the list to that section (marked here) and, on a phone, pushes
 * it over the list. Wide, a section is always shown: with nothing chosen
 * (first open, or a phone rotated wide after backing out) it is Account.
 */

import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useMasterDetail } from '@sudobility/components-rn';
import Screen from '@/components/layout/Screen';
import { SplitMenuList } from '@/components/layout/SplitMenuList';
import { useSettingsStore } from '@/stores/settingsStore';
import { trackButtonClick, trackScreenView } from '@/analytics';
import {
  SECTION_LABEL,
  SECTION_ROUTE,
  SETTINGS_SECTIONS,
} from './settings/sections';

const API_KEYS = 'apiKeys';

/** Each entry's detail screen. */
const ENTRY_ROUTE: Record<string, string> = {
  ...SECTION_ROUTE,
  [API_KEYS]: 'ApiKeys',
};

/** What a wide Settings shows with nothing chosen. */
export const DEFAULT_SECTION = { name: SECTION_ROUTE.account };

export default function SettingsScreen() {
  const { t } = useTranslation();
  const aiEngine = useSettingsStore(s => s.aiEngine);
  const { isWide, selected, showDetail } = useMasterDetail();

  useEffect(() => {
    trackScreenView('Settings');
  }, []);

  // Wide, the detail is never empty.
  useEffect(() => {
    if (isWide && !selected) showDetail(DEFAULT_SECTION);
  }, [isWide, selected, showDetail]);

  /** The chosen AI engine, shown beside the AI row. */
  const engineLabel = t(`apiKeys.engine.${aiEngine}`);

  const entries = [
    ...SETTINGS_SECTIONS.map(id => ({ id, label: t(SECTION_LABEL[id]) })),
    { id: API_KEYS, label: t('settings.apiKeys'), value: engineLabel },
  ];

  const chosen = isWide
    ? (Object.keys(ENTRY_ROUTE).find(
        id => ENTRY_ROUTE[id] === selected?.name
      ) ?? null)
    : null;

  return (
    <Screen title={t('settings.title')} hideBack>
      <SplitMenuList
        entries={entries}
        selected={chosen}
        onSelect={id => {
          trackButtonClick(`settings_${id}`);
          const name = ENTRY_ROUTE[id];
          if (name) showDetail({ name });
        }}
      />
    </Screen>
  );
}
