import { preferReadTools, catalogHints, rankLocalDirectory, routeHosts } from './routeHosts';

test.each([
  ['volunteer_search', 'volunteering', 'www.idealist.org', 'search_volunteer_opportunities'],
  ['meal_kit_search', 'meal-kits', 'api.makegoodfood.ca', 'list_plans'],
])('promotes only a capable provider for %s', (intent, label, apiHost, name) => {
  const request = { intent, labels: [label] };
  const servers = ['a', 'b', 'c', apiHost].map(host => ({ apiHost: host, tools: [{ name }] }));
  const ranked = rankLocalDirectory(servers, request, 'CA');
  expect(ranked.map(s => s.apiHost)).toEqual(['a', 'b', apiHost, 'c']);
  expect(rankLocalDirectory(ranked, request, 'CA')).toBe(ranked);
  if (label === 'meal-kits') expect(rankLocalDirectory(servers, request, 'US')).toBe(servers);
  servers[3].tools = [];
  expect(rankLocalDirectory(servers, request, 'CA')).toBe(servers);
});

test('board game rankings retain hints and add Japanese search', () => {
  const labels = ['rankings', 'game-lists'];
  expect(routeHosts(undefined, ['criticdb.com'], labels, undefined, 'ボードゲーム', 'ja'))
    .toEqual(['criticdb.com', 'biggo.jp', 'ja.wikipedia.org']);
  expect(routeHosts(undefined, [], labels, undefined, 'ゲーム', 'ja')).toEqual([]);
});

test.each(['bus_amenities', 'bus_luggage_rules', 'transport_amenities'])('%s guidance', intent => {
  const labels = ['travel', 'transit'];
  expect(routeHosts(intent, [], labels)).toEqual(['en.wikivoyage.org']);
  expect(routeHosts(intent, ['a','b','c'], labels)).toEqual(['a','b','c']);
});

test.each(['auction_bidding_guide', 'auction_fees', 'mortgage_process', 'mortgage_refinancing'])('%s articles', intent => {
  expect(routeHosts(intent, [], [], 'article', null, 'es')).toEqual(['es.wikipedia.org']);
  expect(routeHosts(intent, [], [], 'product')).toEqual([]);
});

test.each([
  ['community_search', 'ชมรมหนังสือ กลุ่มอ่านหนังสือ กรุงเทพ'],
  ['event_search', '讀書會 台北'],
  ['book_club_search', 'ชมรมหนังสือ กรุงเทพฯ'],
  ['reading_group_search', '读书会'],
])('reading groups require public event search for %s', (intent, query) => {
  const request = { intent, query, labels: ['events', 'books', 'community'] };
  expect(catalogHints([], request)).toEqual(['www.eventbrite.com']);
  expect(catalogHints([], { ...request, intent: 'community_search', query: 'author forums' })).toEqual([]);
  const servers = ['forum', 'wiki', 'tickets', 'www.eventbrite.com'].map(apiHost =>
    ({ apiHost, tools: [{ name: 'browse_city_events' }] }));
  expect(rankLocalDirectory(servers, request)).toBe(servers);
  servers[3].tools.push({ name: 'search_events' });
  const ranked = rankLocalDirectory(servers, request);
  expect(ranked.map(s => s.apiHost)).toEqual(['forum', 'wiki', 'www.eventbrite.com', 'tickets']);
  expect(rankLocalDirectory(ranked, request)).toBe(ranked);
  expect(rankLocalDirectory(servers, { ...request, intent: 'event_search', query: 'book signing' })).toBe(servers);
});

test('reading groups can discover event search before ranking', () => {
  const request = { intent: 'reading_group_search', labels: ['events', 'community', 'books'] };
  expect(catalogHints([], request)).toEqual(['www.eventbrite.com']);
  expect(catalogHints([], { ...request, intent: 'book_search' })).toEqual([]);
  expect(catalogHints(['www.eventbrite.com'], request)).toEqual(['www.eventbrite.com']);
});

test.each(['fr', 'es'])('conservation discovery uses localized references in %s', language => {
  const labels = ['environmental-conservation', 'nonprofit'];
  const hosts = ['opencollective.com', 'www.gofundme.com', 'act.350.org'];
  expect(routeHosts('organization_search', hosts, labels, 'generic', null, language))
    .toEqual([...hosts.slice(0, 2), language + '.wikipedia.org']);
  expect(routeHosts('nonprofit_search', hosts, labels, 'generic', null, language))
    .toEqual([...hosts.slice(0, 2), language + '.wikipedia.org']);
  expect(routeHosts('donate', hosts, labels, 'generic', null, language)).toEqual(hosts);
});

