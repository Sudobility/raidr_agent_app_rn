import { catalogHints, preferReadTools } from './routeHosts';

const hosts = ['news', 'market', 'other'];
const servers = hosts.map(apiHost => ({ apiHost, tools: [{ name: 'search' }] }));

test.each(['tool_search', 'auction_sniping_tool', 'sniping_tool_search', 'auto_bidding_tool'])(
  '%s includes software search without acting on bids', intent => {
    const request = { intent, labels: ['auctions', 'bidding'], location_needed: false, query: 'auction sniping tool' };
    const apiHost = 'itunes.apple.com';
    expect(catalogHints(hosts, request)).toEqual([apiHost, 'news', 'market']);
    const store = { apiHost, tools: [{ name: 'search_apps' }] };
    expect(preferReadTools([...servers, store], request, [])[0]).toBe(store);
    expect(catalogHints(hosts, { ...request, intent: 'place_bid' })).toEqual(hosts);
    expect(catalogHints(hosts, { ...request, where: 'London' })).toEqual(hosts);
  });

test.each([
  ['release_date', 'Date de sortie de la nouvelle Apple Watch'],
  ['product_release_date', 'Fecha de lanzamiento del Apple Watch más reciente'],
  ['lookup', 'Erscheinungsdatum der neuesten Apple Watch'],
])('release history for %s preserves named news sources', (intent, requestText) => {
  const request = { intent, requestText, labels: ['product-catalog', 'articles', 'news'], location_needed: false };
  const apiHost = 'en.wikipedia.org';
  expect(catalogHints(hosts, request)).toEqual([apiHost, 'news', 'market']);
  const wiki = { apiHost, tools: [{ name: 'search_articles' }] };
  expect(preferReadTools([...servers, wiki], request, ['other']).slice(0, 3))
    .toEqual([servers[0], wiki, servers[2]]);
  expect(catalogHints(hosts, { ...request, requestText: 'Apple Watch deals', intent: 'product_search' })).toEqual(hosts);
});

test.each([
  ['tool_search', '拍賣 自動競標 軟體'],
  ['tool_search', '自动出价工具'],
  ['bidding_tool_search', 'auction sniping app'],
])('recognizes bid automation software in %s with query %s', (intent, query) => {
  const request = {intent, query, location_needed: false, labels: ['auctions', 'bidding']};
  const apiHost = 'itunes.apple.com';
  expect(catalogHints(hosts, request)).toEqual([apiHost, 'news', 'market']);
  const store = {apiHost, tools: [{name: 'search_apps'}]};
  expect(preferReadTools([...servers, store], request, [])[0]).toBe(store);
  expect(preferReadTools([...servers, {apiHost, tools: []}], request, [])[0]).toBe(servers[0]);
  for (const change of [{intent: 'place_bid'}, {query: 'bid history'}, {where: 'Taipei'}, {labels: ['bidding']}]) {
    expect(catalogHints(hosts, {...request, ...change})).toEqual(hosts);
  }
});
