import {catalogHints, preferReadTools, rankLocalDirectory} from './routeHosts';

test.each([
  ['class_search', ['sports','education','local-services','booking']],
  ['summer_camp_search', ['children-activities','kids-content']],
] as const)('recalls event listings for %s with a location', (intent,labels) => {
  const request = {intent,labels,where:{kind:'current'},resultKind:'place'};
  const host = 'www.eventbrite.com';
  expect(catalogHints([],request)).toContain(host);
  expect(catalogHints([],{...request,where:null})).not.toContain(host);
  const servers = ['a','b','c',host].map(apiHost => ({apiHost,tools:[{name:'search_events'}]}));
  expect(preferReadTools(servers,request,[])[0].apiHost).toBe(host);
});

test('UK adult classes can use public listings without choosing a language', () => {
  const request = {intent:'course_search',location_needed:true,resultKind:'place',
    labels:['language-learning','classes'],slots:[{name:'audience',value:'adults'}]};
  const servers = ['en.wikipedia.org','api.italki.com','nominatim.openstreetmap.org','www.eventbrite.co.uk']
    .map(apiHost => ({apiHost,tools:[{name:'search_events'}]}));
  expect(rankLocalDirectory(servers,request,'GB')[0]).toBe(servers[3]);
  expect(rankLocalDirectory(servers,request,'CA')).toEqual(servers);
  expect(rankLocalDirectory(servers,{...request,slots:[{name:'language',value:'French'}]},'GB')).toEqual(servers);
});

test.each([
  ['event_ticket_search','discounts'],
  ['event_search','kids-content'],
])('Vietnamese %s can use searchable listings', (intent,label) => {
  const request = {intent,language:'vi',labels:['events','tickets',label],where:{kind:'current'}};
  expect(catalogHints([],request)[0]).toBe('www.eventbrite.com');
  expect(catalogHints([],{...request,language:'de'})).not.toContain('www.eventbrite.com');
});

test('nearby adult classes avoid online teacher language prompts after ranking', () => {
  const request = {intent:'course_search',location_needed:true,resultKind:'place',
    labels:['language-learning','classes'],slots:[{name:'audience',value:'adults'}],
    requestText:'Language classes near me for adults'};
  const teacher = {apiHost:'api.italki.com',tools:[{name:'list_recommended_teachers'}]};
  const classes = {apiHost:'www.eventbrite.co.uk',tools:[{name:'search_events'}]};
  expect(preferReadTools([classes,teacher],request,[])).toEqual([classes]);
  expect(preferReadTools([teacher],request,[])).toEqual([teacher]);
  expect(preferReadTools([classes,teacher],{...request,requestText:'French classes near me'},[])).toHaveLength(2);
});

test('seasonal children’s camp listings keep age and time without inferring a location', () => {
  const camp = {intent:'summer_camp_search', resultKind:'place',
    labels:['summer-camps','children-activities','events'],
    when:{text:'summer'}, slots:[{name:'child_age',value:'8'}]};
  const host = 'www.eventbrite.com';
  expect(catalogHints([],camp)).toContain(host);
  expect(catalogHints([],{...camp,when:null})).not.toContain(host);
  expect(catalogHints([],{...camp,intent:'camp_booking'})).not.toContain(host);
  expect(catalogHints([],{...camp,labels:['camping','events']})).not.toContain(host);
});
