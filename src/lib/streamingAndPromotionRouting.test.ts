import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['en', 'Compare streaming service prices'],
  ['es', 'Comparar precios de servicios de streaming'],
  ['fr', 'Comparer les prix des services de streaming'],
  ['vi', 'Ngân hàng ở Thành phố Hồ Chí Minh có ưu đãi mở thẻ tín dụng tốt nhất'],
])('requires a matching offer tool for %s', (language, requestText) => {
  const card = language === 'vi';
  const request = {
    language, requestText, location_needed: false, selection: card ? 'best' : 'all',
    intent: card ? 'credit_card_offers' : language === 'en' ? 'price_comparison' : 'streaming_price_comparison',
    labels: card ? ['credit-cards', 'promotions'] : ['video-streaming', 'subscriptions', 'price-comparison'],
  };
  const host = card ? 'thanhnien.vn' : 'hawk.techradar.com';
  const hosts = ['a', 'b', 'c'];
  const sites = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'other'}]}));
  expect(catalogHints(hosts, request).slice(0, 3)).toContain(host);
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools[0].name = card ? 'search_articles' : 'get_deals_widget';
  expect(preferReadTools(sites, request, []).slice(0, 3)).toContain(sites[3]);
  expect(catalogHints(hosts, {...request, labels: request.labels.slice(1)})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, requestText: 'Find a movie'})).toEqual(hosts);
});
