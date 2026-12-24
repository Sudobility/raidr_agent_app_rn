/**
 * AI screen: the engine selector drives the aiEngine setting, CLI engines are
 * disabled off-desktop, and Tool API keys still save.
 */
import React from 'react';
import { Linking } from 'react-native';
import { connectedHosts, type GuidedProvider } from '@/lib/keyProviders';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Tabs, TabsTrigger } from '@sudobility/components-rn';
import ApiKeysScreen from '../ApiKeysScreen';
import type { ApiKeysScreenProps } from '@/navigation/types';
import { useSettingsStore } from '@/stores/settingsStore';
import { saveToolApiKey } from '@/lib/toolApiKeys';

let mockSupported = true;
let mockProviders: GuidedProvider[] = [];

jest.mock('@/native/cliAgent', () => ({
  cliAgentSupported: () => mockSupported,
  getCliAgentBridge: () => null,
}));
jest.mock('@/lib/toolApiKeys', () => ({
  listToolApiKeyHosts: jest.fn(() => Promise.resolve([])),
  saveToolApiKey: jest.fn(() => Promise.resolve()),
  deleteToolApiKey: jest.fn(() => Promise.resolve()),
  normalizeApiHost: (h: string) => h.trim().toLowerCase(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/hooks/useTabBarHeight', () => ({ useTabBarHeight: () => 0 }));
jest.mock('@/hooks/useKeyProviders', () => ({
  useKeyProviders: () => ({
    providers: mockProviders,
    byHost: {},
    isLoading: false,
    isError: false,
  }),
}));
jest.mock('@/analytics', () => ({
  trackScreenView: jest.fn(),
  trackButtonClick: jest.fn(),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@react-navigation/native', () => ({
  useTheme: () => ({ dark: false }),
  useFocusEffect: (effect: () => void) =>
    require('react').useEffect(effect, [effect]),
  useNavigation: () => ({ canGoBack: () => false, goBack: jest.fn() }),
}));

const props = {} as ApiKeysScreenProps;
const mounted: ReactTestRenderer[] = [];

async function render(): Promise<ReactTestRenderer> {
  let tree: ReactTestRenderer | undefined;
  await act(async () => {
    tree = create(<ApiKeysScreen {...props} />);
  });
  mounted.push(tree!);
  return tree!;
}

function trigger(tree: ReactTestRenderer, value: string) {
  return tree.root
    .findAllByType(TabsTrigger)
    .find(n => n.props.value === value)!;
}

afterEach(() => {
  act(() => {
    mounted.splice(0).forEach(tree => tree.unmount());
  });
});

beforeEach(() => {
  mockSupported = true;
  mockProviders = [];
  useSettingsStore.getState().reset();
  (saveToolApiKey as jest.Mock).mockClear();
});

describe('ApiKeysScreen', () => {
  it('offers the three engines and defaults to raidr', async () => {
    const tree = await render();
    const values = tree.root.findAllByType(TabsTrigger).map(n => n.props.value);
    expect(values).toEqual(['raidr', 'claude', 'codex']);
    expect(useSettingsStore.getState().aiEngine).toBe('raidr');
  });

  it('selects a CLI engine through the Tabs control', async () => {
    const tree = await render();
    const tabs = tree.root.findByType(Tabs);
    act(() => tabs.props.onValueChange('codex'));
    expect(useSettingsStore.getState().aiEngine).toBe('codex');
  });

  it('disables CLI engines and warns when not on desktop', async () => {
    mockSupported = false;
    const tree = await render();
    expect(trigger(tree, 'raidr').props.disabled).toBeFalsy();
    expect(trigger(tree, 'claude').props.disabled).toBe(true);
    expect(trigger(tree, 'codex').props.disabled).toBe(true);
  });

  it('saves a Tool API key', async () => {
    const tree = await render();
    const host = tree.root.find(n => n.props.testID === 'tool-api-key-host');
    const value = tree.root.find(n => n.props.testID === 'tool-api-key-value');
    const saveBtn = tree.root.find(n => n.props.testID === 'tool-api-key-save');
    act(() => host.props.onChangeText('places.googleapis.com'));
    act(() => value.props.onChangeText('sk-tool'));
    await act(async () => {
      await saveBtn.props.onPress();
    });
    expect(saveToolApiKey).toHaveBeenCalledWith(
      'places.googleapis.com',
      'sk-tool'
    );
  });
});

it('shows free plans first and binds the secure input to one reviewed host', async () => {
  const provider = {
    title: 'MobileAPI',
    apiHost: 'api.mobileapi.dev',
    authStyle: 'header' as const,
    freePlan: true,
    categories: ['tech'],
    keyUrl: 'https://mobileapi.dev/',
    pricingUrl: 'https://mobileapi.dev/pricing/',
  };
  mockProviders = [
    provider,
    { ...provider, apiHost: 'legacy.example', freePlan: false },
  ];
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  try {
    const tree = await render();
    const find = (id: string) => tree.root.find(n => n.props.testID === id);
    expect(
      tree.root.findAll(n => n.props.testID === 'provider-legacy.example')
    ).toHaveLength(0);
    act(() => find('provider-filter-tech').props.onPress());
    act(() => find('provider-search').props.onChangeText('mobile'));
    act(() => find('get-key-api.mobileapi.dev').props.onPress());
    expect(open).toHaveBeenCalledWith(provider.keyUrl);
    act(() => find('limits-api.mobileapi.dev').props.onPress());
    expect(open).toHaveBeenCalledWith(provider.pricingUrl);
    act(() => find('add-key-api.mobileapi.dev').props.onPress());
    expect(find('key-api.mobileapi.dev').props.secureTextEntry).toBe(true);
    act(() => find('key-api.mobileapi.dev').props.onChangeText('dummy'));
    await act(async () => {
      await find('save-api.mobileapi.dev').props.onPress();
    });
    expect(saveToolApiKey).toHaveBeenCalledWith(provider.apiHost, 'dummy');
    expect(
      connectedHosts(mockProviders, [
        'legacy.example',
        'custom.example',
        provider.apiHost,
      ])
    ).toEqual([provider.apiHost]);
    act(() => find('provider-filter-other').props.onPress());
    expect(find('provider-legacy.example')).toBeDefined();
  } finally {
    open.mockRestore();
  }
});
