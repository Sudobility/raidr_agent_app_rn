import { preferParcelServices, supplierFreightMismatch, widgetMismatch, supplementalSearch, instructionIntent, practiceAppSearch, cameraClassComparison, backgroundGuideEdition, discoverySetting } from './discoverySettings';
import { rankLocalDirectory, catalogHints, preferReadTools } from './routeHosts';
import { defaultSites } from './siteBudget.json';

const families = [
  { intent: 'mortgage_calculator', labels: ['loans'], host: 'itunes.apple.com' },
  { intent: 'software_search', labels: ['billing'], host: 'itunes.apple.com' },
  { intent: 'software_comparison', labels: ['accounting', 'reviews'], host: 'itunes.apple.com' },
  { intent: 'product_search', labels: ['reviews', 'product-catalog'], host: 'consumerreports.org' },
];

test.each([
  ['en', 'Find a mortgage calculator', 'An invoice app for tutors', 'Accounting tools for clubs', 'Best boots for hiking'],
  ['es', 'Calculadora hipotecaria', 'Software de facturación', 'Software de contabilidad', 'Mejores botas para senderismo'],
  ['de', 'Hypothekenrechner', 'Rechnungssoftware', 'Buchhaltungssoftware', 'Beste Stiefel zum Wandern'],
  ['fr', 'Simulateur de crédit', 'Logiciel de facturation', 'Logiciel de comptabilité', 'Meilleures bottes pour la marche'],
  ['it', 'Calcolatore per mutui', 'Software di fatturazione', 'Software di contabilità', 'Migliori scarpe per correre'],
  ['pt', 'Simulador de crédito', 'Software de emissão de notas fiscais', 'Software de contabilidade', 'Melhores tênis para corrida'],
  ['sv', 'Bolånekalkylator', 'Fakturaprogram', 'Bokföringsprogram', 'Bästa skor för löpning'],
  ['zh', '房贷计算器', '开票软件', '会计软件', '最适合跑步的鞋'],
  ['zh-hant', '房貸試算機', '發票軟體', '會計軟體', '最適合跑步的鞋'],
  ['ja', '住宅ローンのシミュレーター', '請求書作成ソフト', '会計ソフト', '初心者向けのおすすめの靴'],
  ['ko', '대출 계산기', '청구서 발행 소프트웨어', '회계 앱', '달리기에 좋은 신발 추천'],
  ['ru', 'Ипотечный калькулятор', 'ПО для выставления счетов', 'Бухгалтерская программа', 'Лучшие кроссовки для бега'],
  ['uk', 'Іпотечний калькулятор', 'Програми для виставлення рахунків', 'Бухгалтерське програмне забезпечення', 'Найкраще взуття для бігу'],
  ['th', 'เครื่องคิดเลขจำนอง', 'โปรแกรมออกใบแจ้งหนี้', 'โปรแกรมบัญชี', 'รองเท้าที่ดีที่สุดสำหรับวิ่ง'],
  ['vi', 'Công cụ tính lãi vay', 'Phần mềm lập hóa đơn', 'Phần mềm kế toán', 'Giày tốt nhất để chạy'],
])('shared discovery settings in %s', (language, ...examples) => {
  families.forEach(({intent, labels, host}, index) => {
    const request = {language, requestText: examples[index], intent, labels, location_needed: false};
    const match = discoverySetting(request);
    expect(match?.host).toBe(host);
    expect(catalogHints([], request, null, defaultSites)).toContain(host);
    const correct = {apiHost: host, tools: [{name: match!.tool}]};
    const other = {apiHost: 'merchant', tools: []};
    expect(preferReadTools([other, correct], request, [])[0]).toBe(correct);
    const wrong = {...correct, tools: [{name: 'create_order'}]};
    expect(preferReadTools([other, wrong], request, [])[0]).toBe(other);
    expect(discoverySetting({...request, intent: 'payment'})).toBeUndefined();
    expect(discoverySetting({...request, where: {kind: 'place'}})).toBeUndefined();
    expect(discoverySetting({...request, when: {start: '2027-01-01'}})).toBeUndefined();
    expect(discoverySetting({...request, requestText: examples[index] + ' Amazon'})).toBeUndefined();
  });
});

test('loan inputs and product budgets stay with the original operation', () => {
  const request = {intent: 'loan_simulation', labels: ['finance'], requestText: 'Simulateur de prêt', location_needed: false};
  expect(discoverySetting({...request, slots: [{name: 'amount', value: 'one million'}]})).toBeUndefined();
  expect(discoverySetting({...request, requestText: 'Simulateur de prêt 100000 €'})).toBeUndefined();
  expect(discoverySetting({...families[3], requestText: 'Best cameras for under $200', location_needed: false})).toBeUndefined();
  expect(catalogHints(['a','b','c','d'], request, null, defaultSites)).toEqual(['itunes.apple.com','a','b','c','d']);
});

test.each([
  ['fr', 'Meilleur papier pour le fusain', ['technique']],
  ['es', 'Comparar bebederos para perros', ['pet']],
  ['en', 'Best casual shoes for women', ['style', 'gender']],
] as const)('review attributes in %s preserve constraints', (language, requestText, names) => {
  const slots = Array.from(names, name => ({name}));
  const request = {language, requestText, labels: ['product-catalog', 'reviews'],
    intent: 'product_search', location_needed: false, slots};
  expect(discoverySetting(request)?.tool).toBe('list_search');
  expect(discoverySetting({...request, slots: [...slots, {name: 'price'}]})).toBeUndefined();
});

test.each(['en','de','fr','es','it','pt','sv','ja','ko','zh-Hant','zh','th','vi','uk','ru'])(
  'prefer available article editions and local lesson searches in %s', language => {
    const site = (apiHost: string, name = 'search_articles') => ({apiHost, tools: [{name}]});
    const english = site('en.wikipedia.org');
    const local = site(language.split('-')[0] + '.wikipedia.org');
    const sites = [site('a'), site('b'), english, local];
    const guide = {language, intent: 'party_planning', resultKind: 'article', labels: ['articles'],
      location_needed: false, requestText: 'Party planning tips'};
    expect(preferReadTools(sites, guide, [])[2]).toBe(language === 'en' ? english : local);
    expect(preferReadTools(sites, guide, [english.apiHost])).toEqual(sites);
    expect(preferReadTools(sites, {...guide, when: {text: 'today'}}, [])).toEqual(sites);
    expect(preferReadTools(sites, {...guide, intent: 'book_event'}, [])).toEqual(sites);
    const technique = {...guide, labels: ['sports', 'education'], intent: 'swimming_technique',
      requestText: 'Conseils pour mieux respirer', selection: 'all', who: {kind: 'self'},
      slots: [{name: 'stroke', value: 'crawl'}]};
    if (language !== 'en') {
      const pair = [local, english];
      expect(preferReadTools(pair, technique, [])).toEqual([local]);
      expect(preferReadTools(pair, technique, [english.apiHost])).toEqual(pair);
      for (const override of [{where: {}}, {when: {}}, {intent: 'book_lesson'}, {requestText: 'En anglais'}])
        expect(preferReadTools(pair, {...technique, ...override}, [])).toEqual(pair);
    }
    const fixtures = site('www.thesportsdb.com', 'search_leagues');
    const places = site('nominatim.openstreetmap.org', 'search_places');
    const candidates = [fixtures, site('a'), site('b'), places];
    const lessons = {language, intent: 'class_search', labels: ['sports','education','events'],
      resultKind: 'place', where: {kind: 'place'}, location_needed: false};
    expect(preferReadTools(candidates, lessons, ['a'])[0]).toBe(places);
    expect(preferReadTools(candidates, lessons, [fixtures.apiHost])).toEqual(candidates);
  });

const deliveryComparison = {
  intent: 'delivery_app_comparison', labels: ['food-delivery'], location_needed: false,
};

test.each([
  ['de', 'Lieferdienst-Apps und ihre Gebühren vergleichen', 'Lieferdienst-Apps'],
  ['fr', 'Comparer les applications de livraison de repas et leurs frais', 'applis de livraison de repas'],
  ['es', 'Comparar apps de entrega de comida y sus comisiones', 'apps de entrega de comida'],
  ['it', 'Confronto tra app di consegna del cibo e le loro commissioni', 'app di consegna cibo'],
  ['pt', 'Compare aplicativos de delivery de comida e suas taxas', 'aplicativos de delivery de comida'],
  ['sv', 'Jämför matleveransappar och deras avgifter', 'matleveransappar'],
  ['ja', 'フードデリバリーアプリと手数料を比較', 'フードデリバリーアプリ'],
  ['ko', '배달 앱과 수수료 비교', '배달 앱'],
  ['zh-hant', '比較外送平台與其手續費', '外送平台'],
  ['zh', '比较外卖应用及其费用', '外卖平台'],
  ['th', 'เปรียบเทียบแอปสั่งอาหารและค่าธรรมเนียม', 'แอปส่งอาหาร'],
  ['vi', 'So sánh các ứng dụng giao đồ ăn và phí dịch vụ', 'ứng dụng giao đồ ăn'],
  ['uk', 'Порівняння застосунків доставки їжі та їхніх комісій', 'застосунки доставки їжі'],
  ['ru', 'Сравнить приложения доставки еды и их комиссии', 'приложения доставки еды'],
  ['en', 'Compare food delivery apps and their fees', 'food delivery apps'],
  ['en', 'Which meal delivery applications have low service charges?', 'meal delivery apps'],
])('delivery app discovery in %s', (language, requestText, service) => {
  expect(discoverySetting({...deliveryComparison, language, requestText,
    intent: 'compare_delivery_commissions',
    slots: [{name: 'metric', value: 'fees'}, {name: 'service', value: service}]}))
    .toMatchObject({host: 'itunes.apple.com', supplemental: true});
  expect(discoverySetting({...deliveryComparison, language, requestText}))
    .toMatchObject({host: 'itunes.apple.com', tool: 'search_apps', supplemental: true});
});

test.each([
  {slots: [{name: 'service', value: 'Just Eat'}]},
  {intent: 'order_food'}, {requestText: 'Compare delivery fees'},
  {requestText: 'Compare Uber Eats apps'}, {where: {kind: 'place'}},
  {when: {text: 'tonight'}}, {slots: [{name: 'address'}]}, {labels: ['delivery']},
])('skip constrained delivery searches %j', override => {
  expect(discoverySetting({...deliveryComparison, requestText: 'Compare delivery apps', ...override}))
    .toBeUndefined();
});

test('solar payback tool discovery keeps calculations and named sources separate', () => {
  const intent = {intent: 'solar_payback_calculation', labels: ['solar-energy'], location_needed: false};
  for (const requestText of ['Find solar ROI calculators', 'Photovoltaik-Amortisationsrechner', '太陽光回収期間シミュレータ']) {
    const request = {...intent, requestText};
    expect(discoverySetting(request)?.tool).toBe('search_apps');
    expect(discoverySetting({...request, where: {kind: 'place'}})).toBeUndefined();
    expect(discoverySetting({...request, when: {text: 'today'}})).toBeUndefined();
    expect(discoverySetting({...request, slots: [{name: 'cost', value: 'ten thousand'}]})).toBeUndefined();
  }
  for (const requestText of ['SolarEdge solar calculator', 'Solar calculator for 6 kW', 'Calculate solar ROI', 'Loan calculator']) {
    expect(discoverySetting({...intent, requestText})).toBeUndefined();
  }
});

test.each([
  'Graduate résumé templates', 'Lebenslauf Vorlage', 'Modèles de CV', 'Plantillas para CV',
  'Modelli di curriculum', 'Modelos de currículo', 'CV-mallar', '履歴書テンプレート',
  '이력서 템플릿', '履歷範本', '简历模板', 'เทมเพลตเรซูเม่', 'Mẫu CV', 'шаблони резюме', 'шаблоны резюме',
])('discovers template builders for %s', requestText => {
  const input = {requestText, location_needed: false, labels: ['careers'], intent: 'cv_template_search'};
  expect(discoverySetting({...input, intent: 'resume_template'})?.tool).toBe('search_apps');
  expect(discoverySetting(input)?.tool).toBe('search_apps');
  for (const change of [{where: 'Paris'}, {when: 'today'}, {intent: 'resume_writing_service'},
    {slots: [{name: 'file'}]}, {requestText: 'CV editing'}, {requestText: 'Canva CV templates'},
    {requestText: 'Download CV template PDF'}, {requestText: 'Invoice templates'}]) {
    expect(discoverySetting({...input, ...change})).toBeUndefined();
  }
});

test.each([
  [
    "en", "toy",
    "How to check if a toy has been recalled"
  ],
  [
    "de", "Spielzeug",
    "Wie prüfe ich, ob ein Spielzeug zurückgerufen wurde"
  ],
  [
    "fr", "jouet",
    "Comment vérifier si un jouet a été rappelé"
  ],
  [
    "es", "juguete",
    "Cómo saber si un juguete ha sido retirado del mercado"
  ],
  [
    "it", "giocattolo",
    "Come verificare se un giocattolo è stato richiamato"
  ],
  [
    "pt", "brinquedo",
    "Como verificar se um brinquedo foi recolhido"
  ],
  [
    "sv", "leksak",
    "Hur kontrollerar jag om en leksak har återkallats"
  ],
  [
    "ja", "おもちゃ",
    "おもちゃのリコール対象かどうか確認する方法"
  ],
  [
    "ko", "장난감",
    "장난감 리콜 여부 확인 방법"
  ],
  [
    "zh-hant", "玩具",
    "如何查詢玩具是否曾被召回"
  ],
  [
    "zh", "玩具",
    "如何查询玩具是否被召回"
  ],
  [
    "th", "ของเล่น",
    "วิธีตรวจสอบว่าของเล่นถูกเรียกคืนหรือไม่"
  ],
  [
    "vi", "đồ chơi",
    "Cách kiểm tra đồ chơi có bị thu hồi không"
  ],
  [
    "uk", "іграшка",
    "Як перевірити, чи не відкликана іграшка"
  ],
  [
    "ru", "игрушка",
    "Как проверить, не отозвана ли игрушка"
  ]
])('general recall instructions in %s', (language, value, requestText) => {
  const request = {language, requestText, location_needed: false,
    intent: 'product_recall_check', labels: ['government-services']};
  expect(catalogHints([], request)).toContain('consumerreports.org');
  const generic = {...request, slots: [{name: 'product', value}]};
  const product = {...generic, resultKind: 'product', selection: 'all'};
  expect(instructionIntent(product, requestText).resultKind).toBe('article');
  expect(instructionIntent(product, requestText + ' LEGO')).toBe(product);
  const inferred = {...generic, where: {kind: 'place', places: [{role: 'area', name: 'Madrid'}]}};
  expect(discoverySetting(inferred)?.tool).toBe('list_search');
  for (const suffix of [' Madrid', ' LEGO', ' today', ' EU']) {
    expect(discoverySetting({...inferred, requestText: requestText + suffix})).toBeUndefined();
  }
  expect(discoverySetting(generic)?.tool).toBe('list_search');
  expect(discoverySetting({...request, slots: [{name: 'product', value: value + ' ABC'}]})).toBeUndefined();
  for (const constraint of [{where: 'Madrid'}, {when: {text: 'today'}},
    {slots: [{name: 'model'}]}, {requestText: requestText + ' ABC123'}]) {
    expect(discoverySetting({...generic, ...constraint})).toBeUndefined();
  }
});

test('distinguish recall advice from a specific lookup', () => {
  const request = {intent: 'product_recall_check', labels: ['consumer-safety'], location_needed: false};
  expect(discoverySetting({...request, requestText: 'How can I look up stroller recalls?'})?.tool).toBe('list_search');
  expect(discoverySetting({...request, requestText: 'How to check my IKEA recall'})).toBeUndefined();
});

test.each([
  'tennis racquets', 'Tennisschläger', 'raquettes de tennis', 'raquetas de tenis',
  'racchette da tennis', 'raquetes de tênis', 'tennisracketar', 'テニスラケット',
  '테니스 라켓', '網球拍', '网球拍', 'ไม้เทนนิส', 'Vợt tennis',
  'тенісні ракетки', 'теннисные ракетки',
])('India inventory for %s', requestText => {
  const request = {requestText, intent: 'product_search', resultKind: 'product',
    labels: ['shopping', 'product-catalog'], location_needed: false};
  expect(catalogHints([], request, 'IN')[0]).toBe('decathlon.in');
  expect(catalogHints([], request, 'CA')).not.toContain('decathlon.in');
  for (const change of [{selection: 'specific'}, {where: {}}, {when: {}},
    {slots: [{name: 'store'}]}, {intent: 'repair'}, {requestText: 'table tennis rackets'},
    {requestText: 'Flipkart tennis rackets'}, {requestText: 'tennis racket covers'}]) {
    expect(catalogHints([], {...request, ...change}, 'IN')).not.toContain('decathlon.in');
  }
});

const inspiration = {
  intent: 'hotel_spa_search', labels: ['hotels', 'recommendations'], selection: 'all',
  resultKind: 'place', location_needed: false, slots: [{name: 'amenity', value: 'spa'}],
  requestText: 'Recommend relaxing spa hotels', language: 'en',
};
test.each('en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' '))('spa guide availability in %s', language => {
  const request = {...inspiration, language};
  const guide = {apiHost: language.split('-')[0] + '.wikivoyage.org', tools: [{name: 'search_articles'}]};
  const rooms = {apiHost: 'www.agoda.com', tools: [{name: 'search_hotels_graphql'}]};
  const servers = [rooms, guide];
  expect(preferReadTools(servers, request, [])).toEqual(['ko', 'th'].includes(language) ? servers : [guide]);
  expect(preferReadTools([rooms], request, [])).toEqual([rooms]);
});
test.each([{selection: 'explicit'}, {where: 'Berlin'}, {when: {text: 'next weekend'}},
  {slots: [{name: 'guests'}]}, {intent: 'hotel_booking'}, {requestText: 'Best Marriott spa hotels'}])(
  'preserves specific spa requests %j', override => {
    expect(discoverySetting({...inspiration, ...override})).toBeUndefined();
  });
test('keeps a named hotel provider alongside guides', () => {
  const servers = [{apiHost: 'www.priceline.com', tools: [{name: 'search_hotels'}]},
    {apiHost: 'en.wikivoyage.org', tools: [{name: 'search_articles'}]}];
  expect(preferReadTools(servers, {...inspiration, requestText: 'Spa hotel picks on Priceline'},
    ['www.priceline.com'])).toEqual(servers);
});

test('hotel_booking discovery across languages preserves concrete requests', () => {
  const input = {intent: 'hotel_booking', labels: ['hotels', 'booking'], location_needed: false, slots: []};
  for (const [language, requestText] of [
    ["de", "Ist es günstiger, ein Hotel direkt oder online zu buchen?"],
    ["fr", "Est-il moins cher de réserver un hôtel directement ou en ligne ?"],
    ["pt", "Sai mais barato reservar o hotel direto ou pela internet?"],
    ["sv", "Är det billigare att boka hotell direkt eller online?"],
    ["ja", "ホテルは直接予約とオンライン予約のどちらが安いですか？"],
    ["ko", "호텔은 직접 예약이 저렴한가요, 온라인 예약이 저렴한가요?"],
    ["zh-hant", "直接訂飯店比較便宜還是網路訂比較便宜？"],
    ["zh", "直接订酒店还是网上订比较便宜？"],
    ["th", "จองโรงแรมโดยตรงหรือผ่านออนไลน์ถูกกว่ากัน"],
    ["vi", "Đặt khách sạn trực tiếp hay trực tuyến thì rẻ hơn?"],
    ["uk", "Чи дешевше бронювати готель напряму, чи онлайн?"],
    ["ru", "Дешевле ли бронировать отель напрямую или через интернет?"],
    ["en", "Is it cheaper to book a hotel directly or online?"],
    ["es", "¿Es más barato reservar el hotel directamente o por internet?"],
    ["it", "Conviene prenotare l'hotel direttamente o online?"],
  ]) {
    const request = {...input, language, requestText};
    expect(discoverySetting(request)?.host).toBe('www.nerdwallet.com');
    expect(discoverySetting({...request, when: {text: 'today'}})).toBeUndefined();
    expect(discoverySetting({...request, where: {kind: 'current'}})).toBeUndefined();
    expect(discoverySetting({...request, slots: [{name: 'amount'}]})).toBeUndefined();
    expect(discoverySetting({...request, requestText: requestText + ' 200'})).toBeUndefined();
  }
});

test('payback_calculator discovery across languages preserves concrete requests', () => {
  const input = {intent: 'payback_calculator', labels: ['finance'], location_needed: false, slots: [{'name': 'item', 'value': 'solar panels'}]};
  for (const [language, requestText] of [
    ["de", "Rechner für die Amortisationszeit von Solarmodulen"],
    ["fr", "Calculateur de temps de retour sur investissement des panneaux solaires"],
    ["es", "Calculadora de tiempo de recuperación de paneles solares"],
    ["it", "Calcolatore del tempo di ammortamento dei pannelli solari"],
    ["pt", "Calculadora de tempo de retorno de painéis solares"],
    ["ja", "ソーラーパネルの元が取れる期間の計算ツール"],
    ["zh-hant", "太陽能板回本時間計算機"],
    ["zh", "太阳能板回本周期计算器"],
    ["th", "เครื่องคำนวณระยะเวลาคืนทุนแผงโซลาร์เซลล์"],
    ["vi", "Máy tính thời gian hoàn vốn điện mặt trời"],
    ["uk", "Калькулятор терміну окупності сонячних панелей"],
    ["ru", "Калькулятор срока окупаемости солнечных панелей"],
    ["en", "Solar panel payback time calculator"],
    ["sv", "Kalkylator för återbetalningstid för solceller"],
    ["ko", "태양광 패널 투자 회수 기간 계산기"],
  ]) {
    const request = {...input, language, requestText};
    expect(discoverySetting(request)?.host).toBe('itunes.apple.com');
    const app = {apiHost: 'itunes.apple.com', tools: [{name: 'search_apps'}]};
    const usage = {apiHost: 'designer.solaredge.com', tools: [{name: 'get_consumption_data'}]};
    expect(preferReadTools([usage, app], request, [])).toEqual([app]);
    expect(preferReadTools([usage], request, [])).toEqual([usage]);
    expect(discoverySetting({...request, when: {text: 'today'}})).toBeUndefined();
    expect(discoverySetting({...request, where: {kind: 'current'}})).toBeUndefined();
    expect(discoverySetting({...request, slots: [{name: 'amount'}]})).toBeUndefined();
    expect(discoverySetting({...request, requestText: requestText + ' 200'})).toBeUndefined();
  }
});

test('channel advice and payback tools exclude named services and transactions', () => {
  const hotel = {intent: 'booking_comparison', labels: ['hotels', 'booking'], location_needed: false};
  const requestText = 'Compare online hotel rates with direct reservations';
  expect(discoverySetting({...hotel, requestText})?.tool).toBe('search_articles');
  expect(discoverySetting({...hotel, requestText: requestText + ' on Expedia'})).toBeUndefined();
  expect(discoverySetting({...hotel, requestText, intent: 'cancel_booking'})).toBeUndefined();
  const solar = {intent: 'solar_roi_calculator', labels: ['finance'], location_needed: false};
  expect(discoverySetting({...solar, requestText: 'Find a photovoltaic ROI calculator'})?.tool).toBe('search_apps');
  expect(discoverySetting({...solar, requestText: 'Tesla solar calculator'})).toBeUndefined();
});

test('travel tips distinguish a mode from a separate travel date', () => {
  const feed = {apiHost: 'gogo.town', tools: [{name: 'list_latest_articles_english'}]};
  const guide = {apiHost: 'en.wikivoyage.org', tools: [{name: 'search_articles'}]};
  const sites = [feed, guide];
  const advice = {language: 'en', labels: ['travel'], location_needed: false,
    intent: 'travel_tips', resultKind: 'article', requestText: 'Advice for overnight bus trips',
    slots: [{name: 'travel_mode', value: 'overnight bus'}], when: {text: 'overnight'}};
  expect(preferReadTools(sites, advice, [feed.apiHost])).toEqual([guide]);
  expect(preferReadTools(sites, {...advice, intent: 'overnight_coach_travel_tips', when: null,
    slots: [{name: 'transport_mode', value: 'coach'}, {name: 'trip_type', value: 'overnight'}]}, [])).toEqual([guide]);
  for (const change of [{when: {text: 'tomorrow'}}, {slots: []}, {where: 'London'},
      {selection: 'one'}, {intent: 'ticket_search'}, {requestText: 'Go Go Town travel tips'},
      {slots: [...advice.slots, {name: 'date', value: 'Friday'}]}]) {
    expect(preferReadTools(sites, {...advice, ...change}, [])).toEqual(sites);
  }
  for (const language of ['en','de','fr','es','it','pt','zh-Hant','zh','th','vi','uk','ru','sv','ja','ko']) {
    const local = {...guide, apiHost: language.split('-')[0] + '.wikivoyage.org'};
    const request = {...advice, language, when: null, slots: [], requestText: undefined};
    expect(preferReadTools([feed, local], request, [])).toEqual(language === 'th' ? [feed, local] : [local]);
    expect(preferReadTools([feed, {...local, tools: []}], request, [])).toHaveLength(2);
  }
});

test.each([
  ["de", "Lieferdienst-Apps und ihre Gebühren vergleichen"],
  ["fr", "Comparer les applications de livraison de repas et leurs frais"],
  ["es", "Comparar apps de entrega de comida y sus comisiones"],
  ["it", "Confronto tra app di consegna del cibo e le loro commissioni"],
  ["pt", "Compare aplicativos de delivery de comida e suas taxas"],
  ["sv", "Jämför matleveransappar och deras avgifter"],
  ["ja", "フードデリバリーアプリと手数料を比較"],
  ["ko", "배달 앱과 수수료 비교"],
  ["zh-hant", "比較外送平台與其手續費"],
  ["zh", "比较外卖应用及其费用"],
  ["th", "เปรียบเทียบแอปสั่งอาหารและค่าธรรมเนียม"],
  ["vi", "So sánh các ứng dụng giao đồ ăn và phí dịch vụ"],
  ["uk", "Порівняння застосунків доставки їжі та їхніх комісій"],
  ["ru", "Сравнить приложения доставки еды и их комиссии"],
  ["en", "Compare food delivery apps and their fees"],
])('delivery_fee_comparison advice in %s', (language, requestText) => {
  const input = {language, requestText, location_needed: false, intent: 'delivery_fee_comparison', labels: ['food-delivery']};
  expect(discoverySetting(input)?.host).toBe('itunes.apple.com');
  const commission = {...input, intent: 'commission_comparison'};
  expect(discoverySetting(commission)?.tool).toBe('search_apps');
  expect(discoverySetting({...commission, labels: ['banking']})).toBeUndefined();
  expect(discoverySetting({...input, where: {kind: 'current'}})).toBeUndefined();
  expect(discoverySetting({...input, when: {text: 'today'}})).toBeUndefined();
  expect(discoverySetting({...input, slots: [{name: 'address'}]})).toBeUndefined();
});

test.each([
  ["de", "Lieferdienst-Apps und Gebühren vergleichen"],
  ["fr", "Comparer les frais des applis de livraison de repas"],
  ["es", "Comparar tarifas de apps de entrega de comida"],
  ["it", "Confronta le commissioni delle app di consegna cibo"],
  ["pt", "Compare taxas de aplicativos de delivery de comida"],
  ["sv", "Jämför avgifter för matleveransappar"],
  ["ja", "フードデリバリーアプリ 手数料 比較"],
  ["ko", "음식 배달 앱 수수료 비교"],
  ["zh-hant", "比較外送平台手續費"],
  ["zh", "对比外卖平台收费"],
  ["th", "เปรียบเทียบค่าธรรมเนียมแอปส่งอาหาร"],
  ["vi", "So sánh phí của các ứng dụng giao đồ ăn"],
  ["uk", "Порівняти комісії застосунків доставки їжі"],
  ["ru", "Сравнить комиссии приложений доставки еды"],
  ["en", "Compare food delivery apps fees"],
])('fee_comparison advice in %s', (language, requestText) => {
  const input = {language, requestText, location_needed: false, intent: 'fee_comparison', labels: ['food-delivery']};
  expect(discoverySetting(input)?.host).toBe('itunes.apple.com');
  const commission = {...input, intent: 'commission_comparison'};
  expect(discoverySetting(commission)?.tool).toBe('search_apps');
  expect(discoverySetting({...commission, labels: ['banking']})).toBeUndefined();
  expect(discoverySetting({...input, where: {kind: 'current'}})).toBeUndefined();
  expect(discoverySetting({...input, when: {text: 'today'}})).toBeUndefined();
  expect(discoverySetting({...input, slots: [{name: 'address'}]})).toBeUndefined();
});

test('commission comparisons need app discovery and exclude specific orders', () => {
  const input = {...deliveryComparison, intent: 'food_delivery_commission_comparison',
    requestText: 'Which meal delivery apps charge lower commissions?'};
  expect(discoverySetting(input)?.tool).toBe('search_apps');
  for (const requestText of ['Compare Uber Eats apps', 'Compare fees for a $20 order across apps',
    'Compare courier commissions']) {
    expect(discoverySetting({...input, requestText})).toBeUndefined();
  }
});

const groceryArea = {
  intent: 'price_comparison', labels: ['grocery-shopping', 'price-comparison'],
  resultKind: 'product', location_needed: false, selection: 'best',
  where: {kind: 'place', places: [{name: 'Berlin', role: 'area'}]},
};

test.each([
  'Compare supermarket prices', 'Preise in Supermärkten vergleichen', 'Prix des supermarchés',
  'Comparar precios en supermercados', 'Prezzi dei supermercati', 'Preços nos supermercados',
  'Priser i livsmedelsbutiker', 'スーパーの価格', '마트 가격', '超市價格', '超市价格',
  'ราคาซูเปอร์มาร์เก็ต', 'Giá siêu thị', 'Ціни в супермаркетах', 'Цены в супермаркетах',
])('offers regional price records for %s', requestText => {
  const request = {...groceryArea, requestText};
  expect(discoverySetting(request)?.tool).toBe('list_prices');
  expect(catalogHints([], request)[0]).toBe('prices.openfoodfacts.org');
});

test.each([
  {requestText: 'Tesco supermarket prices'}, {intent: 'store_search'}, {where: null},
  {when: {text: 'today'}}, {slots: [{name: 'product', value: 'milk'}]},
  {location_needed: true}, {selection: 'specific'}, {labels: ['price-comparison']},
])('keeps constrained grocery requests unchanged %j', constraint => {
  expect(discoverySetting({...groceryArea, requestText: 'Compare supermarket prices', ...constraint})).toBeUndefined();
});

test.each([
  ['en','How can I claim under warranty'], ['de','Wie nutze ich die Garantie'],
  ['fr','Comment utiliser la garantie'], ['es','Cómo usar la garantía'],
  ['it','Come usare la garanzia'], ['pt','Como usar a garantia'],
  ['sv','Hur använder jag garantin'], ['ja','保証を受ける方法'],
  ['ko','보증 신청 방법'], ['zh','怎样申请保修'], ['zh-hant','如何申請保固'],
  ['th','วิธีเคลมประกัน'], ['vi','Cách xin bảo hành'],
  ['uk','Як заявити про гарантійний випадок'], ['ru','Как получить гарантийный ремонт'],
])('adds warranty instructions only in spare capacity (%s)', (language, requestText) => {
  const request = {language, requestText, intent: 'warranty_claim', resultKind: 'article',
    labels: ['customer-support'], slots: [], location_needed: false};
  const hosts = ['a', 'b', 'c', 'd'];
  expect(catalogHints(hosts, request, null, 5)).toEqual([...hosts, language.split('-')[0]+'.wikipedia.org']);
  expect(catalogHints(hosts, request, null, 4)).toEqual(hosts);
  for (const change of [{resultKind:'action'}, {when:{}}, {where:{}},
    {slots:[{name:'order_id'}]}, {requestText: requestText+' Amazon'}])
    expect(catalogHints(hosts, {...request, ...change}, null, 5)).toEqual(hosts);
});

test.each([
  'Party checklist', 'Geburtstagsparty Checkliste', 'Checklist de fête', 'Lista de tareas para una fiesta',
  'Checklist festa', 'Checklist para festa', 'Checklista för fest', 'パーティのチェックリスト',
  '派對清單', '派对清单', 'เช็กลิสต์วันเกิด', 'Danh sách kiểm tra cho tiệc',
  'Чекліст вечірки', 'Чеклист вечеринки', '파티 체크리스트',
])('supplements event catalogs with checklist planners for %s', requestText => {
  const input = {requestText, location_needed: false, labels: ['events'], intent: 'party_planning'};
  expect(discoverySetting(input)?.tool).toBe('search_apps');
  expect(discoverySetting({...input, intent: 'event_planning', resultKind: 'article',
    selection: 'single', slots: [{name: 'event_type', value: requestText}]})?.tool).toBe('search_apps');
  for (const change of [{when: 'Saturday'}, {where: 'London'}, {slots: [{name: 'guests'}]},
    {requestText: 'Partiful party checklist'}, {requestText: 'Party invitations'},
    {intent: 'venue_booking'}, {requestText: 'Party checklist PDF'}]) {
    expect(discoverySetting({...input, ...change})).toBeUndefined();
  }
});

test.each([
  ['CA', 'template_search', 'finance', 'Student budgeting worksheets', 'www.nerdwallet.com', 'Excel budget template'],
  ['US', 'helpline_search', 'mental-health', 'Depression support lines', 'healthcentral.com', 'Call a hotline now'],
])('supplement generic %s %s research only', (country, intent, label, requestText, host, excluded) => {
  const input = {intent, labels: [label], requestText, language: 'en', slots: [],
    selection: 'all', location_needed: false, resultKind: 'generic'};
  expect(catalogHints([], input, country, 5)).toContain(host);
  for (const change of [{where: {kind: 'place'}}, {when: {text: 'today'}}, {selection: 'single'},
    {slots: [{name: 'provider'}]}, {requestText: excluded}, {intent: 'booking'}]) {
    expect(discoverySetting({...input, ...change}, country)).toBeUndefined();
  }
  expect(discoverySetting(input, 'FR')).toBeUndefined();
});

test('multi-resort comparison adds English editorial search only for broad research', () => {
  const query = {intent: 'ski_pass_comparison', labels: ['skiing', 'tickets'],
    language: 'en', location_needed: false, resultKind: 'product', selection: 'all',
    requestText: 'Compare lift passes for several mountains', slots: []};
  expect(catalogHints([], query, 'IN', 5)).toContain('www.nerdwallet.com');
  for (const change of [{intent: 'buy_pass'}, {where: {kind: 'place'}}, {when: {text: 'Friday'}},
    {slots: [{name: 'resort'}]}, {requestText: 'Compare ski passes for one resort'},
    {requestText: 'Multi-resort ski passes on Epic'}, {requestText: 'Buy multi-resort lift passes'}]) {
    expect(discoverySetting({...query, ...change})).toBeUndefined();
  }
});

test.each([
  "Zoom und Google Meet: kostenlose Limits im Vergleich",
  "Comparatif des limites des offres gratuites Zoom et Google Meet",
  "Comparar límites del plan gratuito de Zoom y Google Meet",
  "Confronta i limiti del piano gratuito di Zoom e Google Meet",
  "Comparar limites do plano gratuito do Zoom e Google Meet",
  "Jämför gränserna i gratisplanerna för Zoom och Google Meet",
  "ZoomとGoogle Meetの無料プランの制限を比較",
  "Zoom과 Google Meet 무료 요금제 제한 비교",
  "比较 Zoom 和 Google Meet 的免费方案限制",
  "So sánh giới hạn gói miễn phí của Zoom và Google Meet",
  "Порівняти обмеження безкоштовного тарифу Zoom і Google Meet",
  "Сравнить лимиты бесплатных тарифов Zoom и Google Meet",
  "Compare Zoom and Google Meet free plan limits",
  "比較 Zoom 和 Google Meet 免費方案的限制",
  "เปรียบเทียบข้อจำกัดแพ็กเกจฟรีของ Zoom กับ Google Meet"
])('adds meeting app descriptions for %s', requestText => {
  const request = {requestText, location_needed: false, intent: 'compare_plans',
    labels: ['pricing', 'product-catalog'], slots: [{name: 'plan', value: 'free'}]};
  expect(discoverySetting(request)?.tool).toBe('search_apps');
  expect(discoverySetting({...request, when: {text: 'today'}})).toBeUndefined();
  expect(discoverySetting({...request, intent: 'cancel_subscription'})).toBeUndefined();
  expect(discoverySetting({...request, location_needed: true})).toBeUndefined();
  expect(discoverySetting({...request, requestText: 'Compare free Webex tiers'})?.tool).toBe('search_apps');
  expect(discoverySetting({...request, requestText: 'Compare free camera zooms'})).toBeUndefined();
});

test.each([
  [
    "de",
    "Welche Medikamente sollte man nicht mit Alkohol mischen?"
  ],
  [
    "fr",
    "Quels médicaments ne faut-il pas associer à l'alcool ?"
  ],
  [
    "es",
    "¿Qué medicamentos no deben mezclarse con alcohol?"
  ],
  [
    "it",
    "Quali farmaci non vanno assunti con l'alcol?"
  ],
  [
    "pt",
    "Quais remédios não devem ser misturados com álcool?"
  ],
  [
    "ko",
    "술과 같이 먹으면 안 되는 약"
  ],
  [
    "zh-hant",
    "哪些藥物不能與酒一起服用？"
  ],
  [
    "zh",
    "哪些药物不能与酒精同服？"
  ],
  [
    "th",
    "ยาชนิดไหนไม่ควรใช้ร่วมกับแอลกอฮอล์"
  ],
  [
    "vi",
    "Những loại thuốc nào không được dùng chung với rượu bia?"
  ],
  [
    "uk",
    "Які ліки не можна поєднувати з алкоголем?"
  ],
  [
    "ru",
    "Какие лекарства нельзя принимать с алкоголем?"
  ],
  [
    "en",
    "Which medicines should not be mixed with alcohol?"
  ],
  [
    "sv",
    "Vilka läkemedel ska inte blandas med alkohol?"
  ],
  [
    "ja",
    "お酒と一緒に飲んではいけない薬は？"
  ]
])('general drug information in %s', (language, requestText) => {
  const request = {language, requestText, location_needed: false, resultKind: 'generic',
    intent: 'drug_interaction_lookup', labels: ['medication-lookup'], slots: []};
  expect(discoverySetting(request)?.host).toBe('healthcentral.com');
  for (const override of [{when: {}}, {where: {}}, {intent: 'drug_price_search'},
    {slots: [{name: 'drug', value: 'aspirin'}]}, {slots: [{name: 'substance', value: 'aspirin'}]},
    {requestText: requestText + ' https://example.org'}]) {
    expect(discoverySetting({...request, ...override})).toBeUndefined();
  }
});

