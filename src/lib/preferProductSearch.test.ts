import { preferProductSearch } from './routeHosts';

const server = (apiHost: string, ...names: string[]) => ({
  apiHost, tools: names.map(name => ({ name })),
});
const picks = ['first', 'second', 'third'];

test('replace collection maintenance with a suggested product catalog', () => {
  const tools = ['report_bad_sale', 'mark_collection_item_sold'];
  const catalog = server('store', 'search_products');
  const routes = [server('third', ...tools), catalog];
  expect(preferProductSearch(picks, ['store'], routes)).toEqual(['first', 'second', 'store']);
  expect(preferProductSearch(picks, [], routes)).toEqual(picks);
  expect(preferProductSearch(picks, ['store'], [
    server('third', ...tools, 'search_products_autocomplete'), catalog,
  ])).toEqual(picks);
});

test('fare alerts prefer a complete flight search over currency alerts', () => {
  const rate = server('third', 'create_rate_alert');
  const routes = [rate, server('air', 'start_flight_search', 'get_flight_search_results')];
  const labels = ['fare-alerts'];
  expect(preferProductSearch(picks, [], routes, labels)).toEqual(['first', 'second', 'air']);
  expect(preferProductSearch(picks, ['third'], routes, labels)).toEqual(picks);
  expect(preferProductSearch(picks, [], routes)).toEqual(picks);
  expect(preferProductSearch(picks, [], [rate, server('air', 'start_flight_search')], labels)).toEqual(picks);
});

test('food orders prefer suggested grocery search over unnamed deals', () => {
  const grocery = 'gdx-api.costco.com';
  const routes = [server('third', 'search_deals'), server(grocery, 'search_products')];
  const labels = ['food', 'food-delivery'];
  expect(preferProductSearch(picks, [grocery], routes, labels)).toEqual(['first', 'second', grocery]);
  expect(preferProductSearch(picks, [grocery, 'third'], routes, labels)).toEqual(picks);
  expect(preferProductSearch(picks, [grocery], routes, ['food'])).toEqual(picks);
  expect(preferProductSearch(picks, [], routes, labels)).toEqual(picks);
});

test('sports promotions retain retailers and use deal search in place of league data', () => {
  const scores = 'www.thesportsdb.com';
  const selected = ['www.zappos.com', 'www.nike.com', scores];
  const retailers = selected.slice(0, 2);
  const labels = ['sports', 'shopping', 'promotions'];
  const routes = [server('slickdeals.net', 'search_deals')];
  expect(preferProductSearch(selected, retailers, routes, labels)).toEqual([...retailers, 'slickdeals.net']);
  expect(preferProductSearch(selected, selected, routes, labels)).toEqual(selected);
  expect(preferProductSearch(selected, retailers, routes, ['sports', 'shopping'])).toEqual(selected);
  expect(preferProductSearch(selected, retailers, [server('other', 'autocomplete_search')], labels)).toEqual(selected);
  expect(preferProductSearch(selected, retailers, [server(retailers[0], 'search_deals')], labels)).toEqual(selected);
});
