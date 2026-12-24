import { preferReadTools } from './routeHosts';

const site = (apiHost: string, name: string) => ({apiHost, tools: [{name}]});

test.each([
  ['physiotherapy_home_visit', 'therapy', 'www.bbb.org', 'suggest_search_terms',
    'prod-mkt-gateway.mindbody.io', 'search_locations', 'BBB'],
  ['clinic_search', 'lab-tests', 'med.stanford.edu', 'search_clinical_trials',
    'photon.komoot.io', 'search_places_near', 'Stanford'],
])('%s keeps a location search within budget', (intent, label, host, tool, target, search, brand) => {
  const request = {intent, labels: ['find-doctors', label], selection: 'all' as const,
    location_needed: true, resultKind: 'place', where: {kind: 'current'}};
  const sites = [site('first', 'search'), site(host, tool), site('third', 'search'), site(target, search)];
  expect(preferReadTools(sites, request, [])).toEqual([sites[0], sites[3], sites[2], sites[1]]);
  expect(preferReadTools(sites, {...request, requestText: brand}, [])).toEqual(sites);
  expect(preferReadTools(sites, {...request, location_needed: false}, [])).toEqual(sites);
  const missing = [...sites.slice(0, 3), site(target, 'get_details')];
  expect(preferReadTools(missing, request, [])).toEqual(missing);
});
