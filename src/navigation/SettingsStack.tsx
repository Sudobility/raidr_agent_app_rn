/**
 * The Settings tab: master/detail through components-rn's
 * `MasterDetailLayout` (navigator form), so master and detail are each a
 * navigation stack, as in a split view controller.
 *
 * - Master: `Settings`, the section list (`SettingsScreen`).
 * - Detail: one screen per section (`Account` … `AppSettings`, `ApiKeys`),
 *   and the pages a section opens (`FindSite` → `Login`, from Credentials).
 *
 * Wide (≥ {@link REGULAR_WIDTH}, measured on the layout itself so the desktop
 * sidebar counts; always on macOS/Windows): the list, {@link MASTER_WIDTH}
 * wide, beside the detail stack; choosing a section resets the detail stack to
 * it, and its pages push within it. Narrow (a phone): one stack of both sets,
 * nested in the tab; a section pushes over the list. The chosen section is
 * kept across a rotation either way.
 *
 * Every screen draws its own iOS-style NavBar (`src/components/layout`):
 * native headers do not render on macOS / Windows.
 *
 * `navigate('SettingsTab', { screen: 'ApiKeys' })` (Results → retry with an
 * API key): narrow, the nested stack takes it as it would a plain stack's;
 * wide, the tab route's params are fed to the layout as `detailRoute`.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import type { NavigatorScreenParams } from '@react-navigation/native';
import {
  MasterDetailLayout,
  type MasterDetailRoute,
  type MasterDetailScreen,
} from '@sudobility/components-rn';
import { REGULAR_WIDTH } from '@/components/layout/TileGrid';
import SettingsScreen, { DEFAULT_SECTION } from '@/screens/SettingsScreen';
import ApiKeysScreen from '@/screens/ApiKeysScreen';
import FindSiteScreen from '@/screens/FindSiteScreen';
import LoginScreen from '@/screens/LoginScreen';
import {
  AccountScreen,
  AgentEmailScreen,
  AppSettingsScreen,
  AppearanceScreen,
  ClaudeScreen,
  CredentialsScreen,
  PasswordsScreen,
} from '@/screens/settings/SettingsSectionScreens';
import type { SettingsStackParamList } from './types';

/** The list's width beside a detail, in pt. */
export const MASTER_WIDTH = 300;

const DESKTOP = Platform.OS === 'macos' || Platform.OS === 'windows';

const SCREEN_OPTIONS = { headerShown: false } as const;

type Name = keyof SettingsStackParamList;
const screen = (
  name: Name,
  component: React.ComponentType<any>
): MasterDetailScreen => ({ name, component });

const MASTER_SCREENS: MasterDetailScreen[] = [
  screen('Settings', SettingsScreen),
];

const DETAIL_SCREENS: MasterDetailScreen[] = [
  screen('Account', AccountScreen),
  screen('Appearance', AppearanceScreen),
  screen('Credentials', CredentialsScreen),
  screen('AgentEmail', AgentEmailScreen),
  screen('Passwords', PasswordsScreen),
  screen('Claude', ClaudeScreen),
  screen('AppSettings', AppSettingsScreen),
  screen('ApiKeys', ApiKeysScreen),
  screen('FindSite', FindSiteScreen),
  screen('Login', LoginScreen),
];

/**
 * A section's own pages, and the section they belong to: a link that names a
 * page opens its section. (Across the breakpoint the layout carries the whole
 * detail stack, section first, itself.)
 */
const PAGE_SECTION: Partial<Record<Name, Name>> = {
  FindSite: 'Credentials',
  Login: 'Credentials',
};

const asSection = (route: MasterDetailRoute): MasterDetailRoute => {
  const section = PAGE_SECTION[route.name as Name];
  return section ? { name: section } : route;
};

type TabParams = NavigatorScreenParams<SettingsStackParamList> | undefined;

/** The detail a `navigate('SettingsTab', { screen, params })` names. */
function fromTabParams(params: TabParams): MasterDetailRoute | null {
  if (!params || !('screen' in params) || !params.screen) return null;
  if (params.screen === 'Settings') return null;
  const p = (params as { params?: object }).params;
  return asSection({ name: params.screen, ...(p ? { params: p } : {}) });
}

/** Whether the layout is two columns (mirrors `MasterDetailLayout`'s rule). */
function useIsWide(): boolean {
  const { width } = useWindowDimensions();
  return DESKTOP || width >= REGULAR_WIDTH;
}

/**
 * The layout's `detailRoute`, kept in step with its selection: wide, opened
 * on the section the tab was navigated to (else Account); a later navigation
 * to the tab shows its section.
 */
function useSettingsDetailRoute(tabParams: TabParams) {
  const isWide = useIsWide();
  const wideRef = useRef(isWide);
  wideRef.current = isWide;
  const [detailRoute, setDetailRoute] = useState<MasterDetailRoute | null>(
    () => (isWide ? (fromTabParams(tabParams) ?? DEFAULT_SECTION) : null)
  );
  // The layout reports a change after committing it, so it is set directly.
  const onDetailRouteChange = useCallback(
    (route: MasterDetailRoute | null) => setDetailRoute(route),
    []
  );

  // Each navigation to the tab gives it new params.
  const firstParams = useRef(true);
  useEffect(() => {
    if (firstParams.current) {
      firstParams.current = false;
      return;
    }
    const route = fromTabParams(tabParams);
    if (wideRef.current && route) setDetailRoute(route);
  }, [tabParams]);

  return { detailRoute, onDetailRouteChange };
}

/** Wide, for the moment before the first section is chosen. */
const EMPTY_DETAIL = <View className='flex-1 bg-background' />;

export function SettingsStack({ route }: { route?: { params?: TabParams } }) {
  const { detailRoute, onDetailRouteChange } = useSettingsDetailRoute(
    route?.params
  );
  return (
    <MasterDetailLayout
      masterScreens={MASTER_SCREENS}
      detailScreens={DETAIL_SCREENS}
      emptyDetail={EMPTY_DETAIL}
      detailRoute={detailRoute}
      onDetailRouteChange={onDetailRouteChange}
      screenOptions={SCREEN_OPTIONS}
      masterWidth={MASTER_WIDTH}
      breakpoint={REGULAR_WIDTH}
    />
  );
}
