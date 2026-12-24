import type { ResultItem } from '@sudobility/raidr_agent_types';
import { canonicalResult } from './resultLinks';

const article = {
  apiHost: 'nymag.com',
  source: { tool: 'search_strategist_products' },
  pageUrl: 'http://nymag.com/strategist/article/gift-guide.html?q=1#item',
} as ResultItem;

test('preserves the article path, query, fragment and result metadata', () => {
  const result = canonicalResult(article);
  expect(result).toEqual({ ...article, pageUrl: 'https://nymag.com/strategist/article/gift-guide.html?q=1#item' });
  expect(canonicalResult(result)).toBe(result);
});

test('unverified URLs remain visible to validation', () => {
  for (const change of [
    { apiHost: 'other.example' },
    { source: undefined },
    { pageUrl: 'http://nymag.com/partner' },
    { pageUrl: 'http://nymag.com.example/strategist/article/gift-guide.html' },
    { pageUrl: undefined },
  ]) {
    const item = { ...article, ...change } as ResultItem;
    expect(canonicalResult(item)).toBe(item);
  }
});
