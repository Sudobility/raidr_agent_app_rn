import { catalogHints, preferReadTools } from './routeHosts';

const lookup = { apiHost: 'lookup.example', tools: [{ name: 'search_places' }] };
const hosts = [lookup.apiHost];
test.each([
  ['de', 'Maßanzug im Vergleich zu Anzug von der Stange', ['fashion'], 'wikipedia'],
  ['fr', 'Costume sur mesure ou costume de prêt-à-porter', ['fashion'], 'wikipedia'],
  ['es', 'Trajes a medida frente a trajes de confección', ['shopping'], 'wikipedia'],
  ['es', 'Comparar lentillas diarias y lentillas mensuales', ['eyewear'], 'wikipedia'],
  ['zh', '偶尔使用的激光和喷墨打印机比较', ['reviews', 'product-catalog'], 'wikipedia'],
  ['en', 'Compare MacBook and Windows laptops for work', ['reviews', 'product-catalog'], 'wikipedia'],
  ['es', 'Cómo elegir una buena tabla de cortar', ['articles', 'product-catalog', 'kitchen-appliances'], 'wikipedia'],
  ['en', 'Cast iron skillet vs stainless steel pan', ['reviews', 'product-catalog'], 'wikipedia'],
  ['zh-hant', '鑄鐵鍋和不鏽鋼鍋比較', ['reviews', 'product-catalog'], 'wikipedia'],
  ['en', 'Best way to learn vocabulary quickly', ['language-learning', 'education'], 'wikipedia'],
  ['en', 'Best way to learn a new language in six months', ['language-learning', 'education'], 'wikipedia'],
  ['it', 'Confronta reflex e mirrorless entry level', ['cameras', 'product-comparison'], 'wikipedia'],
  ['th', 'วิธีเลือกผู้ให้บริการดูแลที่บ้านสำหรับพ่อแม่', ['home-care', 'articles'], 'wikipedia'],
  ['en', 'Scenic train journeys worth taking', ['train-tickets', 'recommendations'], 'wikivoyage'],
  ['de', 'Lohnende Panoramazugfahrten', ['train-tickets', 'recommendations'], 'wikivoyage'],
  ['es', 'Viajes en tren panorámicos', ['train-tickets', 'recommendations'], 'wikivoyage'],
  ['ru', 'Как стать добровольным пожарным', ['volunteer-work'], 'wikipedia'],
  ['uk', 'Як стати волонтером-пожежником', ['volunteer-opportunities'], 'wikipedia'],
  ['vi', 'Làm thế nào để trở thành lính cứu hỏa tình nguyện', ['volunteer-work'], 'wikipedia'],
  ['vi', 'Dấu hiệu rò rỉ gas và cách xử lý', ['health', 'government-services'], 'wikipedia'],
  ['es', '¿Es más barato reservar el hotel directamente o por internet?', ['hotels', 'booking'], 'wikivoyage'],
  ['pt', 'Quanto calor faz no deserto no verão?', ['weather', 'climate'], 'wikipedia'],
  ['vi', 'Cách chọn trường cho con tôi', ['education', 'schools'], 'wikipedia'],
  ['en', 'Best time of year to visit a tropical island', ['weather', 'climate-data'], 'wikivoyage'],
] as const)('general guidance in %s uses available article search', (language, requestText, labels, domain) => {
  const request = { language, requestText, labels, location_needed: false };
  const apiHost = language.split("-")[0] + '.' + domain + '.org';
  const article = { apiHost, tools: [{ name: 'search_articles' }] };
  expect(catalogHints(hosts, request)[0]).toBe(apiHost);
  expect(preferReadTools([lookup, article], request, hosts)).toEqual([article]);
  const unavailable = [lookup, { apiHost, tools: [] }];
  expect(preferReadTools(unavailable, request, hosts)).toEqual(unavailable);
  for (const change of [{ where: { kind: 'place' } }, { location_needed: true }, { requestText: 'Local forecast' }]) {
    const specific = { ...request, ...change };
    expect(catalogHints(hosts, specific)).toEqual(hosts);
    expect(preferReadTools([lookup, article], specific, hosts)).toEqual([lookup, article]);
  }
});

