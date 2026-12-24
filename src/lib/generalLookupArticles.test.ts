import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['How fast is an average 10K time', 'race_time_lookup', 'running', 'stories.strava.com', 'search_stories'],
  ['How to request medical records from a hospital', 'medical_records_request', 'medical-records', 'healthcentral.com', 'search_articles'],
])('adds searchable guidance for %s', (requestText, intent, label, apiHost, name) => {
  const request = {requestText, intent, labels: [label], language: 'en', resultKind: 'article', location_needed: false};
  const hosts = ['one', 'two', 'three'];
  expect(catalogHints(hosts, request)).toEqual([apiHost, 'one', 'two']);
  const original = {apiHost: 'one', tools: [{name: 'search'}]};
  const source = {apiHost, tools: [{name}]};
  expect(preferReadTools([original, source], request, hosts)[0]).toBe(source);
  expect(preferReadTools([original, {...source, tools: []}], request, hosts)[0]).toBe(original);
  for (const change of [{location_needed: true}, {when: {text: 'today'}}, {requestText: requestText + ' in Chicago'}]) {
    expect(catalogHints(hosts, {...request, ...change})).toEqual(hosts);
  }
});
