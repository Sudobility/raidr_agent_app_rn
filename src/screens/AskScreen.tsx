/**
 * Ask screen — the app's entry point.
 *
 * The user describes what they want done. Pressing "Go" understands the
 * request with the device context (country, locale, time zone, clock) —
 * through `POST /intent` and `POST /route` — stashes the intent and
 * the ranked candidate sites in the run-flow store, opens the site selection
 * for the intent's selection mode, and moves on to the Sites step — through
 * the location permission screen first when the request is about "near me"
 * ({@link usePermissionGate}; it is not left in the back stack).
 *
 * Every step needs an account, so Go while signed out opens `SignInModal`
 * over this screen and continues with the request once the user signs in.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Text, Button, Input, Spinner } from '@sudobility/components-rn';
import { useTranslation } from 'react-i18next';
import { useSelectionStore } from '@sudobility/raidr_agent_lib';
import type {
  AgentIntent,
  AgentRouteResult,
} from '@sudobility/raidr_agent_types';
import { useMutation } from '@tanstack/react-query';
import Screen from '@/components/layout/Screen';
import { usePermissionGate } from '@/hooks/usePermissionGate';
import { useAuth } from '@/context/AuthContext';
import SignInModal from '@/components/SignInModal';
import { useRunFlowStore } from '@/stores/runFlowStore';
import { useKeyProviders } from '@/hooks/useKeyProviders';
import { methodOf, understandWithProviders } from '@/lib/intentSources';
import { useAgentClient } from '@/hooks/useAgentClient';
import {
  routeRequest,
  routedServersToCandidates,
} from '@/lib/agentFlow';
import {defaultSites} from '@/lib/siteBudget.json';
import { catalogHints, localStorageIntent, preferReadTools, rankLocalDirectory, routeHosts } from '@/lib/routeHosts';
import { askErrorKey } from '@/lib/askErrors';
import { getDeviceContext } from '@/lib/deviceContext';
import { initialSelection } from '@/lib/sites';
import {
  trackScreenView,
  trackButtonClick,
  trackError,
  trackEvent,
} from '@/analytics';
import type { AskScreenProps } from '@/navigation/types';

/**
 * How many of `/intent`'s own best-known providers to hand `/route` as
 * `knownHosts`. The run set is small (the `POST /runs` cap), so only the model's
 * most-confident picks are sent — they are force-recalled and floated up, while
 * the remaining slots stay with `/route`'s proven recall. Measured against the
 * e2e suite: enough to surface canonical providers (lu.ma/eventbrite/vividseats)
 * without a few weak picks crowding out a site that already works.
 */
const KNOWN_HOSTS_SENT = defaultSites;

