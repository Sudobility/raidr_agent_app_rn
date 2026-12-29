/**
 * `@sudobility/raidr_agent_ui` on React Native: the shared components render
 * with the app's `@sudobility/components-rn` (through `@sudobility/ui`) and
 * answer a press with the web handler names they are written with.
 */
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import type { ResultItem } from '@sudobility/raidr_agent_types';
import {
  AgentDetailView,
  ResultCard,
  ResultDetailView,
  SettingsGroup,
  SettingsRow,
  SiteIcon,
  SiteStatusCard,
  SiteToggleCard,
} from '@sudobility/raidr_agent_ui';

function render(node: React.ReactElement): ReactTestRenderer {
  let tree: ReactTestRenderer | undefined;
  act(() => {
    tree = create(node);
  });
  return tree!;
}

const text = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());

/** Presses the first native pressable whose accessible name is `label`. */
function press(tree: ReactTestRenderer, label: string) {
  const [target] = tree.root.findAll(
    n =>
      typeof n.props?.onPress === 'function' &&
      (n.props.accessibilityLabel === label || n.props['aria-label'] === label)
  );
  if (!target) throw new Error(`nothing labelled ${label}`);
  act(() => {
    target.props.onPress({ nativeEvent: {} });
  });
}

const item = {
  id: 'r1',
  apiHost: 'api.lu.ma',
  siteTitle: 'Luma API',
  title: 'Jazz night',
  summary: 'Live jazz',
  fields: [{ label: 'Price', value: '$20' }],
  pageUrl: 'https://lu.ma/jazz',
} as ResultItem;

it('renders a result card and opens it', () => {
  const onClick = jest.fn();
  const tree = render(
    <ResultCard
      item={item}
      sites={[{ apiHost: 'api.lu.ma', domain: 'luma.com' }]}
      onClick={onClick}
      locationText='Blue Note'
    />
  );
  expect(text(tree)).toContain('Jazz night');
  expect(text(tree)).toContain('Blue Note');
  press(tree, 'Jazz night, luma.com');
  expect(onClick).toHaveBeenCalledTimes(1);
});

it('renders a result in full and opens its page', () => {
  const onOpenUrl = jest.fn();
  const tree = render(
    <ResultDetailView item={item} siteName='luma.com' onOpenUrl={onOpenUrl} />
  );
  expect(text(tree)).toContain('$20');
  press(tree, 'Open on luma.com');
  expect(onOpenUrl).toHaveBeenCalledWith('https://lu.ma/jazz', 'site');
});

it('toggles a site and offers a retry', () => {
  const onToggle = jest.fn();
  const onRetry = jest.fn();
  const tree = render(
    <>
      <SiteToggleCard domain='luma.com' meta='m' checked onToggle={onToggle} />
      <SiteStatusCard
        name='luma.com'
        status='failed'
        retry={{ credential: 'sign_in', onRetry }}
      />
    </>
  );
  press(tree, 'luma.com');
  press(tree, 'Sign in to luma.com and retry');
  expect(onToggle).toHaveBeenCalledTimes(1);
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it('renders an agent, a site icon fallback and a settings group', () => {
  const onRunNow = jest.fn();
  const tree = render(
    <>
      <SiteIcon domain='luma.com' size={28} />
      <SettingsGroup title='Account'>
        <SettingsRow label='Email' />
      </SettingsGroup>
      <AgentDetailView
        request='jazz this week'
        sites={['api.lu.ma']}
        autonomous={false}
        onAutonomousChange={() => {}}
        onRunNow={onRunNow}
        onSchedule={() => {}}
        onRename={() => {}}
        onDelete={() => {}}
      />
    </>
  );
  for (const s of [
    '"L"',
    'Account',
    'Email',
    'jazz this week',
    'Not scheduled',
  ]) {
    expect(text(tree)).toContain(s);
  }
  const [run] = tree.root.findAll(
    n =>
      typeof n.props?.onPress === 'function' &&
      n.findAll(c => c.props?.children === 'Run now').length > 0
  );
  act(() => {
    run!.props.onPress({ nativeEvent: {} });
  });
  expect(onRunNow).toHaveBeenCalled();
});
