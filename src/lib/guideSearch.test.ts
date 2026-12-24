import { catalogHints, preferReadTools } from './routeHosts';

const guide = { resultKind: 'article', intent: 'packing_list', language: 'zh-Hant',
  location_needed: false, labels: ['travel'] };
const reference = 'zh.wikivoyage.org';
const server = (apiHost: string, name: string) => ({ apiHost, tools: [{ name }] });

test('guide search uses a free hint for the language and topic', () => {
  expect(catalogHints(['air.example'], guide)).toEqual(['air.example', reference]);
  expect(catalogHints([], { ...guide, language: 'fr', intent: 'measurement_guide', labels: [] }))
    .toEqual(['fr.wikipedia.org']);
  expect(catalogHints([reference], guide)).toEqual([reference]);
  expect(catalogHints(['a', 'b', 'c'], guide)).toEqual(['a', 'b', 'c']);
  expect(catalogHints([], { ...guide, resultKind: 'product' })).toEqual([]);
  expect(catalogHints([], { ...guide, location_needed: true })).toEqual([]);
  expect(catalogHints([], { ...guide, intent: 'visa_requirements' })).toEqual([]);
});

test('promotes a verified article search without displacing a named provider', () => {
  const top = ['a', 'b', 'c'].map(h => server(h, 'get_prices'));
  const article = server(reference, 'search_articles');
  const routed = [...top, article];
  expect(preferReadTools(routed, guide, ['a', 'c'])).toEqual([top[0], article, top[2], top[1]]);
  expect(preferReadTools(routed, guide, ['a','b','c'])).toEqual([...top, article]);
  expect(preferReadTools([...top, server(reference, 'get_article')], guide, []).slice(0, 3)).toEqual(top);
  const ready = [server('site', 'search_articles'), ...routed];
  expect(preferReadTools(ready, guide, [])).toEqual(ready);
});

test('travel advice can reach a travel guide alongside general reference results', () => {
  const general = server('zh.wikipedia.org', 'search_articles');
  const ticket = server('ticket.example', 'list_tours');
  const other = server('en.wikipedia.org', 'search_articles');
  const travel = server(reference, 'search_articles');
  const ranked = [general, other, ticket, travel];
  expect(catalogHints([general.apiHost], guide)).toEqual([general.apiHost, reference]);
  expect(preferReadTools(ranked, guide, [])).toEqual([general, other, travel, ticket]);
  expect(preferReadTools(ranked, guide, [ticket.apiHost])).toEqual(ranked);
});

test.each([['pt', 'adoção gatos taxa incluso'], ['it', 'adozione gatto costi'],
  ['en', 'cat adoption fees'], ['es', 'adopción gatos tarifas']])(
  'adoption fees require a fee tool in %s and preserve local shelter discovery', (language, query) => {
    const intent = { labels: ['pet-adoption'], intent: 'pet_adoption', location_needed: false, language, query };
    expect(catalogHints([], intent)).toEqual([]);
    const top = ['a', 'b', 'c'].map(h => server(h, 'search_animals'));
    const fees = server('shelter.example', 'list_adoption_fees');
    const articles = server(language + '.wikipedia.org', 'search_articles');
    expect(preferReadTools([...top, articles], intent, []).slice(0, 3)).toEqual(top);
    expect(preferReadTools([...top, fees], intent, [])[2]).toEqual(fees);
    expect(preferReadTools([...top, fees], { ...intent, location_needed: true }, []).slice(0, 3)).toEqual(top);
    expect(catalogHints([], { ...intent, location_needed: true })).toEqual([]);
    expect(catalogHints([], { ...intent, query: 'cat adoption' })).toEqual([]);
    expect(catalogHints([], { ...intent, labels: ['shopping'] })).toEqual([]);
  });

test.each([
  ['en', 'product_comparison', 'product-catalog', 'Compare merino and cotton yarn'],
  ['th', 'material_comparison', 'product-catalog', 'เปรียบเทียบไหมพรมเมอริโนกับคอตตอน'],
  ['en', 'pet_adoption_comparison', 'pet-adoption', 'Compare adopting versus buying a dog'],
])('routes nonlocal %s %s to searchable references', (language, intent, label, requestText) => {
  const request = { language, intent, labels: [label], requestText, location_needed: false };
  const hosts = ['a', 'b', 'c'];
  const article = server(language + '.wikipedia.org', 'search_articles');
  const listing = server('a', 'search_listings');
  expect(catalogHints(hosts, request)[0]).toBe(article.apiHost);
  expect(preferReadTools([listing, article], request, [])).toEqual([article]);
  expect(preferReadTools([listing], request, [])).toEqual([listing]);
  expect(catalogHints(hosts, { ...request, location_needed: true })).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, requestText: requestText + ' prices' })).toEqual(hosts);
});

