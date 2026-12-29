/**
 * Prepare screen — between choosing sites and running them.
 *
 * On open it prepares the chosen sites (`POST /prepare` in the cloud, or
 * `prepareSites` on the device in local mode; {@link prepareRequest}): which
 * tools each site will use, whether it needs the user signed in, and one
 * merged form of the inputs the request does not already answer. The screen
 * then shows:
 *
 * - sites that must be signed in (`required`) with a Sign in button (the
 *   Login web view) or a "Signed in" check once a token is stored;
 * - sites that run without asking but can do more signed in (`fallback`;
 *   a stored token is sent with them);
 * - sites dropped as unsupported, with the reason;
 * - the form, prefilled with each field's default.
 *
 * Run is enabled when the form is valid and every `required` site is signed
 * in. It stores the plan and the coerced inputs in the run-flow store and
 * moves to Results.
 */

import { agentPhoton, withCurrentSearchCity } from '@/lib/photon';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { groundEventIntent } from '@/lib/eventLocation';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Text, Button, Badge, Spinner, Input } from '@sudobility/components-rn';
import { useTranslation } from 'react-i18next';
import { useSelectionStore } from '@sudobility/raidr_agent_lib';
import type { PrepareResponse, SitePlan } from '@sudobility/raidr_agent_types';
import Screen from '@/components/layout/Screen';
import { useAgentClient } from '@/hooks/useAgentClient';
import { useAuth } from '@/context/AuthContext';
import SiteIcon from '@/components/SiteIcon';
import type { SiteIconSize } from '@sudobility/raidr_agent_ui';
import { useSiteBadges } from '@/hooks/useSiteBadges';
import { useRunFlowStore } from '@/stores/runFlowStore';
import { getSiteToken } from '@/lib/secureStorage';
import { getToolApiKey, saveToolApiKey } from '@/lib/toolApiKeys';
import { prepareRequest } from '@/lib/agentFlow';
import { selectedInOrder } from '@/lib/sites';
import {
  checkForm,
  fallbackSites,
  preparedDraft,
  isRunReady,
  sitesRequiringSignIn,
  supportedSites,
  unsupportedSites,
  type DraftValue,
  type FormDraft,
  restorePreparedSearch,
} from '@/lib/prepare';
import PreparedFormField from '@/components/PreparedFormField';
import {
  trackScreenView,
  trackButtonClick,
  trackError,
  trackEvent,
} from '@/analytics';
import type { PrepareScreenProps } from '@/navigation/types';

