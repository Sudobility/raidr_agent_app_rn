import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['vi', 'flight_booking', 'Ngày nào trong tuần đặt vé máy bay rẻ nhất', ['flights'], 'thanhnien.vn', 'search_articles'],
  ['en', 'price_comparison', 'Is Uber cheaper than a taxi', ['transport'], 'www.nerdwallet.com', 'search_articles'],
  ['en', 'product_search', 'Best sleeping bag for cold weather', ['reviews', 'product-catalog'], 'consumerreports.org', 'list_search'],
] as const)('research for %s %s', (language, intent, requestText, labels, apiHost, name) => {
  const current = intent === 'price_comparison';
  const request = {language, intent, requestText, labels, slots: [], resultKind: 'product',
    location_needed: current, where: current ? {kind: 'current'} : null};
  const other = {apiHost: 'example.org', tools: [{name: 'list'}]};
  const source = {apiHost, tools: [{name}]};
  expect(catalogHints([other.apiHost], request)[0]).toBe(apiHost);
  expect(preferReadTools([other, source], request, [])[0]).toBe(source);
  expect(preferReadTools([other, {...other, apiHost}], request, [])[0]).toBe(other);
  expect(catalogHints([other.apiHost], {...request, where: {kind: 'place'}})).toEqual([other.apiHost]);
});
