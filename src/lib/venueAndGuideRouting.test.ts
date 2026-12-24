import {catalogHints, preferReadTools} from './routeHosts';

const site = (apiHost: string, ...names: string[]) => ({apiHost, tools: names.map(name => ({name}))});
const map = site('map', 'search_places');
const rooms = site('rooms', 'search_city_hotels', 'list_hotel_rates');
const mixed = site('mixed', 'search_hotels', 'search_event_spaces');
const article = site('en.wikipedia.org', 'search_articles');

test('venue searches retain event facilities and explicit hotel searches', () => {
  const q = {intent: 'wedding_venue_search', labels: ['events', 'hotels'], resultKind: 'place',
    requestText: 'Hochzeitslocations in meiner Nähe mit Preisen'};
  const sites = [rooms, map, mixed];
  expect(preferReadTools(sites, q, [])).toEqual([map, mixed]);
  expect(preferReadTools([rooms], q, [])).toEqual([rooms]);
  expect(preferReadTools(sites, {...q, requestText: 'Wedding venue with hotel rooms'}, [])).toEqual(sites);
});

test.each([
  ['uk', 'Як вибрати назву і перевірити, чи вона зайнята'],
  ['ru', 'Как выбрать название и проверить, не занято ли оно'],
  ['en', 'How to pick a name and check if it is taken'],
])('name selection advice in %s preserves specific registrar checks', (language, requestText) => {
  const q = {language, requestText, labels: ['domain-registration'], location_needed: false, intent: 'name_availability_check'};
  const sites = [site('registrar', 'initialize_domain_checks'), article];
  expect(catalogHints([], q)).toContain('en.wikipedia.org');
  expect(preferReadTools(sites, q, [])).toEqual([article]);
  expect(preferReadTools(sites, {...q, requestText: 'Check example.org'}, [])).toEqual(sites);
});

test.each([
  'Windows 免费杀毒软件比较', 'Windows 免費防毒軟體比較', 'Compare free antivirus programs for Windows',
  'เปรียบเทียบโปรแกรมแอนติไวรัสฟรีสำหรับ Windows', 'Лучшие кооперативные настольные игры для игры вместе',
  'Найкращі кооперативні настільні ігри для гри разом',
])('keeps the first two sources for %s', requestText => {
  const labels = /игры|ігри/.test(requestText) ? ['games', 'recommendations'] : ['reviews', 'cybersecurity'];
  const q = {requestText, labels, location_needed: false};
  const sites = [map, mixed, rooms, article];
  expect(catalogHints(['a','b','c'], q).slice(0,3)).toEqual(['a','b',article.apiHost]);
  expect(preferReadTools(sites, q, [])).toEqual([map, mixed, article, rooms]);
  expect(preferReadTools(sites, {...q, requestText: 'Download antivirus'}, [])).toEqual(sites);
});

test('accepts gaming for cooperative tabletop recommendations', () => {
  const q = {requestText: 'Лучшие кооперативные настольные игры для игры вместе',
    labels: ['gaming', 'recommendations'], location_needed: false};
  expect(catalogHints(['a','b','c'], q)).toEqual(['a','b',article.apiHost,'c']);
  expect(preferReadTools([map, mixed, rooms, article], q, [])).toEqual([map, mixed, article, rooms]);
});

test.each([
  ['de', 'Padel- und Pickleball-Schläger im Vergleich'],
  ['es', 'Comparar palas de pádel y de pickleball'],
  ['fr', 'Comparer les raquettes de padel et de pickleball'],
])('keeps retail options alongside %s racket guidance', (language, requestText) => {
  const q = {language, requestText, labels: ['shopping'], location_needed: false};
  const wiki = {...article, apiHost: language + '.wikipedia.org'};
  const sites = [map, mixed, rooms, wiki];
  expect(catalogHints(['a','b','c'], q)).toEqual(['a','b',wiki.apiHost,'c']);
  expect(preferReadTools(sites, q, [])).toEqual([map, mixed, wiki, rooms]);
  expect(preferReadTools(sites, {...q, where: 'Paris'}, [])).toEqual(sites);
  expect(preferReadTools(sites, {...q, requestText: requestText + ' Wilson'}, [])).toEqual(sites);
});
