import { catalogHints, preferReadTools, rankLocalDirectory } from './routeHosts';

const intent = {
  intent: 'product_search', resultKind: 'product', location_needed: false,
  labels: ['shopping', 'product-catalog', 'electronics'],
};
const hosts = ['first', 'second', 'third'];

test.each([
  ['UA', 'api.epicentrk.ua'], ['MX', 'www.liverpool.com.mx'], ['KZ', 'www.flip.kz'],
  ['SE', 'www.prisjakt.nu'], ['BR', 'www.americanas.com.br'], ['FR', 'www.lesnumeriques.com'],
  ['DE', 'www.testberichte.de'],
])('keeps the leading suggestions and recalls a product source in %s', (country, host) => {
  expect(catalogHints(hosts, intent, country)).toEqual(['first', 'second', host, 'third']);
  expect(catalogHints([host, ...hosts], intent, country)).toEqual([host, ...hosts]);
  expect(catalogHints([...hosts, host], intent, country)).toEqual(['first', 'second', host, 'third']);
  expect(catalogHints([], {...intent, intent: 'product_comparison'}, country)).toEqual([host]);
});

test('preserves nearby, specialized, unknown-market and non-retail requests', () => {
  for (const patch of [
    {location_needed: true}, {intent: 'app_search'}, {resultKind: 'article'},
    ...['store-locations', 'pharmacy', 'used-goods', 'food-delivery'].map(label =>
      ({labels: [...intent.labels, label]})),
  ]) expect(catalogHints(hosts, {...intent, ...patch}, 'UA')).toEqual(hosts);
  expect(catalogHints(hosts, intent)).toEqual(hosts);
  expect(catalogHints(hosts, intent, 'CA')).toEqual(hosts);
  expect(catalogHints(hosts, {...intent, labels: ['shopping', 'product-catalog', 'fashion']}, 'FR')).toEqual(hosts);
});

test('book recommendations have a keyword search without displacing an existing book catalog', () => {
  const books = {...intent, intent: 'book_search', labels: ['novels','books','recommendations']};
  expect(catalogHints(hosts, books, 'IT').slice(0, 3)).toEqual(['first', 'second', 'openlibrary.org']);
  expect(catalogHints(['itunes.apple.com'], books)).toEqual(['itunes.apple.com']);
  expect(catalogHints([], {...books, location_needed:true})).toEqual([]);
});

test('reverse geocoding alone cannot locate nearby repair professionals', () => {
  const request = {resultKind: 'place', labels: ['find-professionals'], location_needed: true};
  expect(catalogHints(hosts, request, 'BR')).toBe(hosts);
});

test.each([
  ['US', 'home-services', 'www.bbb.org', 'suggest_search_terms'],
  ['CA', 'repair-services', 'www.bbb.org', 'suggest_search_terms'],
  ['GB', 'fitness-classes', 'prod-mkt-gateway.mindbody.io', 'search_locations'],
])('local search preserves real tools and displaces telemetry in %s', (country, label, host, tool) => {
  const local = { resultKind: 'place', labels: [label], location_needed: true };
  const geo = 'nominatim.openstreetmap.org';
  const server = (apiHost: string, name: string) => ({apiHost, tools: [{name}]});
  const a = server(geo, 'search_places');
  const b = server('obs.cheqzone.com', 'telemetry');
  const c = server('other', 'search_businesses');
  const d = server(host, tool);
  const routes = [a, b, c, d];
  expect(catalogHints(hosts, local, country).slice(0,3)).toEqual(['first', 'second', host]);
  expect(rankLocalDirectory(routes, local, country)).toEqual([a,d,c,b]);
  expect(routes).toEqual([a,b,c,d]);
  expect(rankLocalDirectory([a,b,c,server(host, 'create_request')], local, country)[1]).toBe(b);
  expect(rankLocalDirectory(routes, {...local,location_needed:false}, country)).toBe(routes);
  expect(rankLocalDirectory([a,server('photon.komoot.io','search_places_near'),c,d], local, country)[1]).toBe(d);
  expect(rankLocalDirectory([a,c,server('shop','search_stores'),d], local, country)[1]).toBe(c);
});

test.each([
  ['rödvin', 'api-extern.systembolaget.se', 'search_products'],
  ['campingutrustning nybörjare', 'www.blocket.se', 'search_for_sale_items'],
])('recalls a Swedish catalog for %s only with a matching operation', (query, apiHost, name) => {
  const request = {...intent, query, labels: ['shopping', 'product-catalog', 'camping', 'outdoor']};
  expect(catalogHints(hosts, request, 'SE')).toEqual(['first', 'second', apiHost, 'third']);
  expect(catalogHints(hosts, request, 'CA')).toBe(hosts);
  const servers = [...hosts, apiHost].map(host => ({apiHost: host, tools: [{name: 'get_menu'}]}));
  expect(rankLocalDirectory(servers, request, 'SE')).toBe(servers);
  servers[3].tools = [{name}];
  expect(rankLocalDirectory(servers, request, 'SE')[2].apiHost).toBe(apiHost);
});

test('Vietnamese card comparisons include available comparison search', () => {
  const card = { intent: 'credit_card_comparison', resultKind: 'product',
    labels: ['credit-cards', 'price-comparison'] };
  const site = 'websosanh.vn';
  const servers = [...hosts, site].map(apiHost => ({apiHost, tools: [{name: 'search_products'}]}));
  expect(catalogHints(hosts, card, 'VN').slice(0, 3)).toEqual(['first', 'second', site]);
  expect(rankLocalDirectory(servers, card, 'VN')[2].apiHost).toBe(site);
  expect(rankLocalDirectory(servers, card, 'US')).toBe(servers);
  expect(rankLocalDirectory(servers.slice(0, 3), card, 'VN')).toEqual(servers.slice(0, 3));
});

