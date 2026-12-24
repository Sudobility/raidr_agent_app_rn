import type {
  CallData,
  FormField,
  PrepareResponse,
  SitePlan,
} from '@sudobility/raidr_agent_types';
import {
  buildRunSites,
  restoreProductSearch,
  restorePreparedSearch,
  checkField,
  checkForm,
  initialDraft,
  preparedDraft,
  initialDraftValue,
  isIsoDate,
  isIsoDateTime,
  isRunReady,
  sitesRequiringSignIn,
  sitesToRetryWithSignIn,
  supportedSites,
  unsupportedSites,
} from '../prepare';

function field(overrides: Partial<FormField>): FormField {
  return {
    name: 'keyword',
    label: 'Keyword',
    type: 'text',
    required: false,
    ...overrides,
  };
}

function plan(overrides: Partial<SitePlan>): SitePlan {
  return {
    apiHost: 'api.a',
    title: 'A',
    tools: ['search'],
    login: 'none',
    ...overrides,
  };
}

function call(overrides: Partial<CallData>): CallData {
  return {
    callId: 'c',
    apiHost: 'api.a',
    tool: 'search',
    arguments: {},
    status: 'error',
    ...overrides,
  };
}

const options = [
  { value: 'music', label: 'Music' },
  { value: 'tech', label: 'Tech' },
];

describe('date checks', () => {
  it('accepts real ISO dates only', () => {
    expect(isIsoDate('2026-10-08')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('10/08/2026')).toBe(false);
  });

  it('accepts ISO date-times with optional seconds and zone', () => {
    expect(isIsoDateTime('2026-10-08T19:30')).toBe(true);
    expect(isIsoDateTime('2026-10-08 19:30:00-07:00')).toBe(true);
    expect(isIsoDateTime('2026-10-08T19:30:00.000Z')).toBe(true);
    expect(isIsoDateTime('2026-10-08T25:00')).toBe(false);
    expect(isIsoDateTime('2026-10-08')).toBe(false);
  });
});

describe('initialDraftValue', () => {
  it('prefills from the default, shaped per type', () => {
    expect(initialDraftValue(field({ default: 'jazz' }))).toBe('jazz');
    expect(initialDraftValue(field({ type: 'number', default: 2 }))).toBe('2');
    expect(initialDraftValue(field({ type: 'boolean' }))).toBe(false);
    expect(initialDraftValue(field({ type: 'boolean', default: true }))).toBe(
      true
    );
    expect(
      initialDraftValue(
        field({ type: 'date', default: '2026-10-10T19:00:00-07:00' })
      )
    ).toBe('2026-10-10');
    expect(
      initialDraftValue(field({ type: 'select', options, default: 'nope' }))
    ).toBe('');
    expect(
      initialDraftValue(
        field({ type: 'multiselect', options, default: ['tech', 'x'] })
      )
    ).toEqual(['tech']);
    expect(
      initialDraftValue(field({ type: 'multiselect', default: 'music' }))
    ).toEqual(['music']);
  });

  it('builds a draft for every field', () => {
    expect(
      initialDraft([field({ name: 'a' }), field({ name: 'b', default: 'x' })])
    ).toEqual({ a: '', b: 'x' });
  });
});

describe('checkField', () => {
  it('enforces required', () => {
    expect(checkField(field({ required: true }), '  ')).toEqual({
      error: 'required',
    });
    expect(checkField(field({}), '')).toEqual({});
    expect(
      checkField(field({ type: 'multiselect', required: true }), [])
    ).toEqual({ error: 'required' });
  });

  it('coerces numbers', () => {
    expect(checkField(field({ type: 'number' }), '2.5')).toEqual({
      value: 2.5,
    });
    expect(checkField(field({ type: 'number' }), 'two')).toEqual({
      error: 'number',
    });
  });

  it('validates dates and date-times', () => {
    expect(checkField(field({ type: 'date' }), '2026-10-08')).toEqual({
      value: '2026-10-08',
    });
    expect(checkField(field({ type: 'date' }), 'tomorrow')).toEqual({
      error: 'date',
    });
    expect(checkField(field({ type: 'datetime' }), '2026-10-08 19:30')).toEqual(
      { value: '2026-10-08T19:30' }
    );
    expect(checkField(field({ type: 'datetime' }), '19:30')).toEqual({
      error: 'datetime',
    });
  });

  it('checks options', () => {
    expect(checkField(field({ type: 'select', options }), 'tech')).toEqual({
      value: 'tech',
    });
    expect(checkField(field({ type: 'select', options }), 'x')).toEqual({
      error: 'option',
    });
    expect(
      checkField(field({ type: 'multiselect', options }), ['music'])
    ).toEqual({ value: ['music'] });
  });

  it('always has a boolean value', () => {
    expect(
      checkField(field({ type: 'boolean', required: true }), false)
    ).toEqual({ value: false });
  });
});

describe('checkForm', () => {
  it('collects inputs and errors', () => {
    const fields = [
      field({ name: 'keyword', required: true }),
      field({ name: 'party_size', type: 'number' }),
      field({ name: 'note' }),
    ];
    const ok = checkForm(fields, {
      keyword: 'jazz',
      party_size: '2',
      note: '',
    });
    expect(ok).toEqual({
      inputs: { keyword: 'jazz', party_size: 2 },
      errors: {},
      valid: true,
    });
    const bad = checkForm(fields, { keyword: '', party_size: 'x' });
    expect(bad.valid).toBe(false);
    expect(bad.errors).toEqual({ keyword: 'required', party_size: 'number' });
  });
});

