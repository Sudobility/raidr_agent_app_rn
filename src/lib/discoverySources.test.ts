import { catalogHints, rankLocalDirectory } from './routeHosts';

const hosts = ['first', 'second', 'third'];
const request = {
  intent: 'pet_adoption', labels: ['pet-adoption', 'shelters'],
  where: {kind: 'place'}, requestText: 'Where to adopt a rescued bird in San Francisco',
};

test('named city shelter discovery needs a searchable directory', () => {
  const apiHost = 'nominatim.openstreetmap.org';
  expect(catalogHints([], request)).toEqual([apiHost]);
  const servers = hosts.map(apiHost => ({apiHost, tools: [{name: 'metadata'}]}));
  const unavailable = [...servers, {apiHost, tools: []}];
  expect(rankLocalDirectory(unavailable, request)).toEqual(unavailable);
  const ranked = rankLocalDirectory([...servers, {apiHost, tools: [{name: 'search_places'}]}], request);
  expect(ranked.slice(0, 3).map(s => s.apiHost)).toEqual(['first', 'second', apiHost]);
  expect(catalogHints([], {...request, where: undefined})).toEqual([]);
});

test('breach instructions preserve lookup tools and exclude actual addresses', () => {
  const advice = {labels: ['breach-monitoring', 'email-security'], resultKind: 'generic',
    location_needed: false, requestText: '내 이메일이 해킹 유출됐는지 확인하는 방법'};
  expect(catalogHints(hosts.slice(0, 2), advice)).toEqual(['first', 'second', 'en.wikipedia.org']);
  const article = {...advice, resultKind: 'article'};
  expect(catalogHints([], article)).toEqual(['en.wikipedia.org']);
  expect(catalogHints([], {...article, requestText: 'How to tell if my email was in a data breach'}))
    .toEqual(['en.wikipedia.org']);
  expect(catalogHints([], {...article, requestText: 'Check me@example.org'})).toEqual([]);
  expect(catalogHints([], {...advice, requestText: 'Check me@example.org'})).toEqual([]);
});

test('rafting destinations keep the requested language and exclude bookings', () => {
  const trip = {labels: ['destination-inspiration', 'outdoor-recreation'], language: 'uk',
    requestText: 'Рафтинг на гірських річках наступного місяця'};
  expect(catalogHints([], trip)).toEqual(['uk.wikivoyage.org']);
  expect(catalogHints([], {...trip, requestText: 'Забронювати ' + trip.requestText})).toEqual([]);
});

test('cruise prevention guidance keeps health search alongside motion sickness articles', () => {
  const guidance = { language: 'en', intent: 'seasickness_prevention', labels: ['health', 'cruises'],
    resultKind: 'article', requestText: 'How to avoid seasickness on a cruise', location_needed: false };
  const sites = ['healthcentral.com', 'www.cruisecritic.com'];
  expect(catalogHints(sites, guidance)).toEqual(['en.wikipedia.org', ...sites]);
  expect(catalogHints(sites, {...guidance, resultKind: 'product'})).toEqual(sites);
  expect(catalogHints(sites, {...guidance, location_needed: true})).toEqual(sites);
});