export default function PrepareScreen({ navigation }: PrepareScreenProps) {
  const { t } = useTranslation();

  const request = useRunFlowStore(s => s.request);
  const intent = useRunFlowStore(s => s.intent);
  const candidates = useRunFlowStore(s => s.candidates);
  const routed = useRunFlowStore(s => s.routed);
  const location = useRunFlowStore(s => s.location);
  const plan = useRunFlowStore(s => s.plan);
  // Sites go by their domain and icon here too, like the Sites step.
  const planHosts = useMemo(
    () => (plan?.sites ?? []).map(p => p.apiHost),
    [plan]
  );
  const badges = useSiteBadges(planHosts);
  const nameOf = (site: SitePlan) => badges[site.apiHost]?.domain ?? site.title;
  const iconOf = (site: SitePlan, size: SiteIconSize) => (
    <SiteIcon
      {...(badges[site.apiHost]?.iconUrl
        ? { iconUrl: badges[site.apiHost]!.iconUrl }
        : {})}
      domain={nameOf(site)}
      size={size}
    />
  );
  const setPlan = useRunFlowStore(s => s.setPlan);
  const setInputs = useRunFlowStore(s => s.setInputs);

  const authorized = useSelectionStore(s => s.authorized);
  const setAuthorized = useSelectionStore(s => s.setAuthorized);

  const client = useAgentClient();
  const { getToken } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<FormDraft>({});
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [attempt, setAttempt] = useState(0);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [keyError, setKeyError] = useState<string | null>(null);

  useEffect(() => {
    trackScreenView('Prepare');
  }, []);

  // Prepare the chosen sites (again on Retry).
  useEffect(() => {
    if (!intent) {
      setError(t('results.missing'));
      setLoading(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const sites = selectedInOrder(
      candidates,
      useSelectionStore.getState().selected
    ).map(s => s.apiHost);
    // Candidates ranked after the last chosen one: the server falls back to
    // them when most of the chosen sites cannot serve the request. A site the
    // user passed over (ranked before the last chosen one) is never offered.
    const lastChosen = Math.max(
      -1,
      ...sites.map(host => candidates.findIndex(c => c.apiHost === host))
    );
    const alternates = candidates
      .slice(lastChosen + 1, lastChosen + 25)
      .map(c => c.apiHost);
    setLoading(true);
    setError(null);
    setPlan(null);
    const prepare = async () => {
      const photon = agentPhoton(client, getToken);
      const position = location ?? undefined;
      const preparedIntent = await groundEventIntent(photon, intent, position, controller.signal);
      if (cancelled) return;
      const response: PrepareResponse = await prepareRequest(client, getToken, {
        request,
        intent: preparedIntent,
        sites,
        ...(alternates.length > 0 ? { alternates } : {}),
        ...(location ? { location } : {}),
      });
      if (cancelled) return;
      const prepared = restorePreparedSearch(response, intent, routed?.servers ?? [], request, sites, routed?.defaultMarket);
      const form = await withCurrentSearchCity(
        prepared.form, preparedIntent, photon, position, controller.signal
      );
      if (cancelled) return;
      const withCity = { ...prepared, form };
      setPlan(withCity, preparedIntent);
      const currentLocation =
        // Any request that needs a position and names no place of its own.
        intent.location_needed && intent.where?.kind !== 'place'
          ? location
          : undefined;
      setDraft(preparedDraft(withCity, preparedIntent, currentLocation));
      setTouched(new Set());
      trackEvent('prepare_ready', {
        sites: response.sites.length,
        unsupported: unsupportedSites(response).length,
        required: sitesRequiringSignIn(response).length,
        fallback: fallbackSites(response).length,
        fields: response.form.length,
      });
    };
    prepare()
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        trackError('prepare_failed');
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
    // Only on open and on Retry; the inputs come from the store.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  // Reflect tokens already stored (and one stored by the Login step on return).
  const seedAuthorized = useCallback(() => {
    let cancelled = false;
    if (!plan) {
      return undefined;
    }
    (async () => {
      for (const site of supportedSites(plan)) {
        if (site.login === 'none') {
          continue;
        }
        const token = site.credentialType === 'api_key'
          ? await getToolApiKey(site.apiHost)
          : await getSiteToken(site.apiHost);
        if (!cancelled) {
          setAuthorized(site.apiHost, !!token);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [plan, setAuthorized]);
  useFocusEffect(seedAuthorized);

  const form = useMemo(
    () => (plan ? checkForm(plan.form, draft) : null),
    [plan, draft]
  );
  const ready = !!plan && !!form && isRunReady(plan, form, authorized);

  const setField = useCallback((name: string, value: DraftValue) => {
    setDraft(prev => ({ ...prev, [name]: value }));
    setTouched(prev => (prev.has(name) ? prev : new Set(prev).add(name)));
  }, []);

  const signIn = useCallback(
    (site: SitePlan) => {
      trackButtonClick('prepare_sign_in', { login: site.login });
      navigation.navigate('Login', { apiHost: site.apiHost });
    },
    [navigation]
  );

  const saveKey = useCallback(async (site: SitePlan) => {
    try {
      await saveToolApiKey(site.apiHost, keyDrafts[site.apiHost] ?? '');
      setKeyDrafts(current => ({ ...current, [site.apiHost]: '' }));
      setAuthorized(site.apiHost, true);
      setKeyError(null);
    } catch (cause) {
      setKeyError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [keyDrafts, setAuthorized]);

  const handleRun = useCallback(() => {
    if (!plan || !form || !ready) {
      return;
    }
    trackButtonClick('prepare_run', {
      sites: supportedSites(plan).length,
      fields: plan.form.length,
      filled: Object.keys(form.inputs).length,
    });
    setInputs(form.inputs);
    navigation.navigate('Results');
  }, [plan, form, ready, setInputs, navigation]);

  const renderSignInRow = (site: SitePlan, index: number) => {
    const signedIn = authorized.has(site.apiHost);
    const required = site.login === 'required';
    return (
      <View
        key={site.apiHost}
        className={`py-3 px-4 ${
          index > 0 ? 'border-t border-foreground/10' : ''
        }`}
      >
        <View className='flex-row items-center justify-between'>
          <View className='mr-3 self-start'>{iconOf(site, 32)}</View>
          <View className='flex-1 mr-3'>
            <View className='flex-row items-center mb-1'>
              <Text size='base' weight='semibold' className='mr-2'>
                {nameOf(site)}
              </Text>
              <Badge variant={required ? 'warning' : 'info'} size='sm'>
                {site.credentialType === 'api_key'
                  ? t('prepare.apiKeyRequired')
                  : required
                  ? t('prepare.signInRequired')
                  : t('prepare.signInOptional')}
              </Badge>
            </View>
            <Text size='sm' color='muted'>
              {site.loginReason ||
                (required
                  ? t('prepare.requiredNote')
                  : t('prepare.fallbackNote'))}
            </Text>
          </View>
          {signedIn ? (
            <Text size='sm' color='success'>
              {`✓ ${site.credentialType === 'api_key' ? t('prepare.apiKeySaved') : t('sites.signedIn')}`}
            </Text>
          ) : site.credentialType === 'api_key' ? (
            <Text size='sm' color='warning'>{t('prepare.apiKeyNeeded')}</Text>
          ) : (
            <Button
              variant={required ? 'primary' : 'outline'}
              size='sm'
              onPress={() => signIn(site)}
              accessibilityLabel={t('prepare.signInTo', { site: nameOf(site) })}
            >
              {required ? t('prepare.signIn') : t('prepare.signInForMore')}
            </Button>
          )}
        </View>
        {site.credentialType === 'api_key' && !signedIn ? (
          <View className='mt-3'>
            <Input value={keyDrafts[site.apiHost] ?? ''}
              onChangeText={value => setKeyDrafts(current => ({ ...current, [site.apiHost]: value }))}
              placeholder={t('prepare.apiKeyPlaceholder', { host: site.apiHost })} secureTextEntry autoCapitalize='none' autoCorrect={false} />
            <View className='mt-2'><Button size='sm' onPress={() => { saveKey(site); }}>{t('prepare.saveApiKey')}</Button></View>
            {keyError ? <Text size='sm' color='danger'>{keyError}</Text> : null}
          </View>
        ) : null}
      </View>
    );
  };

  const signInSites = plan
    ? supportedSites(plan).filter(s => s.login !== 'none')
    : [];
  const dropped = plan ? unsupportedSites(plan) : [];
  const runnable = plan ? supportedSites(plan) : [];
  const missingSignIn = plan
    ? sitesRequiringSignIn(plan).filter(s => !authorized.has(s.apiHost))
    : [];

  const footer = (
    <>
      {plan && missingSignIn.length > 0 ? (
        <Text size='xs' color='muted' className='mb-2'>
          {t('prepare.signInFirst', {
            sites: missingSignIn.map(nameOf).join(', '),
          })}
        </Text>
      ) : plan && form && !form.valid ? (
        <Text size='xs' color='muted' className='mb-2'>
          {t('prepare.fillRequired')}
        </Text>
      ) : null}
      <Button
        variant='primary'
        disabled={!ready || loading}
        onPress={handleRun}
        accessibilityLabel={t('prepare.run')}
        testID='prepare-run'
      >
        {t('prepare.run')}
      </Button>
    </>
  );

  return (
    <Screen title={t('prepare.title')} footer={footer}>
      {loading ? (
        <View className='flex-row items-center py-6'>
          <Spinner size='small' />
          <Text size='sm' color='muted' className='ml-2'>
            {t('prepare.loading')}
          </Text>
        </View>
      ) : error || !plan ? (
        <View className='py-6'>
          <Text size='sm' color='danger'>
            {t('prepare.error')}
            {error ? `\n${error}` : ''}
          </Text>
          <View className='flex-row mt-4'>
            <Button
              variant='outline'
              onPress={() => setAttempt(n => n + 1)}
              accessibilityLabel={t('prepare.retry')}
            >
              {t('prepare.retry')}
            </Button>
          </View>
        </View>
      ) : (
        <>
          {runnable.length === 0 ? (
            <Text size='sm' color='danger' className='mb-6'>
              {t('prepare.noneSupported')}
            </Text>
          ) : null}

          {signInSites.length > 0 ? (
            <>
              <Text
                size='sm'
                weight='semibold'
                color='muted'
                transform='uppercase'
                className='mb-2 px-1 tracking-wide'
              >
                {t('prepare.signInHeading')}
              </Text>
              <View className='rounded-lg overflow-hidden bg-card mb-6'>
                {signInSites.map(renderSignInRow)}
              </View>
            </>
          ) : null}

          {plan.form.length > 0 ? (
            <>
              <Text
                size='sm'
                weight='semibold'
                color='muted'
                transform='uppercase'
                className='mb-2 px-1 tracking-wide'
              >
                {t('prepare.formHeading')}
              </Text>
              <View className='rounded-lg bg-card p-4 mb-6'>
                {plan.form.map(field => (
                  <PreparedFormField
                    key={field.name}
                    field={field}
                    value={draft[field.name]}
                    onChange={value => setField(field.name, value)}
                    error={
                      touched.has(field.name)
                        ? form?.errors[field.name]
                        : undefined
                    }
                  />
                ))}
              </View>
            </>
          ) : runnable.length > 0 ? (
            <Text size='sm' color='muted' className='mb-6 px-1'>
              {t('prepare.noForm')}
            </Text>
          ) : null}

          {dropped.length > 0 ? (
            <>
              <Text
                size='sm'
                weight='semibold'
                color='muted'
                transform='uppercase'
                className='mb-2 px-1 tracking-wide'
              >
                {t('prepare.droppedHeading')}
              </Text>
              <View className='rounded-lg overflow-hidden bg-card mb-6'>
                {dropped.map((site, index) => (
                  <View
                    key={site.apiHost}
                    className={`py-3 px-4 ${
                      index > 0 ? 'border-t border-foreground/10' : ''
                    }`}
                  >
                    <View className='flex-row items-center'>
                      <View className='mr-2'>{iconOf(site, 20)}</View>
                      <Text size='base'>{nameOf(site)}</Text>
                    </View>
                    <Text size='sm' color='muted'>
                      {site.unsupported}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}
