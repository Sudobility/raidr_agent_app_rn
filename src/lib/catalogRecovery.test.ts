import { catalogHints, routeHosts } from './routeHosts';

test('Vietnam catalog fallback keeps the two lead stores and respects location', () => {
  const request = { intent: 'product_search', resultKind: 'product', location_needed: false,
    labels: ['shopping', 'product-catalog'] };
  const stores = ['one', 'two', 'three'];
  expect(catalogHints(stores, request, 'VN')).toEqual(['one', 'two', 'tiki.vn', 'three']);
  expect(catalogHints(stores, {...request, location_needed: true}, 'VN')).toEqual(stores);
  expect(catalogHints(['tiki.vn'], request, 'VN')).toEqual(['tiki.vn']);
});

test('Russian collectible how-to questions can use references without overriding named stores', () => {
  const hints = (hosts: string[], query: string) =>
    routeHosts('authenticity_check', hosts, ['collectibles'], 'product', null, 'ru', query);
  const question = 'Как проверить подлинность коллекционной фигурки';
  expect(hints([], question)).toEqual(['ru.wikipedia.org', 'en.wikipedia.org']);
  expect(hints(['store'], question)).toEqual(['store']);
  expect(hints([], 'Проверить мою фигурку')).toEqual([]);
});
