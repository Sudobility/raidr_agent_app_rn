import {catalogHints, preferReadTools} from './routeHosts';

const hosts = ['store', 'catalog', 'wiki'];
test.each(['¿Qué auriculares son mejores para correr?', 'Mejor smartwatch para controlar carreras y ritmo cardíaco'])(
  'include searchable reviews for %s', requestText => {
    const request = {requestText, language: 'es', intent: 'product_search', resultKind: 'product',
      labels: ['reviews', 'shopping'], location_needed: false};
    const apiHost = 'www.theverge.com';
    expect(catalogHints(hosts, request, 'ES')).toEqual([apiHost, 'store', 'catalog']);
    const sites = [...hosts, apiHost].map(apiHost => ({apiHost, tools: [{name: 'list_latest_articles'}]}));
    expect(preferReadTools(sites, request, hosts)[0]).toBe(sites[0]);
    sites[3].tools.push({name: 'search_articles'});
    expect(preferReadTools(sites, request, hosts)[0]).toBe(sites[3]);
    expect(catalogHints(hosts, {...request, location_needed: true}, 'ES')).toEqual(hosts);
  });

test('US apartment cost estimates keep alternatives and exclude local quotes', () => {
  const request = {requestText: 'How much does it cost to move a two bedroom apartment?',
    labels: ['moving-services'], intent: 'moving_cost', location_needed: false};
  expect(catalogHints(hosts, request, 'US')).toEqual(['www.unpakt.com', 'store', 'catalog']);
  expect(catalogHints(hosts, request, 'CA')).toEqual(hosts);
  expect(catalogHints(hosts, {...request, location_needed: true}, 'US')).toEqual(hosts);
});
