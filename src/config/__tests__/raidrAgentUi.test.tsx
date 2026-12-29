/**
 * The app's i18n mapped onto `@sudobility/raidr_agent_ui`'s texts gives the
 * library's English defaults, so moving the texts behind the provider changed
 * nothing on screen.
 */
import React from 'react';
import { act, create } from 'react-test-renderer';
import {
  DEFAULT_RAIDR_AGENT_TEXTS,
  useTexts,
  type RaidrAgentTexts,
} from '@sudobility/raidr_agent_ui';
import i18n from '@/i18n';
import { RaidrAgentUiHost } from '../raidrAgentUi';

jest.mock('react-native-localize', () => ({
  getLocales: () => [{ languageCode: 'en' }],
}));

it('maps the English texts onto the library defaults', async () => {
  await i18n.changeLanguage('en');
  let texts: RaidrAgentTexts | undefined;
  function Probe() {
    texts = useTexts();
    return null;
  }
  act(() => {
    create(
      <RaidrAgentUiHost>
        <Probe />
      </RaidrAgentUiHost>
    );
  });
  expect(texts).toEqual(DEFAULT_RAIDR_AGENT_TEXTS);
});
