import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['class_search', ['sports', 'events']],
  ['class_search', ['sports', 'class-schedules']],
  ['market_search', ['shopping', 'events']],
  ['hiking_club_search', ['clubs', 'community']],
] as const)('includes searchable events for local %s', (intent, labels) => {
  const request = {intent, labels: [...labels], where: {kind: 'place'}, location_needed: false};
  const hosts = ['a', 'b', 'c'];
  expect(catalogHints(hosts, request)).toEqual(['www.eventbrite.com', 'a', 'b']);
  expect(catalogHints(hosts, {...request, where: null})).toEqual(hosts);
  const sites = [...hosts, 'www.eventbrite.com'].map(apiHost => ({apiHost, tools: [{name:'search_help_suggestions'}]}));
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools = [{name:'search_events'}];
  expect(preferReadTools(sites, request, [])[0]).toBe(sites[3]);
});

test.each([
  ['hospital_comparison', 'article', 'hospitals', 'How to compare hospital ratings and patient reviews'],
  ['product_review', 'product', 'product-catalog', 'Digital kitchen scale reviews'],
  ['product_search', 'product', 'product-catalog', 'Smartwatch with the longest battery life this year'],
])('includes review search for %s', (intent, resultKind, label, requestText) => {
  const request = {intent, resultKind, requestText, labels: [label, 'reviews'], location_needed: false};
  expect(catalogHints([], request)).toEqual(['consumerreports.org']);
  expect(catalogHints([], {...request, location_needed: true})).toEqual([]);
});

test('volunteer matching needs open opportunities, not tutoring accounts', () => {
  const request = {intent: 'volunteer_matching', labels: ['volunteering', 'volunteer-opportunities']};
  const sites = ['a','b','c','www.idealist.org'].map(apiHost => ({apiHost, tools: [{name:'search_jobs'}]}));
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools = [{name:'search_volunteer_opportunities'}];
  expect(preferReadTools(sites, request, [])[0]).toBe(sites[3]);
});

test.each('en fr es de it pt sv ru uk vi ja ko th zh zh-hant'.split(' '))(
  'local hiking community events use structured club labels in %s', language => {
    const request = {language, intent: 'club_search', where: {kind: 'place'},
      labels: ['clubs', 'community', 'hiking'], location_needed: false};
    const hosts = ['a', 'b', 'c'];
    expect(catalogHints(hosts, request)).toContain('www.eventbrite.com');
    expect(catalogHints(hosts, {...request, where: null})).toEqual(hosts);
    expect(catalogHints(hosts, {...request, labels: ['clubs', 'community', 'nightlife']})).toEqual(hosts);
    expect(catalogHints(hosts, {...request, intent: 'membership_price'})).toEqual(hosts);
  });

test.each(['guided', 'Geführte', 'guidées', 'guiadas', 'guidati', 'guiados', 'guidade',
  'ガイド付き', '가이드', '導覽', '导游', 'มีไกด์', 'có hướng dẫn viên', 'екскурсійні', 'с гидом'])(
  'scheduled activity search accepts the tour format %s', value => {
    const activity = {name: 'activity', value: 'trekking'};
    const request = {intent: 'tour_search', labels: ['travel'], selection: 'all',
      location_needed: false, where: {kind: 'place'}, slots: [activity, {name: 'format', value}]};
    const event = 'www.eventbrite.com';
    expect(catalogHints([], request)).toContain(event);
    expect(catalogHints([], {...request, intent: 'guided_tour_search', slots: [activity]})).toContain(event);
    for (const override of [{where: null}, {when: {start: 'tomorrow'}}, {intent: 'trail_search'},
      {slots: [activity, {name: 'format', value: 'self-guided'}]},
      {slots: [...request.slots, {name: 'provider', value: 'AllTrails'}]}]) {
      expect(catalogHints([], {...request, ...override})).not.toContain(event);
    }
  });
