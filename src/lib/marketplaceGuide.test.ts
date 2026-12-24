import { catalogHints, preferReadTools, routeHosts } from './routeHosts';

test('marketplace guides include localized article search without losing distinct providers', () => {
  const guide = (hosts: string[], lang: string, kind = 'article') =>
    routeHosts('shopping_guide', hosts, ['marketplace'], kind, null, lang);
  expect(guide([], 'ja')).toEqual(['ja.wikipedia.org']);
  expect(guide(['www.shop.sg', 'shop.sg', 'news.sg'], 'zh-SG'))
    .toEqual(['www.shop.sg', 'zh.wikipedia.org', 'news.sg']);
  const full = ['a.com', 'b.com', 'c.com'];
  expect(guide(full, 'ja')).toEqual(full);
  expect(guide([], 'ja', 'product')).toEqual([]);
  expect(guide(['zh.wikipedia.org'], 'zh')).toEqual(['zh.wikipedia.org']);
});

test.each([
  'Le migliori app per comprare vestiti di seconda mano',
  'Melhores aplicativos para comprar roupas de segunda mão',
])('resale app discovery preserves the budget for %s', requestText => {
  const request = { requestText, labels: ['clothing', 'secondhand-shopping'], location_needed: false };
  const shops = ['a', 'b', 'c'].map(apiHost => ({ apiHost, tools: [{ name: 'search_products' }] }));
  const store = { apiHost: 'itunes.apple.com', tools: [{ name: 'search_apps' }] };
  const hosts = shops.map(s => s.apiHost);
  expect(catalogHints(hosts, request)).toEqual([store.apiHost, 'a', 'b']);
  expect(preferReadTools([...shops, store], request, hosts)[0]).toBe(store);
  const unavailable = [...shops, { ...store, tools: [{ name: 'search_books' }] }];
  expect(preferReadTools(unavailable, request, hosts)).toEqual(unavailable);
  expect(catalogHints(hosts, { ...request, location_needed: true })).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, requestText: 'Vestiti di seconda mano' })).toEqual(hosts);
});
