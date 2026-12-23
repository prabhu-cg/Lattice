/** What changed between two snapshots, and how much it matters to someone who depends on them. */
import semver from 'semver';
import { canonical, type Bundle, type Component, type Token } from '../specification/index.ts';
import type { Change, Level } from './types.ts';

const rank: Record<Level, number> = { patch: 1, minor: 2, major: 3 };
export const highest = (levels: Level[]): Level | undefined => levels.sort((a, b) => rank[b] - rank[a])[0];
export const atLeast = (actual: Level, required: Level) => rank[actual] >= rank[required];

export { canonical };
const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);

/** Component content without its version number and timestamps. */
export const content = (c: Component) => ({ ...c, schemaVersion: undefined, version: undefined, metadata: { ...c.metadata, createdAt: undefined, updatedAt: undefined } });

type Note = [Level, string];

function byId<T extends { id: string }>(before: T[], after: T[]) {
  const old = new Map(before.map((x) => [x.id, x]));
  const next = new Map(after.map((x) => [x.id, x]));
  return {
    removed: before.filter((x) => !next.has(x.id)),
    added: after.filter((x) => !old.has(x.id)),
    kept: after.flatMap((x) => (old.has(x.id) ? [[old.get(x.id)!, x] as const] : [])),
  };
}

function componentNotes(a: Component, b: Component): Note[] {
  const notes: Note[] = [];
  const note = (level: Level, text: string) => notes.push([level, text]);
  if (a.name !== b.name) note('major', `Renamed from ${a.name}.`);

  const props = byId(a.properties, b.properties);
  for (const p of props.removed) note('major', `Property "${p.name}" removed.`);
  for (const p of props.added) note(p.required ? 'major' : 'minor', `${p.required ? 'Required property' : 'Property'} "${p.name}" added.`);
  for (const [x, y] of props.kept) {
    if (x.name !== y.name) note('major', `Property "${x.name}" renamed to "${y.name}".`);
    if (x.type !== y.type) note('major', `Property "${y.name}" changed type from ${x.type} to ${y.type}.`);
    if (!x.required && y.required) note('major', `Property "${y.name}" is now required.`);
    if (!same(x.default, y.default)) note('major', `Default of "${y.name}" changed.`);
    if (x.type === 'enum' && y.type === 'enum') {
      const old = x.allowedValues.map((v) => v.value);
      const now = y.allowedValues.map((v) => v.value);
      for (const v of old.filter((v) => !now.includes(v))) note('major', `Value "${v}" of "${y.name}" removed.`);
      for (const v of now.filter((v) => !old.includes(v))) note('minor', `Value "${v}" added to "${y.name}".`);
    }
    if (x.type === 'number' && y.type === 'number' && ((y.minimum ?? -Infinity) > (x.minimum ?? -Infinity) || (y.maximum ?? Infinity) < (x.maximum ?? Infinity))) note('major', `Range of "${y.name}" narrowed.`);
    if (!x.deprecated && y.deprecated) note('minor', `Property "${y.name}" deprecated: ${y.deprecated.reason}`);
  }

  const slots = byId(a.slots, b.slots);
  for (const s of slots.removed) note('major', `Slot "${s.name}" removed.`);
  for (const s of slots.added) note(s.required ? 'major' : 'minor', `${s.required ? 'Required slot' : 'Slot'} "${s.name}" added.`);
  for (const [x, y] of slots.kept) {
    if (x.name !== y.name) note('major', `Slot "${x.name}" renamed to "${y.name}".`);
    if (!x.required && y.required) note('major', `Slot "${y.name}" is now required.`);
    if (x.accepts.some((k) => !y.accepts.includes(k))) note('major', `Slot "${y.name}" accepts less than before.`);
  }

  const events = byId(a.events, b.events);
  for (const e of events.removed) note('major', `Event "${e.name}" removed.`);
  for (const e of events.added) note('minor', `Event "${e.name}" added.`);
  for (const [x, y] of events.kept) if (x.name !== y.name || !same(x.payload, y.payload)) note('major', `Event "${x.name}" changed its name or payload.`);

  for (const [label, key] of [['Part', 'anatomy'], ['State', 'states'], ['Variant', 'variants']] as const) {
    const items = byId<{ id: string; name: string }>(a[key], b[key]);
    for (const x of items.removed) note('major', `${label} "${x.name}" removed.`);
    for (const x of items.added) note('minor', `${label} "${x.name}" added.`);
  }

  if (a.accessibility.role !== b.accessibility.role) note('major', `Role changed from ${a.accessibility.role} to ${b.accessibility.role}.`);
  const keys = (c: Component) => c.accessibility.keyboard.flatMap((k) => k.keys);
  for (const k of keys(a).filter((k) => !keys(b).includes(k))) note('major', `Keyboard support for ${k} removed.`);

  if (a.status !== b.status) note(b.status === 'deprecated' ? 'minor' : 'patch', `Status changed from ${a.status} to ${b.status}.`);
  for (const d of b.dependencies) {
    const old = a.dependencies.find((o) => o.componentId === d.componentId);
    if (!old) note('minor', `Dependency on ${d.componentId} added.`);
    else if (old.range !== d.range) note('patch', `Now requires ${d.componentId} ${d.range}.`);
  }
  return notes;
}

