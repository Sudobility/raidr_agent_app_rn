import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['Best family resorts with a kids club', 'resort_search', ['resorts', 'hotels'], 'en.wikivoyage.org'],
  ['Best luxury hotels with a spa', 'hotel_search', ['hotels', 'booking'], 'en.wikivoyage.org'],
  ['Best prepaid SIM for traveling', 'product_search', ['prepaid-sim', 'mobile-plans', 'travel'], 'www.nerdwallet.com'],
  ['Best prepaid SIM for traveling', 'prepaid_sim_search', ['prepaid-sim', 'mobile-plans'], 'www.nerdwallet.com'],
] as const)('guide search for %s', (requestText, intent, labels, apiHost) => {
  const request = {requestText, intent, labels, language: 'en', selection: 'best', location_needed: false};
  const guide = {apiHost, tools: [{name: 'search_articles'}]};
  const booking = {apiHost: 'booking.example', tools: [{name: 'list_plans'}]};
  const sites = [booking, guide];
  expect(catalogHints(['a', 'b', 'c'], request)).toEqual([apiHost, 'a', 'b']);
  expect(preferReadTools(sites, request, [])).toEqual([guide]);
  expect(preferReadTools([booking, {...guide, tools: []}], request, [])[0]).toBe(booking);
  for (const extra of [{where: 'Paris'}, {when: 'tomorrow'}, {location_needed: true},
    {requestText: requestText + ' in Paris'}]) {
    expect(preferReadTools(sites, {...request, ...extra}, [])).toContain(booking);
  }
  expect(preferReadTools(sites, request, [booking.apiHost])).toEqual([guide]);
  expect(preferReadTools(sites, {...request, requestText: requestText + ' on Booking'}, [booking.apiHost]))
    .toContain(booking);
});
