import { catalogHints, preferReadTools } from './routeHosts';

const server = (apiHost: string, name: string) => ({ apiHost, tools: [{ name }] });
const feed = server('feed', 'list_entries_page_news');
const article = server('it.wikipedia.org', 'search_articles');

test.each([
  ['warranty_info', 'home-appliances', '保証期間', 'ja'],
  ['interview_preparation', 'careers', 'Frage beantworten', 'de'],
  ['crypto_legality', 'crypto', '持有合法嗎', 'zh-Hant'],
])('retains local search alongside specialist sites for %s', (intent, label, requestText, language) => {
  const request = { intent, labels: [label], requestText, language, location_needed: false, resultKind: 'article' };
  const wiki = server(language.split('-')[0] + '.wikipedia.org', 'search_articles');
  const hosts = ['news', 'video', 'feed'];
  const sites = [server('news', 'search_news'), server('video', 'search_videos'), feed, wiki];
  expect(catalogHints(hosts, request)).toEqual([wiki.apiHost, 'news', 'video']);
  expect(preferReadTools(sites, request, intent === 'crypto_legality' ? hosts : []).slice(0, 3))
    .toEqual([sites[0], sites[1], wiki]);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
});

test('cloud performance guidance excludes forecasts while local requests keep them', () => {
  const request = {intent: 'solar_viability', labels: ['knowledge-base'], language: 'it',
    location_needed: false, resultKind: 'generic', requestText: 'Fotovoltaico con cielo nuvoloso'};
  const sites = [server('weather', 'get_weather_forecast'), article];
  expect(preferReadTools(sites, request, [])).toEqual([article]);
  expect(preferReadTools(sites, {...request, where: 'Roma'}, [])).toEqual(sites);
});

test('generic coin collecting guidance excludes token history only with article search', () => {
  const request = {intent: 'coin_value_check', labels: ['market-data'], location_needed: false,
    resultKind: 'generic', requestText: 'Cómo saber si una moneda tiene valor'};
  const sites = [server('ticker', 'get_coin_history_range'), article];
  expect(preferReadTools(sites, request, [])).toEqual([article]);
  expect(preferReadTools(sites, {...request, labels: ['crypto']}, [])).toEqual(sites);
});

test.each(['solar_viability', 'solar_yield_check'])('weather labels on %s do not require a forecast', intent => {
  const request = {intent, language: 'it', resultKind: 'article',
    labels: ['weather', 'weather-forecast', 'forecasts'], location_needed: false,
    requestText: 'Conviene il fotovoltaico con il cielo nuvoloso?'};
  const sites = [server('api.open-meteo.com', 'get_weather_forecast'), article];
  expect(catalogHints(['api.open-meteo.com'], request).slice(0, 2))
    .toEqual(['it.wikipedia.org', 'en.wikipedia.org']);
  expect(preferReadTools(sites, request, [])).toEqual([article]);
  expect(preferReadTools(sites, {...request, requestText: request.requestText + ' Oggi?'}, [])).toEqual(sites);
});

test('currency classification preserves coin collecting articles and explicit currency lookups', () => {
  const request = {intent: 'currency_value_check', resultKind: 'article', location_needed: false,
    labels: ['articles', 'market-data', 'currency-exchange'], requestText: 'Cómo saber si una moneda tiene valor'};
  const wiki = server('es.wikipedia.org', 'search_articles');
  const sites = [wiki, server('http-api.livecoinwatch.com', 'get_coin_history_range')];
  expect(preferReadTools(sites, request, [])).toEqual([wiki]);
  expect(preferReadTools(sites, {...request, requestText: 'Valor del dólar'}, [])).toEqual(sites);
  expect(preferReadTools(sites, request, [sites[1].apiHost])).toEqual(sites);
});