describe('plan readiness', () => {
  const response: PrepareResponse = {
    sites: [
      plan({ apiHost: 'api.a', login: 'required' }),
      plan({ apiHost: 'api.b', login: 'fallback' }),
      plan({ apiHost: 'api.c', unsupported: 'No events here' }),
    ],
    form: [],
  };
  const valid = { inputs: {}, errors: {}, valid: true };

  it('splits supported and unsupported', () => {
    expect(supportedSites(response).map(s => s.apiHost)).toEqual([
      'api.a',
      'api.b',
    ]);
    expect(unsupportedSites(response).map(s => s.apiHost)).toEqual(['api.c']);
    expect(sitesRequiringSignIn(response).map(s => s.apiHost)).toEqual([
      'api.a',
    ]);
  });

  it('needs required sites signed in and a valid form', () => {
    expect(isRunReady(response, valid, new Set())).toBe(false);
    expect(isRunReady(response, valid, new Set(['api.a']))).toBe(true);
    expect(
      isRunReady(
        response,
        { ...valid, valid: false, errors: { a: 'required' } },
        new Set(['api.a'])
      )
    ).toBe(false);
  });

  it('is not ready with no supported site', () => {
    expect(
      isRunReady(
        { sites: [plan({ unsupported: 'no' })], form: [] },
        valid,
        new Set()
      )
    ).toBe(false);
  });
});

describe('buildRunSites', () => {
  it('sends tools, and tokens only to sites that sign in', () => {
    expect(
      buildRunSites(
        [
          plan({ apiHost: 'api.a', login: 'required' }),
          plan({ apiHost: 'api.b', login: 'none', tools: [] }),
          plan({ apiHost: 'api.c', login: 'fallback' }),
        ],
        { 'api.a': 'ta', 'api.b': 'tb', 'api.c': null }
      )
    ).toEqual([
      { apiHost: 'api.a', tools: ['search'], token: 'ta' },
      { apiHost: 'api.b' },
      { apiHost: 'api.c', tools: ['search'] },
    ]);
  });
});

describe('sitesToRetryWithSignIn', () => {
  it('offers API-key tools after an authentication failure', () => {
    const keyed = plan({ apiHost: 'places.googleapis.com', login: 'required', credentialType: 'api_key' });
    expect(sitesToRetryWithSignIn([keyed], [call({ apiHost: keyed.apiHost, httpStatus: 403 })])).toEqual([keyed]);
  });
  const plans = [
    plan({ apiHost: 'api.a', login: 'fallback' }),
    plan({ apiHost: 'api.b', login: 'none' }),
    plan({ apiHost: 'api.c', login: 'fallback' }),
    plan({ apiHost: 'api.d', login: 'fallback' }),
  ];

  it('offers fallback sites whose calls all failed with 401/403', () => {
    const calls = [
      call({ callId: '1', apiHost: 'api.a', httpStatus: 401 }),
      call({ callId: '2', apiHost: 'api.a', httpStatus: 403 }),
      call({ callId: '3', apiHost: 'api.b', httpStatus: 401 }),
      call({ callId: '4', apiHost: 'api.c', httpStatus: 401 }),
      call({ callId: '5', apiHost: 'api.c', status: 'ok', httpStatus: 200 }),
      call({ callId: '6', apiHost: 'api.d', status: 'running' }),
    ];
    expect(sitesToRetryWithSignIn(plans, calls).map(p => p.apiHost)).toEqual([
      'api.a',
    ]);
  });
});

it('prefills only blank required location text with a supplied current position', () => {
  const place = field({ name: 'location', required: true });
  const position = { latitude: 59.33, longitude: 18.07 };
  const draft = initialDraft([place], position);
  expect(checkForm([place], draft).inputs.location).toBe('59.33, 18.07');
  expect(checkForm([place], initialDraft([place])).valid).toBe(false);
  expect(initialDraft([{ ...place, required: false }], position).location).toBe('');
  expect(initialDraft([{ ...place, default: 'Oslo' }], position).location).toBe('Oslo');
  expect(initialDraft([place], { ...position, latitude: 91 }).location).toBe('');
});

test('product search requires same-site route evidence and a supported metadata-only plan', () => {
  const site = plan({ apiHost: 'store', tools: ['list_merchants', 'list_catalog'], login: 'fallback' });
  const response = { form: [], sites: [site] };
  const shopping = { resultKind: 'product', labels: ['shopping'] };
  const route = [{ apiHost: 'store', tools: [{ name: 'search_products' }] }];
  expect(restoreProductSearch(response, shopping, route).sites).toEqual([
    { ...site, tools: ['search_products', 'list_merchants'] },
  ]);
  expect(site.tools).toEqual(['list_merchants', 'list_catalog']);
  expect(restoreProductSearch(response, { ...shopping, resultKind: 'place' }, route)).toEqual(response);
  expect(restoreProductSearch(response, shopping, [{ ...route[0], apiHost: 'other' }])).toEqual(response);
  for (const override of [{ unsupported: 'unavailable' }, { tools: [] }, { tools: ['list_products'] }]) {
    const control = { ...response, sites: [{ ...site, ...override }] };
    expect(restoreProductSearch(control, shopping, route)).toEqual(control);
  }
});

test('electronics shopping retains category lookup and uses the available main feed once', () => {
  const apiHost = 'www.engadget.com';
  const tools = ['get_category_articles', 'list_reviews', 'list_latest_news_articles'];
  const response = { form: [], sites: [plan({ apiHost, tools })] };
  const intent = { resultKind: 'product', labels: ['shopping', 'electronics'] };
  const route = [{ apiHost, tools: [{ name: 'list_latest_articles' }] }];
  const restored = restoreProductSearch(response, intent, route);
  expect(restored.sites[0].tools).toEqual([...tools, 'list_latest_articles']);
  expect(restoreProductSearch(restored, intent, route)).toEqual(restored);
  expect(restoreProductSearch(response, intent, [])).toEqual(response);
  expect(restoreProductSearch(response, { ...intent, labels: ['shopping'] }, route)).toEqual(response);
});

