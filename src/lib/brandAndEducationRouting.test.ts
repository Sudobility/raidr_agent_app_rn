import { catalogHints, preferReadTools, rankLocalDirectory } from './routeHosts';

const server = (apiHost: string, name = 'search_articles') => ({ apiHost, tools: [{ name }] });

test('Italian sustainable clothing brands use a directory when available', () => {
  const request = { labels: ['clothing'], intent: 'brand_search', query: 'marchi abbigliamento sostenibile' };
  const hosts = ['hades.subito.it', 'core.vinted.it', 'shop.grazia.it'];
  const directory = 'www.werop.com';
  expect(catalogHints(hosts, request, 'IT').slice(0, 3)).toEqual([...hosts.slice(0, 2), directory]);
  expect(catalogHints(hosts, { ...request, query: 'scarpe' }, 'IT')).toEqual(hosts);
  const servers = hosts.map(h => server(h));
  const shipping = [...servers, server(directory, 'list_shipping_rates')];
  expect(rankLocalDirectory(shipping, request, 'IT')).toBe(shipping);
  const stores = server(directory, 'list_storefront_stores');
  expect(rankLocalDirectory([...servers, stores], request, 'IT')[2]).toBe(stores);
});

test.each(['幼儿园 入学年龄', '幼兒園入學年齡'])('prefer Chinese reference for %s', query => {
  const request = { labels: ['education'], resultKind: 'article', query };
  const zh = server('zh.wikipedia.org');
  const en = server('en.wikipedia.org');
  const ministry = server('www.moe.gov.sg', 'list_entries_page_education_in_sg_our_programmes');
  expect(preferReadTools([zh, en, ministry], request, [])).toEqual([zh, ministry]);
  expect(preferReadTools([zh, en], request, [en.apiHost])).toEqual([zh, en]);
  expect(preferReadTools([en], request, [])).toEqual([en]);
});

test('Chinese entry age lookup can receive both editions as model hints', () => {
  const request = { labels: ['education'], resultKind: 'article', query: '幼儿园 入学年龄',
    intent: 'kindergarten_entry_age', language: 'zh-Hans' };
  const sites = ['zh.wikipedia.org', 'en.wikipedia.org'].map(h => server(h));
  const hints = sites.map(s => s.apiHost);
  expect(preferReadTools(sites, request, hints)).toEqual([sites[0]]);
  expect(preferReadTools(sites, {...request, language: 'en'}, hints)).toEqual(sites);
});

test.each([
  ['UA', 'sports_activity_search', ['sports', 'events', 'community'], 'place', 'search_places'],
  ['VN', 'activity_search', ['events', 'travel', 'kids-content'], 'place', 'search_places'],
  ['BR', 'product_search', ['store-locations', 'clothing', 'ecommerce'], 'product', 'query_graphql'],
] as const)('recalls an available search in %s', (country, intent, labels, resultKind, tool) => {
  const request = { labels, intent, resultKind, location_needed: country === 'UA',
    query: country === 'BR' ? 'marcas roupa sustentável' : '' };
  const host = country === 'BR' ? 'www.americanas.com.br' : 'nominatim.openstreetmap.org';
  const hosts = ['a', 'b', 'c'];
  expect(catalogHints(hosts, request, country).slice(0, 3)).toEqual(['a', 'b', host]);
  const sites = hosts.map(h => server(h));
  expect(rankLocalDirectory([...sites, server(host)], request, country)[2]).toBe(sites[2]);
  expect(rankLocalDirectory([...sites, server(host, tool)], request, country)[2].apiHost).toBe(host);
});
