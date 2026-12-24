import { preferReadTools } from './routeHosts';

const league = 'www.thesportsdb.com';
const feed = 'api.luma.com';
const sites = [
  { apiHost: 'map', tools: [] },
  { apiHost: league, tools: [{ name: 'list_upcoming_league_events' }] },
  { apiHost: 'events', tools: [] },
  { apiHost: feed, tools: [{ name: 'get_discover_page' }] },
];
const request = { intent: 'event_search', location_needed: true, labels: ['events', 'community', 'sports'] };

test('routes local participation to available city events within budget', () => {
  expect(preferReadTools(sites, request, [feed]).map(s => s.apiHost))
    .toEqual(['map', feed, 'events', league]);
  expect(sites[1].apiHost).toBe(league);
});

test('preserves league queries, named providers and routes without discovery', () => {
  for (const named of [[], [league, feed]]) {
    expect(preferReadTools(sites, request, named)).toEqual(sites);
  }
  for (const patch of [{ location_needed: false }, { intent: 'sports_schedule' },
    { labels: [...request.labels, 'sports-schedules'] }]) {
    expect(preferReadTools(sites, { ...request, ...patch }, [feed])).toEqual(sites);
  }
  const unavailable = [...sites.slice(0, 3), { apiHost: feed, tools: [] }];
  expect(preferReadTools(unavailable, request, [feed])).toEqual(unavailable);
});

test.each(['Outdoor Yoga Sonnenaufgang Berlin', '서울 요가'])('routes yoga events for %s', query => {
  const host = 'www.eventbrite.com';
  const routed = [...sites.slice(0, 3), { apiHost: host, tools: [{ name: 'search_events' }] }];
  const yoga = { ...request, location_needed: false, labels: ['events', 'sports'], query };
  expect(preferReadTools(routed, yoga, [host])[1].apiHost).toBe(host);
  expect(preferReadTools(routed, yoga, [host, league])).toEqual(routed);
  expect(preferReadTools(routed, { ...yoga, query: 'Berlin football' }, [host])).toEqual(routed);
});

test('keeps course providers and replaces unnamed fixtures for sports instruction', () => {
  const wiki = { apiHost: 'en.wikipedia.org', tools: [{ name: 'search_articles' }] };
  const candidates = [sites[0], sites[2], sites[1], wiki];
  const lesson = { ...request, labels: ['sports', 'education'], location_needed: false,
    requestText: 'How to learn to ice skate as an adult' };
  expect(preferReadTools(candidates, lesson, []).slice(0, 3)).toEqual([sites[0], sites[2], wiki]);
  expect(preferReadTools(candidates, lesson, [league])).toEqual(candidates);
  expect(preferReadTools(candidates, { ...lesson, requestText: 'Summer sports programs' }, [])).toEqual(candidates);
});