test('workspace lookup remains available alongside separate startup support', () => {
  const apiHost = 'nominatim.openstreetmap.org';
  const workspace = plan({ apiHost, tools: ['search_places'], unsupported: 'No support programs' });
  const nearby = plan({ apiHost: 'photon.komoot.io', tools: ['search_places_near'] });
  const response = { form: [], sites: [workspace, nearby] };
  const route = [{ apiHost, tools: [{ name: 'search_places' }] }];
  const intent = {
    intent: 'coworking_search', resultKind: 'place', labels: ['coworking'], selection: 'all',
    slots: [{ name: 'space_type', value: '共享辦公室' }, { name: 'support_type', value: '創業支援' }],
  };
  expect(restorePreparedSearch(response, intent, route).sites).toEqual([
    plan({ apiHost, tools: ['search_places'] }), nearby,
  ]);
  expect(restorePreparedSearch(response, intent, [])).toEqual(response);
  const trial = { ...intent, slots: [{ name: 'offer', value: 'бесплатные пробные дни' }] };
  expect(restorePreparedSearch(response, trial, route)).toEqual(response);
  const alone = { ...response, sites: [workspace] };
  expect(restorePreparedSearch(alone, intent, route)).toEqual(alone);
});

test('reward comparisons can use Websosanh editorial search only when routed', () => {
  const apiHost = 'websosanh.vn';
  const search = plan({ apiHost, tools: ['search_products'] });
  const response = { form: [], sites: [{ ...search, unsupported: 'Only goods' }] };
  const intent = { intent: 'credit_card_comparison', resultKind: 'product',
    labels: ['credit-cards', 'rewards-programs'] };
  const route = [{ apiHost, tools: [{ name: 'search_products' }] }];
  expect(restorePreparedSearch(response, intent, route).sites).toEqual([search]);
  expect(restorePreparedSearch(response, intent, [])).toEqual(response);
  expect(restorePreparedSearch(response, { ...intent, labels: ['credit-cards'] }, route)).toEqual(response);
});

test('general fashion directories can include a single chain without pickup tools', () => {
  const apiHost = 'api.hm.com';
  const name = 'list_availability_local_targets';
  const store = plan({ apiHost, tools: [name] });
  const response = { form: [], sites: [{ ...store, unsupported: 'Only one chain',
    tools: ['list_availability_local_handlings', name] }] };
  const route = [{ apiHost, tools: [{ name }] }];
  const intent = { intent: 'store_search', resultKind: 'place', selection: 'all',
    labels: ['store-locations', 'fashion', 'clothing'],
    slots: [{ name: 'store_type', value: 'modebutiker' }] };
  expect(restorePreparedSearch(response, intent, route).sites).toEqual([store]);
  expect(restorePreparedSearch(response, intent, [])).toEqual(response);
  const boutique = { ...intent, slots: [{ name: 'category', value: 'clothing boutiques' }] };
  expect(restorePreparedSearch(response, boutique, route)).toEqual(response);
  const passing = { form: [], sites: [store] };
  expect(restorePreparedSearch(passing, intent, route)).toEqual(passing);
});

test('general travel documents can use a routed guide without specifying destination', () => {
  const apiHost = 'ru.wikivoyage.org';
  const route = [{ apiHost, tools: [{ name: 'search_articles' }] }];
  const response: PrepareResponse = {
    sites: [plan({ apiHost, login: 'none', tools: ['search_articles'] })],
    form: [{ name: 'destination', label: 'Destination', type: 'text', required: true }],
  };
  const intent = { intent: 'travel_documents', resultKind: 'generic', selection: 'all',
    labels: ['passports'], slots: [{ name: 'companion', value: 'ребёнок' }] };
  const location = { ...response, form: [{ ...response.form[0], name: 'location' }] };
  const general = { ...intent, location_needed: false, query: 'family travel documents' };
  expect(restorePreparedSearch(location, general, route).form[0].required).toBe(false);
  for (const extra of [{ where: 'Kyiv' }, { when: 'tomorrow' }, { location_needed: true },
    { selection: 'single' }, { query: '' }, { slots: [{ name: 'visa' }] }]) {
    expect(restorePreparedSearch(location, { ...general, ...extra }, route)).toEqual(location);
  }
  expect(restorePreparedSearch(response, intent, route).form[0].required).toBe(false);
  expect(restorePreparedSearch(response, intent, [])).toEqual(response);
  expect(restorePreparedSearch(response, {...intent, slots: [{name: 'visa'}]}, route)).toEqual(response);
});

test('prefills an explicit family event category only when offered and still validates edits', () => {
  const category: FormField = { name: 'category', label: 'Тип події', type: 'select',
    required: true, options: [{ value: 'Family', label: "Сім'я та події" }] };
  const prepare = (value: string, field = category) => restorePreparedSearch(
    { sites: [], form: [field] },
    { intent: 'family_activities_search', labels: ['events'], slots: [{ name: 'category', value }] },
    []
  ).form;
  const form = prepare('сімейні розваги');
  expect(checkForm(form, initialDraft(form)).inputs.category).toBe('Family');
  expect(checkForm(form, { category: '' }).errors.category).toBeTruthy();
  expect(prepare('concerts')).toEqual([category]);
  expect(prepare('family events', { ...category, options: [] })[0].default).toBeUndefined();
  expect(prepare('family events', { ...category, default: 'Concerts' })[0].default).toBe('Concerts');
});

test('Enuri can search Korean rental listings with the rental qualifier', () => {
  const apiHost = 'price.enuri.com';
  const search = plan({ apiHost, tools: ['search_products'] });
  const response = { form: [], sites: [{ ...search, unsupported: 'Sales only' }] };
  const intent = { intent: 'equipment_rental', resultKind: 'product', selection: 'all',
    labels: ['marketplace'], slots: [{ name: 'product', value: '노래방 기계' }] };
  const route = [{ apiHost, tools: [{ name: 'search_products' }] }];
  const restored = restorePreparedSearch(response, intent, route);
  const item = { name: 'item', value: '노래방 기계' };
  expect(restorePreparedSearch(response, { ...intent, slots: [item] }, route)).toEqual(restored);
  expect(restorePreparedSearch(response, { ...intent, slots: [item, ...intent.slots] }, route)).toEqual(response);
  expect(restorePreparedSearch(response, { ...intent, slots: [item, { name: 'date', value: 'today' }] }, route)).toEqual(response);
  expect(restored.sites).toEqual([search]);
  expect(restored.form[0].default).toBe('노래방 기계 대여');
  expect(restorePreparedSearch(response, intent, [])).toEqual(response);
  expect(restorePreparedSearch(response, { ...intent, slots: [] }, route)).toEqual(response);
  expect(restorePreparedSearch(restored, intent, route)).toEqual(restored);
});

