import { catalogHints, preferReadTools } from './routeHosts';

const host = (apiHost: string, ...names: string[]) => ({
  apiHost, tools: names.map(name => ({ name })),
});
const first = host('first', 'list_products');
const second = host('second', 'search_places');
const beacon = host('obseu.example', 'create_mon', 'create_dc');
const metrics = host('smetrics.example', 'create_ee_or2_identity_acquire', 'list_id');
const nearby = host('nearby', 'search_places_near');
const storage = host('storage', 'list_storage_types');

it('promotes a storage specialist over a tracking beacon without losing alternatives', () => {
  const original = [first, beacon, second, nearby, storage];
  const ranked = preferReadTools(original,
    { labels: ['storage-rental', 'local-services', 'moving-services'] }, ['nearby']);
  expect(ranked).toEqual([first, storage, second, nearby, beacon]);
  expect(original[1]).toBe(beacon);
});

it.each([
  ['shipping', 'list_shipping_services'],
  ['shopping', 'search_products'],
  ['home-services', 'list_services'],
  ['repair-services', 'get_services'],
  ['local-services', 'search_nearby_establishments'],
])('uses a routed %s lookup and keeps the other defaults', (label, tool) => {
  const match = host('specialist', tool);
  const original = [first, second, metrics, storage, match];
  expect(preferReadTools(original, { labels: [label] }, []).slice(0, 3)).toEqual([first, second, match]);
});

it('retains named sites, mixed tools, unrelated operations and unique hosts', () => {
  const shopping = { labels: ['shopping'] };
  const catalog = host('catalog', 'search_products');
  for (const original of [
    [first, second, metrics, storage],
    [first, second, host('obs.example', 'create_mon', 'list_products'), catalog],
    [first, second, host('merchants.example', 'create_mon'), catalog],
    [first, second, host('obs.example'), catalog],
    [first, second, beacon, host('first', 'search_products')],
  ]) expect(preferReadTools(original, shopping, [])).toBe(original);
  const named = [first, second, beacon, catalog];
  expect(preferReadTools(named, shopping, [beacon.apiHost])).toBe(named);
  expect(preferReadTools([first, beacon, metrics, catalog], shopping, []).slice(0, 3))
    .toEqual([first, catalog, metrics]);
});

test.each([
  ['www.stark-moov.com', 'photon.komoot.io', 'search_places_near', ['home-services']],
  ['teqlyhbcobdjvfhaotgj.supabase.co', 'prod-mkt-gateway.mindbody.io', 'search_locations',
    ['therapy', 'find-doctors', 'appointments']],
] as [string, string, string, string[]][])('local search replaces unnamed %s only with a usable lookup', (source, target, tool, labels) => {
  const sites = [host(source, 'list'), host('nominatim.openstreetmap.org', 'search_places'), first, host(target, tool)];
  expect(preferReadTools(sites, { labels }, [])).toEqual([sites[3], sites[1], first, sites[0]]);
  expect(preferReadTools(sites, { labels }, [source])).toBe(sites);
  expect(preferReadTools(sites, { labels: ['moving-services', 'home-services'] }, [])).toBe(sites);
  const missing = [...sites.slice(0, 3), host(target, 'get_details')];
  expect(preferReadTools(missing, { labels }, [])).toBe(missing);
});

test('explicit-city directory requests can replace follow widgets but keep usable or named tools', () => {
  const request = {resultKind: 'place', labels: ['contractor-directory'], location_needed: false};
  const nearby = host('photon.komoot.io', 'search_places_near');
  const widget = host('notifications', 'get_expert_follow_status');
  const list = [first, second, widget, nearby];
  expect(preferReadTools(list, request, [])).toEqual([first, second, nearby, widget]);
  expect(preferReadTools(list, request, ['notifications'])).toBe(list);
  expect(preferReadTools(list, {...request, resultKind: 'product'}, [])).toBe(list);
  widget.tools.push({name: 'search_contractors'});
  expect(preferReadTools(list, request, [])).toBe(list);
});

it('keeps ticker forms out of coin collecting articles', () => {
  const wiki = host('wiki', 'search_articles');
  const servers = [wiki, host('ticker', 'get_coin_history_range')];
  const request = { intent: 'coin_value_check', resultKind: 'article', labels: ['education'] };
  expect(preferReadTools(servers, request, [])).toEqual([wiki]);
  expect(preferReadTools(servers, request, ['ticker'])).toEqual(servers);
  expect(preferReadTools(servers, {...request, labels: ['crypto']}, [])).toEqual(servers);
  expect(preferReadTools(servers.slice(1), request, [])).toEqual(servers.slice(1));
});