export default function AskScreen({ navigation }: AskScreenProps) {
  const { t } = useTranslation();
  const [request, setRequest] = useState('');
  const gate = usePermissionGate();

  const [showSignIn, setShowSignIn] = useState(false);
  // Go was pressed while signed out: run the request once sign-in succeeds.
  const goAfterSignIn = useRef(false);

  const { user, getToken } = useAuth();
  const client = useAgentClient();
  const { connected } = useKeyProviders();
  // The Ask step: understand the request (for the intent — location need,
  // selection mode, Prepare), then `/route` to pick the servers/tools. `/route`
  // replaces the old candidate-and-rank step; the intent still comes from
  // understand. Both run in the cloud (the retrieval pipeline is cloud-only).
  const classifyIntent = useMutation<
    { intent: AgentIntent; routed: AgentRouteResult },
    Error,
    string
  >({
    mutationFn: async text => {
      const ctx = getDeviceContext();
      const understood = await understandWithProviders(client, getToken, {
        request: text,
        ...ctx,
      }, connected);
      const { intent } = understood;
      // The Sites screen feeds off `/route`, but hand `/route` everything
      // `/intent` already resolved: the catalog labels (recall + ranking), the
      // user's region/language (locale filtering), and — crucially —
      // `/intent`'s own best-known providers as `knownHosts`. `/intent` resolves
      // those via the model's plan-search + knownSites (e.g. lu.ma, eventbrite
      // for tech events); passing them here makes raidr_api force-recall them
      // into the routed bundle with their real tools and auth, instead of the
      // Sites screen silently dropping the model's canonical picks. Only the
      // model's top few are sent: they earn a run slot (raidr_api floats them up
      // and keeps them through its relevance floor), while the rest of the small
      // run set stays with `/route`'s proven recall — so a handful of weak picks
      // cannot crowd out a site that already works.
      const sites = understood.candidates.filter(c => methodOf(c) === 'site_api');
      const providers = understood.candidates.filter(c => methodOf(c) !== 'site_api');
      const knownHosts = catalogHints(routeHosts(
        intent.intent,
        sites.slice(0, KNOWN_HOSTS_SENT).map(c => c.apiHost),
        intent.labels,
        intent.resultKind,
        intent.what,
        intent.language,
        text
      ), { ...intent, requestText: text }, ctx.country, KNOWN_HOSTS_SENT).slice(0, KNOWN_HOSTS_SENT);
      const hints = [...new Set([...knownHosts, ...providers.map(p => p.apiHost)])].slice(0, 24);
      const routed = await routeRequest(client, getToken, {
        ...understood.connections,
        ...(understood.targetCountry ? { targetCountry: understood.targetCountry } : {}),
        intent,
        request: text,
        ...(intent.labels.length > 0 ? { labels: intent.labels } : {}),
        ...(ctx.country ? { country: ctx.country } : {}),
        ...(intent.language ? { language: intent.language } : {}),
        ...(hints.length > 0 ? { knownHosts: hints } : {}),
      });
      const servers = preferReadTools(rankLocalDirectory(routed.servers, intent, ctx.country),
        { ...intent, requestText: text }, understood.candidates.map(c => c.apiHost));
      return { intent: localStorageIntent(intent, servers), routed: { ...routed, servers, defaultMarket: understood.targetCountry ? undefined : ctx.country } };
    },
  });
  const setFlow = useRunFlowStore(s => s.setFlow);
  const resetSelection = useSelectionStore(s => s.reset);
  const selectSite = useSelectionStore(s => s.select);

  useEffect(() => {
    trackScreenView('Ask');
  }, []);

  const handleGo = useCallback(async () => {
    const trimmed = request.trim();
    if (!trimmed || classifyIntent.isPending) {
      return;
    }
    trackButtonClick('ask_go');
    if (!user) {
      goAfterSignIn.current = true;
      setShowSignIn(true);
      return;
    }
    try {
      const { intent, routed } = await classifyIntent.mutateAsync(trimmed);
      const candidates = routedServersToCandidates(routed);
      trackEvent('intent_understood', {
        selection: intent.selection,
        result_kind: intent.resultKind,
        candidates: candidates.length,
        location_needed: intent.location_needed,
      });
      resetSelection();
      for (const apiHost of initialSelection(candidates)) {
        selectSite(apiHost, true);
      }
      setFlow(trimmed, intent, candidates, routed, null);
      if (intent.location_needed) {
        await gate.goWith('location', { name: 'Sites' });
      } else {
        navigation.navigate('Sites');
      }
    } catch (error) {
      trackError(error instanceof Error ? error.message : 'intent_failed');
    }
  }, [
    request,
    user,
    classifyIntent,
    resetSelection,
    selectSite,
    setFlow,
    navigation,
    gate,
  ]);

  useEffect(() => {
    if (user && goAfterSignIn.current) {
      goAfterSignIn.current = false;
      setShowSignIn(false);
      handleGo();
    }
  }, [user, handleGo]);

  // The modal reports success, then closes itself; `user` may arrive after
  // either, so only a close without a sign-in drops the pending request.
  const signedIn = useRef(false);
  const closeSignIn = useCallback(() => {
    if (!signedIn.current) {
      goAfterSignIn.current = false;
    }
    signedIn.current = false;
    setShowSignIn(false);
  }, []);
  const onSignedIn = useCallback(() => {
    signedIn.current = true;
  }, []);

  const busy = classifyIntent.isPending || gate.busy;
  const canSubmit = request.trim().length > 0 && !busy;

  return (
    <Screen title={t('ask.title')} hideBack valign='center'>
      <Text size='xl' weight='semibold' className='mb-3'>
        {t('ask.heading')}
      </Text>
      <Input
        className='mb-3'
        placeholder={t('ask.placeholder')}
        value={request}
        onChangeText={setRequest}
        multiline
        editable={!busy}
        accessibilityLabel={t('ask.heading')}
        testID='ask-input'
      />
      <View className='items-end'>
        <Button
          variant='primary'
          disabled={!canSubmit}
          onPress={handleGo}
          accessibilityLabel={t('ask.go')}
          testID='ask-go'
        >
          {t('ask.go')}
        </Button>
      </View>
      {busy ? (
        <View className='flex-row items-center mt-4'>
          <Spinner size='small' />
          <Text size='sm' color='muted' className='ml-2'>
            {t(gate.busy ? 'ask.locating' : 'ask.classifying')}
          </Text>
        </View>
      ) : null}
      {classifyIntent.isError ? (
        <Text size='sm' color='danger' className='mt-4'>
          {t(askErrorKey(classifyIntent.error))}
          {classifyIntent.error?.message
            ? `\n${classifyIntent.error.message}`
            : ''}
        </Text>
      ) : null}
      <SignInModal
        visible={showSignIn}
        onClose={closeSignIn}
        onSuccess={onSignedIn}
      />
    </Screen>
  );
}