test('homework resource searches retain a required editable topic', () => {
  const apiHost = 'th.wikipedia.org';
  const response = { sites: [plan({ apiHost, login: 'none', tools: ['search_articles'] })],
    form: [{ name: 'keyword', label: 'Topic', required: true, type: 'text' as const }] };
  const intent = { intent: 'homework_help', labels: ['homework-help'], resultKind: 'generic', query: 'การบ้านฟรี เด็ก' };
  const route = [{ apiHost, tools: [{ name: 'search_articles' }] }];
  expect(restorePreparedSearch(response, intent, route).form[0]).toMatchObject({required: true, default: intent.query});
  expect(restorePreparedSearch(response, intent, [])).toEqual(response);
});

test('Epicentr parcel listings cannot rule out an available product search', () => {
  const apiHost = 'api.epicentrk.ua';
  const site = plan({apiHost, login: 'none', tools: ['list_c2c_cities', 'list_c2c_points'], unsupported: 'No search'});
  const response = {sites: [site], form: []};
  const intent = {intent: 'product_search', resultKind: 'product', labels: ['shopping'],
    query: 'планетарний міксер', slots: [{name: 'product', value: 'міксер'}]};
  const servers = [{apiHost, tools: [{name: 'search_products'}]}];
  const restored = restorePreparedSearch(response, intent, servers).sites[0];
  expect(restored.tools).toEqual(['search_products']);
  expect(restored.unsupported).toBeUndefined();
  expect(restorePreparedSearch(response, intent, [])).toEqual(response);
  expect(restorePreparedSearch(response, {...intent, slots: []}, servers)).toEqual(response);
});

test('Epicentr product search replaces a vacancy lookup and preserves fallback login', () => {
  const apiHost = 'api.epicentrk.ua';
  const site = plan({apiHost, login: 'fallback', tools: ['search_vacancies'], unsupported: 'No search'});
  const response = {sites: [site], form: []};
  const intent = {intent: 'product_search', resultKind: 'product', labels: ['shopping'],
    query: 'ліжечка для немовлят', slots: [{name: 'product', value: 'ліжечка'}]};
  const servers = [{apiHost, tools: [{name: 'search_products'}]}];
  const restored = restorePreparedSearch(response, intent, servers).sites[0];
  expect(restored.tools).toEqual(['search_products']);
  expect(restored.login).toBe('fallback');
  expect(restored.unsupported).toBeUndefined();
  expect(restorePreparedSearch(response, intent, [])).toEqual(response);
  expect(restorePreparedSearch(response, {...intent, intent: 'job_search'}, servers)).toEqual(response);
});

test('family travel article keyword stays required and editable alongside an optional destination', () => {
  const apiHost = 'uk.wikivoyage.org';
  const route = [{ apiHost, tools: [{ name: 'search_articles' }] }];
  const response: PrepareResponse = {
    sites: [plan({ apiHost, login: 'none', tools: ['search_articles'] })],
    form: [{ name: 'destination', label: 'Destination', type: 'text', required: false },
      { name: 'keyword', label: 'Topic', type: 'text', required: true }],
  };
  const intent = { intent: 'travel_documents', resultKind: 'generic', selection: 'all',
    labels: ['passports'], query: 'документи для подорожі з дитиною', slots: [{ name: 'traveler', value: 'дитина' }] };
  const fields = restorePreparedSearch(response, intent, route).form;
  expect(checkForm(fields, initialDraft(fields)).inputs.keyword).toBe(intent.query);
  expect(checkForm(fields, { keyword: '' }).errors.keyword).toBeTruthy();
  expect(restorePreparedSearch(response, intent, [])).toEqual(response);
});

test('equipment descriptions can support a paddle comparison without shopping constraints', () => {
  const apiHost = 'es.wikipedia.org';
  const search = plan({ apiHost, tools: ['search_articles'], login: 'none' });
  const response = { form: [], sites: [{ ...search, unsupported: 'No prices' }] };
  const intent = { intent: 'product_comparison', resultKind: 'product', labels: ['sports'] };
  const route = [{ apiHost, tools: [{ name: 'search_articles' }] }];
  const request = 'Comparar palas de pádel y de pickleball';
  expect(restorePreparedSearch(response, intent, route, request).sites).toEqual([search]);
  expect(restorePreparedSearch(response, intent, [], request)).toEqual(response);
  expect(restorePreparedSearch(response, intent, route, request + ' por precio')).toEqual(response);
});

test.each([
  ['uk', 'Як вибрати назву і перевірити, чи вона зайнята', 'перевірка доступності назви'],
  ['ru', 'Как выбрать название и проверить, не занято ли оно', 'проверка доступности названия'],
])('name advice uses an editable reference query in %s', (lang, request, query) => {
  const apiHost = lang + '.wikipedia.org';
  const response = {sites: [plan({apiHost, login: 'none', tools: ['search_articles']})],
    form: [{name: 'keyword', label: 'Topic', required: true, type: 'text' as const}]};
  const route = [{apiHost, tools: [{name: 'search_articles'}]}];
  const intent = {intent: 'name_availability_check', labels: ['domain-registration'], slots: [], resultKind: 'generic', query};
  expect(restorePreparedSearch(response, intent, route, request).form[0]).toMatchObject({required: true, default: query});
  expect(restorePreparedSearch(response, intent, route, 'Check Atlas')).toEqual(response);
  const mixed = {...response, sites: [...response.sites, plan({apiHost: 'registrar'})]};
  expect(restorePreparedSearch(mixed, intent, route, request)).toEqual(mixed);
});

