import { preferLocalVendors, preferNearbySearch } from './routeHosts';

const photon = 'photon.komoot.io';
const servers = [{ apiHost: photon, tools: [{ name: 'search_places_near' }] }];
const labels = ['store-locations', 'beauty-products'];

test.each(['api.gap.com', 'www.ikea.com', 'server.smartsize.io'])('nearby cosmetics search skips unnamed %s', host => {
  const picks = ['nominatim.openstreetmap.org', host, 'shop.example'];
  expect(preferNearbySearch(picks, [], servers, labels)).toEqual([picks[0], photon, picks[2]]);
  expect(preferNearbySearch(picks, [host], servers, labels)).toEqual(picks);
  expect(preferNearbySearch(picks, [], [], labels)).toEqual(picks);
  expect(preferNearbySearch(picks, [], servers, ['shopping'])).toEqual(picks);
});

test.each(['austin.eater.com', 'rinse.api.kustomerapp.com', 'careers.ssense.com'])(
  'beauty appointments replace unrelated %s only when unnamed', host => {
    const picks = ['nominatim.openstreetmap.org', 'provider.example', host];
    const service = ['local-services', 'appointments', 'beauty-services'];
    expect(preferNearbySearch(picks, [], servers, service)).toEqual([...picks.slice(0, 2), photon]);
    expect(preferNearbySearch(picks, [host], servers, service)).toEqual(picks);
    expect(preferNearbySearch(picks, [], servers, labels)).toEqual(picks);
  }
);

test('preserves London and Tokyo cosmetics store selections', () => {
  for (const picks of [
    ['nominatim.openstreetmap.org', photon, 'www.sallybeauty.com'],
    ['nominatim.openstreetmap.org', 'biggo.jp', 'api.wowma.net'],
  ]) expect(preferNearbySearch(picks, [], servers, labels)).toEqual(picks);
});

test.each([
  ['giving.ucsf.edu', ['charity-shop', 'donations']],
  ['store.skincancer.org', ['charity-shop', 'donations']],
  ['recycling.place', ['auctions', 'business-directory']],
  ['shop.fide.com', ['auctions', 'business-directory']],
] as [string, string[]][])('local directory search replaces unnamed %s', (host, topics) => {
  const picks = ['nominatim.openstreetmap.org', host, 'other.example'];
  expect(preferNearbySearch(picks, [], servers, topics)).toEqual([picks[0], photon, picks[2]]);
  expect(preferNearbySearch(picks, [host], servers, topics)).toEqual(picks);
  expect(preferNearbySearch(picks, [], servers, topics.slice(0, 1))).toEqual(picks);
  expect(preferNearbySearch(picks, [], [], topics)).toEqual(picks);
});

test.each([['eatery', 'games'], ['eatery', 'gaming'], ['store-locations', 'toys']])(
  'prefer geographic search for %s and %s', (topic, subtype) => {
    const picks = ['nominatim.openstreetmap.org', 'named.example', 'feed.example'];
    const route = [...servers, {apiHost: picks[2], tools: [{name: 'search_products'}]}];
    const topics = [topic, subtype];
    expect(preferNearbySearch(picks, [picks[1]], route, topics)).toEqual([...picks.slice(0, 2), photon]);
    expect(preferNearbySearch(picks, picks, route, topics)).toEqual(picks);
    route[1].tools[0].name = 'search_stores';
    expect(preferNearbySearch(picks, [], route, topics)).toEqual(picks);
  }
);

test('mapped retail searches retain named hosts and replace a deals feed', () => {
  const topics = ['store-locations', 'retail', 'shopping', 'maps'];
  const picks = ['nominatim.openstreetmap.org', 'biggo.com', 'slickdeals.net'];
  const routes = [...servers, { apiHost: picks[2], tools: [{ name: 'search_deals' }] }];
  expect(preferNearbySearch(picks, [], routes, topics)).toEqual([...picks.slice(0, 2), photon]);
  expect(preferNearbySearch(picks, [picks[2]], routes, topics)).toEqual(picks);
  expect(preferNearbySearch(picks, [], routes, topics.slice(0, 3))).toEqual(picks);
});

