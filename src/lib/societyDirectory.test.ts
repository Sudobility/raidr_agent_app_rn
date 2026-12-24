import {preferReadTools} from './routeHosts';

test('nearby societies use available directories before historical records', () => {
  const request = {requestText:'Genealogy societies near me', intent:'genealogy_society_search', location_needed:true, resultKind:'place', labels:['business-directory']};
  const records = {apiHost:'www.ancestry.com', tools:[]};
  const nearby = {apiHost:'photon.komoot.io', tools:[{name:'search_places_near'}]};
  const sites = [records, nearby];
  expect(preferReadTools(sites, request, [records.apiHost])).toEqual([nearby, records]);
  expect(preferReadTools(sites, {...request, requestText:"Genealogy societies on Ancestry"}, [records.apiHost])).toEqual(sites);
  expect(preferReadTools(sites, {...request, intent:'record_search'}, [])).toEqual(sites);
  expect(preferReadTools([records], request, [])).toEqual([records]);
});

test.each([
  ['currency_exchange', 'Cách đổi tiền mặt rẻ nhất trước khi đi du lịch', 'api.frankfurter.dev'],
  ['date_ideas', 'Ý tưởng cho buổi hẹn hò đầu tiên giá rẻ', 'www.datepedia.org'],
])('inferred hosts do not add quote or location forms to %s guidance', (intent, requestText, apiHost) => {
  const request = {intent, requestText, location_needed:false, language:'vi', labels:['travel','currency-exchange','recommendations']};
  const search = {apiHost:'thanhnien.vn', tools:[{name:'search_articles'}]};
  const inferred = {apiHost, tools:[]};
  expect(preferReadTools([inferred, search], request, [apiHost])).toEqual([search]);
  expect(preferReadTools([inferred], request, [apiHost])).toEqual([inferred]);
});