test('BigGo pass comparison requires anonymous routed product search and both qualifiers', () => {
  const apiHost = 'biggo.sg';
  const search = plan({ apiHost, tools: ['search_products'], login: 'none' });
  const response = { form: [], sites: [{ ...search, unsupported: 'Only goods' }] };
  const intent = { intent: 'ski_pass_comparison', resultKind: 'product', query: 'ski pass',
    labels: ['tickets', 'price-comparison'], slots: [{name: 'product', value: 'ski pass'},
      {name: 'scope', value: 'multiple ski resorts'}] };
  const route = [{ apiHost, tools: [{ name: 'search_products' }] }];
  const restored = restorePreparedSearch(response, intent, route);
  expect(restored.sites).toEqual([search]);
  expect(restored.form[0]).toMatchObject({name: 'q', default: 'multi-resort ski pass'});
  expect(restorePreparedSearch(response, intent, [])).toEqual(response);
  expect(restorePreparedSearch(response, {...intent, slots: []}, route)).toEqual(response);
  expect(restorePreparedSearch({...response, form: restored.form}, intent, route).sites).toEqual(response.sites);
});

describe('initialDraft date defaults', () => {
  const today = new Date(2026, 11, 31);
  const date = (name: string, over: Partial<FormField> = {}): FormField => ({
    name,
    label: name,
    type: 'date',
    required: true,
    ...over,
  });

  it('opens a required stay tomorrow for one night, across a year end', () => {
    expect(
      initialDraft([date('start_date'), date('end_date')], undefined, today)
    ).toEqual({ start_date: '2027-01-01', end_date: '2027-01-02' });
    expect(
      initialDraft([date('check_in'), date('checkout')], undefined, today)
    ).toEqual({ check_in: '2027-01-01', checkout: '2027-01-02' });
  });

  it('keeps a date the plan filled and ends the day after it', () => {
    expect(
      initialDraft(
        [date('departure_date', { default: '2027-03-10' }), date('return_date')],
        undefined,
        today
      )
    ).toEqual({ departure_date: '2027-03-10', return_date: '2027-03-11' });
  });

  it('leaves optional dates and dates of another meaning empty', () => {
    expect(
      initialDraft(
        [
          date('start_date', { required: false }),
          date('birth_date'),
          date('date'),
        ],
        undefined,
        today
      )
    ).toEqual({ start_date: '', birth_date: '', date: '' });
  });
});

it('proposes editable solo hotel comparison rates only for unspecified parties', () => {
  const intent = { intent: 'hotel_booking', selection: 'all', labels: ['hotels'], slots: [] };
  for (const name of ['adults', 'party_size']) {
    const guest = field({ name, type: 'number', required: true });
    const site = plan({ tools: ['search_hotels_graphql'] });
    const response = { sites: [site], form: [guest] };
    const proposed = restorePreparedSearch(response, intent, []);
    expect(proposed.form[0]).toEqual({ ...guest, default: 1 });
    expect(initialDraft(proposed.form)[name]).toBe('1');
    for (const change of [{ who: { kind: 'party' } }, { slots: [{ name: 'children', value: '2' }] },
      { selection: 'single' }, { intent: 'restaurant_search' }]) {
      expect(restorePreparedSearch(response, { ...intent, ...change }, [])).toBe(response);
    }
    for (const other of [{ ...response, form: [{ ...guest, default: 3 }] },
      { ...response, sites: [plan({ tools: ['search_hotels', 'book_room'] })] }]) {
      expect(restorePreparedSearch(other, intent, [])).toBe(other);
    }
  }
});

it('offers a daily parking quote only for untimed price discovery', () => {
  const intent = { intent: 'parking_search', selection: 'all', labels: ['parking', 'pricing'],
    slots: [{ name: 'parking_type', value: 'airport' }], when: null };
  const form = ['start_date', 'end_date'].map(name => field({ name, required: true, type: 'datetime' }));
  const response = { form, sites: [plan({ tools: ['list_search_transient'] })] };
  const prepared = restorePreparedSearch(response, intent, []);
  const draft = initialDraft(prepared.form);
  expect(checkForm(prepared.form, draft).valid).toBe(true);
  expect(draft.start_date).not.toEqual(draft.end_date);
  expect(checkForm(prepared.form, { ...draft, end_date: '' }).valid).toBe(false);
  for (const change of [{ when: 'tomorrow' }, { selection: 'single' }, { labels: ['parking'] },
    { slots: [{ name: 'duration', value: '3 days' }] }]) {
    expect(restorePreparedSearch(response, { ...intent, ...change }, [])).toBe(response);
  }
  const partial = { ...response, form: [{ ...form[0], default: '2027-01-01T10:00' }, form[1]] };
  expect(restorePreparedSearch(partial, intent, [])).toBe(partial);
});

it('keeps postal inputs editable and required even with GPS permission', () => {
  const position = { latitude: 59, longitude: 18 };
  for (const label of [
    'ZIP code for the forecast', 'Postcode', 'Straße', 'Adresse', 'Código postal',
    'Indirizzo', 'Endereço', 'Adress', '住所', '우편번호', '地址', '郵遞區號',
    'ที่อยู่', 'Địa chỉ', 'Адреса', 'Почтовый индекс',
  ]) {
    const place = field({ name: 'location', label, required: true });
    expect(checkForm([place], initialDraft([place], position)).valid).toBe(false);
    expect(initialDraft([{ ...place, default: '12345' }], position).location).toBe('12345');
  }
});