test('keeps two Swedish price indexes alongside searchable apparel listings', () => {
  const request = {...intent, query: 'jeans', labels: ['shopping', 'price-comparison']};
  const indexes = ['www.prisjakt.nu', 'www.pricerunner.se', 'priskolla.se']
    .map(apiHost => ({apiHost, tools: [{name: 'list_search'}]}));
  const store = {apiHost: 'www.storenvy.com', tools: [{name: 'list_search_stores'}]};
  const servers = [...indexes, store];
  expect(rankLocalDirectory(servers, request, 'SE')).toEqual([indexes[0], indexes[1], store, indexes[2]]);
  for (const patch of [{query: 'laptop'}, {location_needed: true}]) {
    expect(rankLocalDirectory(servers, {...request, ...patch}, 'SE')).toBe(servers);
  }
  const unavailable = [...indexes, {...store, tools: []}];
  expect(rankLocalDirectory(unavailable, request, 'SE')).toBe(unavailable);
});

test.each([
  ['meditation_app_search', 'meditation', 'product'],
  ['app_recommendation', 'meditation', 'product'],
  ['language_app_search', 'language-learning', 'generic'],
  ['language_app_search', 'language-learning', 'product'],
  ['app_search', 'language-learning', 'product'],
  ['app_recommendation', 'language-learning', 'product'],
])('routes %s to app search for %s (%s)', (action, label, resultKind) => {
  const request = {intent: action, labels: [label], resultKind};
  const store = 'itunes.apple.com';
  expect(catalogHints(hosts, request)).toEqual(['first', 'second', store, 'third']);
  const servers = [...hosts, store].map(apiHost => ({apiHost, tools: [{name: 'search_articles'}]}));
  expect(rankLocalDirectory(servers, request)).toBe(servers);
  servers[3].tools = [{name: 'search_apps'}];
  expect(rankLocalDirectory(servers, request)[2]).toBe(servers[3]);
  expect(catalogHints(hosts, {...request, intent: 'course_search'})).toBe(hosts);
});

test('Brazilian notebook searches include product search alongside storefronts', () => {
  const request = {...intent, query: 'notebook estudante ensino médio'};
  expect(catalogHints(hosts, request, 'br')).toEqual(['first', 'second', 'kabum.com.br', 'third']);
  expect(catalogHints(hosts, request, 'MX')[2]).toBe('www.liverpool.com.mx');
  expect(catalogHints(hosts, {...request, location_needed: true}, 'BR')).toBe(hosts);
});

test('secondhand store discovery fills vacant hints without changing product searches', () => {
  const store = {resultKind: 'place', labels: ['secondhand-shopping', 'stores', 'classifieds']};
  const photon = 'photon.komoot.io';
  const osm = 'nominatim.openstreetmap.org';
  expect(catalogHints(['olx.ua'], store)).toEqual(['olx.ua', photon, osm]);
  expect(catalogHints([photon, 'olx.ua'], store)).toEqual([photon, 'olx.ua', osm]);
  expect(catalogHints(['a', 'b', 'c'], store)).toEqual(['a', 'b', 'c']);
  expect(catalogHints(['olx.ua'], {...store, resultKind: 'product'})).toEqual(['olx.ua']);
});

test.each(['KR', 'SE', 'JP'])('recalls searchable studios for fitness membership prices in %s', country => {
  const request = country === 'JP'
    ? { intent: 'yoga_membership_search', resultKind: 'place', labels: ['membership-plans', 'pricing'] }
    : { intent: 'membership_search', resultKind: 'product', labels: ['fitness-classes', 'membership-plans', 'pricing'] };
  const apiHost = 'prod-mkt-gateway.mindbody.io';
  expect(catalogHints([], request, country)).toEqual([apiHost]);
  const top = hosts.map(host => ({ apiHost: host, tools: [] }));
  const studio = { apiHost, tools: [{ name: 'search_locations' }] };
  expect(rankLocalDirectory([...top, studio], request, country).slice(0, 3)).toEqual([...top.slice(0, 2), studio]);
  const unsupported = [...top, { apiHost, tools: [{ name: 'geolocate_user' }] }];
  expect(rankLocalDirectory(unsupported, request, country)).toEqual(unsupported);
  expect(catalogHints([], { ...request, intent: 'subscription_search' }, country)).toEqual([]);
});

test('diet comparisons recall article search and require the operation for promotion', () => {
  const request = { ...intent, intent: 'diet_comparison', resultKind: 'article', labels: ['diet-and-nutrition'] };
  const apiHost = 'healthcentral.com';
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['first', 'second', apiHost]);
  const servers = [...hosts, apiHost].map(apiHost => ({ apiHost, tools: [{ name: 'feed' }] }));
  expect(rankLocalDirectory(servers, request)).toEqual(servers);
  servers[3].tools = [{ name: 'search_articles' }];
  expect(rankLocalDirectory(servers, request)[2].apiHost).toBe(apiHost);
});