test('alcohol guidance supplements specialists without replacing a specific interaction lookup', () => {
  const request = {requestText: 'What drugs interact with alcohol?', location_needed: false,
    intent: 'drug_interaction_search', resultKind: 'article', labels: ['medical-information'],
    slots: [{name: 'substance', value: 'alcohol'}]};
  expect(catalogHints(['medscape.com'], request, 'US', 5)).toEqual(
    expect.arrayContaining(['medscape.com', 'healthcentral.com']));
  expect(discoverySetting({...request, requestText: 'Check drugs and alcohol on WebMD'})).toBeUndefined();
  expect(discoverySetting({...request, requestText: 'Can I buy drugs online?'})).toBeUndefined();
});

test.each([
  ['medical_records_request', 'medical-records', 'How can I obtain hospital notes?', 'healthcentral.com', 'How to download from MyChart'],
  ['browser_extension_search', 'coupons', 'Which add-ons apply coupons?', 'www.theverge.com', 'Install a Chrome coupon extension'],
])('supplement general %s research only', (intent, label, requestText, host, specific) => {
  const request = {intent, labels: [label], requestText, location_needed: false, resultKind: 'article', slots: []};
  expect(catalogHints([], request)).toContain(host);
  for (const extra of [{requestText: specific}, {where: {kind: 'current'}}, {when: {text: 'today'}},
    {slots: [{name: 'provider', value: 'named'}]}, {resultKind: 'action'}]) {
    expect(discoverySetting({...request, ...extra})).toBeUndefined();
  }
});

const subscriptionReview = {
  intent: 'product_search', labels: ['reviews', 'product-catalog'],
  location_needed: false, resultKind: 'product',
  slots: [{name: 'product'}, {name: 'setting'}, {name: 'subscription'}],
};
test.each([
  ["en", "Best home security cameras without subscription"],
  ["de", "Beste Heimkameras ohne Abo"],
  ["fr", "Meilleures caméras de sécurité pour la maison sans abonnement"],
  ["it", "Le migliori telecamere di sicurezza per casa senza abbonamento"],
  ["sv", "Bästa hemövervakningskameror utan abonnemang"],
  ["ja", "月額料金なしの最適な防犯カメラ"],
  ["ko", "구독료 없는 최고의 홈 보안 카메라"],
  ["zh-hant", "不需訂閱的最佳家用監視器"],
  ["zh", "无需订阅的最佳家用安防摄像头"],
  ["th", "กล้องรักษาความปลอดภัยในบ้านที่ดีที่สุด ไม่ต้องสมัครสมาชิก"],
  ["vi", "Camera an ninh gia đình tốt nhất không cần phí đăng ký"],
  ["uk", "Найкращі домашні камери відеоспостереження без підписки"],
  ["ru", "Лучшие камеры видеонаблюдения для дома без подписки"],
  ["es", "Mejores cámaras de seguridad para casa sin suscripción"],
  ["pt", "Melhores câmeras de segurança residencial sem assinatura"],
  ['ja', 'おすすめの月額不要のドアベル'],
])('subscription-free product research in %s', (language, requestText) => {
  expect(discoverySetting({...subscriptionReview, language, requestText})?.host).toBe('consumerreports.org');
});

test('subscription research preserves constrained requests', () => {
  const input = {...subscriptionReview, requestText: 'Best doorbells without a subscription'};
  for (const constraint of [{where: 'Rome'}, {when: {text: 'tomorrow'}},
    {intent: 'purchase'}, {slots: [{name: 'model'}]}, {requestText: 'Best cameras without fees on Amazon'}]) {
    expect(discoverySetting({...input, ...constraint})).toBeUndefined();
  }
});

test('city living cost guides require an eligible research market and a single area', () => {
  const request = {
    language: 'en', intent: 'cost_of_living', resultKind: 'generic', labels: ['finance'],
    selection: 'single', slots: [], location_needed: false,
    where: {kind: 'place', places: [{role: 'area', name: 'Boston'}]},
    requestText: 'Typical living expenses in Boston',
  };
  for (const requestText of [request.requestText, 'Cost of living in Boston', 'Monthly living costs in Boston']) {
    expect(catalogHints([], {...request, requestText}, 'US')).toContain('www.nerdwallet.com');
  }
  for (const change of [
    {where: null}, {when: {text: 'next year'}}, {slots: [{name: 'salary'}]},
    {intent: 'salary_calculator'}, {location_needed: true},
    {requestText: 'Boston cost of living on Numbeo'}, {requestText: 'Calculate living costs in Boston'},
  ]) expect(discoverySetting({...request, ...change}, 'US')).toBeUndefined();
  for (const country of ['CA', 'GB', 'DE', 'FR', 'ES', 'IT', 'BR', 'SE', 'JP', 'KR', 'TW', 'SG', 'VN', 'UA', 'KZ', 'TH']) {
    expect(discoverySetting(request, country)).toBeUndefined();
  }
});

test('Italian furniture ceilings add a listing search only for unconstrained shopping', () => {
  const request = {language: 'it', intent: 'product_search', selection: 'best', resultKind: 'product',
    location_needed: false, labels: ['price-comparison', 'shopping'],
    slots: [{name: 'product'}, {name: 'price_max'}], requestText: 'Sedie ergonomiche sotto i 250 euro'};
  for (const requestText of [request.requestText, 'Scrivania fino a €200', 'Tavolo per meno di 100 euro']) {
    expect(catalogHints([], {...request, requestText}, 'IT', 5)).toContain('hades.subito.it');
  }
  for (const change of [{when: {text: 'oggi'}}, {where: {kind: 'place'}}, {intent: 'rental_search'},
      {slots: [{name: 'brand'}]}, {requestText: 'Sedia IKEA sotto i 200'}, {requestText: 'Tavolo sotto 100 cm'}]) {
    expect(discoverySetting({...request, ...change}, 'IT')).toBeUndefined();
  }
  expect(discoverySetting(request, 'CH')).toBeUndefined();
});

test.each(['en','de','fr','es','it','pt','zh-Hant','zh','th','vi','uk','ru','sv','ja','ko'])(
  'mode advice with a current-location hint keeps local tools in %s', language => {
    const guide = {apiHost: language.split('-')[0] + '.wikivoyage.org', tools: [{name: 'search_articles'}]};
    const local = {apiHost: 'api.raidr.dev', tools: [{name: 'find_local_transit'}]};
    const feed = {apiHost: 'gogo.town', tools: [{name: 'list_blog_posts'}]};
    const sites = [feed, guide, local];
    const advice = {language, labels: ['travel'], location_needed: true, where: {kind: 'current', places: []},
      intent: 'travel_tips', resultKind: 'article', slots: [{name: 'transport_mode', value: 'coach'}]};
    expect(preferReadTools(sites, advice, [])).toEqual(language === 'th' ? sites : [guide, local]);
    for (const change of [{slots: []}, {when: {text: 'Friday'}}, {where: {kind: 'place'}},
        {intent: 'ticket_search'}, {requestText: 'Go Go Town'}]) {
      expect(preferReadTools(sites, {...advice, ...change}, [])).toEqual(sites);
    }
  });

test('battery comparison search uses spare capacity only', () => {
  const request = {intent: 'product_search', labels: ['electronics', 'reviews', 'product-catalog'],
    resultKind: 'product', location_needed: false, requestText: 'Best smartwatch for battery life'};
  const hints = catalogHints([], request, 'IN', 5);
  expect(hints).toContain('consumerreports.org');
  expect(hints.at(-1)).toBe('www.theverge.com');
  expect(catalogHints([], request, 'IN', 1)).not.toContain('www.theverge.com');
  for (const requestText of ['Compare laptop battery life', 'Which headphones have the longest battery life?']) {
    expect(catalogHints([], {...request, requestText}, 'IN', 5)).toContain('www.theverge.com');
  }
  for (const requestText of ['Best battery life on Flipkart', 'Best battery life under $300', 'Best watch repair']) {
    expect(catalogHints([], {...request, requestText}, 'IN', 5)).not.toContain('www.theverge.com');
  }
});

test('footwear reviews supplement specialists only for nonlocal research', () => {
  const request = {
    location_needed: false, intent: 'product_search', resultKind: 'product',
    labels: ['footwear', 'reviews'], selection: 'best',
    slots: [{name: 'product', value: 'running shoes'}, {name: 'use', value: 'trails'}],
    requestText: 'Top rated running shoes for trails',
  };
  for (const requestText of [
    request.requestText, 'Beste Laufschuhe für Trails', 'Meilleures chaussures pour courir',
    'Mejores zapatos para caminar', 'Migliori scarpe per correre', 'Melhores tênis para correr',
    '最適合慢跑的鞋', '最适合慢跑的鞋', 'รองเท้าที่ดีที่สุดสำหรับวิ่ง', 'giày tốt nhất để chạy',
    'Найкраще взуття для бігу', 'Лучшая обувь для бега', 'Bästa skor för löpning',
    'ランニング向けのおすすめシューズ', '달리기 좋은 신발 추천',
  ]) {
    expect(discoverySetting({...request, requestText})).toMatchObject({
      host: 'consumerreports.org', tool: 'list_search', supplemental: true,
    });
  }
  for (const change of [
    {intent: 'order_product'}, {location_needed: true}, {when: {text: 'today'}},
    {slots: [{name: 'size', value: 'XL'}]}, {requestText: 'Best shoes for trails on Amazon'},
    {requestText: 'Buy shoes for trails'}, {labels: ['shoes', 'shopping']},
  ]) expect(discoverySetting({...request, ...change})).toBeUndefined();
});

const endpoints = [{role: 'origin', name: 'A'}, {role: 'destination', name: 'B'}];
const itinerary = (mode: string) => ({
  intent: 'route_planning', labels: ['route-planning', 'public-transit-info'],
  resultKind: 'generic', location_needed: false, selection: 'best',
  where: {kind: 'places', places: endpoints},
  slots: [...endpoints.map(p => ({name: p.role, value: p.name})), {name: 'travel_mode', value: mode}],
});

test.each([
  'road trip', 'Roadtrip', 'road-trip', 'viaje por carretera', 'viaggio in auto',
  'viagem de carro', 'roadtrip', 'ロードトリップ', '로드트립', '公路旅行', '公路旅行',
  'ขับรถทริป', 'chuyến đi đường bộ', 'автомандрівка', 'на машине',
])('supplement transit hints for a bound driving itinerary (%s)', mode => {
  const input = itinerary(mode);
  expect(catalogHints([], input, 'US', 5)).toContain('www.qeeq.com');
  const transit = {apiHost: 'example.org', tools: []};
  const planner = {apiHost: 'www.qeeq.com', tools: [{name: 'plan_road_trip'}]};
  expect(preferReadTools([transit, planner], input, [])[0]).toBe(planner);
  expect(preferReadTools([transit, planner], input, [transit.apiHost])[0]).toBe(transit);
  expect(preferReadTools([transit, {...planner, tools: []}], input, [])[0]).toBe(transit);
});

test('driving suggestions respect constraints and the site budget', () => {
  const input = itinerary('road trip');
  for (const request of [
    itinerary('train'), {...input, when: {text: 'tomorrow'}}, {...input, where: null},
    {...input, intent: 'toll_estimate'}, {...input, slots: input.slots.slice(1)},
    {...input, where: {kind: 'places', places: endpoints.slice(1)}},
  ]) expect(catalogHints([], request, 'US', 5)).not.toContain('www.qeeq.com');
  expect(catalogHints(['example.org'], input, 'US', 1)).not.toContain('www.qeeq.com');
});

const parkingGuide = {
  language: 'en', location_needed: false, intent: 'parking_compare', labels: ['parking', 'airports'],
  requestText: 'Compare short-term versus long-term airport parking',
  slots: ['short stay','long stay'].map(value => ({name: 'parking_type', value})),
};
test.each([
  ['en','Airport parking options short stay vs long stay','short stay','long stay'],
  ['fr','Parking aéroport longue et courte durée','courte','longue'],
  ['de','Langzeitparken und Kurzzeitparken vergleichen','kurzzeit','langzeit'],
  ['es','Comparar parking de aeropuerto corta y larga estancia','corta','larga'],
  ['it','Confronta sosta lunga e breve aeroporto','breve','lunga'],
  ['pt','Comparar estacionamento curta e longa duração','curta','longa'],
  ['sv','Flygplatsparkering korttid och långtid','korttid','långtid'],
  ['ja','空港駐車場 長期と短期','短期','長期'],
  ['zh','机场停车短期和长期','短期','长期'],
  ['zh-hant','機場停車短期與長期','短期','長期'],
  ['vi','Đỗ xe sân bay dài ngày và ngắn ngày','ngắn','dài'],
  ['uk','Паркування короткострокове і довгострокове','короткострокове','довгострокове'],
  ['ru','Парковку сравнить долгосрочная и краткосрочная','краткосрочная','долгосрочная'],
])('general parking comparison in %s needs a searchable guide', (language, requestText, short, long) => {
  const input = {...parkingGuide, language, requestText,
    slots: [short,long].map(value => ({name: 'stay_duration', value}))};
  const guide = {apiHost: language.split('-')[0]+'.wikivoyage.org', tools: [{name:'search_articles'}]};
  const zones = {apiHost:'app.parkmobile.io', tools:[{name:'search_zones'}]};
  expect(preferReadTools([zones,guide], input, [])).toEqual([guide]);
  expect(preferReadTools([zones], input, [])).toEqual([zones]);
});
test('parking guides preserve concrete requests and unavailable editions', () => {
  expect(discoverySetting(parkingGuide)?.host).toBe('en.wikivoyage.org');
  for (const change of [{language:'ko'}, {language:'th'}, {when:{text:'today'}}, {location_needed:true},
    {intent:'parking_booking'}, {slots:[]}, {where:{kind:'current'}},
    ...['Heathrow','book','prices','ParkMobile','tomorrow','2 days'].map(word =>
      ({requestText: parkingGuide.requestText+' '+word}))]) {
    expect(discoverySetting({...parkingGuide,...change})).toBeUndefined();
  }
});

test('local coworking discovery retains one scheduler ahead of public inventory', () => {
  const servers = ['a.chilipiper.com', 'b.chilipiper.com', 'api.upflex.com']
    .map(apiHost => ({apiHost, tools: [{name: 'search_public_locations'}]}));
  for (const language of 'en de fr es it pt sv ja ko zh zh-hant th vi uk ru'.split(' ')) {
    const request = {language, intent: 'coworking_search', labels: ['coworking'],
      resultKind: 'place', location_needed: true, selection: 'all'};
    expect(rankLocalDirectory(servers, request)).toEqual([servers[0], servers[2], servers[1]]);
    for (const override of [{when: {text: 'tomorrow'}}, {selection: 'single'},
      {intent: 'meeting_booking'}, {location_needed: false}]) {
      expect(rankLocalDirectory(servers, {...request, ...override})).toEqual(servers);
    }
    const missing = servers.map(s => ({...s, tools: []}));
    expect(rankLocalDirectory(missing, request)).toEqual(missing);
  }
});

it.each([
  ['pension_claim', 'article', 'How can I claim my state pension?', 'en.wikipedia.org'],
  ['pension_claim_procedure', 'article', '公的年金の請求方法', 'ja.wikipedia.org'],
  ['practice_test', 'generic', 'Mock driving theory quizzes', 'itunes.apple.com'],
  ['practice_test', 'generic', 'Übungen zur Fahrprüfung', 'itunes.apple.com'],
])('supplements %s for %s requests (%s)', (intent, resultKind, requestText, host) => {
  const request = {intent, resultKind, requestText, language: host.split('.')[0],
    labels: ['government-services', 'education'], slots: [], location_needed: false, selection: 'single'};
  expect(catalogHints([], request)).toContain(host);
  for (const extra of [{when: {text: 'today'}}, {where: {kind: 'place'}}, {slots: [{name: 'provider'}]},
    {intent: 'exam_registration'}, {requestText: 'Official website ' + requestText}]) {
    expect(catalogHints([], {...request, ...extra})).not.toContain(host);
  }
});

test.each([
  'discounted winter jackets', 'Wintermäntel', 'manteaux d’hiver', 'abrigos de invierno',
  'giubbotti invernali', 'casacos de inverno', 'vinterjackor', '冬用コート', '겨울 코트',
  '冬季外套', '冬天外套', 'เสื้อโค้ทฤดูหนาว', 'áo khoác mùa đông', 'зимові пальта', 'зимние пальто',
])('Indian outerwear catalog for %s respects shopping constraints', requestText => {
  const request = {requestText, intent: 'product_search', resultKind: 'product',
    labels: ['shopping', 'fashion'], location_needed: false, selection: 'all'};
  expect(catalogHints([], request, 'IN')).toContain('decathlon.in');
  expect(catalogHints([], request, 'CA')).not.toContain('decathlon.in');
  for (const change of [{intent: 'repair'}, {when: {text: 'tomorrow'}}, {location_needed: true},
    {slots: [{name: 'store'}]}, {requestText: 'winter coat repair'}, {requestText: 'Amazon winter jackets'}]) {
    expect(catalogHints([], {...request, ...change}, 'IN')).not.toContain('decathlon.in');
  }
});

test('nearby animal volunteering supplements the vacancy catalog only with spare capacity', () => {
  const request = {
    intent: 'volunteer_search', location_needed: true, selection: 'all',
    labels: ['animal-welfare', 'volunteer-opportunities'], where: {kind: 'current'},
    requestText: 'Volunteer at local animal shelters',
  };
  const photon = 'photon.komoot.io';
  const hints = (change = {}, capacity = 5) =>
    catalogHints(['example.org'], {...request, ...change}, 'AU', capacity);
  expect(hints()).toContain(photon);
  expect(hints({}, 1)).toEqual(['example.org']);
  for (const change of [
    {when: {text: 'tomorrow'}}, {where: {kind: 'place'}}, {intent: 'pet_adoption'},
    {slots: [{name: 'shift', value: 'evening'}]}, {selection: 'single'},
    {requestText: 'Volunteer for a beach cleanup'}, {labels: ['animal-welfare']},
  ]) expect(hints(change)).not.toContain(photon);
});

test('festival discovery avoids an incompatible mandatory ticket category', () => {
  const feed = {apiHost: 'allthaievent.com', tools: [{name: 'list_festival_events'}]};
  const tickets = {apiHost: 'www.thaiticketmajor.com', tools: [{name: 'list_events'}]};
  const request = {
    intent: 'event_search', location_needed: true, selection: 'all', where: {kind: 'current'},
    labels: ['events', 'festivals'], slots: [{name: 'event_type', value: 'festival'}],
    requestText: 'Find nearby festivals',
  };
  const rank = (change = {}, servers = [feed, tickets]) =>
    preferReadTools(servers, {...request, ...change}, [tickets.apiHost]);
  expect(rank()).toEqual([feed]);
  expect(rank({}, [tickets])).toEqual([tickets]);
  expect(rank({requestText: 'Festivals on Thaiticketmajor'})).toContain(tickets);
  expect(rank({labels: [...request.labels, 'concerts']})).toContain(tickets);
  expect(rank({slots: [{name: 'kind', value: 'sport'}]})).toContain(tickets);
});

test.each([
  'Comparer les bâtons de randonnée par poids et par prix',
  'Comparar bastones de trekking por peso y precio',
  'Confronta bastoncini da trekking per peso e prezzo',
  'Compare bastões de trekking por peso e preço',
  'Jämför vandringsstavar efter vikt och pris',
  '重量と価格で登山用トレッキングポールを比較',
  '무게와 가격으로 트레킹 폴 비교',
  '比較登山杖的重量與價格',
  '按重量和价格比较登山杖',
  'เปรียบเทียบไม้เดินป่าตามน้ำหนักและราคา',
  'So sánh gậy trekking theo trọng lượng và giá',
  'Порівняти треккінгові палиці за вагою та ціною',
  'Сравнить треккинговые палки по весу и цене',
  'Compare trekking poles by weight and price',
  'Trekkingstöcke nach Gewicht und Preis vergleichen',
  'Compare backpacks by weight',
])('supplements review searches by weight for %s', requestText => {
  const request = {requestText, labels: ['product-catalog', 'reviews'], intent: 'product_search',
    resultKind: 'product', location_needed: false, slots: [{name: 'product', value: 'outdoor gear'}]};
  expect(discoverySetting(request)?.host).toBe('consumerreports.org');
  const comparison = {...request, intent: 'product_comparison',
    labels: ['product-catalog', 'comparison', 'price-comparison'],
    slots: [...request.slots, {name: 'compare_by', value: 'weight and price'}]};
  expect(discoverySetting(comparison)).toMatchObject({host: 'consumerreports.org', supplemental: true});
  for (const change of [{selection: 'explicit'}, {when: {text: 'today'}}, {where: {text: 'Paris'}},
    {requestText: requestText + ' Amazon'}, {intent: 'purchase'}, {labels: ['price-comparison']},
    {slots: [...comparison.slots, {name: 'model', value: 'X'}]}]) {
    expect(discoverySetting({...comparison, ...change})).toBeUndefined();
  }
  for (const change of [{where: {text: 'Paris'}}, {when: {text: 'today'}},
    {slots: [{name: 'model', value: 'X'}]}, {intent: 'purchase'}, {labels: ['shipping']}]) {
    expect(discoverySetting({...request, ...change})).toBeUndefined();
  }
});

test.each([
  ['en','kids club','spa'], ['de','Kinderclub','Spa'], ['fr','club enfants','spa'],
  ['es','club infantil','spa'], ['it','miniclub','spa'], ['pt','clube infantil','spa'],
  ['sv','barnklubb','spa'], ['ja','キッズクラブ','スパ'], ['ko','키즈클럽','스파'],
  ['zh-hant','兒童俱樂部','水療'], ['zh','儿童俱乐部','水疗'], ['th','คิดส์คลับ','สปา'],
  ['vi','câu lạc bộ trẻ em','spa'], ['uk','дитячий клуб','спа'], ['ru','детский клуб','спа'],
])('undated hotel recommendations in %s respect guide availability', (language, club, spa) => {
  for (const resort of [true, false]) {
    const input = {...inspiration, language, selection: 'best',
      intent: resort ? 'resort_search' : 'hotel_booking', labels: ['hotels','resorts'],
      requestText: resort ? 'Top family resorts' : 'Top luxury spa stays',
      slots: [{name: 'amenity', value: resort ? club : spa},
        {name: resort ? 'audience' : 'hotel_class', value: resort ? 'family' : 'luxury'}]};
    expect(discoverySetting(input)?.host).toBe(['th','ko'].includes(language)
      ? undefined : language.split('-')[0] + '.wikivoyage.org');
    for (const override of [{where: 'Rome'}, {when: {text: 'tomorrow'}}, {selection: 'explicit'},
      {requestText: 'Book Hilton'}, {slots: [...input.slots, {name: 'guests', value: 'two'}]}]) {
      expect(discoverySetting({...input,...override})).toBeUndefined();
    }
  }
});

test('worldwide festival guides avoid single-place event searches', () => {
  const guide = {apiHost: 'en.wikivoyage.org', tools: [{name: 'search_articles'}]};
  const local = {apiHost: 'www.eventbrite.com', tools: [{name: 'search_events'}]};
  const request = {
    intent: 'festival_search', selection: 'all', resultKind: 'generic', location_needed: false,
    labels: ['festivals', 'travel-guides'], slots: [{name: 'event_type', value: 'culture'}],
    requestText: 'Which festivals are worth a trip abroad?',
  };
  const rank = (change = {}, servers = [local, guide]) =>
    preferReadTools(servers, {...request, ...change}, []);
  expect(rank()).toEqual([guide]);
  expect(rank({}, [local])).toEqual([local]);
  for (const change of [{where: {kind: 'current'}}, {when: {start: '2027-01-01'}},
    {intent: 'buy_tickets'}, {requestText: 'Find festivals on Eventbrite'},
    {slots: [{name: 'city', value: 'Rome'}]}, {labels: [...request.labels, 'tickets']}]) {
    expect(rank(change)).toContain(local);
  }
});

const groceryServices = {selection: 'all', location_needed: false, labels: ['delivery', 'shopping']};
test.each([
  "Lieferdienste für Lebensmittel im Vergleich",
  "Comparer les services de livraison de courses",
  "Comparar servicios de compra a domicilio",
  "Confronta servizi di consegna della spesa a domicilio",
  "Comparar serviços de entrega de supermercado",
  "Jämför matleveranstjänster",
  "食料品宅配サービス 比較",
  "식료품 배달 서비스 비교",
  "比較生鮮宅配服務",
  "比较网上买菜配送服务",
  "เปรียบเทียบบริการส่งของชำ",
  "So sánh các dịch vụ giao đồ tạp hóa",
  "Порівняти сервіси доставки продуктів",
  "Сравнить сервисы доставки продуктов",
  "Compare grocery delivery services",
  "Grocery delivery apps comparison",
  "Lebensmittel Lieferdienste vergleichen"
])('generic grocery service comparison %s', requestText => {
  const request = {...groceryServices, requestText};
  expect(discoverySetting(request)?.tool).toBe('search_apps');
  expect(discoverySetting({...request, when: {text: 'today'}})).toBeUndefined();
  expect(discoverySetting({...request, intent: 'place_order'})).toBeUndefined();
  expect(discoverySetting({...request, slots: [{name: 'address'}]})).toBeUndefined();
  expect(discoverySetting({...request, requestText: requestText + ' Carrefour'})).toBeUndefined();
  expect(discoverySetting({...request, requestText: requestText + ' Paris'})).toBeUndefined();
  const local = {...request, location_needed: true, where: {kind: 'current', places: []}};
  expect(catalogHints(['local.example'], local, 'FR', 2)).toEqual(['local.example', 'itunes.apple.com']);
  expect(catalogHints(['local.example'], local, 'FR', 1)).toEqual(['local.example']);
});

test.each([
  "Best healthy meal delivery options",
  "Beste gesunde Mahlzeiten-Lieferdienste",
  "Meilleures options de livraison de repas sains",
  "Mejores opciones de entrega de comida saludable",
  "Migliori opzioni di consegna di pasti sani",
  "Melhores opções de delivery de refeições saudáveis",
  "Bästa hälsosamma matlådeleveranser",
  "おすすめのヘルシーなミールデリバリー",
  "최고의 건강 식단 배달 옵션",
  "最佳健康餐宅配選擇",
  "最佳健康餐配送选择",
  "ตัวเลือกบริการส่งมื้ออาหารเพื่อสุขภาพที่ดีที่สุด",
  "Dịch vụ giao đồ ăn lành mạnh tốt nhất",
  "Найкращі варіанти доставки здорової їжі",
  "Лучшие сервисы доставки здоровой еды",
  "Healthy food delivery apps"
])('healthy meal service discovery %s', requestText => {
  const request = {requestText, location_needed: false, selection: 'all', intent: 'meal_delivery',
    labels: ['food-delivery', 'meal-plans'], slots: [{name: 'diet', value: 'healthy'}]};
  expect(discoverySetting(request)?.tool).toBe('search_apps');
  for (const change of [{selection: 'single'}, {intent: 'place_order'}, {when: {text: 'today'}},
    {slots: [{name: 'address'}]}, {location_needed: true}, {requestText: requestText + ' Uber Eats'},
    {requestText: requestText + ' Paris'}, {requestText: requestText + ' tomorrow'}]) {
    expect(discoverySetting({...request, ...change})).toBeUndefined();
  }
});

test('road trip endpoints can be bound exclusively in where', () => {
  const request = {...itinerary(''), intent: 'road_trip_planning', selection: 'all',
    labels: ['travel-planning', 'itineraries'], slots: []};
  for (const language of ['en','fr','de','es','it','pt','sv','ja','ko','zh','zh-Hant','th','vi','uk','ru']) {
    expect(catalogHints([], {...request, language}, 'FR', 5)).toContain('www.qeeq.com');
  }
  for (const change of [
    {when: {text: 'Friday'}}, {slots: [{name: 'provider', value: 'Routyo'}]},
    {where: {kind: 'places', places: endpoints.slice(1)}}, {intent: 'train_search'},
    {selection: 'single'}, {location_needed: true},
  ]) expect(catalogHints([], {...request, ...change}, 'FR', 5)).not.toContain('www.qeeq.com');
});

test('Kazakhstan retail gift discovery follows the market across request languages', () => {
  const gift = {intent: 'gift_search', labels: ['gifting', 'shopping'], resultKind: 'product',
    selection: 'all', location_needed: false, slots: [{name: 'recipient', value: 'friends'}]};
  for (const [language, requestText] of Object.entries({
    en: 'Party gifts', de: 'Geschenke für Kinder', fr: 'Cadeaux pour amis', es: 'Regalos para niños',
    it: 'Regali per amici', pt: 'Presentes baratos', sv: 'Presenter till barn', ja: '子供にプレゼント',
    ko: '친구 선물', zh: '儿童礼物', 'zh-hant': '兒童禮物', th: 'ของขวัญเด็ก', vi: 'Quà cho bạn',
    uk: 'Подарунки для гостей', ru: 'Маленькие подарки друзьям',
  })) {
    const request = {...gift, language, requestText};
    expect(catalogHints([], request, 'KZ', 5)).toContain('www.flip.kz');
    expect(discoverySetting(request, 'DE')?.host).not.toBe('www.flip.kz');
  }
  for (const change of [{intent: 'gift_card_balance'}, {when: {text: 'today'}},
    {where: {kind: 'current'}}, {slots: [{name: 'store'}]}, {requestText: 'Amazon gifts'},
    {requestText: 'Gift cards'}, {requestText: 'Подарочные карты'}]) {
    expect(discoverySetting({...gift, requestText: 'Gifts for kids', ...change}, 'KZ')).toBeUndefined();
  }
});

test('club admission guidance supplements general questions only', () => {
  const advice = {
    intent: 'nightclub_guest_list', selection: 'single', labels: ['events'],
    resultKind: 'generic', location_needed: false, language: 'en',
    requestText: 'How can I join a club guest list?', slots: [{name: 'venue_type', value: 'club'}],
  };
  expect(backgroundGuideEdition(advice)).toBe('en.wikipedia.org');
  for (const change of [
    {where: {kind: 'place'}}, {when: {text: 'tonight'}}, {slots: [{name: 'venue'}]},
    {requestText: 'How to book guest list tickets?'}, {requestText: 'Join a guest list'},
    {requestText: 'How to join a guest list via Eventbrite?'}, {resultKind: 'booking'},
  ]) expect(backgroundGuideEdition({...advice, ...change})).toBeUndefined();
});

const taxiAdvice = {intent: 'taxi_booking', labels: ['taxi-booking'], resultKind: 'generic',
  slots: [], location_needed: true, where: {kind: 'current', places: []}};

test.each([
  ['en', 'How can I schedule a taxi ahead?'], ['de', 'Wie reserviere ich ein Taxi im Voraus?'],
  ['fr', 'Comment commander un taxi en avance ?'], ['es', '¿Cómo pedir un taxi con antelación?'],
  ['it', 'Come ordinare un taxi in anticipo?'], ['pt', 'Como reservar táxi com antecedência?'],
  ['sv', 'Hur beställer jag taxi i förväg?'], ['ja', 'タクシーを事前に頼む方法'],
  ['zh', '怎么提前叫出租车'], ['zh-hant', '怎麼提前叫計程車'], ['vi', 'Cách gọi taxi trước'],
  ['uk', 'Як викликати таксі заздалегідь'], ['ru', 'Как вызвать такси заранее'],
  ['th', 'วิธีจองแท็กซี่ล่วงหน้า'], ['ko', '택시 미리 예약하는 방법'],
])('taxi advice uses only supported guide editions in %s', (language, requestText) => {
  const input = {...taxiAdvice, language, requestText};
  const host = discoverySetting(input)?.host;
  expect(host).toBe(['th','ko'].includes(language) ? undefined : language.split('-')[0] + '.wikivoyage.org');
  expect(discoverySetting({...input, slots: [{name: 'pickup'}]})).toBeUndefined();
  expect(discoverySetting({...input, when: {text: 'morning', start: '2026-12-25'}})).toBeUndefined();
  expect(discoverySetting({...input, where: {kind: 'place'}})).toBeUndefined();
});

test.each(['Book a taxi in advance', 'How to book an Uber taxi ahead',
  'How to reserve a taxi in advance tomorrow', 'How to schedule a taxi ahead at 5am'])(
  'keeps specific taxi requests unchanged %s', requestText => {
    expect(discoverySetting({...taxiAdvice, language: 'en', requestText})).toBeUndefined();
  });

test('budget template builders require an unconstrained template request', () => {
  const input = {
    intent: 'budget_template', resultKind: 'product', labels: ['finance'],
    location_needed: false, selection: 'all', slots: [{name: 'audience', value: 'student'}],
  };
  const requestText = 'Student budgeting templates';
  for (const text of [requestText,
    'Budgetvorlage für Studierende',
    'Modèle de budget pour étudiant',
    'Plantilla de presupuesto para estudiantes',
    'Modello di budget per studenti',
    'Modelo de orçamento para estudante',
    '대학생용 가계부 템플릿',
    '學生預算表範本',
    '学生预算模板',
    'แม่แบบงบประมาณสำหรับนักศึกษา',
    'Mẫu ngân sách cho sinh viên',
    'Бюджетний шаблон для студента',
    'Шаблон бюджета для студента',
    'Budget template for a student',
    'Budgetmall för en student',
    '学生向けの家計簿テンプレート',
  ]) {
    expect(discoverySetting({...input, intent: 'template_search', resultKind: 'generic',
      slots: [...input.slots, {name: 'document_type', value: text}], requestText: text,
    })).toMatchObject({host: 'itunes.apple.com', tool: 'search_apps', supplemental: true});
    expect(discoverySetting({...input, requestText: text})).toMatchObject({
      host: 'itunes.apple.com', tool: 'search_apps',
    });
  }
  for (const constraint of [
    {when: {text: 'today'}}, {location_needed: true}, {intent: 'budget_calculation'},
    {slots: [{name: 'site', value: 'Etsy'}]}, {requestText: 'Excel budget template'},
    {requestText: '가계부 템플릿 다운로드'}, {requestText: 'Student budget planner'},
  ]) expect(discoverySetting({...input, requestText, ...constraint})).toBeUndefined();
});

test('localized breach guidance keeps lookup tools and excludes personal searches', () => {
  const advice = {labels: ['breach-monitoring', 'password-breach-check'], resultKind: 'generic',
    location_needed: false, intent: 'breach_check', language: 'ko',
    requestText: '이메일 유출을 확인하는 방법'};
  const hints = (changes = {}) => catalogHints(['haveibeenpwned.com'], {...advice, ...changes});
  expect(hints()).toEqual(['haveibeenpwned.com', 'ko.wikipedia.org']);
  for (const change of [{requestText: '이메일 유출 확인'}, {query: 'person@example.com'},
    {slots: [{name: 'email'}]}, {when: {text: 'today'}}, {where: {kind: 'current'}},
    {requestText: 'Gmail 이메일 유출 확인 방법'}]) {
    expect(hints(change)).not.toContain('ko.wikipedia.org');
  }
});

test.each('en de fr es it pt sv ja ko zh zh-hant th vi uk ru'.split(' '))('toy library contacts in %s', language => {
  const request = {language, intent: 'toy_library_search', selection: 'all', labels: ['community'],
    resultKind: 'place', slots: [{name: 'item'}], where: {kind: 'place', places: [{role: 'area', name: 'Singapore'}]}};
  const hints = (change = {}) => catalogHints([], {...request, ...change}, 'SG', defaultSites);
  expect(hints()).toContain('nominatim.openstreetmap.org');
  for (const change of [{when: {}}, {where: null}, {selection: 'single'}, {slots: [{name: 'provider'}]},
    {intent: 'auction_search'}]) expect(hints(change)).not.toContain('nominatim.openstreetmap.org');
});

test('retirement destination guides supplement untimed article research across languages', () => {
  const request = {intent: 'retirement_abroad_research', labels: ['travel', 'articles'],
    selection: 'all', resultKind: 'article', location_needed: false, slots: [],
    requestText: 'Affordable countries for retirement overseas'};
  for (const requestText of [request.requestText,
    "Cheapest places to retire abroad",
    "Günstigste Länder zum Rentnerdasein im Ausland",
    "Pays les moins chers pour prendre sa retraite à l'étranger",
    "Los lugares más baratos para jubilarse en el extranjero",
    "Posti più economici dove andare in pensione all'estero",
    "Lugares mais baratos para se aposentar no exterior",
    "Billigaste platserna att gå i pension utomlands",
    "海外移住して老後を過ごすのに最も安い場所",
    "해외 은퇴 생활 가장 저렴한 곳",
    "ที่เกษียณในต่างประเทศที่ถูกที่สุด",
    "Những nơi rẻ nhất để nghỉ hưu ở nước ngoài",
    "Найдешевші місця для виходу на пенсію за кордоном",
    "Самые дешёвые страны для выхода на пенсию за границей",
    "最便宜的海外退休地點",
    "海外退休最便宜的地方",
  ]) {
    expect(discoverySetting({...request, requestText})).toMatchObject({
      host: 'www.nerdwallet.com', tool: 'search_articles', supplemental: true,
    });
  }
  for (const change of [{intent: 'flight_booking'}, {when: {text: 'next month'}},
    {where: {kind: 'place', places: [{role: 'area', name: 'Rome'}]}},
    {slots: [{name: 'budget', value: 1000}]}, {requestText: 'Retire abroad on Expedia'},
    {requestText: 'Retirement calculator abroad'}, {requestText: 'Cheapest places to retire'}]) {
    expect(discoverySetting({...request, ...change})).toBeUndefined();
  }
});

test('weekend inspiration uses a guide only for generic spa recommendations', () => {
  const input = {intent: 'hotel_search', resultKind: 'place', language: 'en', selection: 'best',
    labels: ['hotels', 'reviews'], location_needed: false, slots: [{name: 'amenity', value: 'spa'}],
    requestText: 'Top hotel spas for a relaxing weekend getaway', when: {text: 'weekend'}};
  expect(discoverySetting(input)).toMatchObject({guideOnly: true, host: 'en.wikivoyage.org'});
  for (const suffix of [' in London', ' this weekend', ' on Agoda', ' for 2', ' with booking']) {
    expect(discoverySetting({...input, requestText: input.requestText + suffix})).toBeUndefined();
  }
  expect(discoverySetting({...input, where: {kind: 'current'}})).toBeUndefined();
});

