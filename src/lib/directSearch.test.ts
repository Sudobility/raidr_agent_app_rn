import { preferReadTools } from './routeHosts';

test.each([
  ['procurelar.com.br', 'search_properties', 'apartment_sale', ['property-listings', 'brazil', 'new-home-projects']],
  ['eventim.de', 'search_content', 'theatre_ticket_search', ['theatre-tickets', 'discounts']],
] as const)('keeps direct search within three sites for %s', (apiHost, name, intent, labels) => {
  const request = { intent, labels, language: 'de', requestText: 'Wie finde ich Theatertickets?' };
  const hosts = ['a', 'b', 'c', 'd'].map(apiHost => ({ apiHost, tools: [{ name: 'other' }] }));
  const direct = { apiHost, tools: [{ name }] };
  const original = [...hosts, direct];
  const ranked = preferReadTools(original, request, [apiHost]);
  expect(ranked).toEqual([hosts[0], hosts[1], direct, hosts[2], hosts[3]]);
  expect(original[4]).toBe(direct);
  expect(preferReadTools(ranked, request, [apiHost])).toEqual(ranked);
  const missing = [...hosts, { apiHost, tools: [] }];
  expect(preferReadTools(missing, request, [apiHost])).toEqual(missing);
  expect(preferReadTools(original, { ...request, labels: [] }, [apiHost])).toEqual(original);
});
