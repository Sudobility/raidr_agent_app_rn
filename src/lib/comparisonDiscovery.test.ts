import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['Compare ticket sites for fees', ['tickets', 'price-comparison'], 'www.nerdwallet.com'],
  ['Comparar sites de ingressos pelas taxas', ['tickets', 'price-comparison'], 'www.nerdwallet.com'],
  ['Ranking of top business schools worldwide', ['rankings', 'university'], 'en.wikipedia.org'],
] as const)('offers article search for %s', (requestText, labels, apiHost) => {
  const request = {requestText, labels, location_needed: false};
  const original = ['example.org'];
  expect(catalogHints(original, request)[0]).toBe(apiHost);
  const other = {apiHost: original[0], tools: [{name: 'list'}]};
  const source = {apiHost, tools: [{name: 'search_articles'}]};
  expect(preferReadTools([other, source], request, [])[0]).toBe(source);
  expect(preferReadTools([other, {...other, apiHost}], request, [])[0]).toBe(other);
  expect(catalogHints(original, {...request, where: 'Paris'})).toEqual(original);
  expect(catalogHints(original, {...request, when: 'today'})).toEqual(original);
});