it('offers a consented current origin only for point-based transit discovery', () => {
  const form = [field({ name: 'origin', required: true }), field({ name: 'destination' })];
  const response = { form, sites: [plan({ tools: ['find_transit_stops'] })] };
  const intent = { intent: 'transport_search', location_needed: true,
    where: { kind: 'current' }, slots: [{ name: 'destination' }] };
  const point = { latitude: 40, longitude: -3 };
  expect(preparedDraft(response, intent, point).origin).toBe('40, -3');
  expect(preparedDraft(response, intent).origin).toBe('');
  for (const change of [{ location_needed: false }, { where: { kind: 'place' } },
    { slots: [{ name: 'origin' }] }, { intent: 'ride_booking' }]) {
    expect(preparedDraft(response, { ...intent, ...change }, point).origin).toBe('');
  }
  expect(preparedDraft({ form, sites: [plan({})] }, intent, point).origin).toBe('');
  expect(preparedDraft({ ...response, form: [{ ...form[0], default: 'Berlin' }, form[1]] },
    intent, point).origin).toBe('Berlin');
  expect(checkForm(form, { origin: '' }).valid).toBe(false);
});

it('aligns untimed rental quote fields without supplying a pickup location', () => {
  const plan: PrepareResponse = {
    sites: [{ apiHost: 'example.org', title: 'Quotes', login: 'none', tools: ['calculate_rental_car_amount'] }],
    form: [
      field({ name: 'start_date', type: 'date', required: true }),
      field({ name: 'start_time', type: 'datetime', required: true }),
      field({ name: 'location', required: true }),
    ],
  };
  const intent = { intent: 'car_rental_comparison', when: null, slots: [{ name: 'duration', value: '일주일' }] };
  const draft = preparedDraft(plan, intent);
  expect(draft.start_time).toBe(draft.start_date + 'T12:00');
  expect(Object.keys(checkForm(plan.form, draft).errors)).toEqual(['location']);
  expect(preparedDraft(plan, { ...intent, when: { text: 'at nine' } }).start_time).toBe('');
  expect(preparedDraft(plan, { ...intent, slots: [{ name: 'pickup_time' }] }).start_time).toBe('');
  plan.sites[0].tools.push('reserve_car');
  expect(preparedDraft(plan, intent).start_time).toBe('');
});

it('suggests two diners only for read-only venue discovery without a party', () => {
  const intent = { intent: 'restaurant_search', resultKind: 'place', selection: 'all',
    labels: ['restaurants'], who: null, slots: [{ name: 'amenity', value: 'accessible' }] };
  const site = plan({ tools: ['search_3_venuesearch'] });
  const party = field({ name: 'party_size', type: 'number', required: true });
  const response = { sites: [site], form: [party] };
  const proposed = restorePreparedSearch(response, intent, []);
  expect(initialDraft(proposed.form).party_size).toBe('2');
  expect(checkForm(proposed.form, { party_size: '' }).errors.party_size).toBe('required');
  for (const change of [{ who: 'family' }, { slots: [{ name: 'guests' }] },
    { selection: 'single' }, { intent: 'restaurant_reservation' }]) {
    expect(restorePreparedSearch(response, { ...intent, ...change }, [])).toBe(response);
  }
  site.tools.push('book_table');
  expect(restorePreparedSearch(response, intent, [])).toBe(response);
});

it('keeps transient parking dates editable for untimed place searches', () => {
  const form = ['start_date', 'end_date'].map(name => field({ name, required: true, type: 'datetime' }));
  const response = { form, sites: [plan({ tools: ['search_transient_zones'] })] };
  for (const intent of ['parking_search', 'cruise_terminal_search']) {
    const input = { intent, selection: 'all', resultKind: 'place', labels: ['parking'], when: null, slots: [] };
    const prepared = restorePreparedSearch(response, input, []);
    expect(checkForm(prepared.form, initialDraft(prepared.form)).valid).toBe(true);
    for (const change of [{ when: 'Friday' }, { slots: [{ name: 'duration' }] },
      { selection: 'single' }, { intent: 'parking_booking' }, { labels: ['cruises'] }]) {
      expect(restorePreparedSearch(response, { ...input, ...change }, [])).toBe(response);
    }
  }
});

it('aligns adult and party estimates for hotel price searches without overriding guests', () => {
  for (const [intent, selection, slot, required] of [
    ['hotel_search', 'all', 'price_level', 'party_size'],
    ['hotel_booking', 'best', 'budget', 'adults'],
  ]) {
    const context = { intent, selection, resultKind: 'place', labels: ['hotels'],
      slots: [{ name: slot, value: 'low' }], who: null };
    const form = ['adults', 'party_size'].map(name =>
      field({ name, type: 'number', required: name === required }));
    const response = { sites: [plan({ tools: ['search_city_hotels'] })], form };
    const proposed = restorePreparedSearch(response, context, []);
    expect(initialDraft(proposed.form)).toEqual({ adults: '1', party_size: '1' });
    expect(checkForm(proposed.form, { adults: '', party_size: '' }).valid).toBe(false);
    for (const change of [{ selection: 'single' }, { who: 'family' },
      { slots: [{ name: 'guests', value: 4 }] }]) {
      expect(restorePreparedSearch(response, { ...context, ...change }, [])).toBe(response);
    }
    const specified = { ...response, form: form.map(f => f.required ? f : { ...f, default: 4 }) };
    expect(restorePreparedSearch(specified, context, [])).toBe(specified);
  }
});

test('hotel spa guide searches can start with keywords alone', () => {
  const apiHost = 'fr.wikivoyage.org';
  const servers = [{apiHost, tools: [{name: 'search_articles'}]}];
  const response: PrepareResponse = {
    sites: [plan({apiHost, login: 'none', tools: ['search_articles']})],
    form: [{name: 'location', label: 'Destination', type: 'text', required: true}],
  };
  const intent = {intent: 'spa_search', language: 'fr', query: 'spa hôtel', resultKind: 'place',
    labels: ['hotels', 'reviews'], selection: 'all', location_needed: false,
    slots: [{name: 'amenity', value: 'spa'}]};
  const text = 'Meilleurs hôtels spa pour un week-end';
  expect(restorePreparedSearch(response, intent, servers, text).form[0].required).toBe(false);
  expect(restorePreparedSearch(response, intent, [], text)).toEqual(response);
  const mixed = {...response, sites: [...response.sites, plan({apiHost: 'www.agoda.com'})]};
  expect(restorePreparedSearch(mixed, intent, servers, text)).toEqual(mixed);
});

