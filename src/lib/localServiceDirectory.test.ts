import { preferReadTools } from './routeHosts';

const server = (apiHost: string, name: string) => ({ apiHost, tools: [{ name }] });
const map = server('nominatim.openstreetmap.org', 'search_places');
const nearby = server('photon.komoot.io', 'search_places_near');
const local = { where: { kind: 'place' }, labels: ['business-directory', 'careers'], resultKind: 'place' };

test.each([
  ['professional_counseling_search', 'es.wikipedia.org', 'search_articles'],
  ['career_counseling', 'it.wikipedia.org', 'get_article_text'],
  ['career_counselling_search', 'en.wikipedia.org', 'search_articles'],
  ['farm_search', 'zh.wikipedia.org', 'search_articles'],
  ['swimming_class_search', 'en.wikipedia.org', 'search_articles'],
  ['garment_alteration', 'shop.example', 'get_product_prices'],
  ['business_search', 'shop.example', 'list_large_shop_promotions'],
  ['wholesaler_search', 'shop.example', 'get_product_info'],
  ['venue_search', 'www.fandango.com', 'list_movie_showtimes_by_date'],
])('%s keeps the map and replaces an unnamed irrelevant source', (intent, host, tool) => {
  const request = { ...local, intent, requestText: 'karaoke bars' };
  const specialist = server('specialist.example', 'search_venues');
  const sites = [map, specialist, server(host, tool), nearby];
  expect(preferReadTools(sites, request, [])).toEqual([map, specialist, nearby, sites[2]]);
  expect(preferReadTools(sites, request, [host])).toEqual(sites);
  expect(preferReadTools(sites, { ...request, where: null }, [])).toEqual(sites);
  const missing = [...sites.slice(0, 3), server(nearby.apiHost, 'get_status')];
  expect(preferReadTools(missing, request, [])).toEqual(missing);
});

test.each([
  ['energy_audit_search', 'get_check_fomo'],
  ['energy_audit_search', 'list_videos_lookupvideometadata'],
  ['student_housing_search', 'get_data_guide'],
  ['support_group_search', 'create_draftop'],
  ['wildlife_removal', 'list_widget_stats'],
  ['court_booking', 'list_upcoming_league_events'],
  ['equipment_rental', 'search_teams'],
  ['cemetery_plot_search', 'search_products'],
  ['clothing_rental', 'get_guest_wedding'],
])('%s keeps local search ahead of %s', (intent, tool) => {
  const request = { ...local, labels: [], intent };
  const host = 'aisle.wedding';
  const specialist = server('local.example', 'search_providers');
  const sites = [map, server(host, tool), specialist, nearby];
  expect(preferReadTools(sites, request, [])).toEqual([map, nearby, specialist, sites[1]]);
  expect(preferReadTools(sites, request, [host])).toEqual(sites);
  sites[1].tools.push({ name: 'search_providers' });
  expect(preferReadTools(sites, request, [])).toEqual(sites);
});

test('local provider search preserves public, authorized and named specialist directories', () => {
  const request = { intent: 'doctor_search', labels: ['find-doctors', 'provider-lookup'], location_needed: true };
  const index = { ...server('index', 'list_specialists'), satisfied: false };
  const sites = [index, server('clinic', 'search'), server('hospital', 'search'), map];
  expect(preferReadTools(sites, request, [])[0]).toBe(map);
  expect(preferReadTools(sites, request, ['index'])).toEqual(sites);
  for (const usable of [{ ...index, satisfied: true }, server('index', 'find_marketplace_providers')]) {
    expect(preferReadTools([usable, ...sites.slice(1)], request, [])[0]).toBe(usable);
  }
});

test('automatic specialist suggestion with restricted listings can yield to place search', () => {
  const index = { ...server('teqlyhbcobdjvfhaotgj.supabase.co', 'list_specialties_pages'), satisfied: false };
  const sites = [index, server('clinic', 'search'), server('hospital', 'search'), map];
  const request = { selection: 'all', labels: ['find-doctors', 'provider-lookup'], location_needed: true };
  expect(preferReadTools(sites, request, [index.apiHost])[0]).toBe(map);
  expect(preferReadTools(sites, { ...request, requestText: 'Specialists.app' }, [index.apiHost])).toEqual(sites);
});

test('nearby safety options use local transit and nearby places without planning a trip home', () => {
  const city = server('citymapper.com', 'search_places');
  const transit = server('api.raidr.dev', 'find_local_transit');
  const sites = [city, nearby, transit];
  const request = { intent: 'safe_transport_options', selection: 'all', location_needed: true,
    resultKind: 'generic', labels: ['transport', 'transit'], where: { kind: 'current' }, slots: [] };
  expect(preferReadTools(sites, request, [])).toEqual([transit, nearby]);
  for (const change of [{ slots: [{ name: 'destination', value: 'Centro' }] },
    { where: { kind: 'place' } }, { requestText: 'Citymapper' }, { intent: 'safe_ride_home' }]) {
    expect(preferReadTools(sites, { ...request, ...change }, [])).toEqual(sites);
  }
  expect(preferReadTools([city, nearby], request, [])).toEqual([city, nearby]);
});
