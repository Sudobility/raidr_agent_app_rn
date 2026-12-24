import {preferReadTools, catalogHints, rankLocalDirectory} from './routeHosts';

test.each([
  {country: 'ES', host: 'entradas.com', name: 'search_tickets',
    input: {intent: 'event_search', language: 'es', labels: ['theatre', 'tickets'], where: {kind: 'place'}}},
  {country: 'US', host: 'healthcentral.com', name: 'search_articles',
    input: {intent: 'product_search', language: 'en', labels: ['medical-information', 'medications'],
      query: 'over the counter allergy medicine'}},
])('keeps the leading providers and checks $host capabilities', ({country, host, name, input}) => {
  const request = {...input, location_needed: false};
  const hosts = ['first', 'second', 'third'];
  const sites = hosts.map(apiHost => ({apiHost, tools: [{name: 'other'}]}));
  const capable = {apiHost: host, tools: [{name}]};
  expect(catalogHints(hosts, request, country).slice(0, 3)).toEqual(['first', 'second', host]);
  expect(rankLocalDirectory([...sites, capable], request, country)).toEqual([...sites.slice(0, 2), capable, sites[2]]);
  const missing = [...sites, {...capable, tools: []}];
  expect(rankLocalDirectory(missing, request, country)).toBe(missing);
  expect(catalogHints(hosts, {...request, location_needed: true}, country)).toEqual(hosts);
  expect(catalogHints(hosts, request, 'FR')).toEqual(hosts);
});

test('city pharmacy discovery avoids delivery quotes only with both place searches', () => {
  const request = {intent: 'pharmacy_search', resultKind: 'place', location_needed: false,
    where: {kind: 'place'}, labels: ['pharmacies', 'location-data'],
    requestText: 'Where to buy medicine abroad in Mumbai'};
  const sites = [
    {apiHost: 'www.apollopharmacy.in', tools: [{name: 'check_serviceability'}]},
    {apiHost: 'nominatim.openstreetmap.org', tools: [{name: 'search_places'}]},
    {apiHost: 'photon.komoot.io', tools: [{name: 'search_places_near'}]},
  ];
  expect(preferReadTools(sites, request, [])).toEqual(sites.slice(1));
  expect(preferReadTools(sites.slice(0, 2), request, [])).toEqual(sites.slice(0, 2));
  expect(preferReadTools(sites, {...request, requestText: 'Medicine delivery in Mumbai'}, [])).toBe(sites);
});