test.each([
  ['studio_search', 'estudios hot yoga Madrid', false],
  ['class_search', '孕婦 瑜珈', true],
  ['fitness_class_search', 'โยคะ คนท้อง', true],
] as const)('routes local yoga requests for %s to searchable studios', (intent, query, location_needed) => {
  const request = { intent, query, location_needed, resultKind: location_needed ? 'generic' : 'place',
    labels: location_needed ? ['events'] : ['business-directory'] };
  const apiHost = 'prod-mkt-gateway.mindbody.io';
  const top = hosts.map(host => ({ apiHost: host, tools: [] }));
  const studio = { apiHost, tools: [{ name: 'search_locations' }] };
  expect(catalogHints(hosts, request)).toEqual(['first', 'second', apiHost, 'third']);
  expect(rankLocalDirectory([...top, studio], request)).toEqual([top[0], top[1], studio, top[2]]);
  const unsupported = [...top, { apiHost, tools: [] }];
  expect(rankLocalDirectory(unsupported, request)).toEqual(unsupported);
  expect(catalogHints(hosts, { ...request, query: 'music' })).toEqual(hosts);
});

test('food markets keep event search and replace ticket packages with place search', () => {
  const request = {...intent, intent: 'food_market_search', resultKind: 'place', labels: ['events', 'local-services']};
  const servers = ['nominatim.openstreetmap.org', 'www.eventbrite.com', 'travel.ticketmaster.com', 'photon.komoot.io']
    .map(apiHost => ({apiHost, tools: [{name: 'search_places_near'}]}));
  expect(rankLocalDirectory(servers, request)).toEqual([servers[0], servers[1], servers[3], servers[2]]);
  expect(rankLocalDirectory(servers, {...request, intent: 'event_search'})).toBe(servers);
  servers[3].tools = [];
  expect(rankLocalDirectory(servers, request)).toBe(servers);
});

it('keeps workspace directories while replacing retail with an available place lookup', () => {
  const request = { intent: 'coworking_search', resultKind: 'place', labels: [] };
  const servers = ['www.wework.com', 'shopee.sg', 'api.deskpass.com', 'photon.komoot.io']
    .map(apiHost => ({ apiHost, tools: [{ name: 'search_products' }] }));
  expect(rankLocalDirectory(servers, request)).toBe(servers);
  servers[3].tools.push({ name: 'search_places_near' });
  expect(rankLocalDirectory(servers, request)).toEqual([servers[0], servers[3], servers[2], servers[1]]);
  expect(rankLocalDirectory(servers, { ...request, resultKind: 'article' })).toBe(servers);
});

test('collectibles events get event search without displacing named providers', () => {
  const event = {intent: 'event_search', labels: ['events', 'collectibles'], query: '高雄 收藏品 展覽'};
  const site = 'www.eventbrite.com';
  expect(catalogHints([], event)).toEqual([site]);
  expect(catalogHints([site], event)).toEqual([site]);
  expect(catalogHints(['a','b','c'], event)).toEqual(['a','b','c']);
  expect(catalogHints([], {...event, intent: 'product_search'})).toEqual([]);
});

test.each(['sell_items', 'item_sale'])('local collectible resale keeps marketplaces for %s', intent => {
  const sale = {intent, labels: ['collectibles', 'classifieds'], where: {kind: 'place'}};
  const hosts = ['www.kijiji.ca', 'www.ebay.ca'];
  expect(catalogHints(hosts, sale)).toEqual([...hosts, 'nominatim.openstreetmap.org']);
  expect(catalogHints(hosts, {...sale, where: null})).toEqual(hosts);
  expect(catalogHints(hosts, {...sale, where: {kind: 'online'}})).toEqual(hosts);
});

test.each([
  ['โยคะคนท้อง', 'events', 'obs.cheqzone.com'],
  ['孕婦瑜珈', 'class-schedules', 'mindbodygreen.api.kustomerapp.com'],
])('scheduled classes retain studio hints and replace unrelated tools for %s', (query, label, noise) => {
  const request = {intent: 'class_search', query, location_needed: true, labels: ['fitness-classes', label]};
  const studio = 'prod-mkt-gateway.mindbody.io';
  const events = 'www.eventbrite.com';
  expect(catalogHints([studio], request)).toEqual([studio, events]);
  const top = ['first', noise, 'third'].map(apiHost => ({apiHost, tools: []}));
  const search = {apiHost: events, tools: [{name: 'search_events'}]};
  const servers = [...top, search];
  expect(rankLocalDirectory(servers, request)).toEqual([top[0], search, top[2], top[1]]);
  expect(rankLocalDirectory(servers, {...request, query: 'music'})).toEqual(servers);
  expect(rankLocalDirectory(top, request)).toEqual(top);
});

test('Taiwan overseas card comparisons recover the card feed without expanding selection', () => {
  const card = { ...intent, intent: 'credit_card_comparison', query: '旅遊信用卡 無海外手續費',
    labels: ['finance', 'payments', 'travel', 'reviews', 'recommendations', 'deals'] };
  const site = 'www.money101.com.tw';
  const generic = [...hosts, site].map(apiHost => ({ apiHost, tools: [{ name: 'list_latest_blog_articles' }] }));
  const feed = { apiHost: site, tools: [{ name: 'list_overseas_credit_card_articles' }] };
  expect(catalogHints([], card, 'TW')).toEqual([site]);
  expect(catalogHints([site], card, 'TW')).toEqual([site]);
  expect(catalogHints([], card, 'HK')).toEqual([]);
  expect(catalogHints([], { ...card, query: '擔保信用卡' }, 'TW')).toEqual([]);
  expect(rankLocalDirectory(generic, card, 'TW')).toBe(generic);
  const ranked = rankLocalDirectory([...generic.slice(0, 3), feed], card, 'TW');
  expect(ranked.slice(0, 3)).toEqual([generic[0], generic[1], feed]);
});

