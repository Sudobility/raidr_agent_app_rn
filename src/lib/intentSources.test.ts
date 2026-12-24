import type { RaidrAgentClient } from '@sudobility/raidr_agent_client';
import type { SiteSource } from './siteCatalog';
import { intentConnector } from './intentConnector';
import { methodOf, understandWithProviders } from './intentSources';
import { routedServersToCandidates } from './agentFlow';
import { getToolApiKey } from './toolApiKeys';
import { getSiteToken } from './secureStorage';
import { buildMultiSiteToolset } from './agentEngine/multiSite';

jest.mock('react-native-fetch-api', () => ({ fetch: jest.fn() }));
jest.mock('./toolApiKeys', () => ({
  getToolApiKey: jest.fn(async () => 'device-secret'),
  listToolApiKeyHosts: async () => ['api.mobileapi.dev', 'custom.host'],
}));
jest.mock('./secureStorage', () => ({
  getSiteToken: jest.fn(async () => 'site-token'),
}));
const mockOpen = jest.fn(async () => ({
  callTool: jest.fn(),
  close: jest.fn(),
}));
jest.mock('@sudobility/raidr_agent_lib/runner', () => ({
  DirectSiteConnector: jest.fn().mockImplementation(() => ({ open: mockOpen })),
}));
const client = {
  runsUrl: () => 'https://agent.example/api/v1/runs',
  listKeyProviders: jest.fn(async () => ({
    success: true,
    data: [{ apiHost: 'api.mobileapi.dev', freePlan: true }],
  })),
  understandIntent: jest.fn(async () => ({
    success: true,
    data: { intent: {}, candidates: [] },
  })),
} as unknown as RaidrAgentClient;
const getToken = async () => 'session';
function source(executionMethod: string, apiHost: string, key = false) {
  const manifest = {
    apiHost,
    auth: key ? { credentialType: 'api_key' } : { style: 'none' },
    tools: [
      {
        name: 'lookup',
        description: 'tool',
        request: { method: 'POST' },
        inputSchema: {},
      },
    ],
  };
  return {
    manifest: async () => manifest,
    context: async () => ({ executionMethod, manifest }),
  } as unknown as SiteSource;
}
const original = global.fetch;
const send = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = send;
});
afterEach(() => {
  global.fetch = original;
});

it('only exposes reviewed saved host names to intent and route', async () => {
  const result = await understandWithProviders(client, getToken, {
    request: 'Compare two phones',
  });
  expect(result.connections).toEqual({
    connectedProviders: ['api.mobileapi.dev'],
  });
  expect(client.understandIntent).toHaveBeenCalledWith(
    { request: 'Compare two phones', ...result.connections },
    'session'
  );
  expect(getToolApiKey).not.toHaveBeenCalled();
  await understandWithProviders(
    client,
    getToken,
    { request: 'holidays' },
    async () => {
      throw new Error('offline');
    }
  );
  expect(client.understandIntent).toHaveBeenLastCalledWith(
    { request: 'holidays' },
    'session'
  );
});
it('keeps source methods through the site selection step', () => {
  const methods = ['site_mcp', 'free_api', 'site_api'] as const;
  const servers = methods.map(executionMethod => ({
    executionMethod,
    apiHost: executionMethod + '.example',
    tools: [],
    title: '',
    description: '',
    labels: [],
    authStyle: 'none' as const,
    satisfied: true,
  }));
  expect(
    routedServersToCandidates({ request: 'example', servers }).map(methodOf)
  ).toEqual(methods);
  expect(methodOf({})).toBe('site_api');
});
it('leaves normal site requests on the direct connector', async () => {
  const catalog = source('site_api', 'shop.example');
  await intentConnector(client, getToken, catalog).open('shop.example');
  expect(mockOpen).toHaveBeenCalledWith('shop.example', 'site-token');
  expect(send).not.toHaveBeenCalled();
});
it.each(['site_mcp', 'free_api'])(
  'runs %s through the authenticated adapter without a site token',
  async method => {
    const host =
      method === 'site_mcp' ? 'learn.microsoft.com' : 'api.mobileapi.dev';
    const catalog = source(method, host, method === 'free_api');
    const context = await catalog.context(host);
    const tools = buildMultiSiteToolset([
      {
        slug: 'test',
        apiHost: host,
        manifest: context.manifest,
        readOnly: methodOf(context) !== 'site_api',
      },
    ]);
    expect(tools.find(t => t.name === 'test__lookup')?.kind).toBe('read');
    const session = await intentConnector(client, getToken, catalog).open(host);
    send.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ok: true, text: 'answer' }),
    });
    expect((await session.callTool('lookup', { query: 'x' })).text).toBe(
      'answer'
    );
    expect((await session.callTool('lookup', { query: 'x' })).ok).toBe(false);
    expect((await session.callTool('other', {})).ok).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0];
    expect(url).toBe('https://agent.example/api/v1/providers/call');
    expect(init.headers.Authorization).toBe('Bearer session');
    expect(JSON.parse(init.body)).toEqual({
      apiHost: host,
      tool: 'lookup',
      args: { query: 'x' },
      ...(method === 'free_api' ? { key: 'device-secret' } : {}),
    });
    expect(getSiteToken).not.toHaveBeenCalled();
    expect(getToolApiKey).toHaveBeenCalledTimes(method === 'free_api' ? 1 : 0);
    await session.close();
  }
);
