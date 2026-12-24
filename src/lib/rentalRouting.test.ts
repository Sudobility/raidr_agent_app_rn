import { routeHosts } from './routeHosts';

const labels = ['vacation-rentals', 'pricing', 'articles', 'reviews'];
const vrbo = 'www.vrbo.com';
const guide = 'en.wikivoyage.org';

test.each([[vrbo], [vrbo, 'www.airbnb.fr']])('adds guide search for rental fees alongside %s', (...hosts) => {
  expect(routeHosts(undefined, hosts, labels, 'article')).toEqual([...hosts, guide]);
});

test('keeps booking, existing guide and full provider routes', () => {
  expect(routeHosts(undefined, [vrbo], labels, 'product')).toEqual([vrbo]);
  for (const hosts of [[vrbo, 'fr.wikivoyage.org'], [vrbo, 'a.com', 'b.com']]) {
    expect(routeHosts(undefined, hosts, labels, 'article')).toEqual(hosts);
  }
});
