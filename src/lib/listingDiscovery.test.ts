import {catalogHints, preferReadTools} from './routeHosts';

const hosts = ['a', 'b', 'c'];
const furniture = {language:'it', intent:'product_search', location_needed:false,
  labels:['furniture','shopping'], requestText:'Cerco una scrivania economica'};
const donation = {intent:'vehicle_donation', location_needed:true,
  labels:['community','used-cars'], requestText:'Where can I donate my car?'};

for (const [request, host, name] of [
  [furniture,'hades.subito.it','search_ads'],
  [donation,'nominatim.openstreetmap.org','search_places'],
] as const) {
  test(host, () => {
    expect(catalogHints([],request)).toContain(host);
    expect(catalogHints(hosts,request,undefined,3).length).toBeLessThanOrEqual(3);
    expect(catalogHints([],{...request,when:{text:'today'}})).not.toContain(host);
    const servers = [...hosts,host].map(apiHost => ({apiHost,tools:[{name:'checkout'}]}));
    expect(preferReadTools(servers,request,[])).toEqual(servers);
    servers[3].tools[0].name=name;
    expect(preferReadTools(servers,request,[]).slice(0,3).map(s=>s.apiHost)).toContain(host);
  });
}
test('preserve specific requirements',()=>{
  for (const change of [{language:'es'}, {where:{kind:'place'}}, {intent:'rental_search'},
    {slots:[{name:'store'}]}, {requestText:'Scrivanie economiche IKEA'}]) {
    expect(catalogHints([],{...furniture,...change})).not.toContain('hades.subito.it');
  }
  expect(catalogHints([],{...donation,requestText:'Where to donate a car for a tax receipt?'}))
    .not.toContain('nominatim.openstreetmap.org');
});
