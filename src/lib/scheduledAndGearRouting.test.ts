import {catalogHints, rankLocalDirectory} from './routeHosts';

const hints = ['first', 'second', 'third'];
const lessons = {intent: 'event_search', location_needed: true,
  labels: ['swimming-lessons', 'kids-programs', 'classes', 'booking']};

test('local US swim classes include public events only with event search', () => {
  const host = 'www.eventbrite.com';
  expect(catalogHints([], lessons, 'US')).toContain(host);
  expect(catalogHints([], lessons, 'KR')).not.toContain(host);
  const servers = [...hints, host].map(apiHost => ({apiHost, tools: [{name: 'search_events'}]}));
  expect(rankLocalDirectory(servers, lessons, 'US')[2].apiHost).toBe(host);
  servers[3].tools = [{name: 'search_help_suggestions'}];
  expect(rankLocalDirectory(servers, lessons, 'US')).toEqual(servers);
});

test('UK value headphones can use buying guides without reviews classification', () => {
  const request = {intent: 'product_search', resultKind: 'product', location_needed: false,
    labels: ['shopping', 'price-comparison'], query: 'over-ear headphones',
    requestText: 'Cheapest good pair of over-ear headphones'};
  expect(catalogHints(hints, request, 'GB')[2]).toBe('www.techradar.com');
  expect(catalogHints(hints, {...request, requestText: 'Buy headphones'}, 'GB')).toEqual(hints);
  expect(catalogHints(hints, request, 'ES')).toEqual(hints);
});

test('French camp registrations with a destination can search event listings', () => {
  const camp = {intent: 'summer_camp_search', location_needed: false,
    labels: ['education', 'events', 'registration'], where: {kind: 'place'}};
  const host = 'www.eventbrite.com';
  expect(catalogHints([], camp, 'FR')).toContain(host);
  expect(catalogHints([], {...camp, where: null}, 'FR')).not.toContain(host);
  const servers = [...hints, host].map(apiHost => ({apiHost, tools: [{name: 'search_events'}]}));
  expect(rankLocalDirectory(servers, camp, 'FR')[2].apiHost).toBe(host);
  expect(rankLocalDirectory(servers, camp, 'IT')).toBe(servers);
});
