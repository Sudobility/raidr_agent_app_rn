import {rankLocalDirectory} from './routeHosts';

const site = (apiHost: string, name: string) => ({apiHost, tools: [{name}]});

test('Korean inventory displaces header history only with priced search available', () => {
  const request = {intent: 'product_search', resultKind: 'product', labels: []};
  const first = [site('a', 'list'), site('b', 'list'), site('apis.11st.co.kr', 'list_search_history_keywords')];
  const catalog = site('price.enuri.com', 'search_products');
  expect(rankLocalDirectory(first, request, 'KR')).toBe(first);
  expect(rankLocalDirectory([...first, catalog], request, 'KR').slice(0, 3)).toEqual([...first.slice(0, 2), catalog]);
});

test('nearby monthly units exclude delivery eligibility but retain real quote tools', () => {
  const request = {intent: 'storage_rental', resultKind: 'place', labels: [], location_needed: true,
    slots: [{name: 'monthly_rates'}]};
  const delivery = site('booking.pods.com', 'check_location_serviceability');
  const nearby = site('photon.komoot.io', 'search_places_near');
  const servers = [delivery, nearby];
  expect(rankLocalDirectory(servers, request)).toEqual([nearby]);
  expect(rankLocalDirectory(servers, {...request, slots: []})).toEqual(servers);
  delivery.tools.push({name: 'get_quote'});
  expect(rankLocalDirectory(servers, request)).toEqual(servers);
});