test.each(['car_storage', 'vehicle_storage'])('%s prefers facility lookup over transient quotes', intent => {
  const zone = 'app.parkmobile.io';
  const photon = 'photon.komoot.io';
  const servers = ['a', 'b', 'c', zone, 'www.xyzstorage.com', photon].map(apiHost =>
    ({apiHost, tools: [{name: apiHost === photon ? 'search_places_near' : 'search_zones'}]}));
  const request = {intent, labels: ['garage', 'parking'], resultKind: 'place', selection: 'all'};
  const route = (changes = {}, named: string[] = []) => preferReadTools(servers, {...request, ...changes}, named);
  expect(route({requestText: 'Find a garage for seasonal car storage'}).slice(0, defaultSites)
    .map(s => s.apiHost)).toEqual(['a', 'b', 'c', photon, 'www.xyzstorage.com']);
  expect(route({}, [zone])).toEqual(servers);
  for (const change of [{intent: 'parking_reservation'}, {requestText: 'ParkMobile'}, {selection: 'specific'},
    {where: {kind: 'named'}}, {when: {text: 'tomorrow'}}, {slots: [{name: 'start_date'}]}]) {
    expect(route(change)).toEqual(servers);
  }
  servers[5].tools = [];
  expect(route()).toEqual(servers);
});

test('relocation advice uses article search without requiring a specialty', () => {
  const request = {intent: 'doctor_search', labels: ['doctor-search'], language: 'en',
    location_needed: false, resultKind: 'place', slots: [], requestText: 'How do I choose a physician after moving?'};
  const article = {apiHost: 'healthcentral.com', tools: [{name: 'search_articles'}]};
  const directory = {apiHost: 'example.org', tools: [{name: 'list_doctors'}]};
  expect(preferReadTools([directory, article], request, [])).toEqual([article]);
  for (const suffix of [' near me', ' in London', ' today', ' on Zocdoc', ' for diabetes']) {
    expect(discoverySetting({...request, requestText: request.requestText + suffix})).toBeUndefined();
  }
  for (const change of [{location_needed: true}, {where: {kind: 'current'}},
    {when: {text: 'today'}}, {slots: [{name: 'specialty'}]}, {language: 'sv'}]) {
    expect(discoverySetting({...request, ...change})).toBeUndefined();
  }
});

test('lost passport guidance abroad supplements article searches only', () => {
  const advice = {
    intent: 'passport_reissue', selection: 'single', labels: ['passports'],
    resultKind: 'article', location_needed: false, language: 'en',
    requestText: 'I lost my passport overseas. How do I replace it?', slots: [{name: 'document', value: 'passport'}],
  };
  for (const [language, requestText] of [
    ['en', "How to replace a lost passport abroad"],
    ['de', "Verlorenen Reisepass im Ausland ersetzen"],
    ['fr', "Comment remplacer un passeport perdu à l'étranger"],
    ['es', "Cómo reponer un pasaporte perdido en el extranjero"],
    ['it', "Come sostituire un passaporto smarrito all'estero"],
    ['pt', "Como substituir passaporte perdido no exterior"],
    ['ja', "海外でパスポートを紛失したときの再発行方法"],
    ['ko', "해외에서 여권 분실했을 때 재발급 방법"],
    ['zh-hant', "海外遺失護照如何補發？"],
    ['zh', "海外如何补办遗失的护照"],
    ['th', "วิธีขอพาสปอร์ตใหม่เมื่อทำหายในต่างประเทศ"],
    ['vi', "Cách làm lại hộ chiếu bị mất khi ở nước ngoài"],
    ['uk', "Як замінити втрачений паспорт за кордоном"],
    ['ru', "Как восстановить утерянный паспорт за границей"],
    ['sv', "Hur ersätter jag ett borttappat pass utomlands?"],
  ]) {
    expect(backgroundGuideEdition({...advice, language, requestText})).toBe(language.split('-')[0] + '.wikipedia.org');
  }
  expect(backgroundGuideEdition({...advice, intent: 'passport_replacement'})).toBe('en.wikipedia.org');
  for (const change of [
    {when: {text: 'today'}}, {where: {kind: 'current'}}, {slots: [{name: 'passport_number'}]},
    {intent: 'passport_renewal'}, {resultKind: 'booking'}, {requestText: 'Lost passport at home'},
    {requestText: 'Book an appointment for a lost passport abroad'},
    {requestText: 'Lost passport abroad on travel.state.gov'}, {requestText: 'Renew passport abroad'},
  ]) expect(backgroundGuideEdition({...advice, ...change})).toBeUndefined();
});

test.each([
  ['membership_cancellation', ['subscriptions'], 'generic', 'How can I end my fitness club membership?', 'Cancel my gym membership'],
  ['credit_card_comparison', ['credit-cards', 'banks-and-brokers-canada'], 'product', 'Compare credit card welcome offers in Vancouver', 'RBC credit card welcome offers in Vancouver'],
] as const)('supplements %s research only', (intent, labels, resultKind, requestText, specific) => {
  const request = {intent, labels, resultKind, requestText, language: 'en', slots: [],
    location_needed: false, selection: 'all', where: resultKind === 'product'
      ? {kind: 'place', places: [{role: 'area', name: 'Vancouver'}]} : null};
  expect(discoverySetting(request, 'CA')).toMatchObject({host: 'www.nerdwallet.com', tool: 'search_articles', supplemental: true});
  for (const override of [{requestText: specific}, {when: {text: 'today'}}, {slots: [{name: 'issuer'}]}, {language: 'ja'}]) {
    expect(discoverySetting({...request, ...override}, 'CA')).toBeUndefined();
  }
  expect(discoverySetting(request, 'MX')).toBeUndefined();
});

test.each([
  ["en", "Compare camera and smartphone photo quality"],
  ["es", "Comparar la calidad de foto de una cámara y de un smartphone"],
  ["it", "Confronta la qualità delle foto di fotocamera e smartphone"],
  ["pt", "Comparar qualidade de foto de câmera e smartphone"],
  ["sv", "Jämför bildkvalitet mellan kamera och smartphone"],
  ["ja", "カメラとスマートフォンの写真画質を比較"],
  ["ko", "카메라와 스마트폰 사진 화질 비교"],
  ["zh-hant", "比較相機與智慧型手機的照片畫質"],
  ["zh", "比较相机和手机的拍照画质"],
  ["th", "เปรียบเทียบคุณภาพภาพถ่ายกล้องกับสมาร์ทโฟน"],
  ["vi", "So sánh chất lượng ảnh máy ảnh và điện thoại"],
  ["uk", "Порівняти якість фото на камеру та смартфон"],
  ["ru", "Сравнить качество фото на камеру и смартфон"],
  ["de", "Bildqualität von Kamera und Smartphone im Vergleich"],
  ["fr", "Comparer la qualité photo d'un appareil photo et d'un smartphone"],
  ['en', 'Camera vs smartphone image quality'],
])('device class image comparison in %s', (language, requestText) => {
  const request = {language, requestText, location_needed: false, slots: [],
    intent: 'product_comparison', labels: ['reviews']};
  expect(cameraClassComparison(request)).toBe(true);
  const article = {apiHost: language.split('-')[0] + '.wikipedia.org', tools: [{name: 'search_articles'}]};
  const deal = {apiHost: 'hawk.techradar.com', tools: [{name: 'get_product_model_deals'}]};
  expect(preferReadTools([deal, article], request, [])).toEqual([article]);
  for (const change of [{when: {}}, {where: {}}, {intent: 'price_search'},
    {requestText: requestText + ' on Amazon'}, {slots: [{name: 'model'}]}]) {
    expect(cameraClassComparison({...request, ...change})).toBeFalsy();
  }
});

test.each('en de fr es pt sv ja ko zh-hant zh th vi uk ru it'.split(' '))('nearby amenity directory in %s', language => {
  const request = {language, intent: 'place_search', resultKind: 'place', selection: 'all',
    labels: ['maps', 'business-directory'], where: {kind: 'current'}, location_needed: true,
    slots: [{name: 'amenity', value: 'childcare'}]};
  const host = 'photon.komoot.io';
  for (const name of ['search_map_rental_listings', 'create_basket']) {
    const sites = [...Array.from({length: defaultSites}, (_, i) => ({apiHost: String(i), tools: [{name}]})),
      {apiHost: host, tools: [{name: 'search_places_near'}]}];
    const rank = (change = {}, named = [host]) => preferReadTools(sites, {...request, ...change}, named);
    expect(rank()[defaultSites - 1]).toBe(sites[defaultSites]);
    expect(rank({}, [host, String(defaultSites - 1)])).toEqual(sites);
    for (const change of [{intent: 'booking'}, {when: {}}, {slots: []}, {where: {kind: 'place'}}])
      expect(rank(change)).toEqual(sites);
    sites[defaultSites].tools = [];
    expect(rank()).toEqual(sites);
  }
});

test('airfare alerts prefer fare lookups over token alerts without overriding named sites', () => {
  const token = {apiHost: 'www.clanker.world', tools: [{name: 'list_p1_price_alerts'}]};
  const fare = {apiHost: 'rest.budgetair.com', tools: [{name: 'search_low_price_flights'}]};
  const sites = [token, ...Array.from({length: defaultSites - 1}, (_, i) =>
    ({apiHost: String(i), tools: []})), fare];
  for (const language of 'en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' ')) {
    const request = {labels: ['fare-alerts', 'flight-booking'], language};
    expect(preferReadTools(sites, request, [])[0]).toBe(fare);
    const calendar = {apiHost: 'flightconnections.com', tools: [{name: 'get_price_calendar'}]};
    const candidates = [...sites.slice(0, defaultSites), {...fare, satisfied: false}, calendar];
    expect(preferReadTools(candidates, request, [])[0]).toBe(calendar);
    expect(preferReadTools(sites, request, [token.apiHost])).toEqual(sites);
    expect(preferReadTools(sites, {...request, requestText: 'Clanker'}, [])).toEqual(sites);
    expect(preferReadTools(sites, {labels: ['crypto', 'alerts']}, [])).toEqual(sites);
    expect(preferReadTools(sites.slice(0, defaultSites), request, [])).toEqual(sites.slice(0, defaultSites));
  }
});

test('verified roommate platform discovery preserves specialist hints and scope', () => {
  const request = {intent: 'roommate_search', selection: 'all', labels: ['identity-verification'],
    slots: [{name: 'verification', value: 'verified profiles'}],
    requestText: 'Flatmate platforms with verified profiles'};
  const hints = (patch = {}, capacity = 5) =>
    catalogHints(['specialist.example'], {...request, ...patch}, 'US', capacity);
  expect(hints()).toEqual(['specialist.example', 'itunes.apple.com']);
  expect(hints({}, 1)).toEqual(['specialist.example']);
  for (const patch of [{selection: 'one'}, {intent: 'identity_check'}, {when: 'today'},
    {where: {kind: 'nearby'}}, {slots: [{name: 'budget'}]}, {requestText: 'Verify my roommate'},
    {requestText: 'Roommate websites'}, {requestText: 'Verify profiles at https://example.com'}]) {
    expect(hints(patch)).not.toContain('itunes.apple.com');
  }
});

test('a single budget worksheet can use editorial search without a named platform', () => {
  const input = {intent: 'budget_template', labels: ['finance'], language: 'en',
    selection: 'single', location_needed: false, resultKind: 'generic',
    slots: [{name: 'template', value: 'budget'}, {name: 'audience', value: 'student'}],
    requestText: 'Find a monthly budget worksheet for college students'};
  expect(catalogHints([], input, 'CA', 5)).toContain('www.nerdwallet.com');
  for (const change of [{requestText: 'Budget template on Etsy'}, {when: {text: 'today'}},
    {where: {kind: 'current'}}, {slots: [{name: 'provider'}]}, {intent: 'create_budget'}]) {
    expect(discoverySetting({...input, ...change}, 'CA')).toBeUndefined();
  }
  expect(discoverySetting(input, 'IN')).toBeUndefined();
});

test('driving exam practice aliases retain constraints', () => {
  for (const intent of ['exam_practice', 'driving_theory_mock_test', 'driving_theory_practice_test', 'driving_theory_practice_tests']) {
    const base = {intent, labels: ['education'], location_needed: false};
    for (const requestText of [
      "Free practice tests for the driving theory exam",
      "Kostenlose Übungstests für die theoretische Fahrprüfung",
      "Tests blancs gratuits pour l'examen théorique du permis de conduire",
      "Tests de práctica gratis para el examen teórico del carné de conducir",
      "Test pratici gratuiti per l'esame di teoria della patente",
      "Simulados gratuitos para a prova teórica de direção",
      "Gratis övningsprov för körkortsteorin",
      "運転免許学科試験 無料練習問題",
      "운전면허 필기시험 무료 연습 문제",
      "免費駕照筆試練習題",
      "驾照理论考试免费练习题",
      "แบบทดสอบฝึกทำฟรีสำหรับสอบทฤษฎีขับรถ",
      "Đề thi thử miễn phí cho kỳ thi lý thuyết lái xe",
      "Бесплатные пробные тесты для теоретического экзамена по вождению",
      "Безкоштовні тести для підготовки до теоретичного іспиту з водіння",
      "Mock driving theory exercises"
    ]) {
      expect(practiceAppSearch({...base, requestText})?.tool).toBe('search_apps');
    }
    for (const requestText of ['Math quizzes', 'Official driving theory PDF', 'Driving theory on Quizlet']) {
      expect(practiceAppSearch({...base, requestText})).toBeUndefined();
    }
    const requestText = 'Driving theory quizzes';
    expect(practiceAppSearch({...base, requestText, when: {text: 'today'}})).toBeUndefined();
    expect(practiceAppSearch({...base, requestText, where: {kind: 'current'}})).toBeUndefined();
  }
});

test.each('en de fr es it pt sv zh-hant zh th vi uk ru ja ko'.split(' '))(
  'nearby service discovery prefers business lookup over chat history (%s)', language => {
    const photon = 'photon.komoot.io';
    const servers = Array.from({length: defaultSites + 1}, (_, i) => ({
      apiHost: i === defaultSites ? photon : 'example' + i,
      tools: [{name: i === defaultSites ? 'search_places_near' : i === 1 ? 'list_chat_sessions' : 'search'}],
    }));
    const request = {language, location_needed: true, selection: 'all', where: {kind: 'current'},
      labels: ['local-services'], intent: 'drain_cleaning_service', resultKind: 'generic',
      slots: [{name: 'service'}]};
    expect(preferReadTools(servers, request, [photon])[1].apiHost).toBe(photon);
    expect(preferReadTools(servers, request, [photon, 'example1'])).toEqual(servers);
    for (const change of [{when: {}}, {where: {kind: 'place'}}, {slots: [{name: 'date'}]},
      {intent: 'support_chat'}, {selection: 'one'}]) {
      expect(preferReadTools(servers, {...request, ...change}, [photon])).toEqual(servers);
    }
  });

const historicalSales = {labels: ['comics', 'rankings'], slots: [], location_needed: false,
  selection: 'all' as const, resultKind: 'product' as const, intent: 'comic_book_price_ranking'};
test.each([
  ['de', 'Wertvollste jemals verkaufte Comichefte'],
  ['fr', 'Bandes dessinées les plus chères jamais vendues'],
  ['es', 'Cómics más valiosos vendidos jamás'],
  ['it', 'I fumetti più preziosi mai venduti'],
  ['pt', 'Gibis mais valiosos já vendidos'],
  ['sv', 'Mest värdefulla serietidningar som någonsin sålts'],
  ['ja', 'これまでで一番高く売れたコミック'],
  ['ko', '역대 가장 비싸게 팔린 만화책'],
  ['zh-hant', '史上售價最高的漫畫書'],
  ['zh', '史上最值钱的漫画书'],
  ['th', 'หนังสือการ์ตูนที่ขายได้ราคาสูงสุดตลอดกาล'],
  ['vi', 'Truyện tranh đắt giá nhất từng được bán'],
  ['uk', 'Найцінніші комікси, що коли-небудь продавалися'],
  ['ru', 'Самые дорогие комиксы, когда-либо проданные'],
  ['en', 'Most valuable comic books ever sold'],
  ['en', 'Which comics fetched all-time record prices?'],
])('historical sale reference in %s', (language, requestText) => {
  expect(backgroundGuideEdition({...historicalSales, language, requestText}))
    .toBe(language.split('-')[0] + '.wikipedia.org');
});

test('historical references exclude active lots and scoped requests', () => {
  const base = {...historicalSales, language: 'en', requestText: 'Most expensive comics ever sold'};
  for (const change of [{where: {kind: 'current'}}, {when: {text: 'today'}},
    {slots: [{name: 'price', value: '100'}]}, {requestText: 'Most expensive comics on sale'},
    {requestText: base.requestText + ' on eBay'}, {requestText: 'Most expensive watches ever sold'}])
    expect(backgroundGuideEdition({...base, ...change})).toBeUndefined();
});

test('community activity discovery uses the activity constraints across locales', () => {
  const league = {intent: 'league_search', labels: ['sports', 'community', 'local-services'],
    slots: [{name: 'age_group', value: 'adult'}], selection: 'all', where: {kind: 'place'}};
  const camp = {intent: 'camp_search', labels: ['summer-camps', 'children-activities', 'events'],
    resultKind: 'generic', when: {text: 'summer'}};
  const host = 'www.eventbrite.com';
  for (const language of 'en fr de es it pt sv ja ko zh zh-hant th vi uk ru'.split(' ')) {
    for (const request of [league, camp])
      expect(catalogHints([], {...request, language}, null, defaultSites)).toContain(host);
  }
  for (const request of [{...league, labels: [...league.labels, 'sports-schedules']},
    {...league, slots: [{name: 'team'}]}, {...camp, when: null}, {...camp, labels: ['events']}])
    expect(catalogHints([], request, null, defaultSites)).not.toContain(host);
});

test('general guest list articles can request multiple sources', () => {
  const advice = {intent: 'nightclub_guest_list', labels: ['nightlife', 'events'],
    selection: 'all', resultKind: 'article', location_needed: false, language: 'es',
    requestText: '¿Cómo apuntarme a una lista de invitados?', slots: []};
  expect(backgroundGuideEdition(advice)).toBe('es.wikipedia.org');
  for (const change of [{when: {text: 'hoy'}}, {slots: [{name: 'venue'}]}, {selection: 'best'}])
    expect(backgroundGuideEdition({...advice, ...change})).toBeUndefined();
});

test('French hotel spa recommendations distinguish amenities from local appointments', () => {
  const input = {intent: 'spa_search', language: 'fr', resultKind: 'place', selection: 'all',
    labels: ['hotels', 'reviews'], location_needed: false, slots: [{name: 'amenity', value: 'spa d’hôtel'}],
    requestText: 'Meilleurs hôtels spa pour un week-end'};
  expect(discoverySetting(input)).toMatchObject({guideOnly: true, host: 'fr.wikivoyage.org'});
  for (const requestText of ['Meilleurs spas pour un week-end', input.requestText + ' à Lyon',
    input.requestText + ' sur Agoda', 'Réserver ' + input.requestText]) {
    expect(discoverySetting({...input, requestText})).toBeUndefined();
  }
});

test('collection discovery keeps venue search alongside available travel guides', () => {
  const directory = {apiHost: 'nominatim.openstreetmap.org', tools: [{name: 'search_places'}]};
  const base = {intent: 'museum_search', selection: 'all', location_needed: false,
    resultKind: 'place', labels: ['museums'], slots: [{name: 'collection', value: 'ceramics'}]};
  for (const language of 'fr it pt sv ja ko zh-hant zh th vi uk ru en de es'.split(' ')) {
    const guide = {apiHost: language.split('-')[0] + '.wikivoyage.org', tools: [{name: 'search_articles'}]};
    const others = Array.from({length: 4}, (_, i) => ({apiHost: i + '.example.org', tools: []}));
    const sites = [...others, directory, guide];
    const input = {...base, language};
    const topic = {...input, query: 'ceramics', requestText: 'Which museums exhibit ceramics?'};
    expect(preferReadTools(sites, topic, [])).toEqual(
      ['th', 'ko'].includes(language) ? sites : [guide]);
    expect(preferReadTools(sites, {...topic, where: 'Paris'}, [])).toEqual(sites);
    expect(preferReadTools(sites, topic, ['0.example.org'])).toContain(directory);
    expect(preferReadTools(sites, input, []).slice(0, 2)).toEqual(
      ['th', 'ko'].includes(language) ? others.slice(0, 2) : [directory, guide]);
    for (const change of [{where: 'Paris'}, {when: 'today'}, {location_needed: true},
      {selection: 'single'}, {intent: 'museum_ticket_booking'}, {slots: []},
      {requestText: 'Search 0.example.org'}]) {
      expect(preferReadTools(sites, {...input, ...change}, ['0.example.org'])).toEqual(sites);
    }
    expect(preferReadTools([...others, directory, {...guide, tools: []}], input, [])[0]).toBe(others[0]);
  }
});

test('how-to searches retain constraints without requesting a transaction', () => {
  const base = {intent: 'ticket_booking', labels: ['tickets'], location_needed: false,
    when: {text: 'tomorrow'}, slots: [{name: 'venue', value: 'Louvre'}]};
  for (const text of ['How do I reserve admission?', 'Comment réserver au Louvre ?',
      '入館の予約方法', '如何预约入场', 'Як забронювати вхід?']) {
    expect(instructionIntent(base, text)).toMatchObject({...base, intent: 'booking_guide',
      labels: ['tickets', 'help-center', 'articles'], resultKind: 'article', what: text});
    expect(instructionIntent({...base, location_needed: true}, text).intent).toBe(base.intent);
    expect(instructionIntent({...base, where: 'Paris'}, text).intent).toBe(base.intent);
  }
  const sub = {...base, intent: 'subscription_cancellation', labels: ['subscriptions']};
  expect(instructionIntent(sub, 'How can I pause my plan?').intent).toBe('subscription_guide');
  for (const text of ['Cancel my plan', 'Book tickets tomorrow', 'How to book https://example.org',
      'How much is admission?', 'Réserve deux billets']) {
    expect(instructionIntent(base, text)).toBe(base);
    expect(instructionIntent(sub, text)).toBe(sub);
  }
});

test.each('en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' '))('store directories in %s', language => {
  const lookup = {language, intent: 'store_search', resultKind: 'place', selection: 'all',
    labels: ['store-locations'], when: null};
  const directory = {apiHost: 'photon.komoot.io', tools: [{name: 'search_places_near'}]};
  const others = ['a', 'b', 'c', 'd'].map(apiHost => ({apiHost, tools: [{name: 'get_store_details'}]}));
  for (const name of ['get_currency_settings', 'get_username_info', 'create_mon', 'create_ct', 'get_cart', 'list_home_blocks']) {
    const spare = {apiHost: 'other', tools: [{name}]};
    const sites = [...others, spare, directory];
    expect(preferReadTools(sites, lookup, [])).toEqual([...others, directory, spare]);
    expect(preferReadTools(sites, lookup, ['other'])).toEqual(sites);
    for (const change of [{when: {text: 'today'}}, {intent: 'product_search'}, {selection: 'single'}]) {
      expect(preferReadTools(sites, {...lookup, ...change}, [])).toEqual(sites);
    }
    for (const candidate of [{...directory, satisfied: false}, {...directory, tools: [{name: 'get_water_care_detail'}]}]) {
      const unavailable = [...others, spare, candidate];
      expect(preferReadTools(unavailable, lookup, [])).toEqual(unavailable);
    }
    spare.tools.push({name: 'list_stores'});
    expect(preferReadTools(sites, lookup, [])).toEqual(sites);
  }
});

test.each('en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' '))('equipment directories in %s', language => {
  const request = {language, resultKind: 'place', selection: 'all', where: {kind: 'place'},
    labels: ['equipment-rental', 'business-directory']};
  const directory = {apiHost: 'photon.komoot.io', tools: [{name: 'search_places_near'}]};
  for (const spare of [{apiHost: 'www.thesportsdb.com', tools: [{name: 'search_teams'}]},
    {apiHost: 'ads', tools: [{name: 'create_campaign_service_banner'}]}]) {
    const sites = [spare, ...['a','b','c','d'].map(apiHost => ({apiHost, tools: []})), directory];
    expect(preferReadTools(sites, request, [])[0]).toBe(directory);
    expect(preferReadTools(sites, request, [spare.apiHost])).toEqual(sites);
    for (const change of [{where: null}, {when: {text: 'Friday'}}, {resultKind: 'product'}]) {
      expect(preferReadTools(sites, {...request, ...change}, [])).toEqual(sites);
    }
  }
});

test('renewal and predatory lending background stays separate from transactions', () => {
  const renewal = {intent: 'passport_renewal', labels: ['passports'], selection: 'single',
    language: 'en', location_needed: false, slots: [], resultKind: 'article',
    requestText: 'How can I renew my passport?'};
  const lending = {...renewal, intent: 'loan_alternatives', labels: ['loans'], selection: 'all',
    requestText: 'Ways to avoid loan sharks'};
  for (const guide of [renewal, lending]) {
    expect(backgroundGuideEdition(guide)).toBe('en.wikipedia.org');
    for (const change of [{where: {kind: 'place'}}, {when: {text: 'today'}},
      {slots: [{name: 'provider', value: 'bank'}]}, {resultKind: 'product'},
      {requestText: guide.requestText + ' on example.gov'}, {intent: 'application'}])
      expect(backgroundGuideEdition({...guide, ...change})).toBeUndefined();
  }
  expect(backgroundGuideEdition({...renewal, requestText: 'How to renew a passport appointment'})).toBeUndefined();
  expect(backgroundGuideEdition({...lending, requestText: 'Compare payday lenders'})).toBeUndefined();
});

test('coworking contacts supplement single-area membership discovery only in spare capacity', () => {
  const hosts = ['www.wework.com', 'api.deskpass.com'];
  const directory = 'nominatim.openstreetmap.org';
  const request = {intent: 'coworking_subscription', labels: ['coworking', 'memberships'],
    location_needed: false, resultKind: 'place', selection: 'all',
    where: {kind: 'place', places: [{name: 'Roma', role: 'area'}]},
    slots: [{name: 'billing_period', value: 'mensile'}]};
  for (const language of ['en','de','fr','es','it','pt','sv','ja','ko','zh-Hant','zh','th','vi','uk','ru']) {
    expect(catalogHints(hosts, {...request, language}, 'IT', defaultSites)).toEqual([...hosts, directory]);
    expect(catalogHints(hosts, {...request, language,
      slots: [{name: 'subscription_period', value: 'mensili'}]},
      'IT', defaultSites)).toEqual([...hosts, directory]);
  }
  expect(catalogHints(hosts, {...request, requestText: 'Postazioni coworking con quota mensile a Roma'},
    'IT', hosts.length)).toEqual(hosts);
  for (const change of [{selection: 'single'}, {when: {text: 'tomorrow'}}, {where: {kind: 'current'}},
      {slots: [{name: 'price_max', value: '300'}]}, {requestText: 'WeWork Roma'},
      {intent: 'coworking_booking'}, {resultKind: 'product'}]) {
    expect(catalogHints(hosts, {...request, ...change}, 'IT', defaultSites)).not.toContain(directory);
  }
});

test('caregiver selection advice can carry an implicit GPS hint', () => {
  const base = {intent: 'childcare_search', labels: ['babysitting'], selection: 'all',
    location_needed: true, where: {kind: 'current', places: []}, slots: [{name: 'service', value: 'nanny'}]};
  for (const question of [
    'Wie finde ich einen zuverlässigen Babysitter',
    'Comment trouver une baby-sitter fiable',
    'Cómo encontrar una niñera confiable',
    'Come trovare una babysitter affidabile',
    'Como encontrar uma babá confiável',
    'Hur hittar man en pålitlig barnvakt',
    '信頼できるベビーシッターの探し方',
    '믿을 수 있는 베이비시터 찾는 방법',
    '怎麼找可靠的保母',
    '怎么找到可靠的保姆',
    'วิธีหาพี่เลี้ยงเด็กที่ไว้ใจได้',
    'Cách tìm người trông trẻ đáng tin cậy',
    'Як знайти надійну няню',
    'Как найти надёжную няню',
    'How to find a reliable babysitter',
    'How can I vet a trustworthy nanny?', '如何挑選可靠的保母？',
  ]) {
    expect(instructionIntent(base, question)).toMatchObject({location_needed: false,
      where: null, resultKind: 'article', query: question});
    for (const change of [{when: {text: 'today'}}, {where: {kind: 'named', places: ['Paris']}},
        {selection: 'single'}, {slots: [{name: 'agency', value: 'Care'}]}]) {
      const constrained = {...base, ...change};
      expect(instructionIntent(constrained, question)).toBe(constrained);
    }
  }
  for (const question of ['How to find a reliable nanny on Care.com', '怎麼找可靠的保母今晚', '找附近保母',
      'How to book a reliable babysitter', 'How to find a reliable nanny in Rome'])
    expect(instructionIntent(base, question)).toBe(base);
});

test.each('en de fr es it pt sv ja ko zh zh-Hant th vi uk ru'.split(' '))(
  'scheduled auctions in one city can use event listings (%s)', language => {
    const request = {language, intent: 'auction_search', selection: 'all',
      labels: ['events', 'marketplace'], location_needed: false,
      when: {text: 'next week'}, where: {kind: 'place', places: [{name: 'Berlin'}]},
      slots: [{name: 'category', value: 'antiques'}]};
    const host = 'www.eventbrite.com';
    expect(catalogHints([], request)).toContain(host);
    expect(catalogHints([], {...request, labels: ['auctions', 'collectibles', 'marketplace'],
      slots: [{name: 'item', value: 'watches'}]})).toContain(host);
    for (const change of [{when: null}, {where: null}, {who: 'Bonhams'},
      {selection: 'single'}, {intent: 'auction_results'}, {slots: [{name: 'lot', value: '52'}]}])
      expect(catalogHints([], {...request, ...change})).not.toContain(host);
  });

test.each(['today','hoy','oggi','hoje','idag','今日','오늘','今天','今天','วันนี้','hôm nay','сьогодні','сегодня','heute','aujourd’hui'])(
  'current Australian mortgage feeds for %s', text => {
    const request = {intent: 'mortgage_rate_comparison', selection: 'all', location_needed: false,
      labels: ['home-loans', 'interest-rates'], slots: [], when: {text}};
    const feeds = ['www.ing.com.au', 'www.commbank.com.au'];
    expect(catalogHints([], request, 'AU', 5)).toEqual(feeds);
    expect(catalogHints([], {...request, intent: 'home_loan_rate_comparison'}, 'AU', 1)).toEqual(feeds.slice(0, 1));
    expect(catalogHints(['chosen.example'], request, 'AU')).toEqual(['chosen.example']);
    expect(catalogHints([], request, 'CA')).toEqual([]);
    for (const change of [{when: {text: 'tomorrow'}}, {intent: 'mortgage_application'},
      {where: {kind: 'place'}}, {slots: [{name: 'lender'}]}, {labels: ['interest-rates']}]) {
      expect(catalogHints([], {...request, ...change}, 'AU')).toEqual([]);
    }
  });

test('subscription-free camera reviews only supplement general research', () => {
  const request = {intent: 'product_search', labels: ['security-cameras', 'reviews'],
    resultKind: 'product', location_needed: false, selection: 'best'};
  for (const requestText of [
    'Best home security cameras without subscription',
    'Beste Heimkameras ohne Abo',
    'Meilleures caméras de sécurité pour la maison sans abonnement',
    'Le migliori telecamere di sicurezza per casa senza abbonamento',
    'Bästa hemövervakningskameror utan abonnemang',
    '月額料金なしの最適な防犯カメラ',
    '구독료 없는 최고의 홈 보안 카메라',
    '不需訂閱的最佳家用監視器',
    '无需订阅的最佳家用安防摄像头',
    'กล้องรักษาความปลอดภัยในบ้านที่ดีที่สุด ไม่ต้องสมัครสมาชิก',
    'Camera an ninh gia đình tốt nhất không cần phí đăng ký',
    'Найкращі домашні камери відеоспостереження без підписки',
    'Лучшие камеры видеонаблюдения для дома без подписки',
    'Mejores cámaras de seguridad para casa sin suscripción',
    'Melhores câmeras de segurança residencial sem assinatura',
    'Compare security cameras with no monthly fees',
  ]) {
    expect(catalogHints([], {...request, requestText}, 'IN', 5)).toContain('www.theverge.com');
  }
  const requestText = 'Security cameras without a subscription';
  for (const change of [{selection: 'explicit'}, {where: {kind: 'current'}}, {when: {text: 'today'}},
    {slots: [{name: 'budget'}]}, {intent: 'installation'}, {requestText: 'Best security cameras'},
    {requestText: requestText + ' on Amazon'}, {requestText: 'Repair ' + requestText}]) {
    expect(catalogHints([], {...request, requestText, ...change}, 'IN', 5)).not.toContain('www.theverge.com');
  }
});

test('cross-service postal change instructions use public guides', () => {
  const base = {intent: 'change_of_address', labels: ['account-management'], selection: 'all',
    slots: [], location_needed: false};
  for (const question of [
    'Wie ändere ich meine Adresse bei allen Diensten?',
    'Comment changer mon adresse auprès de tous les services',
    'Cómo cambiar mi domicilio en todos mis servicios',
    'Come cambiare indirizzo con tutti i servizi',
    'Como mudar meu endereço em todos os serviços',
    'Hur ändrar jag min adress hos alla tjänster?',
    'すべてのサービスの住所変更方法',
    '모든 서비스의 주소 변경 방법',
    '怎麼一次更改所有服務的地址',
    '怎么一次更改所有服务的地址',
    'วิธีเปลี่ยนที่อยู่กับทุกบริการ',
    'Cách thay đổi địa chỉ cho tất cả dịch vụ',
    'Як змінити адресу у всіх сервісах',
    'Как поменять адрес во всех сервисах',
    'How to change my address with all services',
    'How can I update my address across all providers?',
    '如何更新所有服務的地址？',
  ]) {
    expect(instructionIntent(base, question)).toMatchObject({intent: 'address_change_guide', resultKind: 'article'});
  }
  for (const text of ['Change my address for all services', 'How to change my address at Samsung',
    'How to change my email address for all services', '怎么更改所有服务的邮箱地址']) {
    expect(instructionIntent(base, text)).toBe(base);
  }
  for (const extra of [{where: 'London'}, {when: 'today'}, {slots: [{name: 'provider', value: 'Samsung'}]}]) {
    const input = {...base, ...extra};
    expect(instructionIntent(input, 'How to update my address for all services')).toBe(input);
  }
});

test('market timing advice uses articles and preserves constrained searches', () => {
  const base = {intent: 'best_time_to_shop', location_needed: false, selection: 'single',
    labels: ['shopping', 'maps'], resultKind: 'generic', slots: [{name: 'market_type', value: 'market'}]};
  for (const text of [
    "Best time of day to shop at a farmers market",
    "Beste Tageszeit für den Einkauf auf dem Wochenmarkt",
    "Meilleure heure pour faire ses courses au marché fermier",
    "Mejor hora del día para comprar en un mercado de productores",
    "Bästa tid på dagen att handla på bondemarknad",
    "ファーマーズマーケットで買い物するのに最適な時間帯",
    "농산물 장터에서 장보기 좋은 시간대",
    "一天中逛農夫市集的最佳時段",
    "一天中什么时候去农贸市场买东西最好",
    "ช่วงเวลาไหนของวันที่ดีที่สุดในการซื้อของที่ตลาดเกษตรกร",
    "Thời điểm nào trong ngày tốt nhất để mua sắm ở chợ nông sản",
    "Найкращий час доби для покупок на фермерському ринку",
    "Лучшее время дня для покупок на фермерском рынке",
    "Qual è il momento migliore della giornata per fare la spesa al mercato contadino?",
    "Melhor horário do dia para ir à feira",
    'When should I shop at a street market?',
  ]) {
    expect(instructionIntent(base, text)).toMatchObject({intent: 'shopping_advice', resultKind: 'article'});
    for (const change of [{where: 'Paris'}, {when: 'today'}, {selection: 'named'},
      {slots: [{name: 'store', value: 'A'}]}, {labels: ['shopping', 'business-hours']}]) {
      const constrained = {...base, ...change};
      expect(instructionIntent(constrained, text)).toBe(constrained);
    }
  }
  expect(instructionIntent(base, 'When to shop at example.com')).toBe(base);
});

test('tax_refund_status distinguishes public instructions from account operations', () => {
  const base = {intent: 'tax_refund_status', labels: ['tax-refunds'], location_needed: false, where: null,
    slots: [], selection: 'single', resultKind: 'financial'};
  for (const text of [
    "Wie prüfe ich den Stand meiner Steuererstattung?",
    "Comment suivre l'état de mon remboursement d'impôts",
    "Cómo consultar el estado de mi devolución de impuestos",
    "Come controllare lo stato del mio rimborso fiscale",
    "Como consultar a situação da restituição do imposto de renda",
    "Hur kollar jag status på min skatteåterbäring?",
    "還付金の振込状況を確認する方法",
    "환급금 진행 상황 확인 방법",
    "如何查詢退稅進度",
    "如何查询退税进度?",
    "วิธีตรวจสอบสถานะการขอคืนภาษี",
    "Cách kiểm tra tình trạng hoàn thuế",
    "How can I track a refund?",
    "Як перевірити статус повернення податку?",
    "Как проверить статус возврата налога",
    "How to check the status of my tax refund"
  ]) {
    expect(instructionIntent(base, text).resultKind).toBe('article');
    for (const extra of [{when: 'today'}, {where: 'Paris'}, {slots: [{name: 'account', value: 'a'}]}]) {
      const constrained = {...base, ...extra};
      expect(instructionIntent(constrained, text)).toBe(constrained);
    }
  }
  for (const text of ['Kiểm tra tình trạng hoàn thuế của tôi', 'Show my balance', 'Renew my loans', 'How do I check on example.org?'])
    expect(instructionIntent(base, text)).toBe(base);
});

test('library_fines_and_renewal distinguishes public instructions from account operations', () => {
  const base = {intent: 'library_fines_and_renewal', labels: ['libraries'], location_needed: false, where: null,
    slots: [], selection: 'single', resultKind: 'financial'};
  for (const text of [
    "How do I renew borrowed books?",
    "Library late fees and how to renew books",
    "Mahngebühren der Bibliothek und wie man Bücher verlängert",
    "Frais de retard à la bibliothèque et comment renouveler les livres",
    "Multas por retraso en la biblioteca y cómo renovar libros",
    "Multe per ritardo in biblioteca e come rinnovare i libri",
    "Multas por atraso em bibliotecas e como renovar livros",
    "Förseningsavgifter på bibliotek och hur man förnyar böcker",
    "図書館の延滞料金と本の更新方法",
    "도서관 연체료와 도서 연장 방법",
    "圖書館逾期罰款和怎麼續借",
    "图书馆逾期罚款和怎么续借",
    "ค่าปรับคืนหนังสือช้าและวิธีต่ออายุหนังสือ",
    "Phí trả sách trễ thư viện và cách gia hạn sách",
    "Штрафи за прострочення в бібліотеці та як продовжити книги",
    "Штрафы за просрочку в библиотеке и как продлить книги"
  ]) {
    expect(instructionIntent({...base, intent: 'library_fine_and_renewal'}, text).resultKind).toBe('article');
    expect(instructionIntent(base, text).resultKind).toBe('article');
    for (const extra of [{when: 'today'}, {where: 'Paris'}, {slots: [{name: 'account', value: 'a'}]}]) {
      const constrained = {...base, ...extra};
      expect(instructionIntent(constrained, text)).toBe(constrained);
    }
  }
  for (const text of ['Kiểm tra tình trạng hoàn thuế của tôi', 'Show my balance', 'Renew my loans', 'How do I check on example.org?'])
    expect(instructionIntent(base, text)).toBe(base);
});

