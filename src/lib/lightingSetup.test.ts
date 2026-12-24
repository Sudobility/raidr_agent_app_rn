import {preferReadTools} from './routeHosts';

test('generic lighting setup can reach German article search before storefronts', () => {
  const request = {intent: 'smart_home_setup', resultKind: 'article', location_needed: false,
    labels: ['smart-home'], requestText: 'Wie richte ich Smart-Home-Lampen ein?'};
  const sites = ['lockly.com', 'sensibo.com', 'wyzecam.com', 'de.wikipedia.org']
    .map(apiHost => ({apiHost, tools: [{name: 'query_storefront_graphql'}]}));
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools = [{name: 'search_articles'}];
  expect(preferReadTools(sites, request, [])).toEqual([sites[3], ...sites.slice(0, 3)]);
  expect(preferReadTools(sites, {...request, resultKind: 'product'}, [])).toEqual(sites);
  expect(preferReadTools(sites, {...request, requestText: 'Wie richte ich Hue ein?'}, [])).toEqual(sites);
});
