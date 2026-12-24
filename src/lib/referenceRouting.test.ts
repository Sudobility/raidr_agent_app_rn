import { routeHosts } from './routeHosts';

test.each(['zh-Hant', 'zh-Hans'])('discipline comparisons include article search in %s', lang => {
  const hints = (hosts: string[], kind = 'article') =>
    routeHosts('martial_arts_comparison', hosts, ['learning'], kind, null, lang);
  const hosts = ['www.coursera.org', 'www.udemy.com'];
  const full = [...hosts, 'zh.wikipedia.org'];
  expect(hints(hosts)).toEqual(full);
  expect(hints(full)).toEqual(full);
  expect(hints(hosts, 'course')).toEqual(hosts);
});

test('Thai legality keeps both news sources and replaces wallet lookup only for articles', () => {
  const news = ['api.thairath.co.th', 'thairath.co.th'];
  const hosts = ['api.blockchain.info', ...news];
  const hints = (kind: string) => routeHosts('crypto_legality', hosts, ['crypto'], kind, null, 'th');
  expect(hints('article')).toEqual(['th.wikipedia.org', ...news]);
  expect(hints('transaction')).toEqual(hosts);
});

test('ring charts can use reference search without changing ring shopping', () => {
  const hints = (intent: string) => routeHosts(intent, [], ['jewelry'], 'product', 'find ring size charts across countries', 'sv');
  expect(hints('size_chart_search')).toEqual(['en.wikipedia.org']);
  expect(hints('product_search')).toEqual([]);
});

test.each(['Erscheinungsdatum und Preis finden', 'trouver la date de sortie et le prix',
  'buscar fecha de lanzamiento y precio'])('retain price sources and add launch coverage for %s', what => {
  const hints = (query: string, hosts: string[]) =>
    routeHosts('product_info', hosts, ['electronics', 'pricing'], 'product', query);
  const hosts = ['a', 'b', 'c', 'www.engadget.com'];
  expect(hints(what, hosts)).toEqual(['a', 'b', 'www.engadget.com', 'c']);
  expect(hints('compare prices', hosts)).toEqual(hosts);
});

test('product lookups retain retailers and include launch reporting only for release dates', () => {
  const retailers = ['www.idealo.de', 'www.amazon.de'];
  const lookup = (what: string) =>
    routeHosts('product_lookup', retailers, ['electronics', 'pricing'], 'product', what);
  expect(lookup('Erscheinungsdatum und Preis finden')).toEqual([...retailers, 'www.engadget.com']);
  expect(lookup('Preis finden')).toEqual(retailers);
});