describe('undated local community listings', () => {
  const area = {kind: 'place', places: [{name: 'Seoul'}]};
  const base = {selection: 'all', location_needed: false, where: area, slots: []};
  for (const language of ['en','de','fr','es','it','pt','sv','ja','ko','zh','zh-hant','th','vi','uk','ru']) {
    test(language, () => {
      for (const input of [
        {intent: 'estate_clearance_auction', labels: ['marketplace']},
        {intent: 'auction_search', labels: ['marketplace', 'auctions'],
          slots: [{name: 'asset_type', value: 'estate'}]},
        {intent: 'community_meeting_search', labels: ['community', 'events']},
        {intent: 'support_group_search', labels: ['community', 'health'],
          slots: [{name: 'topic', value: 'grief'}]},
        {intent: 'auction_search', labels: ['marketplace', 'auctions'],
          slots: [{name: 'sale_type', value: 'estate'}]},
      ]) {
        const r = {...base, ...input, language};
        const hints = (override: object) => catalogHints([], {...r, ...override}, 'KR', defaultSites);
        expect(hints({})).toContain('www.eventbrite.com');
        for (const override of [{who: 'seller'}, {where: null}, {when: {text: 'yesterday'}},
          {selection: 'single'}, {slots: [{name: 'lot', value: '17'}]}, {intent: 'bid'}])
          expect(hints(override)).not.toContain('www.eventbrite.com');
      }
    });
  }
});

test('membership instructions preserve direct cancellation and scheduled requests', () => {
  const base = {intent: 'membership_cancellation', labels: ['subscriptions'], location_needed: false};
  for (const text of ['How can I cancel my plan?', 'Wie kündige ich mein Abo?', 'Comment résilier mon abonnement ?',
    'Cómo darme de baja del club', 'Come disdire la tessera', 'Como cancelar meu plano', 'Hur avslutar jag medlemskapet',
    '契約を解約する方法', '회원권 해지 방법', '如何取消會員', '如何取消会员', 'วิธียกเลิกสมาชิก',
    'Cách hủy đăng ký', 'Як скасувати підписку', 'Как отменить подписку']) {
    expect(instructionIntent(base, text)).toMatchObject({intent: base.intent, resultKind: 'article', what: text});
    for (const intent of ['cancel_membership', 'cancel_subscription']) {
      const alias = {...base, intent, slots: [], selection: 'single', resultKind: 'generic'};
      expect(instructionIntent(alias, text).resultKind).toBe('article');
      for (const extra of [{when: 'tomorrow'}, {where: 'Rome'}, {slots: [{name: 'provider', value: 'Club'}]}]) {
        const scoped = {...alias, ...extra};
        expect(instructionIntent(scoped, text)).toBe(scoped);
      }
      expect(instructionIntent(alias, 'Cancel my subscription')).toBe(alias);
    }
  }
  for (const text of ['Cancel my plan', 'Fitnessstudio-Mitgliedschaft kündigen', 'Disdici la tessera']) {
    expect(instructionIntent(base, text)).toBe(base);
  }
  const dated = {...base, when: {start: '2026-12-25'}};
  expect(instructionIntent(dated, 'How to cancel tomorrow')).toBe(dated);
});

test('career examples keep their subject without vacancy labels', () => {
  const base = {intent: 'cover_letter_examples', labels: ['careers', 'job-search', 'design'],
    resultKind: 'article', location_needed: false};
  expect(instructionIntent(base, 'Design cover letter samples').labels)
    .toEqual(['careers', 'design', 'articles', 'knowledge-base']);
  const jobs = {...base, intent: 'job_search'};
  expect(instructionIntent(jobs, 'Design positions requiring a letter')).toBe(jobs);
});

describe('ticket discount advice', () => {
  const base = {intent: 'theatre_ticket_search', labels: ['theatre-tickets', 'discounts'],
    selection: 'all', location_needed: true, where: {kind: 'current', places: []},
    slots: [], resultKind: 'product'};
  test.each([
    "Wie komme ich an vergünstigte Last-Minute-Theatertickets?",
    "Cómo conseguir entradas de teatro con descuento de última hora",
    "Come ottenere biglietti di teatro scontati all'ultimo minuto",
    "Como conseguir ingressos de teatro com desconto de última hora",
    "Hur får man last minute-rabatt på teaterbiljetter?",
    "直前割引の演劇チケットを手に入れる方法",
    "연극 마감 할인 티켓 구하는 방법",
    "如何取得劇場的臨時折扣票？",
    "如何获得剧院最后一刻的折扣票？",
    "วิธีซื้อบัตรโรงละครลดราคาในนาทีสุดท้าย",
    "Cách mua vé nhà hát giảm giá phút chót",
    "Як отримати знижені квитки в театр в останню хвилину",
    "Как получить последние минутные скидки на билеты в театр?",
    "How to get last minute discounted theatre tickets",
    "Comment avoir des billets de théâtre à prix réduit au dernier moment",
    'How can I find half-price tickets?',
  ])('%s', text => {
    expect(instructionIntent(base, text).resultKind).toBe('article');
    const described = {...base, location_needed: false, where: null,
      slots: [{name: 'event_type', value: 'theatre'}, {name: 'discount', value: 'discount'}]};
    expect(instructionIntent(described, text).intent).toBe('ticket_discount_guide');
  });
  test('accept descriptive savings but preserve specific discount inputs', () => {
    const text = 'Cómo obtener entradas de teatro con descuento';
    const request = {...base, slots: [{name: 'discount', value: 'descuento de última hora'}]};
    expect(instructionIntent(request, text).resultKind).toBe('article');
    for (const value of ['TKTS', 'descuento 25%', 'VIP']) {
      const specific = {...base, slots: [{name: 'discount', value}]};
      expect(instructionIntent(specific, text)).toBe(specific);
    }
  });
  test('preserve constraints and direct requests', () => {
    const text = 'How do I get discounted theatre tickets?';
    for (const extra of [{when: 'Friday'}, {selection: 'single'}, {slots: [{name: 'provider', value: 'TKTS'}]},
      {where: {kind: 'named', places: ['Berlin']}}]) {
      const request = {...base, ...extra};
      expect(instructionIntent(request, text)).toBe(request);
    }
    expect(instructionIntent(base, 'Buy discounted theatre tickets')).toBe(base);
    expect(instructionIntent(base, 'How to buy tickets for $20')).toBe(base);
  });
});

describe('rental platform advice', () => {
  const input = {intent: 'car_rental_search', labels: ['car-rental', 'deals'],
    location_needed: false, slots: [], resultKind: 'product'};
  test.each([
    "Best site to find last minute car rental deals",
    "Beste Seite für Last-Minute-Mietwagenangebote",
    "Meilleur site pour trouver des offres de location de dernière minute",
    "Mejor sitio para encontrar ofertas de renta de autos de último minuto",
    "Miglior sito per offerte last minute di noleggio auto",
    "Melhor site para encontrar ofertas de aluguel de carro de última hora",
    "找最後一刻租車優惠的最佳網站",
    "找最后一刻租车优惠的最佳网站",
    "เว็บไซต์ที่ดีที่สุดสำหรับหาดีลเช่ารถนาทีสุดท้าย",
    "Trang web tốt nhất để tìm ưu đãi thuê xe phút chót",
    "Найкращий сайт для пошуку пропозицій оренди авто в останній момент",
    "Лучший сайт для поиска последних предложений по аренде авто",
    "Bästa sajten för sista minuten-erbjudanden på hyrbil",
    "直前のレンタカー特価を探すのに一番いいサイト",
    "막판 렌터카 특가 찾기 좋은 사이트",
    'Recommended websites for discounted rental cars',
  ])('%s', text => {
    expect(instructionIntent(input, text)).toMatchObject({
      resultKind: 'article', query: text,
    });
  });
  test('keeps bookings, provider choices and constraints', () => {
    const text = 'Best site for rental car deals';
    for (const extra of [{where: {}}, {when: {}}, {slots: [{name: 'pickup'}]},
      {location_needed: true}, {labels: ['hotels', 'deals']}]) {
      const request = {...input, ...extra};
      expect(instructionIntent(request, text)).toBe(request);
    }
    for (const suffix of [' on Kayak', ' tomorrow', ' at the airport', ' for 3 days', ' on example.com'])
      expect(instructionIntent(input, text + suffix)).toBe(input);
  });
});

test.each('en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' '))('local bus timetable in %s', language => {
  const transit = {apiHost: 'api.raidr.dev', tools: ['find_local_transit', 'find_transit_stops',
    'list_transit_routes', 'get_transit_departures'].map(name => ({name}))};
  const map = {apiHost: 'map.example', tools: [{name: 'search_places'}]};
  const sites = [map, ...Array.from({length: defaultSites - 1}, (_, i) =>
    ({apiHost: String(i), tools: [{name: 'list_routes'}]})), transit];
  const request = {intent: 'bus_schedule', language, requestText: 'Nearby bus timetables',
    labels: ['transit', 'transit-schedules'], where: {kind: 'current'}, location_needed: true,
    selection: 'all', slots: []};
  expect(preferReadTools(sites, request, [transit.apiHost])[0]).toBe(transit);
  const nearby = {...request, labels: [...request.labels, 'stops'], slots: [{name: 'transport_type', value: 'bus'}]};
  expect(preferReadTools([map, transit], nearby, [])).toEqual([transit, map]);
  expect(preferReadTools([map, transit], nearby, [map.apiHost])).toEqual([map, transit]);
  for (const change of [{when: {start: 'tomorrow'}}, {slots: [{name: 'stop_id'}]},
    {where: {kind: 'current', places: [{name: 'Madrid'}]}}, {selection: 'single'}]) {
    expect(preferReadTools([map, transit], {...nearby, ...change}, [])).toEqual([map, transit]);
  }
  expect(preferReadTools(sites, request, [map.apiHost])).toEqual(sites);
  for (const change of [{slots: [{name: 'destination'}]}, {when: {start: 'tomorrow'}},
    {where: {kind: 'place'}}, {intent: 'bus_ticket_search'}, {selection: 'single'}]) {
    expect(preferReadTools(sites, {...request, ...change}, [])).toEqual(sites);
  }
  expect(preferReadTools([...sites.slice(0, -1), {...transit, tools: transit.tools.slice(1)}],
    request, [])[0]).toBe(map);
});

test('separates styling articles from shopping and preserves procedural jurisdiction', () => {
  const style = {intent: 'outfit_styling', labels: ['articles', 'shopping'], selection: 'single',
    slots: [{name: 'garment', value: 'coat'}], location_needed: false, resultKind: 'article', where: null};
  expect(instructionIntent(style, 'Come abbinare un cappotto?').labels).toContain('style-content');
  const docs = {...style, intent: 'government_procedure_requirements', resultKind: 'generic',
    labels: ['government-services', 'documentation'], location_needed: true,
    where: {kind: 'current', places: []}, slots: [{name: 'procedure', value: 'birth registration'}]};
  for (const text of ['Required documents for registering a newborn', '出生登記所需文件']) {
    expect(instructionIntent(docs, text)).toMatchObject({resultKind: 'article', where: docs.where, location_needed: true});
  }
  for (const change of [{when: 'today'}, {where: {kind: 'named'}}, {slots: [{name: 'site'}]},
    {resultKind: 'product'}, {selection: 'all'}]) {
    const input = {...style, ...change};
    expect(instructionIntent(input, 'How to wear a coat')).toBe(input);
  }
  expect(instructionIntent(docs, 'Submit birth registration')).toBe(docs);
});

test('guide labels fit the nested intent schema even with six topic labels', () => {
  const base = {intent: 'ticket_booking', location_needed: false,
    labels: ['tickets', 'museum', 'booking', 'events', 'art', 'collections']};
  expect(instructionIntent(base, 'How do I reserve admission?').labels)
    .toEqual(['tickets', 'museum', 'booking', 'events', 'help-center', 'articles']);
  expect(instructionIntent(base, 'Book admission tomorrow')).toBe(base);
});

test('general care cost comparisons use article discovery across languages', () => {
  const input = {
    intent: 'elder_care_comparison', selection: 'all', resultKind: 'place',
    labels: ['home-care', 'nursing-homes', 'pricing'], slots: [], where: null,
    location_needed: false,
  };
  for (const text of [
    'How do residential and home care costs compare?', 'Kostenvergleich Heim und häusliche Pflege',
    'Comparer les tarifs des soins à domicile et en résidence', 'Comparar gastos de cuidado en casa y residencia',
    'Confronto costi casa di riposo e cure domiciliari', 'Comparar custos de assistência em casa e asilo',
    'Jämför priser för vårdhem och hemtjänst', '老人ホームと在宅介護の費用比較', '요양원과 재가 요양 비용 비교',
    '比較安養院與居家照護費用', '比较养老院与居家护理费用', 'เปรียบเทียบค่าใช้จ่ายบ้านพักคนชราและบริการดูแลที่บ้าน',
    'So sánh chi phí viện dưỡng lão và chăm sóc tại nhà', 'Порівняти вартість пансіонатів і догляду вдома',
    'Сравнить цены домов престарелых и ухода на дому',
  ]) {
    expect(instructionIntent(input, text)).toMatchObject({resultKind: 'article', query: text});
    const regional = {...input, intent: 'care_cost_comparison', resultKind: 'generic',
      location_needed: true, where: {kind: 'current', places: []},
      slots: [{name: 'care_option_1', value: 'home'}, {name: 'care_option_2', value: 'residential'}]};
    expect(instructionIntent(regional, text)).toMatchObject({
      resultKind: 'article', location_needed: true, where: regional.where, query: text});
    for (const change of [{who: 'Sunrise'}, {when: {start: 'today'}}, {where: {kind: 'named'}},
      {slots: regional.slots.slice(1)}, {labels: [...input.labels, 'quotes']}]) {
      const constrained = {...regional, ...change};
      expect(instructionIntent(constrained, text)).toBe(constrained);
    }
    for (const name of ['care_type', 'care_option']) {
      const comparison = {...input, intent: 'care_cost_comparison', resultKind: 'generic',
        labels: ['home-care', 'nursing-homes', name === 'care_type' ? 'pricing' : 'local-services'],
        slots: [{name, value: 'home'}, {name, value: 'residential'}]};
      expect(instructionIntent({...comparison, intent: 'senior_care_cost_comparison'}, text))
        .toMatchObject({resultKind: 'article'});
      expect(instructionIntent(comparison, text)).toMatchObject({
        resultKind: 'article', labels: ['home-care', 'nursing-homes', 'health-articles', 'articles'],
      });
      for (const change of [{where: {kind: 'current'}}, {when: {start: 'tomorrow'}},
        {labels: [...comparison.labels, 'provider-lookup']}, {who: 'Sunrise'}, {slots: [{name: 'postcode'}]}]) {
        const specific = {...comparison, ...change};
        expect(instructionIntent(specific, text)).toBe(specific);
      }
    }
  }
  for (const change of [
    {selection: 'single'}, {where: {kind: 'current'}}, {when: {start: 'tomorrow'}},
    {slots: [{name: 'provider', value: 'Sunrise'}]}, {intent: 'book_visit'},
    {labels: ['home-care', 'pricing']},
  ]) {
    const request = {...input, ...change};
    expect(instructionIntent(request, 'Compare care costs')).toBe(request);
  }
  expect(instructionIntent(input, 'Compare costs on example.com')).toBe(input);
});

test.each('en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' '))('regional pharmacy delivery discovery in %s', language => {
  const request = {language, intent: 'pharmacy_delivery', resultKind: 'product', selection: 'all',
    labels: ['pharmacies', 'delivery'], slots: [], location_needed: false,
    where: {kind: 'place', places: [{role: 'area', name: 'Berlin'}]}};
  const hints = (change = {}) => catalogHints(['local.example'], {...request, ...change}, 'DE', defaultSites);
  expect(hints()).toEqual(['local.example', 'itunes.apple.com']);
  expect(hints({intent: 'pharmacy_delivery_search'})).toContain('itunes.apple.com');
  for (const change of [{who: 'local.example'}, {when: {text: 'today'}}, {selection: 'single'},
    {slots: [{name: 'medicine', value: 'aspirin'}]}, {intent: 'stock_search'}, {where: null},
    {requestText: 'https://local.example'}, {location_needed: true}, {labels: ['delivery']}]) {
    expect(hints(change)).not.toContain('itunes.apple.com');
  }
});

test.each('en de fr es it pt sv ja ko zh zh-Hant th vi uk ru'.split(' '))(
  'public property events preserve the location and operation constraints (%s)', language => {
    const viewing = {language, selection: 'all', slots: [], intent: 'open_house_search',
      labels: ['real-estate', 'events'], location_needed: true, where: {kind: 'current'},
      when: {start: '2026-12-26', end: '2026-12-27'}};
    const auction = {language, selection: 'all', slots: [], intent: 'property_auction_search',
      labels: ['marketplace', 'auctions'], resultKind: 'place', location_needed: false,
      where: {kind: 'place', places: [{name: 'Lviv'}]}};
    const host = 'www.eventbrite.com';
    for (const request of [viewing, auction, {...viewing, intent: 'open_house_viewing'},
      {...viewing, intent: 'property_viewing', query: 'open house'},
      {...auction, intent: 'real_estate_auction_search'}]) {
      expect(catalogHints([], request)).toContain(host);
      for (const change of [{selection: 'single'}, {where: null}, {who: 'Agency'},
        {slots: [{name: 'address', value: 'Main Street'}]}, {intent: 'auction_results'}])
        expect(catalogHints([], {...request, ...change})).not.toContain(host);
    }
    expect(catalogHints([], {...viewing, when: null})).not.toContain(host);
    expect(catalogHints([], {...viewing, intent: 'property_viewing', query: 'private tour'})).not.toContain(host);
  });

test('foot shape comparisons support sneaker labels and structured foot type', () => {
  const input = {
    location_needed: false, intent: 'product_comparison', resultKind: 'product',
    selection: 'best', labels: ['sneakers', 'reviews'], slots: [{name: 'foot_type'}],
  };
  for (const requestText of [
    'Compare trainers for low arches', 'Laufschuhe für Plattfüße vergleichen',
    'Comparer des chaussures pour pieds plats', 'Comparar zapatillas para pies planos',
    'Confronta scarpe per piede piatto', 'Compare tênis para pé chato',
    'Jämför löparskor för platta fötter', '偏平足向けシューズを比較', '평발용 러닝화 비교',
    '扁平足跑鞋比較', '扁平足跑鞋比较', 'เปรียบเทียบรองเท้าสำหรับเท้าแบน',
    'So sánh giày cho chân bẹt', 'Порівняти кросівки для плоскостопості',
    'Сравнить кроссовки для плоскостопия',
  ]) {
    const request = {...input, requestText};
    expect(discoverySetting(request)).toMatchObject({
      host: 'consumerreports.org', tool: 'list_search', supplemental: true,
    });
    for (const change of [
      {intent: 'order_product'}, {location_needed: true}, {when: {text: 'today'}},
      {slots: [{name: 'size'}]}, {requestText: requestText + ' Amazon'},
      {requestText: 'Compare insoles for flat feet'}, {requestText: 'Buy shoes for flat feet'},
    ]) expect(discoverySetting({...request, ...change})).toBeUndefined();
  }
});

test('general service costs retain the work requested and exclude constrained operations', () => {
  const input = {intent: 'replacement_cost', labels: ['pricing', 'home-services'],
    selection: 'all', location_needed: false, slots: [{name: 'appliance', value: 'heater'}],
    resultKind: 'generic'};
  for (const text of ['Typical heater replacement fees', 'Coût pour remplacer un chauffe-eau',
    'Kosten eines Heizungstauschs', '暖房交換費用']) {
    expect(instructionIntent(input, text)).toMatchObject({resultKind: 'article', query: text, slots: input.slots});
  }
  for (const change of [{where: {kind: 'city'}}, {when: 'today'}, {who: 'Acme'},
    {intent: 'book_installation'}, {slots: [{name: 'address', value: 'Main Street'}]},
    {selection: 'named'}, {location_needed: true}, {labels: ['pricing', 'booking']}]) {
    const constrained = {...input, ...change};
    expect(instructionIntent(constrained, 'Heater replacement cost')).toBe(constrained);
  }
});

test.each([
  'Top rated bags for travel', 'Beste Taschen für Reisen', 'Sacs les mieux notés pour voyager',
  'Mejores bolsas para viajes', 'Borse più apprezzate per viaggi', 'Bolsas mais bem avaliadas para viagens',
  'Högst betygsatta väskor för resor', '旅行向け高評価バッグ', '여행용 평점 높은 가방',
  '適合旅行評價最高的包', '适合旅行评价最高的包', 'กระเป๋าคะแนนสูงสุดสำหรับเดินทาง',
  'Túi được đánh giá cao cho du lịch', 'Найвище оцінені сумки для подорожей',
  'Высоко оценённые сумки для поездок',
])('rated products by use supplement in %s', requestText => {
  const request = {requestText, intent: 'product_search', location_needed: false,
    labels: ['reviews', 'product-catalog'], slots: [], selection: 'all'};
  expect(discoverySetting(request)?.setting).toBe('product reviews by use or feature');
  for (const change of [{selection: 'explicit'}, {where: {}}, {when: {text: 'today'}},
    {intent: 'store_search'}, {requestText: requestText + ' Amazon'}, {slots: [{name: 'model'}]}]) {
    expect(discoverySetting({...request, ...change})).toBeUndefined();
  }
});

test.each(['de','fr','es','it','pt','sv','ja','ko','zh-hant','zh','th','en','vi','uk','ru'])(
  'general explanations retain a searchable local edition (%s)', language => {
    const request = {language, intent: 'auction_explainer', resultKind: 'article',
      labels: ['education', 'knowledge-base'], location_needed: false,
      selection: 'single', slots: [{name: 'topic', value: 'auction'}]};
    const site = (code: string) => ({apiHost: code + '.wikipedia.org', tools: [{name: 'search_articles'}]});
    const english = site('en');
    const local = site(language.split('-')[0]);
    const sites = language === 'en' ? [english] : [english, local];
    for (const intent of ['auction_explainer', 'how_online_auctions_work', 'how_photosynthesis_works'])
      expect(preferReadTools(sites, {...request, intent}, [])).toEqual([local]);
    for (const change of [{who: 'FIDE'}, {where: 'Paris'}, {when: 'today'}, {intent: 'auction_search'},
      {slots: [{name: 'lot'}]}, {requestText: 'на английском'}])
      expect(preferReadTools(sites, {...request, ...change}, [])).toEqual(sites);
    expect(preferReadTools(sites, request, [english.apiHost])).toEqual(sites);
    for (const other of [{...local, satisfied: false}, {...local, tools: []}])
      expect(preferReadTools([english, other], request, [])).toContain(english);
  });

test('unbound airline assistance comparisons seek policy articles across locales', () => {
  const base = {intent: 'airline_assistance_comparison', resultKind: 'generic', selection: 'best',
    labels: ['airline', 'travel', 'flights', 'customer-support', 'reviews', 'airports'],
    location_needed: false, slots: [{name: 'accessibility_need', value: 'mobility assistance'}]};
  const text = 'Which carriers offer the best mobility support?';
  for (const language of 'en de fr es it pt sv ja ko zh-Hant zh-Hans th vi uk ru'.split(' ')) {
    const result = instructionIntent({...base, language}, text);
    expect(result).toMatchObject({resultKind: 'article', query: text, slots: base.slots, language});
    expect(result.labels).toContain('articles');
    expect(result.labels.length).toBeLessThanOrEqual(6);
  }
  for (const extra of [{when: {start: 'tomorrow'}}, {where: 'Sydney'}, {location_needed: true},
    {intent: 'flight_booking'}, {slots: [{name: 'airline', value: 'Qantas'}]},
    {labels: ['airline', 'booking']}, {slots: []}, {resultKind: 'article'}]) {
    const input = {...base, ...extra};
    expect(instructionIntent(input, text)).toBe(input);
  }
  expect(instructionIntent(base, 'Compare help on www.example.org')).toBe(base);
});

it('distinguishes return instructions from order operations', () => {
  const base = {intent: 'order_return', resultKind: 'article', selection: 'single',
    labels: ['orders', 'order-management', 'customer-support', 'ecommerce', 'shopping', 'refunds'],
    location_needed: false, slots: []};
  for (const text of ['Can I send something back without proof of purchase?', '無收據如何退貨？', '返品方法は？']) {
    const result = instructionIntent(base, text);
    expect(result.labels).toEqual(['customer-support', 'ecommerce', 'shopping', 'returns', 'help-center', 'articles']);
    expect(instructionIntent(result, text)).toBe(result);
  }
  for (const change of [{resultKind: 'action'}, {slots: [{name: 'merchant'}]}, {where: {kind: 'place'}},
    {when: {text: 'today'}}, {intent: 'order_status'}]) {
    const input = {...base, ...change};
    expect(instructionIntent(input, 'Return instructions')).toBe(input);
  }
});

test('application instructions preserve applicant details and avoid form discovery', () => {
  const input = {intent: 'passport_application', labels: ['passports', 'forms'],
    location_needed: false, selection: 'single', resultKind: 'generic', slots: [{name: 'age_group', value: 'minor'}]};
  for (const question of ['How do minors get passports?', 'Як отримати паспорт?', '申請方法', 'Cách xin hộ chiếu']) {
    const guide = instructionIntent(input, question);
    expect(guide.labels).toContain('articles');
    expect(guide.labels).not.toContain('forms');
    expect(guide.slots).toEqual(input.slots);
  }
  for (const question of ['Submit application', 'How to book an appointment', 'How to apply via example.org']) {
    expect(instructionIntent(input, question)).toBe(input);
  }
  for (const extra of [{when: {text: 'today'}}, {where: {kind: 'current'}}, {slots: [{name: 'provider', value: 'agency'}]}]) {
    const constrained = {...input, ...extra};
    expect(instructionIntent(constrained, 'How to apply')).toBe(constrained);
  }
});

test.each(['en','de','fr','es','it','pt','sv','ja','ko','zh-Hant','zh','th','vi','uk','ru'])(
  'video discovery skips IP metadata and session saves in %s', language => {
    const input = {language, intent: 'video_search', resultKind: 'media', labels: ['videos']};
    const metadata = {apiHost: 'www.grannytube.net', tools: [{name: 'list'}, {name: 'create_atg_save_9a43bb80'}]};
    const video = {apiHost: 'media.example', tools: [{name: 'search_videos'}]};
    const sites = [metadata, video];
    expect(preferReadTools(sites, input, [])).toEqual([video]);
    expect(preferReadTools(sites, input, [metadata.apiHost])).toEqual(sites);
    expect(preferReadTools(sites, {...input, intent: 'location_lookup'}, [])).toEqual(sites);
    const updated = {...metadata, tools: [...metadata.tools, ...video.tools]};
    expect(preferReadTools([updated], input, [])).toEqual([updated]);
  });

test.each([
  ['membership_price', 'product', 'sports', [{name: 'sport', value: 'boxing'}], 'Monthly boxing dues', 'Annual boxing dues'],
  ['treatment_price', 'generic', 'health', [{name: 'treatment', value: 'therapy'}, {name: 'payment', value: 'uninsured'}], 'Therapy cost if uninsured', 'Therapy cost with insurance'],
] as const)('preserves constraints on %s guidance', (intent, resultKind, topic, slots, text, other) => {
  const input = {intent, resultKind, labels: [topic], slots, location_needed: false, selection: 'all',
    how: slots[1]?.value};
  expect(instructionIntent(input, text)).toMatchObject({query: text, resultKind: 'article', slots});
  expect(instructionIntent(input, other)).toBe(input);
  for (const constraint of [{where: {kind: 'current'}}, {when: {start: 'tomorrow'}},
    {slots: [...slots, {name: 'provider', value: 'Club'}]}, {labels: [topic, 'booking']}]) {
    const specific = {...input, ...constraint};
    expect(instructionIntent(specific, text)).toBe(specific);
  }
});

const exchangeFees = {
  intent: 'exchange_comparison', labels: ['crypto', 'trading'], selection: 'all',
  resultKind: 'generic', location_needed: false, slots: [{name: 'criteria', value: 'fees'}],
};
test.each([
  ['en', 'Compare crypto exchanges by trading fees'],
  ['de', 'Kryptobörsen nach Handelsgebühren vergleichen'],
  ['fr', 'Comparer les plateformes crypto selon les frais de trading'],
  ['es', 'Comparación de exchanges de criptomonedas por comisiones de trading'],
  ['it', 'Confronta exchange crypto per commissioni di trading'],
  ['pt', 'Comparar exchanges de criptomoedas por taxas de negociação'],
  ['sv', 'Jämför kryptobörser efter handelsavgifter'],
  ['ja', '取引手数料で比較する暗号資産取引所'],
  ['ko', '거래 수수료 기준 가상화폐 거래소 비교'],
  ['zh-hant', '依交易手續費比較加密貨幣交易所'],
  ['zh', '按交易费比较加密货币交易所'],
  ['th', 'เปรียบเทียบเว็บเทรดคริปโตตามค่าธรรมเนียมการซื้อขาย'],
  ['vi', 'So sánh các sàn tiền mã hóa theo phí giao dịch'],
  ['uk', 'Порівняти криптобіржі за комісіями'],
  ['ru', 'Сравнить криптобиржи по комиссиям за торговлю'],
  ['en', 'Trading fees by crypto exchange'],
])('exchange fee guides in %s', (language, requestText) => {
  const request = {...exchangeFees, language, requestText};
  const sorted = {...request, intent: 'crypto_exchange_comparison',
    slots: [{name: 'sort_by', value: language === 'vi' ? 'phí giao dịch' : 'fees'}]};
  expect(catalogHints(['www.okx.com', 'www.bitget.com', 'www.nerdwallet.com'], sorted, 'VN', defaultSites))
    .toEqual(['www.nerdwallet.com', 'www.okx.com', 'www.bitget.com']);
  expect(discoverySetting(request)).toMatchObject({host: 'www.nerdwallet.com', tool: 'search_articles', supplemental: true});
  for (const change of [{when: {text: 'today'}}, {where: 'London'}, {intent: 'trade'},
    {slots: [{name: 'exchange', value: 'OKX'}]}, {requestText: requestText + ' Binance'},
    {requestText: 'Compare crypto exchanges by volume'}]) {
    expect(discoverySetting({...request, ...change})).toBeUndefined();
  }
});

test('workspace trial policies preserve local searches and specific offers', () => {
  const base = {intent: 'coworking_trial_search', location_needed: false, where: null,
    labels: ['business-directory'], selection: 'all', resultKind: 'place',
    slots: [{name: 'offer', value: 'trial'}]};
  const questions = [
    "Do coworking spaces offer free trial days",
    "Bieten Coworking-Spaces kostenlose Probetage an",
    "Les espaces de coworking proposent-ils des journées d'essai gratuites",
    "¿Los espacios de coworking ofrecen días de prueba gratuitos?",
    "Gli spazi di coworking offrono giornate di prova gratuite?",
    "Coworkings oferecem dias de teste gratuitos?",
    "Erbjuder coworkingytor gratis provdagar",
    "コワーキングスペースの無料体験日はある？",
    "코워킹 공간 무료 체험일 제공 여부",
    "共享辦公空間有免費試用日嗎",
    "共享办公空间是否提供免费试用日",
    "โคเวิร์กกิ้งสเปซมีวันทดลองใช้ฟรีไหม",
    "Không gian coworking có cho dùng thử miễn phí không",
    "Есть ли в коворкингах бесплатные пробные дни",
    "Чи пропонують коворкінги безкоштовні пробні дні",
    "Are trial passes common for coworking?"
];
  for (const question of questions) {
    for (const labels of [base.labels, ['coworking'], ['coworking', 'booking', 'availability']]) {
      expect(instructionIntent({...base, labels}, question)).toMatchObject({resultKind: 'article', intent: 'workspace_trial_guide'});
    }
    for (const constraint of [{location_needed: true}, {where: 'Paris'}, {when: 'today'},
      {selection: 'named'}, {slots: [...base.slots, {name: 'provider', value: 'Spaces'}]}]) {
      const local = {...base, ...constraint};
      expect(instructionIntent(local, question)).toBe(local);
    }
  }
  for (const text of ['Can I book a coworking trial?', 'Do WeWork coworking locations offer trials?',
    'Do coworking venues offer trials in Rome?', 'Do coworking spaces provide coffee?']) {
    expect(instructionIntent(base, text)).toBe(base);
  }
});

it.each([
  "Wie beantrage ich einen Behindertenparkausweis?",
  "Comment demander une carte de stationnement pour personnes handicapées",
  "Cómo solicitar la tarjeta de aparcamiento para personas con discapacidad",
  "Come richiedere il contrassegno per parcheggio disabili",
  "Como solicitar a credencial de vaga para pessoa com deficiência",
  "Hur ansöker man om parkeringstillstånd för rörelsehindrade?",
  "障害者用駐車場利用証 申請方法",
  "장애인 주차표지 발급 신청 방법",
  "如何申請身心障礙者停車識別證",
  "如何申请残疾人停车证",
  "วิธีสมัครใบอนุญาตจอดรถสำหรับผู้พิการ",
  "Cách xin thẻ đỗ xe dành cho người khuyết tật",
  "Як оформити перепустку для паркування для людей з інвалідністю",
  "Как оформить парковочное разрешение для инвалидов",
  "How to apply for a disabled parking permit",
  "How can I request a disability parking placard?"
])('published permit guidance for %s', text => {
  const base = {intent: 'permit_application', labels: ['government-services', 'accessibility'], location_needed: false,
    selection: 'all', resultKind: 'generic', slots: [{name: 'permit', value: 'permit'}]};
  expect(instructionIntent(base, text).resultKind).toBe('article');
  for (const extra of [{location_needed: true}, {where: {kind: 'nearby'}}, {when: {start: 'tomorrow'}},
    {slots: [...base.slots, {name: 'provider', value: 'Example'}]}, {labels: [...base.labels, 'booking']}]) {
    const specific = {...base, ...extra};
    expect(instructionIntent(specific, text)).toBe(specific);
  }
  expect(instructionIntent(base, 'Order a wedding cake')).toBe(base);
  expect(instructionIntent(base, 'Submit a parking application')).toBe(base);
});

it.each([
  "Cost of a three tier wedding cake",
  "Kosten für eine dreistöckige Hochzeitstorte",
  "Prix d'un gâteau de mariage à trois étages",
  "Cuánto cuesta una tarta de boda de tres pisos",
  "Costo di una torta nuziale a tre piani",
  "Custo de um bolo de casamento de três andares",
  "Kostnad för en trevånings bröllopstårta",
  "3段のウェディングケーキの費用",
  "3단 웨딩케이크 가격",
  "三層婚禮蛋糕的價格",
  "三层婚礼蛋糕的价格",
  "ราคาเค้กแต่งงานสามชั้นเท่าไหร่",
  "Скільки коштує триярусний весільний торт",
  "Giá một chiếc bánh cưới ba tầng",
  "Сколько стоит трёхъярусный свадебный торт",
  "How much does a custom wedding cake cost?"
])('published cake guidance for %s', text => {
  const base = {intent: 'price_lookup', labels: ['product-catalog'], location_needed: false,
    selection: 'all', resultKind: 'product', slots: [{name: 'cake', value: 'cake'}]};
  expect(instructionIntent(base, text).resultKind).toBe('article');
  for (const extra of [{location_needed: true}, {where: {kind: 'nearby'}}, {when: {start: 'tomorrow'}},
    {slots: [...base.slots, {name: 'provider', value: 'Example'}]}, {labels: [...base.labels, 'booking']}]) {
    const specific = {...base, ...extra};
    expect(instructionIntent(specific, text)).toBe(specific);
  }
  expect(instructionIntent(base, 'Order a wedding cake')).toBe(base);
  expect(instructionIntent(base, 'Submit a parking application')).toBe(base);
});

test.each('en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' '))('grocery promotion browsing in %s', language => {
  const request = {language, intent: 'coupon_search', resultKind: 'product', selection: 'all',
    labels: ['coupons', 'grocery-shopping'], slots: [{name: 'store_type', value: 'supermarket'}],
    where: {kind: 'place'}, when: {text: 'this week'}};
  const sale = {apiHost: 'store.test', tools: [{name: 'list_sale_content'}]};
  const product = {apiHost: 'catalog.test', tools: [{name: 'search_products'}]};
  const sites = [sale, product];
  expect(preferReadTools(sites, request, [])).toEqual([sale]);
  expect(preferReadTools(sites, {...request, intent: 'promotion_search'}, [])).toEqual([sale]);
  expect(preferReadTools(sites, request, [product.apiHost])).toEqual(sites);
  expect(preferReadTools([product], request, [])).toEqual([product]);
  expect(preferReadTools(sites, {...request, slots: [{name: 'product', value: 'tea'}]}, [])).toEqual(sites);
  expect(preferReadTools(sites, {...request, intent: 'product_search'}, [])).toEqual(sites);
});

test.each([
  'compare sneakers', 'Sneaker vergleichen', 'prix des baskets', 'zapatillas deportivas',
  'sneakers economiche', 'preços de tênis', 'billiga sneakers', 'スニーカー', '운동화',
  '運動鞋', '运动鞋', 'รองเท้าผ้าใบ', 'giày sneaker', 'кросівки', 'кроссовки',
])('French sneaker search respects product constraints for %s', requestText => {
  const request = {requestText, intent: 'product_comparison', resultKind: 'product',
    labels: ['shopping', 'product-search'], selection: 'all', location_needed: false, language: 'fr'};
  expect(catalogHints([], request, 'FR')).toContain('www.nike.com');
  expect(catalogHints([], request, 'CA')).not.toContain('www.nike.com');
  for (const change of [{selection: 'explicit'}, {intent: 'repair'}, {where: {kind: 'current'}},
    {when: {text: 'today'}}, {slots: [{name: 'brand'}]}, {requestText: 'baskets Adidas'},
    {language: 'en', requestText: 'storage baskets'}, {requestText: 'baskets occasion'}]) {
    expect(catalogHints([], {...request, ...change}, 'FR')).not.toContain('www.nike.com');
  }
});

