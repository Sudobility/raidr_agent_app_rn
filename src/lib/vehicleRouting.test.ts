import { catalogHints, rankLocalDirectory, routeHosts } from './routeHosts';

it('uses a local budget search for Indian used-car listings', () => {
  const request = { labels: ['used-cars', 'car-listings'] };
  const provider = 'www.carwale.com';
  expect(catalogHints(['dealer'], request, 'in')).toEqual(['dealer', provider]);
  expect(catalogHints(['dealer'], request, 'CA')).toEqual(['dealer']);
  for (const extra of ['vehicle-history', 'vehicle-auctions', 'car-rental']) {
    expect(catalogHints([], { labels: [...request.labels, extra] }, 'IN')).toEqual([]);
  }
  const sites = ['dealer', 'classifieds', 'widgets', provider].map(apiHost => ({
    apiHost, tools: [{ name: 'list_dealers' }],
  }));
  expect(rankLocalDirectory(sites, request, 'IN')).toBe(sites);
  sites[3].tools.push({ name: 'filter_cars_by_budget' });
  expect(rankLocalDirectory(sites, request, 'IN').map(s => s.apiHost))
    .toEqual(['dealer', 'classifieds', provider, 'widgets']);
});

it('fills spare comparison hints with vehicle sources while retaining named hosts', () => {
  expect(routeHosts(undefined, [], ['reviews'], 'article', 'порівняти гібридні та електричні авто'))
    .toEqual(['electrek.co', 'www.caranddriver.com', 'consumerreports.org']);
  expect(routeHosts(undefined, ['dealer'], ['product-comparison', 'car-reviews'], 'product',
    'so sánh xe hybrid và xe chạy điện')).toEqual(['dealer', 'electrek.co', 'www.caranddriver.com']);
  expect(routeHosts(undefined, ['dealer'], ['vehicle-comparison']))
    .toEqual(['dealer', 'www.caranddriver.com', 'consumerreports.org']);
  expect(routeHosts(undefined, ['a', 'b', 'c'], ['car-comparison'])).toEqual(['a', 'b', 'c']);
  expect(routeHosts(undefined, [], ['reviews'], 'article', 'hybrid and electric bikes')).toEqual([]);
});

it('keeps US dealer inventory reachable for nearby used-car dealer searches', () => {
  for (const intent of ['car_dealership_search', 'used_car_dealership_search']) {
    const request = { intent, labels: ['used-cars', 'car-dealerships'], location_needed: true };
    const hosts = ['a', 'b', 'places'];
    const provider = 'www.kbb.com';
    expect(catalogHints(hosts, request, 'US')).toEqual(['a', 'b', provider, 'places']);
    expect(catalogHints(hosts, request, 'CA')).toEqual(hosts);
    const sites = [...hosts, provider].map(apiHost => ({ apiHost, tools: [{ name: 'list_search_options' }] }));
    expect(rankLocalDirectory(sites, request, 'US')).toBe(sites);
    sites[3].tools.push({ name: 'search_car_listings' });
    expect(rankLocalDirectory(sites, request, 'US').slice(0, 3).map(s => s.apiHost))
      .toEqual(['a', 'b', provider]);
  }
});

it('recognizes dealer place searches without reranking vehicle products', () => {
  for (const intent of ['dealership_search', 'used_car_search', 'car_search']) {
    const request = { intent, labels: ['used-cars', 'car-dealerships'], location_needed: true };
    expect(catalogHints([], { ...request, resultKind: 'place' }, 'US')).toEqual(['www.kbb.com']);
    expect(catalogHints([], { ...request, resultKind: 'product' }, 'US')).toEqual([]);
  }
});