const tokenName = (t: Token) => t.path.join('.');

export function compare(before: Bundle | undefined, after: Bundle): Change[] {
  const changes: Change[] = [];
  const [was, is] = [before?.designSystems[0], after.designSystems[0]];
  if (was && is) {
    const notes: Note[] = [];
    if (was.cssPrefix !== is.cssPrefix) notes.push(['major', `CSS prefix changed from "${was.cssPrefix}" to "${is.cssPrefix}"; every CSS variable is renamed.`]);
    if (was.name !== is.name || was.description !== is.description) notes.push(['patch', 'Name or description changed.']);
    if (notes.length) changes.push({ kind: 'system', id: is.id, name: is.name, type: 'changed', level: highest(notes.map((n) => n[0]))!, details: notes.map((n) => n[1]) });
  }
  const components = byId(before?.components ?? [], after.components);
  for (const c of components.removed) changes.push({ kind: 'component', id: c.id, name: c.name, type: 'removed', level: 'major', details: ['Component removed.'] });
  for (const c of components.added) changes.push({ kind: 'component', id: c.id, name: c.name, type: 'added', level: 'minor', details: ['New component.'] });
  for (const [a, b] of components.kept) {
    if (same(content(a), content(b))) continue;
    const notes = componentNotes(a, b);
    if (!notes.length) notes.push(['patch', 'Description, documentation or styling changed.']);
    changes.push({ kind: 'component', id: b.id, name: b.name, type: a.status !== 'deprecated' && b.status === 'deprecated' ? 'deprecated' : 'changed', level: highest(notes.map((n) => n[0]))!, details: notes.map((n) => n[1]) });
  }

  const brands = byId(before?.brands ?? [], after.brands ?? []);
  for (const b of brands.removed) changes.push({ kind: 'brand', id: b.id, name: b.name, type: 'removed', level: 'major', details: ['Brand removed.'] });
  for (const b of brands.added) if (before) changes.push({ kind: 'brand', id: b.id, name: b.name, type: 'added', level: 'minor', details: ['New brand.'] });
  for (const [a, b] of brands.kept) {
    if (same(a, b)) continue;
    const dropped = a.variants.some((v) => !b.variants.some((w) => w.componentId === v.componentId && w.variant.id === v.variant.id));
    changes.push({ kind: 'brand', id: b.id, name: b.name, type: 'changed', level: dropped ? 'major' : 'minor', details: [dropped ? 'A brand variant was removed.' : 'Theme overrides or variants changed.'] });
  }

  const all = (bundle: Bundle | undefined) => bundle?.tokenCollections.flatMap((c) => c.tokens.map((token) => ({ id: token.id as string, token, values: Object.fromEntries(Object.entries(token.values).map(([mode, v]) => [c.modes.find((m) => m.id === mode)?.name ?? mode, v])) }))) ?? [];
  const tokens = byId(all(before), all(after));
  for (const t of tokens.removed) changes.push({ kind: 'token', id: t.id, name: tokenName(t.token), type: 'removed', level: 'major', details: ['Token removed.'] });
  for (const t of tokens.added) changes.push({ kind: 'token', id: t.id, name: tokenName(t.token), type: 'added', level: 'minor', details: ['New token.'] });
  for (const [a, b] of tokens.kept) {
    const notes: Note[] = [];
    if (tokenName(a.token) !== tokenName(b.token)) notes.push(['major', `Renamed from ${tokenName(a.token)}; its CSS variable changes.`]);
    if (a.token.type !== b.token.type) notes.push(['major', `Type changed from ${a.token.type} to ${b.token.type}.`]);
    for (const mode of Object.keys(a.values).filter((m) => !(m in b.values))) notes.push(['major', `The ${mode} theme value was removed.`]);
    if (!same(a.values, b.values)) notes.push(['minor', 'Value changed.']);
    const deprecated = !a.token.deprecated && b.token.deprecated;
    if (deprecated) notes.push(['minor', `Deprecated: ${b.token.deprecated!.reason}`]);
    if (!notes.length && !same({ ...a.token, values: 0, since: 0 }, { ...b.token, values: 0, since: 0 })) notes.push(['patch', 'Description or tier changed.']);
    if (notes.length) changes.push({ kind: 'token', id: b.id, name: tokenName(b.token), type: deprecated ? 'deprecated' : 'changed', level: highest(notes.map((n) => n[0]))!, details: notes.map((n) => n[1]) });
  }
  return changes;
}

/** The lowest version that honestly describes a change of this size. */
export const nextVersion = (from: string, level: Level) => semver.inc(from, level)!;
