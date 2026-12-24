import {historyRange} from './historyRange';

test.each([
  ['过去一年的汇率走势', 'exchange_rate_history', '2026-12-23', '2025-12-23'],
  ['過去一年的匯率走勢', 'exchange_rate_trend', '2024-02-29T14:30:40+08:00', '2023-02-28T14:30:40+08:00'],
])('repairs collapsed history for %s', (request, intent, start, expected) => {
  const input = {intent, slots: [], when: {start, end: start, text: request.slice(0, 4)}};
  const result = historyRange(input, request);
  expect(result).toEqual({...input, when: {...input.when, start: expected}});
  expect(historyRange(result, request)).toBe(result);
  expect(historyRange(input, '今天的汇率走势')).toBe(input);
});

test.each([
  'the past year', 'letzten 12 Monate', 'dernière année', 'último año', 'ultimo anno',
  'último ano', 'senaste året', '過去1年間', '지난 1년간', '过去一年', '過去一年',
  'ย้อนหลังหนึ่งปี', 'năm qua', 'останній рік', 'последний год',
])('recognizes rolling duration %s only for collapsed FX history', text => {
  const when = {text, start: '2026-12-23', end: '2026-12-23'};
  const input = {intent: 'exchange_rate_history', when};
  const query = 'EUR/USD ' + text;
  expect(historyRange(input, query).when.start).toBe('2025-12-23');
  expect(historyRange(input, query + ' 2023')).toBe(input);
  expect(historyRange({...input, intent: 'currency_conversion'}, query).when).toBe(when);
  expect(historyRange(input, 'today')).toBe(input);
});
