/**
 * The Claude section with the real `@sudobility/mcp_pages` page and the real
 * `@sudobility/components-rn` components (through `@sudobility/ui`): the
 * phone layout, its share action and its analytics.
 */
import React from 'react';
import { Share } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('@/hooks/useTabBarHeight', () => ({ useTabBarHeight: () => 0 }));
jest.mock('@/analytics', () => ({ trackButtonClick: jest.fn() }));

import ClaudeSection from '../ClaudeSection';
import { trackButtonClick } from '@/analytics';

const INFO = {
  name: 'raidr',
  title: 'raidr agent',
  description: '',
  version: '1.0.0',
  mcp_url: 'http://localhost:8038/mcp',
  plugin_url: 'http://localhost:8038/mcp/plugin.zip',
  auth: 'oauth',
  tool_count: 3,
  skills: [{ name: 'raidr-skill', description: 'Use it.' }],
  install: { claude_code_mcp: 'claude mcp add raidr' },
};

const texts = (tree: ReactTestRenderer) =>
  tree.root
    .findAll(n => (n.type as unknown) === 'Text')
    .map(n => [n.props.children].flat().join(''));

beforeEach(() => {
  (global as { fetch?: unknown }).fetch = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ success: true, data: INFO }),
  }));
});

it('renders the phone layout from the real components and shares the link', async () => {
  const share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({ action: Share.sharedAction });
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<ClaudeSection />);
  });
  await act(async () => {});

  const shown = texts(tree);
  expect(shown).toContain('Send plugin link');
  expect(shown).toContain('Download here');
  expect(shown).toContain('raidr-skill');
  expect(shown).not.toContain('Download plugin');

  const sendButton = tree.root.find(
    n =>
      typeof n.props.onPress === 'function' &&
      n.props.accessibilityRole === 'button' &&
      n.findAll(c => [c.props.children].flat().join('') === 'Send plugin link')
        .length > 0
  );
  await act(async () => {
    sendButton.props.onPress({ nativeEvent: {} });
  });
  expect(share).toHaveBeenCalledWith({
    message:
      'raidr agent plugin for Claude: http://localhost:8038/mcp/plugin.zip',
    url: 'http://localhost:8038/mcp/plugin.zip',
  });
  expect(trackButtonClick).toHaveBeenCalledWith('mcp_share_plugin');

  const download = tree.root.find(
    n =>
      typeof n.props.onPress === 'function' &&
      n.props.accessibilityRole === 'link'
  );
  expect(download).toBeTruthy();
});
