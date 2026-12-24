import { catalogHints, preferReadTools } from './routeHosts';

const map = { apiHost: 'photon.komoot.io', tools: [{ name: 'search_places_near' }] };
test('parking software gets app search ahead of maps without changing reservations', () => {
  const request = { intent: 'parking_app_search', labels: ['parking'], location_needed: false };
  const store = { apiHost: 'itunes.apple.com', tools: [{ name: 'search_apps' }] };
  expect(catalogHints([], request)).toEqual([store.apiHost]);
  expect(preferReadTools([map, store], request, [])).toEqual([store, map]);
  expect(catalogHints([], { ...request, intent: 'parking_reservation' })).toEqual([]);
});

test.each(['¿A qué médico debo ir por dolor de espalda?', 'Qual médico devo procurar para dor nas costas?'])(
  'separates specialty guidance from local lookup for %s', requestText => {
    const request = { requestText, location_needed: false, labels: ['medical-specialties', 'find-doctors', 'health-articles'] };
    const article = { apiHost: 'healthcentral.com', tools: [{ name: 'search_articles' }] };
    expect(preferReadTools([map, article], request, [])).toEqual([article]);
    expect(preferReadTools([map], request, [])).toEqual([map]);
    expect(preferReadTools([map, article], { ...request, location_needed: true }, [])).toContain(map);
  });

test.each([
  ['theatre_search', ['theatre-locator']],
] as const)('locates venues for undated %s', (intent, labels) => {
  const request = { intent, labels, location_needed: true, resultKind: 'place' };
  const places = { apiHost: 'nominatim.openstreetmap.org', tools: [{ name: 'search_places' }] };
  expect(catalogHints(['a','b','c'], request)).toEqual([places.apiHost,'a','b']);
  expect(preferReadTools([map, places], request, [])).toEqual([places, map]);
  expect(preferReadTools([map, {...places, tools: []}], request, [])[0]).toBe(map);
  expect(catalogHints([], {...request, when: 'tomorrow'})).toEqual([]);
});

test('symptom guidance without a location can use available article search', () => {
  const request = { intent: 'doctor_search', labels: ['medical-specialties', 'find-doctors'],
    slots: [{name: 'symptom', value: 'back pain'}], location_needed: false, requestText: 'Which doctor should I see for back pain?' };
  const article = { apiHost: 'en.wikipedia.org', tools: [{ name: 'search_articles' }] };
  expect(preferReadTools([map, article], request, [])).toEqual([article]);
  expect(preferReadTools([map, article], {...request, slots: [{name: 'provider'}]}, [])).toContain(map);
});
