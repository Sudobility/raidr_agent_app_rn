import {catalogHints, preferReadTools} from './routeHosts';

test.each([
  ['Calculadora de hipoteca para las cuotas mensuales', 'mortgage-calculator', 'mortgage_calculator'],
  ['Іпотечний калькулятор для щомісячних платежів', 'mortgage-calculator', 'mortgage_calculator'],
  ['Ипотечный калькулятор для ежемесячных платежей', 'mortgage-calculator', 'mortgage_calculator'],
  ['Công cụ tính khoản vay mua nhà trả góp hàng tháng', 'mortgage-calculator', 'mortgage_calculator'],
  ['Retirement calculator to estimate monthly savings needed', 'savings-plan-calculator', 'retirement_savings_calculator'],
  ['Calculadora de aposentadoria para estimar quanto poupar por mês', 'savings-plan-calculator', 'retirement_savings_calculator'],
  ['Günstigste Website-Baukästen für einen kleinen Laden', 'ecommerce', 'website_builder_search'],
])('discovers software for %s', (requestText, label, intent) => {
  const request = {requestText, labels: [label], intent, location_needed: false};
  const hosts = ['first', 'second', 'third'];
  const store = {apiHost: 'itunes.apple.com', tools: [{name: 'search_apps'}]};
  const other = {apiHost: 'first', tools: [{name: 'list'}]};
  expect(catalogHints(hosts, request)).toEqual([store.apiHost, 'first', 'second']);
  expect(preferReadTools([other, store], request, [])[0]).toBe(store);
  expect(preferReadTools([other], request, [])).toEqual([other]);
  expect(catalogHints(hosts, {...request, location_needed: true})).toEqual(hosts);
  if (label !== 'ecommerce') {
    expect(catalogHints(hosts, {...request, requestText: requestText + ' 300000'})).toEqual(hosts);
  }
});
