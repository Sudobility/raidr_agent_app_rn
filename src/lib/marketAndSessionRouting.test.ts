import {catalogHints, preferReadTools} from './routeHosts';

const city = {kind: 'place'};
const events = 'www.eventbrite.com';
const map = 'nominatim.openstreetmap.org';

test.each([
  ['event_search', ['careers', 'education', 'events'], null, events],
  ['career_coaching_booking', ['careers', 'mentorship'], null, events],
  ['wildlife_removal', ['animal-welfare'], city, map],
] as const)('finds a capable provider for %s', (intent, labels, where, host) => {
  const request = {intent, labels, where, when: where ? null : {text: 'weekend'},
    location_needed: false, resultKind: 'generic'};
  const hosts = ['a', 'b', 'c'];
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['a', 'b', host]);
  expect(catalogHints(hosts, {...request, where: null, when: null})).toEqual(hosts);
  const servers = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'other'}]}));
  expect(preferReadTools(servers, request, [])[2].apiHost).toBe('c');
  servers[3].tools[0].name = host === map ? 'search_places' : 'search_events';
  expect(preferReadTools(servers, request, [])[2].apiHost).toBe(host);
});

test('adds a venue lookup only in a spare market slot', () => {
  const request = {intent: 'market_search', resultKind: 'place', where: city,
    labels: ['shopping', 'events', 'second-hand']};
  expect(catalogHints(['shop'], request)).toEqual([events, 'shop', map]);
  expect(catalogHints(['a', 'b'], request)).toEqual([events, 'a', 'b']);
  expect(catalogHints([], {...request, where: null})).not.toContain(map);
});
