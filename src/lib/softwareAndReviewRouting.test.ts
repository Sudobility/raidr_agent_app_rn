import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['Compare invoicing tools for freelancers', ['billing']],
  ['自由工作者的開立發票工具比較', ['billing']],
  ['เปรียบเทียบเครื่องมือออกใบแจ้งหนี้สำหรับฟรีแลนซ์', ['billing']],
  ['Logiciel de comptabilité le moins cher pour auto-entrepreneur', ['accounting', 'small-business']],
] as const)('compare software through app search for %s', (requestText, labels) => {
  const request = {requestText, labels, location_needed: false};
  const hosts = ['a', 'b', 'c'];
  const app = {apiHost: 'itunes.apple.com', tools: [{name: 'search_apps'}]};
  const other = {apiHost: 'a', tools: []};
  expect(catalogHints(hosts, request)).toEqual([app.apiHost, 'a', 'b']);
  expect(preferReadTools([other, app], request, [])[0]).toBe(app);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, requestText: 'Send invoice'})).toEqual(hosts);
});

test('Russian small business software comparison keeps app search ahead of account tools', () => {
  const request = {
    requestText: 'Лучшая бухгалтерская программа для малого бизнеса',
    intent: 'software_comparison', language: 'ru', resultKind: 'product',
    query: 'бухгалтерская программа малый бизнес', location_needed: false,
    labels: ['account-management', 'finance', 'reviews', 'billing'],
  };
  const hosts = ['a', 'b', 'c'];
  const app = {apiHost: 'itunes.apple.com', tools: [{name: 'search_apps'}]};
  expect(catalogHints(hosts, request)).toEqual([app.apiHost, 'a', 'b']);
  expect(preferReadTools([{apiHost: 'a', tools: []}, app], request, [])[0]).toBe(app);
  const product = {...request, intent: 'product_search', labels: ['accounting', 'reviews', 'product-catalog']};
  expect(catalogHints(hosts, product)).toEqual([app.apiHost, 'a', 'b']);
  expect(preferReadTools([{apiHost: 'a', tools: []}, app], product, [])[0]).toBe(app);
  expect(catalogHints(hosts, {...request, intent: 'account_management'})).not.toContain(app.apiHost);
});
