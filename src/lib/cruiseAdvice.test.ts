import { routeHosts } from './routeHosts';

const search = 'search-api.cruisecritic.net';
const hints = ['princess.com', 'www.cruisecritic.com', 'www.carnival.com'];

test.each(['cruise_info', 'cruise_costs', 'cruise_comparison'])('route %s to content search', intent => {
  expect(routeHosts(intent, [...hints, search], ['cruises'], 'article'))
    .toEqual([search, hints[0], hints[2]]);
  expect(routeHosts(intent, [], ['cruises'], 'article')).toEqual([search]);
  expect(routeHosts(intent, hints, ['cruises'], 'product')).toEqual(hints);
  expect(routeHosts(intent, hints, ['travel'], 'article')).toEqual(hints);
});

test('keep health advice and existing content search picks', () => {
  expect(routeHosts('seasickness_prevention', hints, ['cruises'], 'article')).toEqual(hints);
  expect(routeHosts('cruise_info', [search], ['cruises'], 'article')).toEqual([search]);
});

test('line comparisons classified as products still need reviews', () => {
  const labels = ['cruises', 'reviews', 'price-comparison'];
  expect(routeHosts('cruise_comparison', hints, labels, 'product')[0]).toBe(search);
  expect(routeHosts('cruise_search', hints, labels, 'product')).toEqual(hints);
});
