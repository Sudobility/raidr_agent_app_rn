import {routeHosts} from './routeHosts';

test.each(['product_search', 'product_comparison'])('German keyword search for %s', intent => {
  const hosts = ['www.amazon.de', 'www.idealo.de', 'www.otto.de'];
  const route = (sites: string[]) => routeHosts(intent, sites, ['shopping'], 'product');
  expect(route(hosts)).toEqual([...hosts.slice(0, 2), 'www.testberichte.de']);
  expect(route(hosts.slice(1))).toEqual(hosts.slice(1));
  expect(route(hosts.slice().reverse())).toEqual(hosts.slice().reverse());
  expect(routeHosts(intent, hosts, ['shopping'], 'article')).toEqual(hosts);
});

test.each(['it', 'pt-BR', 'es', 'en'])('party articles in %s', lang => {
  const hosts = ['www.amazon.it'];
  const article = lang.slice(0, 2) + '.wikipedia.org';
  const route = (sites: string[]) => routeHosts('party_ideas', sites, [], 'article', null, lang);
  expect(route(hosts)).toEqual([...hosts, article]);
  expect(route([article])).toEqual([article]);
  expect(route(['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
  expect(routeHosts('event_planning', [], ['invitations'], 'article', null, lang)).toEqual([article]);
  expect(routeHosts('event_planning', [], ['events'], 'event', null, lang)).toEqual([]);
});
