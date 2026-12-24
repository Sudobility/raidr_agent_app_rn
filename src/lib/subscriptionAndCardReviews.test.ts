import {catalogHints, preferReadTools} from './routeHosts';

const cases = [
  {language: 'en', selection: 'best', labels: ['meal-kits', 'reviews', 'subscriptions'],
    requestText: 'Compare the best meal kit subscriptions', host: 'consumerreports.org', tool: 'list_search'},
  {language: 'vi', intent: 'credit_card_comparison', labels: ['credit-cards', 'travel'],
    requestText: 'Thẻ du lịch tốt nhất không tính phí giao dịch nước ngoài', host: 'thanhnien.vn', tool: 'search_articles'},
];

for (const {host, tool, ...intent} of cases) {
  test(`only rank searchable comparisons on ${host}`, () => {
    const request = {...intent, location_needed: false};
    const hosts = ['one', 'two', 'three'];
    const servers = [...hosts, host].map(apiHost => ({apiHost, tools: [{name: 'list_latest'}]}));
    expect(catalogHints(hosts, request)).toEqual([host, 'one', 'two']);
    expect(preferReadTools(servers, request, [])).toEqual(servers);
    servers[3].tools[0].name = tool;
    expect(preferReadTools(servers, request, [])[0].apiHost).toBe(host);
    expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
    expect(catalogHints(hosts, {...request, requestText: 'Meal kits for beginners'})).toEqual(hosts);
  });
}
