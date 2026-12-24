import {catalogHints, preferReadTools} from './routeHosts';

test('dated art auction results can use sale records alongside news', () => {
  const request = {intent: 'art_auction_results', labels: ['news','art-auctions','market-data'],
    when: {text: '本月'}, language: 'zh-Hant', location_needed: false};
  const host = 'api01.bonhams.com';
  const news = {apiHost: 'www.wsj.com', tools: [{name:'search_articles'}]};
  const sale = {apiHost: host, tools: [{name:'list_sale'}]};
  expect(catalogHints([news.apiHost], request)).toEqual([host, news.apiHost]);
  expect(preferReadTools([news, sale], request, [])[0]).toBe(sale);
  expect(preferReadTools([news, {...sale, tools: []}], request, [])[0]).toBe(news);
  expect(catalogHints([], {...request, intent:'art_news'})).toEqual([]);
  expect(catalogHints([], {...request, when:null})).toEqual([]);
});