test.each([
  ['list_check2'],
  ['get_help_seo_info', 'get_user_tier_tags', 'get_support_case_counts', 'list_help_category_articles'],
  ['get_product_awards', 'get_product_expo_show', 'list_recent_order_records'],
])('place searches replace an unrelated feed starting with %s', (...names) => {
  const feed = host('feed', ...names);
  const map = host('photon.komoot.io', 'search_places_near');
  const original = [first, second, feed, map];
  const request = {resultKind: 'place', labels: ['community']};
  expect(preferReadTools(original, request, [])).toEqual([first, second, map, feed]);
  expect(preferReadTools(original, request, ['feed'])).toBe(original);
  expect(preferReadTools(original, {...request, resultKind: 'product'}, [])).toBe(original);
  expect(preferReadTools(original.slice(0, 3), request, [])).toEqual(original.slice(0, 3));
  const mixed = [first, second, host('feed', ...names, 'search_stores'), map];
  expect(preferReadTools(mixed, request, [])).toBe(mixed);
});

test.each(['clothing', 'jewelry'])('local %s search preserves the directory and named stores', label => {
  const prices = host('biggo.com.tw', 'search_products');
  const directory = host('nominatim.openstreetmap.org', 'search_places');
  const nearby = host('photon.komoot.io', 'search_places_near');
  const shop = host('api.hm.com', 'list_availability_local_targets');
  const route = [prices, shop, directory, nearby];
  const intent = { labels: ['store-locations', label], resultKind: 'place' };
  expect(preferReadTools(route, intent, [])).toEqual([nearby, shop, directory, prices]);
  expect(preferReadTools(route, intent, [prices.apiHost])).toEqual(route);
  expect(preferReadTools(route, {...intent, resultKind: 'product'}, [])).toEqual(route);
  expect(preferReadTools(route.slice(0, 3), intent, [])).toEqual(route.slice(0, 3));
});

test('local community fitness keeps both event providers and brings venue search into budget', () => {
  const scores = host('www.thesportsdb.com', 'search_leagues');
  const places = host('nominatim.openstreetmap.org', 'search_places');
  const events = host('events', 'search_events');
  const tickets = host('tickets', 'list_events');
  const route = [scores, tickets, events, places];
  const request = { location_needed: true, intent: 'event_search',
    labels: ['sports', 'events', 'community', 'health'] };
  expect(preferReadTools(route, request, ['events'])).toEqual([places, tickets, events, scores]);
  expect(preferReadTools(route, request, [scores.apiHost])).toBe(route);
  expect(preferReadTools(route, {...request, location_needed: false}, [])).toBe(route);
  expect(preferReadTools(route, {...request, labels: ['sports', 'events']}, [])).toBe(route);
  const missing = route.slice(0, 3);
  expect(preferReadTools(missing, request, [])).toBe(missing);
});

it.each([
  ['storage_rental', 'place', 'biggo.com'],
  ['equipment_rental', 'product', 'websosanh.vn'],
  ['store_search', 'place', 'websosanh.vn'],
])('keeps nearby search for %s within three sites', (intent, resultKind, domain) => {
  const catalog = host(domain, 'search_products');
  const map = host('photon.komoot.io', 'search_places_near');
  const sites = [first, catalog, second, map];
  const request = { intent, resultKind, location_needed: true, labels: ['business-directory'] };
  expect(preferReadTools(sites, request, [])).toEqual([first, map, second, catalog]);
  expect(preferReadTools(sites, request, [domain])).toBe(sites);
  expect(preferReadTools(sites, {...request, intent: 'product_search'}, [])).toBe(sites);
  expect(preferReadTools([first, host(domain, 'search_products', 'search_stores'), second, map],
    request, [])[1].apiHost).toBe(domain);
});

it('keeps named sites and promotes nearby search over unrelated catalogs for local searches', () => {
  for (const [intent, domain] of [
    ['coworking_search', 'www.sagepub.com'],
    ['jewelry_sale_locations', 'kundenservice.zvab.com'],
  ]) {
    const request = {intent, labels: [], resultKind: 'place'};
    const catalog = host(domain, 'list_books');
    const places = host('photon.komoot.io', 'search_places_near');
    const input = [first, catalog, second, places];
    expect(preferReadTools(input, request, [])).toEqual([first, places, second, catalog]);
    expect(preferReadTools(input, request, [domain])).toEqual(input);
    expect(preferReadTools(input, {...request, resultKind: 'product'}, [])).toEqual(input);
    expect(preferReadTools([...input.slice(0, 3), host(places.apiHost, 'reverse')], request, []))
      .toEqual([...input.slice(0, 3), host(places.apiHost, 'reverse')]);
  }
});

