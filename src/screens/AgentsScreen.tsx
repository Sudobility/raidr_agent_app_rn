/**
 * Agents screen — the user's conversations and saved agents.
 *
 * Two sections: ongoing conversations (multi-turn sessions) and saved agents
 * (reusable one-shot runs). "New conversation" in the header starts a session;
 * saved agents are created with "Save as agent" on a finished run. A list when
 * narrow, tiles when wide.
 */

import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Text, Button } from '@sudobility/components-rn';
import {
  SavedAgentCard,
  SectionLabel,
  SessionCard,
} from '@sudobility/raidr_agent_ui';
import { useTranslation } from 'react-i18next';
import Screen from '@/components/layout/Screen';
import TileGrid from '@/components/layout/TileGrid';
import { useSavedAgentsStore } from '@/stores/savedAgentsStore';
import { useSessionsStore } from '@/stores/sessionsStore';
import { trackScreenView, trackButtonClick } from '@/analytics';
import type { AgentsScreenProps } from '@/navigation/types';

export default function AgentsScreen({ navigation }: AgentsScreenProps) {
  const { t } = useTranslation();
  const agents = useSavedAgentsStore(s => s.agents);
  const sessions = useSessionsStore(s => s.sessions);
  const createSession = useSessionsStore(s => s.create);

  useEffect(() => {
    trackScreenView('Agents');
  }, []);

  const startConversation = () => {
    trackButtonClick('session_new');
    const id = createSession();
    navigation.navigate('Session', { sessionId: id });
  };

  const empty = agents.length === 0 && sessions.length === 0;
  const showHeadings = agents.length > 0 && sessions.length > 0;

  return (
    <Screen
      title={t('agents.title')}
      layout='list'
      hideBack
      headerRight={
        <Button
          variant='ghost'
          size='sm'
          onPress={startConversation}
          accessibilityLabel={t('session.new')}
        >
          {t('session.new')}
        </Button>
      }
    >
      {empty ? (
        <Text size='base' color='muted' className='px-1'>
          {t('agents.empty')}
        </Text>
      ) : null}

      {sessions.length > 0 ? (
        <View className='mb-6'>
          {showHeadings ? <SectionLabel className='mb-2 mt-1'>{t('session.heading')}</SectionLabel> : null}
          <TileGrid>
            {sessions.map(s => (
              <SessionCard
                key={s.id}
                title={s.title}
                turnCount={s.turns.length}
                updatedAt={s.updatedAt}
                onClick={() =>
                  navigation.navigate('Session', { sessionId: s.id })
                }
              />
            ))}
          </TileGrid>
        </View>
      ) : null}

      {agents.length > 0 ? (
        <View>
          {showHeadings ? <SectionLabel className='mb-2 mt-1'>{t('agents.heading')}</SectionLabel> : null}
          <TileGrid>
            {agents.map(agent => (
              <SavedAgentCard
                key={agent.id}
                name={agent.name}
                request={agent.request}
                siteCount={agent.sites.length}
                scheduled={!!agent.schedule?.enabled}
                onClick={() =>
                  navigation.navigate('AgentDetail', { id: agent.id })
                }
              />
            ))}
          </TileGrid>
        </View>
      ) : null}
    </Screen>
  );
}
