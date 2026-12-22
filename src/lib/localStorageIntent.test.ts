import { localStorageIntent } from './routeHosts';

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
