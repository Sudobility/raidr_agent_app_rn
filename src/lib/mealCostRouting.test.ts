import { rankLocalDirectory } from './routeHosts';

it('keeps editorial search in the shortlist for meal cost comparisons', () => {
  const request = { intent: 'price_comparison', resultKind: 'article', labels: ['meal-kits', 'groceries'] };
  const sites = ['www.budgetbytes.com', 'biggo.com', 'slickdeals.net', 'consumerreports.org']
    .map((apiHost, i) => ({ apiHost, tools: [{ name: ['calculate_recipe_values', 'search_products', 'search_deals', 'list_search'][i] }] }));
  expect(rankLocalDirectory(sites, request, 'US')).toEqual([sites[3], sites[1], sites[2], sites[0]]);
  expect(rankLocalDirectory(sites, request, 'CA')).toBe(sites);
  expect(rankLocalDirectory(sites, { ...request, resultKind: 'product' }, 'US')).toBe(sites);
  sites[3].tools = [];
  expect(rankLocalDirectory(sites, request, 'US')).toBe(sites);
});
