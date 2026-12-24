import {preferReadTools} from './routeHosts';

test.each(['auction_guide', 'auction_bidding_guide'])('local article search for %s', intent => {
  const request = {intent, labels: ['auctions'], language: 'uk', location_needed: false,
    resultKind: 'article', requestText: 'Як працюють онлайн-аукціони для початківців'};
  const sites = ['en.wikipedia.org', 'uk.wikipedia.org', 'help.example'].map(apiHost =>
    ({apiHost, tools: [{name: 'search_articles'}]}));
  expect(preferReadTools(sites, request, [])).toEqual(sites.slice(1));
  expect(preferReadTools(sites, request, ['en.wikipedia.org'])).toContain(sites[0]);
  expect(preferReadTools([sites[0], {...sites[1], tools: []}], request, [])).toContain(sites[0]);
  expect(preferReadTools(sites, {...request, intent: 'auction_search'}, [])).toContain(sites[0]);
});
