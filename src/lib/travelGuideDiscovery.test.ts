import { preferReadTools } from './routeHosts';

const sites = (language: string, host: string) => [
  { apiHost: host, tools: [] },
  { apiHost: language + '.wikivoyage.org', tools: [{ name: 'search_articles' }] },
];

test('undated recommendations keep searchable guides without requesting quotes', () => {
  for (const [language, requestText, intent] of [
    ['sv', 'Husdjursvänliga hotell i Göteborg', 'hotel_search'],
    ['ja', '大阪のペット可ホテル', 'hotel_search'],
    ['sv', 'Bästa golfresorterna att besöka i Göteborg', 'golf_resort_search'],
  ]) {
    const request = { language, requestText, intent, labels: ['pet-care', 'recommendations'], resultKind: 'place', where: {} };
    const servers = sites(language, 'www.agoda.com');
    expect(preferReadTools(servers, request, [])).toEqual(servers.slice(1));
    expect(preferReadTools(servers, { ...request, when: 'tomorrow' }, [])).toEqual(servers);
    expect(preferReadTools(servers.slice(0, 1), request, [])).toEqual(servers.slice(0, 1));
  }
});

test('pilgrimage planning preserves destination-specific and named searches', () => {
  const servers = sites('en', 'www.alltrails.com');
  const request = { intent: 'pilgrimage_planning', labels: [], resultKind: 'article', language: 'en',
    location_needed: false, requestText: 'Pilgrimage routes and how to plan them' };
  expect(preferReadTools(servers, request, [])).toEqual(servers.slice(1));
  expect(preferReadTools(servers, { ...request, where: {} }, [])).toEqual(servers);
  expect(preferReadTools(servers, { ...request, requestText: 'AllTrails pilgrimage routes' }, [])).toEqual(servers);
});
