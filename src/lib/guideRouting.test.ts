import { routeHosts } from './routeHosts';

test('guide requests keep existing hints and add local article search within budget', () => {
  const hints = ['www.wongnai.com'];
  const labels = ['articles', 'workspaces'];
  const guide = 'coworking_space_guide';
  expect(routeHosts(guide, hints, labels, 'article', null, 'th')).toEqual([...hints, 'th.wikipedia.org']);
  expect(routeHosts('freelance_first_client', [], ['articles', 'lead-generation'], 'article', null, 'es'))
    .toEqual(['es.wikipedia.org']);
  expect(routeHosts(guide, hints, labels, 'place')).toEqual(hints);
  const full = ['a', 'b', 'c'];
  expect(routeHosts(guide, full, labels, 'article')).toEqual(full);
  expect(routeHosts(guide, hints, ['workspaces'], 'article')).toEqual(hints);
});

test('rail pass guidance survives booking classification without replacing sellers', () => {
  const hints = ['www.omio.com'];
  const route = (text: string, hosts = hints) =>
    routeHosts('rail_pass_purchase', hosts, ['rail'], 'product', null, 'en', text);
  expect(route('How to buy a multi-country rail pass')).toEqual([...hints, 'en.wikivoyage.org']);
  expect(route('Buy a rail pass')).toEqual(hints);
  expect(route('How to buy a train ticket')).toEqual(hints);
  const full = ['a', 'b', 'c'];
  expect(route('How to buy a rail pass', full)).toEqual(full);
});

test('warranty instructions retain service hints and filing stays separate', () => {
  const route = (lang: string, text: string, kind = 'article') =>
    routeHosts('warranty_claim', ['service'], [], kind, null, lang, text);
  const question = 'Як оформити гарантію на несправні навушники';
  expect(routeHosts('warranty_claim', [], ['customer-support'], 'article', null, 'uk', question))
    .toEqual(['uk.wikipedia.org']);
  expect(route('uk-UA', question)).toEqual(['service', 'uk.wikipedia.org']);
  expect(route('uk', 'Оформити гарантію')).toEqual(['service']);
  expect(route('uk', question, 'action')).toEqual(['service']);
  expect(route('ru', 'Как оформить гарантийный случай')).toEqual(['service', 'ru.wikipedia.org']);
  expect(route('en', 'How to claim warranty')).toEqual(['service', 'en.wikipedia.org']);
  expect(route('en', 'File a claim')).toEqual(['service']);
  expect(route('en', 'How to claim warranty', 'action')).toEqual(['service']);
});

test('car rental documentation gets localized reading without changing vehicle searches', () => {
  const hints = (kind: string) => routeHosts('rental_requirements', [], ['car-rental'], kind, null, 'zh-Hant');
  expect(hints('article')).toEqual(['zh.wikipedia.org']);
  expect(hints('product')).toEqual([]);
});

test('video interview preparation keeps the job board and adds local reading', () => {
  const hints = ['www.jobkorea.co.kr'];
  const route = (kind: string) =>
    routeHosts('video_interview_prep', hints, ['video-interviews', 'careers'], kind, null, 'ko-KR');
  expect(route('article')).toEqual([...hints, 'ko.wikipedia.org']);
  expect(route('service')).toEqual(hints);
});

test.each([
  ['en', 'site_comparison', ['consumerreports.org']],
  ['ja', 'dating_comparison', ['tinder.com', 'www.theverge.com']],
  ['ko', 'dating_site_comparison', ['tinder.com', 'boo.world', 'www.elitesingles.com']],
  ['sv', 'dating_site_comparison', ['www.zoosk.com', 'tinder.com', 'boo.world']],
] as [string, string, string[]][])('dating comparisons include reference search in %s', (lang, intent, hosts) => {
  const labels = lang === 'ja' ? ['reviews', 'profiles'] : ['reviews', 'online-dating'];
  const route = (input: string[]) => routeHosts(intent, input, labels, 'generic', null, lang);
  const result = route(hosts);
  expect(result.slice(0, 3)).toEqual([...hosts.slice(0, 2), lang + '.wikipedia.org']);
  expect(route(result)).toEqual(result);
  expect(routeHosts(intent, hosts, labels, 'place')).toEqual(hosts);
  expect(routeHosts('site_comparison', hosts, ['reviews'], 'generic')).toEqual(hosts);
});

test('online tutoring comparisons keep provider hints and include profiles within the routing cap', () => {
  const hosts = ['preply.com', 'www.italki.com', 'outschool.com', 'tutor.classdojo.com'];
  const route = (text: string, kind = 'generic', hints = hosts) =>
    routeHosts('tutoring_comparison', hints, ['tutoring'], kind, null, 'en', text);
  const comparison = 'Online tutoring platforms compared';
  const ranked = route(comparison);
  expect(ranked.slice(0, 3)).toEqual(['preply.com', 'www.italki.com', 'en.wikipedia.org']);
  expect(route(comparison, 'generic', ranked)).toEqual(ranked);
  expect(route('Compare nearby tutors')).toEqual(hosts);
  expect(route(comparison, 'action')).toEqual(hosts);
});
