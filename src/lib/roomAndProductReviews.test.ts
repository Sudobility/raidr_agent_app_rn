import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  'Kitchen renovation cost estimate',
  'Best mobility scooters for seniors',
  'Best sketchbook for pencil drawing',
  'Standing desks compared by price and stability',
])('offers review search for %s', requestText => {
  const request = {requestText, language: 'en', location_needed: false,
    ...(requestText.startsWith('Kitchen')
      ? {intent: 'renovation_estimate', labels: ['pricing']}
      : {intent: 'product_search', labels: ['product-catalog', 'reviews'], resultKind: 'product'})};
  const hosts = ['a', 'b', 'c'];
  const review = {apiHost: 'consumerreports.org', tools: [{name: 'list_search'}]};
  const sites = hosts.map(apiHost => ({apiHost, tools: []}));
  expect(catalogHints(hosts, request)).toEqual([review.apiHost, 'a', 'b']);
  expect(preferReadTools([...sites, review], request, [])[0]).toBe(review);
  expect(preferReadTools([...sites, {...review, tools: []}], request, [])[0]).toBe(sites[0]);
  expect(catalogHints(hosts, {...request, location_needed: true})).not.toContain(review.apiHost);
});

test('French beginner snowboard reviews need a searchable review source', () => {
  const request = {requestText: 'Meilleurs snowboards pour débutants', language: 'fr',
    location_needed: false, intent: 'product_search', labels: ['product-catalog', 'reviews']};
  const hosts = ['www.amazon.fr', 'www.botslab.com', 'www.specialized.com'];
  const review = {apiHost: 'consumerreports.org', tools: [{name: 'list_search'}]};
  expect(catalogHints(hosts, request)).toEqual([review.apiHost, ...hosts.slice(0, 2)]);
  const sites = hosts.map(apiHost => ({apiHost, tools: []}));
  expect(preferReadTools([...sites, review], request, [])[0]).toBe(review);
  expect(catalogHints(hosts, {...request, location_needed: true})).not.toContain(review.apiHost);
});

test('kitchen cost estimate intent also recalls review search', () => {
  const request = {requestText: 'Kitchen renovation cost estimate', language: 'en',
    location_needed: false, intent: 'renovation_cost_estimate', labels: ['pricing', 'local-services']};
  expect(catalogHints(['a', 'b', 'c'], request)).toEqual(['consumerreports.org', 'a', 'b']);
  expect(catalogHints([], {...request, location_needed: true})).toEqual([]);
});
