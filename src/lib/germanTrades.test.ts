import { catalogHints, rankLocalDirectory } from './routeHosts';

const firm = {apiHost: 'profimap.de', tools: [{name: 'search_providers'}]};
const others = ['a','b','c','d','e'].map(apiHost => ({apiHost, tools: [{name: 'search'}]}));

test.each(['security_company_search', 'security_camera_installation', 'pest_control'])(
  'German directory for %s requires local discovery and provider search', intent => {
    const request = {intent, selection: 'all', resultKind: 'place', labels: ['business-directory'],
      where: {kind: 'current'}, location_needed: true};
    for (const language of ['en','fr','de','es','it','pt','sv','ja','ko','zh','zh-hant','ru','uk','vi','th']) {
      expect(catalogHints([], {...request, language}, 'DE', 5)).toContain(firm.apiHost);
    }
    for (const change of [{when: {start: 'tomorrow'}}, {where: null}, {selection: 'best'},
      {intent: 'security_camera_purchase'}, {labels: []}]) {
      expect(catalogHints([], {...request, ...change}, 'DE', 5)).not.toContain(firm.apiHost);
    }
    expect(catalogHints([], request, 'AT', 5)).not.toContain(firm.apiHost);
    expect(rankLocalDirectory([...others, firm], request, 'DE').slice(0,5)).toContain(firm);
    const missing = [...others, {...firm, tools: [{name: 'list_cities'}]}];
    expect(rankLocalDirectory(missing, request, 'DE')).toEqual(missing);
  });

test('named-area arborists retain the trade directory alongside other sources', () => {
  const request = {intent: 'tree_felling', selection: 'all', resultKind: 'generic',
    labels: ['government-services'], language: 'de', slots: [], location_needed: false,
    where: {kind: 'place', places: [{role: 'area', name: 'Bonn'}]}, query: 'Baumfällung Bonn'};
  for (const query of ['Baumfällungen Bonn', 'Bonn Baumfällservice', request.query]) {
    expect(catalogHints([], {...request, query}, 'DE', 5)).toContain(firm.apiHost);
  }
  for (const language of ['en','fr','de','es','it','pt','sv','ja','ko','zh','zh-hant','ru','uk','vi','th']) {
    const local = {...request, language, intent: 'tree_service_search', resultKind: 'place',
      labels: ['business-directory']};
    expect(rankLocalDirectory([...others, firm], local, 'DE').slice(0,5)).toContain(firm);
  }
  for (const change of [{query: 'Genehmigung Baumfällung Bonn'}, {selection: 'single'},
    {where: null}, {slots: [{name: 'provider'}]}, {when: {start: 'tomorrow'}}]) {
    expect(catalogHints([], {...request, ...change}, 'DE', 5)).not.toContain(firm.apiHost);
  }
  expect(catalogHints([], request, 'AT', 5)).not.toContain(firm.apiHost);
});
