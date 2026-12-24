import {rankLocalDirectory} from './routeHosts';

test.each([
  ['list_components_desktop_sign_in_popup', 'list_components_desktop_login_connect_popup'],
  ['exchange_rates', 'exchange_rate_history'],
  ['list_brand_gallery_event_entries', 'list_entries_page_ppf_sale'],
])('local directory replaces only unusable tools including %s', (one, two) => {
  const request = {resultKind: 'place', where: {kind: 'place'}, labels: ['store-locations', 'currency-exchange']};
  const host = (apiHost: string, ...names: string[]) => ({apiHost, tools: names.map(name => ({name}))});
  const a = host('a', 'search_stores');
  const b = host('b', 'list_branches');
  const hint = host('hint', one, two);
  const map = host('nominatim.openstreetmap.org', 'search_places');
  const sites = [a, hint, b, map];
  expect(rankLocalDirectory(sites, request)).toEqual([a, map, b, hint]);
  expect(rankLocalDirectory(sites, {...request, resultKind: 'product'})).toBe(sites);
  expect(rankLocalDirectory(sites, {...request, where: null})).toBe(sites);
  expect(rankLocalDirectory([a, hint, b], request)).toEqual([a, hint, b]);
  hint.tools.push({name: 'find_branch'});
  expect(rankLocalDirectory(sites, request)).toBe(sites);
});
