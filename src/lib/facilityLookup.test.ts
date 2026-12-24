import { preferReadTools } from './routeHosts';

const server = (apiHost: string, ...names: string[]) => ({ apiHost, tools: names.map(name => ({name})) });
const map = server('nominatim.openstreetmap.org', 'search_places');
const nearby = server('photon.komoot.io', 'search_places_near');
const specialist = server('directory.example', 'search_facilities');

test.each([
  ['gym_search', 'search_teams'],
  ['club_search', 'list_upcoming_league_events'],
  ['local_service_search', 'list_chat_sessions'],
  ['service_search', 'get_support_schedule'],
  ['storage_search', 'get_dashboard'],
])('%s prefers nearby facilities over %s only without relevant tools', (intent, tool) => {
  const request = {intent, where: {kind: 'place'}, labels: [], resultKind: 'place'};
  const unrelated = server('other.example', tool);
  const sites = [map, unrelated, specialist, nearby];
  expect(preferReadTools(sites, request, [])).toEqual([map, nearby, specialist, unrelated]);
  expect(preferReadTools(sites, request, [unrelated.apiHost])).toEqual(sites);
  const mixed = [map, server('other.example', tool, 'search_locations'), specialist, nearby];
  expect(preferReadTools(mixed, request, [])).toEqual(mixed);
  for (const change of [{where: null}, {intent: 'event_search'}, {resultKind: 'product'}]) {
    expect(preferReadTools(sites, {...request, ...change}, [])).toEqual(sites);
  }
});
