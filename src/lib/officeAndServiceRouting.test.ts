import { catalogHints } from './routeHosts';

test('a named service area does not require device location', () => {
  const hosts = ['nominatim.openstreetmap.org', 'photon.komoot.io', 'www.angi.com'];
  const request = { resultKind: 'place', location_needed: false, labels: ['home-services'],
    where: { kind: 'place', places: [{ name: 'Chicago', role: 'area' }] } };
  expect(catalogHints(hosts, request, 'US').slice(0, 3)).toEqual([...hosts.slice(0, 2), 'www.bbb.org']);
  expect(catalogHints(hosts, request, 'AU')).toEqual(hosts);
  expect(catalogHints(hosts, { ...request, where: null }, 'US')).toEqual(hosts);
});

test('Australian office monitor recommendations keep retail and ratings hints', () => {
  const hosts = ['jbhifi.com.au', 'www.rtings.com'];
  const request = { requestText: 'Best monitors for home office', location_needed: false,
    resultKind: 'product', labels: ['shopping', 'reviews'] };
  expect(catalogHints(hosts, request, 'AU')).toEqual([...hosts, 'www.techradar.com']);
  expect(catalogHints(hosts, { ...request, location_needed: true }, 'AU')).toEqual(hosts);
});
