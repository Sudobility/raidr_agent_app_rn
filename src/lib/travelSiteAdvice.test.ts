import {catalogHints} from './routeHosts';

const hosts = ['one', 'two', 'three'];
test.each([
  ['car_rental_search', 'Best site to find last minute car rental deals'],
  ['car_rental', '直前のレンタカー特価を探すのに一番いいサイト'],
  ['car_rental_search', '막판 렌터카 특가 찾기 좋은 사이트'],
  ['car_rental', 'Bästa sajten för sista minuten-erbjudanden på hyrbil'],
  ['excursion_booking', 'Cruise excursions worth booking'],
])('%s advice %s', (intent, requestText) => {
  const cruise = intent === 'excursion_booking';
  const labels = cruise ? ['cruises', 'reviews'] : ['car-rental', 'deals'];
  const request = {intent, requestText, labels, location_needed: false, slots: cruise ? [] : [{name: 'deal_type'}]};
  expect(catalogHints(hosts, request)[0]).toBe(cruise ? 'search-api.cruisecritic.net' : 'www.nerdwallet.com');
  for (const extra of [{where: {}}, {when: {}}, {slots: [{name: 'start_date'}]}, {requestText: 'Book now'}]) {
    expect(catalogHints(hosts, {...request, ...extra})).toEqual(hosts);
  }
});