test('Taiwan lounge benefit searches recover the card directory only with its card feed', () => {
  const card = { ...intent, intent: 'credit_card_search', query: '信用卡 機場貴賓室',
    labels: ['credit-cards', 'airports', 'rewards-programs', 'loyalty-programs', 'travel', 'finance'] };
  const site = 'www.money101.com.tw';
  const travel = hosts.map(apiHost => ({ apiHost, tools: [] }));
  const feed = { apiHost: site, tools: [{ name: 'list_overseas_credit_card_articles' }] };
  expect(catalogHints([], card, 'TW')).toEqual([site]);
  expect(catalogHints([], card, 'HK')).toEqual([]);
  expect(catalogHints([], { ...card, query: '機場接送' }, 'TW')).toEqual([]);
  expect(rankLocalDirectory(travel, card, 'TW')).toBe(travel);
  expect(rankLocalDirectory([...travel, feed], card, 'TW').slice(0, 3))
    .toEqual([travel[0], travel[1], feed]);
});

test('local marketplace sales can find dealers without a collectibles label', () => {
  const sale = {intent: 'sell_items', resultKind: 'place', labels: ['marketplace', 'classifieds'], where: {kind: 'place'}};
  expect(catalogHints(['listing'], sale)).toEqual(['listing', 'nominatim.openstreetmap.org']);
  expect(catalogHints(['listing'], {...sale, resultKind: 'product'})).toEqual(['listing']);
});

test('keeps a suggested laptop review source within the hint budget', () => {
  const review = 'www.engadget.com';
  const ranked = [...hosts, review];
  const request = {...intent, labels: ['gaming', 'reviews', 'product-catalog'],
    query: 'Gaming Laptop Test Bestenliste'};
  expect(catalogHints(ranked, request, 'DE')).toEqual(['first', 'second', review, 'third']);
  expect(catalogHints(hosts, request, 'DE')).toBe(hosts);
  expect(catalogHints(ranked, {...request, query: 'gaming mouse'}, 'DE')).toBe(ranked);
});

test('fills an unused Ukrainian phone comparison slot without a shopping label', () => {
  const pair = ['allo.ua', 'www.rtings.com'];
  const request = {...intent, labels: ['smartphones', 'price-comparison', 'product-catalog']};
  expect(catalogHints(pair, request, 'UA')).toEqual([...pair, 'api.epicentrk.ua']);
  expect(catalogHints(hosts, request, 'UA')).toBe(hosts);
  expect(catalogHints(pair, request, 'PL')).toBe(pair);
  expect(catalogHints(pair, {...request, location_needed:true}, 'UA')).toBe(pair);
});

test.each([
  ['branch_locator', ['banking']],
  ['genealogy_society_search', ['business-directory']],
  ['coworking_search', ['coworking', 'meetings']],
] as const)('includes place lookup for nearby %s', (intent, labels) => {
  const request = { intent, labels, resultKind: 'place', location_needed: true };
  const map = 'nominatim.openstreetmap.org';
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['first', 'second', map]);
  const servers = [...hosts, map].map(apiHost => ({ apiHost, tools: [] as { name: string }[] }));
  expect(rankLocalDirectory(servers, request)).toBe(servers);
  servers[3].tools.push({ name: 'search_places' });
  expect(rankLocalDirectory(servers, request)[2]).toBe(servers[3]);
  expect(rankLocalDirectory(servers, { ...request, location_needed: false })).toBe(servers);
});

test.each([
  ['venue_rental', ['events'], 'place'],
  ['senior_housing_search', ['senior-living'], 'place'],
  ['senior_living_search', ['senior-living'], 'place'],
  ['golf_lesson_search', ['lessons'], 'place'],
  ['course_search', ['sports', 'education'], 'generic'],
] as const)('recalls facilities for an explicit area in %s', (name, labels, resultKind) => {
  const area = {intent: name, labels, resultKind, location_needed: false,
    query: 'clases golf Madrid', where: {kind: 'place'}};
  const expected = ['first', 'nominatim.openstreetmap.org'];
  expect(catalogHints(['first'], area)).toEqual(expected);
  expect(catalogHints(expected, area)).toEqual(expected);
  expect(catalogHints(hosts, area)).toEqual(hosts);
  expect(catalogHints([], {...area, where: null})).toEqual([]);
  expect(catalogHints([], {...area, intent: 'tee_time_booking'})).toEqual([]);
});

test.each([
  ['equipment_rental', 'product'], ['camera_rental', 'product'],
  ['market_search', 'generic'], ['event_search', 'generic'],
])('keeps provider hints for city vendors (%s)', (name, resultKind) => {
  const request = {...intent, intent: name, resultKind, where: {kind: 'place'},
    labels: ['shopping', 'marketplace', 'fashion']};
  const expected = ['shop', 'nominatim.openstreetmap.org'];
  expect(catalogHints(['shop'], request)).toEqual(expected);
  expect(catalogHints(expected, request)).toEqual(expected);
  expect(catalogHints(hosts, request)).toEqual(hosts);
  expect(catalogHints([], {...request, location_needed: true})).toEqual([]);
  expect(catalogHints([], {...request, where: null})).toEqual([]);
});

