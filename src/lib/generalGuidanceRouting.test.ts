import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['product_recall_check', ['announcements'], 'How to check if a toy has been recalled', 'consumerreports.org', 'list_search', 'Has my model X toy been recalled?'],
  ['cancel_subscription', ['meal-kits'], 'How to cancel or pause a meal kit subscription', 'consumerreports.org', 'list_search', 'Cancel my meal kit subscription'],
  ['insurance_comparison', ['pet-insurance'], 'Pet insurance plans compared for cats', 'www.nerdwallet.com', 'search_articles', 'Get a pet insurance quote for my cat'],
  ['membership_cancellation', ['subscriptions'], 'How to cancel a gym membership', 'consumerreports.org', 'list_search', 'How to cancel my Gold’s Gym membership'],
  ['price_lookup', ['car-pricing'], 'Cost to replace a car battery', 'consumerreports.org', 'list_search', 'Cost to replace a car battery in Toronto'],
  ['medication_advice', ['medication-lookup', 'health'], "Best antihistamine that doesn't make you drowsy", 'healthcentral.com', 'search_articles', 'Where to buy antihistamines'],
] as const)('includes article search for general %s guidance', (intent, labels, requestText, host, name, control) => {
  const request = {intent, labels, requestText, language: 'en', location_needed: false};
  const hosts = ['first', 'second', 'third'];
  expect(catalogHints(hosts, request)).toEqual(['first', 'second', host, 'third']);
  const sites = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'other'}]}));
  expect(preferReadTools(sites, request, [])).toEqual(sites);
  sites[3].tools = [{name}];
  expect(preferReadTools(sites, request, [])[2]).toBe(sites[3]);
  for (const change of [{location_needed: true}, {requestText: control}, {language: 'de'}]) {
    expect(catalogHints(hosts, {...request, ...change})).not.toContain(host);
  }
});

test.each([
  ['auction_search', 'secondhand-goods'],
  ['second_hand_sale_search', 'second-hand'],
])('includes dated local event search for %s', (intent, condition) => {
  const request = {intent, labels: ['events', condition], where: {kind: 'place'}, when: {text: 'this weekend'}};
  const host = 'www.eventbrite.com';
  expect(catalogHints([], request)).toContain(host);
  for (const change of [{where: null}, {when: null}, {labels: [condition]}, {labels: ['events']}]) {
    expect(catalogHints([], {...request, ...change})).not.toContain(host);
  }
});
