/**
 * AI screen — choose the AI engine, and manage per-site Tool API keys.
 *
 * AI engine (one choice; the only AI setting):
 * - **raidr** — the cloud route: model calls go through raidr's server, metered
 *   against the user's raidr credit balance. Works on every platform.
 * - **Claude Code** / **Codex** — a locally-installed CLI, used as the agent
 *   loop's brain. Desktop only; the user logs in with the CLI in Terminal, so
 *   there is no in-app key or login here.
 *
 * Tool API keys are unrelated to the engine: they are per-site credentials
 * (a site's own API key) kept in the Keychain, used when a site's tools need
 * one.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Alert, Linking } from 'react-native';
import Screen from '@/components/layout/Screen';
import {
  Text,
  Button,
  Input,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@sudobility/components-rn';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from '@react-navigation/native';
import { useSettingsStore } from '@/stores/settingsStore';
import { useRunFlowStore } from '@/stores/runFlowStore';
import { AI_ENGINES, engineCliKind, type AiEngine } from '@/lib/aiEngine';
import { cliAgentSupported } from '@/native/cliAgent';
import {
  deleteToolApiKey,
  listToolApiKeyHosts,
  normalizeApiHost,
  saveToolApiKey,
} from '@/lib/toolApiKeys';
import { useKeyProviders } from '@/hooks/useKeyProviders';
import { visibleProviders, type GuidedProvider } from '@/lib/keyProviders';
import type { KeyProvider } from '@sudobility/raidr_agent_types';
import { trackScreenView, trackButtonClick } from '@/analytics';
import type { ApiKeysScreenProps } from '@/navigation/types';

/** Where the user tops up raidr credits. */
const TOP_UP_URL = 'https://raidr.app/account/credits';

/** Section heading. */
function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text
      size='sm'
      weight='semibold'
      color='muted'
      transform='uppercase'
      className='mb-2 tracking-wide'
    >
      {children}
    </Text>
  );
}

