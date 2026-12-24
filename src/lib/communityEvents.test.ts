import {preferReadTools} from './routeHosts';

const wiki = 'en.wikipedia.org';
const feed = 'api.luma.com';
const labels = ['community', 'events', 'education'];
const servers = ['local', wiki, 'tickets', feed].map(apiHost => ({
  apiHost, tools: [{name: apiHost === feed ? 'get_discover_page' : 'search_articles'}],
}));

test.each(['event_search', 'class_search', 'workshop_search'])('city listings for %s', intent => {
  const request = {intent, labels};
  const ranked = preferReadTools(servers, request, [feed]);
  expect(ranked.map(s => s.apiHost)).toEqual(['local', feed, 'tickets', wiki]);
  expect(preferReadTools(ranked, request, [feed])).toBe(ranked);
  expect(preferReadTools(servers, request, [wiki, feed])).toBe(servers);
  expect(preferReadTools(servers, request, [])).toBe(servers);
  expect(preferReadTools(servers, {...request, labels: ['education']}, [feed])).toBe(servers);
  const missing = [...servers.slice(0, 3), {apiHost: feed, tools: []}];
  expect(preferReadTools(missing, request, [feed])).toBe(missing);
});
