import { catalogHints } from './routeHosts';

const guide = 'www.techradar.com';
const hints = ['shop', 'brand', 'other', guide];
const route = (requestText: string, country = 'GB', location_needed = false) =>
  catalogHints(hints, { requestText, resultKind: 'product', location_needed,
    labels: ['shopping', 'reviews'] }, country);

test.each(['Compare baby monitors with video under 100', 'Compare Garmin and Coros running watches', 'Best running headphones that stay in ears',
  'Cheapest good pair of over-ear headphones'])('includes buying guides for %s', text => {
  expect(route(text)).toEqual(['shop', 'brand', guide, 'other']);
  expect(route(text, 'AU')).toEqual(hints);
  expect(route(text, 'GB', true)).toEqual(hints);
});

test('ordinary purchases retain the retail order', () => {
  expect(route('Buy headphones')).toEqual(hints);
});

test('include Bluetooth speaker reviews for UK buying advice', () => {
  expect(route('Best budget Bluetooth speaker under £50')[2]).toBe(guide);
  expect(route('Buy Bluetooth speakers')).toEqual(hints);
});

test.each(['écouteurs running sport', 'écouteurs sans fil', 'panneaux solaires portables camping'])('French reviews for %s', query => {
  const request = {query, intent: 'product_search', resultKind: 'product', location_needed: false,
    labels: ['shopping', 'product-catalog', 'reviews']};
  expect(catalogHints(hints, request, 'FR')[2]).toBe('www.lesnumeriques.com');
  expect(catalogHints(hints, {...request, location_needed: true}, 'FR')).toEqual(hints);
});
