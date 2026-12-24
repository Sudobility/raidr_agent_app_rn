import { routeHosts } from './routeHosts';

test.each([
  ['en-CA', 'compare impact driver and drill driver', 'product', 'en.wikipedia.org'],
  ['zh-Hans', '比较冲击起子和电钻起子', 'article', 'zh.wikipedia.org'],
])('includes a technical reference for %s tool comparisons', (lang, what, kind, reference) => {
  const labels = ['articles', 'product-catalog'];
  const hosts = ['a', 'b', 'c', 'd'];
  const route = (input: string[], term: string) =>
    routeHosts('product_comparison', input, labels, kind, term, lang);
  expect(route(hosts, what)).toEqual(['a', 'b', reference, 'c', 'd']);
  expect(route([reference], what)).toEqual([reference]);
  expect(route(hosts, 'impact driver prices')).toEqual(hosts);
});

test('adds a Japanese tournament reference only for major schedules with room', () => {
  const route = (hosts: string[], term = '今後のテニス四大大会の日程を調べる') =>
    routeHosts(undefined, hosts, ['sports', 'events'], undefined, term, 'ja');
  expect(route(['a', 'b'])).toEqual(['a', 'b', 'ja.wikipedia.org']);
  expect(route(['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
  expect(route([], 'テニス四大大会の速報')).toEqual([]);
});
