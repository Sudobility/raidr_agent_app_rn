import {localStorageIntent, routeHosts} from './routeHosts';

const apiHost = 'nominatim.openstreetmap.org';
const directory = [{apiHost, tools: [{name: 'search_places'}]}];

test('add optician discovery only for unassigned repair places', () => {
  const hints = (hosts: string[], kind = 'place') =>
    routeHosts('eyeglass_repair', hosts, ['eyecare'], kind);
  expect(hints([])).toEqual([apiHost]);
  expect(hints(['shop.example'])).toEqual(['shop.example']);
  expect(hints([], 'article')).toEqual([]);
});

test.each(['eyeglass_repair', 'coworking_trial_search', 'restaurant_search'])('%s uses the permission gate only for local discovery', intent => {
  const input = {intent, resultKind: 'place', labels: ['restaurants', 'business-directory'],
    slots: [{name: 'rating', value: 'Michelin starred'}]};
  expect(localStorageIntent(input, directory)).toMatchObject({location_needed: true, where: {kind: 'current'}});
  expect(localStorageIntent(input, [])).toBe(input);
  const city = {...input, slots: [...input.slots, {name: 'city', value: 'Paris'}]};
  expect(localStorageIntent(city, directory)).toBe(city);
  const article = {...input, resultKind: 'article'};
  expect(localStorageIntent(article, directory)).toBe(article);
});

test.each([['event_type', '宗教婚禮儀式'], ['ceremony_type', '宗教婚礼仪式']])(
  'wedding venue discovery respects location consent for %s', (name, value) => {
    const input = {intent: 'venue_search', resultKind: 'place', labels: ['business-directory'],
      slots: [{name, value}]};
    expect(localStorageIntent(input, directory)).toMatchObject({location_needed: true, where: {kind: 'current'}});
    expect(localStorageIntent(input, [])).toBe(input);
    const destination = {...input, where: {kind: 'named', places: ['Rome']}};
    expect(localStorageIntent(destination, directory)).toBe(destination);
    const concert = {...input, slots: [{name, value: 'concert'}]};
    expect(localStorageIntent(concert, directory)).toBe(concert);
  }
);

