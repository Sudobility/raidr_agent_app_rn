import { catalogHints, preferReadTools } from './routeHosts';

test.each([
  ['Kostenlose Rechnungssoftware für Freiberufler und kleine Läden', ['billing']],
  ['Free invoicing software for freelancers and small shops', ['billing']],
  ['Software de facturación gratuito para autónomos y tiendas pequeñas', ['billing']],
  ['Logiciel de facturation gratuit pour indépendants et petits commerces', ['billing']],
  ['Free interior design planner tools', ['design']],
  ['免费的室内设计规划工具', ['design']],
  ['เครื่องมือวางแผนตกแต่งภายในฟรี', ['design']],
  ['免費的室內設計規劃工具', ['design']],
  ['Finns det en gratisapp för att skanna dokument med telefonen?', ['reviews']],
  ['スマホで書類をスキャンできる無料アプリはある？', ['reviews']],
  ['スマホで書類をスキャンできる無料アプリはある？', ['document-management', 'productivity-tools', 'shopping']],
  ['Finns det en gratisapp för att skanna dokument med telefonen?', ['document-management']],
  ['I migliori programmi di montaggio video per principianti', ['recommendations']],
  ['Mejores programas de edición de vídeo para principiantes', ['recommendations']],
  ['Melhores programas de edição de vídeo para iniciantes', ['recommendations']],
  ['Ứng dụng miễn phí tốt nhất để quét tài liệu thành PDF', ['pdf-tools', 'software-downloads']],
  ['Лучшее бесплатное приложение для сканирования документов в PDF', ['pdf-tools', 'reviews']],
  ['Meilleures applis de sauvegarde de photos avec stockage illimité', ['recommendations', 'reviews']],
] as const)('find app listings for %s', (requestText, labels) => {
  const request = { requestText, labels, location_needed: false };
  const hosts = ['forum', 'editor', 'news'];
  const store = { apiHost: 'itunes.apple.com', tools: [{ name: 'search_apps' }] };
  const editor = { apiHost: 'editor', tools: [{ name: 'convert' }] };
  expect(catalogHints(hosts, request)).toEqual([store.apiHost, 'forum', 'editor']);
  expect(preferReadTools([editor, store], request, [])[0]).toBe(store);
  expect(preferReadTools([editor], request, [])).toEqual([editor]);
  expect(catalogHints(hosts, { ...request, requestText: 'Convert to PDF' })).toEqual(hosts);
});

test.each([
  'Mejores apps de viajes por carretera para encontrar paradas',
  'Le migliori app per viaggi in auto per trovare le soste',
  'Melhores aplicativos de viagem de carro para encontrar paradas',
])('route app recommendations without a stop lookup for %s', requestText => {
  const request = { requestText, labels: ['route-planning'], location_needed: true };
  const store = { apiHost: 'itunes.apple.com', tools: [{ name: 'search_apps' }] };
  const map = { apiHost: 'api.plugshare.com', tools: [{ name: 'search_locations_in_region' }] };
  expect(catalogHints([map.apiHost], request)[0]).toBe(store.apiHost);
  expect(preferReadTools([map, store], request, [map.apiHost])).toEqual([store]);
  expect(preferReadTools([map], request, [])).toEqual([map]);
  expect(preferReadTools([map, store], { ...request, requestText: 'Buscar paradas' }, [])).toEqual([map, store]);
});

test.each(['відстеження циклу', 'отслеживания цикла', 'theo dõi kỳ kinh'])('cycle tracker apps for %s', requestText => {
  const request = { requestText, intent: 'app_search', labels: ['health', 'privacy-compliance'], location_needed: false };
  expect(catalogHints(['privacy'], request)[0]).toBe('itunes.apple.com');
  expect(catalogHints(['privacy'], { ...request, intent: 'medical_advice' })).toEqual(['privacy']);
});

test.each(['para aprender espanhol', 'gratuitos de edição de fotos para celular', 'para treinar questões de múltipla escolha'])('Portuguese app recommendations %s', topic => {
  const request = { intent: 'app_search', requestText: 'Melhores aplicativos ' + topic, labels: [], location_needed: false };
  expect(catalogHints(['course'], request)[0]).toBe('itunes.apple.com');
  expect(catalogHints(['course'], { ...request, location_needed: true })).toEqual(['course']);
});

test.each([
  ['price_tracking', ['price-tracking', 'ecommerce'], 'Price drop tracker for Amazon products', 'Price history for Amazon Echo'],
  ['product_search', ['health', 'privacy-compliance'], 'Ứng dụng theo dõi kỳ kinh tốt nhất có bảo mật riêng tư', 'theo dõi kỳ kinh'],
] as const)('find tracker software for %s', (intent, labels, requestText, specific) => {
  const request = {intent, labels, requestText, location_needed: false};
  const store = {apiHost: 'itunes.apple.com', tools: [{name: 'search_apps'}]};
  const retail = {apiHost: 'retail', tools: [{name: 'search_products'}]};
  expect(catalogHints(['retail'], request)).toEqual([store.apiHost, 'retail']);
  expect(preferReadTools([retail, store], request, [])[0]).toBe(store);
  expect(catalogHints(['retail'], {...request, requestText: specific})).toEqual(['retail']);
});

test.each([
  ['Compare invoicing tools for freelancers', 'product_search', ['billing']],
  ['自由工作者的開立發票工具比較', 'invoice_tool_comparison', ['billing']],
  ['自由职业者的开发票工具比较', 'product_comparison', ['billing']],
  ['เปรียบเทียบเครื่องมือออกใบแจ้งหนี้สำหรับฟรีแลนซ์', 'product_comparison', ['billing']],
  ['Logiciel de comptabilité le moins cher pour auto-entrepreneur', 'product_search', ['accounting', 'pricing']],
  ['Free practice tests for the driving theory exam', 'practice_test', ['education', 'government-services']],
  ['Đề thi thử miễn phí cho kỳ thi lý thuyết lái xe', 'driving_theory_mock_exam', ['education', 'government-services']],
  ['Безкоштовні тести для підготовки до теоретичного іспиту з водіння', 'driving_theory_test_practice', ['education', 'government-services']],
  ['Бесплатные пробные тесты для теоретического экзамена по вождению', 'practice_test', ['education', 'government-services']],
] as const)('prioritize searchable apps for %s', (requestText, intent, labels) => {
  const request = { requestText, intent, labels, location_needed: false };
  const hosts = ['first', 'second', 'third'];
  const store = { apiHost: 'itunes.apple.com', tools: [{ name: 'search_apps' }] };
  const other = { apiHost: 'first', tools: [] };
  expect(catalogHints(hosts, request)).toEqual([store.apiHost, 'first', 'second']);
  expect(preferReadTools([other, store], request, [])[0]).toBe(store);
  expect(catalogHints(hosts, { ...request, location_needed: true })).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, requestText: 'Book an exam or pay an invoice' })).toEqual(hosts);
});

test('tracker discovery excludes BigGo product input only with a working app search tool', () => {
  const request = {intent: 'price_tracking', labels: ['price-tracking', 'ecommerce'],
    location_needed: false, requestText: 'Price drop tracker for Amazon products'};
  const store = {apiHost: 'itunes.apple.com', tools: [{name: 'search_apps'}]};
  const retail = {apiHost: 'biggo.com', tools: [{name: 'search_products'}]};
  expect(preferReadTools([store, retail], request, [])).toEqual([store]);
  expect(preferReadTools([retail], request, [])).toEqual([retail]);
  expect(preferReadTools([store, retail], {...request, requestText: 'Price history for Amazon Echo'}, []))
    .toContain(retail);
});
