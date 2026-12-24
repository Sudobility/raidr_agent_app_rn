import type { ResultItem } from '@sudobility/raidr_agent_types';

// Strategist search still supplies HTTP permalinks for HTTPS articles.
// Leave merchant links and other operations untouched.
export function canonicalResult(item: ResultItem): ResultItem {
  if (
    item?.apiHost === 'nymag.com' &&
    item.source?.tool === 'search_strategist_products' &&
    typeof item.pageUrl === 'string' &&
    /^http:\/\/nymag\.com\/strategist\/article\/[\w-]+\.html(?:[?#]|$)/.test(item.pageUrl)
  ) {
    return { ...item, pageUrl: item.pageUrl.replace(/^http:/, 'https:') };
  }
  return item;
}
