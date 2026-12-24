import { catalogHints, preferReadTools } from './routeHosts';

test.each([
  ["Comparatif des meilleurs matelas contre le mal de dos", ["health", "reviews", "furniture"]],
  ["Meilleures machines à bruit blanc pour sommeil léger", ["health", "reviews", "sleep"]],
  ["Comparar la calidad de foto de una cámara y de un smartphone", ["product-catalog", "reviews"]],
  ["Mejores tablas de snowboard para principiantes", ["product-catalog", "reviews"]],
  ['Compare smart thermostats and energy savings', ['smart-home', 'product-comparison']],
  ['Best home security cameras without subscription', ['security-cameras', 'reviews']],
  ['Home security cameras compared this week', ['product-comparison', 'reviews']],
] as const)('include searchable product reviews for %s', (requestText, labels) => {
  const request = {requestText, labels, location_needed: false};
  const hosts = ['one', 'two', 'three'];
  const servers = hosts.map(apiHost => ({apiHost, tools: [{name: 'get_product'}]}));
  const reviews = {apiHost: 'consumerreports.org', tools: [{name: 'list_search'}]};
  expect(catalogHints(hosts, request)).toEqual([reviews.apiHost, 'one', 'two']);
  expect(preferReadTools([...servers, reviews], request, [])[0]).toBe(reviews);
  expect(preferReadTools([...servers, {...reviews, tools: []}], request, [])[0]).toBe(servers[0]);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, requestText: 'Install home security cameras'})).toEqual(hosts);
});

test.each(['Montre connectée la moins chère avec suivi du sommeil', 'Boîtier plein format le moins cher'])(
  'find French electronics comparisons despite generic shopping labels for %s', requestText => {
    const request = {requestText, language: 'fr', labels: ['shopping', 'product-catalog'],
      selection: 'best', location_needed: false};
    const apiHost = 'www.lesnumeriques.com';
    const search = {apiHost, tools: [{name: 'search_site_json'}]};
    const shop = {apiHost: 'shop', tools: [{name: 'search_products'}]};
    expect(catalogHints(['shop'], request)).toEqual([apiHost, 'shop']);
    expect(preferReadTools([shop, search], request, [])[0]).toBe(search);
    expect(catalogHints(['shop'], {...request, requestText: 'Comment associer une montre connectée'})).toEqual(['shop']);
    expect(catalogHints(['shop'], {...request, where: {kind: 'place'}})).toEqual(['shop']);
  });

test.each([
  ['Best DNA test for finding relatives', 'genealogy'],
  ['Confronta i sistemi di illuminazione smart per la casa', 'smart-home'],
  ['Standing desks compared by price and stability', 'product-catalog'],
  ['Mejor taladro inalámbrico para uso doméstico', 'product-catalog'],
  ['Comparar AirPods Pro y auriculares inalámbricos de Sony', 'product-catalog'],
])('keeps searchable reviews within the existing budget for %s', (requestText, label) => {
  const request = {requestText, labels: [label, 'reviews'], location_needed: false};
  const hosts = ['a', 'b', 'c'];
  const review = {apiHost: 'consumerreports.org', tools: [{name: 'list_search'}]};
  const sites = hosts.map(apiHost => ({apiHost, tools: []}));
  expect(catalogHints(hosts, request)).toEqual([review.apiHost, 'a', 'b']);
  expect(preferReadTools([...sites, review], request, [])[0]).toBe(review);
  expect(catalogHints(hosts, {...request, where: 'London'})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, labels: [label]})).toEqual(hosts);
});