test.each([
  ['cooking_class', 'generic', 'www.eventbrite.com'],
  ['class_search', 'place', 'nominatim.openstreetmap.org'],
])('recalls city class sources for %s', (name, resultKind, host) => {
  const request = {...intent, intent: name, resultKind, where: {kind: 'place'},
    labels: ['education', 'events']};
  expect(catalogHints([], request)).toEqual([host]);
  expect(catalogHints([host], request)).toEqual([host]);
  expect(catalogHints(hosts, request)).toEqual(hosts);
  expect(catalogHints([], {...request, where: {kind: 'current'}})).toEqual([]);
});

test('Swedish topical product comparison can recover a missing catalog', () => {
  const comparison = { ...intent, labels: ['pharmacy', 'shopping', 'product-catalog'],
    requestText: 'Jämför bedövningskrämer för tatuering' };
  expect(catalogHints([], comparison, 'SE')).toEqual(['www.prisjakt.nu']);
  expect(catalogHints(hosts, comparison, 'SE')).toEqual(hosts);
  expect(catalogHints([], { ...comparison, location_needed: true }, 'SE')).toEqual([]);
  expect(catalogHints([], { ...comparison, labels: [...comparison.labels, 'prescriptions'] }, 'SE')).toEqual([]);
});

it('recalls a postal directory for parcel returns in an explicit city', () => {
  const request = {intent: 'parcel_return_point_search', resultKind: 'place', location_needed: false,
    where: {kind: 'place'}, labels: ['postal-services', 'package-pickup', 'order-returns']};
  const directory = 'nominatim.openstreetmap.org';
  expect(catalogHints(['carrier'], request)).toEqual(['carrier', directory]);
  expect(catalogHints([directory], request)).toEqual([directory]);
  expect(catalogHints(hosts, request)).toEqual(hosts);
  expect(catalogHints([], {...request, where: undefined})).toEqual([]);
});

test('sports guidance for children with mental health needs recalls searchable articles', () => {
  const request = {
    ...intent, intent: 'sport_comparison', resultKind: 'article',
    labels: ['sports', 'kids-programs', 'health', 'articles', 'recommendations', 'mental-health'],
  };
  const site = 'healthcentral.com';
  expect(catalogHints(hosts, request, 'FR')[2]).toBe(site);
  expect(catalogHints(hosts, {...request, location_needed: true}, 'FR')).not.toContain(site);
  expect(catalogHints(hosts, {...request, labels: ['sports', 'kids-programs']}, 'FR')).not.toContain(site);
});

test.each([
  ['taxi_fare_estimate', 'generic', ['transport', 'airports'], 'taxi fare airport San Francisco', 'en.wikivoyage.org'],
  ['fare_estimate', 'generic', ['transport', 'airports'], 'taxi fare airport central San Francisco', 'en.wikivoyage.org'],
  ['health_info', 'article', ['mental-health', 'articles'], 'calm panic attack techniques', 'healthcentral.com'],
] as const)('recalls searchable guidance for %s', (name, resultKind, tags, query, site) => {
  const request = {...intent, intent: name, resultKind, labels: [...tags], query};
  expect(catalogHints(hosts, request, 'US')[2]).toBe(site);
  expect(catalogHints(hosts, {...request, location_needed: true}, 'US')).not.toContain(site);
  expect(catalogHints(hosts, {...request, labels: []}, 'US')).not.toContain(site);
});

test('includes venues for city coworking passes without replacing a full shortlist', () => {
  const request = {...intent, intent: 'coworking_day_pass', where: {kind: 'place'}};
  const sources = ['api.deskpass.com', 'www.wework.com'];
  const place = {...request, resultKind: 'place'};
  expect(catalogHints(sources, place)).toEqual([...sources, 'nominatim.openstreetmap.org']);
  expect(catalogHints(hosts, place)).toEqual(hosts);
  expect(catalogHints(sources, {...place, location_needed: true})).toEqual(sources);
  expect(catalogHints([], request)).toEqual(['nominatim.openstreetmap.org']);
  expect(catalogHints(hosts, request)).toEqual(hosts);
  expect(catalogHints([], {...request, where: null})).toEqual([]);
});

test.each(['class_search', 'language_class_search'])('locates local language schools for %s', kind => {
  const request = {intent: kind, location_needed: true, resultKind: 'place',
    labels: ['classes', 'language-learning']};
  const servers = ['en.wikipedia.org', 'zh.wikipedia.org', 'api.italki.com', 'nominatim.openstreetmap.org']
    .map(apiHost => ({apiHost, tools: [{name: apiHost.startsWith('nominatim.') ? 'search_places' : 'search_articles'}]}));
  const ranked = rankLocalDirectory(servers, request);
  expect(ranked).toEqual([servers[3], servers[1], servers[2], servers[0]]);
  expect(rankLocalDirectory(ranked, request)).toBe(ranked);
  expect(rankLocalDirectory(servers, {...request, location_needed: false})).toBe(servers);
});

test.each([
  ['library_search', 'itunes.apple.com'],
  ['library_search', 'data.show.fm'],
  ['library_search', 'en.wikipedia.org'],
  ['florist_search', 'api.palazzo.ai'],
  ['florist_search', 'globorural.globo.com'],
  ['photographer_search', 'www.zoopla.co.uk'],
])('%s keeps the directory and replaces %s only for place requests', (kind, host) => {
  const request = {...intent, intent: kind, resultKind: 'place', location_needed: true};
  const servers = ['nominatim.openstreetmap.org', host, 'local', 'photon.komoot.io']
    .map(apiHost => ({apiHost, tools: [{name: 'search_places_near'}]}));
  expect(rankLocalDirectory(servers, request)).toEqual([servers[0], servers[3], servers[2], servers[1]]);
  expect(rankLocalDirectory(servers, {...request, resultKind: 'media'})).toBe(servers);
  const unavailable = servers.slice(0, 3);
  expect(rankLocalDirectory(unavailable, request)).toBe(unavailable);
});

