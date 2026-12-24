import {preferReadTools} from './routeHosts';

test('avoid mixed-language coach posts when English guide search is available', () => {
  const request = {language: 'en', intent: 'overnight_coach_travel_tips', labels: ['travel'],
    location_needed: false, resultKind: 'article'};
  const feed = {apiHost: 'gogo.town', tools: [{name: 'list_blog_posts'}]};
  const guide = {apiHost: 'en.wikivoyage.org', tools: [{name: 'search_articles'}]};
  const sites = [feed, guide];
  expect(preferReadTools(sites, request, [])).toEqual([guide]);
  expect(preferReadTools([feed], request, [])).toEqual([feed]);
  expect(preferReadTools(sites, {...request, language: 'th'}, [])).toEqual(sites);
});
