import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['vi', 'passport_renewal', 'passports government-services', 'Gia hạn hộ chiếu mất bao lâu',
    'thanhnien.vn', 'search_articles', 'Gia hạn hộ chiếu cho tôi'],
  ['en', 'cost_lookup', 'home-care articles', 'Cost of in-home nursing care per hour',
    'healthcentral.com', 'search_articles', 'Book in-home nursing care per hour'],
  ['en', 'return_policy_lookup', 'returns fashion', 'Return policies of major online fashion stores',
    'consumerreports.org', 'list_search', 'Return policies of Zara'],
  ['vi', 'passport_renewal_info', 'passports government-services', 'Gia hạn hộ chiếu mất bao lâu',
    'thanhnien.vn', 'search_articles', 'Gia hạn hộ chiếu cho tôi'],
])('includes public guidance for %s without displacing the first two sites', (language, intent, tags, requestText, apiHost, name, control) => {
  const request = {language, intent, labels: tags.split(' '), requestText, location_needed: false};
  const hosts = ['a', 'b', 'c'];
  expect(catalogHints(hosts, request)).toEqual(['a', 'b', apiHost, 'c']);
  const sites = [...hosts, apiHost].map(host => ({apiHost: host, tools: [{name: 'list'}]}));
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools = [{name}];
  expect(preferReadTools(sites, request, [])[2]).toBe(sites[3]);
  expect(catalogHints(hosts, {...request, requestText: control})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
});
