import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['mortgage_advisor_search', ['mortgages']],
  ['job_center_search', ['careers']],
  ['employment_center_search', ['careers']],
  ['currency_exchange_search', ['currency-exchange', 'maps']],
  ['energy_audit', ['home-services']],
  ['financial_advisor_search', ['retirement-planning']],
  ['sell_item', ['collectibles', 'used-goods']],
] as const)('adds directory coverage for %s in a named place', (intent, labels) => {
  const request = {intent, labels, resultKind: intent.endsWith('_center_search') || intent === 'currency_exchange_search' ? 'place' : 'generic', location_needed: false, where: {kind: 'place'}};
  const host = 'nominatim.openstreetmap.org';
  const sites = ['a', 'b', 'c'].map(apiHost => ({apiHost, tools: []}));
  const map = {apiHost: host, tools: [{name: 'search_places'}]};
  expect(catalogHints([], request)).toContain(host);
  expect(preferReadTools([...sites, map], request, [])[2]).toEqual(map);
  expect(catalogHints([], {...request, where: null})).not.toContain(host);
});

test.each([
  ['exam_center_search', 'generic', 'education', 'trung tâm thi'],
  ['exam_seat_search', 'place', 'education', 'test centres with seats'],
  ['job_search', 'place', 'careers', 'centro de empleo en Madrid'],
  ['job_search', 'place', 'careers', 'employment centers nearby'],
])('directory for %s with %s results and %s labels (%s)', (intent, resultKind, label, query) => {
  const r = {intent, resultKind, labels: [label], query, location_needed: false, where: {kind: 'place'}};
  const host = 'nominatim.openstreetmap.org';
  expect(catalogHints(['named'], r)).toEqual(['named', host]);
  expect(catalogHints([], {...r, where: null})).not.toContain(host);
  expect(catalogHints([], {...r, intent: 'exam_registration'})).not.toContain(host);
  expect(catalogHints([], {...r, intent: 'job_search', query: 'open vacancies'})).not.toContain(host);
  expect(catalogHints([], {...r, intent: 'exam_seat_search', query: 'online exam'})).not.toContain(host);
});
