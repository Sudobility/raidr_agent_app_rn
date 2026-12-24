import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['en', 'product_search', 'Best tool storage box with wheels', 'consumerreports.org', 'list_search'],
  ['uk', 'museum_ticket_booking', 'Як забронювати квитки на певний час у відомий музей', 'uk.wikivoyage.org', 'search_articles'],
])('nonlocal discovery for %s %s', (language, intent, requestText, apiHost, name) => {
  const labels = language === 'uk' ? ['museums', 'tickets'] : ['reviews', 'product-catalog'];
  const request = {language, intent, requestText, labels, location_needed: false,
    selection: language === 'uk' ? 'single' : 'best'};
  const hosts = ['one', 'two', 'three'];
  const sites = hosts.map(apiHost => ({apiHost, tools: []}));
  const source = {apiHost, tools: [{name}]};
  expect(catalogHints(hosts, request)).toEqual([apiHost, 'one', 'two']);
  expect(preferReadTools([...sites, source], request, [])[0]).toBe(source);
  expect(preferReadTools([...sites, {...source, tools: []}], request, [])[0]).toBe(sites[0]);
  expect(catalogHints(hosts, {...request, location_needed: true})).not.toContain(apiHost);
});

test.each([
  ['en', 'How to book timed entry tickets for a famous museum', null],
  ['vi', 'Cách đặt vé vào cửa theo khung giờ cho một bảo tàng nổi tiếng', null],
  ['uk', 'Як забронювати квитки на певний час у відомий музей', {text: 'на певний час'}],
] as const)('keep timed-entry instructions out of inventory forms in %s', (language, requestText, when) => {
  const request = {language, requestText, when, intent: 'museum_ticket_booking',
    location_needed: false, labels: ['museums']};
  const ticket = {apiHost: 'www.mancity.com', tools: [{name: 'availability'}]};
  const guide = {apiHost: language + '.wikivoyage.org', tools: [{name: 'search_articles'}]};
  const servers = [ticket, guide];
  expect(preferReadTools(servers, request, [ticket.apiHost])).toEqual([guide]);
  expect(preferReadTools(servers, {...request, when: {start: '2027-05-15'}}, [])).toEqual(servers);
});

test.each([
  ['uk', 'library_card_registration', 'Як отримати читацький квиток', 'uk.wikipedia.org'],
  ['vi', 'ticket_booking', 'Cách đặt vé vào cửa theo khung giờ cho một bảo tàng nổi tiếng', 'thanhnien.vn'],
])('general instructions in %s skip local lookups only with article search', (language, intent, requestText, apiHost) => {
  const labels = language === 'uk' ? ['libraries', 'registration'] : ['tickets', 'museums'];
  const request = {language, intent, requestText, labels, location_needed: false};
  const map = {apiHost: 'nominatim.openstreetmap.org', tools: [{name: 'search_places'}]};
  const source = {apiHost, tools: [{name: 'search_articles'}]};
  expect(catalogHints([], request)).toContain(apiHost);
  expect(preferReadTools([map, source], request, [])).toEqual([source]);
  expect(preferReadTools([map], request, [])).toEqual([map]);
  expect(catalogHints([], {...request, location_needed: true})).not.toContain(apiHost);
  expect(catalogHints([], {...request, when: {start: '2027-01-01'}})).not.toContain(apiHost);
});

test.each([
  ['vi', 'library_card_application', 'article', 'libraries', 'Cách làm thẻ thư viện', 'thanhnien.vn'],
  ['uk', 'product_search', 'product', 'eyecare', 'Порівняти окуляри від синього світла зі звичайними лінзами', 'uk.wikipedia.org'],
])('use article search for general %s questions', (language, intent, resultKind, label, requestText, apiHost) => {
  const request = {language, intent, resultKind, labels: [label], requestText, location_needed: false};
  const source = {apiHost, tools: [{name: 'search_articles'}]};
  const shop = {apiHost: 'shop', tools: [{name: 'get_cart'}]};
  expect(catalogHints(['shop'], request)).toContain(apiHost);
  expect(preferReadTools([shop, source], request, [])).toEqual([source]);
  expect(preferReadTools([shop], request, [])).toEqual([shop]);
  expect(catalogHints([], {...request, location_needed: true})).not.toContain(apiHost);
});
