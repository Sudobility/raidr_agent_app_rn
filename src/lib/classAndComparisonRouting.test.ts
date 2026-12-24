import { catalogHints, rankLocalDirectory } from './routeHosts';

const hosts = ['first', 'second', 'third'];
const candidates = hosts.map(apiHost => ({apiHost, tools: [{name: 'other'}]}));

test.each([
  ['league_search', ['community', 'sports'], 'ligue basket adultes Paris'],
  ['league_search', ['community', 'sports'], 'ligas baloncesto adultos Madrid'],
  ['event_search', ['education', 'investing'], 'investment lecture workshop'],
  ['cooking_class_search', ['tickets', 'education'], 'คลาสทำพาสต้า'],
  ['fitness_class_search', ['workout-classes'], 'ออกกำลังกาย'],
] as const)('offers searchable events for %s %s %s', (intent, labels, query) => {
  const request = { intent, labels: ['events', ...labels], query, location_needed: intent === 'fitness_class_search' };
  const feed = {apiHost: 'www.eventbrite.com', tools: [{name: 'search_events'}]};
  expect(catalogHints(hosts, request)[2]).toBe(feed.apiHost);
  expect(rankLocalDirectory([...candidates, feed], request)[2]).toBe(feed);
  expect(rankLocalDirectory(candidates, request)).toEqual(candidates);
  expect(catalogHints(hosts, {...request, labels: ['sports-schedules', ...labels]})).toEqual(hosts);
});

test('German electronics comparison without shopping can reach product search', () => {
  const request = {intent: 'product_search', resultKind: 'product', location_needed: false,
    labels: ['consumer-electronics', 'price-comparison'], query: 'Fernseher'};
  const search = {apiHost: 'www.testberichte.de', tools: [{name: 'search_products'}]};
  expect(catalogHints(hosts, request, 'DE')[2]).toBe(search.apiHost);
  expect(rankLocalDirectory([...candidates, search], request, 'DE')[2]).toBe(search);
  expect(catalogHints(hosts, request, 'AT')).toEqual(hosts);
});

test('cross-country retirement age comparisons retain a reference search', () => {
  const request = {intent: 'retirement_age_statistics', resultKind: 'article', language: 'fr',
    location_needed: false, labels: ['pensions'], query: 'âge moyen départ retraite pays'};
  expect(catalogHints([], request)).toEqual(['en.wikipedia.org']);
  expect(catalogHints([], {...request, query: 'âge retraite France'})).toEqual([]);
});