test.each([
  ['vi', 'Cách đổi tiền mặt rẻ nhất trước khi đi du lịch'],
  ['uk', 'Найдешевший спосіб обміняти готівку перед поїздкою'],
  ['ru', 'Самый дешёвый способ обменять наличные перед поездкой'],
])('travel cash guidance in %s keeps explicit quotes separate', (language, requestText) => {
  const request = {language, requestText, intent: 'currency_exchange', labels: ['currency-exchange'], location_needed: false};
  const rates = ['api.frankfurter.dev', 'wise.com', 'www.xe.com'];
  expect(catalogHints(rates, request)).toEqual([language + '.wikivoyage.org', 'en.wikivoyage.org', rates[0]]);
  for (const suffix of [' 100', ' USD/EUR']) {
    expect(catalogHints(rates, {...request, requestText: requestText + suffix})).toEqual(rates);
  }
});

test.each([
  ['vi', 'So sánh các dịch vụ chấm điểm thẻ sưu tầm', 'card_grading_comparison'],
  ['uk', 'Порівняти послуги оцінювання колекційних карток', 'card_grading_comparison'],
  ['ru', 'Сравнить службы грейдинга коллекционных карточек', 'card_grading_compare'],
])('card service comparisons in %s need searchable articles', (language, requestText, intent) => {
  const request = {language, requestText, intent, labels: [], location_needed: false};
  const article = {apiHost: 'en.wikipedia.org', tools: [{name: 'search_articles'}]};
  expect(catalogHints([], request)).toEqual([language + '.wikipedia.org', article.apiHost]);
  expect(preferReadTools([lookup, article], request, [])).toEqual([article]);
  expect(catalogHints([], {...request, intent: 'card_price_lookup'})).toEqual([]);
});

test('trail permit guidance supplements nearby search within the hint budget', () => {
  const request = {language: 'vi', intent: 'trail_permit_search', labels: ['outdoor-recreation'],
    requestText: 'Các cung đường đi bộ đường dài cần giấy phép', location_needed: true};
  const maps = ['outsideatlas.com'];
  expect(catalogHints(maps, request)).toEqual([...maps, 'vi.wikivoyage.org']);
  const full = [...maps, 'a', 'b'];
  expect(catalogHints(full, request)).toEqual(full);
});

test.each([
  ['es', 'Mejor aislamiento para casas antiguas', 'home-services', 'product'],
  ['vi', 'Giày tennis cho sân đất nện so với sân cứng', 'sports', 'article'],
])('route %s material guidance away from catalog suggestions', (language, requestText, topic, resultKind) => {
  const request = { language, requestText, resultKind, location_needed: false,
    labels: [topic, 'product-catalog', 'articles', 'shopping'] };
  const article = { apiHost: language + '.wikipedia.org', tools: [{ name: 'search_articles' }] };
  expect(catalogHints(hosts, request)).toEqual([article.apiHost, 'en.wikipedia.org', ...hosts]);
  expect(preferReadTools([lookup, article], request, hosts)).toEqual([article]);
  expect(preferReadTools([lookup], request, hosts)).toEqual([lookup]);
  for (const change of [{ location_needed: true }, { requestText: requestText + ' $100' }]) {
    expect(catalogHints(hosts, { ...request, ...change })).toEqual(hosts);
  }
});

test.each([
  ['es', 'archive_search', 'Archivos que conserven censos antiguos en Ciudad de México'],
  ['pt', 'census_records', 'Arquivos com registros antigos de recenseamento em São Paulo'],
  ['it', 'archive_search', 'Archivi con vecchi registri anagrafici a Roma'],
  ['uk', 'warranty_claim', 'Як оформити гарантію на несправні навушники'],
])('keeps specialist searches alongside %s background articles', (language, intent, requestText) => {
  const request = {language, intent, requestText, location_needed: false, resultKind: 'generic',
    labels: [language === 'uk' ? 'customer-support' : 'government-services']};
  const apiHost = language + '.wikipedia.org';
  const article = {apiHost, tools: [{name: 'search_articles'}]};
  const servers = [lookup, {...lookup, apiHost: 'second'}, {...lookup, apiHost: 'third'}, article];
  expect(catalogHints(hosts, request)).toEqual([apiHost, ...hosts]);
  expect(preferReadTools(servers, request, hosts).slice(0, 3)).toEqual([lookup, servers[1], article]);
  const unavailable = [...servers.slice(0, 3), {apiHost, tools: []}];
  expect(preferReadTools(unavailable, request, hosts)).toEqual(unavailable);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, requestText: 'Оформити гарантію'})).toEqual(hosts);
});

