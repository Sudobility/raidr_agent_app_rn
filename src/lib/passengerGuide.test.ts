import {catalogHints, preferReadTools} from './routeHosts';

const host = 'en.wikivoyage.org';
const others = ['tickets', 'fares', 'map'].map(apiHost => ({apiHost, tools: [{name: 'fare'}]}));
test.each([
  ['seat_class_comparison', 'transit', 'First class vs standard class train seats'],
  ['seat_class_comparison', 'transit', 'Ghế tàu hạng nhất so với hạng thường'],
  ['train_seat_class', 'transit', 'Місця першого класу чи звичайного в поїзді'],
  ['bus_amenities', 'travel', 'Do long distance buses have wifi and toilets'],
  ['transport_app_info', 'transport', '¿Funcionan las apps de transporte en el extranjero?'],
  ['transport_app_abroad', 'transport', 'Aplicativos de transporte funcionam no exterior?'],
  ['baggage_policy', 'flights', '腳踏車可以帶上飛機嗎'],
])('generic passenger advice for %s %s %s', (intent, label, requestText) => {
  const request = {intent, labels: [label], requestText, location_needed: true};
  const hosts = others.map(s => s.apiHost);
  expect(catalogHints(hosts, request)).toEqual([host, ...hosts.slice(0, 2)]);
  const guide = {apiHost: host, tools: [{name: 'search_articles'}]};
  expect(preferReadTools([...others, guide], request, [])[0]).toBe(guide);
  expect(preferReadTools([...others, {...guide, tools: []}], request, [])[0]).toBe(others[0]);
  expect(catalogHints(hosts, {...request, requestText: requestText + ' on United'})).toEqual(hosts);
});

test.each([
  '地下鉄の定期券の買い方', '한 달 지하철 정기권 사는 방법',
  'Compare train and coach tickets between Sydney and Melbourne',
  '比較台北到高雄的火車和客運票價', '比较新加坡和吉隆坡之间的火车票和长途汽车票',
  'เปรียบเทียบตั๋วรถไฟกับรถทัวร์ระหว่างกรุงเทพฯกับเชียงใหม่',
])('pass instructions and undated transport comparisons: %s', requestText => {
  const metro = /地下鉄|지하철/.test(requestText);
  const request = {requestText, labels: metro ? ['metro', 'transit'] : ['rail', 'train-tickets'],
    location_needed: metro, where: metro ? null : {kind: 'places'}};
  const hosts = others.map(s => s.apiHost);
  expect(catalogHints(hosts, request)).toEqual([host, ...hosts.slice(0, 2)]);
  const guide = {apiHost: host, tools: [{name: 'search_articles'}]};
  expect(preferReadTools([...others, guide], request, [])[0]).toBe(guide);
  expect(catalogHints(hosts, {...request, when: {text: 'tomorrow'}})).toEqual(hosts);
  expect(catalogHints(hosts, {...request, requestText: 'Book train tickets'})).toEqual(hosts);
});

test.each([
  ['commuter_pass_purchase', '地下鉄の定期券の買い方', ['public-transport', 'transit']],
  ['fare_comparison', '比較台北到高雄的火車和客運票價', ['tickets', 'transit']],
  ['ticket_comparison', '比较新加坡和吉隆坡之间的火车票和长途汽车票', ['rail', 'bus-tickets']],
])('handles alternate transit labels for %s', (intent, requestText, labels) => {
  const request = {intent, requestText, labels, location_needed: intent === 'commuter_pass_purchase', where: {kind: 'places'}};
  expect(catalogHints([], request)).toContain(host);
  expect(catalogHints([], {...request, when: {text: 'tomorrow'}})).not.toContain(host);
});
