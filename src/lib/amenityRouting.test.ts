import {catalogHints, preferReadTools} from './routeHosts';

const site = (apiHost: string, name: string) => ({apiHost, tools: [{name}]});
const places = site('nominatim.openstreetmap.org', 'search_places');
const guide = site('de.wikivoyage.org', 'search_articles');
const rates = site('example.org', 'search_city_hotels');
const hotels = {labels: ['hotels'], resultKind: 'place', when: null, where: {kind: 'place'}};

test.each(['Boutique-Hotels in Berlin mit Frühstück', "Hôtels près de l'aéroport avec navette",
  '근처 반려동물 동반 가능 호텔', 'Hoteles de aeropuerto con servicio de traslado'])(
  'undated property discovery needs both searchable places and a guide (%s)', requestText => {
    const input = {...hotels, requestText};
    const servers = [rates, guide, places];
    expect(preferReadTools(servers, input, [])).toEqual([places, guide]);
    expect(preferReadTools(servers, {...input, when: {start: '2027-01-01'}}, [])).toEqual(servers);
    expect(preferReadTools(servers, {...input, where: null}, [])).toEqual(servers);
    expect(preferReadTools([rates, guide], input, [])).toEqual([rates, guide]);
  });

test.each(['Terminal crociere vicini e costi del parcheggio', '最近的有停車場的火車站'])(
  'keep parking sources alongside place search for %s', requestText => {
    const input = {requestText, resultKind: 'place', location_needed: true, labels: ['parking']};
    const parking = site('example.org', 'list_parking');
    expect(catalogHints([], input)).toEqual([places.apiHost]);
    expect(preferReadTools([parking, places], input, [])).toEqual([places, parking]);
    expect(catalogHints([], {...input, location_needed: false})).toEqual([]);
  });

test.each(['Mejor gestor de contraseñas para familias', 'Melhor gerenciador de senhas para famílias',
  'Miglior gestore di password per famiglie', 'Mejores termostatos inteligentes para ahorrar energía',
  'Melhores termostatos inteligentes para economizar energia'])('require searchable reviews for %s', requestText => {
  const labels = requestText.includes('termostatos') ? ['smart-home', 'product-comparison'] : ['reviews'];
  const input = {labels, requestText, location_needed: false};
  const reviews = site('consumerreports.org', 'list_search');
  const video = site(reviews.apiHost, 'list_video_autocomplete');
  expect(catalogHints([], input)).toEqual(requestText.includes('termostatos') ? [reviews.apiHost] : [reviews.apiHost, 'itunes.apple.com']);
  expect(preferReadTools([rates, reviews], input, [])).toEqual([reviews, rates]);
  expect(preferReadTools([rates, video], input, [])).toEqual([rates, video]);
  expect(catalogHints([], {...input, requestText: requestText + ' en Amazon'})).toEqual([]);
});

test('keeps app search when review search is unavailable', () => {
  const input = {labels: ['reviews'], requestText: 'Miglior gestore di password per famiglie', location_needed: false};
  const apps = site('itunes.apple.com', 'search_apps');
  const music = site(apps.apiHost, 'search_music');
  expect(preferReadTools([rates, apps], input, [])).toEqual([apps, rates]);
  expect(preferReadTools([rates, music], input, [])).toEqual([rates, music]);
  expect(catalogHints(['a','b','c'], {...input, labels: ['product-catalog','reviews'],
    requestText: 'Melhores termostatos inteligentes para economizar energia'}))
    .toEqual(['consumerreports.org','a','b']);
});

test('general driving articles avoid forecast forms while local requests retain forecasts', () => {
  const guide = site('uk.wikivoyage.org', 'search_articles');
  const servers = [site('sinoptik.ua', 'get_weather_forecast'), guide];
  const request = { intent: 'driving_safety', selection: 'single', labels: ['travel-safety', 'weather'],
    location_needed: false, resultKind: 'article' };
  expect(preferReadTools(servers, request, ['sinoptik.ua'])).toEqual([guide]);
  expect(preferReadTools(servers, {...request, where: {kind: 'current'}}, [])).toEqual(servers);
});

test.each(['高雄值得去的最佳 spa 度假村', '到吉隆坡最值得去的水疗度假村'])(
  'discover spa resorts without requesting a room quote (%s)', requestText => {
    const input = {...hotels, requestText, intent: 'resort_search', selection: 'all',
      labels: ['hotels', 'recommendations']};
    const servers = [guide, rates, places];
    expect(preferReadTools(servers, input, [])).toEqual([places, guide]);
    expect(preferReadTools(servers, {...input, when: {start: '2027-01-01'}}, [])).toEqual(servers);
    expect(preferReadTools(servers, {...input, where: null}, [])).toEqual(servers);
  });

test('worldwide library visits use a travel guide before local catalogs', () => {
  const input = {intent: 'library_search', selection: 'all', location_needed: false,
    labels: ['libraries', 'worldwide'], requestText: 'Largest libraries in the world to visit'};
  const travel = site('en.wikivoyage.org', 'search_articles');
  expect(catalogHints([], input)).toEqual([travel.apiHost]);
  expect(preferReadTools([places, travel], input, [])).toEqual([travel, places]);
  expect(catalogHints([], {...input, location_needed: true})).not.toContain(travel.apiHost);
});

test('online lending skips branch maps only with a searchable archive', () => {
  const input = {intent: 'ebook_borrowing', language: 'en', location_needed: false,
    labels: ['digital-lending'], requestText: 'Borrow ebooks and audiobooks for free online'};
  const archive = site('archive.org', 'search_items');
  expect(preferReadTools([archive, places], input, [])).toEqual([archive]);
  expect(preferReadTools([places], input, [])).toEqual([places]);
  expect(preferReadTools([archive, places], {...input, location_needed: true}, [])).toContain(places);
});

test('nearby EV rental discovery keeps booking tools for dated requests', () => {
  const input = {intent: 'car_rental', resultKind: 'place', location_needed: true, when: null,
    labels: ['electric-vehicles'], requestText: 'บริการเช่ารถยนต์ไฟฟ้าใกล้ๆ'};
  const photon = site('photon.komoot.io', 'search_places_near');
  const cars = site('kayak.com', 'get_cars_results_page');
  const servers = [places, photon, cars];
  expect(preferReadTools(servers, input, [])).toEqual([places, photon]);
  expect(preferReadTools(servers, {...input, when: {start: '2027-01-01'}}, [])).toContain(cars);
});

test('best spa resort under hotel search keeps undated discovery', () => {
  const input = {...hotels, requestText: '高雄值得去的最佳 spa 度假村', intent: 'hotel_search',
    selection: 'best', labels: ['hotels', 'recommendations']};
  expect(preferReadTools([rates, guide, places], input, [])).toEqual([places, guide]);
  expect(preferReadTools([rates, guide], input, [])).toEqual([rates, guide]);
});
