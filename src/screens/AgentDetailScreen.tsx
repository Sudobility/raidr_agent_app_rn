/**
 * Agent detail — run, rename or delete one saved agent.
 *
 * "Run now" re-prepares the agent's stored intent and sites, seeds the shared
 * run-flow store and opens the Results screen on the Ask tab, where the run
 * streams and lands in History exactly like an interactive run. Scheduling is
 * added in a later phase; this screen shows an agent's schedule state only.
 */

import React, { useState } from 'react';
import { Text } from '@sudobility/components-rn';
import { useTranslation } from 'react-i18next';
import {
  AgentDetailView,
  AgentNameModal,
  ScheduleModal,
} from '@sudobility/raidr_agent_ui';
import Screen from '@/components/layout/Screen';
import { useSavedAgentsStore } from '@/stores/savedAgentsStore';
import { useAgentClient } from '@/hooks/useAgentClient';
import { useAuth } from '@/context/AuthContext';
import { prepareAndSeedSavedAgent } from '@/lib/agentRun';
import { runAutonomousAgent } from '@/lib/autonomousRun';
import { touchAgent } from '@/lib/savedAgent';
import { computeNextRun } from '@/lib/schedule';
import type { AgentSchedule } from '@sudobility/raidr_agent_types';
import type { AgentEvent } from '@/lib/agentEngine/types';
import { trackButtonClick } from '@/analytics';
import type { AgentDetailScreenProps } from '@/navigation/types';

export default function AgentDetailScreen({
  route,
  navigation,
}: AgentDetailScreenProps) {
  const { t } = useTranslation();
  const { id } = route.params;

  const agent = useSavedAgentsStore(s => s.agents.find(a => a.id === id));
  const upsert = useSavedAgentsStore(s => s.upsert);
  const remove = useSavedAgentsStore(s => s.remove);

  const client = useAgentClient();
  const { getToken } = useAuth();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [runEvents, setRunEvents] = useState<AgentEvent[]>([]);
  const [runSummary, setRunSummary] = useState<string | null>(null);

  if (!agent) {
    return (
      <Screen title={t('agents.detailTitle')}>
        <Text size='base' color='muted'>
          {t('agents.notFound')}
        </Text>
      </Screen>
    );
  }

  const isAutonomous = agent.mode === 'autonomous';

  const runNow = async () => {
    trackButtonClick('agent_run_now');
    setBusy(true);
    setError(null);
    try {
      if (isAutonomous) {
        setRunEvents([]);
        setRunSummary(null);
        const result = await runAutonomousAgent(client, getToken, agent, {
          onEvent: event => setRunEvents(prev => [...prev, event]),
        });
        setRunSummary(result.summary);
      } else {
        await prepareAndSeedSavedAgent(client, getToken, agent);
        navigation.getParent()?.navigate('AskTab', { screen: 'Results' });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const setAutonomous = (on: boolean) => {
    upsert(touchAgent({ ...agent, mode: on ? 'autonomous' : 'retrieval' }));
  };

  const rename = (name: string) => {
    upsert(touchAgent({ ...agent, name }));
    setRenaming(false);
  };

  const saveSchedule = (schedule: AgentSchedule | null) => {
    trackButtonClick('agent_schedule_save');
    upsert(touchAgent({ ...agent, schedule }));
    setScheduling(false);
  };

  const deleteAgent = () => {
    trackButtonClick('agent_delete');
    remove(agent.id);
    navigation.goBack();
  };

  return (
    <Screen title={agent.name}>
      <AgentDetailView
        request={agent.request}
        sites={agent.sites.map(site => site.apiHost)}
        autonomous={isAutonomous}
        onAutonomousChange={setAutonomous}
        schedule={agent.schedule ?? null}
        nextRunAt={
          agent.schedule?.enabled
            ? computeNextRun(agent.schedule, Date.now())
            : null
        }
        error={error}
        busy={busy}
        runEvents={runEvents}
        runSummary={runSummary}
        onRunNow={runNow}
        onSchedule={() => setScheduling(true)}
        onRename={() => setRenaming(true)}
        onDelete={deleteAgent}
      />

      <AgentNameModal
        visible={renaming}
        title={t('agents.renameTitle')}
        initialName={agent.name}
        submitLabel={t('agents.rename')}
        onSubmit={rename}
        onClose={() => setRenaming(false)}
      />

      <ScheduleModal
        visible={scheduling}
        schedule={agent.schedule}
        onSubmit={saveSchedule}
        onClose={() => setScheduling(false)}
      />
    </Screen>
  );
}
