import { catalogHints, rankLocalDirectory } from './routeHosts';

test.each([
  ['gym_search', 'place', ['gym-search', 'subscriptions']],
  ['mortgage_advisor_search', 'generic', ['mortgages', 'find-agents']],
] as const)('includes city directory for %s', (intent, resultKind, labels) => {
  const request = { intent, labels, resultKind, where: {kind: 'place'}, location_needed: false };
  const hosts = ['first', 'second', 'third'];
  const map = 'nominatim.openstreetmap.org';
  const servers = [...hosts, map].map(apiHost => ({apiHost, tools: [{name: 'get'}]}));
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['first', 'second', map]);
  expect(rankLocalDirectory(servers, request)).toEqual(servers);
  servers[3].tools[0].name = 'search_places';
  expect(rankLocalDirectory(servers, request)[2].apiHost).toBe(map);
  expect(rankLocalDirectory(servers, {...request, where: null})).toEqual(servers);
});
