import { catalogHints, rankLocalDirectory } from './routeHosts';

const cases = [
  ...['networking negocios', 'networking empresas locais'].map(query => ({
    request: { query, intent: 'event_search', labels: ['events', 'local-business'], location_needed: true },
    apiHost: 'www.eventbrite.com', name: 'search_events',
  })),
  {
    request: { query: 'прокат лыж Алматы', intent: 'equipment_rental',
      labels: ['equipment-rental', 'sports-equipment'], where: { kind: 'place' } },
    apiHost: 'nominatim.openstreetmap.org', name: 'search_places',
  },
];

test.each(cases)('routes $request.query only to a matching operation', ({ request, apiHost, name }) => {
  const top = ['a', 'b', 'c'];
  expect(catalogHints(top, request).slice(0, 3)).toEqual(['a', 'b', apiHost]);
  const servers = [...top, apiHost].map(apiHost => ({ apiHost, tools: [{ name: 'list_metadata' }] }));
  expect(rankLocalDirectory(servers, request)).toEqual(servers);
  const search = { apiHost, tools: [{ name }] };
  expect(rankLocalDirectory([...servers.slice(0, 3), search], request)[2]).toEqual(search);
  expect(catalogHints(top, { ...request, query: 'computers' })).toEqual(top);
});
