/** DTCG JSON. Groups may set $type; aliases are "{group.token}". One file per theme is common. */
import type { TokenType, TokenValue } from '../../specification/index.ts';
import { fromHex } from '../../tokens/index.ts';
import { parseJson } from '../../../shared/json.ts';
import { emptyDraft, type Draft, type DraftToken, type InputFile } from '../draft.ts';

const types = new Set<TokenType>(['color', 'dimension', 'duration', 'fontFamily', 'fontWeight', 'cubicBezier', 'number', 'shadow', 'typography', 'border']);
const aliasPattern = /^\{([^{}]+)\}$/;

export const modeFromName = (name: string) => (/(^|[._\-/])dark([._\-]|$)/i.test(name) ? 'dark' : /(^|[._\-/])light([._\-]|$)/i.test(name) ? 'light' : 'default');

/** Converts older string forms ("#fff", "12px") that many files still use. */
function normalise(type: TokenType, value: unknown, at: string, draft: Draft): TokenValue | undefined {
  const warn = (message: string) => draft.diagnostics.push({ severity: 'warning', at, message });
  const dimension = (v: unknown, units = /^(-?\d*\.?\d+)(px|rem)$/) => {
    if (typeof v !== 'string') return v;
    const match = v.match(units);
    return match ? { value: Number(match[1]), unit: match[2] } : v;
  };
  if (type === 'color' && typeof value === 'string') {
    const colour = fromHex(value);
    if (colour) warn('A hex string was converted to a DTCG colour.');
    return colour;
  }
  if (type === 'dimension' && typeof value === 'string') {
    warn('A dimension string was converted to a value and unit.');
    return dimension(value) as TokenValue;
  }
  if (type === 'duration' && typeof value === 'string') return dimension(value, /^(\d*\.?\d+)(ms|s)$/) as TokenValue;
  if (type === 'shadow' && Array.isArray(value)) {
    warn('Only the first of several shadow layers is kept; layered shadows are not supported.');
    return normalise(type, value[0], at, draft);
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const entries = Object.entries(value);
    if (entries.some(([, v]) => typeof v === 'string' && aliasPattern.test(v))) {
      warn('A composite value refers to other tokens inside it, which is not supported.');
      return undefined;
    }
    return Object.fromEntries(entries.map(([k, v]) => [k, k === 'color' && typeof v === 'string' ? fromHex(v) : ['offsetX', 'offsetY', 'blur', 'spread', 'width', 'fontSize', 'letterSpacing'].includes(k) ? dimension(v) : v])) as unknown as TokenValue;
  }
  return value as TokenValue;
}

export function readDtcg(files: InputFile[]): Draft {
  const draft = emptyDraft('dtcg');
  const byPath = new Map<string, DraftToken>();
  const pending: { token: DraftToken; mode: string; ref: string }[] = [];
  const declared = new Map<string, TokenType | undefined>();

  for (const file of files) {
    const parsed = parseJson(file.contents);
    if (!parsed.ok || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
      draft.diagnostics.push({ severity: 'error', at: file.name, message: parsed.ok ? 'The file is not a token object.' : parsed.error.message });
      continue;
    }
    const mode = file.mode || modeFromName(file.name);
    const walk = (node: Record<string, any>, path: string[], inherited?: TokenType) => {
      const type = (node.$type as TokenType | undefined) ?? inherited;
      if ('$value' in node) {
        const name = path.join('.');
        const at = `${file.name}: ${name}`;
        const ref = typeof node.$value === 'string' ? node.$value.match(aliasPattern)?.[1] : undefined;
        if (type && !types.has(type)) return void draft.diagnostics.push({ severity: 'warning', at, message: `The type "${type}" is not supported, so the token is left out.` });
        if (!type && !ref) return void draft.diagnostics.push({ severity: 'error', at, message: 'The token has no $type, directly or from its group.' });
        let value: TokenValue | undefined;
        if (!ref) {
          value = normalise(type!, node.$value, at, draft);
          if (value === undefined) return void draft.diagnostics.push({ severity: 'error', at, message: 'The value could not be read.' });
        }
        let token = byPath.get(name);
        if (!token) {
          const extension = node.$extensions?.['com.lattice'];
          token = {
            key: name, path, type: type ?? 'color', values: {}, at,
            ...(typeof node.$description === 'string' && { description: node.$description }),
            ...(node.$deprecated && { deprecated: typeof node.$deprecated === 'string' ? node.$deprecated : 'Deprecated in the source.' }),
            ...(['global', 'semantic', 'component'].includes(extension?.tier) ? { tier: extension.tier } : { tier: ref ? 'semantic' : 'global' }),
          } as DraftToken;
          byPath.set(name, token);
          declared.set(name, type);
        } else if (type && declared.get(name) && declared.get(name) !== type) {
          return void draft.diagnostics.push({ severity: 'error', at, message: `The same token is ${declared.get(name)} in another file and ${type} here.` });
        }
        if (token.values[mode] !== undefined) draft.diagnostics.push({ severity: 'warning', at, message: `Defined twice for the ${mode} theme; the later value is used.` });
        if (ref) pending.push({ token, mode, ref });
        else token.values[mode] = value!;
        return;
      }
      for (const [key, child] of Object.entries(node)) {
        if (key.startsWith('$')) continue;
        if (child && typeof child === 'object' && !Array.isArray(child)) walk(child, [...path, key], type);
        else draft.diagnostics.push({ severity: 'warning', at: `${file.name}: ${[...path, key].join('.')}`, message: 'Not a token or a group, so it is left out.' });
      }
    };
    walk(parsed.value as Record<string, any>, []);
  }

  for (const { token, mode, ref } of pending) token.values[mode] = { ref };
  // An alias without its own type takes the type of what it points at.
  for (const token of byPath.values()) {
    if (declared.get(token.key)) continue;
    let next: DraftToken | undefined = token;
    const seen = new Set<string>();
    while (next && !declared.get(next.key) && !seen.has(next.key)) {
      seen.add(next.key);
      next = byPath.get((Object.values(next.values)[0] as { ref?: string })?.ref ?? '');
    }
    if (next && declared.get(next.key)) token.type = declared.get(next.key)!;
    else draft.diagnostics.push({ severity: 'warning', at: token.at, message: 'Its type cannot be worked out from the alias; it is treated as a colour.' });
  }
  draft.tokens = [...byPath.values()];
  return draft;
}