it('keeps location tools ahead of game account endpoints for venue searches', () => {
  const request = {intent: 'venue_search', resultKind: 'place', location_needed: false,
    labels: ['gaming', 'business-directory', 'maps']};
  const account = host('account', 'get_currency_settings', 'get_username_info');
  const photon = host('photon.komoot.io', 'search_places_near');
  const servers = [first, second, account, photon];
  expect(preferReadTools(servers, request, [])).toEqual([first, second, photon, account]);
  expect(preferReadTools(servers, request, ['account'])).toEqual(servers);
  expect(preferReadTools(servers, {...request, resultKind: 'product'}, [])).toEqual(servers);
  account.tools.push({name: 'search_venues'});
  expect(preferReadTools(servers, request, [])).toEqual(servers);
});

test('local lessons and game venues keep directory coverage within three sites', () => {
  const osm = host('nominatim.openstreetmap.org', 'search_places');
  const nearby = host('photon.komoot.io', 'search_places_near');
  const events = host('events.example', 'search_events_by_place');
  for (const [intent, query, spare] of [
    ['class_search', 'swimming', host('www.thesportsdb.com', 'search_teams')],
    ['class_search', 'уроки сёрфинга', host('ru.wikipedia.org', 'search_articles')],
    ['tutor_search', 'репетитор математика', host('ru.wikipedia.org', 'search_articles')],
    ['cafe_search', 'ボードゲームカフェ', host('games.example', 'get_today_game')],
    ['store_search', 'jeux de société', host('games.example', 'list_games')],
  ] as const) {
    const request = { intent, query, labels: ['education'], where: { kind: 'place' }, resultKind: 'place' };
    const input = [osm, events, spare, nearby];
    expect(preferReadTools(input, request, [])).toEqual([osm, events, nearby, spare]);
    expect(preferReadTools(input, request, [spare.apiHost])).toEqual(input);
    expect(preferReadTools(input, { ...request, where: null }, [])).toEqual(input);
    const unavailable = [osm, events, spare, host(nearby.apiHost, 'get_place')];
    expect(preferReadTools(unavailable, request, [])).toEqual(unavailable);
  }
});

test('nearby tutors keep the named catalog and replace only unrequested encyclopedias', () => {
  const catalog = host('teacher.eno.vn', 'search_content');
  const vi = host('vi.wikipedia.org', 'search_articles');
  const en = host('en.wikipedia.org', 'search_articles');
  const osm = host('nominatim.openstreetmap.org', 'search_places');
  const nearby = host('photon.komoot.io', 'search_places_near');
  const input = [catalog, vi, en, osm, nearby];
  const request = { intent: 'tutor_search', labels: ['education'], location_needed: true };
  expect(preferReadTools(input, request, [catalog.apiHost])).toEqual([catalog, nearby, osm, en, vi]);
  expect(preferReadTools(input, request, [vi.apiHost])).toEqual([catalog, vi, osm, en, nearby]);
  expect(preferReadTools(input, { ...request, location_needed: false }, [])).toEqual(input);
  const unavailable = [catalog, vi, en, host(osm.apiHost, 'get_place'), nearby];
  expect(preferReadTools(unavailable, request, [])).toEqual(unavailable);
});

test.each([
  ['fr', 'diving_certification', 'Comment passer son brevet de plongée pas cher'],
  ['es', 'diving_certification', 'Cómo sacarme el título de buceo barato'],
  ['de', 'diving_certification', 'Wie mache ich günstig den Tauchschein?'],
  ['de', 'diving_certificate_search', 'Wie mache ich günstig den Tauchschein?'],
  ['en', 'phone_lookup', 'How to check if a used phone is stolen'],
  ['ko', 'stolen_phone_check', '중고폰이 도난품인지 확인하는 방법'],
])('selects searchable references for %s instructions only', (language, intent, requestText) => {
  const article = host(language + '.wikipedia.org', 'search_articles');
  const servers = [first, article];
  const request = { language, intent, requestText, labels: [], location_needed: false };
  expect(catalogHints(['one', 'two', 'three'], request)).toEqual(
    language === 'en' ? ['en.wikipedia.org', 'one', 'two'] : [article.apiHost, 'en.wikipedia.org', 'one']);
  expect(preferReadTools(servers, request, [])).toEqual([article]);
  expect(preferReadTools(servers, { ...request, location_needed: true }, [])).toEqual(servers);
  expect(preferReadTools(servers, { ...request, requestText: requestText + ' IMEI 123' }, [])).toEqual(servers);
});

