import type {
  RaidrAgentClient,
  TokenGetter,
} from '@sudobility/raidr_agent_client';
import type { IntentRequest } from '@sudobility/raidr_agent_types';
import { connectedHosts } from './keyProviders';
import { listToolApiKeyHosts } from './toolApiKeys';
import { understandRequest } from './agentFlow';

export type IntentMethod = 'site_api' | 'site_mcp' | 'free_api';

/** Old API responses are site-only. Do not infer a method from a URL or title. */
export function methodOf(source: object): IntentMethod {
  const method = (source as { executionMethod?: unknown }).executionMethod;
  return method === 'site_mcp' || method === 'free_api' ? method : 'site_api';
}

/** One snapshot of host names for Intent and Route. No key values are read. */
export async function understandWithProviders(
  client: RaidrAgentClient,
  getToken: TokenGetter,
  body: IntentRequest,
  resolve?: (saved: string[]) => Promise<string[]>
) {
  const saved = await listToolApiKeyHosts();
  let hosts: string[] = [];
  if (saved.length) {
    try {
      if (resolve) hosts = await resolve(saved);
      else {
        const result = await client.listKeyProviders((await getToken()) ?? '');
        if (result.success) hosts = connectedHosts(result.data ?? [], saved);
      }
    } catch {
      // The provider list is optional for public APIs, site tools and MCP.
    }
  }
  const connections = hosts.length ? { connectedProviders: hosts } : {};
  const understood = await understandRequest(client, getToken, {
    ...body,
    ...connections,
  });
  return { ...understood, connections };
}
