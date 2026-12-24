import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['What age can kids start martial arts', 'health_information', ['kids-content', 'health'], false, 'healthcentral.com', 'search_articles'],
  ['Find a lactation consultant nearby', 'provider_search', ['provider-lookup'], true, 'nominatim.openstreetmap.org', 'search_places'],
] as const)('offers a searchable source for %s', (requestText, intent, labels, location_needed, apiHost, name) => {
  const request = {requestText, intent, labels: [...labels], location_needed};
  const source = {apiHost, tools: [{name}]};
  const others = ['a', 'b', 'c'].map(apiHost => ({apiHost, tools: [{name: 'list'}]}));
  expect(catalogHints([], request)).toContain(apiHost);
  expect(preferReadTools([...others, source], request, []).slice(0, 3)).toContain(source);
  expect(catalogHints([], {...request, location_needed: !location_needed})).not.toContain(apiHost);
});
