/**
 * The app's host for `@sudobility/raidr_agent_ui`: maps this app's i18n keys
 * onto the library's texts. Mounted once in `App.tsx`.
 *
 * The library's presses are ordinary callbacks the screens wire to React
 * Navigation with route params, so no `navigate`/`href` is passed; the app
 * has no DI toast service, so no `notify` either. Icons keep the library's
 * glyph defaults.
 */

import React, { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  RaidrAgentUiProvider,
  type RaidrAgentTextsOverride,
} from '@sudobility/raidr_agent_ui';

/** An i18next text with its `{{name}}` values left as the library's `{name}`. */
function template(t: TFunction, key: string, ...names: string[]): string {
  return t(key, {
    replace: Object.fromEntries(names.map(n => [n, `{${n}}`])),
  }) as string;
}

/** The count forms of a plural key, as the library's `One` / `Other` texts. */
function counts(t: TFunction, key: string, ...names: string[]) {
  const replace = Object.fromEntries(
    ['count', ...names].map(n => [n, `{${n}}`])
  );
  return [
    t(key, { count: 1, replace }) as string,
    t(key, { count: 5, replace }) as string,
  ] as const;
}

function buildTexts(t: TFunction): RaidrAgentTextsOverride {
  const [callsOne, callsOther] = counts(t, 'results.calls');
  const [seeAllOne, seeAllOther] = counts(t, 'results.seeAll');
  const [onSitesOne, onSitesOther] = counts(t, 'results.onSites');
  const [minutesOne, minutesOther] = counts(t, 'resultDetail.minutes');
  const [servingsOne, servingsOther] = counts(t, 'resultDetail.servings');
  const [turnCountOne, turnCountOther] = counts(t, 'session.turnCount');
  const [siteCountOne, siteCountOther] = counts(t, 'agents.siteCount');
  const [summaryIntervalOne, summaryIntervalOther] = counts(
    t,
    'schedule.summary.interval'
  );
  return {
    common: {
      cancel: t('common.cancel'),
      done: t('common.done'),
      copy: t('common.copy'),
      copied: t('common.copied'),
    },
    results: {
      statusQueued: t('results.status.queued'),
      statusPlanning: t('results.status.planning'),
      statusCalling: t('results.status.calling'),
      statusExtracting: t('results.status.extracting'),
      statusDone: t('results.status.done'),
      statusFailed: t('results.status.failed'),
      callsOne,
      callsOther,
      best: t('results.best'),
      whyBest: t('results.whyBest'),
      seeAllOne,
      seeAllOther,
      signInNeeded: t('results.signInNeeded'),
      signInRetry: template(t, 'results.signInRetry', 'site'),
      apiKeyNeeded: t('results.apiKeyNeeded'),
      apiKeyRetry: template(t, 'results.apiKeyRetry', 'site'),
      onSitesOne,
      onSitesOther,
    },
    resultDetail: {
      location: t('resultDetail.location'),
      locationUnavailable: t('resultDetail.locationUnavailable'),
      ingredients: t('resultDetail.ingredients'),
      steps: t('resultDetail.steps'),
      minutesOne,
      minutesOther,
      servingsOne,
      servingsOther,
      viewSource: t('resultDetail.viewSource'),
      openPage: t('resultDetail.openPage'),
      openOn: template(t, 'resultDetail.openOn', 'site'),
      theSite: t('resultDetail.theSite'),
    },
    history: {
      statusRunning: t('history.status.running'),
      statusDone: t('history.status.done'),
      statusFailed: t('history.status.failed'),
      counts: template(t, 'history.counts', 'sites', 'results'),
    },
    session: {
      title: t('session.title'),
      working: t('session.working'),
      failed: t('session.failed'),
      turnCountOne,
      turnCountOther,
    },
    agents: {
      scheduled: t('agents.scheduled'),
      notScheduled: t('agents.notScheduled'),
      siteCountOne,
      siteCountOther,
      request: t('agents.request'),
      sites: t('agents.sites'),
      schedule: t('agents.schedule'),
      mode: t('agents.mode'),
      autonomousOn: t('agents.autonomousOn'),
      autonomousOff: t('agents.autonomousOff'),
      lastRun: t('agents.lastRun'),
      runNow: t('agents.runNow'),
      rename: t('agents.rename'),
      delete: t('agents.delete'),
      namePlaceholder: t('agents.namePlaceholder'),
    },
    schedule: {
      title: t('schedule.title'),
      enable: t('schedule.enable'),
      everyMinutes: t('schedule.everyMinutes'),
      atTime: t('schedule.atTime'),
      onDays: t('schedule.onDays'),
      nextRun: template(t, 'schedule.nextRun', 'when'),
      kindInterval: t('schedule.kind.interval'),
      kindDaily: t('schedule.kind.daily'),
      kindWeekly: t('schedule.kind.weekly'),
      summaryIntervalOne,
      summaryIntervalOther,
      summaryDaily: template(t, 'schedule.summary.daily', 'time'),
      summaryWeekly: template(t, 'schedule.summary.weekly', 'days', 'time'),
      daySun: t('schedule.day.sun'),
      dayMon: t('schedule.day.mon'),
      dayTue: t('schedule.day.tue'),
      dayWed: t('schedule.day.wed'),
      dayThu: t('schedule.day.thu'),
      dayFri: t('schedule.day.fri'),
      daySat: t('schedule.day.sat'),
      dayShortSun: t('schedule.dayShort.sun'),
      dayShortMon: t('schedule.dayShort.mon'),
      dayShortTue: t('schedule.dayShort.tue'),
      dayShortWed: t('schedule.dayShort.wed'),
      dayShortThu: t('schedule.dayShort.thu'),
      dayShortFri: t('schedule.dayShort.fri'),
      dayShortSat: t('schedule.dayShort.sat'),
    },
    permission: {
      notNow: t('permission.notNow'),
      tryAgain: t('permission.tryAgain'),
      openSettings: t('permission.openSettings'),
      locationTitle: t('permission.location.title'),
      locationBody: t('permission.location.body'),
      locationPrivacy: t('permission.location.privacy'),
      locationAllow: t('permission.location.allow'),
      locationWorking: t('permission.location.working'),
      locationRefused: t('permission.location.refused'),
    },
  };
}

/** The library's texts in the current language. */
function useRaidrAgentUiTexts(): RaidrAgentTextsOverride {
  const { t, i18n } = useTranslation();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => buildTexts(t), [t, i18n?.language]);
}

export function RaidrAgentUiHost({ children }: { children: ReactNode }) {
  const texts = useRaidrAgentUiTexts();
  return <RaidrAgentUiProvider texts={texts}>{children}</RaidrAgentUiProvider>;
}
