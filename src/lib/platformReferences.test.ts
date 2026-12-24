import { catalogHints, preferReadTools } from './routeHosts';

test.each([
  ['ja', 'dating_site_comparison', 'article', '無料と有料の出会い系サイトを比較', 'ja'],
  ['ru', 'genealogy_site_comparison', 'generic', 'Сравнить бесплатные и платные сайты для родословного древа', 'ru'],
  ['en', 'family_tree_comparison', 'article', 'Compare free and paid family tree websites', 'en'],
  ['th', 'food_pairing', 'article', 'วิธีจับคู่ไวน์กับสเต๊ก', 'en'],
])('includes article search for %s', (language, intent, resultKind, requestText, edition) => {
  const labels = language === 'th' ? ['cooking'] : ['subscriptions', 'reviews'];
  const request = { language, intent, resultKind, requestText, labels, location_needed: false };
  const apiHost = edition + '.wikipedia.org';
  const hosts = ['a', 'b', 'c'];
  expect(catalogHints(hosts, request)).toEqual([apiHost, 'a', 'b']);
  const servers = hosts.map(apiHost => ({ apiHost, tools: [{name: 'list_plans'}] }));
  const reference = { apiHost, tools: [{name: 'search_articles'}] };
  expect(preferReadTools([...servers, reference], request, [])[2]).toEqual(reference);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
});
