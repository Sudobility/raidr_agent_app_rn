import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['en', 'hotel_spa_search', 'Best hotel spas for a weekend away', 'en.wikivoyage.org'],
  ['de', 'hotel_spa_search', 'Beste Hotel-Spas für ein Wochenende', 'de.wikivoyage.org'],
  ['fr', 'hotel_spa_search', "Meilleurs spas d'hôtel pour un week-end détente", 'fr.wikivoyage.org'],
  ['es', 'hotel_spa_search', 'Mejores spas de hotel para una escapada', 'es.wikivoyage.org'],
  ['vi', 'date_ideas', 'Ý tưởng cho buổi hẹn hò đầu tiên giá rẻ', 'thanhnien.vn'],
  ['en', 'money_transfer', 'Cheapest way to send money abroad today', 'www.nerdwallet.com'],
])('%s %s keeps searchable advice available', (language, intent, requestText, host) => {
  const request = {language, intent, requestText, location_needed: false,
    labels: intent === 'date_ideas' ? ['recommendations'] :
      intent === 'money_transfer' ? ['reviews'] : ['hotels', 'reviews']};
  const hosts = ['first', 'second', 'third'];
  expect(catalogHints(hosts, request)).toEqual([host, 'first', 'second']);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
  const servers = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'list_latest'}]}));
  expect(preferReadTools(servers, request, [])).toEqual(servers);
  servers[3].tools[0].name = 'search_articles';
  expect(preferReadTools(servers, request, [])).toEqual([servers[3]]);
});

test.each([
  ['doctor_search', 'find-doctors', 'How to find a good doctor when moving to a new city', 'healthcentral.com'],
  ['money_transfer', 'remittance', 'Cheapest way to send money abroad today', 'www.nerdwallet.com'],
])('%s distinguishes guidance from a lookup', (intent, label, requestText, apiHost) => {
  const doctor = intent === 'doctor_search';
  const request = {intent, labels: [label], language: 'en', requestText,
    location_needed: doctor, where: doctor ? {kind: 'current'} : null};
  const directory = {apiHost: 'directory', tools: [{name: 'lookup'}]};
  const articles = {apiHost, tools: [{name: 'search_articles'}]};
  expect(catalogHints(['directory'], request)[0]).toBe(apiHost);
  expect(preferReadTools([directory, articles], request, [])).toEqual([articles]);
  expect(preferReadTools([directory], request, [])).toEqual([directory]);
  expect(catalogHints([], {...request, requestText: doctor ? 'Find a doctor near me' :
    'Cheapest way to send money abroad today to Paris'})).not.toContain(apiHost);
});

test.each([
  ['en', 'hotel_search', 'Best hotel spas for a weekend away'],
  ['es', 'spa_search', 'Mejores spas de hotel para una escapada de fin de semana'],
  ['es', 'hotel_booking', 'Mejores spas de hotel para una escapada de fin de semana'],
])('recognizes %s weekend recommendations under hotel intents', (language, intent, requestText) => {
  const request = {language, intent, requestText, location_needed: false, labels: ['hotels', 'reviews'],
    when: language === 'es' ? {text: 'fin de semana'} : null};
  const guide = language + '.wikivoyage.org';
  expect(catalogHints([], request)).toContain(guide);
  expect(catalogHints([], {...request, requestText: requestText + ' 2027-03-01'})).not.toContain(guide);
});

test.each([
  ['vi', 'currency_exchange', 'Cách đổi tiền mặt rẻ nhất trước khi đi du lịch', 'thanhnien.vn', ['currency-exchange', 'travel']],
  ['en', 'money_transfer_comparison', 'Compare fees for sending money abroad', 'www.nerdwallet.com', ['money-transfers']],
  ['en', 'fee_comparison', 'Compare fees for sending money abroad', 'www.nerdwallet.com', ['money-transfers', 'remittances']],
] as const)('%s general money guidance avoids destination forms', (language, intent, requestText, apiHost, labels) => {
  const request = {language, intent, requestText, location_needed: false, labels: [...labels]};
  const quote = {apiHost: 'wise.com', tools: [{name: 'quote'}]};
  const search = {apiHost, tools: [{name: 'search_articles'}]};
  expect(catalogHints([quote.apiHost], request)[0]).toBe(apiHost);
  expect(preferReadTools([quote, search], request, [])).toEqual([search]);
  expect(preferReadTools([quote], request, [])).toEqual([quote]);
  expect(catalogHints([], {...request, requestText: requestText + ' 100 USD'})).not.toContain(apiHost);
});

test.each([
  ['en', 'money_transfer', 'remittances', 'Cheapest way to send money to Edinburgh', 'www.nerdwallet.com'],
  ['vi', 'money_transfer_comparison', 'remittance', 'Cách chuyển tiền đến Hà Nội rẻ nhất', 'thanhnien.vn'],
])('%s destination-only transfer advice preserves explicit quotes', (language, intent, label, requestText, apiHost) => {
  const request = {language, intent, requestText, labels: [label], selection: 'best',
    resultKind: 'financial', location_needed: false, slots: language === 'vi' ? [{name: 'destination'}] : []};
  const article = {apiHost, tools: [{name: 'search_articles'}]};
  const quote = {apiHost: 'wise.com', tools: [{name: 'quote'}]};
  expect(catalogHints(['wise.com'], request)[0]).toBe(apiHost);
  expect(preferReadTools([quote, article], request, [])).toEqual([article]);
  expect(preferReadTools([quote], request, [])).toEqual([quote]);
  expect(catalogHints([], {...request, slots: [{name: 'amount'}]})).not.toContain(apiHost);
  expect(catalogHints([], {...request, requestText: requestText.replace(/money|tiền/, '100 USD')})).not.toContain(apiHost);
});

test('Thai festivals need keyword search without an invented category', () => {
  const request = {language: 'th', intent: 'event_search', labels: ['festivals'], query: 'เทศกาล'};
  const category = {apiHost: 'www.thaiticketmajor.com', tools: [{name: 'list_events'}]};
  const search = {apiHost: 'www.eventbrite.com', tools: [{name: 'search_events'}]};
  const servers = [category, search];
  const maps = {apiHost: 'nominatim.openstreetmap.org', tools: [{name: 'search_places'}]};
  const guide = {apiHost: 'en.wikivoyage.org', tools: [{name: 'search_articles'}]};
  expect(preferReadTools([category, guide, search, maps], request, [])).toEqual([guide, search]);
  expect(preferReadTools(servers, request, [])).toEqual([search]);
  expect(preferReadTools([category], request, [])).toEqual([category]);
  expect(preferReadTools(servers, request, [category.apiHost])).toEqual(servers);
  expect(preferReadTools(servers, {...request, requestText: 'เทศกาลดนตรี'}, [])).toEqual(servers);
});
