import { routeHosts, catalogHints, preferReadTools } from './routeHosts';

test.each([
  ['mortgage_application_process', 'article', ['mortgages', 'loans'], 'th'],
  ['home_loan_approval_process', 'article', ['mortgages'], 'th'],
  ['mortgage_approval_process', 'article', ['mortgages'], 'en'],
  ['home_loan_application_process', 'article', ['mortgages'], 'zh-Hant'],
  ['mortgage_approval', 'article', ['mortgages', 'loans'], 'zh'],
  ['debt_consolidation_comparison', 'article', ['loans', 'credit-cards'], 'zh-Hant'],
  ['home_loan_down_payment', 'article', ['mortgages', 'home-loans'], 'th'],
  ['down_payment_info', 'article', ['mortgages'], 'th'],
  ['home_buying_guide', 'article', ['real-estate'], 'zh-Hant'],
  ['loan_comparison', 'article', ['articles', 'loans'], 'th'],
  ['rent_vs_buy', 'generic', ['housing', 'real-estate'], 'vi'],
] as const)('adds local reference search for %s', (intent, kind, labels, language) => {
  const route = (hosts: string[]) => routeHosts(intent, hosts, labels, kind, null, language);
  expect(route([])).toEqual([language.split('-')[0] + '.wikipedia.org']);
  for (const hosts of [['en.wikipedia.org'], ['a.com', 'b.com', 'c.com']]) {
    expect(route(hosts)).toEqual(hosts);
  }
});

test('keeps loan offers and calculators on their original routes', () => {
  expect(routeHosts('loan_comparison', [], ['articles'], 'financial')).toEqual([]);
  expect(routeHosts('rent_vs_buy', [], ['rent-vs-buy-calculator'], 'generic')).toEqual([]);
});

test.each(['mortgage_application_process', 'mortgage_approval_process', 'mortgage_approval', 'debt_consolidation_comparison'])('preserves lenders for %s', intent => {
  const hosts = ['www.dbs.com.sg'];
  expect(routeHosts(intent, hosts, ['loans'], 'article', null, 'zh')).toEqual([...hosts, 'zh.wikipedia.org']);
  expect(routeHosts(intent, hosts, ['loans'], 'financial')).toEqual(hosts);
});

test('adds pension reading alongside news and government sites only for articles', () => {
  const hosts = ['www.corriere.it', 'www.inps.it'];
  const labels = ['pensions', 'retirement-planning', 'articles', 'government-services', 'finance', 'financial-calculators'];
  const route = (kind: string, hints = hosts, tags = labels) =>
    routeHosts('pension_info', hints, tags, kind, null, 'it');
  expect(route('article')).toEqual([...hosts, 'it.wikipedia.org']);
  expect(route('financial')).toEqual(hosts);
  expect(route('article', hosts, ['pensions'])).toEqual(hosts);
  const full = [...hosts, 'example.com'];
  expect(route('article', full)).toEqual(full);
});


test.each([
  ['es', 'mortgage_comparison', 'product', 'Comparar hipotecas de tipo fijo y variable'],
  ['it', 'mortgage_comparison', 'product', 'Confronta mutui a tasso fisso e variabile'],
  ['es', 'mortgage_refinancing', 'article', 'Cómo refinanciar una hipoteca y cuándo conviene'],
])('keeps lenders alongside %s mortgage reading for %s', (language, intent, resultKind, requestText) => {
  const request = { language, intent, resultKind, requestText, labels: ['mortgages'], location_needed: false };
  const hosts = ['bank', 'broker', 'feed'];
  const reference = language + '.wikipedia.org';
  expect(catalogHints(hosts, request)).toEqual([reference, 'bank', 'broker']);
  const servers = hosts.map(apiHost => ({ apiHost, tools: [{ name: 'search_site' }] }));
  const article = { apiHost: reference, tools: [{ name: 'search_articles' }] };
  expect(preferReadTools([...servers, article], request, []).slice(0, 3))
    .toEqual([servers[0], servers[1], article]);
  expect(catalogHints(hosts, { ...request, requestText: requestText + ' 15 años' })).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, location_needed: true })).toEqual(hosts);
});

test('keeps a Vietnamese guide alongside property listings for a qualitative comparison', () => {
  const request = {intent: 'rent_vs_buy_comparison', language: 'vi', resultKind: 'generic',
    labels: ['rent-vs-buy-calculator', 'real-estate', 'finance', 'property-advertising', 'practical-guides'],
    location_needed: false, requestText: 'So sánh thuê nhà và mua nhà'};
  const hosts = ['gateway.chotot.com', 'bds123.vn', 'bds68.com.vn'];
  const host = 'vi.wikipedia.org';
  expect(catalogHints(hosts, request)).toEqual([host, ...hosts.slice(0, 2)]);
  const servers = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'search_articles'}]}));
  expect(preferReadTools(servers, request, []).slice(0, 3).map(s => s.apiHost)).toContain(host);
  expect(catalogHints(hosts, {...request, requestText: 'So sánh thuê nhà và mua nhà 2 tỷ'})).toEqual(hosts);
});
