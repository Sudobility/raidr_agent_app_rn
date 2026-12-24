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

test.each([
  'testing at exam centres', 'Prüfungszentrum', 'centre d’examen', 'centro de examen',
  "sede d'esame", 'centro de provas', 'provcenter', '試験会場', '시험장', '考試中心',
  '考试中心', 'ศูนย์สอบ', 'trung tâm thi', 'екзаменаційні центри', 'экзаменационные центры',
])('supplements exam venue discovery for %s', query => {
  const request = {intent: 'exam_seat_availability', labels: ['education'], resultKind: 'place',
    location_needed: false, where: {kind: 'place'}, query};
  const host = 'nominatim.openstreetmap.org';
  expect(catalogHints(['named'], request)).toEqual(['named', host]);
  expect(catalogHints([], {...request, query: 'online exam'})).not.toContain(host);
  expect(catalogHints([], {...request, where: null})).not.toContain(host);
  expect(catalogHints([], {...request, intent: 'exam_registration'})).not.toContain(host);
});

test('security company directories require an untimed named-area business search', () => {
  const request = {intent: 'home_security_search', selection: 'all', resultKind: 'generic',
    labels: ['business-directory', 'home-security', 'reviews'], where: {kind: 'place'}, location_needed: false};
  const host = 'nominatim.openstreetmap.org';
  expect(catalogHints([], request)).toContain(host);
  expect(catalogHints([], {...request, intent: 'business_search', resultKind: 'place'})).toContain(host);
  for (const change of [{where: null}, {when: {start: 'tomorrow'}}, {intent: 'product_search'},
    {selection: 'single'}, {labels: ['home-security']}]) {
    expect(catalogHints([], {...request, ...change})).not.toContain(host);
  }
});

test('local community classes keep specialists and require the matching city feed', () => {
  const city = (name: string) => ({kind: 'place', places: [{name, role: 'area'}]});
  const r = {intent: 'event_search', selection: 'all', resultKind: 'generic',
    location_needed: false, where: city('New York'), labels: ['community', 'classes', 'education']};
  const host = 'www.eventbrite.com';
  const sites = ['specialist', 'a', 'b', host].map(apiHost => ({apiHost, tools: [{name: 'list_new_york_events'}]}));
  expect(catalogHints(['specialist'], r)).toEqual(['specialist', host]);
  expect(preferReadTools(sites, r, ['specialist'])[2]).toEqual(sites[3]);
  const absent = sites.map(s => ({...s, tools: []}));
  expect(preferReadTools(absent, r, [])).toEqual(absent);
  for (const change of [{where: city('York')}, {where: null}, {when: {text: 'today'}},
    {intent: 'course_registration'}, {labels: [...r.labels, 'online-courses']}]) {
    expect(catalogHints([], {...r, ...change})).not.toContain(host);
  }
});
