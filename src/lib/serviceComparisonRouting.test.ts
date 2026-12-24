import {catalogHints} from './routeHosts';

test.each([
  ['delivery_fee_comparison', 'food-delivery', 'So sánh phí của các ứng dụng giao đồ ăn'],
  ['fee_comparison', 'food-delivery', 'So sánh phí của các ứng dụng giao đồ ăn'],
  ['transport_comparison', 'car-rental', 'Thuê xe so với gọi xe công nghệ cho chuyến đi một tuần'],
  ['product_search', 'product-catalog', 'Miglior padella antiaderente sicura da usare'],
])('article coverage for %s', (intent, label, requestText) => {
  const hosts = ['a', 'b', 'c'];
  const italian = intent === 'product_search';
  const request = {
    intent, requestText, location_needed: false, language: italian ? 'it' : 'vi',
    labels: [label, italian ? 'reviews' : 'price-comparison'],
    when: intent === 'transport_comparison' ? {text: 'chuyến đi một tuần'} : null,
  };
  expect(catalogHints(hosts, request)).toEqual([italian ? 'www.corriere.it' : 'thanhnien.vn', 'a', 'b']);
  for (const extra of [{where: {}}, {when: {text: 'tomorrow'}}, {requestText: 'Book now'}]) {
    expect(catalogHints(hosts, {...request, ...extra})).toEqual(hosts);
  }
});
