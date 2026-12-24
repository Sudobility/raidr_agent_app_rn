import { catalogHints, preferReadTools } from './routeHosts';

const hosts = ['one', 'two', 'three'];
test.each([
  ['flight_price_comparison', 'Ngày nào trong tuần đặt vé máy bay rẻ nhất'],
  ['flight_price_comparison', 'В какой день недели билеты на самолёт дешевле всего'],
  ['cheapest_booking_day', 'Ngày nào trong tuần đặt vé máy bay rẻ nhất'],
  ['cheapest_flight_day', 'Який день тижня найдешевший для купівлі авіаквитків'],
  ['cheapest_flight_day', 'В какой день недели билеты на самолёт дешевле всего'],
])('booking advice %s %s', (intent, requestText) => {
  const request = {intent, requestText, labels: ['flights', 'pricing'], slots: [], location_needed: false};
  expect(catalogHints(hosts, request).slice(0, 2)).toEqual(['www.nerdwallet.com', 'www.kayak.com']);
  for (const extra of [{where: {}}, {when: {}}, {slots: [{name: 'origin'}]}]) {
    expect(catalogHints(hosts, {...request, ...extra})).not.toContain('www.kayak.com');
  }
});

test.each(['Talleres de nutrición', 'Workshops de nutrição', 'Nutrition workshops'])('local %s', requestText => {
  const request = {intent: 'event_search', requestText, location_needed: true,
    labels: ['events', 'education', 'nutrition']};
  const sites = hosts.map(apiHost => ({apiHost, tools: [] as {name: string}[]}));
  const events = {apiHost: 'www.eventbrite.com', tools: [{name: 'search_events'}]};
  expect(preferReadTools([...sites, events], request, [])[2]).toBe(events);
  expect(preferReadTools([...sites, {...events, tools: []}], request, [])[2]).toBe(sites[2]);
  expect(catalogHints(hosts, {...request, intent: 'recipe_search'})).toEqual(hosts);
});
