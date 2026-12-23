/** CSS custom properties. Only declarations are read; nothing is executed or applied to the page. */
import type { TokenType, TokenValue } from '../../specification/index.ts';
import { fromHex } from '../../tokens/index.ts';
import { emptyDraft, type Draft, type DraftToken, type InputFile } from '../draft.ts';

const round = (n: number) => Math.round(n * 1e6) / 1e6;

function colour(text: string): TokenValue | undefined {
  if (text.startsWith('#')) {
    const eight = text.match(/^#([0-9a-f]{6})([0-9a-f]{2})$/i);
    if (eight) return { ...fromHex(eight[1]!)!, alpha: round(parseInt(eight[2]!, 16) / 255) };
    return fromHex(text);
  }
  const match = text.match(/^(rgb|hsl)a?\(([^()]*)\)$/i);
  if (!match) return undefined;
  const parts = match[2]!.split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return undefined;
  const [a, b, c, alpha] = parts.map((p) => Number(p.replace(/[%a-z]+$/i, '')));
  if (![a, b, c].every(Number.isFinite)) return undefined;
  const extra = alpha === undefined ? {} : { alpha: round(parts[3]!.endsWith('%') ? alpha / 100 : alpha) };
  if (match[1]!.toLowerCase() === 'hsl') return { colorSpace: 'hsl', components: [a!, b!, c!], ...extra };
  const scale = parts[0]!.endsWith('%') ? 100 : 255;
  return { colorSpace: 'srgb', components: [round(a! / scale), round(b! / scale), round(c! / scale)], ...extra };
}

const length = (text: string) => {
  const match = text.match(/^(-?\d*\.?\d+)(px|rem)?$/);
  return match && (match[2] || Number(match[1]) === 0) ? { value: Number(match[1]), unit: (match[2] ?? 'px') as 'px' | 'rem' } : undefined;
};

function infer(name: string, text: string): { type: TokenType; value: TokenValue } | undefined {
  const asColour = colour(text);
  if (asColour) return { type: 'color', value: asColour };
  if (/shadow|elevation/.test(name)) {
    const match = text.match(/^(inset\s+)?((?:-?[\d.]+(?:px|rem)?\s+){2,4})(.+)$/);
    const lengths = match?.[2]!.trim().split(/\s+/).map(length);
    const tint = match && colour(match[3]!.trim());
    if (!match || !tint || !lengths || lengths.some((l) => !l)) return undefined;
    const zero = { value: 0, unit: 'px' as const };
    const [offsetX = zero, offsetY = zero, blur = zero, spread = zero] = lengths;
    return { type: 'shadow', value: { color: tint as never, offsetX, offsetY, blur, spread, ...(match[1] && { inset: true }) } };
  }
  if (/weight/.test(name) && /^([1-9]\d{0,2}|1000)$/.test(text)) return { type: 'fontWeight', value: Number(text) };
  if (/font|family/.test(name) && /[a-z]/i.test(text) && !/^[\d.]|\(/.test(text)) return { type: 'fontFamily', value: text.split(',').map((f) => f.trim().replace(/^["']|["']$/g, '')).filter(Boolean) as [string, ...string[]] };
  const time = text.match(/^(\d*\.?\d+)(ms|s)$/);
  if (time) return { type: 'duration', value: { value: Number(time[1]), unit: time[2] as 'ms' | 's' } };
  const bezier = text.match(/^cubic-bezier\(([^()]*)\)$/);
  if (bezier) {
    const points = bezier[1]!.split(',').map(Number);
    return points.length === 4 && points.every(Number.isFinite) ? { type: 'cubicBezier', value: points as [number, number, number, number] } : undefined;
  }
  if (/^-?\d*\.?\d+$/.test(text) && !/space|size|radius|width|gap/.test(name)) return { type: 'number', value: Number(text) };
  const size = length(text);
  return size ? { type: 'dimension', value: size } : undefined;
}

/** The theme a rule block belongs to, or undefined when it is not a theme block. */
function themeOf(selector: string, media: string): string | undefined {
  const named = selector.match(/\[data-(?:theme|mode|color-scheme)=["']?([\w-]+)["']?\]/)?.[1] ?? selector.match(/^(?::root)?\.(dark|light)$/)?.[1];
  if (named) return named.toLowerCase();
  if (!/^(:root|html|body|:host)$/.test(selector)) return undefined;
  return /prefers-color-scheme:\s*dark/.test(media) ? 'dark' : 'default';
}

export function readCss(files: InputFile[]): Draft {
  const draft = emptyDraft('css');
  const declared = new Map<string, { values: Record<string, string>; file: string }>();
  for (const file of files) {
    const css = file.contents.replace(/\/\*[\s\S]*?\*\//g, '');
    const stack: string[] = [];
    const skipped = new Set<string>();
    let buffer = '';
    const declaration = () => {
      const match = buffer.trim().match(/^(--[\w-]+)\s*:\s*([\s\S]+)$/);
      buffer = '';
      if (!match) return;
      const selectors = (stack.at(-1) ?? '').split(',').map((s) => s.trim());
      const media = stack.filter((s) => s.startsWith('@')).join(' ');
      const theme = selectors.map((s) => themeOf(s, media)).find(Boolean);
      if (!theme) return void skipped.add(stack.at(-1) ?? '');
      const entry = declared.get(match[1]!) ?? { values: {}, file: file.name };
      entry.values[file.mode || theme] = match[2]!.trim().replace(/\s*!important$/, '');
      declared.set(match[1]!, entry);
    };
    for (const char of css) {
      if (char === '{') { stack.push(buffer.trim().replace(/\s+/g, ' ')); buffer = ''; }
      else if (char === '}') { declaration(); stack.pop(); }
      else if (char === ';') declaration();
      else buffer += char;
    }
    for (const selector of skipped) draft.diagnostics.push({ severity: 'warning', at: file.name, message: `Variables under "${selector}" are scoped to part of a page, so they are left out.` });
  }

  // A light block and a bare :root block are the same theme.
  for (const { values } of declared.values()) if (values.light === undefined && values.dark !== undefined && values.default !== undefined) { values.light = values.default; delete values.default; }

  const names = [...declared.keys()];
  const prefix = names.length > 1 ? names[0]!.match(/^--([a-z0-9]+)-/)?.[1] : undefined;
  const shared = prefix && names.every((n) => n.startsWith(`--${prefix}-`)) ? prefix : undefined;
  // Two levels only: hyphens are ambiguous, and deeper guesses would make a token and a group of one name.
  const pathOf = (name: string) => {
    const [first = 'token', ...rest] = name.slice(shared ? shared.length + 3 : 2).split('-').filter(Boolean);
    return rest.length ? [first, rest.join('-')] : [first];
  };

  const tokens = new Map<string, DraftToken>();
  const literalType = (name: string, seen = new Set<string>()): TokenType | undefined => {
    const entry = declared.get(name);
    if (!entry || seen.has(name)) return undefined;
    seen.add(name);
    for (const text of Object.values(entry.values)) {
      const alias = text.match(/^var\(\s*(--[\w-]+)/)?.[1];
      const type = alias ? literalType(alias, seen) : infer(name, text)?.type;
      if (type) return type;
    }
    return undefined;
  };
  for (const [name, entry] of declared) {
    const at = `${entry.file}: ${name}`;
    const type = literalType(name);
    if (!type) {
      draft.diagnostics.push({ severity: 'warning', at, message: `"${Object.values(entry.values)[0]}" is not a supported value (calc(), keywords and gradients are not), so it is left out.` });
      continue;
    }
    const values: Record<string, TokenValue> = {};
    for (const [mode, text] of Object.entries(entry.values)) {
      const alias = text.match(/^var\(\s*(--[\w-]+)\s*(,[\s\S]*)?\)$/);
      if (alias) {
        if (alias[2]) draft.diagnostics.push({ severity: 'warning', at, message: 'The var() fallback is not kept.' });
        values[mode] = { ref: alias[1]! };
      } else {
        const parsed = infer(name, text);
        if (parsed?.type === type) values[mode] = parsed.value;
        else draft.diagnostics.push({ severity: 'warning', at, message: `The ${mode} value "${text}" is not a ${type}, so it is left out.` });
      }
    }
    if (Object.keys(values).length) tokens.set(name, { key: name, path: pathOf(name), type, values, at, tier: Object.values(values).every((v) => typeof v === 'object' && 'ref' in v) ? 'semantic' : 'global' });
  }
  draft.tokens = [...tokens.values()];
  if (!draft.tokens.length) draft.diagnostics.push({ severity: 'error', at: files.map((f) => f.name).join(', '), message: 'No custom properties under :root or a theme selector were found.' });
  return draft;
}
