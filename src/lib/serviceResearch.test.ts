import {catalogHints, rankLocalDirectory} from './routeHosts';

test.each([
  ['service_cost_estimate', 'article', ['home-services', 'pricing'], 'www.nerdwallet.com'],
  ['grading_service_comparison', 'generic', ['card-grading', 'trading-cards'], 'en.wikipedia.org'],
] as const)('offers article search for %s', (intent, resultKind, labels, host) => {
  const request = {intent, resultKind, labels, language: 'en', location_needed: false,
    query: resultKind === 'article' ? 'water heater replacement cost' : 'trading card grading services'};
  const hints = ['first', 'second'];
  expect(catalogHints(hints, request, 'US')).toEqual([...hints, host]);
  const sites = [...hints, 'third', host].map(apiHost => ({apiHost, tools: [{name: 'get_article'}]}));
  expect(rankLocalDirectory(sites, request, 'US')).toEqual(sites);
  sites[3].tools[0].name = 'search_articles';
  expect(rankLocalDirectory(sites, request, 'US')[2]).toBe(sites[3]);
  expect(rankLocalDirectory(sites, {...request, location_needed: true}, 'US')).toEqual(sites);
  expect(rankLocalDirectory(sites, {...request, resultKind: 'product'}, 'US')).toEqual(sites);
});
