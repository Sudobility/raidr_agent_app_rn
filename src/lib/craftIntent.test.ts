import {craftIntent} from './craftIntent';

test.each(["Schemi gratuiti all'uncinetto per una coperta semplice", 'Receitas grátis de crochê para uma manta simples'])('routes %s as craft patterns', text => {
  const slots = [{name:'price', value:'free'}];
  const intent = {slots, intent:'recipe_search', resultKind:'recipe', labels:['recipes','recipe-sites','cooking','forums']};
  const result = craftIntent(intent, text);
  expect(result).toEqual({...intent, intent:'pattern_search', resultKind:'article', labels:['forums','design-inspiration','articles','community']});
  expect(craftIntent(intent, 'Receitas de bolo')).toBe(intent);
  expect(craftIntent(result, text)).toBe(result);
});

test.each([
  "Kostenlose Häkelanleitungen für eine einfache Decke",
  "Patrons de crochet gratuits pour une couverture simple",
  "Schemi gratuiti all'uncinetto per una coperta semplice",
  "Receitas grátis de crochê para uma manta simples",
  "Gratis virkmönster för en enkel filt",
  "シンプルなブランケットの無料かぎ針編みパターン",
  "간단한 담요용 무료 코바늘 패턴",
  "簡單毛毯的免費鉤針花樣",
  "简单毯子的免费钩针图案",
  "แบบโครเชต์ฟรีสำหรับผ้าห่มง่ายๆ",
  "Mẫu móc miễn phí cho chăn đơn giản",
  "Безкоштовні схеми в'язання гачком для простого пледа",
  "Бесплатные схемы вязания крючком для простого пледа",
  "Free crochet patterns for a simple blanket",
  "Patrones gratis de ganchillo para una manta sencilla"
])('recognizes crochet pattern vocabulary in %s', text => {
  const input = {intent: 'recipe', resultKind: 'generic', labels: ['recipes']};
  expect(craftIntent(input, text).intent).toBe('pattern_search');
  expect(craftIntent({...input, intent: 'shop'}, text).intent).toBe('shop');
});

test('keeps food and unrelated craft requests', () => {
  const input = {intent: 'recipe', resultKind: 'generic', labels: ['recipes']};
  expect(craftIntent(input, 'Schemi per torte')).toBe(input);
  expect(craftIntent(input, 'Uncinetto per principianti')).toBe(input);
  expect(craftIntent(input, 'Uncinetto: schema per sciarpa').intent).toBe('pattern_search');
});
