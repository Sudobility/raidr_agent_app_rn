import { catalogHints, preferReadTools } from './routeHosts';

const hosts = ['first', 'second', 'third'];
test.each([
  ['en', 'recipe', 'Foods that help with iron deficiency during pregnancy',
    ['recipes', 'health', 'diet-and-nutrition'], 'healthcentral.com', 'search_articles'],
  ['en', 'product_comparison', 'Best resume builders compared',
    ['resume-builder', 'reviews'], 'itunes.apple.com', 'search_apps'],
  ['th', 'product_comparison', 'เปรียบเทียบเครื่องมือสร้างเรซูเม่ที่ดีที่สุด', ['reviews', 'careers'], 'itunes.apple.com', 'search_apps'],
  ['th', 'resume_builder_comparison', 'เปรียบเทียบเครื่องมือสร้างเรซูเม่ที่ดีที่สุด',
    ['reviews', 'careers'], 'itunes.apple.com', 'search_apps'],
  ['zh', 'product_comparison', '最佳简历制作工具比较',
    ['resume-builder', 'reviews'], 'itunes.apple.com', 'search_apps'],
  ['zh-Hant', 'product_comparison', '履歷製作工具比較',
    ['resume-builder', 'comparison'], 'itunes.apple.com', 'search_apps'],
] as const)('routes %s %s to a matching search tool', (language, intent, requestText, tags, apiHost, name) => {
  const request = {language, intent, requestText, labels: [...tags], location_needed: false};
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['first', 'second', apiHost]);
  const sites = [...hosts, apiHost].map(host => ({apiHost: host, tools: [{name: 'list'}]}));
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools[0].name = name;
  expect(preferReadTools(sites, request, [])[2]).toBe(sites[3]);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
});

test('keeps ordinary recipe and printed resume searches unchanged', () => {
  const request = {language: 'en', location_needed: false};
  expect(catalogHints(hosts, {...request, labels: ['health', 'diet-and-nutrition'],
    requestText: 'Foods for dinner'})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, labels: ['resume-builder'],
    requestText: 'Printed resume forms'})).toEqual(hosts);
});