test.each(['eyeglass_repair', 'eyewear_repair'])('%s keeps support hints alongside local search', intent => {
  const route = (hosts: string[]) => routeHosts(intent, hosts, ['eyewear', 'customer-support'], 'place');
  expect(route(['support', 'shop'])).toEqual(['support', 'shop', apiHost]);
  expect(route([apiHost])).toEqual([apiHost]);
  expect(route(['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
});

test('Portuguese repair discovery uses the location gate even for generic results', () => {
  const input = {intent: 'eyeglass_repair', resultKind: 'generic', labels: ['eyeglasses', 'eyecare'],
    what: 'encontrar conserto de óculos'};
  const hints = (what: string) => routeHosts(input.intent, [], input.labels, input.resultKind, what);
  expect(hints(input.what)).toEqual([apiHost]);
  expect(hints('como consertar óculos')).toEqual([]);
  expect(localStorageIntent(input, directory)).toMatchObject({location_needed: true});
  expect(localStorageIntent(input, [])).toBe(input);
});

test.each([
  ['service_pricing', 'beauty', ''],
  ['pest_control_cost', 'local-services', ''],
  ['window_replacement_price', 'business-directory', ''],
  ['price_lookup', 'business-directory', 'tattoo price'],
  ['product_search', 'ev-charging', 'home charger installation'],
  ['catering_search', 'business-directory', ''],
  ['tutor_search', 'teacher-directory', ''],
])('%s asks for permission only with directory coverage and no supplied area', (intent, label, what) => {
  const input = {intent, labels: [label, 'education'], resultKind: intent === 'window_replacement_price' ? 'product' : 'place', what};
  expect(localStorageIntent(input, directory)).toMatchObject({location_needed: true, where: {kind: 'current'}});
  expect(localStorageIntent(input, [])).toBe(input);
  const named = {...input, slots: [{name: 'region', value: 'Tokyo'}]};
  expect(localStorageIntent(named, directory)).toBe(named);
});

test('online tutors do not need a device position', () => {
  const input = {intent: 'tutor_search', labels: ['education', 'teacher-directory'], what: 'clases en línea'};
  expect(localStorageIntent(input, directory)).toBe(input);
});

test.each([
  ['venue_search', ['business-directory'], 'event', '宗教婚礼仪式', 'place'],
  ['restaurant_search', ['restaurants'], 'guide', 'Michelin', 'place'],
  ['class_search', ['martial-arts', 'local-services'], 'offer', "cours d'essai gratuits", 'generic'],
  ['therapist_search', ['provider-lookup', 'find-doctors'], 'provider_type', 'psychologue', 'generic'],
] as const)('%s requests consent only with an available directory and no destination', (intent, labels, name, value, resultKind) => {
  const input = {intent, labels, resultKind, slots: [{name, value}]};
  expect(localStorageIntent(input, directory)).toMatchObject({location_needed: true, where: {kind: 'current'}});
  expect(localStorageIntent(input, [])).toBe(input);
  const named = {...input, where: {kind: 'named', places: ['Paris']}};
  expect(localStorageIntent(named, directory)).toBe(named);
  if (resultKind === 'generic') {
    const remote = {...input, what: 'en ligne'};
    expect(localStorageIntent(remote, directory)).toBe(remote);
  }
});

test('boxing trials with fitness labels retain location safeguards', () => {
  const input = {intent: 'class_search', labels: ['fitness', 'events'],
    slots: [{name: 'activity', value: 'boxe'}, {name: 'offer', value: "cours d'essai"}]};
  expect(localStorageIntent(input, directory)).toMatchObject({location_needed: true});
  expect(localStorageIntent(input, [])).toBe(input);
  const online = {...input, what: 'boxe en ligne'};
  expect(localStorageIntent(online, directory)).toBe(online);
});

test.each(['pickup', 'fulfillment'])('local shop discovery with %s needs consent', name => {
  const input = {intent: 'store_search', resultKind: 'place',
    labels: ['store-locations', 'business-directory', 'shopping'],
    slots: [{name, value: 'collect today'}]};
  expect(localStorageIntent(input, directory)).toMatchObject({location_needed: true});
  expect(localStorageIntent(input, [])).toBe(input);
  for (const change of [{where: {kind: 'place'}}, {resultKind: 'product'},
    {labels: ['shopping']}, ...['brand', 'region', 'date', 'site'].map(field =>
      ({slots: [...input.slots, {name: field, value: 'specified'}]}))]) {
    const specific = {...input, ...change};
    expect(localStorageIntent(specific, directory)).toBe(specific);
  }
});

test.each([
  ['car_donation', 'used-cars', ''],
  ['object_appraisal', 'auctions', ''],
  ['membership_pricing', 'sports', 'activity'],
  ['product_search', 'shopping', 'lens_type'],
  ['catering_search', 'business-directory', 'event_type'],
  ['therapist_search', 'provider-lookup', ''],
])('local %s requires an available directory and respects named areas', (intent, label, name) => {
  const input = {intent, labels: [label, 'local-services', 'find-doctors'],
    resultKind: intent === 'catering_search' ? 'generic' : 'place', location_needed: false, slots: name ? [{name, value: 'detail'}] : []};
  expect(localStorageIntent(input, directory)).toMatchObject({location_needed: true});
  expect(localStorageIntent(input, [])).toBe(input);
  for (const other of [{what: 'en ligne'}, {where: {kind: 'place'}}, {slots: [{name: 'city', value: 'Rome'}]}]) {
    const named = {...input, ...other};
    expect(localStorageIntent(named, directory)).toBe(named);
  }
});

test.each([
  [['museum-exhibitions', 'events'], 'search_exhibitions'],
  [['museum-exhibitions', 'events'], 'list_exhibition_items'],
  [['housing', 'rental-listings'], 'suggest_listings'],
] as const)('dated local listings respect explicit areas and consent %j', (labels, name) => {
  const input = {labels, when: {start: '2027-01-01'}, location_needed: false};
  const sites = [{apiHost: 'example.org', tools: [{name}]}];
  expect(localStorageIntent(input, sites)).toMatchObject({location_needed: true, where: {kind: 'current'}});
  expect(localStorageIntent(input, directory)).toBe(input);
  for (const change of [{where: {kind: 'place'}}, {slots: [{name: 'city', value: 'Rome'}]},
    {when: null}, {labels: [...labels, 'virtual']}]) {
    const other = {...input, ...change};
    expect(localStorageIntent(other, sites)).toBe(other);
  }
});