test('retain the Stockholm store locator when a nearby search is available', () => {
  const picks = ['nominatim.openstreetmap.org', 'clubpro-prod-6hl9ffgj.ue.gateway.dev', 'maps.stores.puma.com'];
  const routes = [...servers, { apiHost: picks[2], tools: [{ name: 'search_stores' }] }];
  expect(preferNearbySearch(picks, [], routes, [
    'store-locations', 'retail', 'shopping', 'local-services', 'business-directory', 'maps',
  ])).toEqual(picks);
});

test.each([
  ['zh.wikipedia.org', ['maps', 'business-directory']],
  ['notify.pushengage.com', ['maps', 'grocery-shopping']],
  ['langs.physio-pedia.com', ['home-services', 'find-doctors']],
] as const)('retain local specialists ahead of %s', (host, tags) => {
  const picks = ['nominatim.openstreetmap.org', 'directory.example', host];
  expect(preferNearbySearch(picks, [], servers, tags)).toEqual([...picks.slice(0, 2), photon]);
  expect(preferNearbySearch(picks, [host], servers, tags)).toEqual(picks);
  expect(preferNearbySearch(picks, [], [], tags)).toEqual(picks);
  expect(preferNearbySearch(picks, [], servers, ['articles'])).toEqual(picks);
});

test('local sports communities can use nearby lookup without a directory label', () => {
  const scores = 'www.thesportsdb.com';
  const picks = ['maps', scores, 'events'];
  const local = ['community', 'sports', 'local-services'];
  expect(preferNearbySearch(picks, [], servers, local)).toEqual(['maps', photon, 'events']);
  expect(preferNearbySearch(picks, [scores], servers, local)).toBe(picks);
  expect(preferNearbySearch(picks, [], servers, ['sports', 'community'])).toBe(picks);
});

test.each(['business-directory', 'maps', 'classes'])('local sports %s favors venue search over fixtures', label => {
  const fixtures = 'www.thesportsdb.com';
  const picks = [fixtures, 'nominatim.openstreetmap.org', 'booking.example'];
  const tags = ['sports', label];
  expect(preferNearbySearch(picks, [], servers, tags)).toEqual([photon, ...picks.slice(1)]);
  expect(preferNearbySearch(picks, [fixtures], servers, tags)).toEqual(picks);
  expect(preferNearbySearch(picks, [], [], tags)).toEqual(picks);
  const other = [fixtures, 'news.example', 'booking.example'];
  expect(preferNearbySearch(other, [], servers, tags)).toEqual(other);
});

test.each([
  ['ja.wikipedia.org', ['education', 'events']],
  ['fr.wikipedia.org', ['sports', 'education', 'business-directory']],
  ['prices.openfoodfacts.org', ['maps', 'grocery-shopping']],
  ['www.ebay.com', ['maps', 'grocery-shopping']],
  ['www.specialized.com', ['food-delivery']],
  ['biggo.com', ['food-delivery']],
] as [string, string[]][])('keeps local search and replaces unsuitable %s', (host, topics) => {
  const picks = ['nominatim.openstreetmap.org', host, 'other.example'];
  expect(preferLocalVendors(picks, [], servers, topics)).toEqual([picks[0], photon, picks[2]]);
  expect(preferLocalVendors(picks, [host], servers, topics)).toEqual(picks);
  expect(preferLocalVendors(picks, [], servers, [])).toEqual(picks);
  expect(preferLocalVendors(picks, [], [], topics)).toEqual(picks);
});

test.each([
  ['uk.wikipedia.org', ['education', 'business-directory', 'maps']],
  ['placedeparking.com', ['summer-camps', 'local-services']],
] as const)('local learning searches preserve relevant sources over %s', (host, topics) => {
  const picks = ['nominatim.openstreetmap.org', 'school.example', host];
  expect(preferLocalVendors(picks, [photon], servers, topics)).toEqual([...picks.slice(0, 2), photon]);
  expect(preferLocalVendors(picks, [host, photon], servers, topics)).toEqual(picks);
  expect(preferLocalVendors(picks, [photon], [], topics)).toEqual(picks);
  expect(preferLocalVendors(picks, [photon], servers, ['parking'])).toEqual(picks);
});