test.each([
  ['zh-hant', 'coworking_selection_guide', 'coworking', '怎麼選共享辦公室'],
  ['zh-hant', 'coworking_space_guide', 'workspaces', '怎麼選共享辦公室'],
  ['zh-hant', 'coworking_guide', 'office-space', '怎麼選共享辦公室'],
  ['it', 'mortgage_guide', 'loans', 'Come surrogare un mutuo e quando conviene'],
  ['pt', 'article_search', 'retirement-planning', 'Prós e contras de se aposentar cedo'],
  ['fr', 'seller_fees_info', 'collectibles', 'Quels frais les maisons de vente facturent-elles aux vendeurs'],
  ['th', 'charity_verification', 'government-services', 'วิธีตรวจสอบว่าองค์กรการกุศลเชื่อถือได้ไหม'],
  ['pt', 'copyright_registration', 'registration', 'Como registrar os direitos autorais do meu conto'],
  ['fr', 'rent_affordability', 'finance', 'Quelle part de mon revenu consacrer au loyer'],
  ['de', 'cruise_comparison', 'cruises', 'Unterschiede zwischen Flusskreuzfahrt und Hochseekreuzfahrt'],
  ['fr', 'cruise_comparison', 'cruises', 'Différences entre croisière fluviale et croisière en mer'],
  ['uk', 'sports_info', 'sports', 'Скільки гравців у команді з регбі'],
  ['es', 'sports_rules_explanation', 'articles', 'Reglas del hándicap de golf explicadas'],
  ['es', 'rules_explanation', 'articles', 'Reglas del hándicap de golf explicadas'],
])('keeps searchable references for %s explanations', (language, intent, label, requestText) => {
  const request = { ...guide, language, intent, labels: [label], requestText };
  const hosts = ['a', 'b', 'c'];
  const local = language.split('-')[0] + '.wikipedia.org';
  expect(catalogHints(hosts, request)).toEqual([local, 'en.wikipedia.org', 'a']);
  const article = server(local, 'search_articles');
  const servers = [...hosts.map(h => server(h, 'scores')), article];
  expect(preferReadTools(servers, request, hosts)).toEqual([article]);
  expect(catalogHints(hosts, { ...request, location_needed: true })).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, resultKind: 'product' })).toEqual(hosts);
});

test.each([
  ['th', 'วิธีตรวจสอบว่าองค์กรการกุศลเชื่อถือได้ไหม'],
  ['zh-Hant', '怎麼確認慈善機構是不是合法'],
])('generic %s charity guidance retains article search', (language, requestText) => {
  const request = { ...guide, resultKind: 'generic', intent: 'charity_verification',
    language, requestText, labels: ['government-services'] };
  const local = language.split('-')[0] + '.wikipedia.org';
  expect(catalogHints(['maps', 'donations'], request)).toEqual([local, 'en.wikipedia.org', 'maps']);
  const article = server(local, 'search_articles');
  expect(preferReadTools([server('maps', 'search_places'), article], request, [])).toEqual([article]);
  expect(catalogHints([], { ...request, requestText: 'Verify Charity X' })).toEqual([]);
});

test.each([
  ['product_search', 'mobile-devices'],
  ['app_recommendation', 'shopping'],
])('screen reader recommendations keep app search ahead of phone catalogs for %s', (intent, label) => {
  const request = { ...guide, language: 'vi', intent, resultKind: 'product',
    labels: [label], requestText: 'Ứng dụng đọc màn hình tốt nhất cho điện thoại thông minh' };
  const store = server('itunes.apple.com', 'search_apps');
  const phones = server('phones', 'search_products');
  expect(catalogHints(['phones'], request)).toEqual([store.apiHost, 'phones']);
  expect(preferReadTools([phones, store], request, [])).toEqual([store, phones]);
  expect(catalogHints([], { ...request, requestText: 'Điện thoại thông minh' })).toEqual([]);
});

