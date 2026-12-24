import { rankLocalDirectory } from './routeHosts';

test.each([
  ['restaurant_search', 'cruise-with-points.marriott.com'],
  ['meeting_room_rental', 'us-west-2-chat-server.frontapp.com'],
  ['kayak_rental', 'cruises.united.com'],
  ['kayak_rental', 'www.thesportsdb.com'],
  ['storage_rental', 'ant-machine.en.made-in-china.com'],
  ['pest_control', 'tower-api.ankama.com'],
  ['vehicle_storage', 'app.parkmobile.io'],
  ['return_shipping_dropoff', 'price.enuri.com'],
  ['security_company_search', 'moebel.check24.de'],
  ['golf_course_search', 'en.wikipedia.org'],
  ['gym_search', 'www.terabox.app'],
  ['ring_resize', 'server.smartsize.io'],
  ['jewelry_maker_search', 'tianlidiamondtools.en.made-in-china.com'],
  ['custom_jewelry_search', 'biggo.com.tw'],
  ['trail_search', 'www.thesportsdb.com'],
  ['dealer_search', 'r1.trackedweb.net'],
  ['store_locator', 'nt-shenweiwirerope.en.made-in-china.com'],
  ['coworking_search', 'mx.talent.com'],
  ['coworking_subscription', 'de.squarespace.com'],
  ['coworking_plan_search', 'de.squarespace.com'],
])('%s keeps the directory and specialist within budget', (intent, host) => {
  const request = { intent, resultKind: 'place', labels: [], location_needed: false };
  const servers = ['specialist', host, 'nominatim.openstreetmap.org', 'photon.komoot.io']
    .map(apiHost => ({ apiHost, tools: [{ name: 'get_detail' }] }));
  expect(rankLocalDirectory(servers, request)).toEqual(servers);
  servers[3].tools = [{ name: 'search_places_near' }];
  const [specialist, feed, directory, nearby] = servers;
  expect(rankLocalDirectory(servers, request)).toEqual([specialist, nearby, directory, feed]);
  expect(rankLocalDirectory(servers, { ...request, resultKind: 'product' })).toEqual(servers);
  expect(servers[1]).toBe(feed);
});
