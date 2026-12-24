import { preferReadTools, catalogHints, localStorageIntent } from './routeHosts';

const places = { apiHost: 'nominatim.openstreetmap.org', tools: [{ name: 'search_places' }] };
const catalog = { apiHost: 'www.imoving.com', tools: [{ name: 'list_storage_types' }] };

test.each(['storage', 'storage-rental'])('local %s uses the location gate for place search', label => {
  const intent = { location_needed: false, labels: [label, 'moving-services', 'local-services'] };
  expect(localStorageIntent(intent, [catalog, places]).location_needed).toBe(true);
  expect(localStorageIntent(intent, [catalog])).toBe(intent);
  expect(localStorageIntent(intent, [catalog, catalog, catalog, places])).toBe(intent);
  expect(intent.location_needed).toBe(false);
});

test('shopping and general moving advice keep the original location decision', () => {
  for (const labels of [['shopping', 'product-catalog'], ['moving-services', 'storage']]) {
    const intent = { labels, location_needed: false };
    expect(localStorageIntent(intent, [places])).toBe(intent);
  }
});

test.each(['business-directory', 'local-services'])('mixed product and service with %s uses the location gate', label => {
  const intent = {
    intent: 'product_search', labels: ['shopping', label], location_needed: false,
    slots: [{ name: 'product', value: 'string' }, { name: 'service', value: 'restringing' }],
  };
  expect(localStorageIntent(intent, [places]).location_needed).toBe(true);
  expect(localStorageIntent(intent, [catalog])).toBe(intent);
  expect(localStorageIntent({ ...intent, where: 'London' }, [places]).location_needed).toBe(false);
  expect(localStorageIntent({ ...intent, slots: intent.slots.slice(0, 1) }, [places]).location_needed).toBe(false);
});

test('local provider search carries the current position through the permission gate to Prepare', () => {
  const { checkForm, initialDraft } = require('./prepare');
  const original = { intent: 'appointment_booking', resultKind: 'place', location_needed: false,
    where: null, labels: ['appointments', 'local-services'] };
  const photon = { apiHost: 'photon.komoot.io', tools: [{name: 'search_places_near'}] };
  const location = {latitude: -33.87, longitude: 151.21};
  const fields = [{name:'location',type:'text',required:true}];
  for (const provider of [places, photon]) {
    const next = localStorageIntent(original, [provider]);
    expect(next).toMatchObject({location_needed:true,where:{kind:'current',places:[]}});
    const current = next.location_needed && next.where?.kind === 'current' ? location : undefined;
    expect(checkForm(fields, initialDraft(fields, current)).inputs.location).toBe('-33.87, 151.21');
    expect(checkForm(fields, initialDraft(fields, undefined)).valid).toBe(false);
    expect(checkForm(fields, initialDraft([{...fields[0],default:'Brisbane'}], current)).inputs.location).toBe('Brisbane');
  }
  expect(original.where).toBeNull();
});

test('storage never replaces a named area, destination or explicit location slot', () => {
  const intent = { location_needed: false, labels: ['storage', 'moving-services', 'local-services'] };
  for (const role of ['area', 'destination', 'origin']) {
    const named = {...intent, where: {kind:'place',places:[{name:'Toronto',role}]}};
    expect(localStorageIntent(named, [places])).toBe(named);
  }
  const city = {...intent, slots: [{name:'city',value:'Toronto'}]};
  expect(localStorageIntent(city, [places])).toBe(city);
  expect(localStorageIntent(intent,[places])).toMatchObject({where:{kind:'current',places:[]}});
});

test('store shopping uses the location gate only with a leading map tool and no supplied area', () => {
  const request = { intent: 'product_search', resultKind: 'product', location_needed: false,
    labels: ['shopping', 'store-locations'] };
  expect(localStorageIntent(request, [catalog, catalog, places])).toMatchObject({ location_needed: true, where: { kind: 'current', places: [] } });
  expect(localStorageIntent(request, [catalog, catalog, catalog, places])).toBe(request);
  const named = { ...request, slots: [{ name: 'city', value: 'São Paulo' }] };
  expect(localStorageIntent(named, [places])).toBe(named);
});

test('summer student storage uses a directory and requests location only for available place tools', () => {
  const intent = { intent: 'storage_search', labels: ['students', 'shopping'], resultKind: 'product',
    query: 'student storage summer', location_needed: false };
  expect(catalogHints(['shop'], intent)).toEqual([places.apiHost, 'photon.komoot.io', 'shop']);
  expect(localStorageIntent(intent, [places]).location_needed).toBe(true);
  expect(localStorageIntent(intent, [catalog])).toBe(intent);
  expect(localStorageIntent({ ...intent, where: 'Toronto' }, [places]).location_needed).toBe(false);
  expect(localStorageIntent({ ...intent, query: 'cloud storage' }, [places]).location_needed).toBe(false);
});

test('delivered rental products use local discovery without displacing named sites', () => {
  const request = { location_needed: true, resultKind: 'product',
    labels: ['storage-rental', 'delivery', 'product-catalog'] };
  expect(catalogHints([], request)).toEqual(['nominatim.openstreetmap.org', 'photon.komoot.io']);
  expect(catalogHints(['example.org'], request)).toEqual(['example.org']);
  expect(catalogHints([], { ...request, location_needed: false })).toEqual([]);
  expect(catalogHints([], { ...request, labels: ['storage', 'delivery'] })).toEqual([]);
});

test('delivered storage needs a local provider even when product intent misses location', () => {
  const request = { resultKind: 'product', location_needed: false,
    labels: ['storage-rental', 'storage', 'delivery', 'home-services', 'shopping'] };
  expect(catalogHints([], request)).toEqual([places.apiHost, 'photon.komoot.io']);
  expect(localStorageIntent(request, [places]).location_needed).toBe(true);
  expect(localStorageIntent(request, [catalog])).toBe(request);
  expect(catalogHints(['example.org'], request)).toEqual(['example.org']);
});

test('delivered moving containers keep the retailer and add nearby directories in spare slots', () => {
  const request = {intent: 'product_search', resultKind: 'product', location_needed: false,
    labels: ['storage-rental', 'delivery', 'moving-services', 'shopping']};
  expect(catalogHints(['www.flip.kz'], request)).toEqual(['www.flip.kz', places.apiHost, 'photon.komoot.io']);
  expect(localStorageIntent(request, [catalog])).toBe(request);
  expect(localStorageIntent(request, [catalog, places]).location_needed).toBe(true);
  const full = ['a', 'b', 'c'];
  expect(catalogHints(full, request)).toEqual(full);
});

test.each(['Comparar tamaños de trasteros para una mudanza', 'Comparar tamanhos de guarda-móveis para mudança',
  'Confronta le dimensioni dei box di deposito per il trasloco'])('size advice uses the dimension catalog for %s', requestText => {
  const request = { labels: ['storage', 'moving-services'], slots: [{name: 'home_size'}], requestText };
  expect(preferReadTools([places, catalog], request, [])).toEqual([catalog]);
  expect(preferReadTools([places], request, [])).toEqual([places]);
  expect(preferReadTools([places, catalog], {...request, slots: [{name: 'price'}]}, [])).toContain(places);
});