it.each('en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' '))('preserves a parking search keyword in %s', language => {
  const dates = ['start_date', 'end_date'].map(name => field({name, required: true, type: 'datetime'}));
  const keyword = field({name: 'keyword', type: 'text', required: false, default: 'terminal'});
  const input = {language, intent: 'cruise_terminal_search', selection: 'all', resultKind: 'place',
    labels: ['parking'], when: null, slots: []};
  const response = {form: [...dates, keyword], sites: [plan({tools: ['search_transient_zones']})]};
  const prepared = restorePreparedSearch(response, input, []);
  expect(prepared.form[2]).toBe(keyword);
  expect(checkForm(prepared.form, initialDraft(prepared.form)).valid).toBe(true);
  for (const change of [{required: true}, {default: ''}, {name: 'duration'}]) {
    const other = {...response, form: [...dates, {...keyword, ...change}]};
    expect(restorePreparedSearch(other, input, [])).toBe(other);
  }
});

test('a fuel-grade alternate cannot block an independent selected hours search', () => {
  const apiHost = 'nominatim.openstreetmap.org';
  const servers = [{apiHost, tools: [{name: 'search_places'}]}];
  const plan: PrepareResponse = {
    sites: [
      {apiHost, title: 'Map', tools: ['search_places'], login: 'none'},
      {apiHost: 'pikk.fr', title: 'Fuel', tools: ['list_fuel_stations'], login: 'none'},
    ],
    form: [{name: 'fuel', type: 'text', label: 'Fuel', required: true}],
  };
  const intent = {resultKind: 'place', location_needed: true,
    labels: ['fuel-stations', 'opening-hours'], query: '24 hour fuel station'};
  for (const language of ['en','de','es','fr','it','ja','ko','pt','ru','sv','th','uk','vi','zh','zh-hant']) {
    expect(restorePreparedSearch(plan, {...intent, language}, servers, '', [apiHost]))
      .toEqual({sites: [plan.sites[0]], form: []});
  }
  expect(restorePreparedSearch(plan, intent, servers, '', [apiHost, 'pikk.fr'])).toBe(plan);
  expect(restorePreparedSearch(plan, intent, [], '', [apiHost])).toBe(plan);
  expect(restorePreparedSearch(plan, {...intent, labels: [...intent.labels, 'fuel-prices']},
    servers, '', [apiHost])).toBe(plan);
});

test('only a standalone collection guide can search without a destination', () => {
  const apiHost = 'fr.wikivoyage.org';
  const site = plan({apiHost, login: 'none', tools: ['search_articles']});
  const response = {sites: [site], form: [
    {name: 'location', label: 'Lieu', type: 'text' as const, required: true},
  ]};
  const intent = {language: 'fr', intent: 'museum_search', resultKind: 'place',
    selection: 'all', labels: ['museums'], location_needed: false,
    query: 'céramiques', slots: [{name: 'collection', value: 'céramiques'}]};
  const route = [{apiHost, tools: [{name: 'search_articles'}]}];
  const prepare = (change = {}, selected = [apiHost]) =>
    restorePreparedSearch(response, {...intent, ...change}, route, '', selected);
  expect(prepare().form[0].required).toBe(false);
  expect(prepare({when: 'demain'})).toEqual(response);
  expect(prepare({where: 'Paris'})).toEqual(response);
  expect(prepare({}, [apiHost, 'example.org'])).toEqual(response);
});

it('suggests an editable ISO market only for unscoped labor indicator searches', () => {
  const apiHost = 'api.worldbank.org';
  const plan: PrepareResponse = {
    sites: [{apiHost, title: 'Indicators', tools: ['economic_indicator'], login: 'none'}],
    form: [{name: 'country', label: 'Market', type: 'text', required: true, description: 'ISO or WLD'}],
  };
  const intent = {labels: ['labor-statistics'], resultKind: 'generic', slots: [], where: null};
  const servers = [{apiHost, tools: [{name: 'economic_indicator'}]}];
  const suggest = (changes = {}, country = 'KZ', tools = servers) =>
    restorePreparedSearch(plan, {...intent, ...changes}, tools, '', [apiHost], country).form[0];
  expect(suggest()).toMatchObject({required: true, default: 'KZ'});
  expect(suggest({where: {kind: 'place'}}).default).toBeUndefined();
  expect(suggest({slots: [{name: 'country', value: 'FR'}]}).default).toBeUndefined();
  expect(suggest({targetCountry: 'FR'}).default).toBeUndefined();
  expect(suggest({}, 'KZ', []).default).toBeUndefined();
  expect(suggest({}, '').default).toBeUndefined();
  expect(suggest({labels: ['retirement']}).default).toBeUndefined();
});

it.each('en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' '))('offers editable nearby parking estimates in %s', language => {
  const input = {language, intent: 'place_search', selection: 'all', resultKind: 'place',
    labels: ['maps', 'parking', 'pricing'], location_needed: true, where: {kind: 'current', places: []},
    when: null, slots: []};
  const response = {form: ['start_date', 'end_date'].map(name => field({name, required: true, type: 'datetime'})),
    sites: [plan({tools: ['search_transient_zones']})]};
  const prepared = restorePreparedSearch(response, input, []);
  expect(prepared.form.every(item => item.required && item.default)).toBe(true);
  expect(checkForm(prepared.form, initialDraft(prepared.form)).valid).toBe(true);
  for (const change of [{selection: 'single'}, {where: null}, {when: {text: 'today'}},
    {slots: [{name: 'duration', value: 'week'}]}, {labels: ['maps', 'parking']}]) {
    expect(restorePreparedSearch(response, {...input, ...change}, [])).toBe(response);
  }
});

