import {preferReadTools} from './routeHosts';
import {requestLanguage} from './requestLanguage';

const article = (apiHost: string) => ({apiHost, tools: [{name: 'search_articles'}]});
const english = article('en.wikipedia.org');
const specialist = article('guide.test');
const local = article('sv.wikipedia.org');
const servers = [local, english, specialist];
const guidance = {language: 'sv', intent: 'marriage_requirements', labels: [],
  resultKind: 'generic', location_needed: false, requestText: 'Lagkrav för att gifta sig utomlands'};

it('preserves local and specialist sources for guidance without adding unrelated sites', () => {
  expect(preferReadTools([...servers, article('unrelated.test')], guidance, [])).toEqual([local, specialist]);
});
it('retains fallback when local search is unavailable or English is requested', () => {
  const unavailable = [{...local, tools: []}, english];
  expect(preferReadTools(unavailable, guidance, [])).toEqual(unavailable);
  for (const change of [{location_needed: true}, {where: {kind: 'place'}}, {intent: 'find_shops'},
    {requestText: 'Vigsel på engelska'}, {language: 'en'}]) {
    expect(preferReadTools(servers, {...guidance, ...change}, [])).toEqual(servers);
  }
});
it('uses Italian wording to disambiguate French classifications in Italian locales', () => {
  const intent = {language: 'fr'};
  const it = "Le regole dell'handicap nel golf spiegate";
  expect(requestLanguage(intent, it, 'it-IT').language).toBe('it');
  expect(requestLanguage(intent, 'Les règles du handicap au golf', 'it-IT')).toBe(intent);
  expect(requestLanguage(intent, it, 'fr-FR')).toBe(intent);
  expect(requestLanguage(intent, 'Golf handicap', 'it-IT')).toBe(intent);
});