test('dryer technology comparisons use articles while priced requests retain sellers', () => {
  const requestText = 'Comparar secadoras de bomba de calor y de condensación';
  const request = { intent: 'product_comparison', resultKind: 'product', language: 'es',
    requestText, labels: ['reviews', 'product-catalog'], location_needed: false };
  expect(catalogHints(hosts, request)[0]).toBe('es.wikipedia.org');
  expect(catalogHints(hosts, {...request, requestText: requestText + ' por menos de 500'})).toEqual(hosts);
});

test.each([
  ['de', 'equipment_list', 'Ausrüstungsliste zum Baseballspielen'],
  ['fr', 'product_search', 'Liste du matériel pour jouer au baseball'],
  ['es', 'product_search', 'Lista de equipamiento para jugar al béisbol'],
])('distinguishes %s gear checklists from shopping', (language, intent, requestText) => {
  const request = { language, intent, requestText, labels: ['sports', 'product-catalog'], location_needed: false };
  const wiki = { apiHost: language + '.wikipedia.org', tools: [{ name: 'search_articles' }] };
  expect(catalogHints(hosts, request)).toEqual([wiki.apiHost, 'en.wikipedia.org', ...hosts]);
  expect(preferReadTools([lookup, wiki], request, hosts)).toEqual([wiki]);
  expect(preferReadTools([lookup], request, hosts)).toEqual([lookup]);
  for (const patch of [{ where: 'Berlin' }, { requestText: requestText + ' Decathlon' }]) {
    expect(catalogHints(hosts, { ...request, ...patch })).toEqual(hosts);
  }
});

test.each([
  ['de', 'Bildqualität von Kamera und Smartphone im Vergleich'],
  ['fr', "Comparer la qualité photo d'un appareil photo et d'un smartphone"],
  ['en', 'Instant camera vs digital camera'],
])('keeps model-free %s comparisons searchable', (language, requestText) => {
  const request = { language, requestText, labels: ['reviews'], location_needed: false, intent: 'product_comparison' };
  expect(catalogHints(hosts, request)[0]).toBe(language + '.wikipedia.org');
  expect(catalogHints(hosts, {...request, requestText: requestText + ' Canon EOS R5'})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, intent: 'product_search'})).toEqual(hosts);
});

test('scenic recommendations can carry booking labels without asking for tickets', () => {
  const request = {language: 'en', location_needed: false, labels: ['rail', 'train-tickets', 'booking'],
    requestText: 'Scenic train journeys worth taking'};
  expect(catalogHints(hosts, request)[0]).toBe('en.wikivoyage.org');
  expect(catalogHints(hosts, {...request, requestText: 'Book scenic train journeys worth taking'})).toEqual(hosts);
});

test('nearby clinic lookup keeps station tools for explicit station searches', () => {
  const request = {labels: ['hospital-search', 'maps'], location_needed: true, requestText: '근처 산부인과'};
  const station = {apiHost: 'www.goodoc.co.kr', tools: [{name: 'get_hospital_station_slug'}]};
  const nearby = {apiHost: 'photon.komoot.io', tools: [{name: 'search_places_near'}]};
  const sites = [station, nearby];
  expect(preferReadTools(sites, request, [station.apiHost])).toEqual([nearby]);
  expect(preferReadTools(sites, {...request, requestText: '서울역 근처 산부인과'}, [])).toEqual(sites);
  expect(preferReadTools([station], request, [])).toEqual([station]);
});

test('condolence wording keeps article search alongside memorial sites', () => {
  const request = {intent: 'condolence_message', labels: ['condolences'], language: 'en',
    location_needed: false, resultKind: 'article', requestText: 'What to say in a condolence message'};
  const memorial = {apiHost: '1in8b.life', tools: [{name: 'post_memory'}]};
  const article = {apiHost: 'en.wikipedia.org', tools: [{name: 'search_articles'}]};
  expect(catalogHints([memorial.apiHost], request)).toEqual([article.apiHost, memorial.apiHost]);
  expect(preferReadTools([memorial, article], request, [memorial.apiHost])).toEqual([article, memorial]);
  for (const change of [{location_needed: true}, {requestText: 'Post a condolence message'}, {language: 'fr'}]) {
    expect(catalogHints([memorial.apiHost], {...request, ...change})).toEqual([memorial.apiHost]);
  }
});