test.each([
  ['www.elgiganten.se', ['retail', 'business-directory']],
  ['outsideatlas.com', ['booking', 'facility-hours']],
  ['www.thesportsdb.com', ['sports', 'booking', 'education']],
] as const)('uses place search instead of unsupported %s', (host, tags) => {
  const picks = ['first', 'second', host];
  expect(preferNearbySearch(picks, [], servers, tags)).toEqual(['first', 'second', photon]);
  expect(preferNearbySearch(picks, [host], servers, tags)).toEqual(picks);
  expect(preferNearbySearch(picks, [], [], tags)).toEqual(picks);
});

test('home therapy prefers a suggested place directory over dentists', () => {
  const picks = ['first', 'second', 'dentmap.com.br'];
  const tags = ['therapy', 'find-doctors', 'home-services'];
  expect(preferNearbySearch(picks, [picks[2], photon], servers, tags)).toEqual(['first', 'second', photon]);
  expect(preferNearbySearch(picks, [picks[2]], servers, tags)).toEqual(picks);
});

test.each([
  ['empresasdelimpeza.ia.br', ['find-doctors', 'home-services']],
  ['firstcamp.se', ['child-care', 'local-services']],
  ['biggo.sg', ['community', 'business-directory']],
] as const)('local discovery replaces mismatched %s only with available nearby search', (host, intentLabels) => {
  const picks = [host, 'nominatim.openstreetmap.org', 'local.example'];
  const available = [...servers, { apiHost: host, tools: [{ name: 'search_products' }] }];
  expect(preferLocalVendors(picks, [], available, intentLabels)).toEqual([photon, ...picks.slice(1)]);
  expect(preferLocalVendors(picks, [host], available, intentLabels)).toBe(picks);
  expect(preferLocalVendors(picks, [], [], intentLabels)).toBe(picks);
  expect(preferLocalVendors(picks, [], available, ['shopping'])).toBe(picks);
});

test.each([
  ['pro.ixl.com', 'get_practice_recommendation', ['maps']],
  ['www.garmin.com', 'create_c_getcustomergroups', ['memberships']],
  ['biggo.com', 'search_products', ['memberships']],
  ['www.thesportsdb.com', 'list_upcoming_league_events', ['sports', 'price-comparison']],
] as const)('local directories preserve named and location-capable sources at %s', (host, name, topics) => {
  const picks = ['directory.example', host, 'local.example'];
  const tags = ['business-directory', ...topics];
  const tools = [{ name: String(name) }];
  const available = [...servers, { apiHost: host, tools }];
  expect(preferLocalVendors(picks, [], available, tags)).toEqual([picks[0], photon, picks[2]]);
  expect(preferLocalVendors(picks, [host], available, tags)).toBe(picks);
  expect(preferLocalVendors(picks, [], available, topics)).toBe(picks);
  tools.push({ name: 'search_locations' });
  expect(preferLocalVendors(picks, [], available, tags)).toBe(picks);
});

test.each(['community', 'reservations'])('local sports events with %s keep event search', label => {
  const league = 'www.thesportsdb.com';
  const picks = ['www.eventbrite.com', league, 'nominatim.openstreetmap.org'];
  const tags = ['sports', 'events', label];
  const tools = [{ name: 'list_upcoming_league_events' }, { name: 'get_league_table' }];
  const options = [...servers, { apiHost: league, tools }];
  expect(preferLocalVendors(picks, [], options, tags)).toEqual([picks[0], photon, picks[2]]);
  expect(preferLocalVendors(picks, [league], options, tags)).toEqual(picks);
  expect(preferLocalVendors(picks, [], options, ['sports', 'events'])).toEqual(picks);
  expect(preferLocalVendors(picks, [], options, [...tags, 'registration'])).toEqual(picks);
  tools.push({ name: 'search_venues' });
  expect(preferLocalVendors(picks, [], options, tags)).toEqual(picks);
});

test.each([
  ['api.ipify.org', 'get_forum_home', ['facility-search', 'local-services']],
  ['www.eldervoice.com', 'list_elderly_user_schedules', ['facility-search', 'local-services']],
  ['pro.ixl.com', 'get_practice_recommendation', ['business-directory', 'training-plans']],
  ['www.stjude.org', 'search_site_suggestions', ['health', 'business-directory', 'maps']],
  ['firstcamp.se', 'list_units_by_campsites', ['business-directory', 'shopping', 'product-catalog']],
] as [string, string, string[]][])('local directory replaces unsupported %s within budget', (host, name, intent) => {
  const picks = ['nominatim.openstreetmap.org', host, 'specialist.example'];
  const available = [...servers, { apiHost: host, tools: [{ name }] }];
  expect(preferLocalVendors(picks, [], available, intent)).toEqual([picks[0], photon, picks[2]]);
  expect(preferLocalVendors(picks, [host], available, intent)).toEqual(picks);
  expect(preferLocalVendors(picks, [], available.slice(1), intent)).toEqual(picks);
  expect(preferLocalVendors(picks, [], available, ['companion-calls'])).toEqual(picks);
});

