import { discoverySetting } from './discoverySettings';
import { catalogHints, preferReadTools } from './routeHosts';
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
  ['de', 'Lieferdienst-Apps und ihre Gebühren vergleichen'],
  ['fr', 'Comparer les applications de livraison de repas et leurs frais'],
  ['es', 'Comparar apps de entrega de comida y sus comisiones'],
  ['it', 'Confronto tra app di consegna del cibo e le loro commissioni'],
  ['pt', 'Compare aplicativos de delivery de comida e suas taxas'],
  ['sv', 'Jämför matleveransappar och deras avgifter'],
  ['ja', 'フードデリバリーアプリと手数料を比較'],
  ['ko', '배달 앱과 수수료 비교'],
  ['zh-hant', '比較外送平台與其手續費'],
  ['zh', '比较外卖应用及其费用'],
  ['th', 'เปรียบเทียบแอปสั่งอาหารและค่าธรรมเนียม'],
  ['vi', 'So sánh các ứng dụng giao đồ ăn và phí dịch vụ'],
  ['uk', 'Порівняння застосунків доставки їжі та їхніх комісій'],
  ['ru', 'Сравнить приложения доставки еды и их комиссии'],
  ['en', 'Compare food delivery apps and their fees'],
  ['en', 'Which meal delivery applications have low service charges?'],
])('delivery app discovery in %s', (language, requestText) => {
  expect(discoverySetting({...deliveryComparison, language, requestText}))
    .toMatchObject({host: 'itunes.apple.com', tool: 'search_apps', supplemental: true});
});

test.each([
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
