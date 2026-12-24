import {preferReadTools} from './routeHosts';

test.each(['rest_stop_search', 'rest_stop_restaurant_search'])('%s prefers place search over airport search', intent => {
  const request = {intent, location_needed: true, resultKind: 'place', labels: ['maps']};
  const local = {apiHost: 'local', tools: [{name: 'search_places'}]};
  const trip = {apiHost: 'www.ca.kayak.com', tools: [{name: 'find_nearby_airports'}]};
  const nearby = {apiHost: 'photon.komoot.io', tools: [{name: 'search_places_near'}]};
  const sites = [local, trip, {...local, apiHost: 'other'}, nearby];
  expect(preferReadTools(sites, request, [])).toEqual([local, nearby, sites[2], trip]);
  expect(preferReadTools(sites, {...request, location_needed: false}, [])).toBe(sites);
  trip.tools.push({name: 'search_places'});
  expect(preferReadTools(sites, request, [])).toBe(sites);
});