describe('mentor guidance', () => {
  const intent = {intent: 'mentor_search', labels: ['mentorship', 'careers'],
    location_needed: false, selection: 'all', slots: [], resultKind: 'generic'};
  test.each(['How can I find a mentor?', 'Как мне найти наставника?', 'Como encontrar mentores?',
    'メンターの探し方', '如何找导师'])('%s', text => {
    expect(instructionIntent(intent, text)).toMatchObject({resultKind: 'article', query: text});
  });
  test.each(['Find a mentor', 'How to contact a mentor', 'How to find mentors on LinkedIn',
    'Как найти наставника завтра'])('preserves %s', text => {
    expect(instructionIntent(intent, text)).toBe(intent);
  });
  for (const constraint of [{selection: 'explicit'}, {where: {kind: 'current'}},
    {when: {text: 'today'}}, {slots: [{name: 'network', value: 'ACM'}]}]) {
    test(JSON.stringify(constraint), () => {
      const request = {...intent, ...constraint};
      expect(instructionIntent(request, 'How to find mentors')).toBe(request);
    });
  }
});

it.each([
  "How much do progressive lenses cost",
  "Was kosten Gleitsichtgläser",
  "Combien coûtent les verres progressifs ?",
  "¿Cuánto cuestan las lentes progresivas?",
  "Quanto costano le lenti progressive?",
  "Quanto custam lentes multifocais?",
  "Hur mycket kostar progressiva glas",
  "累進レンズの値段はいくら？",
  "다초점 렌즈 가격은 얼마인가요",
  "漸進式鏡片多少錢",
  "渐进式镜片多少钱",
  "เลนส์โปรเกรสซีฟราคาเท่าไหร่",
  "Tròng kính đa tròng giá bao nhiêu",
  "Скільки коштують прогресивні лінзи",
  "Сколько стоят прогрессивные линзы",
  "Average price of bifocal lenses"
])('distinguishes lens estimates from shopping in %s', text => {
  const input = {intent: 'product_search', resultKind: 'product', selection: 'all',
    labels: ['health', 'pricing', 'shopping'], location_needed: false,
    slots: [{name: 'product', value: text}]};
  expect(instructionIntent(input, text)).toMatchObject({intent: 'service_cost_guide', query: text});
  for (const extra of [{where: 'Rome'}, {who: 'Store'}, {when: 'today'}, {how: 'delivery'}]) {
    expect(instructionIntent({...input, ...extra}, text).intent).toBe(input.intent);
  }
  for (const suffix of [' at Store', ' under $200', ' near me', ' buy online']) {
    expect(instructionIntent(input, text + suffix)).toBe(input);
  }
});

test.each([
  "Durchschnittspreis für Damenhaarschnitt und Färben",
  "Prix moyen d'une coupe et couleur pour femme",
  "Precio medio de un corte y color de pelo de mujer",
  "Prezzo medio di taglio e colore donna",
  "Preço médio de corte e coloração feminina",
  "Genomsnittligt pris för damklippning och färgning",
  "女性のカット＋カラーの平均料金",
  "여성 커트 및 염색 평균 가격",
  "女生剪髮加染髮的平均價格",
  "女士剪发和染发的平均价格",
  "ราคาเฉลี่ยของการตัดและทำสีผมผู้หญิง",
  "Giá trung bình cắt và nhuộm tóc nữ",
  "Середня ціна стрижки і фарбування для жінок",
  "Средняя цена женской стрижки и окрашивания",
  "Average price of a women's haircut and color",
  "Typical cost of a plumbing service"
])('uses published service averages for %s', text => {
  const input = {intent: 'service_price_lookup', resultKind: 'generic', selection: 'all',
    location_needed: false, labels: ['consumer-prices', 'business-directory'], slots: [{name: 'service'}]};
  expect(instructionIntent(input, text)).toMatchObject({intent: 'service_cost_guide', query: text});
  for (const change of [{where: 'Rome'}, {who: 'Salon'}, {when: 'today'}, {how: 'under 5000'},
    {labels: ['booking', 'pricing']}, {slots: [...input.slots, {name: 'provider'}]}]) {
    const specific = {...input, ...change};
    expect(instructionIntent(specific, text)).toBe(specific);
  }
  expect(instructionIntent(input, text + ' at Salon')).toBe(input);
});

test.each([["fr", "Meilleurs spas d'hôtel pour un week-end détente"], ["it", "Migliori spa in hotel per un weekend fuori"], ["pt", "Melhores spas de hotéis para um fim de semana fora"], ["sv", "Bästa hotellspa för en helgresa"], ["ja", "週末旅行におすすめのホテルスパ"], ["ko", "주말 여행용 호텔 스파 추천"], ["zh-hant", "週末小旅行最適合的飯店SPA"], ["zh", "周末短途游的最佳酒店水疗"], ["th", "สปาในโรงแรมที่ดีที่สุดสำหรับทริปสุดสัปดาห์"], ["vi", "Spa khách sạn tốt nhất cho kỳ nghỉ cuối tuần"], ["uk", "Найкращі SPA в готелях для вихідних поїздки"], ["ru", "Лучшие спа при отелях для выходных"], ["en", "Best hotel spas for a weekend away"], ["de", "Beste Hotel-Spas für ein Wochenende"], ["es", "Mejores spas de hotel para una escapada de fin de semana"]])('matches only available spa guide editions in %s', (language, requestText) => {
  const phrase = requestText.split(' ').slice(-2).join(' ');
  const input = {language, requestText, intent: 'hotel_spa_search', resultKind: 'place',
    labels: ['recommendations', 'hotels'], selection: 'all', location_needed: false,
    when: {text: phrase}, slots: [{name: 'trip_type', value: phrase}, {name: 'amenity', value: 'spa'}]};
  const edition = language.split('-')[0];
  expect(discoverySetting(input)?.host).toBe(['ko', 'th'].includes(edition) ? undefined : edition + '.wikivoyage.org');
  for (const change of [{when: {text: phrase, start: '2027-01-01'}}, {where: 'Paris'},
    {selection: 'explicit'}, {requestText: requestText + ' Hilton'}, {requestText: requestText + ' book'}]) {
    expect(discoverySetting({...input, ...change})).toBeUndefined();
  }
});

describe('family travel document supplements', () => {
  const request = {intent: 'travel_documents', resultKind: 'article', labels: ['travel'],
    location_needed: false, selection: 'single', slots: [{name: 'traveler', value: 'child'}],
    requestText: 'Which papers do minors need abroad?'};
  const guide = 'en.wikivoyage.org';
  test.each(['children', 'Kindern', 'enfants', 'menores', 'bambini', 'crianças', 'barn',
    '子供', '어린이', '孩子', '兒童', 'เด็ก', 'детьми', 'дитиною', 'trẻ em'])('%s', term => {
    expect(catalogHints(['www.egov.kz'], {...request, requestText: term}, 'KZ', 5))
      .toEqual(['www.egov.kz', guide]);
  });
  test('preserves scope and capacity', () => {
    expect(catalogHints([], request, 'GB', 5)).toContain(guide);
    expect(catalogHints(['www.egov.kz'], request, 'KZ', 1)).toEqual(['www.egov.kz']);
    for (const patch of [{where: {kind: 'place'}}, {when: {start: 'tomorrow'}},
      {selection: 'named'}, {slots: [{name: 'passport_number'}]}, {intent: 'passport_application'},
      {requestText: 'Renew child passport'}, {requestText: 'Adult documents'}]) {
      expect(catalogHints([], {...request, ...patch}, 'KZ', 5)).not.toContain(guide);
    }
  });
});

test('general retirement guidance leaves concrete financial requests intact', () => {
  const input = {intent: 'retirement_planning', labels: ['retirement-planning'], selection: 'single',
    location_needed: false, where: null, slots: [], resultKind: 'generic'};
  const question = 'How much should I save to retire comfortably?';
  for (const text of [
    "Wie viel Geld brauche ich, um komfortabel in Rente zu gehen?",
    "De combien d'argent ai-je besoin pour prendre une retraite confortable ?",
    "¿Cuánto dinero necesito para jubilarme cómodamente?",
    "Quanti soldi servono per andare in pensione serenamente?",
    "Quanto dinheiro preciso para me aposentar com conforto",
    "여유롭게 은퇴하려면 얼마가 필요해",
    "退休後生活舒適需要多少錢？",
    "舒适退休需要多少钱？",
    "ฉันต้องมีเงินเท่าไหร่จึงจะเกษียณได้อย่างสบาย",
    "Cần bao nhiêu tiền để nghỉ hưu thoải mái?",
    "Скільки грошей потрібно, щоб комфортно вийти на пенсію?",
    "Сколько денег нужно, чтобы комфортно выйти на пенсию?",
    "How much money do I need to retire comfortably",
    "Hur mycket pengar behöver jag för att kunna gå i pension bekvämt?",
    "ゆとりある老後にはいくら必要？",
    question,
  ]) expect(instructionIntent(input, text).resultKind).toBe('article');
  for (const extra of [' at 60', ' in London', ' today', ' using Fidelity', ' calculator']) {
    expect(instructionIntent(input, question + extra)).toBe(input);
  }
  const specific = {...input, slots: [{name: 'income', value: 'monthly'}]};
  expect(instructionIntent(specific, question)).toBe(specific);
});

test.each([
  ["en", "Meal kits for vegetarians and vegans", "Healthy low calorie meal kits for weight loss"],
  ["de", "Meal Kits für Vegetarier und Veganer", "Gesunde kalorienarme Meal Kits zum Abnehmen"],
  ["fr", "Kits repas pour végétariens et véganes", "Kits repas sains et hypocaloriques pour perdre du poids"],
  ["es", "Cajas de comida para cocinar para vegetarianos y veganos", "Cajas de comida saludables y bajas en calorías para adelgazar"],
  ["it", "Meal kit per vegetariani e vegani", "Meal kit sani e ipocalorici per dimagrire"],
  ["pt", "Kits de refeição para vegetarianos e veganos", "Kits de refeição saudáveis e low calorie para emagrecer"],
  ["sv", "Matkassar för vegetarianer och veganer", "Hälsosamma lågkaloriska matkassar för viktminskning"],
  ["ja", "ベジタリアン・ヴィーガン向けのミールキット", "体重管理向けの低カロリーヘルシーミールキット"],
  ["ko", "채식주의자와 비건을 위한 밀키트", "체중 감량을 위한 저칼로리 건강 밀키트"],
  ["zh-hant", "適合素食者與純素者的食材包", "適合減重的低卡健康食材包"],
  ["zh", "适合素食者和纯素者的食材包", "有助减重的低卡食材包"],
  ["th", "มีลคิทสำหรับมังสวิรัติและวีแกน", "มีลคิทแคลอรีต่ำและเพื่อสุขภาพสำหรับลดน้ำหนัก"],
  ["vi", "Bộ nguyên liệu nấu ăn cho người ăn chay và thuần chay", "Bộ nguyên liệu nấu ăn healthy ít calo để giảm cân"],
  ["uk", "Набори для приготування страв для вегетаріанців і веганів", "Здорові низькокалорійні набори для схуднення"],
  ["ru", "Наборы для вегетарианцев и веганов", "Полезные низкокалорийные наборы для похудения"],
  ['en', 'Compare vegan meal kits', 'Low-calorie meal kit services'],
])('meal kit service discovery in %s', (language, plant, calorie) => {
  const request = {language, intent: 'meal_kit_search', labels: ['meal-kits'], selection: 'all',
    resultKind: 'product', location_needed: false, requestText: plant};
  for (const requestText of [plant, calorie]) {
    expect(discoverySetting({...request, requestText})?.tool).toBe('search_apps');
  }
  for (const change of [{intent: 'recipe_search'}, {selection: 'explicit'}, {where: {kind: 'current'}},
    {when: {text: 'today'}}, {slots: [{name: 'allergy'}]}, {requestText: 'HelloFresh vegan kits'},
    {requestText: 'nut free vegan meal kits'}, {requestText: 'vegetarian kits under 40'}]) {
    expect(discoverySetting({...request, ...change})).toBeUndefined();
  }
});

test('Ukrainian area rentals can discover listing search alongside classifieds', () => {
  const request = {
    intent: 'apartment_rental', resultKind: 'place', selection: 'all', slots: [],
    location_needed: false, labels: ['marketplace'], language: 'uk',
    where: {kind: 'place', places: [{role: 'area', name: 'Львові'}]},
    requestText: 'Шукаю квартиру з сусідами у Львові',
  };
  for (const language of ['en', 'de', 'fr', 'es', 'it', 'pt', 'sv', 'ja', 'ko', 'zh-Hant',
    'zh-Hans', 'th', 'vi', 'uk', 'ru']) {
    const typed = {...request, language, slots: [
      {name: 'rental_type', value: 'спільна оренда'}, {name: 'property_type', value: 'квартира'},
    ]};
    expect(catalogHints(['olx.ua'], typed, 'UA', 5)).toEqual(['dom.ria.com', 'olx.ua']);
    for (const change of [{who: 'agency'}, {selection: 'explicit'}, {when: {text: 'today'}},
      {slots: [...typed.slots, {name: 'budget'}]}, {slots: [{name: 'property_type'}]},
      {requestText: 'Rent on OLX'}, {where: null}]) {
      expect(discoverySetting({...typed, ...change}, 'UA')).toBeUndefined();
    }
  }
  expect(catalogHints(['olx.ua'], request, 'UA', 5)).toContain('dom.ria.com');
  expect(discoverySetting(request, 'PL')).toBeUndefined();
  for (const change of [{selection: 'explicit'}, {intent: 'apartment_purchase'},
    {when: {text: 'завтра'}}, {slots: [{name: 'budget'}]}, {where: null},
    {requestText: 'Квартири на OLX у Львові'}]) {
    expect(discoverySetting({...request, ...change}, 'UA')).toBeUndefined();
  }
});

test('general monthly sport plans can carry a local-services label', () => {
  const input = {intent: 'membership_pricing', selection: 'all', resultKind: 'product',
    location_needed: false, labels: ['sports', 'pricing', 'local-services'],
    slots: [{name: 'sport', value: 'boxing'}, {name: 'plan', value: 'monthly pass'}]};
  const text = 'What does a monthly pass for boxing cost?';
  expect(instructionIntent(input, text)).toMatchObject({intent: 'service_cost_guide', query: text});
  for (const extra of [{where: 'Berlin'}, {who: 'Club'}, {when: 'today'}, {labels: [...input.labels, 'booking']}]) {
    expect(instructionIntent({...input, ...extra}, text).intent).toBe(input.intent);
  }
});

test('public parking appeals retain jurisdiction and exclude payment options', () => {
  const input = {intent: 'parking_ticket_appeal', selection: 'single', resultKind: 'article',
    location_needed: false, labels: ['parking', 'government-services', 'penalties', 'forms', 'parking-fees', 'country-sg'], slots: []};
  expect(instructionIntent(input, 'How can I contest a parking fine?').labels)
    .toEqual(['parking', 'government-services', 'penalties', 'country-sg', 'articles', 'help-center']);
  expect(instructionIntent(input, 'Appeal ticket 123')).toBe(input);
});

test('medical appointment discovery keeps named and mixed studio catalogs', () => {
  const request = {intent: 'appointment_booking', selection: 'all', labels: ['find-doctors', 'medical-specialties']};
  const studio = {apiHost: 'studio.test', tools: [{name: 'list_studio_classes'}]};
  const mixed = {apiHost: 'mixed.test', tools: [...studio.tools, {name: 'list_appointment_types'}]};
  expect(preferReadTools([studio, mixed], request, [])).toEqual([mixed]);
  expect(preferReadTools([studio, mixed], request, [studio.apiHost])).toContain(studio);
  expect(preferReadTools([studio, mixed], {...request, intent: 'class_search'}, [])).toContain(studio);
});

test('monthly plan slots may use a different grammatical case', () => {
  const input = {intent: 'membership_pricing', selection: 'all', resultKind: 'product',
    location_needed: false, labels: ['sports', 'pricing', 'local-services'],
    slots: [{name: 'sport', value: 'бокс'}, {name: 'plan', value: 'місячний абонемент'}]};
  expect(instructionIntent(input, 'Ціна місячного абонемента на бокс').intent).toBe('service_cost_guide');
});

test('elder_care_cost_comparison preserves constrained requests', () => {
  const base = {intent: 'elder_care_cost_comparison', location_needed: false, where: null,
    labels: ['home-care', 'nursing-homes'], selection: 'all', resultKind: 'generic', slots: []};
  for (const question of [
    "Compare costs of nursing homes and home care",
    "Kosten von Pflegeheimen und häuslicher Pflege vergleichen",
    "Comparer les coûts des maisons de retraite et des soins à domicile",
    "Comparar costes de residencias de mayores y cuidado a domicilio",
    "Comparar custos de casa de repouso e cuidador em casa",
    "Jämför kostnader för vårdhem och hemtjänst",
    "老人ホームと在宅介護の費用を比較",
    "요양원과 재가 요양 비용 비교",
    "比較安養院與居家照護的費用",
    "比较疗养院与居家护理的费用",
    "เปรียบเทียบค่าใช้จ่ายบ้านพักคนชราและบริการดูแลที่บ้าน",
    "So sánh chi phí viện dưỡng lão và chăm sóc tại nhà",
    "Порівняння вартості пансіонатів і догляду вдома",
    "Сравнить стоимость домов престарелых и ухода на дому",
    "Confronta i costi di una casa di riposo e dell'assistenza domiciliare",
    "Compare home care and nursing home costs",
  ]) {
    expect(instructionIntent(base, question)).toMatchObject({resultKind: 'article'});
    for (const constraint of [{location_needed: true}, {where: 'Paris'}, {when: 'today'},
      {selection: 'named'}, {slots: [{name: 'provider', value: 'Sunrise'}]}]) {
      const specific = {...base, ...constraint};
      expect(instructionIntent(specific, question)).toBe(specific);
    }
    expect(instructionIntent(base, question + ' at example.com')).toBe(base);
  }
});

test('passport_replacement_time preserves constrained requests', () => {
  const base = {intent: 'passport_replacement_time', location_needed: false, where: null,
    labels: ['passports', 'government-services'], selection: 'single', resultKind: 'generic', slots: []};
  for (const question of [
    "How long does passport renewal take",
    "Wie lange dauert die Passverlängerung",
    "Combien de temps prend le renouvellement d'un passeport",
    "Cuánto tarda la renovación del pasaporte",
    "Quanto tempo ci vuole per rinnovare il passaporto",
    "Quanto tempo leva para renovar o passaporte",
    "Hur lång tid tar det att förnya pass",
    "パスポート更新にかかる期間",
    "여권 재발급에 얼마나 걸리나요?",
    "護照換發需要多久時間？",
    "护照换发需要多长时间",
    "การต่ออายุพาสปอร์ตใช้เวลานานเท่าไร",
    "Gia hạn hộ chiếu mất bao lâu",
    "Сколько занимает замена паспорта",
    "Скільки триває поновлення паспорта",
    "Passport replacement processing time",
  ]) {
    expect(instructionIntent(base, question)).toMatchObject({resultKind: 'article'});
    for (const constraint of [{location_needed: true}, {where: 'Paris'}, {when: 'today'},
      {selection: 'named'}, {slots: [{name: 'provider', value: 'Sunrise'}]}]) {
      const specific = {...base, ...constraint};
      expect(instructionIntent(specific, question)).toBe(specific);
    }
    expect(instructionIntent(base, question + ' at example.com')).toBe(base);
  }
});

test.each('en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' '))(
  'regional power status prefers a regional tool over generic uptime (%s)', language => {
    const input = {language, labels: ['outages'], intent: 'power_outage_check',
      where: {kind: 'place'}, selection: 'all', slots: []};
    const generic = Array.from({length: defaultSites}, (_, i) =>
      ({apiHost: 'status' + i, tools: [{name: 'get_service_status'}]}));
    const grid = {apiHost: 'grid', tools: [{name: 'get_power_outage_near_me'}, {name: 'get_outages_by_region'}]};
    const sites = [...generic, grid];
    for (const intent of ['power_outage', 'power_outage_check', 'power_outage_status']) {
      expect(preferReadTools(sites, {...input, intent}, []).slice(0, defaultSites))
        .toEqual([grid, ...generic.slice(1)]);
    }
    expect(preferReadTools(sites, input, ['status0'])).toEqual(sites);
    for (const change of [{intent: 'service_status'}, {where: null}, {slots: [{name: 'utility'}]}])
      expect(preferReadTools(sites, {...input, ...change}, [])).toEqual(sites);
    for (const other of [{...grid, satisfied: false}, {...grid, tools: grid.tools.slice(0, 1)}])
      expect(preferReadTools([...generic, other], input, []).slice(0, defaultSites)).toEqual(generic);
  });

test('lineup announcements use news while ticket and local searches retain event tools', () => {
  const base = {intent: 'event_search', resultKind: 'generic', selection: 'all', location_needed: false,
    where: null, labels: ['events', 'concerts'], slots: [{name: 'genre', value: 'electronic'}]};
  for (const text of [
    "Line-up annoncé du prochain grand festival d'électro",
    "Cartel anunciado del próximo gran festival de música electrónica",
    "Line-up annunciato per il prossimo grande festival elettronico",
    "Line-up anunciado para o próximo grande festival de música eletrônica",
    "Lineup släppt för nästa stora elektroniska festival",
    "次の大型エレクトロニックフェスのラインナップ発表",
    "다음 대형 일렉트로닉 페스티벌 라인업 발표",
    "下一場大型電子音樂節陣容公布",
    "下一场大型电子音乐节阵容公布",
    "ประกาศรายชื่อศิลปินของเทศกาลดนตรีอิเล็กทรอนิกส์ครั้งใหญ่ครั้งถัดไป",
    "Danh sách nghệ sĩ lễ hội điện tử lớn sắp tới được công bố",
    "Оголошено склад наступного великого електронного фестивалю",
    "Объявлен состав следующего крупного фестиваля электронной музыки",
    "Lineup announced for the next big electronic festival",
    "Line-up des nächsten großen Elektro-Festivals veröffentlicht",
    "Festival lineup revealed"
]) {
    expect(instructionIntent(base, text)).toMatchObject({intent: 'lineup_announcement', resultKind: 'article'});
    for (const constraint of [{selection: 'named'}, {where: 'Rome'}, {when: 'Friday'},
      {labels: ['events', 'tickets']}, {slots: [{name: 'artist', value: 'Muse'}]}]) {
      const specific = {...base, ...constraint};
      expect(instructionIntent(specific, text)).toBe(specific);
    }
  }
  for (const text of ['Buy tickets for the announced lineup', 'Upcoming festival lineup', 'Festival dates announced']) {
    expect(instructionIntent(base, text)).toBe(base);
  }
});

test('Canadian startup financing research preserves lender and application constraints', () => {
  const request = {intent: 'business_loan_search', labels: ['business-lending', 'loans'],
    language: 'en', selection: 'all', resultKind: 'product', location_needed: false,
    slots: [{name: 'borrower_type', value: 'new owners'}, {name: 'loan_type', value: 'business loan'}],
    requestText: 'Compare small business loans for startups'};
  expect(discoverySetting(request, 'CA')).toMatchObject({host: 'www.nerdwallet.com',
    tool: 'search_articles', supplemental: true});
  const generic = {...request, labels: ['finance', 'payments'], resultKind: 'generic',
    slots: [{name: 'business_stage', value: 'new owners'}],
    requestText: 'Find business loans for new business owners'};
  expect(catalogHints([], generic, 'CA', 5)).toContain('www.nerdwallet.com');
  for (const language of ['de','fr','es','it','pt','sv','ja','ko','zh-Hant','zh','th','vi','uk','ru']) {
    expect(discoverySetting({...generic, language}, 'CA')).toBeUndefined();
  }
  expect(discoverySetting({...generic, requestText: 'Compare business loans'}, 'CA')).toBeUndefined();
  for (const override of [{selection: 'explicit'}, {when: {text: 'today'}}, {language: 'sv'},
    {slots: [{name: 'amount'}]}, {where: {kind: 'current'}}, {intent: 'loan_application'},
    {requestText: 'RBC startup loans'}, {requestText: 'Apply for a startup loan'}]) {
    expect(discoverySetting({...request, ...override}, 'CA')).toBeUndefined();
  }
  expect(discoverySetting(request, 'SE')).toBeUndefined();
});

test('local matchmaking agencies can use directory discovery without profile or location overrides', () => {
  const request = {
    intent: 'matchmaking_service', resultKind: 'generic', selection: 'all',
    labels: ['matchmaking', 'online-dating'], slots: [], location_needed: true,
    where: {kind: 'current', places: []},
  };
  const directory = 'nominatim.openstreetmap.org';
  for (const language of ['en','de','fr','es','it','pt','sv','ja','ko','zh-Hant','zh','th','vi','uk','ru']) {
    expect(catalogHints([], {...request, language}, null, 5)).toContain(directory);
  }
  expect(catalogHints(['example.org'], request, null, 5)).not.toContain(directory);
  for (const change of [{intent: 'profile_search'}, {when: {text: 'today'}},
    {slots: [{name: 'age', value: '30'}]}, {where: {kind: 'place'}}, {location_needed: false}]) {
    expect(catalogHints([], {...request, ...change}, null, 5)).not.toContain(directory);
  }
  const metadata = {apiHost: 'example.org', tools: [{name: 'get_map_style'}]};
  const wrong = {apiHost: directory, tools: [{name: 'reverse'}]};
  const near = {apiHost: 'photon.komoot.io', tools: [{name: 'search_places_near'}]};
  const sites = [metadata, wrong, near];
  expect(preferReadTools(sites, request, [])).toEqual([near, metadata, wrong]);
  expect(preferReadTools(sites, request, ['example.org'])).toEqual(sites);
  expect(catalogHints([], request, null, 1)).toEqual([directory]);
});

describe('US home care cost guides', () => {
  const input = {
    intent: 'home_care_cost', language: 'en', labels: ['home-care'],
    location_needed: false, resultKind: 'generic', selection: 'all',
    slots: [{name: 'care_type', value: 'nursing'}],
    requestText: 'Hourly rates for home nursing care',
  };
  test.each([input.requestText, 'How much does in-home care cost?', 'Price of nursing care at home'])(
    'supplements general research for %s', requestText => {
      expect(discoverySetting({...input, requestText}, 'US')).toMatchObject({
        host: 'www.nerdwallet.com', tool: 'search_articles', supplemental: true,
      });
    });
  test.each([
    {requestText: 'Book home care today'}, {requestText: 'Home care price quote'},
    {requestText: 'Medicare home care costs'}, {requestText: 'NerdWallet home care rates'},
    {intent: 'home_care_booking'}, {location_needed: true}, {where: {kind: 'place'}},
    {when: {text: 'Friday'}}, {slots: [{name: 'zip', value: '60601'}]},
  ])('leaves constrained searches alone %j', change => {
    expect(discoverySetting({...input, ...change}, 'US')).toBeUndefined();
  });
  test('respects market and article language', () => {
    expect(discoverySetting(input, 'CA')).toBeUndefined();
    for (const language of 'de fr es it pt zh-hant zh th vi uk ru sv ja ko'.split(' ')) {
      expect(discoverySetting({...input, language}, 'US')).toBeUndefined();
    }
  });
});

test('terrain climate research keeps the season in the question without a forecast interval', () => {
  for (const season of ['in summer','im Sommer','en été','en verano',"d'estate",'no verão','på sommaren',
    '夏','여름','夏天','ช่วงฤดูร้อน','vào mùa hè','влітку','летом']) {
    const base = {intent: 'climate_info', selection: 'single', resultKind: 'generic',
      labels: ['weather', 'forecasts', 'climate-data'], location_needed: false,
      slots: [{name: 'terrain', value: 'desert'}], when: {text: season}};
    const question = 'Typical desert temperatures ' + season;
    expect(instructionIntent(base, question)).toMatchObject({when: null, what: question, resultKind: 'article'});
    for (const text of [question + ' 2028', 'Forecast ' + question, 'https://example.org ' + question])
      expect(instructionIntent(base, text)).toBe(base);
    for (const extra of [{where: 'Madrid'}, {when: {text: 'next summer'}}, {slots: []}]) {
      const scoped = {...base, ...extra};
      expect(instructionIntent(scoped, question)).toBe(scoped);
    }
  }
});

test('membership help drops account operations only for unscoped advice', () => {
  const base = {intent: 'membership_cancellation', labels: ['memberships', 'subscriptions',
    'membership-plans', 'account-management', 'gym-directory'], location_needed: false,
    selection: 'single', slots: [], resultKind: 'article'};
  const question = 'Cómo darme de baja de un club';
  expect(instructionIntent(base, question).labels).toEqual(['memberships','subscriptions','help-center','articles']);
  expect(instructionIntent({...base, slots: [{name: 'provider', value: 'Club'}]}, question).labels)
    .toContain('account-management');
  expect(instructionIntent(base, 'Cancelar mi membresía')).toBe(base);
});

test.each([
  ['de', 'Beste Meal-Kit-Abos vergleichen'],
  ['fr', 'Comparer les meilleurs abonnements de kits repas'],
  ['es', 'Comparar las mejores suscripciones de kits de comida'],
  ['it', 'Confronto tra i migliori abbonamenti a kit pasto'],
  ['pt', 'Compare as melhores assinaturas de kits de refeição'],
  ['sv', 'Jämför de bästa matkassprenumerationerna'],
  ['ja', 'おすすめのミールキットのサブスクを比較'],
  ['ko', '최고의 밀키트 구독 서비스 비교'],
  ['zh-hant', '比較最好的食材包訂閱服務'],
  ['zh', '比较最佳食材包订阅服务'],
  ['th', 'เปรียบเทียบบริการมีลคิทที่ดีที่สุด'],
  ['uk', 'Порівняти найкращі підписки на набори продуктів для готування'],
  ['ru', 'Сравнить лучшие подписки на наборы для готовки'],
  ['en', 'Compare the best meal kit subscriptions'],
  ['vi', 'So sánh các gói đăng ký bộ nguyên liệu nấu ăn tốt nhất'],
  ['en', 'Compare meal-kit subscriptions'],
  ['ru', 'Лучшие подписки на наборы для готовки'],
])('discover meal kit subscription providers in %s', (language, requestText) => {
  const request = {language, requestText, intent: 'subscription_comparison', selection: 'best',
    location_needed: false, resultKind: 'product', labels: ['meal-plans', 'subscriptions']};
  expect(discoverySetting(request)?.tool).toBe('search_apps');
  for (const extra of [{selection: 'explicit'}, {when: {text: 'today'}}, {where: {kind: 'current'}},
    {intent: 'cancel_subscription'}, {slots: [{name: 'budget'}]}, {requestText: requestText + ' HelloFresh'},
    {requestText: requestText + ' under 40'}]) {
    expect(discoverySetting({...request, ...extra})).toBeUndefined();
  }
});

test.each(['How can I apply?', 'Wie beantrage ich das?', 'Comment demander ?', 'Cómo solicitar',
  'Come richiedere', 'Como solicitar', 'Hur ansöker jag?', '申請方法', '신청 방법', '如何申請',
  '如何申请', 'วิธีขอ', 'Cách xin', 'Як оформити', 'Как оформить'])('application guidance preserves eligibility for %s', question => {
  for (const input of [
    {intent: 'passport_application', labels: ['passports', 'official-forms'], resultKind: 'generic',
      slots: [{name: 'applicant_age', value: 'teen'}, {name: 'application_type', value: 'first'}]},
    {intent: 'driving_permit_application', labels: ['government-services', 'documentation'], resultKind: 'article',
      slots: [{name: 'document', value: 'international driving permit'}]},
  ]) {
    const request = {...input, location_needed: false, selection: 'single'};
    const guide = instructionIntent(request, question);
    expect(guide.labels).toContain('knowledge-base');
    expect(guide.slots).toEqual(request.slots);
    for (const change of [{selection: 'named'}, {where: {kind: 'current'}}, {when: {text: 'today'}},
      {slots: [{name: 'provider', value: 'agency'}]}]) {
      const constrained = {...request, ...change};
      expect(instructionIntent(constrained, question)).toBe(constrained);
    }
    expect(instructionIntent(request, 'Book an appointment')).toBe(request);
  }
});

test('loan documentation and eligibility guidance retain the product and credit constraints', () => {
  const docs = {intent: 'loan_requirements', labels: ['personal-loans', 'loans', 'documentation', 'finance'],
    location_needed: false, selection: 'all', resultKind: 'article', slots: [{name: 'loan_type', value: 'personal'}]};
  const eligibility = {...docs, intent: 'card_loan_search', labels: ['articles', 'loans', 'interest-rates'],
    slots: [...docs.slots, {name: 'credit_history', value: 'poor'}]};
  for (const [request, text] of [[docs, 'Documenti richiesti'], [docs, 'Documentos necesarios'],
    [eligibility, '信用情報に傷がある場合の申請方法'], [eligibility, 'How can I qualify?']] as const) {
    const result = instructionIntent(request, text);
    expect(result.labels).toContain('help-center');
    expect(result.slots).toEqual(request.slots);
    for (const extra of [{selection: 'named'}, {when: {text: 'today'}}, {location_needed: true},
      {slots: [{name: 'lender', value: 'bank'}]}, {resultKind: 'financial'}]) {
      const constrained = {...request, ...extra};
      expect(instructionIntent(constrained, text)).toBe(constrained);
    }
  }
  expect(instructionIntent(eligibility, 'Compare card loan rates')).toBe(eligibility);
});

test.each([
  'Affordable trainers under $120', 'Sneaker unter 90 Euro', 'baskets à moins de 80 €',
  'zapatillas deportivas económicas', 'sneakers economiche', 'preços de tênis',
  'billiga sneakers', 'スニーカーの価格比較', '운동화 비교', '運動鞋比價', '运动鞋比价',
  'เปรียบเทียบรองเท้าผ้าใบ', 'giày sneaker', 'кросівки', 'кроссовки',
])('Australian footwear comparison supplement for %s', requestText => {
  const request = {requestText, intent: 'product_search', resultKind: 'product',
    selection: 'best', labels: ['shopping', 'sneakers', 'price-comparison'],
    language: requestText.startsWith('baskets') ? 'fr' : 'en', location_needed: false,
    slots: [{name: 'price_max', value: '100'}, {name: 'product', value: 'sneakers'}]};
  expect(catalogHints([], request, 'AU')).toContain('www.nike.com');
  for (const change of [{selection: 'explicit'}, {when: {text: 'today'}}, {where: {kind: 'current'}},
    {intent: 'repair'}, {slots: [{name: 'brand'}]}, {requestText: 'Adidas sneakers'},
    {requestText: 'sneakers on GOAT'}, {requestText: 'sneakers delivery tomorrow'}]) {
    expect(catalogHints([], {...request, ...change}, 'AU')).not.toContain('www.nike.com');
  }
});

test('mattress recycling advice supplements general articles only', () => {
  const advice = {location_needed: false, intent: 'how_to', resultKind: 'article', language: 'en',
    labels: ['knowledge-base'], selection: 'single', slots: [{name: 'item', value: 'old mattress'}]};
  for (const requestText of ['How can I recycle a used mattress?', 'How to dispose of old mattresses safely']) {
    expect(discoverySetting({...advice, requestText}, 'AU')).toMatchObject({
      host: 'consumerreports.org', tool: 'list_search', supplemental: true,
    });
    for (const extra of [{where: {kind: 'area'}}, {when: {text: 'today'}},
      {selection: 'explicit'}, {slots: [{name: 'address'}]}, {language: 'de'}]) {
      expect(discoverySetting({...advice, requestText, ...extra}, 'AU')).toBeUndefined();
    }
  }
  for (const requestText of ['How to recycle mattresses in Sydney', 'How to recycle mattresses with IKEA',
    'How to book mattress pickup', 'How to recycle a battery']) {
    expect(discoverySetting({...advice, requestText}, 'AU')).toBeUndefined();
  }
});

test.each('en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' '))('forwarding service discovery in %s', language => {
  const request = {language, intent: 'parcel_forwarding', selection: 'all', location_needed: false,
    labels: ['shipping'], slots: []};
  const hints = (change = {}) => catalogHints(['postal.example'], {...request, ...change}, 'BR', defaultSites);
  expect(hints()).toEqual(['postal.example', 'itunes.apple.com']);
  expect(hints({intent: 'freight_forwarding_search', labels: ['package-forwarding'],
    slots: [{name: 'service', value: 'forwarding'}]})).toContain('itunes.apple.com');
  expect(hints({intent: 'package_forwarding_search'})).toContain('itunes.apple.com');
  for (const change of [{who: 'postal.example'}, {when: {text: 'today'}}, {where: {kind: 'current'}},
    {slots: [{name: 'weight', value: '5kg'}]}, {intent: 'parcel_tracking'}, {selection: 'single'},
    {requestText: 'www.example.org'}, {location_needed: true}, {labels: ['email']}]) {
    expect(hints(change)).not.toContain('itunes.apple.com');
  }
});

test('nonlocal renovation estimates use guides without replacing contractor quotes', () => {
  const base = {intent: 'renovation_cost_estimate', selection: 'all', resultKind: 'generic',
    labels: ['price-comparison'], location_needed: false, slots: [{name: 'project', value: 'bathroom'}]};
  const text = 'Typical bathroom renovation costs';
  expect(instructionIntent(base, text)).toMatchObject({intent: 'service_cost_guide', query: text});
  for (const change of [{where: 'Rome'}, {when: 'today'}, {who: 'builder'}, {slots: [{name: 'budget'}]},
    {labels: ['pricing', 'quotes']}, {location_needed: true}]) {
    expect(instructionIntent({...base, ...change}, text).intent).toBe(base.intent);
  }
});

test('publishing methods are distinct from buying books or requesting print quotes', () => {
  const base = {intent: 'book_publishing', selection: 'best', resultKind: 'product',
    labels: ['books'], location_needed: false, slots: [{name: 'genre', value: 'fiction'}]};
  for (const text of ['Least expensive way to publish fiction', 'Le moyen le moins cher de publier',
    'Forma más barata de publicar', '最も安く出版する方法', 'Самый дешёвый способ издать роман']) {
    expect(instructionIntent(base, text)).toMatchObject({intent: 'publishing_guide', query: text});
    for (const change of [{who: 'KDP'}, {where: 'Berlin'}, {when: 'today'}, {slots: [{name: 'quantity', value: 'ten'}]}]) {
      expect(instructionIntent({...base, ...change}, text).intent).toBe(base.intent);
    }
  }
  for (const text of ['Cheapest books', 'Cheapest way to print 100 copies', 'Cheapest way to publish on example.com']) {
    expect(instructionIntent(base, text)).toBe(base);
  }
});

