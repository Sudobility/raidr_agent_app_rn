/**
 * Navigation type definitions
 */
import type { NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type {
  BestData,
  ResultGroup,
  ResultItem,
} from '@sudobility/raidr_agent_types';
import type { ResultCopy } from '@/lib/results';
import type { Coordinates } from '@/stores/runFlowStore';
import type { PermissionKind } from '@/lib/permissionKinds';

/** Result detail: the item, and why it was picked when it is the best one. */
export type ResultDetailParams = {
  item: ResultItem;
  reason?: string;
  locationRequest?: boolean;
};

/** Where to get a merged result: its copies, one per listing. */
export type ResultSourcesParams = {
  copies: ResultCopy[];
  locationRequest?: boolean;
};

/** Every result of a run, as a list (the "See all N results" step). */
export type AllResultsParams = {
  results: ResultItem[];
  groups?: ResultGroup[];
  best?: BestData | null;
  locationRequest?: boolean;
  userLocation?: Coordinates | null;
};

/** The screen to continue to after a permission screen (same stack). */
export type NextRoute = { name: string; params?: Record<string, unknown> };

/** A permission screen: which permission, and where to go once allowed. */
export type PermissionParams = { kind: PermissionKind; next: NextRoute };

/**
 * Sign in to a site in a web view. `purpose: 'credential'` (Settings → Add
 * credential) only stores the sign-in; the default also selects the site
 * for the run being prepared.
 */
export type LoginParams = { apiHost: string; purpose?: 'run' | 'credential' };

export type AskStackParamList = {
  Ask: undefined;
  Permission: PermissionParams;
  Sites: undefined;
  Prepare: undefined;
  Login: LoginParams;
  Results: undefined;
  AllResults: AllResultsParams;
  ResultSources: ResultSourcesParams;
  ResultDetail: ResultDetailParams;
};

export type HistoryStackParamList = {
  History: undefined;
  HistoryRun: { runId: string; request: string };
  AllResults: AllResultsParams;
  ResultSources: ResultSourcesParams;
  ResultDetail: ResultDetailParams;
};

export type AgentsStackParamList = {
  Agents: undefined;
  AgentDetail: { id: string };
  Session: { sessionId: string };
};

/** Settings → Credentials → Add credential: find a site, then sign in. */
export type AddCredentialStackParamList = {
  FindSite: undefined;
  Login: LoginParams;
};

export type FindSiteScreenProps = NativeStackScreenProps<
  AddCredentialStackParamList,
  'FindSite'
>;

export type SettingsStackParamList = {
  Settings: undefined;
  ApiKeys: undefined;
};

// Root tab param list
export type RootTabParamList = {
  AskTab: NavigatorScreenParams<AskStackParamList>;
  AgentsTab: NavigatorScreenParams<AgentsStackParamList>;
  HistoryTab: NavigatorScreenParams<HistoryStackParamList>;
  SettingsTab: NavigatorScreenParams<SettingsStackParamList>;
};

// Screen props types — Ask stack
export type AskScreenProps = NativeStackScreenProps<AskStackParamList, 'Ask'>;
export type SitesScreenProps = NativeStackScreenProps<
  AskStackParamList,
  'Sites'
>;
export type PrepareScreenProps = NativeStackScreenProps<
  AskStackParamList,
  'Prepare'
>;
export type PermissionScreenProps = NativeStackScreenProps<
  AskStackParamList,
  'Permission'
>;
/**
 * The Login screen runs in the Ask stack and in Add credential's stack, so
 * its props are only what it uses.
 */
export type LoginScreenProps = {
  route: { params: LoginParams };
  navigation: { goBack: () => void };
};
export type ResultsScreenProps = NativeStackScreenProps<
  AskStackParamList,
  'Results'
>;

// Screen props types — Agents stack
export type AgentsScreenProps = NativeStackScreenProps<
  AgentsStackParamList,
  'Agents'
>;
export type AgentDetailScreenProps = NativeStackScreenProps<
  AgentsStackParamList,
  'AgentDetail'
>;
export type SessionScreenProps = NativeStackScreenProps<
  AgentsStackParamList,
  'Session'
>;

// Screen props types — History stack
export type HistoryScreenProps = NativeStackScreenProps<
  HistoryStackParamList,
  'History'
>;
export type HistoryRunScreenProps = NativeStackScreenProps<
  HistoryStackParamList,
  'HistoryRun'
>;

export type SettingsScreenProps = NativeStackScreenProps<
  SettingsStackParamList,
  'Settings'
>;

export type ApiKeysScreenProps = NativeStackScreenProps<
  SettingsStackParamList,
  'ApiKeys'
>;

// Tab screen props
export type SettingsTabProps = BottomTabScreenProps<
  RootTabParamList,
  'SettingsTab'
>;

// Utility type for navigation prop
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootTabParamList {}
  }
}
