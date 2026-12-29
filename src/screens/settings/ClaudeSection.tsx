/**
 * The Claude section: the link to the Claude plugin for this account's API
 * (`@sudobility/mcp_pages`), read from `GET <API>/mcp/info`. A plugin is
 * installed on a computer, so the section shares the link rather than
 * downloading it here. It needs no login: the download holds no credential,
 * and Claude asks the user to sign in when it first connects.
 *
 * The section scrolls itself (the page does not) and the page brings its own
 * heading, so its host shows it without the pane's scroll view and title
 * (`detailScrolls`). The bottom padding clears the tab bar, as the pane's own
 * scroll view does.
 */

import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { McpConnectPage } from '@sudobility/mcp_pages';
import { env } from '@/config/env';
import { APP_NAME } from '@/config/constants';
import { useTabBarHeight } from '@/hooks/useTabBarHeight';
import { trackButtonClick } from '@/analytics';

export default function ClaudeSection() {
  const bottom = useTabBarHeight() + 24;

  return (
    <ScrollView
      style={styles.full}
      contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
    >
      <McpConnectPage
        apiUrl={env.API_URL}
        productName={APP_NAME}
        onAction={action => trackButtonClick(`mcp_${action}`)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 24 },
});
