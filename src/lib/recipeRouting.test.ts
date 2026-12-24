import { routeHosts } from './routeHosts';

const site = 'www.loveandlemons.com';
const labels = ['recipes', 'cooking'];
const recipe = (hosts: string[]) => routeHosts('recipe', hosts, labels, 'recipe');

test.each([[site], ['giallozafferano.it', site], ['www.10000recipe.com', site],
  [site, 'www.thekitchn.com'], ['www.einfachbacken.de', site]])(
  'preserve recipe hints starting with %s', (...hosts) => {
    expect(recipe(hosts)).toEqual([...hosts, 'pinchofyum.com']);
  });

test('respect full routes, unrelated sites and existing search providers', () => {
  for (const hints of [[site, 'tasty.co', 'www.tasteatlas.com'], [site, 'pinchofyum.com'], ['tasty.co']]) {
    expect(recipe(hints)).toEqual(hints);
  }
  expect(routeHosts('recipe', [site], ['recipes', 'articles'], 'recipe')).toEqual([site]);
});

test('use localized article search for technique explanations', () => {
  const explain = (hosts: string[]) =>
    routeHosts('cooking_technique', hosts, labels, 'article', null, 'ru-KZ');
  expect(explain([site])).toEqual([site, 'ru.wikipedia.org']);
  expect(explain([site, 'en.wikipedia.org'])).toEqual([site, 'en.wikipedia.org']);
});
