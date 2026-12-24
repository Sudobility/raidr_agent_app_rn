import {preferReadTools} from './routeHosts';
import {requestLanguage} from './requestLanguage';

test.each([
  ['cinema_showtimes','movie-showtimes','www.majorcineplex.com','get_showtimes','www.thaiticketmajor.com','list_events'],
  ['nail_salon_search','beauty','www.fresha.com','query_graphql','us.booksy.com','list_core_customer_api_my_booksy_galleries'],
])('exclude incompatible categories for %s', (intent,label,apiHost,name,other,tool) => {
  const primary = {apiHost, tools:[{name}]};
  const secondary = {apiHost:other, tools:[{name:tool}]};
  const request = {intent, labels:[label], language:'es', requestText:'Salones en Madrid'};
  expect(preferReadTools([primary,secondary],request,[])).toEqual([primary]);
  expect(preferReadTools([secondary],request,[])).toEqual([secondary]);
  expect(preferReadTools([primary,secondary],{...request,intent:'event_search'},[])).toHaveLength(2);
});

test('German studio compounds require a matching locale', () => {
  const input = {language:'en'};
  expect(requestLanguage(input,'Hot-Yoga-Studios in Berlin','de-DE').language).toBe('de');
  expect(requestLanguage(input,'Hot Yoga Studios in Berlin','de-DE')).toBe(input);
  expect(requestLanguage(input,'Hot-Yoga-Studios in Berlin','en-US')).toBe(input);
});
