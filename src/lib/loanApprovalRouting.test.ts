import {catalogHints, preferReadTools} from './routeHosts';

test('includes US loan approval guides alongside lenders only with site search', () => {
  const request = {
    intent: 'personal_loan_search', language: 'en', location_needed: true,
    labels: ['banks-united-states', 'personal-loans'], requestText: 'Local banks with fast approval',
  };
  const host = 'www.bankrate.com';
  const lenders = ['a', 'b', 'c'];
  const sites = lenders.map(apiHost => ({apiHost, tools: []}));
  const guide = {apiHost: host, tools: [{name: 'search_site'}]};
  expect(catalogHints(lenders, request).slice(0, 3)).toEqual(['a', 'b', host]);
  expect(preferReadTools([...sites, guide], request, []).slice(0, 3)).toEqual([...sites.slice(0, 2), guide]);
  expect(preferReadTools([...sites, {...guide, tools: []}], request, []).slice(0, 3)).toEqual(sites);
  for (const change of [{labels: ['personal-loans']}, {requestText: 'Banks nearby'}, {location_needed: false}]) {
    expect(catalogHints(lenders, {...request, ...change})).toEqual(lenders);
  }
});

test.each([
  ['bank_search', 'en', true, ['banks-united-states', 'personal-loans'], 'Banks near me offering personal loans with quick approval', 'www.bankrate.com', 'search_site'],
  ['loan_comparison', 'fr', false, ['france', 'personal-loans', 'interest-rates', 'price-comparison'], 'Comparatif des meilleurs taux de prêt personnel', 'www.moneyvox.fr', 'list_comparison_entries'],
] as const)('keeps a public comparison tool for %s', (intent, language, location_needed, labels, requestText, apiHost, name) => {
  const request = {intent, language, location_needed, labels: [...labels], requestText};
  const hosts = ['a', 'b', 'c'];
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['a', 'b', apiHost]);
  const sites = hosts.map(apiHost => ({apiHost, tools: []}));
  const source = {apiHost, tools: [{name}]};
  expect(preferReadTools([...sites, source], request, [])[2]).toBe(source);
  expect(preferReadTools([...sites, {...source, tools: []}], request, [])[2]).toBe(sites[2]);
  expect(catalogHints(hosts, {...request, labels: labels.slice(1)})).toEqual(hosts);
});
