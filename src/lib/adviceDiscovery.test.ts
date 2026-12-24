import {catalogHints, preferReadTools} from './routeHosts';

const travel = 'en.wikivoyage.org';
const reviews = 'consumerreports.org';
const health = 'healthcentral.com';
test.each([
  ['bus_amenity_info', 'Do long distance buses have wifi and toilets', travel],
  ['train_ticket_purchase', 'Cách mua vé tàu đi nhiều nước', travel],
  ['product_search', 'Top family board games for kids aged eight', 'en.wikipedia.org'],
  ['product_search', 'I migliori giochi da tavolo per famiglie per bambini di otto anni', 'it.wikipedia.org'],
  ['airline_search', 'Airlines with the best assistance for travellers with reduced mobility', travel],
  ['airline_comparison', '對行動不便旅客協助最好的航空公司', travel],
  ['product_search', 'Best sleeping bag for cold weather', reviews],
  ['product_search', 'Best non alcoholic beers and spirits', reviews],
  ['product_search', 'Alimenti ricchi di fibre che costano poco', health],
  ['cuisine_recommendation', '最健康的外卖菜系', health],
  ['calorie_lookup', '常见快餐的热量', health],
])('retain a searchable source for %s %s', (intent, requestText, apiHost) => {
  const request = {intent, requestText, selection: 'best', location_needed: intent === 'bus_amenity_info',
    language: apiHost === 'it.wikipedia.org' ? 'it' : intent === 'train_ticket_purchase' ? 'vi' : 'en',
    labels: ['games', 'recommendations', 'travel', 'rail', 'airline', 'reviews', 'product-catalog', 'health', 'food-delivery', 'grocery-shopping']};
  const hosts = ['first', 'second', 'third'];
  const servers = hosts.map(host => ({apiHost: host, tools: [{name: 'get_item'}]}));
  const source = {apiHost, tools: [{name: apiHost === reviews ? 'list_search' : 'search_articles'}]};
  expect(catalogHints(hosts, request)).toEqual([apiHost, 'first', 'second']);
  expect(preferReadTools([...servers, source], request, [])[0]).toBe(source);
  expect(preferReadTools([...servers, {...source, tools: []}], request, [])[0]).toBe(servers[0]);
  expect(catalogHints(hosts, {...request, requestText: requestText + ' in Rome'})).toEqual(hosts);
});

test.each([
  {intent: 'food_nutrition', requestText: '常見速食餐點的熱量', labels: ['health', 'menu']},
  {intent: 'calorie_lookup', requestText: '常见快餐的热量', labels: ['calorie-tracking', 'restaurants']},
])('route general fast food calories for $intent', data => {
  const request = {...data, location_needed: false};
  expect(catalogHints([], request)).toEqual([health]);
  expect(catalogHints([], {...request, requestText: '雞肉的熱量'})).toEqual([]);
});

test('include vegan venue search only for matching restaurant searches and tools', () => {
  const request = {intent: 'restaurant_search', labels: ['eatery', 'food-delivery'], query: 'vegan takeout'};
  const apiHost = 'www.happycow.net';
  const first = {apiHost: 'first', tools: []};
  const source = {apiHost, tools: [{name: 'list_ajax_views_searchmap_venues'}]};
  expect(catalogHints(['first'], request)).toEqual([apiHost, 'first']);
  expect(preferReadTools([first, source], request, [])[0]).toBe(source);
  expect(preferReadTools([first, {...source, tools: []}], request, [])[0]).toBe(first);
  expect(catalogHints(['first'], {...request, query: 'pizza takeout'})).toEqual(['first']);
});

test('priced Italian chef knives need searchable listings', () => {
  const request = {language: 'it', intent: 'product_search', resultKind: 'product',
    requestText: 'Miglior coltello da chef sotto i 100', selection: 'best',
    location_needed: false, labels: ['shopping', 'product-catalog']};
  const hosts = ['a', 'b', 'c'];
  expect(catalogHints(hosts, request)).toEqual(['hades.subito.it', 'a', 'b']);
  expect(catalogHints(hosts, {...request, requestText: 'Affilare un coltello da chef'})).toEqual(hosts);
});

test.each(['常见快餐的热量', '常見速食餐點的熱量'])('prefer food search for %s', requestText => {
  const request = {intent: 'nutrition_lookup', location_needed: false, requestText,
    labels: ['food-and-nutrition-apis-and-data', 'menu']};
  const apiHost = 'www.eatthismuch.com';
  const sites = ['first', 'second', 'third', apiHost].map(host => ({apiHost: host, tools: [{name: 'get_food'}]}));
  expect(catalogHints([], request)).toEqual([apiHost]);
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools.push({name: 'list_g_food_search'});
  expect(preferReadTools(sites, request, []).slice(0, 3)).toContain(sites[3]);
  expect(catalogHints([], {...request, requestText: '附近的快餐店'})).toEqual([]);
});

test.each([
  ['airline_comparison', 'all', 'en', 'Airlines with the best assistance for travellers with reduced mobility'],
  ['airline_accessibility_comparison', 'best', 'zh-Hant', '對行動不便旅客協助最好的航空公司'],
])('keeps a guide candidate for %s with selection %s', (intent, selection, language, requestText) => {
  const request = {intent, selection, language, requestText, location_needed: false,
    labels: ['airline', 'travel', 'customer-support', 'flights', 'reviews']};
  expect(catalogHints([], request)[0]).toBe(travel);
  expect(catalogHints([], {...request, requestText: 'Book a flight'})).not.toContain(travel);
});
