import {preferReadTools} from './routeHosts';

const fare = {apiHost: 'api.raidr.dev', tools:
  ['find_local_transit', 'find_transit_agencies', 'get_transit_fares'].map(name => ({name}))};
const operator = {apiHost: 'operator.example', tools: []};
const reference = {apiHost: 'reference.example', tools: []};
const servers = [operator, reference, fare];
const request = {intent: 'bus_pass_purchase', labels: ['public-transport'], location_needed: true,
  where: {kind: 'current'}, selection: 'all', slots: [{name: 'pass_duration', value: 'monthly'}]};

test.each('en es it pt sv ja ko zh-hant zh th vi uk ru de fr'.split(' '))('local agency fares in %s', language => {
  expect(preferReadTools(servers, {...request, language}, [operator.apiHost])).toEqual([operator, fare, reference]);
  expect(preferReadTools(servers, {...request, language, intent: 'transit_pass_search', selection: 'best',
    slots: [{name: 'discount', value: 'student'}]}, [])[0]).toBe(fare);
});
test('retain explicit choices, location, dated journeys and tool requirements', () => {
  for (const change of [{when: {start: 'tomorrow'}}, {where: {kind: 'place'}}, {location_needed: false},
    {intent: 'bus_ticket_search'}, {slots: [{name: 'origin'}]}, {selection: 'single'}]) {
    expect(preferReadTools(servers, {...request, ...change}, [])).toEqual(servers);
  }
  expect(preferReadTools(servers, request, servers.map(s => s.apiHost))).toEqual(servers);
  for (const tool of fare.tools) {
    const incomplete = [reference, {...fare, tools: fare.tools.filter(t => t !== tool)}];
    expect(preferReadTools(incomplete, request, [])).toEqual(incomplete);
  }
});

test.each('en es it pt sv ja ko zh-hant zh th vi uk ru de fr'.split(' '))('local transit alternates in %s', language => {
  const journey = {apiHost: 'www.rome2rio.com', tools: [{name: 'list_1_landingpages_a2b'}]};
  const pass = {apiHost: 'www.omio.com', tools: [{name: 'get_omio_pass_info'}]};
  const local = {...fare, tools: [...fare.tools, ...['find_transit_stops', 'list_transit_routes',
    'get_transit_departures'].map(name => ({name}))]};
  const candidates = [local, operator, journey, pass];
  for (const lookup of [
    {...request, language, intent: 'transit_fare_search', selection: 'single', labels: ['transit', 'fares'],
      slots: [{name: 'ticket_type'}], requestText: 'Cost of a local weekly ticket'},
    {...request, language, intent: 'transit_search', labels: ['transit', 'transit-schedules', 'stops'],
      when: {start: 'midnight'}, slots: [{name: 'bus_type'}], requestText: 'Nearby late buses'},
  ]) {
    expect(preferReadTools(candidates, lookup, [])).toEqual([local, operator]);
    for (const change of [{slots: [{name: 'destination'}]}, {where: {kind: 'place'}},
      {requestText: 'Omio'}, {requestText: 'Rome2Rio'}, {location_needed: false}]) {
      expect(preferReadTools(candidates, {...lookup, ...change}, [])).toEqual(candidates);
    }
    expect(preferReadTools([operator, journey], lookup, [])).toEqual([operator, journey]);
  }
});
