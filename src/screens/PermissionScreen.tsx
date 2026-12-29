/**
 * Permission screen — asks for one permission (`route.params.kind`) on its
 * own screen: an icon, what it is for, and the call to action in the middle.
 *
 * It sits *between* two steps without staying in the back stack: "Allow"
 * runs the permission ({@link PERMISSIONS}) and on success *replaces* this
 * screen with `route.params.next`, so back from the next screen returns to
 * the screen before. "Not now" goes back. When the OS refuses, it explains
 * and offers the system settings and another try.
 */

import React, { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { PermissionPrompt } from '@sudobility/raidr_agent_ui';
import { useTranslation } from 'react-i18next';
import Screen from '@/components/layout/Screen';
import { PERMISSIONS, type PermissionKind } from '@/lib/permissions';
import { goTo } from '@/hooks/usePermissionGate';
import { useSettingsStore } from '@/stores/settingsStore';
import { trackButtonClick, trackScreenView } from '@/analytics';
import type { PermissionScreenProps } from '@/navigation/types';

/**
 * Each permission's symbol, as a glyph.
 */
const SYMBOLS: Record<PermissionKind, string> = {
  location: '📍',
};

export default function PermissionScreen({
  navigation,
  route,
}: PermissionScreenProps) {
  const { kind, next } = route.params;
  const { t } = useTranslation();
  const setGranted = useSettingsStore(s => s.setPermissionGranted);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    trackScreenView(`Permission:${kind}`);
  }, [kind]);

  const allow = async () => {
    trackButtonClick('permission_allow', { kind });
    setBusy(true);
    setRefused(false);
    const ok = await PERMISSIONS[kind].allow();
    setGranted(kind, ok);
    setBusy(false);
    if (ok) {
      // This screen leaves the stack: back from `next` returns to the screen before.
      goTo(navigation.replace, next);
    } else {
      setRefused(true);
    }
  };

  return (
    <Screen
      title={t(`permission.${kind}.navTitle`)}
      valign='center'
      testID='permission-screen'
    >
      <PermissionPrompt
        kind={kind}
        symbol={SYMBOLS[kind]}
        busy={busy}
        refused={refused}
        onAllow={allow}
        onOpenSettings={() => {
          trackButtonClick('permission_settings', { kind });
          Linking.openSettings().catch(() => undefined);
        }}
        onNotNow={() => {
          trackButtonClick('permission_not_now', { kind });
          navigation.goBack();
        }}
      />
    </Screen>
  );
}