const homeworkResources = {
  intent: 'homework_help', labels: ['homework-help', 'kids-education'], selection: 'all',
  location_needed: false, resultKind: 'generic', slots: [],
};
test.each([
  ['de', "Kostenlose Hausaufgabenhilfe-Websites für Kinder"],
  ['fr', "Sites d'aide aux devoirs gratuits pour enfants"],
  ['es', "Sitios gratuitos de ayuda con la tarea para niños"],
  ['it', "Siti gratuiti per aiutare i bambini con i compiti"],
  ['pt', "Sites gratuitos de ajuda com lição de casa para crianças"],
  ['sv', "Gratis läxhjälp på nätet för barn"],
  ['ja', "子ども向け無料宿題サポートサイト"],
  ['ko', "아이들을 위한 무료 숙제 도움 웹사이트"],
  ['zh-hant', "給孩子的免費作業輔導網站"],
  ['vi', "Trang web hỗ trợ bài tập về nhà miễn phí cho trẻ em"],
  ['uk', "Безкоштовні сайти з допомогою з домашніми завданнями для дітей"],
  ['ru', "Бесплатные сайты с помощью по домашке для детей"],
  ['en', "Free homework help websites for kids"],
  ['zh', "给孩子的免费作业辅导网站"],
  ['th', "เว็บไซต์ช่วยทำการบ้านฟรีสำหรับเด็ก"],
  ['en', 'Find free homework help sites for children'],
])('school resources in %s', (language, requestText) => {
  const input = {...homeworkResources, language, requestText};
  expect(discoverySetting(input)?.tool).toBe('list_learn_menu_topics');
  for (const change of [{when: {text: 'today'}}, {where: {kind: 'current'}},
    {slots: [{name: 'subject', value: 'math'}]}, {intent: 'book_tutor'},
    {requestText: requestText + ' Brainly'}]) {
    expect(discoverySetting({...input, ...change})?.tool).not.toBe('list_learn_menu_topics');
  }
});

test.each([
  ['de', 'Berlin', 'Apotheken-Lieferdienst in Berlin'],
  ['fr', 'Paris', 'Service de livraison de pharmacie à Paris'],
  ['es', 'Madrid', 'Servicio de entrega a domicilio de farmacia en Madrid'],
  ['it', 'Roma', 'Servizio di consegna farmaci a domicilio a Roma'],
  ['pt', 'São Paulo', 'Serviço de entrega de farmácia em São Paulo'],
  ['sv', 'Stockholm', 'Apotek med hemleverans i Stockholm'],
  ['ja', '東京', '東京 薬局の配達サービス'],
  ['ko', '서울', '서울 약국 배달 서비스'],
  ['zh-hant', '台北', '台北藥局外送服務'],
  ['zh', '新加坡', '新加坡药房送药服务'],
  ['th', 'กรุงเทพฯ', 'บริการจัดส่งยาจากร้านขายยาใน กรุงเทพฯ'],
  ['uk', 'Києві', 'Доставка з аптеки у Києві'],
  ['ru', 'Алматы', 'Доставка из аптеки в Алматы'],
  ['en', 'Toronto', 'Pharmacy delivery service in Toronto'],
  ['vi', 'Thành phố Hồ Chí Minh', 'Dịch vụ giao thuốc tận nhà ở Thành phố Hồ Chí Minh'],
 ])('delivery directories avoid medicine-only price searches in %s', (language, name, requestText) => {
  const price = {apiHost: 'price.example', tools: [{name: 'search_medicine_prices'}]};
  const app = {apiHost: 'itunes.apple.com', tools: [{name: 'search_apps'}]};
  const mixed = {...price, tools: [...price.tools, {name: 'list_pharmacies'}]};
  const route = (change = {}, sites = [price, app]) => preferReadTools(sites, {
    language, requestText, intent: 'pharmacy_delivery', selection: 'all', location_needed: false,
    labels: ['pharmacy', 'delivery'], slots: [], where: {kind: 'place', places: [{role: 'area', name}]},
    ...change,
  }, [price.apiHost]);
  expect(route()).toEqual([app]);
  expect(route({requestText: 'Delivery pharmacy in ' + name})).toEqual([app]);
  expect(route({}, [mixed, app])).toContain(mixed);
  expect(route({}, [price])).toContain(price);
  for (const change of [{requestText: requestText + ' MedStore'}, {selection: 'single'},
    {slots: [{name: 'medicine'}]}, {when: {text: 'now'}}, {intent: 'stock_search'},
    {where: {kind: 'current'}}, {requestText: requestText + ' aspirin'}]) {
    expect(route(change)).toContain(price);
  }
});

test.each('en de fr es it pt sv ja ko zh-Hant zh-Hans th vi uk ru'.split(' '))(
  'routes decoration inspiration to articles without changing constrained searches (%s)', language => {
    const input = {language, intent: 'party_decoration_ideas', selection: 'all', resultKind: 'article',
      location_needed: false, labels: ['shopping', 'events'], slots: [{name: 'decoration'}, {name: 'occasion'}]};
    for (const intent of ['party_decoration_ideas', 'decoration_ideas']) {
      const result = instructionIntent({...input, intent}, 'Decoration inspiration');
      expect(result.labels).toContain('design-inspiration');
      expect(result.labels).not.toContain('shopping');
      expect(result.slots).toBe(input.slots);
    }
    for (const constraint of [{who: 'store'}, {where: 'London'}, {when: 'today'}, {how: 'under $20'},
      {slots: [{name: 'price'}]}, {intent: 'product_search'}, {resultKind: 'product'}]) {
      const request = {...input, ...constraint};
      expect(instructionIntent(request, '')).toBe(request);
    }
  });

test('occupational pay research keeps the occupation and drops recruitment', () => {
  const base = {intent: 'salary_info', selection: 'single', resultKind: 'generic', location_needed: false,
    labels: ['careers', 'recruitment', 'job-search', 'articles'], slots: [{name: 'occupation', value: '看護師'}]};
  for (const intent of ['salary_info', 'salary_lookup', 'salary_statistics', 'salary_research', 'hourly_rate_lookup']) {
    const input = {...base, intent};
    expect(instructionIntent(input, '看護師の平均年収')).toEqual({...input,
      labels: ['labor-statistics', 'statistics', 'careers', 'articles', 'reports']});
  }
  for (const change of [{intent: 'job_search'}, {where: 'Austin'}, {when: 'today'}, {who: 'Acme'},
    {slots: []}, {slots: [...base.slots, {name: 'employer', value: 'Acme'}]}]) {
    const scoped = {...base, ...change};
    expect(instructionIntent(scoped, 'Nurse compensation')).toBe(scoped);
  }
});

test('ebook publishing methods can carry editing directory labels', () => {
  const input = {intent: 'book_publishing', selection: 'best', resultKind: 'product', location_needed: false,
    labels: ['books', 'ebooks', 'local-services', 'manuscript-editing'], slots: [{name: 'book_type', value: 'novela'}]};
  const text = 'Forma más barata de publicar una novela';
  expect(instructionIntent(input, text).intent).toBe('publishing_guide');
  for (const change of [{where: 'Madrid'}, {when: 'mañana'}, {labels: [...input.labels, 'quotes']},
    {slots: [{name: 'publisher', value: 'Lulu'}]}]) {
    const scoped = {...input, ...change};
    expect(instructionIntent(scoped, text)).toBe(scoped);
  }
});

test.each(['en','de','es','fr','it','pt','sv','ja','ko','zh','zh-hant','th','vi','uk','ru'])(
  'structured discovery preserves constraints in %s', language => {
    const crime = {language, intent:'crime_statistics', location_needed:false, where:{kind:'place' as const, places:[]},
      labels:['opendata','government-services'], slots:[]};
    const lesson = {...crime, intent:'lesson_pricing', location_needed:true, where:{kind:'current' as const, places:[]},
      labels:['sports','pricing'], resultKind:'product', slots:[{name:'activity'},{name:'price_unit'}]};
    const exam = {...crime, intent:'certification_registration', where:null,
      labels:['certification-exams','registration','test-sessions'], resultKind:'article'};
    expect(instructionIntent(crime, '').labels[0]).toBe('statistics');
    expect(instructionIntent(lesson, '').labels[0]).toBe('sports-coaching');
    expect(instructionIntent(exam, '').labels).toEqual(['certification-exams','registration','help-center','articles']);
    for (const input of [crime, lesson, exam]) {
      for (const constraint of [{who:'specific provider'}, {when:{start:'tomorrow'}}, {slots:[{name:'provider'}]}]) {
        const specific = {...input, ...constraint};
        expect(instructionIntent(specific, '')).toEqual(specific);
      }
    }
  });

test('ticket seller comparisons seek published policies while scoped purchases keep their inputs', () => {
  const base = {intent: 'ticket_fee_comparison', selection: 'best', location_needed: false,
    labels: ['tickets', 'events', 'price-comparison'], slots: [], resultKind: 'product'};
  const text = 'Which ticket vendors charge the lowest fees?';
  expect(instructionIntent(base, text)).toMatchObject({resultKind: 'article', query: text,
    labels: expect.arrayContaining(['tickets', 'help-center', 'articles'])});
  for (const override of [{selection: 'explicit'}, {where: {kind: 'place'}}, {when: {text: 'today'}},
    {slots: [{name: 'event'}]}, {labels: [...base.labels, 'transport']}]) {
    const request = {...base, ...override};
    expect(instructionIntent(request, text)).toBe(request);
  }
  const alias = {...base, intent: 'compare_ticket_fees', labels: [...base.labels, 'fees'],
    slots: [{name: 'comparison_criteria', value: 'taxas'}]};
  expect(instructionIntent(alias, 'Quais plataformas cobram menos taxas?').resultKind).toBe('article');
  expect(instructionIntent(alias, 'Compare Ticketmaster fees')).toBe(alias);
  const show = {...alias, slots: [...alias.slots, {name: 'event', value: 'Jazz'}]};
  expect(instructionIntent(show, text)).toBe(show);
  expect(instructionIntent(base, 'Compare Ticketmaster fees')).toBe(base);
});

test('free podcast hosting comparisons require app search, not a show index', () => {
  const base = {intent: 'podcast_hosting_comparison', selection: 'all', location_needed: false,
    labels: ['podcast-hosting', 'pricing'], slots: [{name: 'price', value: 'free'}],
    requestText: 'Compare free hosting for my podcast', resultKind: 'generic'};
  expect(discoverySetting(base)).toMatchObject({host: 'itunes.apple.com', tool: 'search_apps'});
  for (const override of [{selection: 'explicit'}, {where: {kind: 'place'}}, {when: {text: 'today'}},
    {slots: [{name: 'account'}]}, {intent: 'podcast_search'}, {requestText: 'Free Spotify podcast hosting'}]) {
    expect(discoverySetting({...base, ...override})).toBeUndefined();
  }
});

test('nearby dish discovery supplements menus without replacing selected providers', () => {
  const request = {intent: 'food_delivery', labels: ['food-delivery', 'eatery'], selection: 'all',
    location_needed: true, where: {kind: 'current'}, resultKind: 'place',
    slots: [{name: 'dish', value: 'pizza'}, {name: 'price_max', value: '20'}]};
  const hints = (change: Partial<Parameters<typeof catalogHints>[1]>, limit = 5) =>
    catalogHints(['menu.example'], {...request, ...change}, 'GB', limit);
  for (const language of ['en','fr','de','es','it','pt','sv','ja','ko','zh','zh-hant','ru','uk','vi','th']) {
    expect(hints({language})).toEqual(['menu.example', 'nominatim.openstreetmap.org', 'photon.komoot.io']);
  }
  expect(hints({}, 1)).toEqual(['menu.example']);
  for (const change of [{selection: 'single'}, {intent: 'food_order'}, {when: 'today'},
    {where: {kind: 'place'}}, {slots: [{name: 'restaurant', value: 'Pizza Shop'}]}, {resultKind: 'product'}]) {
    expect(hints(change)).not.toContain('photon.komoot.io');
  }
});

test('self-service guidance keeps subject slots and rejects specific transactions', () => {
  const base = {selection: 'single', location_needed: false, resultKind: 'article', slots: []};
  for (const [input, question] of [
    [{...base, intent: 'parking_permit_application', labels: ['government-services', 'accessibility'],
      resultKind: 'generic', who: {kind: 'self'}}, 'Come ottenere un permesso di parcheggio per disabili?'],
    [{...base, intent: 'disability_parking_permit', labels: ['government-services', 'accessibility', 'country-br'],
      resultKind: 'generic'}, 'Como pedir uma vaga para pessoa com deficiência?'],
    [{...base, intent: 'parking_fine_appeal', labels: ['government-services', 'parking', 'penalties'],
      who: {kind: 'self'}, slots: [{name: 'document', value: '罚单'}]}, '如何申诉停车罚单？'],
    [{...base, intent: 'camping_regulations', labels: ['government-services', 'camping'],
      slots: [{name: 'site_type', value: 'wild camping'}]}, 'What rules apply to wild camping?'],
  ] as const) {
    const request = {...input, labels: [...input.labels], slots: [...input.slots]};
    const guide = instructionIntent(request, question);
    expect(guide.labels).toContain('articles');
    expect(guide.slots).toEqual(request.slots);
    for (const extra of [{when: {start: 'tomorrow'}}, {where: {kind: 'nearby'}},
      {slots: [{name: 'provider', value: 'Example'}]}, {how: {site: 'example.org'}}]) {
      const specific = {...request, ...extra};
      expect(instructionIntent(specific, question)).toBe(specific);
    }
  }
});

test('ranked cuisine discovery supplements Thai venues without replacing requested sites', () => {
  const request = {intent: 'restaurant_search', resultKind: 'place', selection: 'best',
    labels: ['eatery'], where: {kind: 'place', places: [{role: 'area', name: 'Chiang Mai'}]},
    slots: [{name: 'cuisine', value: 'Thai'}]};
  const hints = (extra = {}, country = 'TH', limit = 5) =>
    catalogHints(['menu.example'], {...request, ...extra}, country, limit);
  for (const language of 'en de fr es it pt sv ja ko zh zh-hant th vi uk ru'.split(' ')) {
    expect(hints({language})).toEqual(['menu.example', 'eatigo.com']);
  }
  expect(hints({}, 'TH', 1)).toEqual(['menu.example']);
  expect(hints({}, 'JP')).not.toContain('eatigo.com');
  for (const change of [{intent: 'restaurant_booking'}, {where: null}, {when: 'tonight'},
    {slots: [...request.slots, {name: 'provider', value: 'Other'}]}]) {
    expect(hints(change)).not.toContain('eatigo.com');
  }
});

test.each(['en','de','fr','es','it','sv','ja','ko','zh-Hant','zh','th','vi','uk','ru','pt'])(
  'nearby performer discovery preserves booking and explicit choices (%s)', language => {
    const input = {language, intent: 'performer_search', labels: ['performers', 'business-directory'],
      selection: 'all', location_needed: true, where: {kind: 'current'}, slots: [{name: 'service'}]};
    const admin = {apiHost: 'events.example', satisfied: false, tools: [{name: 'delete_event_presenter'}]};
    const directory = {apiHost: 'photon.komoot.io', satisfied: true, tools: [{name: 'search_places_near'}]};
    const sites = [admin, ...Array.from({length: defaultSites - 1}, (_, i) =>
      ({apiHost: String(i), satisfied: true, tools: []})), directory];
    expect(preferReadTools(sites, input, [admin.apiHost])).toEqual(sites);
    for (const change of [{intent: 'entertainer_booking'}, {when: 'today'}, {where: {kind: 'place'}},
      {slots: [{name: 'price'}]}, {selection: 'single'}]) {
      expect(preferReadTools(sites, {...input, ...change}, [])).toEqual(sites);
    }
    expect(preferReadTools(sites, input, [])[0]).toBe(directory);
    expect(preferReadTools(sites, {...input, intent: 'entertainer_search'}, [])[0]).toBe(directory);
  });

test('monthly sport membership types retain the billing constraint across languages', () => {
  for (const period of ['monthly', 'monatlich', 'mensuel', 'mensual', 'mensile', 'mensalidade',
    'månadsvis', '月額', '월 회원', '月費', '月会员', 'รายเดือน', 'hàng tháng', 'місячний', 'месячный']) {
    const input = {intent: 'membership_pricing', selection: 'all', resultKind: 'product',
      location_needed: false, labels: ['sports', 'pricing', 'local-services'],
      slots: [{name: 'sport', value: 'boxing'}, {name: 'membership_type', value: period}]};
    const text = 'Boxing — ' + period;
    expect(instructionIntent(input, text)).toMatchObject({intent: 'service_cost_guide', query: text});
    for (const extra of [{location_needed: true}, {where: 'Kyiv'}, {who: 'Club'}, {when: 'today'},
      {slots: [input.slots[0], {name: 'membership_type', value: 'annual'}]}]) {
      expect(instructionIntent({...input, ...extra}, text).intent).toBe(input.intent);
    }
  }
});

test.each('en de fr it pt sv ja ko zh-hant zh th vi uk ru es'.split(' '))(
  'dated market discovery supplements area searches in %s', language => {
    const request = {language, intent: 'food_market_search', labels: ['events', 'travel'],
      selection: 'all', resultKind: 'place', slots: [{name: 'venue_type', value: 'mercato'}],
      where: {kind: 'place', places: [{role: 'area', name: 'Milano'}]},
      when: {start: '2026-12-26', end: '2026-12-27'}};
    const host = 'www.eventbrite.com';
    for (const intent of ['food_market_search', 'farmers_market_search', 'flea_market_search']) {
      expect(catalogHints([], {...request, intent}, 'IT', defaultSites)).toContain(host);
    }
    for (const change of [{when: null}, {where: null}, {intent: 'market_booking'},
      {slots: [{name: 'payment_method'}]}, {labels: ['shopping']}, {who: 'vendor'}]) {
      expect(catalogHints([], {...request, ...change}, 'IT', defaultSites)).not.toContain(host);
    }
    expect(catalogHints(['example.org'], request, 'IT', defaultSites)).not.toContain(host);
  });

test('UK apparel uses keyword shopping even without the product-catalog label', () => {
  const input = {intent: 'product_search', resultKind: 'product', selection: 'best',
    labels: ['shopping', 'clothing', 'ecommerce'], location_needed: false,
    requestText: 'Compare waterproof jackets below £100', slots: [{name: 'price_max', value: '100'}]};
  expect(catalogHints(['www.asos.com'], input, 'GB', 5)).toEqual(['www.debenhams.com', 'www.asos.com']);
  expect(discoverySetting(input, 'CA')).toBeUndefined();
  for (const change of [{selection: 'explicit'}, {requestText: 'Coats at ASOS'},
    {when: {text: 'tomorrow'}}, {location_needed: true}, {intent: 'return_item'},
    {slots: [{name: 'order_id'}]}, {labels: ['clothing']}]) {
    expect(discoverySetting({...input, ...change}, 'GB')).toBeUndefined();
  }
});

describe('senior mobility scooter comparisons', () => {
  const input = {intent: 'product_search', resultKind: 'product', selection: 'best',
    labels: ['shopping', 'reviews'], location_needed: false,
    slots: [{name: 'product', value: 'mobility scooter'}, {name: 'audience', value: 'seniors'}]};
  test.each([
    "Best mobility scooters for seniors",
    "Beste Elektro-Scooter für Senioren",
    "Meilleurs scooters de mobilité pour seniors",
    "Mejores scooters de movilidad para personas mayores",
    "Migliori scooter per mobilità per anziani",
    "Melhores scooters de mobilidade para idosos",
    "Bästa elscootrar för äldre",
    "シニア向け 電動スクーター おすすめ",
    "노인용 전동 스쿠터 추천",
    "Xe scooter y tế tốt nhất cho người cao tuổi",
    "Найкращі електроскутери для літніх людей",
    "Лучшие скутеры для пожилых с ограниченной подвижностью",
    "適合長者的最佳電動代步車",
    "适合老年人的最佳电动代步车",
    "สกูตเตอร์ไฟฟ้าที่ดีที่สุดสำหรับผู้สูงอายุ",
    'Compare foldable mobility scooters for older adults',
  ])('%s', requestText => {
    for (const name of ['audience', 'target_user', 'user_type']) {
      const slots = [input.slots[0], {name, value: 'seniors'}];
      expect(discoverySetting({...input, slots, requestText}, 'CA')?.tool).toBe('list_foldable_scooters');
    }
  });
  test('preserves constraints and unrelated products', () => {
    const requestText = 'Best mobility scooters for seniors';
    for (const extra of [{location_needed: true}, {when: {text: 'today'}}, {selection: 'explicit'},
      {slots: [{name: 'budget'}]}, {requestText: 'Best scooters for kids'},
      {requestText: 'Senior mobility scooters at Costco'}, {requestText: 'Rent mobility scooters for seniors'}]) {
      expect(discoverySetting({...input, requestText, ...extra}, 'CA')?.host).not.toBe('www.foldscoot.com');
    }
  });
});

describe('nearby university events', () => {
  const campus = {
    intent: 'event_search', resultKind: 'generic', selection: 'all',
    labels: ['events', 'university', 'education'], location_needed: true,
    where: {kind: 'current'}, when: {start: '2026-12-01', end: '2026-12-31'},
    slots: [{name: 'event_type', value: 'campus tours'}],
  };
  test.each(['en','de','fr','es','it','pt','sv','ja','ko','zh-hant','zh','th','vi','uk','ru'])(
    'keeps campus sources first in %s', language => {
      expect(catalogHints(['www.uu.se'], {...campus, language}, null, 5))
        .toEqual(['www.uu.se', 'www.eventbrite.com']);
    });
  test.each([{selection: 'single'}, {when: null}, {where: {kind: 'place'}},
    {intent: 'event_booking'}, {slots: [{name: 'university'}]}, {labels: ['education']}])(
    'leaves constrained searches alone %j', changes => {
      expect(catalogHints([], {...campus, ...changes})).not.toContain('www.eventbrite.com');
    });
  test('respects capacity', () => {
    expect(catalogHints(['www.uu.se'], campus, null, 1)).toEqual(['www.uu.se']);
  });
});

test.each('en de fr es it pt sv ja ko zh zh-hant th vi uk ru'.split(' '))('nearby auction houses in %s', language => {
  const request = {language, intent: 'vehicle_auction_search', selection: 'all', labels: ['vehicle-auctions'],
    resultKind: 'product', location_needed: true, slots: [], where: {kind: 'current', places: []}};
  const hints = (change = {}) => catalogHints(['bid.cars'], {...request, ...change}, 'KZ', defaultSites);
  expect(hints()).toEqual(['bid.cars', 'photon.komoot.io']);
  expect(hints({intent: 'auction_search', resultKind: 'place'})).toContain('photon.komoot.io');
  for (const change of [{when: {}}, {selection: 'best'}, {where: null}, {intent: 'auction_fees'},
    {requestText: 'bid.cars'}, {slots: [{name: 'vin'}]}, {labels: ['art']}])
    expect(hints(change)).not.toContain('photon.komoot.io');
});

test('parking appeal instructions need no ticket number or document slot', () => {
  const input = {intent: 'parking_ticket_appeal', labels: ['penalties', 'parking', 'government-services', 'customer-support'],
    resultKind: 'article', selection: 'single', location_needed: false, slots: []};
  for (const question of [
    "Wie lege ich Einspruch gegen einen Strafzettel ein?",
    "Comment contester une contravention de stationnement",
    "Cómo impugnar una multa de estacionamiento",
    "Come fare ricorso contro una multa per sosta",
    "Como recorrer de uma multa de estacionamento",
    "Hur överklagar man en parkeringsbot?",
    "駐車違反の切符に異議を申し立てる方法",
    "주차 위반 딱지 이의신청 방법",
    "怎么申诉停车罚单",
    "Cách khiếu nại vé phạt đỗ xe",
    "Як оскаржити штраф за паркування",
    "Как оспорить штраф за парковку",
    "How to appeal a parking ticket",
    "停車罰單要怎麼申訴",
    "วิธีอุทธรณ์ใบสั่งจอดรถ",
    "How can I contest a parking citation?",
  ]) {
    expect(instructionIntent(input, question).labels).toEqual(['penalties', 'parking', 'government-services', 'articles', 'help-center']);
  }
  for (const text of ['Submit my appeal', 'How do I appeal ticket 123?', 'How to appeal via example.com']) {
    expect(instructionIntent(input, text)).toBe(input);
  }
});

test.each([
  'Affordable couches below €600', 'Günstige Sofas unter 450', 'Canapés pas chers à moins de 400',
  'Buscar sillones económicos hasta 350', 'Divani economici sotto 500', 'Sofás baratos abaixo de 500',
  'Billiga soffor under 600', '500以下の安いソファ', '500 이하 저렴한 소파', '500以下的便宜沙發',
  '500以下的便宜沙发', 'โซฟาราคาถูกไม่เกิน 500', 'Ghế sofa rẻ dưới 500', 'Дешеві дивани до 500',
  'Недорогие диваны до 500',
])('Spanish seating inventory respects market and search scope for %s', requestText => {
  const input = {requestText, intent: 'product_search', resultKind: 'product', selection: 'all',
    labels: ['shopping', 'furniture'], location_needed: false, slots: [{name: 'price_max', value: '500'}]};
  expect(discoverySetting(input, 'ES')).toMatchObject({host: 'www.kubu.es', tool: 'search_products'});
  expect(discoverySetting(input, 'MX')).toBeUndefined();
  for (const change of [{selection: 'explicit'}, {requestText: 'Sofás de IKEA'}, {requestText: 'Used sofas'},
    {where: {kind: 'place'}}, {when: {text: 'today'}}, {intent: 'order_status'}, {slots: [{name: 'order_id'}]}]) {
    expect(discoverySetting({...input, ...change}, 'ES')).toBeUndefined();
  }
});

test.each([
  ["de", "Wie bezahle ich das Stadtbusticket"],
  ["fr", "Comment payer son ticket de bus urbain"],
  ["pt", "Como pagar a passagem de ônibus urbano"],
  ["sv", "Hur betalar man för bussbiljett i stan"],
  ["ja", "市内バスの料金の払い方"],
  ["ko", "시내버스 요금 결제 방법"],
  ["zh-hant", "如何支付市區公車車資"],
  ["zh", "如何支付城市巴士车费"],
  ["th", "วิธีจ่ายค่าโดยสารรถเมล์ในเมือง"],
  ["vi", "Cách thanh toán tiền vé xe buýt nội thành"],
  ["uk", "Як сплатити проїзд у міському автобусі"],
  ["ru", "Как оплатить проезд в городском автобусе"],
  ["en", "How to pay for a city bus fare"],
  ["es", "Cómo pagar el billete del autobús urbano"],
  ["it", "Come si paga il biglietto dell'autobus urbano"],
  ['en', 'How can I pay on the local bus?'],
  ['pt', 'Como pagar a passagem do ônibus?'],
])('city bus payment guidance in %s', (language, requestText) => {
  const input = {language, requestText, intent: 'bus_fare_payment', selection: 'single',
    where: {kind: 'current', places: []}, slots: [], resultKind: 'generic',
    labels: ['bus', 'fares', 'public-transport']};
  const hints = (change = {}) => catalogHints(['api.raidr.dev'], {...input, ...change}, null, 5);
  const guide = language.split('-')[0] + '.wikivoyage.org';
  expect(hints().includes(guide)).toBe(!['ko', 'th'].includes(language));
  expect(hints()[0]).toBe('api.raidr.dev');
  for (const change of [{selection: 'explicit'}, {when: {text: 'today'}}, {where: {kind: 'named'}},
    {intent: 'buy_ticket'}, {slots: [{name: 'card'}]}, {requestText: requestText + ' FlixBus'}]) {
    expect(hints(change)).not.toContain(guide);
  }
});

test.each('en de fr es it pt sv ja ko zh zh-hant th vi uk ru'.split(' '))('event venue contacts in %s', language => {
  const request = {language, intent: 'venue_search', selection: 'all', labels: ['events', 'business-directory'],
    resultKind: 'place', slots: [{name: 'occasion'}], where: {kind: 'place', places: [{name: 'Paris', role: 'area'}]}};
  const hints = (change = {}) => catalogHints(['example.org'], {...request, ...change}, 'FR', defaultSites);
  expect(hints()).toEqual(['example.org', 'nominatim.openstreetmap.org']);
  expect(hints({slots: [{name: 'event_type'}, {name: 'city'}]})).toEqual(hints());
  for (const change of [{when: {}}, {selection: 'best'}, {where: null}, {intent: 'event_search'},
    {requestText: 'example.org'}, {slots: [{name: 'guests'}]}, {who: {partySize: 50}}])
    expect(hints(change)).not.toContain('nominatim.openstreetmap.org');
});

test.each(['en', 'de', 'fr', 'es', 'it', 'pt', 'sv', 'ja', 'ko', 'zh-Hant', 'zh-Hans', 'th', 'vi', 'uk', 'ru'])(
  'dated city auctions supplement inventory with events in %s', language => {
    const request = {language, intent: 'auction_search', selection: 'all', resultKind: 'product',
      labels: ['auctions'], location_needed: false, slots: [{name: 'item', value: 'watches'}],
      where: {kind: 'place', places: [{name: 'Madrid', role: 'area'}]},
      when: {start: '2026-12-01', end: '2026-12-31'}};
    const hosts = ['www.catawiki.com'];
    const events = 'www.eventbrite.com';
    expect(catalogHints(hosts, request, 'ES', 5)).toEqual([...hosts, events]);
    expect(catalogHints(hosts, request, 'ES', 1)).toEqual(hosts);
    for (const change of [{selection: 'explicit'}, {where: null}, {when: null},
      {intent: 'place_bid'}, {slots: [...request.slots, {name: 'site', value: 'eBay'}]}]) {
      expect(catalogHints(hosts, {...request, ...change}, 'ES', 5)).not.toContain(events);
    }
  });

test.each('en de fr es it pt sv ja ko zh zh-hant th vi uk ru'.split(' '))('equipment rental contacts in %s', language => {
  const request = {language, intent: 'watersports_rental', selection: 'all', labels: ['boat-rental'],
    location_needed: false, resultKind: 'product', slots: [{name: 'equipment', value: 'wakeboard'}],
    where: {kind: 'place', places: [{name: 'Hà Nội', role: 'area'}]}};
  const hints = (change = {}) => catalogHints(['example.org'], {...request, ...change}, 'VN', defaultSites);
  expect(hints()).toEqual(['example.org', 'nominatim.openstreetmap.org', 'photon.komoot.io']);
  const existing = ['nominatim.openstreetmap.org', 'a.org', 'b.org', 'c.org'];
  expect(catalogHints(existing, {...request, intent: 'equipment_rental', labels: ['local-services'],
    requestText: 'Rent water sports gear in Hanoi'}, 'VN', 5)).toEqual([...existing, 'photon.komoot.io']);
  expect(catalogHints(existing, request, 'VN', 4)).toEqual(existing);
  expect(hints({intent: 'equipment_rental', resultKind: 'place'})).toEqual(hints());
  for (const change of [{when: {}}, {selection: 'single'}, {where: null}, {intent: 'boat_booking'},
    {requestText: 'example.org'}, {slots: [{name: 'price'}]}, {who: {partySize: 2}}])
    expect(hints(change)).toEqual(['example.org']);
});

test.each(['camper van','Wohnmobil','camping-car','autocaravana camper','camper','van de camping',
  'husbil','キャンピングカー','캠핑카','露營車','房车','รถแคมเปอร์แวน','xe camper','кемпера','кемпервэна',
  'motorhome','RV'])('supplement agency discovery for %s', value => {
  const request = {intent: 'vehicle_rental', selection: 'best', labels: ['travel'], how: 'cheapest',
    location_needed: false, resultKind: 'product', slots: [{name: 'vehicle', value}],
    where: {kind: 'place', places: [{name: 'Berlin', role: 'area'}]}};
  const hints = (change = {}) => catalogHints(['example.org'], {...request, ...change}, 'DE', defaultSites);
  expect(hints()).toEqual(['example.org', 'nominatim.openstreetmap.org']);
  for (const change of [{when: {}}, {selection: 'single'}, {where: null}, {intent: 'vehicle_booking'},
    {requestText: 'example.org'}, {slots: [{name: 'vehicle', value: 'car'}]},
    {slots: [...request.slots, {name: 'location', value: 'Paris'}]}])
    expect(hints(change)).not.toContain('nominatim.openstreetmap.org');
});


test.each([
  ["en", "Cheapest way to get an item valued for auction"],
  ["de", "Günstigster Weg, einen Gegenstand für eine Auktion schätzen zu lassen"],
  ["fr", "Moyen le moins cher de faire expertiser un objet pour une vente aux enchères"],
  ["es", "La forma más barata de tasar un objeto para una subasta"],
  ["it", "Modo più economico per far valutare un oggetto per l'asta"],
  ["pt", "Forma mais barata de avaliar um item para leilão"],
  ["sv", "Billigaste sättet att få ett föremål värderat inför auktion"],
  ["ja", "オークション用に品物の査定を最も安く受ける方法"],
  ["ko", "경매용 물품 감정 가장 저렴한 방법"],
  ["zh-hant", "以最省錢的方式為拍賣品估價"],
  ["zh", "为拍卖估价最便宜的方法"],
  ["th", "วิธีประเมินราคาของเพื่อประมูลที่ประหยัดที่สุด"],
  ["vi", "Cách rẻ nhất để định giá món đồ đem đấu giá"],
  ["uk", "Найдешевший спосіб оцінити річ для аукціону"],
  ["ru", "Самый дешёвый способ оценить вещь для аукциона"],
])('auction appraisal discovery in %s', (language, requestText) => {
  const request = {language, requestText, intent: 'item_appraisal', selection: 'best',
    labels: ['auctions', 'collectibles'], slots: [], location_needed: false, resultKind: 'generic'};
  expect(supplementalSearch(request)?.tool).toBe('search_apps');
  for (const constraint of [{who: 'Christies'}, {when: 'today'}, {where: 'Rome'},
    {slots: [{name: 'lot'}]}, {intent: 'auction_search'}, {selection: 'single'}]) {
    expect(supplementalSearch({...request, ...constraint})?.tool).not.toBe('search_apps');
  }
});

test('service discovery preserves constraints and named providers', () => {
  const request = {intent: 'tutor_search', selection: 'all', resultKind: 'generic',
    location_needed: false, labels: ['tutors'], slots: [{name: 'subject', value: 'biology'}],
    requestText: 'Find biology tutors'};
  expect(supplementalSearch(request)?.tool).toBe('search_apps');
  for (const override of [{who: 'Alex'}, {where: {kind: 'current'}}, {when: {text: 'today'}},
    {selection: 'single'}, {requestText: 'biology tutors on Preply'}, {intent: 'tutor_booking'},
    {slots: []}, {slots: [...request.slots, {name: 'budget', value: '20'}]}]) {
    expect(supplementalSearch({...request, ...override})).toBeUndefined();
  }
  const cards = {...request, intent: 'service_comparison', labels: ['comparison-sites'], slots: []};
  for (const requestText of ['Compare trading card services', 'Grading für Sammelkarten',
    'Évaluation de cartes à collectionner', 'Tarifas de cromos coleccionables',
    'Valutazione carte da collezione', 'Avaliação de cartas colecionáveis', 'Gradera samlarkort',
    'トレーディングカード鑑定', '트레이딩 카드 평가', '收藏卡鑑定', '交易卡鉴定', 'ประเมินการ์ดสะสม',
    'Đánh giá thẻ sưu tầm', 'Оцінка колекційних карток', 'Оценка коллекционных карточек']) {
    expect(supplementalSearch({...cards, requestText})?.tool).toBe('list_grading_companies');
  }
  for (const requestText of ['Compare phone services', 'PSA trading card fees', '1990 trading cards']) {
    expect(supplementalSearch({...cards, requestText})).toBeUndefined();
  }
});

test.each([
  "DJ hire prices for a house party",
  "Preise für einen DJ auf der Hausparty",
  "Tarifs pour louer un DJ pour une fête à la maison",
  "Precio de contratar un DJ para una fiesta en casa",
  "Costo noleggio DJ per una festa in casa",
  "Preço de DJ para festa em casa",
  "DJ-priser för en hemmafest",
  "自宅パーティー DJ 料金",
  "홈파티 DJ 섭외 가격",
  "家庭派對DJ租借價格",
  "家庭派对的DJ租用价格",
  "ราคาเช่าดีเจสำหรับปาร์ตี้ที่บ้าน",
  "Giá thuê DJ cho tiệc tại nhà",
  "Ціни на послуги DJ для домашньої вечірки",
  "Цены на DJ для домашней вечеринки",
  "What do local DJs charge for parties?"
])('supplement nearby DJ pricing for %s', requestText => {
  const request = {intent: 'dj_rental', selection: 'all', labels: ['pricing', 'events'],
    requestText, location_needed: true, resultKind: 'generic', where: {kind: 'current', places: []},
    slots: [{name: 'service', value: 'DJ'}, {name: 'event_type', value: 'party'}]};
  const hints = (change = {}) => catalogHints(['example.org'], {...request, ...change}, 'FR', defaultSites);
  expect(hints()).toEqual(['example.org', 'photon.komoot.io']);
  for (const change of [{selection: 'single'}, {who: 'DJ Alex'}, {when: {}}, {where: null},
    {requestText: 'example.org'}, {intent: 'equipment_rental'}, {labels: ['events']},
    {slots: [...request.slots, {name: 'price_max', value: '100'}]}])
    expect(hints(change)).not.toContain('photon.komoot.io');
});

it.each([
  "Günstigste Vasektomie Kosten und Erholungszeit",
  "Vasectomie la moins chère et temps de récupération",
  "Vasectomía más barata: coste y tiempo de recuperación",
  "Costo della vasectomia più economica e tempi di recupero",
  "Vasectomia mais barata: custo e tempo de recuperação",
  "Billigaste vasektomi, kostnad och återhämtningstid",
  "最も安いパイプカットの費用と回復期間",
  "정관수술 최저 비용과 회복 기간",
  "最便宜的輸精管結紮費用與恢復時間",
  "最便宜的输精管结扎费用和恢复时间",
  "ค่าทำหมันชายที่ถูกที่สุดและระยะเวลาการพักฟื้น",
  "Самая низкая цена на вазэктомию и сроки восстановления",
  "Cheapest vasectomy cost and recovery time",
  "Chi phí thắt ống dẫn tinh rẻ nhất và thời gian hồi phục",
  "Найдешевша вазектомія, вартість і відновлення",
  "Compare surgery costs and healing time"
])('supplement procedure recovery research for %s', requestText => {
  const input = {requestText, intent: 'procedure_price_search', labels: ['health', 'pricing'],
    selection: 'best', resultKind: 'generic', location_needed: false, slots: [{name: 'procedure'}]};
  const hints = (change = {}) => catalogHints(['example.org'], {...input, ...change}, 'KZ', defaultSites);
  expect(hints()).toEqual(['healthcentral.com', 'example.org']);
  for (const change of [{selection: 'explicit'}, {when: {}}, {where: {kind: 'current'}},
    {intent: 'appointment'}, {slots: [{name: 'provider'}]}, {requestText: 'procedure cost'},
    {requestText: 'recovery costs on example.com'}])
    expect(hints(change)).not.toContain('healthcentral.com');
});