test('recalls a local catalog for shopping comparisons of eyewear classified as articles', () => {
  const comparison = { ...intent, intent: 'product_comparison', resultKind: 'article',
    labels: ['shopping', 'eyewear', 'product-reviews'] };
  expect(catalogHints([], comparison, 'KZ')).toEqual(['www.flip.kz']);
  expect(catalogHints([], {...comparison, location_needed: true}, 'KZ')).toEqual([]);
  expect(catalogHints(hosts, comparison, 'KZ')).toEqual(hosts);
});

test('requests Spanish coin guidance before filtering token feeds', () => {
  const hints = (labels: string[]) => catalogHints([], {intent: 'coin_value_check', labels, resultKind: 'generic',
    location_needed: false, requestText: 'Cómo saber si una moneda tiene valor'}, 'MX');
  expect(hints(['market-data'])).toEqual(['es.wikipedia.org']);
  expect(hints(['crypto'])).toEqual([]);
});

test('recalls membership plans only for unseeded cloud storage comparisons', () => {
  const plans = { ...intent, intent: 'cloud_storage_plan_comparison',
    labels: ['price-comparison', 'subscriptions', 'product-catalog', 'deals', 'shopping'],
    query: 'planos armazenamento nuvem' };
  expect(catalogHints([], plans, 'BR')).toEqual(['www.terabox.com']);
  expect(catalogHints(['www.terabox.app'], plans, 'MX')).toEqual(['www.terabox.app']);
  expect(catalogHints([], { ...plans, intent: 'product_search' }, 'BR')).not.toContain('www.terabox.com');
});

test.each([
  ['music_subscription_search', 'product', ['music-streaming', 'membership-plans', 'pricing'], 'buy.music.apple.com', 'list_web_subscription_offers_music'],
  ['subscription_plan_search', 'product', ['music-streaming', 'membership-plans', 'pricing'], 'buy.music.apple.com', 'list_web_subscription_offers_music'],
  ['water_intake_guidance', 'article', ['hiking', 'health'], 'en.wikipedia.org', 'search_articles'],
] as const)('recalls and ranks only the matching operation for %s', (name, resultKind, labels, site, tool) => {
  const request = {...intent, intent: name, resultKind, labels};
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['first', 'second', site]);
  const servers = [...hosts, site].map(apiHost => ({apiHost, tools: [{name: 'other'}]}));
  expect(rankLocalDirectory(servers, request)).toEqual(servers);
  servers[3].tools = [{name: tool}];
  expect(rankLocalDirectory(servers, request).map(s => s.apiHost)).toEqual(['first', 'second', site, 'third']);
  expect(rankLocalDirectory(servers, {...request, location_needed: true})).toEqual(servers);
  expect(rankLocalDirectory(servers, {...request, labels: []})).toEqual(servers);
});

test.each(['karate gi', 'robot vacuum good mapping', 'bread machine', 'stand mixer bread dough'])(
  'UK retail discovery requires keyword search for %s', query => {
  const request = {...intent, query};
  const site = 'www.debenhams.com';
  expect(catalogHints(hosts, request, 'GB')).toEqual(['first', 'second', site, 'third']);
  const servers = [...hosts, site].map(apiHost => ({apiHost, tools: [{name: 'delivery_options'}]}));
  expect(rankLocalDirectory(servers, request, 'GB')).toEqual(servers);
  servers[3].tools = [{name: 'search_products'}];
  expect(rankLocalDirectory(servers, request, 'GB')[2].apiHost).toBe(site);
  expect(rankLocalDirectory(servers, {...request, query: 'vacuum storage bags'}, 'GB')).toEqual(servers);
  expect(rankLocalDirectory(servers, request, 'CA')).toEqual(servers);
});

test.each(['snowboards beginner', 'electric bikes'])('Indian equipment search for %s', query => {
  const request = {...intent, query};
  const site = 'decathlon.in';
  expect(catalogHints(hosts, request, 'IN')).toEqual(['first', 'second', site, 'third']);
  const servers = [...hosts, site].map(apiHost => ({apiHost, tools: [{name: 'get_settings'}]}));
  expect(rankLocalDirectory(servers, request, 'IN')).toEqual(servers);
  servers[3].tools = [{name: 'search_products'}];
  expect(rankLocalDirectory(servers, request, 'IN')[2].apiHost).toBe(site);
  expect(rankLocalDirectory(servers, request, 'FR')).toEqual(servers);
  expect(rankLocalDirectory(servers, {...request, location_needed: true}, 'IN')).toEqual(servers);
  expect(rankLocalDirectory(servers, {...request, query: 'electric scooters'}, 'IN')).toEqual(servers);
});

test('UK retail discovery fills an empty host list without replacing named stores or services', () => {
  const request = {...intent, labels: [...intent.labels, 'ecommerce'], query: 'baby monitor video'};
  expect(catalogHints([], request, 'GB')).toEqual(['www.debenhams.com']);
  expect(catalogHints(hosts, request, 'GB')).toEqual(hosts);
  expect(catalogHints([], request, 'CA')).toEqual([]);
  expect(catalogHints([], {...request, location_needed: true}, 'GB')).toEqual([]);
  expect(catalogHints([], {...request, labels: [...request.labels, 'business-directory']}, 'GB')).toEqual([]);
});

