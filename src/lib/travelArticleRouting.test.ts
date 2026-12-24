import {catalogHints, preferReadTools} from './routeHosts';

const host = 'en.wikivoyage.org';
const guide = {apiHost: host, tools: [{name: 'search_articles'}]};
const sites = ['hotel', 'tickets', 'transit'].map(apiHost => ({apiHost, tools: []}));
const hosts = sites.map(site => site.apiHost);

test.each([
  ['camping', 'camping_permit', 'Genehmigungen fürs Campen in Nationalparks'],
  ['camping', 'camping_permits', 'Autorisations nécessaires pour camper dans les parcs nationaux'],
  ['camping', 'camping_permit_requirements', 'Requisitos de permisos de acampada en parques nacionales'],
  ['bus-travel', 'travel_tips', '야간 장거리 버스 여행 팁'],
  ['rail,transit', 'train_arrival_time', 'How early should I arrive at the train station'],
  ['rail,transit', 'travel_advice', '¿Con cuánta antelación debo llegar a la estación de tren?'],
  ['rail,transit', 'station_arrival_advice', 'Con quanto anticipo devo arrivare in stazione?'],
  ['rail,transit', 'train_arrival_advice', 'Com que antecedência devo chegar à estação de trem?'],
  ['rail', 'train_bike_policy', 'Får man ta med cykel på tåget?'],
  ['events,articles', 'packing_list', 'キャンプ型の音楽フェスの持ち物'],
  ['nightlife,travel', 'city_ranking', 'Best cities in the world for nightlife'],
])('travel article for %s %s', (tags, intent, requestText) => {
  const request = {labels: tags.split(','), intent, requestText, location_needed: tags.includes('rail')};
  expect(catalogHints(hosts, request)).toEqual([host, ...hosts.slice(0, 2)]);
  expect(preferReadTools([...sites, guide], request, [])[0]).toBe(guide);
  expect(preferReadTools([...sites, {...guide, tools: []}], request, [])[0]).toBe(sites[0]);
  expect(catalogHints(hosts, {...request, when: {date: 'tomorrow'}})[0]).not.toBe(host);
});

test('mode comparisons retain the guide and avoid endpoint-dependent booking suggestions', () => {
  const booking = {apiHost: 'www.omio.com', tools: []};
  const blog = {apiHost: 'www.kayak.com', tools: [{name: 'list_blog_articles'}]};
  const servers = [booking, guide, sites[0], blog];
  const slots = ['night train', 'flight'].map(value => ({name: 'transport_option', value}));
  const request = {intent: 'transport_comparison', labels: ['travel'], slots};
  expect(preferReadTools(servers, request, []).slice(0, 3)).toEqual([blog, guide, sites[0]]);
  const mixed = {...request, slots: [slots[0], {name: 'alternative', value: 'flying'}]};
  expect(preferReadTools(servers, mixed, []).slice(0, 3)).toEqual([blog, guide, sites[0]]);
  expect(preferReadTools(servers, {...mixed, slots: [...mixed.slots, {name: 'destination', value: 'Rome'}]}, []))
    .toEqual(servers);
  for (const extra of [{where: 'Berlin'}, {when: 'today'}, {requestText: 'Compare on Omio'},
    {slots: [...slots, {name: 'origin', value: 'Paris'}]}]) {
    expect(preferReadTools(servers, {...request, ...extra}, [])[0]).toBe(booking);
  }
});

test('German permit advice prefers German articles when searchable', () => {
  const request = {language: 'de', labels: ['camping'], intent: 'camping_permit', location_needed: false,
    requestText: 'Genehmigungen fürs Campen in Nationalparks'};
  const local = {...guide, apiHost: 'de.wikivoyage.org'};
  expect(catalogHints([host], request)[0]).toBe(local.apiHost);
  expect(preferReadTools([guide, local], request, [])).toEqual([local]);
  expect(preferReadTools([guide], request, [])).toEqual([guide]);
});

test('Spanish road itineraries avoid cost tools unless vehicle details are supplied', () => {
  const request = {language: 'es', labels: ['itineraries'], intent: 'road_trip_planning', location_needed: false,
    requestText: 'Planear un viaje por carretera de Madrid a Barcelona', slots: [{name: 'transport_mode'}]};
  const local = {...guide, apiHost: 'es.wikivoyage.org'};
  const places = {apiHost: 'nominatim.openstreetmap.org', tools: [{name: 'search_places'}]};
  const servers = [{apiHost: 'routyo.com', tools: []}, local, places];
  expect(preferReadTools(servers, request, [])).toEqual([local, places]);
  expect(preferReadTools(servers, {...request, slots: [{name: 'vehicle'}]}, [])).toEqual(servers);
});

test.each([
  ['transit_baggage_policy', 'Giới hạn kích thước hành lý trên xe buýt'],
  ['baggage_policy', 'Обмеження розмірів багажу в автобусі'],
  ['bus_luggage_rules', 'Ограничения по размеру багажа в автобусе'],
])('recalls bus luggage FAQs for %s', (intent, requestText) => {
  const faq = {apiHost: 'busmagus.com', tools: [{name: 'list_faqs'}]};
  const request = {intent, requestText, labels: ['transport', 'bus-tickets']};
  expect(catalogHints(hosts, request)).toEqual([faq.apiHost, ...hosts.slice(0, 2)]);
  expect(preferReadTools([...sites, faq], request, [])[0]).toBe(faq);
  expect(catalogHints(hosts, {...request, requestText: requestText + ' FlixBus'})).toEqual(hosts);
});

test('night train comparison with implicit location still needs travel articles', () => {
  const request = {intent: 'transport_comparison', labels: ['travel'], location_needed: true,
    requestText: '비행기 대신 야간열차 타는 게 나을까', where: {kind: 'current', places: []},
    slots: ['야간열차', '비행기'].map(value => ({name: 'transport_mode', value}))};
  expect(catalogHints(hosts, request)[0]).toBe(host);
  expect(preferReadTools([...sites, guide], request, [])[0]).toBe(guide);
  expect(catalogHints(hosts, {...request, when: 'tomorrow'})).toEqual(hosts);
});
