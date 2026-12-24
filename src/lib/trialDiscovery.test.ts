import {catalogHints, rankLocalDirectory, routeHosts} from './routeHosts';

test.each([
  ['trial_class_search', 'Boxen Probetraining kostenlos'],
  ['free_trial_class_search', "cours d'essai boxe gratuit"],
  ['fitness_class_search', 'clases prueba gratis boxeo'],
  ['fitness_class_search', 'boxing free trial class'],
])('local trials retain studios and allow event search for %s %s', (intent, query) => {
  const request = {intent, query, location_needed: true, labels: ['fitness-classes', 'sports']};
  const host = 'www.eventbrite.com';
  const studios = ['prod-mkt-gateway.mindbody.io', 'classpass.com'];
  expect(catalogHints(studios, request)).toEqual([...studios, host]);
  const servers = [...studios, 'www.ufc.com', host].map(apiHost => ({apiHost, tools: [{name: 'search_events'}]}));
  expect(rankLocalDirectory(servers, request)[2].apiHost).toBe(host);
  expect(rankLocalDirectory(servers, {...request, location_needed: false})).toEqual(servers);
  servers[3].tools = [];
  expect(rankLocalDirectory(servers, request)).toEqual(servers);
});

test('Swedish martial art articles get a reference without changing classes', () => {
  const hints = (kind: string) => routeHosts('martial_art_recommendation', [], ['articles'], kind, null, 'sv');
  expect(hints('article')).toEqual(['sv.wikipedia.org']);
  expect(hints('place')).toEqual([]);
});