test('conservation discovery retains association search and replaces donation checkout', () => {
  const labels = ['nonprofit', 'environmental-conservation'];
  const hosts = ['action.earthday.org', 'helloasso.com', 'nominatim.openstreetmap.org'];
  const intent = 'organization_search';
  const named = routeHosts(intent, hosts, labels, 'generic', null, 'fr');
  expect(named).toEqual(['fr.wikipedia.org', ...hosts.slice(1)]);
  const servers = [...hosts, 'fr.wikipedia.org'].map((apiHost, index) => ({
    apiHost, tools: [{ name: ['create_donation_order', 'get_associations', 'search_places', 'search_articles'][index] }],
  }));
  expect(preferReadTools(servers, { intent, labels }, named).slice(0, 3).map(s => s.apiHost)).toEqual(named);
  expect(preferReadTools(servers, { intent: 'donate', labels }, named)).toBe(servers);
});

test.each([
  ['award_winner_lookup', 'ru', 'Кто получил Оскар?'],
  ['award_winner_search', 'en', 'Who won best picture?'],
  ['movie_ranking', 'ko', '역대 흥행 수입 1위 영화들'],
])('includes localized article search for %s', (intent, language, requestText) => {
  const request = { intent, language, requestText, labels: ['movies', 'rankings'],
    resultKind: 'article', location_needed: false };
  const hosts = ['chart.test', 'news.test', 'stream.test'];
  const source = language + '.wikipedia.org';
  expect(catalogHints(hosts, request)).toEqual([source, ...hosts.slice(0, 2)]);
  expect(catalogHints(hosts, { ...request, location_needed: true })).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, intent: 'movie_showtimes' })).toEqual(hosts);
});

test('city courses keep course catalogs and use event search in the encyclopedia slot', () => {
  const request = { intent: 'course_search', labels: ['education'], where: { kind: 'place' } };
  const servers = ['school', 'en.wikipedia.org', 'catalog', 'maps', 'www.eventbrite.com']
    .map(apiHost => ({ apiHost, tools: [{ name: 'search_events' }] }));
  const ranked = rankLocalDirectory(servers, request);
  expect(ranked).toEqual([servers[0], servers[4], servers[2], servers[3], servers[1]]);
  expect(rankLocalDirectory(ranked, request)).toBe(ranked);
  expect(rankLocalDirectory(servers, { ...request, where: null })).toBe(servers);
  servers[4].tools = [];
  expect(rankLocalDirectory(servers, request)).toBe(servers);
});

test.each([['auction_bidding_guide', 'ja'], ['antique_valuation', 'en']])('recalls article search for %s', (intent, language) => {
  const request = {intent, language, resultKind: 'article', labels: ['auctions'], location_needed: false, requestText: 'auction guidance'};
  const host = language + '.wikipedia.org';
  expect(catalogHints(['a', 'b', 'c'], request)).toEqual([host, 'a', 'b']);
  const servers = ['a', 'b', 'c', host].map(apiHost => ({apiHost, tools: [{name: 'search_articles'}]}));
  expect(preferReadTools(servers, request, []).map(s => s.apiHost)).toEqual(['a', 'b', host, 'c']);
  expect(catalogHints([], {...request, location_needed: true})).toEqual([]);
});

test('clinic hours in a named area retain a directory without requesting device location', () => {
  const request = { intent: 'clinic_hours', resultKind: 'place', labels: ['health'],
    query: 'outpatient clinic opening hours', location_needed: false,
    where: { kind: 'place', places: [{ role: 'area', name: '新加坡' }] } };
  const hosts = ['chat', 'hospital', 'articles'];
  expect(catalogHints(hosts, request)).toEqual(['photon.komoot.io', 'chat', 'hospital']);
  expect(catalogHints(hosts, { ...request, where: null })).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, query: 'Camden Medical Centre' })).toEqual(hosts);
});

test('general fake dating profile signs use articles without redirecting identity checks', () => {
  const request = { intent: 'fake_profile_check', labels: ['online-dating'],
    requestText: 'Signs a dating profile is fake', location_needed: false };
  expect(catalogHints([], request)).toEqual(['en.wikipedia.org']);
  expect(catalogHints([], { ...request, requestText: 'Verify this dating profile' })).toEqual([]);
});
