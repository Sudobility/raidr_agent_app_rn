import { MAX_INTENT_LABELS, withinLabelLimit } from './intentLimits';

const model = ['articles', 'blogging', 'community', 'search', 'shopping', 'forums'];

test('an intent inside the limit is returned as it is', () => {
  const intent = { labels: model, intent: 'crochet_patterns' };
  expect(withinLabelLimit(intent, model)).toBe(intent);
});

test('a label a rule added stays and the last model labels make room', () => {
  const intent = { labels: [...model, 'design-inspiration', 'knowledge-base'] };
  const { labels } = withinLabelLimit(intent, model);
  expect(labels).toHaveLength(MAX_INTENT_LABELS);
  expect(labels).toEqual(['articles', 'blogging', 'community', 'search', 'design-inspiration', 'knowledge-base']);
});

test('a label put first by a rule stays first', () => {
  const intent = { labels: ['office-supplies', ...model] };
  expect(withinLabelLimit(intent, model).labels).toEqual(['office-supplies', ...model.slice(0, 5)]);
});

test('repeats are dropped and more added labels than fit are cut', () => {
  expect(withinLabelLimit({ labels: ['a', 'a', 'b'] }, ['a']).labels).toEqual(['a', 'b']);
  const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  expect(withinLabelLimit({ labels: many }, []).labels).toEqual(many.slice(0, MAX_INTENT_LABELS));
});

test('a reply without labels is left alone', () => {
  const intent = { intent: 'x' } as unknown as { labels: string[] };
  expect(withinLabelLimit(intent, undefined)).toBe(intent);
});