it.each('en de fr es it pt sv ja ko zh-hant zh th vi uk ru'.split(' '))('keeps parking rate windows consistent in %s', language => {
  const input = {language, intent: 'cruise_terminal_parking', selection: 'all', resultKind: 'place',
    labels: ['maps', 'parking', 'cruises'], location_needed: true, where: {kind: 'current', places: []},
    when: null, slots: []};
  const response = {form: ['start_date', 'end_date', 'start_time', 'end_time'].map(name =>
    field({name, required: name.endsWith('_date'), type: 'datetime'})),
    sites: [plan({tools: ['search_transient_zones']}), plan({tools: ['list_search_transient']})]};
  const {form} = restorePreparedSearch(response, input, []);
  expect(checkForm(form, initialDraft(form)).valid).toBe(true);
  expect(form.map(item => item.required)).toEqual([true, true, false, false]);
  expect(form.slice(2).map(item => item.default)).toEqual(form.slice(0, 2).map(item => item.default));
  for (const change of [{where: null}, {when: {text: 'today'}}, {slots: [{name: 'duration', value: 'week'}]}]) {
    expect(restorePreparedSearch(response, {...input, ...change}, [])).toBe(response);
  }
  for (const changed of [{...response, form: response.form.slice(0, 3)},
    {...response, sites: [plan({tools: ['search_transient_zones', 'reserve_space']})]},
    {...response, form: response.form.map(item => item.name === 'start_time' ? {...item, default: '2027-01-01T09:00'} : item)}]) {
    expect(restorePreparedSearch(changed, input, [])).toBe(changed);
  }
});

it('suggests an editable local pickup time only for untimed rental estimates', () => {
  const response: PrepareResponse = {
    sites: [{ apiHost: 'example.org', title: 'Quotes', login: 'none', tools: ['calculate_rental_margin'] }],
    form: [
      field({ name: 'start_date', type: 'date', required: true }),
      field({ name: 'start_time', type: 'text', required: true, description: 'HH:MM' }),
      field({ name: 'location', required: true }),
    ],
  };
  for (const text of ['one week', 'eine Woche', 'une semaine', 'una semana', 'una settimana',
    'uma semana', 'en vecka', '一週間', '일주일', '一周', '一週', 'หนึ่งสัปดาห์', 'một tuần', 'тиждень', 'неделя']) {
    const intent = { intent: 'car_rental', when: { text }, slots: [{ name: 'rental_duration', value: text }] };
    const draft = preparedDraft(response, intent);
    expect(draft.start_time).toBe('12:00');
    expect(Object.keys(checkForm(response.form, draft).errors)).toEqual(['location']);
    expect(preparedDraft(response, { ...intent, when: { text, start: '2027-01-02' } }).start_time).toBe('');
    expect(preparedDraft(response, { ...intent, when: { text: '09:00' } }).start_time).toBe('');
    response.sites[0].tools.push('reserve_car');
    expect(preparedDraft(response, intent).start_time).toBe('');
    response.sites[0].tools.pop();
  }
});

test('nearby tutor lookup isolates subject requirements from online alternates', () => {
  const apiHost = 'nominatim.openstreetmap.org';
  const servers = [{apiHost, tools: [{name: 'search_places'}]}];
  const response: PrepareResponse = {
    sites: [
      {apiHost, title: 'Map', tools: ['search_places'], login: 'none'},
      {apiHost: 'api.italki.com', title: 'Teachers', tools: ['list_recommended_teachers'], login: 'none'},
    ],
    form: [{name: 'keyword', type: 'text', label: 'Subject', required: true}],
  };
  const intent = {intent: 'tutor_search', resultKind: 'place', location_needed: true,
    where: {kind: 'current'}, labels: ['tutoring'], query: 'exam tutors'};
  for (const language of ['en','de','es','fr','it','ja','ko','pt','ru','sv','th','uk','vi','zh','zh-hant']) {
    expect(restorePreparedSearch(response, {...intent, language}, servers, '', [apiHost]))
      .toEqual({sites: [response.sites[0]], form: []});
  }
  expect(restorePreparedSearch(response, intent, servers, '', [apiHost, 'api.italki.com'])).toBe(response);
  expect(restorePreparedSearch(response, intent, [], '', [apiHost])).toBe(response);
  for (const change of [{query: ''}, {where: null}, {labels: ['language-learning']}]) {
    expect(restorePreparedSearch(response, {...intent, ...change}, servers, '', [apiHost])).toBe(response);
  }
});

test('shipping quotes require a concrete destination across locales', () => {
  const destination = (value: string, intent = 'shipping_cost_estimate') =>
    preparedDraft({
      sites: [plan({})],
      form: [field({ name: 'destination', required: true, default: value })],
    }, { intent }).destination;
  for (const region of ["overseas", "abroad", "international", "à l'étranger", "étranger", "al extranjero", "extranjero", "all'estero", "estero", "para o exterior", "exterior", "utomlands", "海外", "해외", "ต่างประเทศ", "nước ngoài", "за кордон", "за границу", "ins Ausland", "Ausland"]) {
    expect(destination(region)).toBe('');
  }
  expect(destination('  À L’ÉTRANGER ')).toBe('');
  expect(destination('Melbourne')).toBe('Melbourne');
  expect(destination('Overseas Highway')).toBe('Overseas Highway');
  expect(destination('overseas', 'travel_search')).toBe('overseas');
});

test('conversion shares a single editable source code across provider aliases', () => {
  const intent = { intent: 'currency_conversion', slots: [] };
  const form = [field({ name: 'base', default: 'EUR' }),
    field({ name: 'source_currency', required: true }),
    field({ name: 'to_currency', required: true })];
  const response = { form, sites: [plan({})] };
  expect(preparedDraft(response, intent)).toMatchObject({ source_currency: 'EUR', to_currency: '' });
  expect(preparedDraft(response, { ...intent, intent: 'money_transfer' }).source_currency).toBe('');
  expect(preparedDraft(response, { ...intent, slots: [{ name: 'from_currency', value: 'USD' }] }).source_currency).toBe('');
  form.push(field({ name: 'from_currency', default: 'GBP' }));
  expect(preparedDraft(response, intent).source_currency).toBe('');
});