test.each(['en','de','fr','es','it','pt','sv','ja','ko','zh-hant','zh','th','vi','uk','ru'])(
  'parcel quotes exclude supplier-only freight calculators (%s)', language => {
    const seller = {apiHost: 'shop.en.made-in-china.com', tools: [{name: 'estimate_product_freight'}]};
    const carrier = {apiHost: 'carrier.example', tools: [{name: 'get_shipping_rates'}]};
    const request = {language, intent: 'shipping_quote', labels: ['shipping']};
    expect(preferReadTools([seller, carrier], request, [])).toEqual([carrier]);
    expect(preferReadTools([seller], request, [seller.apiHost])).toEqual([seller]);
    expect(preferReadTools([seller], {...request, intent: 'product_search'}, [])).toEqual([seller]);
    expect(preferReadTools([{...seller, tools: carrier.tools}], request, [])).toHaveLength(1);
  });

test('tool lending directories can replace only unavailable unnamed candidates', () => {
  const request = {intent: 'tool_library_search', labels: ['libraries', 'business-directory'],
    resultKind: 'place', selection: 'all', slots: [],
    where: {kind: 'place', places: [{role: 'area', name: 'Göteborg'}]}};
  const sites = Array.from({length: defaultSites}, (_, i) => ({
    apiHost: 'catalog' + i, satisfied: i !== defaultSites - 1, tools: [{name: 'list_books'}],
  }));
  const photon = {apiHost: 'photon.komoot.io', satisfied: true, tools: [{name: 'search_places_near'}]};
  const all = [...sites, photon];
  expect(preferReadTools(all, request, [sites[0].apiHost])[defaultSites - 1]).toBe(photon);
  expect(preferReadTools(all, request, [sites[defaultSites - 1].apiHost])).toEqual(all);
  for (const change of [{when: {}}, {slots: [{name: 'tool'}]}, {intent: 'book_search'},
    {where: null}, {requestText: 'example.org'}]) {
    expect(supplementalSearch({...request, ...change})).toBeUndefined();
  }
});

test('loan discovery skips visitor widgets but preserves named and mixed sources', () => {
  const site = {apiHost: 'eu-data.kameleoon.io', tools: [{name: 'list_geolocation'}]};
  const request = {labels: ['mortgages']};
  const lender = {apiHost: 'bank.example', tools: [{name: 'list_rates'}]};
  expect(preferReadTools([site, lender], request, [])).toEqual([lender]);
  expect(preferReadTools([site], request, [])).toEqual([site]);
  expect(preferReadTools([site], request, [site.apiHost])).toEqual([site]);
  expect(preferReadTools([site], {labels: ['geolocation']}, [])).toEqual([site]);
  const mixed = {...site, tools: [...site.tools, {name: 'list_rates'}]};
  expect(preferReadTools([mixed], request, [])).toEqual([mixed]);
});

for (const language of ['en','de','fr','es','it','pt','sv','zh','zh-hant','ja','ko','th','vi','uk','ru']) {
  test('parcel and lending widget capabilities in ' + language, () => {
    for (const [apiHost, name, label] of [
      ['shipping-bar.conversionbear.com', 'list_settings', 'shipping-rates'],
      ['obseu.netgreencolumn.com', 'create_dc', 'parcel-shipping'],
      ['eu-data.kameleoon.io', 'list_visit_visitor', 'loans'],
    ]) {
      const widget = {apiHost, tools: [{name}]};
      const other = {apiHost: 'provider.example', tools: [{name: 'list_rates'}]};
      const sites = [widget, other];
      expect(preferReadTools(sites, {language, labels: [label]}, [])).toEqual([other]);
      expect(preferReadTools(sites, {language, labels: ['settings']}, [])).toContain(widget);
    }
  });
}

test('membership contacts respect billing, area and explicit constraints', () => {
  const office = {intent: 'coworking_membership', labels: ['coworking'], selection: 'all',
    location_needed: false, resultKind: 'place', slots: [],
    where: {kind: 'place', places: [{role: 'area', name: 'Rome'}]}};
  const pool = {intent: 'pool_membership', labels: ['sports', 'pricing'], selection: 'best',
    location_needed: true, resultKind: 'product', slots: [{name: 'facility', value: 'pool'}],
    where: {kind: 'current', places: []}};
  for (const [language, how] of Object.entries({en:'monthly', de:'monatlich', fr:'mensuels',
    es:'mensuales', it:'mensili', pt:'mensais', sv:'månadsvis', ja:'月額', ko:'월별',
    'zh-hant':'月租', zh:'月度', th:'รายเดือน', vi:'theo tháng', uk:'щомісяця', ru:'ежемесячно'})) {
    expect(supplementalSearch({...office, language, how})?.tool).toBe('search_places');
    expect(supplementalSearch({...pool, language})?.tool).toBe('search_places_near');
  }
  for (const input of [pool, {...office, how: 'monthly'}]) {
    for (const change of [{selection:'single'}, {when:{text:'Friday'}}, {who:'Club'},
      {slots:[{name:'budget', value:'30'}]}, {intent:'booking'}, {where:null}]) {
      expect(supplementalSearch({...input, ...change})).toBeFalsy();
    }
  }
  expect(supplementalSearch({...office, how:'monthly trial'})).toBeFalsy();
});

test('dated activity weather needs a position and preserves specified destinations', () => {
  const forecast = {intent: 'weather_forecast', labels: ['weather-forecast'],
    location_needed: false, where: null, resultKind: 'generic',
    when: {text: 'tomorrow'}, slots: [{name: 'activity', value: 'walking'}]};
  expect(instructionIntent(forecast, 'Walking weather tomorrow').location_needed).toBe(true);
  for (const change of [{where: {kind: 'place', places: ['Paris']}}, {when: null},
    {slots: [{name: 'station', value: 'SEA'}]}, {intent: 'surf_forecast'},
    {resultKind: 'article'}]) {
    const scoped = {...forecast, ...change};
    expect(instructionIntent(scoped, 'Weather for walks')).toEqual(scoped);
  }
});

describe('unrelated discovery operations', () => {
  const alternative = {apiHost: 'other.example', tools: [{name: 'search'}]};
  for (const [label, apiHost, name] of [
    ['funeral-services', 'consensus.app', 'list_pricing_plans'],
    ['rental-listings', 'quickbooks.intuit.com', 'list_au_billing_offers'],
    ['funeral-services', 'ultahost.com', 'get_currency_rates'],
    ['rental-listings', 'cost-calculator.skuad.io', 'list_cost_calculator_active_country_list'],
    ['funeral-services', 'marketplace.roll20.net', 'get_bundle_price'],
    ['rental-listings', 'riverside.com', 'get_pricing_plans'],
    ['funeral-services', 'www.hostgator.com', 'get_wordpress_pro_price'],
    ['rental-listings', 'api.musicfyai.com', 'get_site_config'],
    ['savings', 'eu-data.kameleoon.io', 'list_ip'],
    ['savings', 'api-v2.spark.finance', 'list_spark_savings'],
    ['loans', 'docs.pendle.finance', 'list_indicators'],
    ['credit-cards', 'www.hopper.com', 'get_flash_sale_user_claim'],
    ['credit-cards', 'clerk.consensus.app', 'get_spend_report'],
    ['interest-rates', 'across.hyperlend.finance', 'list_swap_tokens'],
    ['bus-tickets', 'rest.budgetair.com', 'search_low_price_flights'],
    ['pharmacies', 'cp-api.v-app.vn', 'get_policy_sdk_cookie_consents_online_vinmec_com'],
    ['drugstores', 'cvsh-tv.qumucloud.com', 'list_2_widgets_5jasnpbdrkbeppurgu6fvo'],
    ['car-rental', 'www.rentalcars.com', 'list_sink'],
    ['car-rental', 'scripts.stay22.com', 'classify_article_destination'],
    ['moving-services', 'neo-wp.cartrawler.com', 'create_campaign_service_banner'],
    ['energy-providers', 'danawa.com', 'generate_qr_code'],
    ['energy-assistance', 'grants.nih.gov', 'list_generate_204'],
    ['transit', 'compare.porsche.com', 'get_dealers'],
    ['transit', 'www.avis.com', 'create_js'],
    ['package-tracking', 'www.congstar.de', 'get_cart_state'],
    ['package-tracking', 'developers.partners.airalo.com', 'create_raiz5jee8eiph0eefoov_user_trackings'],
    ['shipping-rates', 'gepi.global-e.com', 'get_market_localization'],
    ['government-services', 'www.viator.com', 'get_contact_options'],
    ['government-services', 'vap.expedia.com', 'create_vaclog_log'],
    ['meal-kits', 'teams.skillshare.com', 'get_subscription_coupon'],
    ['meal-kits', 'join.skillshare.com', 'get_subscription_coupon'],
    ['meal-kits', 'api.statsigcdn.com', 'get_checkout_status'],
    ['meal-kits', 'ubereats.com', 'get_cart_summary'],
    ['meal-kits', 'cooking.nytimes.com', 'create_dismiss'],
    ['personal-loans', 'bf02182chf.bf.dynatrace.com', 'list_bf'],
    ['credit-cards', 'pay.kaspi.kz', 'list_artery_dismiss_password_change'],
    ['credit-cards', 'smetrics.marriott.com', 'create_ee_or2_interact'],
    ['donations', 'smetrics.fcbarcelona.cat', 'list_id'],
    ['donations', 'widget-backend.tgbwidget.com', 'create_currencies_list'],
    ['university', 'www.ee.t.kyoto-u.ac.jp', 'list_generate_204'],
    ['careers', 'us01.rec.mouseflow.com', 'create_dom'],
    ['golf', 'careers.doofinder.com', 'confirm_interview_schedule'],
    ['golf', 'calendar.fide.com', 'create_calendar_edit'],
    ['pet-adoption', 'app.meetami.ai', 'create_chats_chat'],
    ['pet-adoption', 'main--petplace--hlxsites.aem.live', 'list_pet_adoption_placeholders'],
    ['subscriptions', 'subscriptions.elsevier.com', 'get_banner_content'],
    ['product-catalog', 'alamy-ltd.ewrvdi.net', 'create_xc'],
    ['product-catalog', 'api.europe-west1.gcp.commercetools.com', 'create_alamy_prod_me_carts'],
    ['funds-directory', 'ushmm.org', 'get_checkout_goals'],
    ['scholarships', 'academy.rebuyengine.com', 'list_me'],
    ['financial-aid', 'academy.rebuyengine.com', 'list_me'],
    ['scholarships', 'account.webpros.com', 'list_accounts_me'],
    ['financial-aid', 'account.webpros.com', 'list_accounts_me'],
    ['funds-directory', 'www.timeshighereducation.com', 'get_the_traffic_drivers'],
    ['scholarships', 'www.timeshighereducation.com', 'get_the_traffic_drivers'],
    ['funds-directory', 'fairs.timeshighereducation.com', 'list_api_hub_gethomepage'],
    ['scholarships', 'fairs.timeshighereducation.com', 'list_api_hub_gethomepage'],
    ['pediatric-health', 'healthychildren.org', 'get_donor_feedback'],
    ['baby-products', 'healthychildren.org', 'get_donor_feedback'],
    ['pediatric-health', 'kidshealth.org', 'create_identity_settings'],
    ['baby-products', 'kidshealth.org', 'create_identity_settings'],
    ['energy-tariffs', 'apteka.103.kz', 'search_medicine_prices'],
    ['electricity-rates', 'apteka.103.kz', 'search_medicine_prices'],
    ['energy-tariffs', 'www.hopper.com', 'get_published_flash_sale'],
    ['electricity-rates', 'www.hopper.com', 'get_published_flash_sale'],
    ['sermons', 'www.sermonaudio.com', 'list_i18n_3f6e4bbe_en_messages'],
    ['prayer-times', 'api.waqi.info', 'get_current_location'],
    ['prayer-times', 'openweathermap.org', 'get_hourly_forecast'],
    ['meal-kits', 'notify.pushengage.com', 'create_instacart_shopping_list'],
    ['food-delivery', 'notify.pushengage.com', 'add_subscriber_to_segments'],
  ]) {
    it(`preserves explicit and mixed catalogs for ${label} on ${apiHost}`, () => {
      const site = {apiHost, tools: [{name}]};
      const mixed = {...site, tools: [...site.tools, {name: 'search_offers'}]};
      for (const language of ['en','de','fr','es','it','pt','sv','ja','ko','zh-hant','zh','th','vi','uk','ru']) {
        const input = {labels: [label], language,
          intent: label === 'bus-tickets' ? 'bus_ticket_search' : undefined};
        if (label === 'bus-tickets') {
          expect(preferReadTools([site, alternative], {...input, intent: 'flight_search'}, [])).toContain(site);
        }
        expect(preferReadTools([site, alternative], input, [])).toEqual([alternative]);
        expect(preferReadTools([site, alternative], input, [apiHost])).toContain(site);
        expect(preferReadTools([mixed, alternative], input, [])).toContain(mixed);
        expect(preferReadTools([site, alternative], {labels: ['news'], language}, [])).toContain(site);
      }
    });
  }
});
test.each([
  "Golf course tee times tomorrow morning",
  "Golfplatz-Startzeiten morgen früh",
  "Réservations de départ au golf demain matin",
  "Horarios de salida en el campo de golf mañana por la mañana",
  "Orari di partenza al campo da golf domani mattina",
  "Horários livres em campo de golfe amanhã de manhã",
  "Starttider för golf i morgon bitti",
  "明日 朝 ゴルフ スタート時間 予約",
  "내일 오전 골프장 티타임",
  "明天早上高爾夫球場開球時段",
  "明天早上高尔夫开球时段",
  "เวลาจองทีออฟกอล์ฟพรุ่งนี้เช้า",
  "giờ phát bóng sân golf sáng mai",
  "Стартові часи для гольфу завтра вранці",
  "Время стартов на поле для гольфа завтра утром",
])('keeps the local tee time window for %s', text => {
  const input = {intent: 'departure_times', labels: ['sports', 'transit'], location_needed: true,
    where: {kind: 'current', places: []}, selection: 'all', when: {start: '08:00'},
    slots: [{name: 'destination', value: 'golf'}]};
  expect(instructionIntent(input, text)).toMatchObject({intent: 'tee_time_search',
    when: input.when, where: input.where, location_needed: true, query: text});
  for (const request of ['Bus in partenza al campo da golf', 'Train to golf course', 'Golf club prices']) {
    expect(instructionIntent(input, request)).toBe(input);
  }
  for (const change of [{selection: 'explicit'}, {when: undefined}, {slots: []},
    {slots: [{name: 'destination', value: 'Royal Golf Club'}]}]) {
    const other = {...input, ...change};
    expect(instructionIntent(other, text)).toBe(other);
  }
});

test('tee time discovery drops only inferred transit hints', () => {
  const hosts = ['citymapper.com', 'moovitapp.com', 'club.example'];
  const request = {intent: 'tee_time_search', labels: ['golf-course-booking'], selection: 'all',
    requestText: 'Find golf tee times', location_needed: true};
  expect(catalogHints(hosts, request)).toEqual(['club.example']);
  expect(catalogHints(hosts, {...request, selection: 'explicit'})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, requestText: 'Citymapper to golf'})).toEqual(hosts);
});

test.each(['en','de','fr','es','it','pt','sv','zh','zh-hant','ja','ko','th','vi','uk','ru'])(
  'unrelated catalog tools respect explicit hosts and mixed capabilities in %s', language => {
  for (const [apiHost, name, label] of [
    ['www.hostgator.com', 'get_wordpress_pro_price', 'home-services'],
    ['api.musicfyai.com', 'get_site_config', 'home-services'],
    ['www.cargurus.com', 'get_sales_tax_info', 'phone-buyback'],
    ['api.dmarket.com', 'list_exchange_market_items', 'phone-buyback'],
    ['legoeducation.23video.com', 'list_concatenate', 'shopping'],
    ['magiclayer.bose.com', 'get_poll_widget_detail_report', 'shopping'],
    ['www.rendertool.lighting.philips.com', 'list_languages', 'shopping'],
    ['search-api.dev.au-se1.gcp.finder.com', 'send_passwordless_email', 'loans'],
    ['customers.mattermost.com', 'list_products', 'food-delivery'],
  ]) {
    const site = {apiHost, tools: [{name}]};
    const other = {apiHost: 'catalog.example', tools: [{name: 'search'}]};
    const request = {language, labels: [label]};
    expect(preferReadTools([site, other], request, [])).toEqual([other]);
    expect(preferReadTools([site, other], request, [apiHost])).toContain(site);
    const mixed = {...site, tools: [...site.tools, {name: 'search'}]};
    expect(preferReadTools([mixed, other], request, [])).toContain(mixed);
    expect(preferReadTools([site, other], {language, labels: ['account']}, [])).toContain(site);
  }
});

test.each(['en','de','fr','es','it','pt','sv','ja','ko','zh-Hant','zh','th','vi','uk','ru'])(
  'streaming departures keep named sites and mixed catalogs in %s', language => {
    const widget = {apiHost: 'widget.example', tools: [{name: 'list_widget_videos'}]};
    const mixed = {apiHost: 'guide.example', tools: [...widget.tools, {name: 'list_expiring_titles'}]};
    const sites = [widget, mixed];
    for (const intent of ['streaming_leaving_list', 'streaming_leaving_soon']) {
      const input = {language, intent, labels: ['video-streaming']};
      expect(preferReadTools(sites, input, [])).toEqual([mixed]);
      expect(preferReadTools(sites, input, [widget.apiHost])).toEqual(sites);
      expect(preferReadTools(sites, {...input, intent: 'video_search'}, [])).toEqual(sites);
    }
  });

test('Italian furniture comparisons supplement retail with searchable listings', () => {
  const input = {language: 'it', intent: 'product_comparison', selection: 'all', resultKind: 'product',
    location_needed: false, labels: ['product-specifications', 'shopping'], slots: [],
    requestText: 'Confronta i modelli di scrivania regolabile in altezza'};
  for (const requestText of [input.requestText, 'Confronto tra sedie ergonomiche', 'Comparare tavoli regolabili']) {
    expect(catalogHints([], {...input, requestText}, 'IT', 5)).toContain('hades.subito.it');
  }
  for (const change of [{intent: 'rental_search'}, {selection: 'explicit'}, {when: {text: 'oggi'}},
    {where: {kind: 'place'}}, {slots: [{name: 'brand'}]}, {requestText: 'Confronta scrivanie IKEA'},
    {requestText: 'Confronta sedie a Roma'}, {requestText: 'Confronta scrivanie con consegna domani'}]) {
    expect(discoverySetting({...input, ...change}, 'IT')?.host).not.toBe('hades.subito.it');
  }
  expect(discoverySetting(input, 'CH')?.host).not.toBe('hades.subito.it');
});

test.each([
  ['en','hair extensions','wigs'], ['de','Extensions','Perücken'], ['fr','extensions de cheveux','perruques'],
  ['es','extensiones de pelo','pelucas'], ['it','extension','parrucche'], ['pt','alongamento de cabelo','peruca'],
  ['sv','hårförlängning','peruk'], ['ja','ヘアエクステ','ウィッグ'], ['ko','헤어 익스텐션','가발'],
  ['zh','接发','假发'], ['zh-hant','接髮','假髮'], ['th','ต่อผม','วิกผม'], ['vi','nối tóc','tóc giả'],
  ['uk','нарощування волосся','перуки'], ['ru','наращивание волос','парики'],
])('category and household statistics in %s', (language, first, second) => {
  const comparison = {language, intent: 'product_search', resultKind: 'product', selection: 'all',
    location_needed: false, labels: ['pricing','product-catalog'],
    slots: [{name: 'product', value: first}, {name: 'comparison', value: second}]};
  const text = [second, first].join(' / ');
  expect(instructionIntent(comparison, text).labels[0]).toBe('beauty');
  const household = {...comparison, intent: 'cost_of_living', resultKind: 'generic', slots: [],
    who: {kind: 'party'}, labels: ['grocery-prices','cost-of-living']};
  expect(instructionIntent(household, 'Monthly family grocery spending').labels[0]).toBe('statistics');
  for (const input of [comparison, household]) {
    for (const extra of [{where: {kind:'place'}}, {when: {text:'today'}}, {slots:[{name:'brand', value:'Example'}]}]) {
      const scoped = {...input, ...extra};
      expect(instructionIntent(scoped, text)).toBe(scoped);
    }
    expect(instructionIntent(input, 'https://example.org')).toBe(input);
  }
});

test('discovery ignores unrelated widgets while keeping named and capable sites', () => {
  for (const [apiHost, name, label] of [
    ['clutch.co', 'get_hiring_recommended_providers', 'cleaning'],
    ['www.bigbasket.com', 'get_cart', 'subscriptions'],
    ['www.kinguin.net', 'list_badge_banners', 'product-search'],
    ['retailing.jp.yamaha.com', 'list_generate_204', 'shopping'],
  ]) {
    const site = {apiHost, tools: [{name}]};
    const other = {apiHost: 'other.example', tools: [{name: 'search_products'}]};
    const request = {labels: [label]};
    expect(preferReadTools([site, other], request, [])).toEqual([other]);
    expect(preferReadTools([site, other], request, [apiHost])).toContain(site);
    expect(preferReadTools([site], request, [])).toEqual([site]);
    const mixed = {...site, tools: [...site.tools, ...other.tools]};
    expect(preferReadTools([mixed, other], request, [])).toContain(mixed);
    expect(preferReadTools([site, other], {labels: ['account']}, [])).toContain(site);
  }
});

test.each(['de','en','es','fr','it','ja','ko','pt','ru','sv','th','uk','vi','zh','zh-hant'])(
  'widget-only catalogs leave room for search in %s', language => {
    for (const [apiHost, name, label] of [
      ['us.api.userled.io', 'create_identify', 'real-estate'],
      ['onboard.triptease.io', 'list_identity', 'flatshare'],
      ['data.eu.pendo.io', 'get_data_guide', 'student-housing'],
      ['us-west-2-chat-server.frontapp.com', 'initialize_chat_session', 'phone-buyback'],
      ['e9a53e6a1515ea5aa010fd276844ce.0b.environment.api.powerplatform.com',
        'list_powervirtualagents_regionalchannelsettings', 'financial-aid'],
    ]) {
      const widget = {apiHost, tools: [{name}]};
      const search = {apiHost: 'directory.example', tools: [{name: 'search_listings'}]};
      const input = {language, labels: [label]};
      expect(preferReadTools([widget, search], input, [])).toEqual([search]);
      expect(preferReadTools([widget, search], input, [apiHost])).toContain(widget);
      expect(preferReadTools([widget, search], {...input, labels: ['customer-support']}, [])).toContain(widget);
      const mixed = {...widget, tools: [...widget.tools, ...search.tools]};
      expect(preferReadTools([mixed, search], input, [])).toContain(mixed);
    }
  });

test.each(['en','de','fr','es','it','pt','sv','ja','ko','zh-hant','zh','th','uk','vi','ru'])(
  'discovery filters retain newly capable providers (%s)', language => {
    for (const [label, apiHost, name] of [
      ['flights', 'klconcert.com', 'list_concerts'],
      ['personal-loans', 'api.hyperlend.finance', 'get_native_staking_apy'],
      ['savings', 'auth.deriv.com', 'submit_recovery_flow'],
      ['delivery', 'obseu.netgreencolumn.com', 'create_mon'],
      ['camera-rental', 'kyiv.karabas.com', 'list_events'],
      ['clothing-shopping', 'pricing-context-service.personalization.vpsvc.com', 'get_pricingcontext_vistaprint_us'],
      ['fitness-classes', 'pro.ixl.com', 'get_family_subscription_price'],
      ['fitness-classes', 'dvc-lightcycle-api.wdprapps.disney.com', 'calculate_membership_cost'],
      ['card-grading', 'www.citi.com', 'get_credit_card_offer_pricing'],
      ['card-grading', 'blog.pricecharting.com', 'list'],
    ]) {
      const site = {apiHost, tools: [{name}]};
      const request = {language, labels: [label]};
      expect(widgetMismatch(request, site)).toBe(true);
      expect(widgetMismatch({...request, labels: ['subscriptions']}, site)).toBe(false);
      expect(widgetMismatch(request, {...site, tools: [{name}, {name: 'search_services'}]})).toBe(false);
    }
  });

test.each([
  "Wie bekomme ich einen Kredit mit schlechter Bonität?",
  "How can I borrow with poor credit?",
  "Comment obtenir un prêt personnel avec un mauvais historique de crédit",
  "Cómo conseguir un préstamo personal con mal historial crediticio",
  "Come ottenere un prestito personale con cattivo credito",
  "Como conseguir empréstimo pessoal com nome sujo",
  "信用情報に傷があってもカードローンを借りる方法",
  "信用不佳如何申請個人貸款",
  "信用不良如何申请个人贷款",
  "วิธีขอสินเชื่อส่วนบุคคลเมื่อประวัติเครดิตไม่ดี",
  "Cách vay cá nhân khi có lịch sử tín dụng xấu",
  "Як отримати споживчий кредит з поганою кредитною історією",
  "Как получить потребительский кредит с плохой кредитной историей",
  "How to get a personal loan with bad credit",
  "Hur får jag ett privatlån med betalningsanmärkningar?",
  "신용 나쁠 때 개인 대출 받는 방법"
])('credit history instructions %s', text => {
  const input = {intent: 'loan_search', resultKind: 'generic', selection: 'all',
    location_needed: false, labels: ['loans', 'interest-rates'],
    slots: [{name: 'credit_history', value: 'poor'}]};
  expect(instructionIntent(input, text).resultKind).toBe('article');
  expect(instructionIntent(input, text + ' 5%')).toBe(input);
  for (const extra of [{when: {text: 'today'}}, {where: {kind: 'current'}},
    {slots: [...input.slots, {name: 'bank', value: 'Example'}]}]) {
    const specific = {...input, ...extra};
    expect(instructionIntent(specific, text)).toBe(specific);
  }
});

describe('parcel quotes', () => {
  it.each(['shipping_cost_quote', 'shipping_price_comparison'])('excludes supplier freight for %s', intent => {
    const request = {intent, labels: ['parcel-shipping', 'bicycles']};
    const site = {apiHost: 'shop.en.made-in-china.com', tools: [{name: 'estimate_product_freight'}]};
    expect(supplierFreightMismatch(request, site)).toBe(true);
    expect(supplierFreightMismatch({...request, labels: ['shipping', 'wholesale']}, site)).toBe(false);
    expect(supplierFreightMismatch(request, {...site, tools: [{name: 'quote_parcel'}]})).toBe(false);
  });

  it('prefers parcel services over telemetry while respecting explicit sites', () => {
    const beacon = {apiHost: 'metrics.example', tools: [{name: 'create_mon'}]};
    const service = {apiHost: 'post.example', tools: [{name: 'list_shipping_services'}]};
    const sites = [beacon, service];
    const request = {intent: 'parcel_shipping', labels: ['shipping']};
    expect(preferParcelServices(sites, request, [])).toEqual([service, beacon]);
    expect(preferParcelServices(sites, request, [beacon.apiHost])).toBe(sites);
    expect(preferParcelServices(sites, {...request, intent: 'product_search'}, [])).toBe(sites);
  });
});

test.each(['en','de','fr','es','it','pt','sv','ja','ko','zh-hant','zh','th','uk','vi','ru'])(
  'inventory and roommate search omit only unrelated widgets (%s)', language => {
    for (const [intent, label, apiHost, name] of [
      ['roommate_search', 'identity-verification', 'us.api.userled.io', 'create_identify'],
      ['roommate_search', 'identity-verification', 'onboard.triptease.io', 'list_claim'],
      ['roommate_search', 'identity-verification', 'somni.accenture.com', 'create_ee_or2_identity_acquire'],
      ['used_vehicle_search', 'vehicle-listings', 'ce.lamborghini.com', 'get_revuelto_consumption_emissions'],
      ['used_car_search', 'used-cars', 'server.popbrain.ai', 'list_service_history_makes'],
    ]) {
      const request = {language, intent, labels: [label]};
      const site = {apiHost, tools: [{name}]};
      expect(widgetMismatch(request, site)).toBe(true);
      expect(widgetMismatch({...request, intent: 'lookup'}, site)).toBe(false);
      expect(widgetMismatch(request, {...site, tools: [{name}, {name: 'search_listings'}]})).toBe(false);
      expect(preferReadTools([site], request, [apiHost])).toContain(site);
    }
  });

describe.each(['en','de','fr','es','it','pt','sv','ja','ko','zh','zh-hant','th','vi','uk','ru'])(
  'service and safety discovery in %s', language => {
    const site = (apiHost: string, name: string) => ({apiHost, tools: [{name}]});
    it('keeps named and mixed catalogs while removing unrelated operations', () => {
      for (const [intent, label, host, name] of [
        ['resume_service', 'careers', 'hh.kz', 'search_jobs'],
        ['resume_writing_service', 'marketplace', 'careers.epam.com', 'create_logs_public_ui'],
        ['internet_provider_comparison', 'reviews', 'socket.idoctor.kz', 'list_socket'],
      ]) {
        const request = {intent, language, labels: [label]};
        const candidate = site(host, name);
        expect(widgetMismatch(request, candidate)).toBe(true);
        expect(widgetMismatch({...request, intent: 'job_search'}, candidate)).toBe(false);
        expect(widgetMismatch(request, {...candidate, tools: [{name}, {name: 'search_services'}]})).toBe(false);
        expect(preferReadTools([candidate, site('example.org', 'search_services')], request, [host])).toContain(candidate);
      }
    });
    it('requires searchable local articles and preserves requested editions', () => {
      const request = {intent: 'electrical_safety_info', language, labels: ['knowledge-base', 'articles'],
        resultKind: 'article', selection: 'single', slots: [], location_needed: false};
      const english = site('en.wikipedia.org', 'search_articles');
      const local = site(language.split('-')[0] + '.wikipedia.org', 'search_articles');
      const sites = language === 'en' ? [english] : [local, english];
      expect(preferReadTools(sites, request, [])).toEqual([local]);
      expect(preferReadTools([english], request, [])).toEqual([english]);
      expect(preferReadTools(sites, request, [english.apiHost])).toContain(english);
      for (const extra of [{when: 'today'}, {where: 'London'}, {slots: [{name: 'address'}]}, {requestText: 'English sources'}]) {
        expect(preferReadTools(sites, {...request, ...extra}, [])).toContain(english);
      }
    });
  });

test.each([
  ['mobile-network-coverage', 'area-codes.cybo.com', 'list_geo_iso'],
  ['mobile-network-coverage', 'default534253fcdfb6462fb5cacbe81939f5.ee.environment.api.powerplatform.com', 'list_powervirtualagents_regionalchannelsettings'],
  ['mobile-plans', 'twgholidays.com', 'list_activities_es'],
  ['printing-services', 'www.abebooks.de', 'get_book_pricing'],
  ['printing-services', 'www.abebooks.fr', 'get_book_pricing'],
  ['secondhand-shopping', 'shop.unesco.org', 'get_product_recommendations'],
  ['secondhand-shopping', 'store.kyivindependent.com', 'get_product_variant'],
  ['mortgages', 'creditapplication.harley-davidson.com', 'list_vehicles'],
  ['home-loans', 'api.hyperlend.finance', 'get_native_staking_apy'],
  ['mortgages', 'app.hyperlend.finance', 'get_swap_gas_price'],
  ['shopping', 'apiv1.guinnessworldrecords.com', 'list_keywords_country_en'],
  ['train-tickets', 'payment-iframe.ticket2attraction.com', 'get_discount_tickets'],
  ['bus-tickets', 'travel.ticketmaster.com', 'list_attractions'],
])('%s discovery skips unrelated operations on %s', (label, apiHost, name) => {
  const site = {apiHost, tools: [{name}]};
  const alternative = {apiHost: 'example.org', tools: [{name: 'search'}]};
  const request = {labels: [label]};
  const sites = [site, alternative];
  expect(preferReadTools(sites, request, [])).toEqual([alternative]);
  expect(preferReadTools(sites, request, [apiHost])).toEqual(sites);
  expect(preferReadTools([site], request, [])).toEqual([site]);
  expect(preferReadTools(sites, {labels: ['events']}, [])).toEqual(sites);
  expect(widgetMismatch(request, {...site, tools: [...site.tools, {name: 'search'}]})).toBe(false);
});

test.each(['en','de','fr','it','es','pt','sv','ru','uk','ja','ko','zh','zh-hant','th','vi'])(
  'specialized searches skip unrelated widgets only with alternatives in %s', language => {
  for (const [intent, label, apiHost, name] of [
    ['room_rental_search', 'housing', 'www.habitat.org', 'list_country_code'],
    ['apartment_rental', 'rental-listings', 'main--petplace--hlxsites.aem.live', 'list_pet_adoption_placeholders'],
    ['apartment_rental', 'housing', 'api.pawprint.dev', 'get_platform_fees'],
    ['free_giveaways', 'community', 'buy.garmin.com', 'get_priced_cart'],
    ['helpline_search', 'mental-health', 'ccgw.oncehub.com', 'list_co_bots_display_settings'],
    ['pet_insurance_comparison', 'pet-insurance', 'main--petplace--hlxsites.aem.live', 'list_pet_adoption_placeholders'],
    ['product_search', 'grocery-shopping', 'beoecomapi.bang-olufsen.com', 'create_stockoperation_skuavailability'],
    ['meal_box_search', 'meal-kits', 'tienda.consum.es', 'list_languages'],
    ['telehealth_session_search', 'telehealth', 'www.physiology.org', 'list_rest_api_rd_login_status_fullname'],
    ['tutor_search', 'entrance-exams', 'ucla.api.geckoengage.com', 'create_workflows_trigger'],
    ['tutor_search', 'entrance-exams', 'utk.api.geckoengage.com', 'create_workflows_trigger'],
    ['trip_search', 'travel', 'www.aircreebec.ca', 'create_jsd_oneshot_b9d4778be3d9_0_626646970207069_1795803923_y_z'],
    ['trip_search', 'travel', 'api.reservations.aircreebec.ca', 'create_sessions_initialize'],
    ['conversation_topics', 'articles', 'noibu.com', 'list_recommended_questions'],
    ['apartment_rental', 'vacation-rentals', 'seller.alibaba.com', 'list_banners'],
    ['product_search', 'shopping', 'jomashop.com', 'create_shipping_offer_quote'],
    ['product_search', 'shopping', 'www.tomshardware.com', 'create_events_handler_future_ecomtech_hawk_widgets_v1'],
    ['birthday_wishes', 'articles', 'artistalley.org', 'get_inbox_pulse'],
    ['credit_card_search', 'finance', 'cruises.united.com', 'list_cruise_lines'],
    ['credit_card_comparison', 'banking', 'cruise-with-points.marriott.com', 'list_departure_ports'],
    ['credit_card_search', 'credit-cards', 'www.nz.kayak.com', 'get_active_trip'],
    ['credit_card_search', 'credit-cards', 'www.za.kayak.com', 'get_trip_data'],
  ]) {
    const request = {intent, language, labels: [label]};
    const site = {apiHost, tools: [{name}]};
    const alternative = {apiHost: 'directory.example', tools: [{name: 'search'}]};
    const sites = [site, alternative];
    expect(preferReadTools(sites, request, [])).toEqual([alternative]);
    expect(preferReadTools(sites, request, [apiHost])).toContain(site);
    expect(preferReadTools([site], request, [])).toEqual([site]);
    expect(widgetMismatch({...request, intent: 'travel'}, site)).toBe(false);
    expect(widgetMismatch(request, {...site, tools: [...site.tools, {name: 'search'}]})).toBe(false);
  }
});

test('named-area retail searches keep dealer sources ahead of place search', () => {
  const supplier = {apiHost: 'supplier.en.made-in-china.com', tools: [{name: 'list_recommended_products'}]};
  const photon = {apiHost: 'photon.komoot.io', tools: [{name: 'search_places_near'}]};
  const shops = Array.from({length: defaultSites - 1}, (_, i) => ({apiHost: 'shop' + i, tools: [{name: 'find_stores'}]}));
  const sites = [...shops, supplier, photon];
  for (const language of ['en','de','fr','it','es','pt','sv','ru','uk','ja','ko','zh','zh-hant','th','vi']) {
    const request = {language, intent: 'store_locator', resultKind: 'place', selection: 'all',
      labels: ['store-locations','business-directory','retail'], where: {kind: 'place', places: [{name: 'Roma', role: 'area'}]}};
    for (const intent of ['store_locator','dealer_search']) {
      expect(preferReadTools(sites, {...request, intent}, ['shop0'])).toEqual([...shops, photon, supplier]);
    }
    for (const change of [{where: null}, {when: 'today'}, {selection: 'single'}, {intent: 'product_search'}]) {
      expect(preferReadTools(sites, {...request, ...change}, [])).toEqual(sites);
    }
    expect(preferReadTools(sites, request, [supplier.apiHost])).toEqual(sites);
    for (const variant of [[...shops, supplier, {...photon, tools: []}],
      [...shops, {...supplier, tools: [...supplier.tools, {name: 'find_stores'}]}, photon]]) {
      expect(preferReadTools(variant, request, [])).toEqual(variant);
    }
  }
});

test('unrelated inventory is filtered only for matching discovery operations', () => {
  for (const [intent, label, apiHost, name] of [
    ['bank_account_comparison', 'banking', 'biggo.jp', 'search_products'],
    ['mortgage_rates', 'mortgages', 'data.beefy.finance', 'get_vault_ranges'],
    ['credit_card_search', 'credit-cards', 'handytarife.check24.de', 'apply_sim_filter'],
    ['parking_search', 'parking', 'rest.budgetair.com', 'search_airports'],
    ['ride_search', 'transport', 'bonbanh.com', 'search_cars'],
    ['carpool_search', 'carpools', 'twgholidays.com', 'list_resort_prices'],
    ['internet_service_availability', 'broadband', 'api.waqi.info', 'get_current_location'],
  ]) {
    const request = {intent, labels: [label]};
    const site = {apiHost, tools: [{name}]};
    expect(widgetMismatch(request, site)).toBe(true);
    expect(widgetMismatch({...request, intent: 'product_search'}, site)).toBe(false);
    expect(widgetMismatch(request, {...site, tools: [{name}, {name: 'search_offers'}]})).toBe(false);
    expect(preferReadTools([site, {apiHost: 'example.org', tools: []}], request, [apiHost])
      .some(s => s.apiHost === apiHost)).toBe(true);
  }
});