it.each([
  ['How to learn to ice skate as an adult', 'education_search', 'sports',
    'search_destination_events', 'en.wikipedia.org', 'search_articles'],
  ['Confronta TV OLED e QLED', 'product_comparison', 'consumer-electronics',
    'list_graphql', 'hawk.techradar.com', 'get_deals_widget'],
])('keeps a relevant read tool in budget for %s', (requestText, intent, label, tool, domain, read) => {
  const request = { requestText, intent, labels: [label], selection: 'all', location_needed: false };
  const servers = [host('other', tool), first, second, host(domain, read)];
  expect(preferReadTools(servers, request, [])).toEqual([servers[3], first, second, servers[0]]);
  expect(preferReadTools(servers, request, ['other'])[0]).toBe(servers[3]);
  expect(preferReadTools(servers, { ...request, requestText: requestText + ' on Other' }, ['other'])).toEqual(servers);
  expect(preferReadTools(servers, { ...request, location_needed: true }, [])).toEqual(servers);
});

test('local rentals and markets keep listings and replace only irrelevant feeds', () => {
  const osm = host('nominatim.openstreetmap.org', 'search_places');
  const nearby = host('photon.komoot.io', 'search_places_near');
  const listings = host('events.example', 'list_local_events');
  for (const [intent, tool] of [['camera_rental', 'list_pusher_channel'], ['market_search', 'list_track_groups']]) {
    const spare = host('feed.example', tool);
    const input = [osm, listings, spare, nearby];
    const request = {intent, labels: ['business-directory'], where: {kind: 'place'}};
    expect(preferReadTools(input, request, [])).toEqual([osm, listings, nearby, spare]);
    expect(preferReadTools(input, request, [spare.apiHost])).toEqual(input);
    spare.tools.push({name: 'search_venues'});
    expect(preferReadTools(input, request, [])).toEqual(input);
  }
});

it.each([
  ['calorie_lookup', 'How many calories does swimming burn', ['calorie-tracking'],
    'www.myfitnesspal.com', 'search_exercises'],
  ['event_search', 'Fiere dei giochi da tavolo a Roma', ['events', 'games'],
    'www.eventbrite.com', 'search_events'],
  ['grocery_price_comparison', 'Confronta i prezzi della spesa nei supermercati di Roma',
    ['grocery-prices', 'italy'], 'prices.openfoodfacts.org', 'list_prices'],
] as const)('keeps a searchable source within budget for %s', (intent, requestText, labels, domain, tool) => {
  const exercise = intent === 'calorie_lookup';
  const request = { intent, requestText, labels: [...labels], location_needed: false,
    language: exercise ? 'en' : 'it', where: exercise ? null : { kind: 'place' } };
  expect(catalogHints(['one', 'two'], request)).toEqual(['one', 'two', domain]);
  const source = host(domain, tool);
  const existing = [first, second, nearby];
  expect(preferReadTools([...existing, source], request, []).slice(0, 3)).toEqual([first, second, source]);
  expect(preferReadTools([...existing, host(domain, 'get_menu')], request, []).slice(0, 3)).toEqual(existing);
  expect(catalogHints([], {...request, requestText: 'unrelated'})).not.toContain(domain);
});

test('display comparisons replace the latest article feed but retain product searches', () => {
  const feed = host('www.techradar.com', 'list_latest_best_articles', 'get_comment_count');
  const deals = host('hawk.techradar.com', 'get_deals_widget');
  const request = { requestText: 'Confronta TV OLED e QLED', intent: 'product_comparison',
    labels: ['consumer-electronics'], selection: 'all', location_needed: false };
  expect(preferReadTools([feed, first, second, deals], request, [feed.apiHost]))
    .toEqual([deals, first, second, feed]);
  const searchable = host(feed.apiHost, 'list_latest_best_articles', 'search_products');
  expect(preferReadTools([searchable, first, second, deals], request, [feed.apiHost])[0]).toBe(searchable);
});

it('recognizes an apartment type as the size context for a move', () => {
  const sizes = host('www.imoving.com', 'list_storage_types');
  expect(preferReadTools([first, sizes], {
    labels: ['storage', 'moving-services'], slots: [{name: 'property_type', value: 'bilocale'}],
    requestText: 'Confronta le dimensioni dei box di deposito per il trasloco di un bilocale',
  }, [])).toEqual([sizes]);
});

