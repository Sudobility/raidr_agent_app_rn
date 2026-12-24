import {catalogHints, preferReadTools} from './routeHosts';

const hosts = ['first', 'second', 'third'];
test.each([
  ['course_comparison', 'online-courses', 'Comparar cursos preparatórios online', 'www.coursera.org', 'search_catalog'],
  ['student_discounts', 'education', 'Comment trouver des réductions étudiantes', 'api.myunidays.com', 'list_highlight_placements'],
  ['taxi_tipping_guide', 'taxi-booking', 'How much to tip a taxi driver', 'en.wikipedia.org', 'search_articles'],
  ['death_procedures', 'funeral-services', '家族が亡くなったときにやること', 'ja.wikipedia.org', 'search_articles'],
  ['death_procedures', 'funerals', '家族が亡くなったときにやること', 'ja.wikipedia.org', 'search_articles'],
  ['buying_advice', 'refurbished-electronics', 'Conviene comprare elettronica ricondizionata?', 'www.engadget.com', 'list_latest_articles'],
  ['product_comparison', 'reviews', 'Máy ảnh chụp lấy liền so với máy ảnh kỹ thuật số', 'vi.wikipedia.org', 'search_articles'],
])('%s retains two leading sources and requires a matching tool', (intent, label, requestText, host, tool) => {
  const request = {intent, labels: [label], requestText, location_needed: false};
  const servers = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'lookup'}]}));
  expect(catalogHints(hosts, request)[2]).toBe(host);
  expect(preferReadTools(servers, request, [])).toEqual(servers);
  servers[3].tools[0].name = tool;
  expect(preferReadTools(servers, request, []).slice(0, 3)).toEqual([servers[0], servers[1], servers[3]]);
  expect(preferReadTools(servers, {...request, location_needed: true}, [])).toEqual(servers);
});

test('Olympic overview uses article search when available and preserves dated fixtures', () => {
  const request = {language: 'sv', labels: ['olympics', 'standings'], location_needed: false,
    requestText: 'Schema och medaljställning för vinter-OS'};
  const sites = [{apiHost: 'sports', tools: [{name: 'schedule'}]},
    {apiHost: 'sv.wikipedia.org', tools: [{name: 'search_articles'}]}];
  expect(preferReadTools(sites, request, [])).toEqual([sites[1]]);
  expect(preferReadTools(sites, {...request, requestText: request.requestText + ' idag'}, [])).toEqual(sites);
});

test.each([
  ['medication_interaction', 'Can I take paracetamol and ibuprofen together?'],
  ['medication_search', "Best antihistamine that doesn't make you drowsy"],
])('include medical article search for %s without displacing the first two sources', (intent, requestText) => {
  const request = {intent, requestText, language: 'en-US', location_needed: false,
    labels: ['medical-information', 'medications', 'pharmacy']};
  const host = 'healthcentral.com';
  const servers = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'search_articles'}]}));
  expect(catalogHints(hosts, request)).toEqual(['first', 'second', host, 'third']);
  expect(preferReadTools(servers, request, [])[2].apiHost).toBe(host);
  for (const change of [{language: 'ja'}, {location_needed: true},
    {intent: 'medication_search', requestText: 'Where can I buy antihistamines?'}]) {
    expect(catalogHints(hosts, {...request, ...change})).not.toContain(host);
  }
});

test.each([
  ['exchange_comparison', ['crypto', 'trading'], 'Compare crypto exchanges by trading fees', 'www.nerdwallet.com'],
  ['crypto_exchange_comparison', ['crypto', 'trading'], 'So sánh các sàn tiền mã hóa theo phí giao dịch', 'www.nerdwallet.com'],
  ['counsellor_search', ['mental-health', 'therapy'], 'Cheapest way to see a counsellor', 'healthcentral.com'],
  ['psychologist_consultation', ['therapy', 'mental-health'], 'Moyen le moins cher de consulter un psychologue', 'healthcentral.com'],
] as const)('%s includes cost guidance without displacing leading sources', (intent, tags, requestText, host) => {
  const request = {intent, labels: [...tags], requestText, location_needed: false};
  const servers = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'lookup'}]}));
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['first', 'second', host]);
  expect(preferReadTools(servers, request, [])).toEqual(servers);
  servers[3].tools[0].name = 'search_articles';
  expect(preferReadTools(servers, request, [])[2]).toBe(servers[3]);
  expect(preferReadTools(servers, {...request, location_needed: true}, [])).toEqual(servers);
});