test.each(['services.leadconnectorhq.com', 'cache.pythia.futureplc.com'])(
  'directory searches replace unnamed widget %s only with available nearby search', host => {
    const picks = ['nominatim.openstreetmap.org', host, 'directory.example'];
    const directory = ['maps', 'business-directory'];
    expect(preferNearbySearch(picks, [photon], servers, directory)).toEqual([picks[0], photon, picks[2]]);
    expect(preferNearbySearch(picks, [host], servers, directory)).toEqual(picks);
    expect(preferNearbySearch(picks, [], [], directory)).toEqual(picks);
    expect(preferNearbySearch(picks, [], servers, ['maps'])).toEqual(picks);
  }
);

test.each([
  ['en.wikipedia.org', ['local-services', 'home-services', 'gardening-pt']],
  ['kingsprice.com', ['store-locations', 'shopping', 'price-comparison']],
  ['api.findmykids.org', ['events', 'business-directory']],
  ['planerka.app', ['wedding-planning']],
  ['api-shop-in.savana.com', ['store-locations', 'party-supplies']],
])('local vendor lookup preserves named sources and budget for %s', (host, tags) => {
  const picks = ['nominatim.openstreetmap.org', host, 'other'];
  expect(preferLocalVendors(picks, [], servers, tags)).toEqual([picks[0], photon, 'other']);
  expect(preferLocalVendors(picks, [host], servers, tags)).toBe(picks);
  expect(preferLocalVendors(picks, [], [], tags)).toBe(picks);
});

test.each([
  ['biggo.com', ['business-directory', 'events', 'event-management']],
  ['support-diners.tablecheck.com', ['business-directory', 'events', 'eatery']],
  ['shop.ledger.com', ['store-locations', 'business-directory']],
  ['kling.ai', ['auctions', 'business-directory']],
  ['app.meetami.ai', ['pet-adoption', 'shelters']],
  ['fr.wikipedia.org', ['pet-adoption', 'local-services']],
  ['rinse.api.kustomerapp.com', ['business-directory', 'local-services']],
  ['tower-api.ankama.com', ['business-directory', 'municipal-services']],
  ['auctions.nhl.com', ['vehicle-auctions', 'cars']],
] as const)('preserves named sources and budget when replacing %s', (host, tags) => {
  const picks = ['first', host, 'third'];
  expect(preferNearbySearch(picks, [], servers, tags)).toEqual(['first', photon, 'third']);
  expect(preferNearbySearch(picks, [host], servers, tags)).toEqual(picks);
  expect(preferNearbySearch(picks, [], [], tags)).toEqual(picks);
  expect(preferNearbySearch(picks, [], servers, [])).toEqual(picks);
});

test.each([
  ['www.freshdirect.com', ['food-delivery', 'restaurants']],
  ['rinse.api.kustomerapp.com', ['food-delivery', 'restaurants']],
  ['fr.wikipedia.org', ['food-delivery', 'restaurants']],
  ['us-west-2-chat-server.frontapp.com', ['room-rentals']],
  ['happyshrimp.online', ['business-directory', 'promotions']],
  ['websosanh.vn', ['business-directory', 'customer-support']],
  ['uk.wikipedia.org', ['business-directory', 'learning', 'hobbies']],
  ['cruises.united.com', ['business-directory', 'booking']],
] as const)('keeps named %s but replaces an incidental match for nearby places', (host, tags) => {
  const picks = ['nominatim.openstreetmap.org', host, 'provider.example'];
  expect(preferNearbySearch(picks, [], servers, tags)).toEqual([picks[0], photon, picks[2]]);
  expect(preferNearbySearch(picks, [host], servers, tags)).toEqual(picks);
  expect(preferNearbySearch(picks, [], servers, ['shopping'])).toEqual(picks);
});
