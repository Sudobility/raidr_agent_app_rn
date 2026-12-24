import { catalogHints, preferReadTools, rankLocalDirectory } from './routeHosts';

const request = { intent: 'podcast_search', resultKind: 'media', labels: ['video-streaming'] };
const store = 'itunes.apple.com';
const hints = ['podcasts.apple.com', 'everest.castbox.fm', 'music.amazon.com'];

test('includes show discovery even with generic streaming labels', () => {
  expect(catalogHints(hints, request)).toEqual([...hints.slice(0, 2), store, hints[2]]);
  expect(catalogHints([store], request)).toEqual([store]);
  for (const intent of ['library_search', 'podcast_hosting_comparison', 'music_search']) {
    expect(catalogHints(hints, { ...request, intent })).toEqual(hints);
  }
});

test('only reserves a Prepare slot when show search is available', () => {
  const sites = hints.map(apiHost => ({ apiHost, tools: [] }));
  const search = { apiHost: store, tools: [{ name: 'search_podcasts' }] };
  expect(rankLocalDirectory([...sites, search], request)).toEqual([...sites.slice(0, 2), search, sites[2]]);
  const apps = [...sites, { apiHost: store, tools: [{ name: 'search_apps' }] }];
  expect(rankLocalDirectory(apps, request)).toEqual(apps);
});

test('hosting comparisons retain a guide alongside app and platform searches', () => {
  const comparison = { intent: 'podcast_hosting_comparison', location_needed: false,
    labels: ['podcast-hosting', 'pricing', 'reviews'] };
  const hosts = ['riverside.com', store, 'www.theverge.com'];
  const guide = 'www.acast.com';
  expect(catalogHints(hosts, comparison)).toEqual([...hosts.slice(0, 2), guide, hosts[2]]);
  expect(catalogHints(hosts, { ...comparison, location_needed: true })).toEqual(hosts);
  expect(catalogHints(hosts, { ...comparison, intent: 'podcast_search' })).toEqual(hosts);
  const sites = hosts.map(apiHost => ({ apiHost, tools: [] }));
  const blogs = { apiHost: guide, tools: [{ name: 'list_blog_posts_en' }] };
  expect(preferReadTools([...sites, blogs], comparison, hosts)).toEqual([...sites.slice(0, 2), blogs, sites[2]]);
  const unavailable = [...sites, { ...blogs, tools: [] }];
  expect(preferReadTools(unavailable, comparison, hosts)).toEqual(unavailable);
});
