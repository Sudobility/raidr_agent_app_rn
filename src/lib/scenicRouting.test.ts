import {catalogHints, preferReadTools} from './routeHosts';

const site = (apiHost: string, ...names: string[]) => ({apiHost, tools: names.map(name => ({name}))});
const map = site('map', 'search_places');
const hotel = site('rooms', 'search_hotels_graphql');
const guide = site('en.wikivoyage.org', 'search_articles');

test('religious venues exclude room-only booking when place search exists', () => {
  const request = {intent: 'venue_search', resultKind: 'place', labels: ['religious-services']};
  const mixed = site('mixed', 'search_hotels', 'search_event_spaces');
  expect(preferReadTools([hotel, map, mixed], request, ['rooms'])).toEqual([map, mixed]);
  expect(preferReadTools([hotel], request, [])).toEqual([hotel]);
  expect(preferReadTools([hotel, map], {...request, intent: 'hotel_search'}, [])).toEqual([hotel, map]);
});

test.each(['es', 'it', 'pt-BR'])('scenic itineraries in %s', language => {
  const request = {intent: 'scenic_route_search', resultKind: 'generic', language,
    labels: ['destination-inspiration', 'travel']};
  const local = site('es.wikivoyage.org', 'search_articles');
  const sites = [map, hotel, site('trips'), guide, local];
  expect(preferReadTools(sites, request, ['trips']).slice(0, 3))
    .toEqual([map, language === 'es' ? local : guide, sites[2]]);
  expect(preferReadTools(sites, {...request, intent: 'route_planning'}, [])).toBe(sites);
  expect(preferReadTools(sites, request, ['map', 'rooms', 'trips'])).toBe(sites);
});

test('Portuguese scenic road trips retain guide search alongside map and rental sites', () => {
  const request = {intent: 'scenic_road_trip', resultKind: 'article', language: 'pt',
    labels: ['trips', 'destination-inspiration', 'travel', 'maps']};
  const sites = [hotel, map, site('flights'), guide];
  expect(preferReadTools(sites, request, ['rooms']).slice(0, 3)).toEqual([hotel, map, guide]);
});

test.each(['en', 'es', 'it', 'pt'])('ski destination discovery in %s', language => {
  const request = {language, intent: 'ski_resort_search', resultKind: 'place',
    labels: ['travel'], location_needed: false};
  const ski = site('www.onthesnow.com', 'list_ski_resorts');
  const local = site(language + '.wikivoyage.org', 'search_articles');
  const sites = [hotel, local, site('unrelated', 'search_resorts'), ski, site('www.snow-forecast.com', 'search_resorts')];
  expect(catalogHints(['rooms'], request)).toEqual([ski.apiHost, guide.apiHost, sites[4].apiHost]);
  expect(preferReadTools(sites, request, ['rooms']).slice(0, 3)).toEqual([local, ski, sites[4]]);
  expect(preferReadTools(sites, {...request, location_needed: true}, [])).toBe(sites);
});
