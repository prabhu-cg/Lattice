/** Edits to tokens. Ids never change, so references survive renames. */
import type { Bundle, Token, TokenCollection, TokenType, TokenValue } from '../specification/index.ts';
import { fromHex, isAlias } from '../tokens/index.ts';
import { emptyCollection, tokenId } from './starter.ts';

const px = (value: number) => ({ value, unit: 'px' as const });

export function defaultValue(type: TokenType): TokenValue {
  const black = fromHex('#000000')!;
  const values: Record<TokenType, TokenValue> = {
    color: black,
    dimension: px(8),
    duration: { value: 200, unit: 'ms' },
    fontFamily: ['system-ui', 'sans-serif'],
    fontWeight: 400,
    cubicBezier: [0.2, 0, 0, 1],
    number: 1.5,
    shadow: { color: { ...black, alpha: 0.2 }, offsetX: px(0), offsetY: px(2), blur: px(8), spread: px(0) },
    typography: { fontFamily: ['system-ui', 'sans-serif'], fontSize: px(14), fontWeight: 400, letterSpacing: px(0), lineHeight: 1.5 },
    border: { color: black, width: px(1), style: 'solid' },
  };
  return values[type];
}

export const categoryTypes: Record<TokenCollection['category'], TokenType[]> = {
  color: ['color'],
  typography: ['fontFamily', 'fontWeight', 'dimension', 'number', 'typography'],
  spacing: ['dimension'],
  radius: ['dimension'],
  border: ['dimension', 'border'],
  elevation: ['shadow'],
  breakpoint: ['dimension'],
  motion: ['duration', 'cubicBezier'],
  mixed: ['color', 'dimension', 'fontFamily', 'fontWeight', 'number', 'duration', 'cubicBezier', 'shadow', 'typography', 'border'],
};

export function addToken(bundle: Bundle, category: TokenCollection['category'], type: TokenType): { bundle: Bundle; id: string } {
  const next = structuredClone(bundle);
  let collection = next.tokenCollections.find((c) => c.category === category);
  if (!collection) {
    collection = emptyCollection(category);
    next.tokenCollections.push(collection);
    next.designSystems[0]?.tokenCollectionIds.push(collection.id);
  }
  const all = next.tokenCollections.flatMap((c) => c.tokens);
  const paths = new Set(all.map((t) => t.path.join('.')));
  const ids = new Set<string>(all.map((t) => t.id));
  let n = 1;
  while (paths.has(`${category}.new-${n}`) || ids.has(tokenId(`${category}.new-${n}`))) n++;
  const path = `${category}.new-${n}`;
  const token: Token = { id: tokenId(path), path: path.split('.') as Token['path'], type, tier: 'global', since: collection.version, values: { [collection.defaultModeId]: defaultValue(type) } };
  collection.tokens.push(token);
  return { bundle: next, id: token.id };
}

export function updateToken(bundle: Bundle, id: string, change: (token: Token) => void): Bundle {
  const next = structuredClone(bundle);
  const token = next.tokenCollections.flatMap((c) => c.tokens).find((t) => t.id === id);
  if (token) change(token);
  return next;
}

/** Everywhere a token is used: other tokens' aliases and components. */
export function tokenUses(bundle: Bundle, id: string): string[] {
  const uses: string[] = [];
  for (const t of bundle.tokenCollections.flatMap((c) => c.tokens)) {
    if (t.id !== id && Object.values(t.values).some((v) => isAlias(v) && v.ref === id)) uses.push(t.path.join('.'));
    if (t.deprecated?.replacedById === id) uses.push(t.path.join('.'));
  }
  for (const c of bundle.components) if (JSON.stringify(c).includes(`"${id}"`)) uses.push(c.name);
  return uses;
}

export function removeToken(bundle: Bundle, id: string): Bundle {
  return { ...bundle, tokenCollections: bundle.tokenCollections.map((c) => ({ ...c, tokens: c.tokens.filter((t) => t.id !== id) })) };
}
