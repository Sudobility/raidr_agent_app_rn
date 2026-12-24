import {catalogHints, preferReadTools} from './routeHosts';

const directory = {apiHost: 'nominatim.openstreetmap.org', tools: [{name: 'search_places'}]};
const events = {apiHost: 'www.eventbrite.com', tools: [{name: 'search_events'}]};
const sites = ['www.thesportsdb.com', 'a', 'b'].map(apiHost => ({apiHost, tools: []}));
const area = {where: {kind: 'place'}, location_needed: false, resultKind: 'place'};

test('named daycare search includes centres without inferring vacancies', () => {
  const request = {...area, intent: 'place_search', labels: ['real-estate', 'sports'],
    requestText: 'Daycare centres with openings in London'};
  expect(catalogHints([], request)).toContain(directory.apiHost);
  expect(preferReadTools([...sites, directory], request, [])[2]).toBe(directory);
  expect(catalogHints([], {...request, requestText: 'Sports centres in London'})).toEqual([]);
});

test('keep scheduled lessons and a venue search ahead of sports fixtures', () => {
  const request = {...area, intent: 'class_search', labels: ['education', 'sports', 'events']};
  const candidates = [...sites, directory, events];
  expect(preferReadTools([...sites, directory], request, [])[0]).toBe(directory);
  expect(preferReadTools(candidates, request, []).slice(0, 2)).toEqual([events, directory]);
  expect(preferReadTools(candidates, request, ['a'])[1]).toBe(sites[0]);
});