test.each([
  ['en', 'green_burial_search', 'Green burial options and natural cemeteries'],
  ['fr', 'burial_options', "Options d'inhumation écologique et cimetières naturels"],
])('%s natural burial overview preserves local searches', (language, intent, requestText) => {
  const request = {language, intent, requestText, labels: ['cemeteries', 'funerals'], location_needed: false};
  const article = {apiHost: language + '.wikipedia.org', tools: [{name: 'search_articles'}]};
  const map = {apiHost: 'nominatim.openstreetmap.org', tools: [{name: 'search_places'}]};
  expect(catalogHints(hosts, request)[0]).toBe(article.apiHost);
  expect(preferReadTools([map, article], request, [])).toEqual([article]);
  expect(preferReadTools([map], request, [])).toEqual([map]);
  expect(preferReadTools([map, article], {...request, location_needed: true}, [])).toEqual([map, article]);
});

test('Ukrainian registration guidance preserves government sites and fallback', () => {
  const request = {intent: 'business_registration', language: 'uk', resultKind: 'article',
    labels: ['registration'], location_needed: false, requestText: 'Як зареєструвати малий бізнес крок за кроком'};
  const sites = ['en.wikipedia.org', 'uk.wikipedia.org', 'diia.gov.ua'].map(apiHost =>
    ({apiHost, tools: [{name: 'search_articles'}]}));
  expect(preferReadTools(sites, request, [])).toEqual(sites.slice(1));
  expect(preferReadTools([sites[0]], request, [])).toEqual([sites[0]]);
});

test.each([
  ['cost_lookup', 'How much does a dental crown cost?', 'www.webmd.com', 'get_search_content_data'],
  ['cost_lookup', 'Dental crown cost', 'www.nerdwallet.com', 'search_articles'],
  ['retirement_destination_search', '最便宜的海外退休地點', 'en.wikivoyage.org', 'search_articles'],
])('%s uses available guide search on %s', (intent, requestText, apiHost, name) => {
  const request = {intent, requestText, location_needed: false,
    labels: intent === 'cost_lookup' ? ['dental', 'articles'] : ['worldwide']};
  const guide = {apiHost, tools: [{name}]};
  const other = {apiHost: 'booking', tools: [{name: 'quote'}]};
  expect(preferReadTools([other, guide], request, [])).toEqual([guide]);
  expect(preferReadTools([other], request, [])).toEqual([other]);
  expect(preferReadTools([other, guide], {...request, location_needed: true}, [])).toEqual([other, guide]);
});

test.each([
  ['surf_forecast', ['surfing', 'weather'], 'Prévisions de surf', 'services.surfline.com', 'list_recommended_spots'],
  ['healthy_takeout_search', ['health', 'food-delivery'], 'อาหารเพื่อสุขภาพ', 'healthcentral.com', 'search_articles'],
  ['healthy_takeout_cuisine', ['health', 'food-delivery'], '最健康的外卖菜系', 'healthcentral.com', 'search_articles'],
  ['recipe_search', ['health', 'food-delivery'], 'Healthiest cuisines to order for takeout', 'healthcentral.com', 'search_articles'],
  ['cuisine_recommendation', ['health', 'delivery'], 'Healthiest cuisines to order for takeout', 'healthcentral.com', 'search_articles'],
] as const)('%s includes a relevant read tool within budget', (intent, labels, requestText, host, name) => {
  const request = {intent, labels, requestText, location_needed: intent === 'surf_forecast'};
  const servers = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'lookup'}]}));
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['first', 'second', host]);
  expect(preferReadTools(servers, request, [])).toEqual(servers);
  servers[3].tools = [{name}];
  expect(preferReadTools(servers, request, [])[2]).toBe(servers[3]);
  expect(catalogHints(hosts, {...request, intent: 'restaurant_search'})).toEqual(hosts);
});

test.each([
  ['price-comparison', 'Comparar plataformas de terapia online por precio', 'healthcentral.com', 'search_articles'],
  ['pricing', 'Cheapest way to publish a poetry collection', 'api.stackexchange.com', 'search_questions'],
  ['careers', 'Как найти наставника в моей сфере?', 'api.stackexchange.com', 'search_questions'],
  ['cooking', 'Скільки їжі купити на 30 гостей', 'api.stackexchange.com', 'search_questions'],
])('routes %s advice only with a compatible search operation', (label, requestText, host, name) => {
  const request = {labels: [label], requestText, location_needed: false};
  const sites = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'lookup'}]}));
  expect(catalogHints(hosts, request)[2]).toBe(host);
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools = [{name}];
  expect(preferReadTools(sites, request, [])[2]).toBe(sites[3]);
  expect(catalogHints(hosts, {...request, location_needed: true})).not.toContain(host);
});
