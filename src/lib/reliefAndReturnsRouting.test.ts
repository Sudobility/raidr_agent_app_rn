import { catalogHints, preferReadTools } from './routeHosts';

test.each([
  ['ja', '災害支援で評価の高い慈善団体', 'donations', 'donation.yahoo.co.jp', 'list_projects', '近くのフードバンクの寄付受付場所'],
  ['en', 'How to return an online order without a receipt', 'order-returns', 'consumerreports.org', 'list_search', 'How to return my Target order'],
])('keeps a relevant public lookup for %s', (language, requestText, label, apiHost, name, control) => {
  const request = {language, requestText, labels: [label], location_needed: false};
  const hosts = ['first', 'second', 'third'];
  expect(catalogHints(hosts, request)).toEqual(['first', 'second', apiHost, 'third']);
  const sites = [...hosts, apiHost].map(host => ({apiHost: host, tools: [{name: 'list'}]}));
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools = [{name}];
  expect(preferReadTools(sites, request, [])[2]).toBe(sites[3]);
  expect(catalogHints(hosts, {...request, requestText: control})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
});
