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
