import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['en', 'Baby product recalls this month', ['baby-products', 'government-services', 'product-catalog', 'announcements'],
    'consumerreports.org', 'list_search', 'Shop for baby products'],
  ['fr', 'Comparer lentilles de contact journalières et mensuelles', ['product-comparison', 'eyewear', 'price-comparison', 'shopping', 'ecommerce', 'product-reviews'],
    'fr.wikipedia.org', 'search_articles', 'Acheter des lentilles de contact mensuelles'],
] as const)('route %s safety or comparison searches', (language, requestText, labels, apiHost, name, shopping) => {
  const request = {language, requestText, labels, location_needed: false, selection: 'all'};
  const hosts = ['one', 'two', 'three'];
  const shops = hosts.map(apiHost => ({apiHost, tools: [{name: 'get_cart'}]}));
  const source = {apiHost, tools: [{name}]};
  expect(catalogHints(hosts, request).slice(0, 3)).toContain(apiHost);
  expect(preferReadTools([...shops, source], request, []).slice(0, 3)).toContain(source);
  expect(preferReadTools([...shops, {...source, tools: []}], request, []).slice(0, 3)).toEqual(shops);
  expect(catalogHints(hosts, {...request, requestText: shopping})).not.toContain(apiHost);
});