test.each('en es de fr it pt sv zh zh-hant ja ko ru uk th vi'.split(' '))('unrelated directories respect capabilities and explicit hosts in %s', language => {
  for (const [label, apiHost, name] of [
    ['internet-providers', 'service-provider.zyxel.com', 'list_service_provider'],
    ['parking-reservations', 'ksrtc.in', 'list_pickups_by_city'],
    ['parking', 'www.palast.berlin', 'list_shows_and_tickets'],
    ['find-parking', 'dayt.events', 'list_events'],
    ['energy-comparison', 'comparemylaundry.co.uk', 'list_cleaners'],
    ...['government-services', 'find-doctors', 'parking-reservations']
      .map(label => [label, 'iscorp.com', 'list_appointment_types']),
  ]) {
    const request = {labels: [label], language};
    const site = {apiHost, tools: [{name}]};
    expect(widgetMismatch(request, site)).toBe(true);
    expect(widgetMismatch({labels: ['appointments']}, site)).toBe(false);
    expect(widgetMismatch(request, {...site, tools: [{name}, {name: 'search_inventory'}]})).toBe(false);
    const alternative = {apiHost: 'example.org', tools: [{name: 'search_inventory'}]};
    expect(preferReadTools([site, alternative], request, [])).toEqual([alternative]);
    expect(preferReadTools([site, alternative], request, [apiHost])).toContain(site);
    expect(preferReadTools([site], request, [])).toContain(site);
  }
});

test('catalog and pattern searches skip unrelated widgets only with alternatives', () => {
  for (const language of ['fr','es','it','pt','sv','ja','ko','zh-hant','zh','th','vi','uk','ru','en','de']) {
    for (const [intent, label, apiHost, name] of [
      ['product_search', 'shopping', 'www.comparitech.com', 'list_wp_admin_admin_ajax'],
      ['price_comparison', 'product-catalog', 'www.expansion.com', 'list_app_fondos_listacategoriasjson'],
      ['product_search', 'shopping', 'comparador.expansion.com', 'list_composer_logexecutionstats'],
      ['product_search', 'shopping', 'rtings.com', 'update_user_preferences'],
      ['pattern_search', 'articles', 'justrecipes.net', 'list_recipes'],
      ['pattern_search', 'blogging', 'www.lacucinaitaliana.it', 'list_editor_picks'],
    ]) {
      const request = {language, intent, labels: [label]};
      const site = {apiHost, tools: [{name}]};
      expect(widgetMismatch(request, site)).toBe(true);
      expect(widgetMismatch({...request, intent: 'recipe_search'}, site)).toBe(false);
      expect(widgetMismatch(request, {...site, tools: [{name}, {name: 'search_catalog'}]})).toBe(false);
    }
  }
});

test.each([
  ['app.convertbox.com', 'movie_showtimes', 'cinema', 'get_embed_boxes'],
  ['auto.ria.com', 'furniture_giveaway', 'couch', 'search_cars'],
  ['business.bookdelivery.com', 'grocery_delivery', 'delivery', 'list_i18n_all'],
  ['kilolab.fr', 'grocery_delivery', 'delivery', 'list_available_washers'],
  ['www.freshdirect.com', 'food_delivery', 'food-delivery', 'list_analytics_session_api'],
  ['www.seamless.com', 'food_delivery', 'food-delivery', 'list_eat_static_content'],
])('preserve explicit and expanded tools for %s', (apiHost, intent, label, name) => {
  const site = {apiHost, tools: [{name}]};
  const other = {apiHost: 'example.org', tools: [{name: 'search'}]};
  const request = {intent, labels: [label]};
  expect(widgetMismatch(request, site)).toBe(true);
  expect(widgetMismatch({...request, labels: ['vehicle-search']}, site)).toBe(false);
  expect(widgetMismatch(request, {...site, tools: [...site.tools, {name: 'search'}]})).toBe(false);
  expect(preferReadTools([site, other], request, [apiHost])).toContain(site);
});

test.each('en de fr es it pt sv ja ko zh zh-hant th vi uk ru'.split(' '))('local directory slots in %s', language => {
  for (const shape of [
    {intent: 'branch_locator', labels: ['banking', 'branch-locator', 'credit-cards'], slots: [{name: 'product', value: 'credit card'}]},
    {intent: 'auction_search', labels: ['vehicle-auctions'], slots: [{name: 'vehicle', value: 'car'}]},
    {intent: 'vehicle_auction_search', labels: ['vehicle-auctions'], slots: [{name: 'access', value: 'public'}]},
  ]) {
    const input = {...shape, language, selection: 'all', resultKind: 'place', location_needed: true,
      where: {kind: 'current', places: []}};
    expect(supplementalSearch(input)?.tool).toBe('search_places_near');
    for (const change of [{when: {text: 'Monday'}}, {who: 'Bank'}, {selection: 'single'}, {where: null},
      {intent: 'application'}, {slots: [{name: 'vin'}]}, {requestText: 'bid.cars'}])
      expect(supplementalSearch({...input, ...change})).toBeFalsy();
  }
});

test.each([
  ["de", "Lohnt sich der Nachtzug im Vergleich zum Fliegen", "Nachtzug", "Fliegen"],
  ["fr", "Le train de nuit vaut-il le coup par rapport à l'avion", "train de nuit", "avion"],
  ["es", "¿Merece la pena el tren nocturno frente al avión?", "tren nocturno", "avión"],
  ["it", "Il treno notturno conviene rispetto all'aereo", "treno notturno", "aereo"],
  ["pt", "Vale a pena pegar o trem noturno em vez de voar?", "trem noturno", "voar"],
  ["ko", "비행기 대신 야간열차 타는 게 나을까", "야간열차", "비행기"],
  ["zh-hant", "夜車比搭飛機划算嗎", "夜車", "飛機"],
  ["zh", "和飞机比，夜班火车值得坐吗", "夜班火车", "飞机"],
  ["th", "รถไฟกลางคืนคุ้มกว่าการบินไหม", "รถไฟกลางคืน", "การบิน"],
  ["vi", "Tàu đêm có đáng hơn so với đi máy bay không", "Tàu đêm", "máy bay"],
  ["uk", "Чи варте нічного поїзда порівняно з літаком", "нічного поїзда", "літаком"],
  ["ru", "Стоит ли ночной поезд того по сравнению с перелетом", "ночной поезд", "перелетом"],
  ["en", "Is the night train worth it compared to flying", "night train", "flying"],
  ["sv", "Är nattåget värt det jämfört med att flyga?", "nattåget", "flyga"],
  ["ja", "飛行機と比べて夜行列車は乗る価値ある？", "夜行列車", "飛行機"],
  ['en', 'Sleeper train versus flights', 'sleeper train', 'flights'],
])('rail and air advice in %s', (language, requestText, train, air) => {
  const request = {language, requestText, intent: 'trip_comparison', labels: ['rail', 'travel', 'flights'],
    resultKind: 'generic', location_needed: false, slots: [train, air].map(value => ({name: 'transport', value}))};
  const host = language.split('-')[0] + '.wikivoyage.org';
  const servers = [{apiHost: 'www.omio.com', tools: []}, {apiHost: host, tools: [{name: 'search_articles'}]}];
  if (['ko', 'th'].includes(language)) expect(discoverySetting(request)).toBeUndefined();
  else expect(preferReadTools(servers, request, [])).toEqual([servers[1]]);
  for (const extra of [{when: 'today'}, {where: 'Rome'}, {intent: 'ticket_search'},
    {requestText: requestText + ' Omio'}, {slots: [...request.slots, {name: 'destination', value: 'Paris'}]}])
    expect(discoverySetting({...request, ...extra})).toBeUndefined();
});

test.each([
  ['rental-listings', 'www.591.com.tw', 'check_mobile_registered'],
  ['bike-rental', 'parkshare-backend-production.up.railway.app', 'list_payments_config'],
  ['telecom', 'www.trainingpeaks.com', 'search_training_plans'],
  ['market-data', 'kundenservice.zvab.com', 'get_buying_help_aura_data'],
  ['auctions', 'mirlo.space', 'list_top_sold_track_groups'],
  ['beauty-services', 'mindbody.chilipiper.com', 'get_widget_appearance'],
])('filter unrelated operations for %s only with an alternative', (label, apiHost, name) => {
  const site = {apiHost, tools: [{name}]};
  const other = {apiHost: 'example.org', tools: [{name: 'search_listings'}]};
  const request = {labels: [label]};
  expect(preferReadTools([site, other], request, [])).toEqual([other]);
  expect(preferReadTools([site], request, [])).toEqual([site]);
  expect(preferReadTools([site, other], request, [apiHost])).toContain(site);
  expect(widgetMismatch({labels: ['weather']}, site)).toBe(false);
  expect(widgetMismatch(request, {...site, tools: [...site.tools, ...other.tools]})).toBe(false);
});

test('bid-only tools remain available for bidding', () => {
  const site = {apiHost: 'api.knock.app', tools: [{name: 'place_bid'}]};
  expect(widgetMismatch({labels: ['auctions'], intent: 'auction_comparison'}, site)).toBe(true);
  expect(widgetMismatch({labels: ['auctions'], intent: 'automatic_bidding'}, site)).toBe(false);
});

test.each([
  ['loan_search', 'loans', 'proxy.sky.money', 'create'],
  ['loan_comparison', 'personal-loans', 'api.liquity.org', 'list_ethereum'],
  ['ski_pass_comparison', 'skiing', 'compare.buyhatke.com', 'get_flights'],
  ['ski_pass_comparison', 'ski-resorts', 'fly-cruises.com', 'list_entries_page_compare'],
  ['ski_pass_comparison', 'skiing', 'accomapi.assistcard.com', 'list_destinations'],
  ['ski_pass_comparison', 'skiing', '2.rome.api.flipkart.com', 'suggest_flight_locations'],
])('%s excludes unrelated operations on %s at %s', (intent, label, apiHost, name) => {
  const site = {apiHost, tools: [{name}]};
  const other = {apiHost: 'other.example', tools: [{name: 'search'}]};
  for (const language of ['en','es','fr','de','it','pt','sv','ja','ko','zh','zh-hant','th','vi','uk','ru']) {
    const request = {intent, labels: intent.startsWith('loan') ? [label, 'interest-rates'] : [label], language};
    expect(preferReadTools([site, other], request, [])).toEqual([other]);
    expect(preferReadTools([site, other], request, [apiHost])).toContain(site);
    expect(widgetMismatch(request, {...site, tools: [...site.tools, ...other.tools]})).toBe(false);
    expect(widgetMismatch({...request, labels: ['travel']}, site)).toBe(false);
  }
});

const rentalChoice = {intent: 'transport_comparison', labels: ['car-rental', 'travel'],
  selection: 'best', location_needed: false, resultKind: 'product', slots: [], language: 'en',
  requestText: 'Taxi versus car rental for one week'};
test('transport mode advice keeps concrete bookings and named services out', () => {
  expect(discoverySetting(rentalChoice)?.host).toBe('en.wikivoyage.org');
  for (const extra of [' in Berlin', ' tomorrow', ' with Uber', ' for $50', ' book now']) {
    expect(discoverySetting({...rentalChoice, requestText: rentalChoice.requestText + extra})).toBeUndefined();
  }
  for (const override of [{location_needed: true}, {when: {start: '2027-01-01'}},
    {where: {kind: 'current'}}, {slots: [{name: 'pickup', value: 'airport'}]}]) {
    expect(discoverySetting({...rentalChoice, ...override})).toBeUndefined();
  }
});

test.each(['de','en','es','fr','it','ja','ko','pt','ru','sv','th','uk','vi','zh','zh-hant'])(
  'room and product discovery ignore widget-only tools in %s', language => {
    for (const [apiHost, name, label] of [
      ['ceros.com', 'get_guest_meeting_config', 'room-booking'],
      ['chargeplanner.retailsonar.com', 'get_meeting', 'room-rentals'],
      ['cache-essential-apps.cc', 'list_config_ecoflow_europe_myshopify', 'price-comparison'],
      ['v2.sizeguides.eastsideco.io', 'create_conversation', 'second-hand'],
    ]) {
      const site = {apiHost, tools: [{name}]};
      const request = {language, labels: [label]};
      expect(widgetMismatch(request, site)).toBe(true);
      expect(widgetMismatch({...request, labels: ['size-guides']}, site)).toBe(false);
      expect(widgetMismatch(request, {...site, tools: [{name}, {name: 'search_inventory'}]})).toBe(false);
      expect(preferReadTools([site, {apiHost: 'other', tools: []}], request, [apiHost])).toContain(site);
    }
  });

test.each([
  ['gym', 'How can I cancel my gym subscription?'],
  ['Fitnessstudio', 'Wie kündige ich meinen Vertrag im Fitnessstudio?'],
  ['salle de sport', 'Comment résilier mon abonnement à la salle de sport ?'],
  ['gimnasio', 'Cómo cancelar mi suscripción al gimnasio'],
  ['academia', 'Como cancelar meu plano da academia?'],
  ['palestra', 'Come disdire la mia iscrizione in palestra'],
  ['gym', 'Hur avslutar jag mitt gymkort?'],
  ['ジム', 'ジムを解約する方法'],
  ['헬스장', '헬스장 해지 방법'],
  ['健身房', '如何取消健身房會員資格'],
  ['健身房', '如何取消健身房会员资格'],
  ['ฟิตเนส', 'วิธียกเลิกสมาชิกฟิตเนส'],
  ['phòng gym', 'Cách hủy đăng ký phòng gym'],
  ['спортзал', 'Як скасувати абонемент у спортзал'],
  ['спортзал', 'Как отменить подписку в спортзал'],
])('membership help with a generic service type %s', (value, question) => {
  const base = {intent: 'membership_cancellation', labels: ['subscriptions', 'account-management'],
    selection: 'single', location_needed: false, slots: [{name: 'service_type', value}]};
  expect(instructionIntent(base, question).labels).toEqual(['subscriptions', 'help-center', 'articles']);
  for (const extra of [{slots: [{name: 'service_type', value: 'Golds Gym'}]},
    {when: {kind: 'date'}}, {location_needed: true}]) {
    expect(instructionIntent({...base, ...extra}, question).labels).toContain('account-management');
  }
});

test.each(['sketchpad', 'Skizzenbuch', 'carnet de dessin', 'cuaderno de dibujo',
  'blocco da disegno', 'caderno de desenho', 'skissblock', 'スケッチブック', '스케치북',
  '速寫本', '速写本', 'สมุดสเก็ตช์', 'sổ vẽ', 'скетчбуки', 'скетчбук'])('paper supplies for %s', value => {
  const request = {intent: 'product_search', resultKind: 'product', selection: 'best',
    location_needed: false, labels: ['shopping', 'product-catalog', 'reviews'],
    slots: [{name: 'product', value}]};
  expect(instructionIntent(request, value).labels[0]).toBe('office-supplies');
  for (const change of [{when: {}}, {where: {}}, {who: {}}, {intent: 'product_order'},
    {slots: [...request.slots, {name: 'site', value: 'Amazon'}]}, {resultKind: 'app'}]) {
    const other = {...request, ...change};
    expect(instructionIntent(other, value)).toBe(other);
  }
  expect(instructionIntent(request, 'Autodesk Sketchbook')).toBe(request);
});

test.each(['de','en','es','fr','it','ja','ko','pt','ru','sv','th','uk','vi','zh','zh-hant'])(
  'spa passes, vacation rentals and website builders preserve explicit and capable sites (%s)', language => {
    for (const [intent, label, apiHost, name] of [
      ['vacation_rental', 'vacation-rentals', '511.org', 'get_map_layer_data'],
      ['vacation_rental', 'vacation-rentals', 'carsandstays.delta.com', 'list_vacation_destinations_for_origin'],
      ['vacation_rental', 'vacation-rentals', 'maps.campendium.com', 'list_pois_campers_choice'],
      ['vacation_rental', 'vacation-rentals', 'saleslink.aa.com', 'get_san_francisco_weather_advisory_nov_23'],
      ['spa_day_pass_deals', 'deals', 'www.zooplus.es', 'list_products'],
      ['spa_day_pass_deals', 'deals', 'ca.dinahosting.com', 'list_notifications'],
      ['spa_day_pass_deals', 'deals', 'data.diariovasco.com', 'create_ee_or2_interact'],
      ['website_builder_search', 'website-builder', 'creations.mattel.com', 'get_product'],
      ['website_builder_search', 'website-builder', 'kling.ai', 'list_followed_creatives'],
      ['website_builder_search', 'website-builder', 'www.ebay.com', 'list_deal_listings'],
    ]) {
      const site = {apiHost, tools: [{name}]};
      const search = {apiHost: 'directory.example', tools: [{name: 'search_offers'}]};
      const input = {language, labels: [label], intent};
      expect(preferReadTools([site, search], input, [])).toEqual([search]);
      expect(preferReadTools([site, search], input, [apiHost])).toContain(site);
      expect(preferReadTools([site, search], {...input, intent: 'booking_details'}, [])).toContain(site);
      const mixed = {...site, tools: [...site.tools, ...search.tools]};
      expect(preferReadTools([mixed, search], input, [])).toContain(mixed);
    }
  });

test.each(['en', 'de', 'fr', 'es', 'it', 'pt', 'sv', 'zh', 'zh-hant', 'ja', 'ko', 'ru', 'uk', 'th', 'vi'])(
  'match fixed French news feed to article language %s', language => {
    const feed = {apiHost: 'fr.uci.org', tools: [{name: 'list_news'}]};
    const search = {apiHost: 'www.adn.com', tools: [{name: 'search_stories'}]};
    const request = {language, intent: 'news', labels: ['news', 'sports'], resultKind: 'article'};
    const sites = [search, feed];
    expect(preferReadTools(sites, request, [])).toEqual(language === 'fr' ? sites : [search]);
    expect(preferReadTools(sites, request, [feed.apiHost])).toContain(feed);
    expect(preferReadTools([feed], request, [])).toContain(feed);
    expect(widgetMismatch({...request, resultKind: 'event'}, feed)).toBeFalsy();
    expect(widgetMismatch(request, {...feed, tools: [{name: 'get_rankings_details'}]})).toBeFalsy();
  },
);

describe('business naming guidance', () => {
  const base = {intent: 'name_availability', labels: ['domain-registration'], slots: [],
    location_needed: false, resultKind: 'generic'};
  test.each([
    'Firmennamen auswählen und prüfen, ob er schon vergeben ist',
    'Comment choisir un nom et vérifier qu\'il est disponible',
    'Cómo elegir un nombre y comprobar si ya está registrado',
    'Come scegliere un nome e verificare se è già in uso',
    'Como escolher um nome e verificar se já está registrado',
    'Hur väljer man ett namn och kontrollerar om det är upptaget',
    '事業名の決め方と重複確認の方法',
    '상호를 정하고 사용 중인지 확인하는 방법',
    '如何取公司名稱並查詢是否已被使用',
    '如何挑选名称并查询是否已被注册',
    'วิธีตั้งชื่อและตรวจสอบว่าชื่อถูกใช้แล้วหรือยัง',
    'Как выбрать название и проверить, не занято ли оно',
    'How to pick a name and check if it is taken',
    'Cách chọn tên và kiểm tra xem đã có người dùng chưa',
    'Як вибрати назву і перевірити, чи вона зайнята',
    'How can I choose a business name?',
    'Как подобрать название фирмы?',
  ])('recognizes advice in %s', text => {
    expect(instructionIntent(base, text)).toMatchObject({intent: 'naming_guide', resultKind: 'article', what: text});
  });
  test('preserves concrete checks', () => {
    const text = 'How to choose a name';
    for (const extra of [{slots: [{name: 'domain', value: 'example.org'}]}, {where: 'Madrid'},
      {when: 'today'}, {who: 'Namecheap'}, {location_needed: true}]) {
      const input = {...base, ...extra};
      expect(instructionIntent(input, text)).toBe(input);
    }
    for (const query of ['Check Atlas', text + ' on Namecheap', text + ' for example.org']) {
      expect(instructionIntent(base, query)).toBe(base);
    }
  });
});

it('keeps showtime, retail subscription and surface transport searches clear of unrelated tools', () => {
  for (const [intent, label, apiHost, name] of [
    ['movie_showtimes', 'cinema-showtimes', 'chargebee-infra.api.trainn.co', 'get_video_xku3pzqp_subtitles'],
    ['movie_showtimes', 'movie-showtimes', 'opensubtitles.org', 'list_anubis_static_locales_manifest'],
    ['movie_showtimes', 'showtimes', 'www.movieboxpro.app', 'create_index_index_srt_translate'],
    ['bus_search', 'bus-schedules', 'booking.bajaferries.com.mx', 'create_es'],
    ['train_ticket_search', 'rail', 'booking.bajaferries.com.mx', 'create_es_book_journey_booking_journeysearch'],
    ['coffee_subscription', 'shopping', 'api.autorefresh.io', 'list_subscription_plans'],
    ['subscription_purchase', 'product-catalog', 'api.autorefresh.io', 'get_account'],
  ]) {
    const site = {apiHost, tools: [{name}]};
    const other = {apiHost: 'example.org', tools: [{name: 'search'}]};
    for (const language of ['en','de','fr','es','it','pt','sv','ja','ko','zh','zh-hant','th','vi','uk','ru']) {
      const request = {intent, language, labels: [label]};
      expect(widgetMismatch(request, site)).toBe(true);
      expect(widgetMismatch({...request, labels: ['account']}, site)).toBe(false);
      expect(widgetMismatch(request, {...site, tools: [...site.tools, ...other.tools]})).toBe(false);
      expect(preferReadTools([site, other], request, [apiHost])).toContain(site);
    }
  }
});

test('discovery skips unrelated rankings and storefront widgets only with alternatives', () => {
  const alternative = {apiHost: 'catalog.example', tools: [{name: 'search_catalog'}]};
  for (const [apiHost, name, intent, label] of [
    ['www.sudoku-online.org', 'get_page_vote_counts', 'game_ratings', 'games'],
    ['play.chessbase.com', 'list_bullet_rankings', 'game_ratings', 'ratings'],
    ['shop.rtings.com', 'get_offer', 'product_comparison', 'shopping'],
    ['places.googleapis.com', 'list_productos_mias', 'product_search', 'product-catalog'],
  ]) {
    const site = {apiHost, tools: [{name}]};
    const request = {intent, labels: [label]};
    expect(preferReadTools([site, alternative], request, [])).toEqual([alternative]);
    expect(preferReadTools([site, alternative], request, [apiHost])).toContain(site);
    expect(preferReadTools([site], request, [])).toContain(site);
    expect(widgetMismatch({...request, labels: ['maps']}, site)).toBe(false);
    expect(widgetMismatch(request, {...site, tools: [{name}, ...alternative.tools]})).toBe(false);
  }
});

test.each([
  ["en", "Party hire companies in Edinburgh"],
  ["de", "Partyverleih-Firmen in München"],
  ["fr", "Entreprises de location de matériel de fête à Lyon"],
  ["es", "Empresas de alquiler de material para fiestas en Barcelona"],
  ["it", "Aziende di noleggio attrezzature per feste a Milano"],
  ["pt", "Empresas de aluguel de equipamentos para festas em Rio de Janeiro"],
  ["sv", "Partyuthyrningsföretag i Göteborg"],
  ["ja", "大阪のパーティーレンタル会社"],
  ["ko", "부산 파티 장비 대여업체"],
  ["zh-hant", "高雄的派對用品租借公司"],
  ["zh", "吉隆坡的派对用品租赁公司"],
  ["th", "บริษัทให้เช่าอุปกรณ์จัดปาร์ตี้ในเชียงใหม่"],
  ["vi", "Công ty cho thuê đồ tiệc ở Hà Nội"],
  ["uk", "Компанії з прокату для вечірок у Львові"],
  ["ru", "Компании по аренде оборудования для вечеринок в Астане"],
])('party rental directory in %s', (language, requestText) => {
  const request = {language, requestText, intent: 'party_hire', selection: 'all', labels: ['business-directory'],
    location_needed: false, resultKind: 'place', slots: [{name: 'item', value: 'party equipment'}],
    where: {kind: 'place', places: [{name: 'Edinburgh', role: 'area'}]}};
  const directory = {apiHost: 'photon.komoot.io', tools: [{name: 'search_places_near'}]};
  const widget = {apiHost: 'example.org', tools: [{name: 'create_widget'}, {name: 'list_ip'}]};
  const servers = [...Array.from({length: defaultSites - 1}, (_, i) =>
    ({apiHost: String(i), tools: [{name: 'search'}]})), widget, directory];
  const pick = (change = {}, named: string[] = [], sites = servers) =>
    preferReadTools(sites, {...request, ...change}, named)[defaultSites - 1];
  expect(pick()).toBe(directory);
  expect(pick({requestText: 'Find local party equipment hire'})).toBe(directory);
  expect(pick({}, [], [...servers.slice(0, -2),
    {...widget, tools: [...widget.tools, {name: 'search_companies'}]}, directory])).not.toBe(directory);
  expect(pick({intent: 'party_supply_rental_search'})).toBe(directory);
  expect(pick({}, [widget.apiHost])).toBe(widget);
  expect(pick({}, [], [...servers.slice(0, -1), {...directory, tools: []}])).toBe(widget);
  for (const change of [{when: {}}, {intent: 'book_party'}, {selection: 'single'}, {where: null},
    {requestText: 'example.org'}, {slots: [{name: 'price', value: '10'}]}]) expect(pick(change)).toBe(widget);
});

test.each([
  ['resdirekt.se', 'list_daily_prices', 'car-rental', 'car_rental'],
  ['backend.leadconnectorhq.com', 'list_properties', 'car-rental', 'car_rental_comparison'],
  ['www.thesportsdb.com', 'search_teams', 'shopping', 'product_search'],
  ['kingsprice.com', 'search_site', 'prescription-drugs', 'drug_price_comparison'],
])('exclude unrelated operations from discovery on %s', (apiHost, name, label, intent) => {
  const site = {apiHost, tools: [{name}]};
  const other = {apiHost: 'example.org', tools: [{name: 'search'}]};
  for (const language of ['en','fr','es','it','pt','sv','de','ja','ko','zh','zh-hant','th','vi','ru','uk']) {
    const request = {intent, language, labels: [label]};
    expect(preferReadTools([site, other], request, [])).toEqual([other]);
    expect(preferReadTools([site, other], request, [apiHost])).toContain(site);
    expect(widgetMismatch(request, {...site, tools: [...site.tools, {name: 'search_inventory'}]})).toBe(false);
    expect(widgetMismatch({...request, labels: ['sports-results']}, site)).toBe(false);
    expect(preferReadTools([site], request, [])).toEqual([site]);
  }
});

test.each([
  ['phone-resale', 'dmarket.com', 'appraise_targets'],
  ['phone-buyback', 'guardians.auctions.mlb.com', 'list_isynapp_allproduct'],
  ['pet-adoption', 'api.privacy-center.org', 'list_user_activities'],
  ['shopping', 'changhongtool.en.made-in-china.com', 'get_product_awards'],
  ['product-catalog', 'ring.com', 'estimate_delivery'],
])('preserves named and capable alternatives for %s on %s', (label, apiHost, name) => {
  const site = {apiHost, tools: [{name}]};
  const alternative = {apiHost: 'catalog.example', tools: [{name: 'search_products'}]};
  for (const language of ['en','fr','de','es','it','pt','sv','ru','uk','ja','ko','zh','zh-hant','th','vi']) {
    const request = {intent: 'product_search', labels: [label], language};
    expect(preferReadTools([site, alternative], request, [])).toEqual([alternative]);
    expect(preferReadTools([site, alternative], request, [apiHost])).toContain(site);
    expect(widgetMismatch(request, {...site, tools: [...site.tools, ...alternative.tools]})).toBe(false);
    expect(widgetMismatch({...request, labels: ['auctions']}, site)).toBe(false);
  }
});

test.each('en es de fr it pt sv zh zh-hant ja ko ru uk th vi'.split(' '))('inventory mismatches preserve explicit and capable providers in %s', language => {
  for (const [intent, label, apiHost, name] of [
    ['train_booking', 'rail', 'fareharbor.com', 'get_next_available_date'],
    ['condo_sale', 'property-listings', 'app.parkmobile.io', 'end_parking'],
    ['coworking_pricing_comparison', 'price-comparison', 'voip.ms', 'get_smarter_spending_fax_pricing'],
    ['coworking_pricing_comparison', 'price-comparison', 'it.squarespace.com', 'get_pricing_plan'],
    ['coworking_pricing_comparison', 'price-comparison', 'kingsprice.com', 'get_push_subscription_status'],
    ['coworking_pricing_comparison', 'price-comparison', 'biggo.com.tw', 'search_products'],
    ['coworking_pricing_comparison', 'price-comparison', 'biggo.co.th', 'search_products'],
    ['meeting_room_booking', 'booking', 'formstack.com', 'get_guest_meeting_config'],
    ['meeting_room_booking', 'booking', 'go.openvpn.net', 'get_group_scheduling_links'],
    ['meeting_room_booking', 'booking', 'fareharbor.com', 'list_price_preview_per_day'],
  ]) {
    const request = {intent, labels: [label], language};
    const site = {apiHost, tools: [{name}]};
    const other = {apiHost: 'example.org', tools: [{name: 'search_inventory'}]};
    expect(preferReadTools([site, other], request, [])).toEqual([other]);
    expect(preferReadTools([site, other], request, [apiHost])).toContain(site);
    expect(preferReadTools([site, other], {language, labels: ['parking']}, [])).toContain(site);
    const capable = {...site, tools: [...site.tools, ...other.tools]};
    expect(preferReadTools([capable, other], request, [])).toContain(capable);
  }
});

test('subject tutors with an audience prefer class listings over media only', () => {
  const media = {apiHost: 'itunes.apple.com', tools: [{name: 'search_apps'}]};
  const classes = {apiHost: 'outschool.com', tools: [{name: 'search_class_listings'}]};
  const sites = [media, classes];
  const input = {intent: 'tutor_search', selection: 'all', labels: ['tutoring'],
    slots: [{name: 'subject', value: 'programming'}, {name: 'audience', value: 'teens'}]};
  for (const language of ['en','de','fr','es','it','pt','sv','ja','ko','zh','zh-Hant','th','vi','uk','ru']) {
    expect(preferReadTools(sites, {...input, language}, [])).toEqual([classes, media]);
  }
  for (const change of [{where: {kind: 'current'}}, {when: {text: 'Friday'}}, {slots: []},
    {intent: 'app_search'}, {selection: 'single'}, {location_needed: true}]) {
    expect(preferReadTools(sites, {...input, ...change}, [])).toEqual(sites);
  }
  expect(preferReadTools(sites, input, [media.apiHost])).toEqual(sites);
});

test.each(['en','de','fr','es','it','pt','sv','ja','ko','zh-Hant','zh','th','vi','uk','ru'])(
  'local game shops and tutors use only spare directory capacity in %s', language => {
    const photon = {apiHost: 'photon.komoot.io', satisfied: true, tools: [{name: 'search_places_near'}]};
    const sites = Array.from({length: defaultSites}, (_, i) => ({
      apiHost: 'provider' + i, satisfied: i !== 2, tools: [{name: 'search'}],
    }));
    const all = [...sites, photon];
    for (const shape of [
      {intent: 'store_search', labels: ['gaming', 'business-directory'],
        slots: [{name: 'service', value: 'rental'}], where: {kind: 'place', places: [{role: 'area', name: 'Madrid'}]}},
      {intent: 'business_search', labels: ['board-games', 'business-directory'],
        slots: [{name: 'rental_library', value: 'lending'}], where: {kind: 'place', places: [{role: 'area', name: 'Chicago'}]}},
      {intent: 'tutor_search', labels: ['tutoring'], location_needed: true,
        slots: [{name: 'subject', value: 'math'}], where: {kind: 'current', places: []}},
    ]) {
      const request = {...shape, language, selection: 'all', resultKind: 'place'};
      expect(preferReadTools(all, request, [sites[0].apiHost])[2]).toBe(photon);
      expect(preferReadTools(all, request, [sites[2].apiHost])).toEqual(all);
      for (const change of [{when: {}}, {where: null}, {slots: [{name: 'price'}]},
        {selection: 'single'}, {requestText: 'example.org'}, {intent: 'booking'}]) {
        expect(supplementalSearch({...request, ...change})).toBeUndefined();
      }
    }
  });

test('card discovery skips payment and rewards widgets only when all operations mismatch', () => {
  for (const intent of ['credit_card_search', 'credit_card_comparison']) {
    for (const [apiHost, name] of [
      ['cardsrelay.com', 'list_coins'], ['api.gocardless.com', 'list_supported_countries'],
      ['cashback.opera.com', 'get_cashback_balances'], ['checkout.com', 'list_shipping_addresses'],
      ['api.hyperlend.finance', 'get_user_value_change'],
    ]) {
      const request = {intent, labels: ['finance', 'banking']};
      const site = {apiHost, tools: [{name}]};
      expect(widgetMismatch(request, site)).toBe(true);
      expect(widgetMismatch({...request, intent: 'payment_method_lookup'}, site)).toBe(false);
      expect(widgetMismatch(request, {...site, tools: [{name}, {name: 'list_credit_cards'}]})).toBe(false);
    }
  }
});

it.each([
  "Entertainers for kids birthday parties in my area",
  "Entertainer für Kindergeburtstage in meiner Nähe",
  "Animateurs pour anniversaires d'enfants près de chez moi",
  "Animadores para fiestas de cumpleaños infantiles cerca de mí",
  "Animatori per feste di compleanno dei bambini nella mia zona",
  "Animadores para festas infantis na minha região",
  "Underhållare till barnkalas i mitt område",
  "子どもの誕生日パーティー 出張エンターテイナー 近く",
  "우리 지역 어린이 생일파티 공연자",
  "我這區兒童生日派對的表演人員",
  "我这一带可办儿童生日派对的表演者",
  "นักแสดงสร้างความบันเทิงสำหรับงานวันเกิดเด็กในพื้นที่ของฉัน",
  "Người biểu diễn cho tiệc sinh nhật trẻ em gần tôi",
  "Аніматори на дитячі дні народження неподалік",
  "Аниматоры на детские дни рождения рядом со мной",
  "Find local clowns for a party"
])('supplements local entertainer contacts for %s', requestText => {
  const input = {intent: 'entertainer_booking', labels: ['local-services', 'business-directory'],
    location_needed: true, selection: 'all', where: {kind: 'current'}, requestText,
    slots: [{name: 'entertainer_type', value: 'clown'}, {name: 'event_type', value: 'party'}]};
  const host = 'photon.komoot.io';
  expect(catalogHints([], input, 'TH', defaultSites)).toContain(host);
  const tickets = {apiHost: 'tickets.example', tools: [{name: 'list_events'}]};
  const directory = {apiHost: host, tools: [{name: 'search_places_near'}]};
  const sites = [...Array(defaultSites).fill(tickets), directory];
  expect(preferReadTools(sites, input, [tickets.apiHost])).toEqual(sites);
  expect(preferReadTools(sites, input, [])[0]).toBe(directory);
  for (const change of [{when: {}}, {who: 'Alex'}, {where: {kind: 'place'}}, {slots: []},
    {selection: 'single'}, {intent: 'ticket_search'}, {requestText: 'tickets.example'}])
    expect(catalogHints([], {...input, ...change}, 'TH', defaultSites)).not.toContain(host);
});

test('occasion decor supplements preserve sources, constraints and market', () => {
  const request = {intent: 'decoration_ideas', selection: 'all', location_needed: false, labels: ['design-inspiration'],
    slots: [{name: 'occasion', value: 'wedding'}, {name: 'decoration', value: 'flowers'}]};
  for (const language of 'en de fr es it pt sv ja ko th vi uk ru zh zh-Hant'.split(' ')) {
    const input = {...request, language};
    expect(catalogHints(['example.org'], input, 'TH', 5)).toContain('biggo.co.th');
    expect(catalogHints(['example.org'], input, 'TH', 1)).toEqual(['example.org']);
    expect(catalogHints([], input, 'US', 5)).not.toContain('biggo.co.th');
  }
  for (const change of [{selection: 'single'}, {where: 'Bangkok'}, {when: 'today'},
    {intent: 'book_decorator'}, {slots: []}, {slots: [...request.slots, {name: 'site', value: 'example.org'}]}]) {
    expect(catalogHints([], {...request, ...change}, 'TH', 5)).not.toContain('biggo.co.th');
  }
});

test('article editions and vehicle inventory respect language and tool capabilities', () => {
  const blog = {apiHost: 'capywedding.com', tools: [{name: 'list_entries_page_blog'}, {name: 'create_order'}]};
  const app = {apiHost: 'indoor.flycomm.co', tools: [{name: 'get_invite_link'}, {name: 'list_blog_posts'}]};
  const map = {apiHost: 'nominatim.openstreetmap.org', tools: [{name: 'search_places'}]};
  const nearby = {apiHost: 'photon.komoot.io', tools: [{name: 'search_places_near'}, {name: 'list_places_of_kind_near'}]};
  const other = {apiHost: 'example.org', tools: [{name: 'search'}]};
  const article = {requestText: 'Ideas para redactar una invitación', selection: 'all',
    language: 'es-MX', resultKind: 'article', labels: ['wedding-invitations']};
  const car = {intent: 'used_vehicle_search', selection: 'all', resultKind: 'product',
    labels: ['vehicle-listings'], location_needed: true};
  for (const language of ['de','fr','es','it','pt','sv','ja','ko','zh-hant','zh','th','vi','uk','ru','en']) {
    expect(preferReadTools([blog, app, other], {...article, language}, [blog.apiHost]))
      .toEqual(language === 'th' ? [blog, other] : [other]);
    expect(preferReadTools([map, nearby, other], {...car, language}, [])).toEqual([other]);
  }
  expect(preferReadTools([blog, other], {...article, requestText: 'Ver Capy Wedding'}, [])).toContain(blog);
  expect(preferReadTools([blog, other], {...article, selection: 'single'}, [])).toContain(blog);
  expect(preferReadTools([map, other], car, [map.apiHost])).toContain(map);
  expect(widgetMismatch({...car, resultKind: 'place'}, map)).toBe(false);
  expect(widgetMismatch(car, {...map, tools: [...map.tools, {name: 'search_vehicles'}]})).toBe(false);
  expect(widgetMismatch({...article, labels: ['app-access']}, app)).toBe(false);
});
