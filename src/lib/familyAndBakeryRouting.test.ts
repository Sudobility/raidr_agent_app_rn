import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['de', 'Beste Brettspiele für den Familienabend', 'ecommerce'],
  ['fr', 'Meilleures chaînes de boulangeries pour les viennoiseries dans le monde', 'business-directory'],
  ['es', 'Mejores juegos de mesa para la noche en familia', 'ecommerce'],
])('retains providers alongside %s comparison articles', (language, requestText, label) => {
  const request = {language, requestText, location_needed: false, labels: [label, 'reviews', 'recommendations']};
  const hosts = ['a', 'b', 'c'];
  const article = language + '.wikipedia.org';
  expect(catalogHints(hosts, request)).toEqual(['a', 'b', article, 'c']);
  const servers = [...hosts, article].map(apiHost => ({apiHost, tools: [{name: 'search_articles'}]}));
  expect(preferReadTools(servers, request, []).map(s => s.apiHost)).toEqual(['a', 'b', article, 'c']);
  expect(catalogHints(hosts, {...request, where: 'Paris'})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
});

test('worldwide bakery reviews can be labelled as ratings', () => {
  const request = {language: 'de', intent: 'bakery_search', location_needed: false,
    requestText: 'Beste Bäckereiketten für Gebäck weltweit',
    labels: ['bakery', 'business-directory', 'ratings', 'reviews', 'worldwide', 'shopping']};
  expect(catalogHints([], request)).toContain('de.wikipedia.org');
  expect(catalogHints([], {...request, location_needed: true})).not.toContain('de.wikipedia.org');
});
