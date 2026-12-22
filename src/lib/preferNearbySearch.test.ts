import { preferNearbySearch } from './routeHosts';

const photon = 'photon.komoot.io';
const servers = [{ apiHost: photon, tools: [{ name: 'search_places_near' }] }];
const labels = ['store-locations', 'beauty-products'];

test.each(['api.gap.com', 'www.ikea.com', 'server.smartsize.io'])('nearby cosmetics search skips unnamed %s', host => {
  const picks = ['nominatim.openstreetmap.org', host, 'shop.example'];
  expect(preferNearbySearch(picks, [], servers, labels)).toEqual([picks[0], photon, picks[2]]);
  expect(preferNearbySearch(picks, [host], servers, labels)).toEqual(picks);
  expect(preferNearbySearch(picks, [], [], labels)).toEqual(picks);
  expect(preferNearbySearch(picks, [], servers, ['shopping'])).toEqual(picks);
});

test.each(['austin.eater.com', 'rinse.api.kustomerapp.com', 'careers.ssense.com'])(
  'beauty appointments replace unrelated %s only when unnamed', host => {
    const picks = ['nominatim.openstreetmap.org', 'provider.example', host];
    const service = ['local-services', 'appointments', 'beauty-services'];
    expect(preferNearbySearch(picks, [], servers, service)).toEqual([...picks.slice(0, 2), photon]);
    expect(preferNearbySearch(picks, [host], servers, service)).toEqual(picks);
    expect(preferNearbySearch(picks, [], servers, labels)).toEqual(picks);
  }
);

test('preserves London and Tokyo cosmetics store selections', () => {
  for (const picks of [
    ['nominatim.openstreetmap.org', photon, 'www.sallybeauty.com'],
    ['nominatim.openstreetmap.org', 'biggo.jp', 'api.wowma.net'],
  ]) expect(preferNearbySearch(picks, [], servers, labels)).toEqual(picks);
});
