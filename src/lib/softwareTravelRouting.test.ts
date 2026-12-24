import { catalogHints, preferReadTools, rankLocalDirectory } from './routeHosts';

const apps = 'itunes.apple.com';
const travel = 'en.wikivoyage.org';
const guide = 'www.nerdwallet.com';

test.each([
  ['software_search', 'Rechnungssoftware', apps],
  ['product_search', 'free novel writing software', apps],
  ['product_comparison', 'ใบแจ้งหนี้ ฟรีแลนซ์', apps],
  ['product_search', 'parental control software tablets', apps],
  ['software_comparison', 'бухгалтерская программа', guide],
  ['accounting_software_search', 'logiciel comptabilité', guide],
  ['scenic_drive_search', 'percorsi panoramici auto', travel],
  ['scenic_route_search', 'rutas panorámicas', travel],
])('%s %s keeps a searchable provider in budget', (intent, query, host) => {
  const request = {intent, query, resultKind: host === travel ? 'article' : 'product',
    labels: host === travel ? ['trips', 'destination-inspiration'] : ['billing', 'freelancing']};
  const hints = catalogHints(['a', 'b', 'c'], request);
  expect(hints).toEqual(['a', 'b', host, 'c']);
  expect(catalogHints(hints, request)).toEqual(hints);
  const servers = ['a', 'b', 'c', host].map(apiHost => ({apiHost, tools: [] as {name:string}[]}));
  expect(rankLocalDirectory(servers, request)).toBe(servers);
  servers[3].tools.push({name: host === apps ? 'search_apps' : 'search_articles'});
  expect(rankLocalDirectory(servers, request).map(s => s.apiHost)).toEqual(hints);
});

test('paper invoices and route directions retain their providers', () => {
  expect(catalogHints([], {intent:'product_search', query:'invoice book', resultKind:'product',
    labels:['billing','freelancing']})).toEqual([]);
  expect(catalogHints([], {intent:'route_planning', labels:['trips','destination-inspiration']})).toEqual([]);
});

test.each([
  ['website_builder', 'website-builder'],
  ['website_builder_search', 'content-management'],
])('%s retains builder details alongside pricing sources', (intent, label) => {
  const request = {intent, labels: [label], resultKind: 'product'};
  const hosts = ['a', 'b', 'c', 'greengeeks.com'];
  expect(catalogHints(hosts, request)).toEqual(['a', 'b', 'greengeeks.com', 'c']);
  const servers = hosts.map(apiHost => ({apiHost, tools: [{name: 'get_pricing_page'}]}));
  expect(rankLocalDirectory(servers, request)).toBe(servers);
  servers[3].tools.push({name: 'get_website_builder_page'});
  expect(rankLocalDirectory(servers, request).map(s => s.apiHost)).toEqual(catalogHints(hosts, request));
  expect(catalogHints(hosts, {...request, intent: 'domain_search'})).toEqual(hosts);
});

test('road trip app discovery avoids location lookups and respects named sites', () => {
  const request = {intent: 'rest_stop_search', labels: ['route-planning'],
    query: 'app viaggi auto soste', location_needed: false};
  const map = {apiHost: 'map', tools: [{name: 'search_places'}]};
  const store = {apiHost: apps, tools: [{name: 'search_apps'}]};
  const servers = [map, store];
  expect(preferReadTools(servers, request, [])).toEqual([store]);
  expect(preferReadTools(servers, request, ['map'])).toBe(servers);
  expect(preferReadTools(servers, {...request, query: 'soste'}, [])).toBe(servers);
  expect(preferReadTools([map], request, [])).toEqual([map]);
});

test('Vietnamese mixer search requires a matching retailer tool to rerank', () => {
  const request = {intent:'product_search', resultKind:'product', location_needed:false,
    labels:['kitchen-appliances'], query:'máy trộn đứng nhào bột bánh mì'};
  const shop = 'dienmaycholon.com';
  const hosts = ['a','b','c'];
  expect(catalogHints(hosts, request, 'VN')).toEqual(['a','b',shop,'c']);
  expect(catalogHints(hosts, request, 'US')).toEqual(hosts);
  const servers = [...hosts,shop].map(apiHost => ({apiHost, tools: [] as {name:string}[]}));
  expect(rankLocalDirectory(servers, request, 'VN')).toBe(servers);
  servers[3].tools.push({name:'autocomplete_products'});
  expect(rankLocalDirectory(servers, request, 'VN')[2].apiHost).toBe(shop);
});

test.each([
  'Ngày nào trong tuần đặt vé máy bay rẻ nhất',
  'В какой день недели билеты на самолёт дешевле всего',
  'Який день тижня найдешевший для купівлі авіаквитків',
])('offers searchable airfare advice for %s', requestText => {
  const request = { requestText, labels: ['flights'], location_needed: false };
  const hosts = ['a', 'b', 'c'];
  expect(catalogHints(hosts, request)).toEqual(['a', 'b', guide, 'c']);
  const sites = [...hosts, guide].map(apiHost => ({ apiHost, tools: [] as {name: string}[] }));
  expect(rankLocalDirectory(sites, request)).toBe(sites);
  sites[3].tools.push({ name: 'search_articles' });
  expect(rankLocalDirectory(sites, request)[2].apiHost).toBe(guide);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, requestText: requestText + ' Hanoi'})).toEqual(hosts);
});

test('generic builder comparisons retain a dedicated page only for undated discovery', () => {
  const hosts = ['a', 'b', 'c'];
  const request = {intent: 'website_builder', resultKind: 'generic', selection: 'best',
    labels: ['website-builder'], location_needed: false};
  for (const requestText of ['Compare site builders', 'Quale costruttore di siti scegliere?']) {
    expect(catalogHints(hosts, {...request, requestText})).toEqual(['a', 'b', 'greengeeks.com', 'c']);
  }
  for (const change of [{when: {}}, {where: {}}, {intent: 'domain_search'}, {selection: 'single'}]) {
    expect(catalogHints(hosts, {...request, ...change})).toEqual(hosts);
  }
});
