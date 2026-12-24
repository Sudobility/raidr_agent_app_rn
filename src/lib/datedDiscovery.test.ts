import { catalogHints, rankLocalDirectory } from './routeHosts';

const hosts = ['one', 'two', 'three'];
const dated = { when: {text: 'this weekend'}, where: {kind: 'place'} };

test.each([
  ['event_search', ['events', 'track-and-field']],
  ['event_search', ['events', 'pet-adoption']],
  ['vaccination_clinic_search', ['pet-care']],
] as const)('dated discovery for %s', (intent, labels) => {
  const request = {intent, labels, ...dated};
  const apiHost = 'www.eventbrite.com';
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['one', 'two', apiHost]);
  expect(catalogHints(hosts, {...request, when: null})).toEqual(hosts);
  const servers = [...hosts, apiHost].map(apiHost => ({apiHost, tools: [{name: 'search_events'}]}));
  expect(rankLocalDirectory(servers, request)[2].apiHost).toBe(apiHost);
  expect(rankLocalDirectory(servers.slice(0, 3), request)).toEqual(servers.slice(0, 3));
});

test('scenic rail guides leave dated journeys alone', () => {
  const request = {language: 'fr', intent: 'train_trip_search', resultKind: 'generic',
    labels: ['rail'], requestText: 'Beaux trajets en train à faire'};
  expect(catalogHints(hosts, request)[2]).toBe('fr.wikivoyage.org');
  expect(catalogHints(hosts, {...request, ...dated})).toEqual(hosts);
});

test('family tree comparison includes profiles while retaining two hints', () => {
  const request = {intent: 'compare_family_tree_sites', resultKind: 'generic',
    labels: ['family-trees', 'pricing'], location_needed: false};
  expect(catalogHints(hosts, request).slice(0, 3)).toEqual(['one', 'two', 'en.wikipedia.org']);
  expect(catalogHints(hosts, {...request, labels: ['family-trees']})).toEqual(hosts);
});