test.each(['free novel writing software', 'бесплатная программа написание романа'])(
  'writing apps precede fiction sites for %s', query => {
    const request = {...guide, intent: 'software_search', resultKind: 'product', query};
    const app = server('itunes.apple.com', 'search_apps');
    const books = server('books', 'search_books');
    expect(catalogHints(['books', 'a', 'b'], request)).toEqual([app.apiHost, 'books', 'a']);
    expect(preferReadTools([books, app], request, [])).toEqual([app, books]);
  },
);

test.each([
  ['sv', 'Jämför Lightroom och Capture One för redigering'],
  ['en', 'Compare Lightroom and Capture One for editing'],
])('editor comparison keeps searchable references in %s', (language, requestText) => {
  const request = {...guide, language, requestText, intent: 'product_comparison',
    resultKind: 'product', labels: ['photo-editing']};
  const article = server(language + '.wikipedia.org', 'search_articles');
  expect(catalogHints([], request)[0]).toBe(article.apiHost);
  expect(preferReadTools([server('editor', 'edit_photo'), article], request, [])).toEqual([article]);
  expect(catalogHints([], {...request, requestText: requestText + ' prices'})).toEqual([]);
});

test.each([
  ['ja', 'isbn_registration', '自分の本のISBNを取得する方法', 'ja.wikipedia.org'],
  ['ko', 'isbn_application', '내 책 ISBN 받는 방법', 'ko.wikipedia.org'],
  ['sv', 'honeymoon_destinations', 'Bästa smekmånadsresmålen i Göteborg', 'en.wikivoyage.org'],
  ['ja', 'travel_recommendation', '大阪のおすすめハネムーン先', 'en.wikivoyage.org'],
])('keeps search alongside specialist tools for %s %s', (language, intent, requestText, host) => {
  const isbn = intent.startsWith('isbn');
  const request = { language, intent, requestText, location_needed: false,
    resultKind: isbn ? 'article' : 'place', labels: [isbn ? 'self-publishing' : 'travel'] };
  const top = ['a', 'b', 'c'].map(h => server(h, 'list_categories'));
  const article = server(host, 'search_articles');
  expect(catalogHints(['a','b','c'], request)).toEqual([host,'a','b']);
  expect(preferReadTools([...top, article], request, ['c'])).toEqual([top[0], article, top[2], top[1]]);
  expect(catalogHints([], { ...request, location_needed: true })).not.toContain(host);
});

test.each([
  ['music', 'how_to_search', 'article', '鼻歌から曲名を調べる方法は？'],
  ['cooking', 'recipe', 'recipe', 'Il modo migliore per rosolare le capesante'],
])('keeps searchable technique explanations alongside %s catalogs', (label, intent, resultKind, requestText) => {
  const request = { intent, resultKind, requestText, labels: [label], location_needed: false };
  const hosts = ['a', 'b', 'c'];
  const article = server('en.wikipedia.org', 'search_articles');
  const top = hosts.map(h => server(h, 'list_latest'));
  expect(catalogHints(hosts, request)).toEqual([article.apiHost, 'a', 'b']);
  expect(preferReadTools([...top, article], request, ['a', 'b'])).toEqual([top[0], top[1], article, top[2]]);
  expect(catalogHints(hosts, { ...request, location_needed: true })).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, requestText: 'latest' })).toEqual(hosts);
});

test('distinguishes cooking technique comparisons from recipe searches', () => {
  const request = { ...guide, language: 'ru', labels: ['cooking'], resultKind: 'recipe',
    requestText: 'В чём разница между тушением и томлением' };
  const hosts = ['tasty.co'];
  expect(catalogHints(hosts, request)).toEqual(['ru.wikipedia.org', 'en.wikipedia.org', ...hosts]);
  expect(catalogHints(hosts, { ...request, requestText: 'Рецепты тушения мяса' })).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, location_needed: true })).toEqual(hosts);
});

test('general birth control comparisons use references while prices retain pharmacy routes', () => {
  const request = { ...guide, language: 'en', intent: 'medication_comparison', labels: ['health', 'pharmacy'],
    requestText: 'Options for birth control compared' };
  const hosts = ['pharmacy.example'];
  expect(catalogHints(hosts, request)).toEqual(['en.wikipedia.org', ...hosts]);
  expect(catalogHints(hosts, { ...request, requestText: 'Compare birth control options by price' })).toEqual(hosts);
});

test('rent budgeting guidance uses article search without changing rent statistics', () => {
  const request = { ...guide, language: 'en', intent: 'budget_advice', labels: ['finance', 'economic-indicators'],
    requestText: 'How much should I spend on rent versus income' };
  const hosts = ['api.worldbank.org', 'www.zoopla.co.uk', 'www.co-operativebank.co.uk'];
  expect(catalogHints(hosts, request)).toEqual(['en.wikipedia.org', ...hosts.slice(0, 2)]);
  expect(catalogHints(hosts, { ...request, requestText: 'Average rent versus income in London' })).toEqual(hosts);
});

