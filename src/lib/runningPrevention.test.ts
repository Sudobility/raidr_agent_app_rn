import {catalogHints, preferReadTools} from './routeHosts';

test('running prevention articles keep searchable condition coverage within budget', () => {
  const request = {language: 'en', location_needed: false, labels: ['running', 'health'],
    intent: 'how_to_information', resultKind: 'article', requestText: 'How to prevent shin splints when running'};
  const hosts = ['www.outsideonline.com', 'www.stjude.org', 'www.active.com'];
  const guide = {apiHost: 'en.wikipedia.org', tools: [{name: 'search_articles'}]};
  const servers = hosts.map(apiHost => ({apiHost, tools: [{name: 'list_recent_articles'}]}));
  expect(catalogHints(hosts, request)).toEqual([guide.apiHost, ...hosts.slice(0, 2)]);
  expect(preferReadTools([...servers, guide], request, [])[2]).toBe(guide);
  for (const change of [{language: 'zh'}, {location_needed: true}, {requestText: 'Running shoes'}]) {
    expect(catalogHints(hosts, {...request, ...change})).toEqual(hosts);
  }
});
