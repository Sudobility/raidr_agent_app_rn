import { preferReadTools, catalogHints, rankLocalDirectory } from './routeHosts';

test('US business account comparisons retain two banks and include article search', () => {
  const request = { intent: 'bank_comparison', resultKind: 'financial', location_needed: false,
    labels: ['business-banking', 'bank-accounts', 'banking', 'small-business', 'price-comparison'] };
  const hosts = ['www.moneylion.com', 'app.mercury.com', 'www.varomoney.com'];
  const guide = 'www.nerdwallet.com';
  expect(catalogHints(hosts, request, 'US')).toEqual([...hosts.slice(0, 2), guide, hosts[2]]);
  expect(catalogHints(hosts, request, 'CA')).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, intent: 'account_opening' }, 'US')).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, location_needed: true }, 'US')).toEqual(hosts);
  const banks = hosts.map(apiHost => ({ apiHost, tools: [{ name: 'get' }] }));
  const unavailable = [...banks, { apiHost: guide, tools: [{ name: 'login' }] }];
  expect(rankLocalDirectory(unavailable, request, 'US')).toBe(unavailable);
  const articles = { apiHost: guide, tools: [{ name: 'search_articles' }] };
  expect(rankLocalDirectory([...banks, articles], request, 'US').slice(0, 3))
    .toEqual([...banks.slice(0, 2), articles]);
});

test('startup comparisons avoid single-bank support search when reviews are available', () => {
  const bank = {apiHost: 'secure.bankofamerica.com', tools: [{name: 'search_site_content'}]};
  const reviews = {apiHost: 'www.nerdwallet.com', tools: [{name: 'search_articles'}]};
  const request = {intent: 'compare_business_bank_accounts', resultKind: 'financial', location_needed: false,
    slots: [{name: 'customer_type', value: 'startups'}, {name: 'product', value: 'business bank accounts'}],
    labels: ['business-banking', 'bank-accounts'], requestText: 'Compare business bank accounts for startups'};
  const servers = [bank, reviews];
  expect(preferReadTools(servers, request, [])).toEqual([reviews]);
  expect(preferReadTools([bank], request, [])).toEqual([bank]);
  expect(preferReadTools(servers, {...request, requestText: 'Compare Bank of America accounts'}, [])).toEqual(servers);
});
