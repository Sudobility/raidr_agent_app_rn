import { catalogHints, preferReadTools } from './routeHosts';

test.each([
  ['mock_interview', 'Simulacro de entrevista online gratis'],
  ['interview_practice', 'Probe-Vorstellungsgespräch online'],
  ['interview_simulation', "Simulation d'entretien"],
])('includes practice apps and courses for %s', (intent, requestText) => {
  const request = {intent, requestText, labels: ['careers', 'job-search'],
    selection: 'all' as const, location_needed: false};
  expect(catalogHints(['jobs', 'wiki', 'other'], request)).toEqual(['itunes.apple.com', 'www.coursera.org', 'jobs']);
  expect(catalogHints([], {...request, intent: 'job_search'})).toEqual([]);
});

test.each(['Как темперировать шоколад', 'Як темперувати шоколад', 'Cách làm chảy và ổn định sô-cô-la'])
('finds technique recipes for %s', requestText => {
  const request = {intent: 'recipe', labels: ['recipes'], requestText,
    selection: 'single' as const, location_needed: false};
  expect(catalogHints(['a', 'b', 'c'], request)).toEqual(['api.food.com', 'a', 'b']);
  expect(catalogHints([], {...request, requestText: 'шоколад'})).toEqual([]);
});

test('keeps both map sources and respects an explicitly named edition', () => {
  const sites = ['a', 'b', 'en.wikipedia.org', 'th.wikipedia.org'].map(apiHost =>
    ({apiHost, tools: [{name: 'search_articles'}]}));
  const request = {intent: 'trail_search', language: 'th', labels: ['outdoor-recreation'],
    selection: 'all' as const, location_needed: true};
  expect(preferReadTools(sites, request, [])[2]).toBe(sites[3]);
  expect(preferReadTools(sites, request, ['en.wikipedia.org'])).toEqual(sites);
});
