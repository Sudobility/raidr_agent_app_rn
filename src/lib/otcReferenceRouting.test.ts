import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['uk', 'otc_medication_search', 'Безрецептурні засоби від печії'],
  ['ru', 'product_search', 'Безрецептурные средства от изжоги'],
])('condition search in %s can reach article search', (language, intent, requestText) => {
  const request = {language, intent, requestText, labels: ['medication-lookup', 'health'], location_needed: false};
  const apiHost = language + '.wikipedia.org';
  const source = {apiHost, tools: [{name: 'search_articles'}]};
  const pharmacy = {apiHost: 'pharmacy', tools: [{name: 'search_medicine_prices'}]};
  expect(catalogHints(['pharmacy'], request)).toContain(apiHost);
  expect(preferReadTools([pharmacy, source], request, [])[0]).toBe(source);
  expect(preferReadTools([pharmacy, {...source, tools: []}], request, [])[0]).toBe(pharmacy);
  expect(catalogHints(['pharmacy'], {...request, requestText: requestText + ' X'})).not.toContain(apiHost);
  expect(catalogHints(['pharmacy'], {...request, location_needed: true})).not.toContain(apiHost);
});

test.each([
  ['ko', 'medication_interaction', '술과 같이 먹으면 안 되는 약'],
  ['vi', 'medication_search', 'Thuốc không cần kê đơn giảm ợ nóng'],
  ['it', 'medication_disposal', 'Come smaltire in sicurezza i farmaci scaduti'],
])('general medication information in %s avoids location and drug lookups', (language, intent, requestText) => {
  const request = {language, intent, requestText, labels: ['medications', 'health'], location_needed: false};
  const local = {apiHost: language + '.wikipedia.org', tools: [{name: 'search_articles'}]};
  const pharmacy = {apiHost: 'pharmacy', tools: [{name: 'search_drugs'}]};
  const health = {...local, apiHost: 'healthcentral.com'};
  const sites = [pharmacy, health, local];
  expect(preferReadTools(sites, request, ['pharmacy', health.apiHost])).toEqual([local, health]);
  expect(preferReadTools(sites, {...request, location_needed: true}, [])).toEqual(sites);
  expect(preferReadTools(sites, {...request, requestText: requestText + ' X'}, [])).toEqual(sites);
  expect(preferReadTools([pharmacy, health], request, [])).toEqual([pharmacy, health]);
});
