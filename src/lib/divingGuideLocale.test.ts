import {preferGermanDivingGuide} from './routeHosts';

test('keeps other providers and falls back when German search is unavailable', () => {
  const picked = ['en.wikipedia.org', 'de.wikipedia.org', 'courses'];
  const servers = [{apiHost: picked[1], tools: [{name: 'search_articles'}]}];
  const intent = 'diving_certification';
  expect(preferGermanDivingGuide(picked, intent, 'de', servers)).toEqual(picked.slice(1));
  expect(preferGermanDivingGuide(picked, intent, 'en', servers)).toEqual(picked);
  expect(preferGermanDivingGuide(picked, 'course_search', 'de', servers)).toEqual(picked);
  expect(preferGermanDivingGuide(picked, intent, 'de', [])).toEqual(picked);
  expect(preferGermanDivingGuide([picked[0]], intent, 'de', servers)).toEqual([picked[0]]);
});
