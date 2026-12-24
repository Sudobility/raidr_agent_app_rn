import {catalogHints} from './routeHosts';

test('unnamed local menus can add place searches within remaining capacity', () => {
  const menu = {intent: 'takeout_menu_search', labels: ['menu', 'food-delivery', 'eatery'],
    selection: 'all', location_needed: true, where: {kind: 'current'}, resultKind: 'place',
    slots: [{name: 'diet', value: 'gluten free'}]};
  const maps = ['nominatim.openstreetmap.org', 'photon.komoot.io'];
  for (const language of ['en','fr','de','es','it','pt','sv','ja','ko','zh','zh-hant','ru','uk','vi','th']) {
    for (const intent of ['takeout_menu_search','restaurant_search','menu_search']) {
      expect(catalogHints([], {...menu, language, intent}, 'AU', 5)).toEqual(expect.arrayContaining(maps));
    }
  }
  expect(catalogHints([], menu, 'AU', 1)).toHaveLength(1);
  expect(catalogHints(['example.org'], menu, 'AU', 5)).not.toContain(maps[0]);
  for (const change of [{intent: 'order_food'}, {where: {kind: 'place'}}, {when: 'tonight'},
    {slots: [{name: 'restaurant'}]}, {resultKind: 'product'}, {labels: ['menu']}]) {
    expect(catalogHints([], {...menu, ...change}, 'AU', 5)).not.toContain(maps[0]);
  }
});
