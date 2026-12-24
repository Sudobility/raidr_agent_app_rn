import {catalogHints, rankLocalDirectory} from './routeHosts';

const hosts = ['a', 'b', 'c'];
const store = 'itunes.apple.com';
const base = {location_needed: false, labels: ['vpn', 'online-privacy', 'reviews']};

test.each([
  'Best VPN for streaming and privacy',
  'Mejor VPN para streaming y privacidad',
  'Melhor VPN para streaming e privacidade',
  'Miglior VPN per streaming e privacy',
  '适合平板电脑的最佳家长控制软件',
])('includes searchable software for %s', requestText => {
  const request = {...base, requestText, labels: requestText.includes('平板')
    ? ['parental-controls', 'reviews'] : base.labels};
  const ranked = ['a', 'b', store, 'c'];
  expect(catalogHints(hosts, request)).toEqual(ranked);
  const sites = [...hosts, store].map(apiHost => ({apiHost, tools: [{name:'lookup'}]}));
  expect(rankLocalDirectory(sites, request)).toEqual(sites);
  sites[3].tools[0].name = 'search_apps';
  expect(rankLocalDirectory(sites, request).map(s => s.apiHost)).toEqual(ranked);
});

test('keeps platform constraints and plan pricing intact', () => {
  expect(catalogHints(hosts, {...base, requestText:'Cheapest VPN with a one year plan'})).toEqual(hosts);
  expect(catalogHints(hosts, {...base, labels:['reviews','parental-controls'],
    requestText:'安卓平板的家长控制软件'})).toEqual(hosts);
});
