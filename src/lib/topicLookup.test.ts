import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['比较 Zoom 和 Google Meet 的免费方案限制', 'plan_comparison', ['pricing', 'subscription-plans', 'membership-plans', 'subscriptions'], 'zh.wikipedia.org'],
  ['เปรียบเทียบข้อจำกัดแพ็กเกจฟรีของ Zoom กับ Google Meet', 'product_comparison', ['video-conferencing', 'subscriptions', 'product-catalog', 'reviews'], 'en.wikipedia.org'],
  ['比较 Zoom 和 Google Meet 的免费方案限制', 'product_comparison', ['subscriptions', 'documentation'], 'zh.wikipedia.org'],
  ['เปรียบเทียบข้อจำกัดแพ็กเกจฟรีของ Zoom กับ Google Meet', 'plan_comparison', ['subscriptions', 'documentation'], 'en.wikipedia.org'],
  ['履歷應該寫多長', 'resume_length_guidance', ['careers'], 'zh.wikipedia.org'],
  ['Comparar lentillas diarias y lentillas mensuales', 'product_search', ['health'], 'es.wikipedia.org'],
  ['สูตรครัวซองต์ง่ายๆ สำหรับมือใหม่', 'recipe_search', ['recipes', 'cooking'], 'api.food.com'],
  ['新手也会做的简单牛角包食谱', 'recipe', ['recipes', 'cooking'], 'icook.tw'],
] as const)('adds a searchable source for %s', (requestText, intent, labels, apiHost) => {
  const request = {requestText, intent, labels, location_needed: false};
  const hosts = ['editorial', 'catalog', 'feed'];
  expect(catalogHints(hosts, request)).toEqual([apiHost, 'editorial', 'catalog']);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
  const source = {apiHost, tools: [{name: apiHost === 'icook.tw' ? 'search_recipes' : apiHost === 'api.food.com' ? 'search_external_nlp' : 'search_articles'}]};
  const feed = {apiHost: 'feed', tools: [{name: 'list_latest'}]};
  expect(preferReadTools([feed, source], request, [])).toEqual([source, feed]);
});
