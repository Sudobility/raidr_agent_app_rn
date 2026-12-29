/**
 * Add credential, step one: a search box, and the sites whose domain
 * contains what was typed. Choosing one pushes the same `Login` screen the
 * agent flow uses (web view, popups, Google's user agent), with
 * `purpose: 'credential'`.
 *
 * Both are pages of Settings' detail stack, pushed from Credentials. Once a
 * sign-in made since this page opened is recorded in `credentialsStore`, the
 * Login page has gone back here, and this page goes back to Credentials.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Input, Spinner, Text } from '@sudobility/components-rn';
import { useTranslation } from 'react-i18next';
import Screen from '@/components/layout/Screen';
import SiteIcon from '@/components/SiteIcon';
import { useSiteSearch } from '@/hooks/useSiteSearch';
import { useSiteBadges } from '@/hooks/useSiteBadges';
import { useCredentialsStore } from '@/stores/credentialsStore';
import type { FindSiteScreenProps } from '@/navigation/types';
import { trackButtonClick } from '@/analytics';

export default function FindSiteScreen({ navigation }: FindSiteScreenProps) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const search = useSiteSearch(text);
  const signedIn = useCredentialsStore(s => s.sites);
  const signedInHosts = useMemo(
    () => new Set(signedIn.map(s => s.apiHost)),
    [signedIn]
  );
  const apiHosts = useMemo(
    () => search.hits.map(h => h.apiHost),
    [search.hits]
  );
  const badges = useSiteBadges(apiHosts);

  // A sign-in since this page opened is what it was for: back to Credentials
  // once Login has returned here.
  const openedAt = useRef(Date.now());
  const signedInHere = signedIn.some(s => s.signedInAt >= openedAt.current);
  const focused = useIsFocused();
  useEffect(() => {
    if (focused && signedInHere) navigation.goBack();
  }, [focused, signedInHere, navigation]);

  let body: React.ReactNode;
  if (!search.enabled) {
    body = (
      <Text size='sm' color='muted' className='px-1'>
        {t('settings.addCredential.hint')}
      </Text>
    );
  } else if (search.isLoading) {
    body = <Spinner size='small' />;
  } else if (search.isError) {
    body = (
      <Text size='sm' color='danger' className='px-1'>
        {t('settings.addCredential.error')}
      </Text>
    );
  } else if (search.hits.length === 0) {
    body = (
      <Text size='sm' color='muted' className='px-1'>
        {t('settings.addCredential.noResults', { query: search.query })}
      </Text>
    );
  } else {
    body = (
      <View className='rounded-lg overflow-hidden bg-card'>
        {search.hits.map((hit, i) => (
          <React.Fragment key={hit.apiHost}>
            {i > 0 ? <View className='h-px ml-4 bg-border' /> : null}
            <Pressable
              onPress={() => {
                trackButtonClick('add_credential_site');
                navigation.navigate('Login', {
                  apiHost: hit.apiHost,
                  purpose: 'credential',
                });
              }}
              accessibilityRole='button'
              accessibilityLabel={hit.domain}
              testID={`find-site-${hit.apiHost}`}
              className='flex-row items-center py-3 px-4 min-h-[48px]'
            >
              <View className='mr-3'>
                <SiteIcon
                  domain={hit.domain}
                  size={32}
                  {...(badges[hit.apiHost]?.iconUrl
                    ? { iconUrl: badges[hit.apiHost]!.iconUrl }
                    : {})}
                />
              </View>
              <View className='flex-1 mr-3'>
                <Text size='base'>{hit.domain}</Text>
                {signedInHosts.has(hit.apiHost) ? (
                  <Text size='sm' color='muted' className='mt-0.5'>
                    {t('settings.addCredential.alreadySignedIn')}
                  </Text>
                ) : null}
              </View>
              <Text size='xl' color='muted'>
                {'›'}
              </Text>
            </Pressable>
          </React.Fragment>
        ))}
      </View>
    );
  }

  return (
    <Screen title={t('settings.addCredential.title')}>
      <View className='mb-4'>
        <Input
          value={text}
          onChangeText={setText}
          placeholder={t('settings.addCredential.placeholder')}
          autoFocus
          autoCapitalize='none'
          autoCorrect={false}
          autoComplete='off'
          keyboardType='url'
          returnKeyType='search'
          spellCheck={false}
          accessibilityLabel={t('settings.addCredential.placeholder')}
          testID='add-credential-search'
        />
      </View>
      {body}
    </Screen>
  );
}