export default function ApiKeysScreen(_props: ApiKeysScreenProps) {
  const { t } = useTranslation();
  const aiEngine = useSettingsStore(s => s.aiEngine);
  const setAiEngine = useSettingsStore(s => s.setAiEngine);
  const plan = useRunFlowStore(s => s.plan);
  const {
    providers,
    byHost,
    isLoading: providersLoading,
    isError,
  } = useKeyProviders();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('free');
  const [editing, setEditing] = useState('');
  const [draft, setDraft] = useState('');
  const guided: GuidedProvider[] = providers;
  const choices = [
    'free',
    ...new Set(guided.flatMap(p => (p.freePlan ? (p.categories ?? []) : []))),
    'other',
  ];
  const visible = visibleProviders(guided, filter, search);
  const [toolHosts, setToolHosts] = useState<string[]>([]);
  const [toolHost, setToolHost] = useState('');
  const [toolKey, setToolKey] = useState('');
  const [toolError, setToolError] = useState('');
  const [savingToolKey, setSavingToolKey] = useState(false);

  const neededToolHosts = useMemo(
    () =>
      [
        ...new Set(
          (plan?.sites ?? [])
            .filter(site => site.credentialType === 'api_key')
            .map(site => site.apiHost)
        ),
      ].filter(host => !toolHosts.includes(host)),
    [plan, toolHosts]
  );

  // Saved keys for hosts the catalog does not list as key providers: shown in
  // their own list so the user can still see and remove them.
  const customHosts = useMemo(
    () => toolHosts.filter(host => !byHost(host)),
    [toolHosts, byHost]
  );

  useEffect(() => {
    trackScreenView('ApiKeys');
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      listToolApiKeyHosts().then(hosts => {
        if (active)
          setToolHosts(current =>
            current.length === 0 && hosts.length === 0 ? current : hosts
          );
      });
      return () => {
        active = false;
      };
    }, [])
  );

  // ---- engine -------------------------------------------------------------

  const cliKind = engineCliKind(aiEngine);
  const cliSupported = cliAgentSupported();

  const chooseEngine = useCallback(
    (value: string) => {
      const engine = value as AiEngine;
      if (engine === aiEngine) return;
      trackButtonClick('ai_engine', { engine });
      setAiEngine(engine);
    },
    [aiEngine, setAiEngine]
  );

  const topUp = useCallback(() => {
    trackButtonClick('ai_credits_top_up');
    Linking.openURL(TOP_UP_URL).catch(() => {
      Alert.alert(t('apiKeys.engine.raidr'), t('apiKeys.topUpUnavailable'));
    });
  }, [t]);

  const openKeyUrl = useCallback(
    (provider: KeyProvider, url = provider.keyUrl) => {
      if (!url || !/^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(url)) {
        Alert.alert(provider.title, t('apiKeys.linkUnavailable'));
        return;
      }
      trackButtonClick('get_api_key', { host: provider.apiHost });
      Linking.openURL(url).catch(() => {
        Alert.alert(provider.title, t('apiKeys.linkUnavailable'));
      });
    },
    [t]
  );

  // ---- tool keys ----------------------------------------------------------

  const saveToolKeyFn = useCallback(
    async (target: string, secret: string, inline = false) => {
      const host = normalizeApiHost(target);
      if (!host || !secret.trim()) {
        setToolError(t('apiKeys.toolMissing'));
        return;
      }
      setSavingToolKey(true);
      setToolError('');
      try {
        await saveToolApiKey(host, secret);
        setToolHosts(await listToolApiKeyHosts());
        if (inline) {
          setEditing('');
          setDraft('');
        } else {
          setToolHost('');
          setToolKey('');
        }
      } catch (error) {
        setToolError(error instanceof Error ? error.message : String(error));
      } finally {
        setSavingToolKey(false);
      }
    },
    [t]
  );

  const removeToolKey = useCallback(
    (host: string) => {
      Alert.alert(
        t('apiKeys.toolRemoveTitle'),
        t('apiKeys.toolRemoveMessage', { host }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('apiKeys.remove'),
            style: 'destructive',
            onPress: () => {
              deleteToolApiKey(host).then(async () =>
                setToolHosts(await listToolApiKeyHosts())
              );
            },
          },
        ]
      );
    },
    [t]
  );

  // ---- render -------------------------------------------------------------

  return (
    <Screen title={t('apiKeys.title')}>
      {/* AI engine */}
      <View className='mb-7'>
        <SectionTitle>{t('apiKeys.engineSection')}</SectionTitle>
        <Tabs value={aiEngine} onValueChange={chooseEngine}>
          <TabsList>
            {AI_ENGINES.map(engine => (
              <TabsTrigger
                key={engine}
                value={engine}
                disabled={engine !== 'raidr' && !cliSupported}
              >
                {t(`apiKeys.engine.${engine}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <View className='mt-3 px-1'>
          <Text size='sm' color={aiEngine === 'raidr' ? 'default' : 'muted'}>
            <Text size='sm' weight='semibold'>
              {t('apiKeys.engine.raidr')}
              {': '}
            </Text>
            {t('apiKeys.engineDesc.raidr')}
          </Text>
          <Text
            size='sm'
            color={aiEngine === 'claude' ? 'default' : 'muted'}
            className='mt-1'
          >
            <Text size='sm' weight='semibold'>
              {t('apiKeys.engine.claude')}
              {': '}
            </Text>
            {t('apiKeys.engineDesc.claude')}
          </Text>
          <Text
            size='sm'
            color={aiEngine === 'codex' ? 'default' : 'muted'}
            className='mt-1'
          >
            <Text size='sm' weight='semibold'>
              {t('apiKeys.engine.codex')}
              {': '}
            </Text>
            {t('apiKeys.engineDesc.codex')}
          </Text>

          {aiEngine === 'raidr' ? (
            <View className='mt-3'>
              <Button variant='outline' size='sm' onPress={topUp}>
                {t('apiKeys.topUp')}
              </Button>
            </View>
          ) : (
            <View className='mt-3' testID='ai-cli-note'>
              <Text size='sm' color={cliSupported ? 'muted' : 'warning'}>
                {cliSupported
                  ? t('apiKeys.cliLoginNote', {
                      cmd: cliKind === 'codex' ? 'codex' : 'claude',
                    })
                  : t('apiKeys.cliDesktopOnly')}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* API providers (bring your own key) */}
      <View className='mb-7'>
        <SectionTitle>{t('apiKeys.providerSection')}</SectionTitle>
        <Text size='sm' color='muted' className='mb-3 px-1'>
          {t('apiKeys.providerDescription')}
        </Text>
        <Input
          value={search}
          onChangeText={setSearch}
          testID='provider-search'
          placeholder={t('apiKeys.search')}
          autoCapitalize='none'
          autoCorrect={false}
        />
        <View className='my-2 flex-row flex-wrap gap-2'>
          {choices.map(choice => (
            <Button
              key={choice}
              size='sm'
              variant={filter === choice ? 'primary' : 'outline'}
              testID={`provider-filter-${choice}`}
              onPress={() => {
                setFilter(choice);
                setEditing('');
                setDraft('');
              }}
            >
              {t(`apiKeys.filters.${choice}`, { defaultValue: choice })}
            </Button>
          ))}
        </View>
        <Text size='sm' color='muted' className='mb-3'>
          {filter === 'other' ? t('apiKeys.unverified') : t('apiKeys.noKey')}
        </Text>
        {visible.length === 0 ? (
          <Text size='sm' color='muted' className='px-1'>
            {providersLoading
              ? t('apiKeys.providerLoading')
              : isError
                ? t('apiKeys.providerError')
                : t('apiKeys.providerEmpty')}
          </Text>
        ) : null}
        {visible.map(provider => {
          const saved = toolHosts.includes(provider.apiHost);
          const needed = neededToolHosts.includes(provider.apiHost);
          return (
            <View
              key={provider.apiHost}
              className='rounded-lg bg-card p-3 mb-2'
              testID={`provider-${provider.apiHost}`}
            >
              <View className='flex-row items-start justify-between'>
                <View className='flex-1 pr-2'>
                  <Text size='base' weight='semibold'>
                    {provider.title}
                  </Text>
                  {provider.description ? (
                    <Text size='sm' color='muted'>
                      {provider.description}
                    </Text>
                  ) : null}
                  <Text size='sm' color='muted' className='mt-0.5'>
                    {provider.apiHost}
                  </Text>
                  {needed && !saved ? (
                    <Text size='sm' color='warning' className='mt-1'>
                      {t('apiKeys.needed')}
                    </Text>
                  ) : null}
                  {saved ? (
                    <Text size='sm' color='muted' className='mt-1'>
                      {t('apiKeys.keySaved')}
                    </Text>
                  ) : null}
                </View>
                {saved ? (
                  <Button
                    variant='outline'
                    size='sm'
                    onPress={() => removeToolKey(provider.apiHost)}
                  >
                    {t('apiKeys.remove')}
                  </Button>
                ) : (
                  <Button
                    variant={needed ? 'primary' : 'outline'}
                    size='sm'
                    testID={`add-key-${provider.apiHost}`}
                    onPress={() => {
                      setDraft('');
                      setToolError('');
                      setEditing(
                        editing === provider.apiHost ? '' : provider.apiHost
                      );
                    }}
                  >
                    {editing === provider.apiHost
                      ? t('common.cancel')
                      : t('apiKeys.addKey')}
                  </Button>
                )}
              </View>
              {provider.freePlan && provider.pricingUrl ? (
                <Button
                  variant='ghost'
                  size='sm'
                  testID={`limits-${provider.apiHost}`}
                  onPress={() => openKeyUrl(provider, provider.pricingUrl)}
                >
                  {t('apiKeys.limits')}
                </Button>
              ) : null}
              {!saved && editing === provider.apiHost ? (
                <View className='mt-2 gap-2'>
                  <Input
                    value={draft}
                    onChangeText={setDraft}
                    secureTextEntry
                    autoCapitalize='none'
                    autoCorrect={false}
                    placeholder={t('apiKeys.toolKeyPlaceholder')}
                    testID={`key-${provider.apiHost}`}
                  />
                  {toolError ? (
                    <Text size='sm' color='danger'>
                      {toolError}
                    </Text>
                  ) : null}
                  <Button
                    disabled={savingToolKey || !draft.trim()}
                    testID={`save-${provider.apiHost}`}
                    onPress={() => saveToolKeyFn(provider.apiHost, draft, true)}
                  >
                    {t('apiKeys.toolSave')}
                  </Button>
                </View>
              ) : null}
              {!saved && provider.keyUrl ? (
                <View className='mt-2'>
                  <Button
                    variant='ghost'
                    size='sm'
                    onPress={() => openKeyUrl(provider)}
                    testID={`get-key-${provider.apiHost}`}
                  >
                    {t('apiKeys.getKey', { provider: provider.title })}
                  </Button>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      {/* Other saved keys (hosts that are not a curated provider) */}
      {customHosts.length > 0 ? (
        <View className='mb-7'>
          <SectionTitle>{t('apiKeys.customSection')}</SectionTitle>
          {customHosts.map(host => (
            <View
              key={host}
              className='flex-row items-center justify-between rounded-lg bg-card p-3 mb-2'
            >
              <View className='flex-1'>
                <Text size='base' weight='semibold'>
                  {host}
                </Text>
                <Text size='sm' color='muted'>
                  {t('apiKeys.keySaved')}
                </Text>
              </View>
              <Button
                variant='outline'
                size='sm'
                onPress={() => removeToolKey(host)}
              >
                {t('apiKeys.remove')}
              </Button>
            </View>
          ))}
        </View>
      ) : null}

      {/* Add a key (manual API host) */}
      <View className='mb-7'>
        <SectionTitle>{t('apiKeys.addSection')}</SectionTitle>
        <Text size='sm' color='muted' className='mb-3 px-1'>
          {t('apiKeys.toolDescription')}
        </Text>
        <Input
          value={toolHost}
          onChangeText={setToolHost}
          placeholder={t('apiKeys.toolHostPlaceholder')}
          autoCapitalize='none'
          autoCorrect={false}
          testID='tool-api-key-host'
        />
        <View className='mt-2'>
          <Input
            value={toolKey}
            onChangeText={setToolKey}
            placeholder={t('apiKeys.toolKeyPlaceholder')}
            secureTextEntry
            autoCapitalize='none'
            autoCorrect={false}
            testID='tool-api-key-value'
          />
        </View>
        {toolError ? (
          <Text size='sm' color='danger' className='mt-2'>
            {toolError}
          </Text>
        ) : null}
        <View className='mt-3'>
          <Button
            variant='primary'
            disabled={savingToolKey}
            onPress={() => saveToolKeyFn(toolHost, toolKey)}
            testID='tool-api-key-save'
          >
            {t('apiKeys.toolSave')}
          </Button>
        </View>
      </View>
    </Screen>
  );
}