test.each([
  ['solar_payback_calculation', 'ソーラーパネルの元が取れる期間の計算ツール', 'solar-energy'],
  ['payback_calculation', '태양광 패널 투자 회수 기간 계산기', 'investing'],
])('solar %s retains a reference alongside specialist tools', (intent, requestText, label) => {
  const request = { intent, requestText, resultKind: 'generic', location_needed: false, labels: ['finance', label] };
  const hosts = ['designer', 'monitor', 'retail'];
  expect(catalogHints(hosts, request)).toEqual(['en.wikipedia.org', 'designer', 'monitor']);
  const servers = [...hosts.map(h => server(h, 'list_sites')), server('en.wikipedia.org', 'search_articles')];
  expect(preferReadTools(servers, request, ['designer'])[2]).toBe(servers[3]);
  expect(preferReadTools(servers, request, hosts)).toBe(servers);
});

test.each([
  ['solar_payback_calculator', 'generic', 'solar-energy', 'ソーラーパネルの元が取れる期間の計算ツール'],
  ['solar_payback_calculator', 'generic', 'solar-energy', 'Solar panel payback time calculator'],
  ['solar_roi_calculator', 'generic', 'finance', '태양광 패널 투자 회수 기간 계산기'],
  ['coworking_search', 'place', 'coworking', '怎麼選共享辦公室'],
] as const)('retains explanatory search for %s in %s', (intent, resultKind, label, requestText) => {
  const request = { intent, resultKind, labels: [label], requestText, location_needed: false };
  const article = server('en.wikipedia.org', 'search_articles');
  const sites = ['designer', 'monitor', 'retail'].map(h => server(h, 'list_sites'));
  expect(catalogHints([], request)).toEqual([article.apiHost]);
  expect(preferReadTools([...sites, article], request, ['designer']).slice(0, 3))
    .toEqual([sites[0], sites[1], article]);
  expect(catalogHints([], { ...request, location_needed: true })).toEqual([]);
});

test.each([
  ['place', 'coworking_search', 'business-directory', 'Лучшие сети коворкингов по всему миру'],
  ['place', 'coworking_search', 'business-directory', 'Найкращі мережі коворкінгів у світі'],
  ['place', 'coworking_search', 'business-directory', 'Best coworking networks worldwide'],
  ['place', 'coworking_search', 'business-directory', 'Mạng lưới coworking tốt nhất trên toàn thế giới'],
  ['product', 'site_comparison', 'product-comparison', 'Compare Lego and other building block brands'],
])('company profiles supplement listings for %s %s %s %s', (resultKind, intent, label, requestText) => {
  const request = {resultKind, intent, labels: [label], requestText, location_needed: false};
  const article = server('en.wikipedia.org', 'search_articles');
  const listings = ['a', 'b', 'c'].map(host => server(host, 'search_products'));
  expect(catalogHints(['a', 'b'], request)).toEqual([article.apiHost, 'a', 'b']);
  expect(preferReadTools([...listings, article], request, ['a', 'b']).slice(0, 3))
    .toEqual([...listings.slice(0, 2), article]);
  expect(catalogHints([], {...request, location_needed: true})).toEqual([]);
  expect(catalogHints([], {...request, requestText: requestText + ' prices'})).toEqual([]);
});

test.each([
  ['en', 'product_comparison', 'generic', 'Compare Kindle Direct Publishing and other self-publishing platforms'],
  ['es', 'platform_comparison', 'article', 'Comparar Kindle Direct Publishing y otras plataformas de autopublicación'],
  ['pt', 'platform_comparison', 'article', 'Comparar Kindle Direct Publishing e outras plataformas de autopublicação'],
  ['en', 'birth_control_comparison', 'article', 'Options for birth control compared'],
])('comparison article search for %s %s', (language, intent, resultKind, requestText) => {
  const labels = [intent === 'birth_control_comparison' ? 'health' : 'self-publishing'];
  const input = {...guide, language, intent, resultKind, requestText, labels};
  const host = language + '.wikipedia.org';
  const article = server(host, 'search_articles');
  const catalog = server('store.example', 'search_products');
  expect(catalogHints([catalog.apiHost], input)[0]).toBe(host);
  expect(preferReadTools([catalog, article], input, [])).toEqual([article]);
  expect(preferReadTools([catalog], input, [])).toEqual([catalog]);
  expect(catalogHints([catalog.apiHost], {...input, requestText: requestText + ' by price'})[0]).toBe(catalog.apiHost);
});

