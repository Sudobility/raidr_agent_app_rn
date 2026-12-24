import { catalogHints, rankLocalDirectory } from './routeHosts';

test.each([
  ['KR', 'home_staging_service', 'home-services', 'api.soomgo.com', 'search_pros'],
  ['SG', 'store_search', 'audio-equipment', 'photon.komoot.io', 'search_places_near'],
])('nearby specialist in %s requires a matching search', (country, intent, label, host, name) => {
  const request = { intent, labels: [label], location_needed: true, resultKind: 'place', where: {kind: 'current'} };
  const hosts = ['a', 'b', 'c'];
  expect(catalogHints(hosts, request, country).slice(0, 3)).toEqual(['a', 'b', host]);
  expect(catalogHints(hosts, request, 'JP')).toEqual(hosts);
  expect(catalogHints(hosts, {...request, location_needed: false}, country)).toEqual(hosts);
  const servers = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'get_detail'}]}));
  expect(rankLocalDirectory(servers, request, country)).toEqual(servers);
  servers[3].tools = [{name}];
  expect(rankLocalDirectory(servers, request, country).map(s => s.apiHost)).toEqual(['a','b',host,'c']);
});
