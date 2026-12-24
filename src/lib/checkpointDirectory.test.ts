import {catalogHints, rankLocalDirectory} from './routeHosts';

test.each([
  ['US','catering_search','party catering','events','www.bbb.org','suggest_search_terms'],
  ['CA','equipment_rental','ski rental Toronto','equipment-rental','www.bbb.org','suggest_search_terms'],
  ['KR','pest_control','아파트 바퀴벌레 방제','reviews','api.soomgo.com','search_pros'],
  ['US','event_search','judo club adults Chicago','sports','prod-mkt-gateway.mindbody.io','search_locations'],
])('%s directory for %s requires its lookup tool', (country,intent,query,label,host,name) => {
  const request = {intent,query,labels:['business-directory',label],resultKind:'place',
    location_needed:true,where:{kind:'current'}};
  const hosts = ['first','www.thesportsdb.com','nominatim.openstreetmap.org'];
  expect(catalogHints(hosts,request,country)[2]).toBe(host);
  expect(catalogHints(hosts,request,'FR')).toEqual(hosts);
  const servers = [...hosts,host].map(apiHost => ({apiHost,tools:[{name:'get_status'}]}));
  expect(rankLocalDirectory(servers,request,country)).toEqual(servers);
  servers[3].tools = [{name}];
  const top = rankLocalDirectory(servers,request,country).slice(0,3).map(s=>s.apiHost);
  expect(top).toContain(host);
  if (intent === 'event_search') expect(top).toContain(hosts[2]);
});
