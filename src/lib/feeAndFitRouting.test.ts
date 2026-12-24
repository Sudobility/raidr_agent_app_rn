import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['ja', 'crypto_transfer', '暗号資産を別のウォレットに一番安く送る方法', ['wallets', 'crypto'], 'financial.nikkei.com'],
  ['zh-Hans', 'compare_free_plans', '比较 Zoom 和 Google Meet 的免费方案限制', ['subscriptions', 'subscription-plans'], 'zh.wikipedia.org'],
  ['en', 'product_search', 'Best glasses for round faces', ['eyewear', 'product-recommendations'], 'consumerreports.org'],
  ['en', 'product_search', 'Best golf shoes for walking', ['reviews'], 'consumerreports.org'],
  ['en', 'product_search', 'Best goggles for swimming laps', ['reviews'], 'consumerreports.org'],
] as const)('%s %s adds a searchable source for %s', (language, intent, requestText, tags, apiHost) => {
  const request = {language, intent, requestText, labels: intent === 'product_search' ?
    [...tags, 'product-catalog'] : tags, location_needed: false, selection: 'best'};
  const hosts = ['one', 'two', 'three'];
  expect(catalogHints(hosts, request)).toEqual([apiHost, 'one', 'two']);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
  const source = {apiHost, tools: [{name: language === 'en' ? 'list_search' : 'search_articles'}]};
  const feed = {apiHost: 'feed', tools: [{name: 'list_latest'}]};
  expect(preferReadTools([feed, source], request, [])[0]).toBe(source);
});

test('generic weekend wording can infer dates without a specific stay', () => {
  const request = {intent: 'hotel_search', language: 'en', location_needed: false,
    requestText: 'Best hotel spas for a weekend away', labels: ['hotels', 'reviews']};
  expect(catalogHints(['booking'], {...request, when: {text: 'a weekend away'}})[0]).toBe('en.wikivoyage.org');
  expect(catalogHints(['booking'], {...request, when: {text: 'next weekend'}})).toEqual(['booking']);
});
