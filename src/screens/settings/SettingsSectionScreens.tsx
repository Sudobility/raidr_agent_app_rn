/**
 * Each Settings section as a detail screen of Settings' master/detail
 * (`src/navigation/SettingsStack.tsx`): the section under its own NavBar
 * (the section's name; Back to the list on a phone), held to the readable
 * width by `Screen`. The sign-in page (Account, signed out) and the Claude
 * section scroll themselves, so they fill the screen instead.
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import Screen from '@/components/layout/Screen';
import type { CredentialsScreenProps } from '@/navigation/types';
import { SECTION_LABEL, type SettingsSectionId } from './sections';
import AccountSection, { useAccountScrollsItself } from './AccountSection';
import AppearanceSection from './AppearanceSection';
import CredentialsSection from './CredentialsSection';
import AgentEmailSection from './AgentEmailSection';
import PasswordsSection from './PasswordsSection';
import ClaudeSection from './ClaudeSection';
import AppSettingsSection from './AppSettingsSection';

function SectionFrame({
  section,
  fills = false,
  children,
}: {
  section: SettingsSectionId;
  /** The content brings its own scrolling (and heading). */
  fills?: boolean;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Screen
      title={t(SECTION_LABEL[section])}
      layout={fills ? 'fill' : 'center'}
      testID={`settings-section-${section}`}
    >
      {children}
    </Screen>
  );
}

export function AccountScreen() {
  const scrolls = useAccountScrollsItself();
  return (
    <SectionFrame section='account' fills={scrolls}>
      <AccountSection />
    </SectionFrame>
  );
}

export function AppearanceScreen() {
  return (
    <SectionFrame section='appearance'>
      <AppearanceSection />
    </SectionFrame>
  );
}

/** Add credential is pushed in the same (detail) stack: Find site, then Login. */
export function CredentialsScreen({ navigation }: CredentialsScreenProps) {
  return (
    <SectionFrame section='credentials'>
      <CredentialsSection onAdd={() => navigation.navigate('FindSite')} />
    </SectionFrame>
  );
}

export function AgentEmailScreen() {
  return (
    <SectionFrame section='agentEmail'>
      <AgentEmailSection />
    </SectionFrame>
  );
}

export function PasswordsScreen() {
  return (
    <SectionFrame section='passwords'>
      <PasswordsSection />
    </SectionFrame>
  );
}

export function ClaudeScreen() {
  return (
    <SectionFrame section='claude' fills>
      <ClaudeSection />
    </SectionFrame>
  );
}

export function AppSettingsScreen() {
  return (
    <SectionFrame section='app'>
      <AppSettingsSection />
    </SectionFrame>
  );
}
