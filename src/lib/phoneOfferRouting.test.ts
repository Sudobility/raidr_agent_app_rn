import {catalogHints, preferReadTools} from './routeHosts';

test.each(['Compare prices of the iPhone across stores', "Confronta i prezzi dell'iPhone nei vari negozi"])(
  'merchant offers for %s', requestText => {
    const request = {requestText, resultKind: 'product', location_needed: false,
      labels: ['price-comparison', 'product-search']};
    const apiHost = 'hawk.techradar.com';
    const hosts = ['games', 'stats', 'store', apiHost];
    const sites = hosts.map(host => ({apiHost: host, tools: [{name: 'get_product_model_deals'}]}));
    expect(catalogHints(hosts, request)).toEqual([apiHost, 'games', 'stats']);
    expect(preferReadTools(sites, request, hosts)[0]).toBe(sites[0]);
    sites[3].tools.push({name: 'get_deals_widget'});
    expect(preferReadTools(sites, request, hosts)[0]).toBe(sites[3]);
    expect(catalogHints(hosts, {...request, requestText: requestText + ' near me'})[0]).toBe('games');
  });
