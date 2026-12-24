import {catalogHints, rankLocalDirectory} from './routeHosts';

const host = 'www.bbb.org';
const directory = {apiHost: host, tools: [{name: 'suggest_search_terms'}]};
const others = ['a','b','c','d','e'].map(apiHost => ({apiHost, tools: []}));

test.each([
  ['storage_rental', ['storage'], 'item'],
  ['service_search', ['services'], 'service'],
  ['store_search', ['stores','second-hand'], 'category'],
] as const)('local business lookup for %s', (intent, labels, name) => {
  const request = {intent, labels: ['business-directory', ...labels], resultKind: 'place',
    selection: 'all', location_needed: true, where: {kind: 'current'}, slots: [{name}]};
  for (const market of ['US','CA']) {
    for (const language of ['en','fr','de','es','it','pt','sv','ja','ko','zh','zh-hant','ru','uk','vi','th']) {
      expect(catalogHints([], {...request, language}, market, 5)).toContain(host);
      expect(catalogHints([], {...request, language, location_needed: false,
        where: {kind: 'place', places: [{role: 'area', name: 'Toronto'}]}}, market, 5)).toContain(host);
    }
  }
  expect(rankLocalDirectory([...others, directory], request, 'US').slice(0,5)).toContain(directory);
  const missing = [...others, {...directory, tools: [{name: 'suggest_locations'}]}];
  expect(rankLocalDirectory(missing, request, 'US')).toEqual(missing);
  expect(catalogHints([], request, 'GB', 5)).not.toContain(host);
  for (const change of [{intent: 'purchase'}, {when: 'today'}, {where: null}, {selection: 'single'},
    {slots: [{name: 'brand'}]}, {labels: ['business-directory']}]) {
    expect(catalogHints([], {...request, ...change}, 'US', 5)).not.toContain(host);
  }
});
