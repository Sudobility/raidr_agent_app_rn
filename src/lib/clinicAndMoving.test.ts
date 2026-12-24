import { catalogHints, preferReadTools } from './routeHosts';

const clinics = {apiHost: 'site.bookimed.com', tools: ['list_clinics', 'get_clinic_reviews', 'get_clinic_offers'].map(name => ({name}))};
test('dental tourism uses clinic reviews when available', () => {
  const request = {labels: ['find-doctors'], requestText: 'Zahnkliniken für Dentaltourismus in München'};
  const site = {apiHost: 'www.doctolib.de', tools: [{name: 'search_healthcare_providers'}]};
  expect(preferReadTools([site, clinics], request, [])).toEqual([clinics]);
  expect(preferReadTools([site], request, [])).toEqual([site]);
  expect(preferReadTools([site, clinics], {...request, requestText: 'Doctolib Dentaltourismus'}, [])).toEqual([site, clinics]);
});

test('scaling prices use clinic offers and preserve station requests', () => {
  const request = {labels: ['health'], location_needed: true, requestText: '스케일링 가장 싼 가격'};
  const station = {apiHost: 'www.goodoc.co.kr', tools: [{name: 'get_hospital_station_slug'}]};
  expect(catalogHints([], request, 'KR')).toEqual([clinics.apiHost]);
  expect(preferReadTools([station, clinics], request, [])).toEqual([clinics]);
  expect(preferReadTools([station, clinics], {...request, requestText: '서울역 스케일링 가격'}, [])).toEqual([station, clinics]);
  expect(catalogHints([], {...request, requestText: '반려동물 스케일링 가격'}, 'KR')).toEqual([]);
});

test('moving checklist searches posts without changing local mover requests', () => {
  const request = {labels: ['moving-services'], location_needed: false, requestText: '搬家当天之前的待办清单'};
  expect(catalogHints([], request)).toEqual(['www.pixnet.net']);
  expect(catalogHints([], {...request, location_needed: true})).toEqual([]);
});

test('nearby hospital wait times keep place search in budget without a maps label', () => {
  const request = {labels: ['hospital-search', 'wait-times'], location_needed: true,
    requestText: '대기 시간 짧은 근처 응급 진료소'};
  const site = (apiHost: string, name: string) => ({apiHost, tools: [{name}]});
  const station = site('www.goodoc.co.kr', 'get_hospital_station_slug');
  const beds = site('yakfact.kr', 'get_emergency_realtime_beds');
  const map = site('nominatim.openstreetmap.org', 'search_places');
  const pharmacy = site('aroundpharm.com', 'search_pharmacies');
  const nearby = site('photon.komoot.io', 'search_places_near');
  const sites = [station, beds, map, pharmacy, nearby];
  expect(preferReadTools(sites, request, []).slice(0, 3)).toEqual([nearby, beds, map]);
  for (const prefix of ['서울역', '굿닥', '2호선']) {
    expect(preferReadTools(sites, {...request, requestText: prefix + request.requestText}, [])).toEqual(sites);
  }
  expect(preferReadTools(sites.slice(0, 4), request, [])).toEqual(sites.slice(0, 4));
});
