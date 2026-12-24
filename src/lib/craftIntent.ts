// Pattern requests can be classified as food recipes, even with generic output.
const crochetPattern = /\bcrochet\b|häkelanleitung|ganchillo|uncinetto|crochê|virkmönster|かぎ針編み|코바늘|鉤針|钩针|โครเชต์|mẫu móc|гачком|крючком/iu;
const pattern = /\b(?:patterns?|patrons?|patrones|schem[ai]|receitas?|modelos?)\b|häkelanleitung|virkmönster|パターン|編み図|패턴|花樣|图案|แบบ|mẫu|схем/iu;

export function craftIntent<T extends {labels: readonly string[]; resultKind?: string | null; intent?: string}>(intent: T, text: string): T {
  const recipe = intent.resultKind === 'recipe' ||
    (intent.resultKind === 'generic' && ['recipe', 'recipe_search'].includes(intent.intent ?? ''));
  if (!recipe || !intent.labels.includes('recipes') ||
      !crochetPattern.test(text) || !pattern.test(text)) return intent;
  const labels = intent.labels.filter(label => !['recipes', 'recipe-sites', 'cooking'].includes(label));
  return {...intent, intent: 'pattern_search', resultKind: 'article',
    labels: [...new Set([...labels, 'design-inspiration', 'articles', 'community', 'forums'])]};
}
