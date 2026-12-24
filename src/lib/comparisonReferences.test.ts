import { catalogHints, preferReadTools } from './routeHosts';

test.each([
  ['zh-Hant', 'martial_arts_comparison', 'sports', '新手學空手道還是跆拳道比較好'],
  ['zh-Hans', 'comparison', 'martial-arts', '新手学空手道还是跆拳道比较'],
  ['it', 'mortgage_surrogation', 'mortgages', 'Come surrogare un mutuo e quando conviene'],
])('keeps relevant background reading for %s', (language, intent, label, requestText) => {
  const request = { language, intent, labels: [label], requestText, location_needed: false, resultKind: 'article' };
  const hosts = ['one', 'two', 'three'];
  const apiHost = language.split('-')[0] + '.wikipedia.org';
  expect(catalogHints(hosts, request)).toEqual([apiHost, 'one', 'two']);
  const existing = hosts.map(host => ({ apiHost: host, tools: [{ name: 'search_site' }] }));
  const reference = { apiHost, tools: [{ name: 'search_articles' }] };
  expect(preferReadTools([...existing, reference], request, []).slice(0, 3))
    .toEqual([...existing.slice(0, 2), reference]);
  expect(catalogHints(hosts, { ...request, resultKind: 'place' })).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, location_needed: true })).toEqual(hosts);
});