test.each(['music_subscription', 'music_streaming_subscription', 'music_streaming_plan', 'subscription_search'])(
  'recalls music offers across pricing intent variants including %s', name => {
    const labels = ['music-streaming', 'membership-plans', 'pricing', 'subscriptions'];
    const request = {...intent, intent: name, labels};
    expect(catalogHints([], request)).toEqual(['buy.music.apple.com']);
    expect(catalogHints([], {...request, labels: labels.slice(1)})).toEqual([]);
  },
);

test.each(['cloud storage piani', 'piani di cloud storage', 'cloud storage plans'])(
  'adds a membership catalog for %s without displacing the leading stores', query => {
    const request = {...intent, intent: 'price_comparison', labels: ['subscriptions', 'price-comparison'], query};
    const site = 'www.terabox.app';
    expect(catalogHints(hosts, request)).toEqual(['first', 'second', site, 'third']);
    expect(catalogHints(hosts, {...request, query: 'cloud storage hardware'})).toEqual(hosts);
    const servers = [...hosts, site].map(apiHost => ({apiHost, tools: [{name: 'get_settings'}]}));
    expect(rankLocalDirectory(servers, request)).toEqual(servers);
    servers[3].tools = [{name: 'list_membership_products'}];
    expect(rankLocalDirectory(servers, request)[2].apiHost).toBe(site);
  },
);

test('media classification still needs an explicit subscription plan with pricing', () => {
  const labels = ['music-streaming', 'membership-plans', 'subscriptions', 'pricing'];
  const request = {...intent, intent: 'music_streaming_plan', resultKind: 'media', labels};
  expect(catalogHints([], request)).toEqual(['buy.music.apple.com']);
  expect(catalogHints([], {...request, labels: labels.slice(0, -1)})).toEqual([]);
  expect(catalogHints([], {...request, intent: 'music_search'})).toEqual([]);
});

test('comparison offers must match a requested service', () => {
  const request = {...intent, intent: 'subscription_price_comparison',
    labels: ['pricing', 'music-streaming', 'subscriptions', 'membership-plans']};
  expect(catalogHints([], {...request, query: 'Spotify Apple Music 訂閱價格'})).toEqual(['buy.music.apple.com']);
  expect(catalogHints([], {...request, query: 'Spotify Tidal'})).toEqual([]);
});

test('Kazakh catalog supports Russian glasses comparisons without a shopping label', () => {
  const request = {intent: 'product_comparison', resultKind: 'article',
    labels: ['eyecare', 'eyewear', 'product-reviews', 'reviews', 'health', 'articles'],
    query: 'очки от синего света обычные линзы сравнение'};
  expect(catalogHints([], request, 'KZ')).toEqual(['www.flip.kz']);
  expect(catalogHints([], {...request, query: 'здоровье глаз'}, 'KZ')).toEqual([]);
});

test('recalls Swedish occupational salaries alongside job boards', () => {
  const request = {
    intent: 'salary_lookup', language: 'sv', selection: 'single', location_needed: false,
    labels: ['jobs', 'job-search', 'careers', 'sweden', 'health'],
  };
  const boards = ['bebee.com', 'jobsearch.api.jobtechdev.se'];
  const salary = 'www.yrkesstatistik.se';
  expect(catalogHints(boards, request, 'SE')).toEqual([salary, ...boards]);
  expect(catalogHints([...boards, salary], request, 'SE')).toEqual([salary, ...boards]);
  expect(catalogHints(boards, request, 'FI')).toEqual(boards);
  expect(catalogHints(boards, {...request, intent: 'job_search'}, 'SE')).toEqual(boards);
  expect(catalogHints(boards, {...request, labels: ['salaries', 'careers', 'jobs']}, 'SE')).toEqual(boards);
});

test.each([
  ['pet_rescue_search', ['pet-adoption', 'shelters']],
  ['bus_rental', ['transport', 'bus-hire']],
  ['bus_rental', ['transport', 'bus-travel']],
] as const)('offers local provider discovery for named-area %s', (intent, labels) => {
  const request = { intent, labels: [...labels], where: { kind: 'place' }, location_needed: false };
  const host = 'nominatim.openstreetmap.org';
  expect(catalogHints([], request)).toEqual([host]);
  expect(catalogHints([], { ...request, where: null })).toEqual([]);
  const sites = hosts.map(apiHost => ({ apiHost, tools: [] }));
  const map = { apiHost: host, tools: [{ name: 'search_places' }] };
  expect(rankLocalDirectory([...sites, map], request)).toEqual([sites[0], sites[1], map, sites[2]]);
  expect(rankLocalDirectory([...sites, { ...map, tools: [] }], request)[2]).toBe(sites[2]);
});

