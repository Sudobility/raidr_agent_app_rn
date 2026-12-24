import type {
  RaidrAgentClient,
  TokenGetter,
} from '@sudobility/raidr_agent_client';
import type { SiteContext } from '@sudobility/raidr_agent_types';
import {
  DirectSiteConnector,
  type FetchLike,
  type SiteConnector,
} from '@sudobility/raidr_agent_lib/runner';
import type { SiteSource } from './siteCatalog';
import { methodOf } from './intentSources';
import { getToolApiKey } from './toolApiKeys';
import { getSiteToken } from './secureStorage';

/** Read credentials only when the agent actually invokes a host's tools. */
async function credential(host: string, context: SiteContext) {
  const method = methodOf(context);
  if (method === 'site_mcp') return undefined;
  if (context.manifest.auth.credentialType === 'api_key') {
    return (await getToolApiKey(host)) ?? undefined;
  }
  if (method === 'free_api') return undefined;
  return (await getSiteToken(host)) ?? (await getToolApiKey(host)) ?? undefined;
}

/**
 * Ordinary site manifests describe their wire requests. Reviewed providers
 * describe logical arguments, so only the server adapter can execute them.
 */
export function intentConnector(
  client: RaidrAgentClient,
  getToken: TokenGetter,
  catalog: SiteSource,
  signal?: AbortSignal
): SiteConnector {
  const direct = new DirectSiteConnector({
    catalog,
    fetch: globalThis.fetch as unknown as FetchLike,
  });
  return {
    async open(apiHost) {
      const context = await catalog.context(apiHost);
      const { manifest } = context;
      if (manifest.apiHost !== apiHost)
        throw new Error('Unexpected provider manifest');
      const method = methodOf(context);
      if (
        method === 'site_api' &&
        manifest.source?.bundleName === 'intent-providers'
      )
        throw new Error('Provider requires a newer server');
      const key = await credential(apiHost, context);
      if (method === 'site_api') return direct.open(apiHost, key);
      if (manifest.auth.credentialType === 'api_key' && !key)
        throw new Error('Add this provider’s key in Settings');
      const endpoint = client.runsUrl();
      if (!endpoint.endsWith('/runs'))
        throw new Error('Unexpected agent endpoint');
      const tools = new Set(manifest.tools.map(t => t.name));
      const used = new Set<string>();
      let continuation: string | undefined;
      let exhausted = false;
      return {
        async callTool(tool, args) {
          if (!tools.has(tool))
            return { ok: false, text: 'Unknown provider tool' };
          if (exhausted) return { ok: false, text: 'Provider quota reached' };
          const fingerprint = JSON.stringify([
            tool,
            Object.entries(args).sort(([a], [b]) => a.localeCompare(b)),
          ]);
          if (used.has(fingerprint))
            return {
              ok: false,
              text: 'This lookup has already been requested',
            };
          const token = await getToken();
          if (!token) throw new Error('Sign in first');
          used.add(fingerprint);
          const response = await fetch(
            endpoint.replace(/\/runs$/, '/providers/call'),
            {
              method: 'POST',
              redirect: 'error',
              credentials: 'omit',
              signal,
              headers: {
                Authorization: 'Bearer ' + token,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ apiHost, tool, args, key, continuation }),
            }
          );
          if (!response.ok)
            return {
              ok: false,
              text: 'Provider call failed',
              httpStatus: response.status,
            };
          const data = await response.json();
          if (typeof data.continuation === 'string')
            continuation = data.continuation;
          if ([402, 429].includes(data.httpStatus)) exhausted = true;
          return {
            ok: data.ok === true,
            text: typeof data.text === 'string' ? data.text : '',
            httpStatus: data.httpStatus,
          };
        },
        async close() {
          used.clear();
          continuation = undefined;
        },
      };
    },
  };
}
