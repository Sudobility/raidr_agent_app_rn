import {catalogHints, preferReadTools} from './routeHosts';

test('Ukrainian greeting articles need search, not social interests', () => {
  const request = {intent: 'birthday_greetings', labels: ['articles'], language: 'uk',
    resultKind: 'article', location_needed: false};
  const hosts = ['boo.world', 'artistalley.org', 'www.tagged.com'];
  const source = 'uk.wikipedia.org';
  expect(catalogHints(hosts, request)).toEqual([source, ...hosts.slice(0, 2)]);
  const sites = [...hosts, source].map(apiHost => ({apiHost, tools: [{name: 'search_interests'}]}));
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools[0].name = 'search_articles';
  expect(preferReadTools(sites, request, [])[0]).toBe(sites[3]);
  for (const change of [{language: 'ru'}, {resultKind: 'product'}, {location_needed: true}]) {
    expect(catalogHints(hosts, {...request, ...change})).toEqual(hosts);
  }
});

test('Vietnamese birthday examples retain article search within the site budget', () => {
  const request = {intent: 'birthday_wishes', language: 'vi', location_needed: false,
    labels: ['messaging', 'community', 'articles'], resultKind: 'generic',
    requestText: 'Gợi ý lời chúc sinh nhật cho bạn bè'};
  const hosts = ['komen.wurmz.net', 'artistalley.adult', 'artistalley.org'];
  const apiHost = 'vietnamnet.vn';
  expect(catalogHints(hosts, {...request, resultKind: 'article', labels: ['recommendations', 'community', 'search']})).toEqual([apiHost, ...hosts.slice(0, 2)]);
  expect(catalogHints(hosts, request)).toEqual([apiHost, ...hosts.slice(0, 2)]);
  const sites = [...hosts, apiHost].map(apiHost => ({apiHost, tools: [{name: 'list_articles'}]}));
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools.push({name: 'search_articles'});
  expect(preferReadTools(sites, request, [])[0]).toBe(sites[3]);
  for (const change of [{requestText: 'Gửi lời chúc sinh nhật'}, {location_needed: true},
    {language: 'uk'}, {resultKind: 'product'}]) {
    expect(catalogHints(hosts, {...request, ...change})).toEqual(hosts);
  }
});
