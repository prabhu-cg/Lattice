import type { Result } from '../../shared/result.ts';
import type { Token, TokenAlias, TokenCollection, TokenValue } from '../specification/index.ts';

export interface TokenIndex {
  get(id: string): { token: Token; collection: TokenCollection } | undefined;
}

export interface ResolvedToken {
  token: Token;
  value: Exclude<TokenValue, TokenAlias>;
  /** Ids followed, starting with the requested token. */
  chain: string[];
}

export type ResolveFailure = { reason: 'missing' | 'cycle' | 'type-mismatch' | 'no-value'; chain: string[] };

export function createTokenIndex(collections: TokenCollection[]): TokenIndex {
  const map = new Map(collections.flatMap((collection) => collection.tokens.map((token) => [token.id, { token, collection }] as const)));
  return { get: (id) => map.get(id) };
}

export const isAlias = (value: unknown): value is TokenAlias => typeof value === 'object' && value !== null && 'ref' in value;

/** Resolves a token for a mode name. A mode without its own value falls back to the collection default. */
export function resolveToken(index: TokenIndex, id: string, mode?: string): Result<ResolvedToken, ResolveFailure> {
  const chain: string[] = [];
  let next = id;
  let first: Token | undefined;
  for (;;) {
    if (chain.includes(next)) return { ok: false, error: { reason: 'cycle', chain: [...chain, next] } };
    chain.push(next);
    const entry = index.get(next);
    if (!entry) return { ok: false, error: { reason: 'missing', chain } };
    const { token, collection } = entry;
    first ??= token;
    if (token.type !== first.type) return { ok: false, error: { reason: 'type-mismatch', chain } };
    const modeId = collection.modes.find((m) => m.name === mode)?.id ?? collection.defaultModeId;
    const value = token.values[modeId] ?? token.values[collection.defaultModeId];
    if (value === undefined) return { ok: false, error: { reason: 'no-value', chain } };
    if (!isAlias(value)) return { ok: true, value: { token: first, value, chain } };
    next = value.ref;
  }
}
