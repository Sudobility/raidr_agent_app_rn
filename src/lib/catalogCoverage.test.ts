import {catalogHints, preferReadTools, routeHosts} from './routeHosts';

test('cosmetics shopping keeps real searches and replaces only navigation and order tools', () => {
  const site = (apiHost: string, ...names: string[]) => ({apiHost, tools: names.map(name => ({name}))});
  const menu = site('menu', 'get_main_menu', 'get_prime_flyout');
  const search = site('store', 'get_order', 'search_products');
  const orders = site('orders', 'get_order', 'list_batches');
  const shop = site('www.beautefrancaise.fr', 'query_storefront_graphql');
  const skin = site('www.mirai-skin.com', 'run_storefront_graphql');
  const servers = [menu, search, orders, shop, skin];
  const request = {intent: 'product_search', resultKind: 'product', language: 'fr',
    labels: ['beauty', 'shopping'], selection: 'all', location_needed: false};
  expect(preferReadTools(servers, request, [])).toEqual([shop, search, skin, menu, orders]);
  for (const change of [{selection: 'specific'}, {language: 'de'}, {location_needed: true}]) {
    expect(preferReadTools(servers, {...request, ...change}, [])).toEqual(servers);
  }
  expect(preferReadTools([menu, search, orders, site(shop.apiHost, 'get_cart')], request, [])[0]).toBe(menu);
});

test('course recall preserves the first two hints and avoids duplicate catalogs', () => {
  const hosts = ['api-evg.enap.gov.br', 'edx', 'www.udemy.com', 'www.coursera.org'];
  const hints = (intent: string) => routeHosts(intent, hosts, ['online-courses'], 'generic');
  expect(hints('course_search')).toEqual([hosts[0], hosts[1], hosts[3], hosts[2]]);
  expect(hints('course_enrollment')).toEqual(hosts);
});

test.each([
  ['course_search', ['creative-writing', 'online-courses'], 'zh', '创意写作课程', 'www.coursera.org', 'search_catalog'],
  ['pest_prevention', ['pet-care'], 'es', 'prevenir pulgas', 'es.wikipedia.org', 'search_articles'],
  ['pest_prevention_advice', ['pet-care'], 'de', 'Flohbefall', 'de.wikipedia.org', 'search_articles'],
  ...['programmi di montaggio video per principianti', 'programas de edição de vídeo para iniciantes',
    'programas de edición de vídeo para principiantes', 'applis de sauvegarde de photos'].map(text =>
    ['recommendations', ['reviews', 'product-catalog'], '', text, 'itunes.apple.com', 'search_apps']),
] as [string, string[], string, string, string, string][])('recalls %s with %s in %s', (intent, labels, language, requestText, apiHost, name) => {
  const request = {intent, labels, language, requestText, location_needed: false, selection: 'all', resultKind: 'article'};
  const other = {apiHost: 'en.wikipedia.org', tools: [{name: 'search_articles'}]};
  const source = {apiHost, tools: [{name}]};
  const hints = ['a', 'b', 'c', apiHost];
  expect(catalogHints(hints, request)).toEqual([apiHost, 'a', 'b']);
  expect(preferReadTools([other, source], request, [])).toEqual(name === 'search_articles' ? [source] : [source, other]);
  expect(preferReadTools([other, source], request, [other.apiHost])).toEqual([source, other]);
  expect(preferReadTools([other, {...source, tools: []}], request, [])[0]).toBe(other);
  expect(catalogHints(hints, {...request, selection: 'specific'})).toEqual(hints);
});

test('topic-first online courses fill a spare catalog hint without replacing a specialist', () => {
  const hosts = ['www.udemy.com', 'www.skillshare.com'];
  const labels = ['dog-training', 'online-courses', 'courses', 'education'];
  const hints = (sites: string[], tags = labels) =>
    routeHosts('dog_training_course', sites, tags, 'product');
  expect(hints(hosts)).toEqual([...hosts, 'www.coursera.org']);
  const specialist = [...hosts, 'specialist.example'];
  expect(hints(specialist)).toEqual(specialist);
  expect(hints(hosts, ['sports', 'education', 'online-courses'])).toEqual(hosts);
});