test('Italian publishing comparison with storefront labels and a full host budget', () => {
  const input = {...guide, language: 'it', intent: 'platform_comparison',
    labels: ['self-publishing', 'publishing', 'ebooks', 'books', 'marketplace', 'ecommerce'],
    requestText: 'Confronta Kindle Direct Publishing e altre piattaforme di self-publishing'};
  const hosts = ['www.lulu.com', 'books.example', 'blog.smashwords.com'];
  expect(catalogHints(hosts, input)[0]).toBe('it.wikipedia.org');
  expect(catalogHints(hosts, {...input, requestText: input.requestText + ' per prezzo'})).toEqual(hosts);
});

test.each([
  ['ja', 'death_procedures', 'funerals', '家族が亡くなったときにやること'],
  ['ru', 'authenticity_check', 'knowledge-base', 'Как проверить подлинность коллекционной фигурки'],
])('localized article search for %s %s', (language, intent, label, requestText) => {
  const request = {language, intent, labels: [label], requestText, resultKind: 'article', location_needed: false};
  const local = server(language + '.wikipedia.org', 'search_articles');
  const fallback = server('en.wikipedia.org', 'search_articles');
  expect(preferReadTools([fallback, local], request, [])).toEqual([local]);
  expect(preferReadTools([fallback], request, [])).toEqual([fallback]);
});

test('global network profiles do not require a local directory', () => {
  const request = {intent: 'coworking_search', labels: ['business-directory'], resultKind: 'place',
    location_needed: false, requestText: 'Best coworking networks worldwide'};
  const profiles = server('en.wikipedia.org', 'search_articles');
  const local = server('photon.komoot.io', 'search_places_near');
  expect(preferReadTools([local, profiles], request, [])).toEqual([profiles]);
  expect(preferReadTools([local], request, [])).toEqual([local]);
  expect(preferReadTools([local, profiles], {...request, location_needed: true}, [])).toContain(local);
});

test('Vietnamese train seating comparison uses localized article search', () => {
  const request = {intent: 'train_seat_comparison', language: 'vi', labels: ['transit'],
    location_needed: true, requestText: 'Ghế tàu hạng nhất so với hạng thường'};
  expect(catalogHints([], request)).toContain('vi.wikipedia.org');
});

test.each([
  ['fr', 'catalog_search', 'bakery', 'business-directory', 'Meilleures chaînes de boulangeries pour les viennoiseries dans le monde'],
  ['uk', 'best_travel_season', 'weather', 'travel', 'Яка найкраща пора року для поїздки на тропічний острів, щоб була гарна погода'],
])('general guidance without a local form for %s %s', (language, intent, first, second, requestText) => {
  const request = {language, intent, labels: [first, second], requestText, location_needed: false};
  const local = server('nominatim.openstreetmap.org', 'search_places');
  const source = server(language + '.wikipedia.org', 'search_articles');
  expect(catalogHints([], request)).toEqual([source.apiHost]);
  expect(preferReadTools([local, source], request, [])).toEqual([source]);
  expect(preferReadTools([local], request, [])).toEqual([local]);
  expect(catalogHints([], {...request, location_needed: true})).toEqual([]);
});

test('marketplace labels on ebook platform comparisons', () => {
  const input = {...guide, language: 'en', intent: 'product_comparison', resultKind: 'generic',
    labels: ['self-publishing', 'marketplace', 'ebooks'],
    requestText: 'Compare Kindle Direct Publishing and other self-publishing platforms'};
  expect(catalogHints(['books'], input)[0]).toBe('en.wikipedia.org');
  expect(catalogHints(['books'], {...input, requestText: input.requestText + ' by price'})).toEqual(['books']);
});

test('bereavement procedure alias recalls Japanese articles', () => {
  const input = {...guide, language: 'ja', intent: 'bereavement_procedures',
    labels: ['funerals'], requestText: '家族が亡くなったときにやること'};
  expect(catalogHints([], input)).toContain('ja.wikipedia.org');
  expect(preferReadTools(['en','ja'].map(l => server(l + '.wikipedia.org','search_articles')), input, []))
    .toEqual([server('ja.wikipedia.org','search_articles')]);
});