it('uses nearby search for international schools without asking for a postcode', () => {
  const map = host('photon.komoot.io', 'search_places_near');
  const zip = host('education.scholastic.com', 'search_schools_by_zipcode');
  const request = {labels: ['schools'], intent: 'school_search', resultKind: 'place',
    location_needed: true, slots: [{name: 'school_type', value: 'international'}]};
  expect(preferReadTools([zip, map], request, [])).toEqual([map]);
  expect(preferReadTools([zip], request, [])).toEqual([zip]);
});

it('keeps dated hotel searches available when dates are specified', () => {
  const city = host('www.price.win', 'search_hotels_without_dates');
  const booking = host('www.agoda.com', 'search_hotels_graphql');
  const request = {labels: ['hotels'], language: 'sv', resultKind: 'place', location_needed: false,
    where: {kind: 'place'}, intent: 'hotel_booking', requestText: 'Husdjursvänliga hotell i Göteborg'};
  expect(preferReadTools([city, booking], request, [])).toEqual([city]);
  expect(preferReadTools([city, booking], {...request, when: {text: 'imorgon'}}, [])).toContain(booking);
});

it('avoids holiday programs for international school discovery', () => {
  const programs = host('www.teamkids.com.au', 'list_school_holiday_programs');
  const map = host('photon.komoot.io', 'search_places_near');
  const request = {labels: ['schools'], intent: 'school_search', resultKind: 'place',
    location_needed: true, slots: [{name: 'school_type', value: 'international'}]};
  expect(preferReadTools([programs, map], request, [])).toEqual([map]);
  expect(preferReadTools([programs], request, [])).toEqual([programs]);
});

it('requests undated discovery for Swedish pet-friendly hotel searches', () => {
  const request = {labels: ['hotels'], language: 'sv', intent: 'hotel_search', resultKind: 'place',
    requestText: 'Husdjursvänliga hotell i Göteborg', location_needed: false, where: {kind: 'place', places: []}};
  const city = host('www.price.win', 'search_hotels_without_dates');
  const booking = host('www.agoda.com', 'search_hotels_graphql');
  const guide = host('sv.wikivoyage.org', 'search_articles');
  expect(catalogHints([], request)).toContain(city.apiHost);
  expect(preferReadTools([guide, booking, city], request, [])).toEqual([guide, city]);
  expect(catalogHints([], {...request, when: {text: 'imorgon'}})).not.toContain(city.apiHost);
});

it.each(['de','en','es','fr','it','ja','ko','pt','ru','sv','th','uk','vi','zh','zh-hant'])(
  'uses nearby search ahead of a blog-only directory candidate in %s', language => {
    const map = host('nominatim.openstreetmap.org', 'search_places');
    const blog = host('example.org', 'list_blog');
    const places = host('photon.komoot.io', 'search_places_near');
    const input = {intent: 'farm_search', resultKind: 'place', language,
      location_needed: true, labels: ['business-directory', 'maps']};
    const sites = [map, second, blog, places];
    expect(preferReadTools(sites, input, [])[2]).toBe(places);
    expect(preferReadTools(sites, input, [blog.apiHost])[2]).toBe(blog);
    const mixed = host(blog.apiHost, 'list_blog', 'search_locations');
    expect(preferReadTools([map, second, mixed, places], input, [])[2]).toBe(mixed);
    expect(preferReadTools(sites, {...input, location_needed: false}, [])[2]).toBe(blog);
  });

it.each('en de es fr it pt sv ru uk ja ko zh zh-hant th vi'.split(' '))(
  'keeps retail comparisons clear of licence tables and help widgets in %s', language => {
    const help = host('support.google.com', 'list_search', 'list_render', 'create_logjourney');
    const licenses = host('benchmarks.ul.com', 'list_cooltown_ajax_prices', 'list_generate_204');
    const retail = host('shop.example', 'search_products');
    const sites = [help, licenses, retail];
    const request = {language, labels: ['home-appliances'], intent: 'price_comparison_sites'};
    expect(preferReadTools(sites, request, [])).toEqual([retail]);
    expect(preferReadTools(sites, request, [help.apiHost])).toContain(help);
    expect(preferReadTools(sites, {...request, labels: ['software']}, [])).toEqual(sites);
    expect(preferReadTools([host(help.apiHost, 'compare_products'), retail], request, [])).toHaveLength(2);
  });
