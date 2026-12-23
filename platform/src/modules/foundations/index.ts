/** Design System Foundations: the categories a system is built from. Editing arrives in Phase 1. */
import type { TokenCollection } from '../specification/index.ts';

export type FoundationCategory = TokenCollection['category'];

export function groupByCategory(collections: TokenCollection[]): Map<FoundationCategory, TokenCollection[]> {
  const groups = new Map<FoundationCategory, TokenCollection[]>();
  for (const c of collections) groups.set(c.category, [...(groups.get(c.category) ?? []), c]);
  return groups;
}
