import { catalogHints } from './routeHosts';

test.each([
  ['Cómo hacer pan de masa madre en casa', 'recipe', 'en.wikipedia.org'],
  ['Come fare il pane a lievito madre in casa', 'recipe', 'en.wikipedia.org'],
  ['怎么煮出完美的水波蛋', 'recipe', 'en.wikipedia.org'],
  ['วิธีทำไข่ต้มไข่ลวกให้สมบูรณ์แบบ', 'recipe', 'en.wikipedia.org'],
  ['怎麼煮出完美的水波蛋', 'recipe', 'en.wikipedia.org'],
  ['Comment bien pétrir une pâte à pain', 'recipe', 'en.wikipedia.org'],
  ['Cómo amasar bien la masa del pan', 'recipe', 'en.wikipedia.org'],
  ['家でフラットホワイトを淹れる方法', 'recipe', 'en.wikipedia.org'],
  ['플랫 화이트 만드는 방법', 'recipe', 'en.wikipedia.org'],
  ['Best free alternative to Microsoft Office', 'product', 'itunes.apple.com'],
  ['Programas de edición de vídeo', 'product', 'itunes.apple.com'],
  ['Applis de sauvegarde de photos', 'product', 'itunes.apple.com'],
])('supplements discovery for %s', (requestText, resultKind, host) => {
  const recipe = resultKind === 'recipe';
  const request = { requestText, resultKind, location_needed: false,
    intent: recipe ? 'recipe' : 'product_search', labels: [recipe ? 'recipes' : 'recommendations'] };
  const hosts = ['a', 'b', 'c'];
  expect(catalogHints(hosts, request)).toEqual([host, 'a', 'b']);
  expect(catalogHints([host, 'a'], request)).toEqual([host, 'a']);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, requestText: 'local store'})).toEqual(hosts);
});

test('haircut frequency can use care citations alongside publisher hints', () => {
  const hosts = ['www.prevention.com'];
  const request = {intent: 'haircut_frequency', resultKind: 'article',
    location_needed: false, labels: ['articles', 'beauty-services']};
  expect(catalogHints(hosts, request)).toEqual([...hosts, 'grokipedia.com']);
  expect(catalogHints(hosts, {...request, resultKind: 'place'})).toEqual(hosts);
});

test('replace demo hints for a loan comparison while preserving public lenders', () => {
  const request = {intent: 'debt_consolidation', resultKind: 'product',
    requestText: '债务整合用个人贷款还是信用卡', location_needed: false,
    labels: ['loans', 'credit-cards']};
  expect(catalogHints(['messaging-demo.test:5040'], request)).toEqual(['www.nerdwallet.com']);
  expect(catalogHints(['www.dbs.com.sg'], request)).toEqual(['www.dbs.com.sg']);
});
