import { scenarioCity } from './e2e-city';
import locales from '../e2e/scenarios-10000/locales.json';

const labels: Record<string, string> = {
  en: 'City or area', de: 'Stadt', es: 'Ciudad', fr: 'Ville', it: 'Città',
  pt: 'Cidade', sv: 'Stad', uk: 'Місто', ru: 'Город', th: 'เมือง',
  ko: '도시', ja: '都市', zh: '城市', 'zh-hant': '城市', vi: 'Thành phố',
};

test.each(locales)('city and flight origin in $lang $city', l => {
  const field = { name: 'location', type: 'text' as const, required: true, label: labels[l.lang] };
  const intent = { intent: 'hotel_search', slots: [], where: null };
  const where = { kind: 'place', places: [{ role: 'destination', name: 'Elsewhere' }] };
  expect(scenarioCity(l, intent, field)).toBe(l.cityLocal);
  expect(scenarioCity(l, { ...intent, where }, field)).toBeUndefined();
  expect(scenarioCity(l, intent, { ...field, label: 'Postal code' })).toBeUndefined();
  expect(scenarioCity(l, { ...intent, intent: 'shipping' }, field)).toBeUndefined();
  expect(scenarioCity(l, { intent: 'flight_search', slots: [], where },
    { ...field, name: 'origin' })).toBe(l.cityLocal);
  expect(scenarioCity(l, { intent: 'flight_search', slots: [{ name: 'origin' }], where },
    { ...field, name: 'origin' })).toBeUndefined();
});

test('keeps worldwide searches and unknown coordinates open', () => {
  const l = locales[0];
  const field = { name: 'location', type: 'text' as const, required: true, label: 'City' };
  const intent = { intent: 'library_search', slots: [] };
  expect(scenarioCity(l, { ...intent, labels: ['worldwide'] }, field)).toBeUndefined();
  expect(scenarioCity(undefined, intent, field)).toBeUndefined();
});

test.each(locales)('intercity fare departure in $lang $city', l => {
  const field = { name: 'origin', type: 'text' as const, required: true, label: labels[l.lang] };
  const where = { kind: 'place', places: [{ role: 'destination', name: 'Elsewhere' }] };
  for (const intent of ['fare_comparison', 'transport_price_comparison']) {
    const fare = { intent, slots: [], labels: ['train-tickets'], where };
    expect(scenarioCity(l, fare, field)).toBe(l.cityLocal);
    expect(scenarioCity(l, { ...fare, labels: ['bus-tickets'] }, field)).toBe(l.cityLocal);
    expect(scenarioCity(l, { ...fare, labels: ['taxi'] }, field)).toBeUndefined();
    expect(scenarioCity(l, { ...fare, slots: [{ name: 'origin' }] }, field)).toBeUndefined();
    expect(scenarioCity(l, { ...fare, where: null }, field)).toBeUndefined();
    expect(scenarioCity(l, { ...fare, where: { ...where, places: [{ role: 'destination', name: l.cityLocal }] } }, field)).toBeUndefined();
    expect(scenarioCity(l, fare, { ...field, name: 'destination' })).toBeUndefined();
  }
});

test.each(locales)('local event city select in $lang $city', l => {
  const intent = { intent: 'ticket_search', labels: ['events'], slots: [], where: null };
  const option = { label: l.cityLocal, value: 'local-id' };
  const field = { name: 'city', type: 'select' as const, required: true,
    label: labels[l.lang], options: [option] };
  expect(scenarioCity(l, intent, field)).toBe('local-id');
  expect(scenarioCity(l, intent, { ...field, options: [option, option] })).toBeUndefined();
  expect(scenarioCity(l, intent, { ...field, default: 'other' })).toBeUndefined();
  expect(scenarioCity(l, { ...intent, where: { kind: 'place' } }, field)).toBeUndefined();
  expect(scenarioCity(l, { ...intent, labels: ['shipping'] }, field)).toBeUndefined();
});

const addresses: Record<string, string> = {
  en: 'Property address', de: 'Adresse des Hauses', es: 'Dirección', fr: 'Adresse du service',
  it: 'Indirizzo', pt: 'Endereço', sv: 'Din adress', uk: 'Адреса об’єкта', ru: 'Адрес объекта',
  th: 'ที่อยู่', ko: '주소', ja: '住所', zh: '地址', 'zh-hant': '地址', vi: 'Địa chỉ',
};

test.each(locales)('city in address instructions in $lang $city', l => {
  const intent = { intent: 'renovation_cost_estimate', slots: [], where: null };
  const field = { name: 'location', type: 'text' as const, required: true,
    label: addresses[l.lang], description: labels[l.lang] };
  expect(scenarioCity(l, intent, field)).toBeUndefined();
  expect(scenarioCity(l, intent, { ...field, label: 'Ville ou adresse' })).toBe(l.cityLocal);
});

test.each(['สถานที่ที่ต้องการพัก', '请输入想去的城市、地区或地点'])('local stay area %s', label => {
  const l = locales[0];
  const field = { name: 'location', type: 'text' as const, required: true, label };
  const intent = { intent: 'accommodation_search', slots: [] };
  expect(scenarioCity(l, intent, field)).toBe(l.cityLocal);
  expect(scenarioCity(l, { ...intent, where: { kind: 'place' } }, field)).toBeUndefined();
  expect(scenarioCity(l, { ...intent, intent: 'visa_requirements' }, field)).toBeUndefined();
});
