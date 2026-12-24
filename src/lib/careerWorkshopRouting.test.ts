import { catalogHints, rankLocalDirectory } from './routeHosts';

const hosts = ['jobs', 'articles', 'other'];
const servers = hosts.map(apiHost => ({ apiHost, tools: [{ name: 'search' }] }));

test.each(['resume_workshop_search', 'cv_writing_workshop', 'workshop_search'])(
  '%s can search scheduled workshops', intent => {
    const request = { intent, labels: ['events', 'careers', 'resume-builder'], location_needed: true };
    const apiHost = 'www.eventbrite.com';
    expect(catalogHints([], request)).toContain(apiHost);
    const feed = { apiHost, tools: [{ name: 'search_events' }] };
    expect(rankLocalDirectory([...servers, feed], request).slice(0, 3)).toContain(feed);
    expect(catalogHints([], { ...request, intent: 'job_search' })).not.toContain(apiHost);
  });

test.each(['product_search', 'auto_bidding_tool_search'])('%s recognizes bid software', intent => {
  const request = { intent, labels: ['auctions', 'bidding'], query: 'auction sniping tool', location_needed: false };
  expect(catalogHints(hosts, request)[0]).toBe('itunes.apple.com');
  expect(catalogHints(hosts, { ...request, intent: 'product_search', query: 'auction jewelry' })).toEqual(hosts);
});

test.each([
  ['event_search', ['careers','events'], '就業博覽會'],
  ['class_search', ['community','sports','events'], '太極拳 長者'],
  ['class_search', ['community','sports','events'], 'tai chi classes seniors'],
  ['class_search', ['fitness','events'], 'cours boxe essai gratuit'],
  ['trial_class_booking', ['fitness-classes','sports'], 'Probetraining Boxen kostenlos'],
] as const)('local event search for %s %s', (intent, labels, query) => {
  const request = {intent, labels: [...labels], query, location_needed: true};
  expect(catalogHints([], request)).toContain('www.eventbrite.com');
  expect(catalogHints([], {...request, query: 'scores'})).not.toContain('www.eventbrite.com');
});

test('French trial discovery precedes location inference', () => {
  const request = {intent: 'class_search', labels: ['fitness','events'],
    query: 'cours boxe essai gratuit', location_needed: false};
  expect(catalogHints(['classpass.com'], request)).toContain('www.eventbrite.com');
  expect(catalogHints([], {...request, requestText: 'boxe en ligne'})).not.toContain('www.eventbrite.com');
});