test.each([
  ['IN', 'portable solar panels camping', 'decathlon.in', 'search_products', ['product-catalog', 'camping']],
  ['IN', 'electric bikes', 'decathlon.in', 'search_products', ['product-search', 'product-comparison']],
  ['IN', 'immersion blender', 'vsprod.vijaysales.com', 'list_graphql', ['product-catalog', 'reviews']],
  ['FR', 'lave-vaisselle silencieux 45 dB', 'www.lesnumeriques.com', 'search_site_json', ['product-catalog']],
] as const)('recalls a searchable catalog for %s %s', (country, query, apiHost, name, labels) => {
  const request = {...intent, query, labels: ['shopping', ...labels]};
  expect(catalogHints(hosts, request, country).slice(0,3)).toEqual(['first', 'second', apiHost]);
  const servers = [...hosts, apiHost].map(apiHost => ({apiHost, tools: [{name: 'get_settings'}]}));
  expect(rankLocalDirectory(servers, request, country)).toEqual(servers);
  servers[3].tools = [{name}];
  expect(rankLocalDirectory(servers, request, country)[2].apiHost).toBe(apiHost);
  expect(rankLocalDirectory(servers, {...request, location_needed: true}, country)).toEqual(servers);
});

test('local tutoring uses directory hints alongside tutor marketplaces', () => {
  const group = {intent: 'tutoring_search', labels: ['education', 'tutoring'],
    location_needed: true, where: {kind: 'current'}};
  expect(catalogHints(['preply.com', 'www.udemy.com', 'www.coursera.org'], group))
    .toEqual(['preply.com', 'www.udemy.com', 'nominatim.openstreetmap.org']);
  expect(catalogHints([], {...group, where: undefined, location_needed: false})).toEqual([]);
  expect(catalogHints(['hades.subito.it'], {...group, intent: 'equipment_rental',
    labels: ['events'], resultKind: 'place'}))
    .toEqual(['hades.subito.it', 'nominatim.openstreetmap.org', 'photon.komoot.io']);
});

test.each(['custom_cake_order', 'cake_order', 'tutor_search'])('named city for %s retains specialist hosts', name => {
  const city = {intent: name, labels: ['shopping', 'education'], resultKind: 'product',
    location_needed: false, where: {kind: 'place'}};
  expect(catalogHints([], city)).toEqual(['nominatim.openstreetmap.org']);
  expect(catalogHints(['specialist.example'], city)).toEqual(['specialist.example']);
  expect(catalogHints([], {...city, where: undefined})).toEqual([]);
});

test('Ukrainian studio rentals include property search within budget', () => {
  const studio = { intent: 'apartment_rental', resultKind: 'place', labels: ['housing'],
    language: 'uk', query: 'студія оренда' };
  expect(catalogHints(hosts, studio, 'UA')).toEqual(['dom.ria.com', 'first', 'second']);
  expect(catalogHints(hosts, {...studio, query: 'квартира'}, 'UA')).toEqual(hosts);
  expect(catalogHints(hosts, studio, 'PL')).toEqual(hosts);
});

test('UK prescription eyewear replaces only a device check with optical inventory', () => {
  const glasses = {...intent, labels: ['eyewear', 'prescriptions']};
  const servers = [...hosts, 'eu.oh.ocuco.com'].map((apiHost, i) => ({
    apiHost, tools: [{name: ['search', 'create_dc', 'list_frames', 'list_omni_products'][i]}],
  }));
  const ranked = rankLocalDirectory(servers, glasses, 'GB');
  expect(ranked).toEqual([servers[0], servers[3], servers[2], servers[1]]);
  expect(rankLocalDirectory(servers, glasses, 'AU')).toEqual(servers);
  servers[1].tools.push({name: 'search'});
  expect(rankLocalDirectory(servers, glasses, 'GB')).toEqual(servers);
});

test('a full list of course sites leaves room for local group tutoring', () => {
  const group = {intent: 'tutoring_search', labels: ['education', 'tutoring'],
    location_needed: true, where: {kind: 'current'}};
  expect(catalogHints(['uk.wikipedia.org', 'en.wikipedia.org', 'www.ixl.com'], group))
    .toEqual(['uk.wikipedia.org', 'en.wikipedia.org', 'nominatim.openstreetmap.org']);
});

test.each([
  [{intent: 'clothing_donation', resultKind: 'place', labels: ['donations', 'recycling'],
    location_needed: true}, 'nominatim.openstreetmap.org', 'search_places'],
  [{intent: 'charity_shop_search', resultKind: 'place', labels: ['charity-shop'],
    location_needed: true}, 'nominatim.openstreetmap.org', 'search_places'],
  [{intent: 'association_search', labels: ['associations', 'donations'],
    location_needed: false, where: {kind: 'place'}}, 'nominatim.openstreetmap.org', 'search_places'],
  [{intent: 'cancel_membership', language: 'en', labels: ['subscriptions'],
    requestText: 'How to cancel a gym membership', location_needed: false}, 'consumerreports.org', 'list_search'],
] as const)('includes an operational source for %j', (input, host, name) => {
  const request = {...input, labels: [...input.labels]};
  const hosts = ['a', 'b', 'c'];
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['a', 'b', host]);
  const servers = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'get_status'}]}));
  const ranked = () => rankLocalDirectory(preferReadTools(servers, request, []), request);
  expect(ranked()).toEqual(servers);
  servers[3].tools = [{name}];
  expect(ranked()[2].apiHost).toBe(host);
});

test('local gym pricing can use studio search without a fitness-classes label', () => {
  const request = {intent: 'gym_membership', location_needed: true, resultKind: 'place',
    labels: ['sports', 'membership-plans', 'pricing']};
  const apiHost = 'prod-mkt-gateway.mindbody.io';
  expect(catalogHints([], request, 'KZ')).toContain(apiHost);
  for (const change of [{location_needed: false}, {resultKind: 'product'},
    {intent: 'membership_cancellation'}, {labels: ['sports']}]) {
    expect(catalogHints([], {...request, ...change}, 'KZ')).not.toContain(apiHost);
  }
});
