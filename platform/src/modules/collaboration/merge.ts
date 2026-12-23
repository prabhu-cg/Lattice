/**
 * Three-way merge of two people's edits to the same project. Entities are matched
 * by id, so work on different things combines on its own. Where both changed the
 * same value differently, nothing is guessed: it is returned as a conflict.
 */
import { canonical, type Bundle } from '../specification/index.ts';

export type Side = 'mine' | 'theirs';

export interface Conflict {
  /** Stable key for choosing a side. */
  path: string;
  /** For people: the names of the things on the way to the value. */
  label: string;
  base: unknown;
  mine: unknown;
  theirs: unknown;
}

export interface Merged {
  bundle: Bundle;
  /** Unresolved. `bundle` holds "mine" for each until a side is chosen. */
  conflicts: Conflict[];
}

const same = (a: unknown, b: unknown) => (a === undefined || b === undefined ? a === b : canonical(a) === canonical(b));
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** What identifies an entry of a list, if anything does. */
const keyOf = (item: unknown): string | undefined => {
  if (typeof item === 'string') return /^[a-z0-9]+_[a-z0-9-]+$/.test(item) ? item : undefined;
  if (!isObject(item)) return undefined;
  const key = item.id ?? item.tokenId ?? (item.componentId && isObject(item.variant) ? `${String(item.componentId)}:${String(item.variant.id)}` : undefined);
  return typeof key === 'string' ? key : undefined;
};
const keyed = (list: unknown[]) => {
  const keys = list.map(keyOf);
  return keys.every((k) => k !== undefined) && new Set(keys).size === keys.length;
};

export function merge(base: Bundle, mine: Bundle, theirs: Bundle, choices: Record<string, Side> = {}): Merged {
  const conflicts: Conflict[] = [];

  const value = (b: unknown, m: unknown, t: unknown, path: string, label: string[], key: string): unknown => {
    if (same(m, t)) return m;
    if (same(b, m)) return t;
    if (same(b, t)) return m;
    // Bookkeeping that both sides always touch.
    if (key === 'updatedAt' && typeof m === 'string' && typeof t === 'string') return m > t ? m : t;
    if (key === 'revision' && typeof m === 'number' && typeof t === 'number') return Math.max(m, t);
    if (isObject(m) && isObject(t)) {
      const from = isObject(b) ? b : {};
      const out: Record<string, unknown> = {};
      for (const k of new Set([...Object.keys(m), ...Object.keys(t)])) {
        const name = typeof m.name === 'string' && k !== 'name' ? [...label, m.name] : label;
        const merged = value(from[k], m[k], t[k], `${path}/${k}`, [...new Set(name)], k);
        if (merged !== undefined) out[k] = merged;
      }
      return out;
    }
    if (Array.isArray(m) && Array.isArray(t) && keyed(m) && keyed(t) && (b === undefined || (Array.isArray(b) && keyed(b)))) {
      const index = (list: unknown[]) => new Map(list.map((item) => [keyOf(item)!, item]));
      const [was, ours, other] = [index((b as unknown[]) ?? []), index(m), index(t)];
      // Keep my order, then whatever they added.
      return [...new Set([...ours.keys(), ...other.keys()])].flatMap((id) => {
        const item = ours.get(id) ?? other.get(id);
        const name = isObject(item) && typeof item.name === 'string' ? item.name : id;
        const merged = value(was.get(id), ours.get(id), other.get(id), `${path}/${id}`, [...label, name], '');
        return merged === undefined ? [] : [merged];
      });
    }
    const choice = choices[path];
    if (choice) return choice === 'mine' ? m : t;
    conflicts.push({ path, label: [...new Set([...label, ...(key ? [key] : [])])].join(' › '), base: b, mine: m, theirs: t });
    return m;
  };

  return { bundle: value(base, mine, theirs, '', [], '') as Bundle, conflicts };
}
