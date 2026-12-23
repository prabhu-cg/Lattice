/** Edits to the set of components in a project. Each returns a new bundle and never mutates its input. */
import { emptyCollection, findStarterToken } from '../foundations/index.ts';
import type { Bundle, Component } from '../specification/index.ts';
import { buildComponent, type Template } from './build.ts';
import { collectIds, slug, uniqueId, uniqueName } from './ids.ts';
import { templates } from './templates.ts';

export const timestamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Adds any starter token the component refers to and the project lacks, following aliases. Existing tokens are never changed. */
export function ensureTokens(bundle: Bundle, component: unknown): Bundle {
  const next = structuredClone(bundle);
  const have = new Set(next.tokenCollections.flatMap((c) => c.tokens.map((t) => t.id)));
  const queue = [...JSON.stringify(component).matchAll(/"(tok_[a-z0-9-]+)"/g)].map((m) => m[1]!);
  while (queue.length) {
    const id = queue.pop()!;
    const found = have.has(id) ? undefined : findStarterToken(id);
    if (!found) continue;
    let collection = next.tokenCollections.find((c) => c.category === found.category);
    if (!collection) {
      collection = { ...emptyCollection(found.category), id: uniqueId('col', found.category, collectIds(next)) };
      next.tokenCollections.push(collection);
      next.designSystems[0]?.tokenCollectionIds.push(collection.id);
    }
    // Map starter modes onto the collection's own modes by name.
    const values = Object.fromEntries(
      collection.modes.flatMap((mode) => {
        const own = found.token.values[mode.name === 'dark' ? 'mod_dark' : 'mod_light'] ?? found.token.values[`mod_${found.category}`];
        const value = own ?? found.token.values.mod_light;
        return value === undefined ? [] : [[mode.id, value]];
      }),
    );
    collection.tokens.push({ ...found.token, values });
    have.add(id);
    for (const value of Object.values(values)) if (typeof value === 'object' && 'ref' in value) queue.push(value.ref);
  }
  return next;
}

function insert(bundle: Bundle, component: Component): Bundle {
  return {
    ...bundle,
    components: [...bundle.components, component],
    designSystems: bundle.designSystems.map((s, i) => (i === 0 ? { ...s, componentIds: [...s.componentIds, component.id] } : s)),
  };
}

export function addFromTemplate(bundle: Bundle, templateId: string, now = timestamp()): { bundle: Bundle; component: Component } {
  const template = templates.find((t) => t.id === templateId);
  if (!template) throw new Error(`Unknown template ${templateId}`);
  const name = uniqueName(template.name, bundle.components.map((c) => c.name));
  // Templates that use Button need it in the project.
  let base = bundle;
  for (const needed of template.dependencies ?? []) {
    if (!base.components.some((c) => c.id === `cmp_${slug(needed)}`)) base = addFromTemplate(base, slug(needed), now).bundle;
  }
  const component = buildComponent({ ...template, name } as Template, now);
  return { bundle: insert(ensureTokens(base, component), component), component };
}

export function addBlank(bundle: Bundle, rawName: string, category: Component['category'], now = timestamp()): { bundle: Bundle; component: Component } {
  const clean = rawName.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join('').replace(/^[0-9]+/, '') || 'Component';
  const name = uniqueName(clean, bundle.components.map((c) => c.name));
  const taken = collectIds(bundle);
  const id = uniqueId('cmp', name, taken);
  const key = id.slice(4);
  const component: Component = {
    schemaVersion: '1.1.0', kind: 'Component', id, name, version: '0.1.0', status: 'draft', category,
    description: 'Describe what this component is for.',
    metadata: { createdAt: now, updatedAt: now, tags: [] },
    anatomy: [{ id: uniqueId('part', `${key}-container`, taken), name: 'container', description: 'The outer element.', required: true, layout: 'row' }],
    properties: [], variants: [], states: [], slots: [], events: [], styles: [],
    accessibility: { id: uniqueId('a11y', key, taken), role: 'group', nameSource: 'State where the accessible name comes from.', focus: 'Not focusable.', keyboard: [], requirements: [], contrastPairs: [], announcements: [] },
    responsive: [], implementations: [], dependencies: [],
    documentation: { id: uniqueId('doc', key, taken), summary: 'Summarise when to use this component.', whenToUse: [], whenNotToUse: [], do: [], dont: [], antiPatterns: [], examples: [] },
  };
  return { bundle: insert(bundle, component), component };
}

/** A copy with fresh ids, so both can live in one project. Token references are kept. */
export function duplicateComponent(bundle: Bundle, componentId: string, now = timestamp()): { bundle: Bundle; component: Component } | undefined {
  const source = bundle.components.find((c) => c.id === componentId);
  if (!source) return undefined;
  const name = uniqueName(`${source.name}Copy`, bundle.components.map((c) => c.name));
  const taken = collectIds(bundle);
  const renames = new Map<string, string>();
  for (const id of collectIds(source)) {
    const [prefix, ...rest] = id.split('_');
    const fresh = uniqueId(prefix!, `${rest.join('_')}-copy`, taken);
    taken.add(fresh);
    renames.set(id, fresh);
  }
  const component = JSON.parse(JSON.stringify(source), (_, value) => (typeof value === 'string' ? (renames.get(value) ?? value) : value)) as Component;
  component.name = name;
  component.metadata = { ...component.metadata, createdAt: now, updatedAt: now };
  return { bundle: insert(bundle, component), component };
}

export function removeComponent(bundle: Bundle, componentId: string): Bundle {
  return {
    ...bundle,
    components: bundle.components.filter((c) => c.id !== componentId),
    designSystems: bundle.designSystems.map((s) => ({ ...s, componentIds: s.componentIds.filter((id) => id !== componentId) })),
  };
}

/** Components that would be left with a dangling reference if this one were removed. */
export const usedBy = (bundle: Bundle, componentId: string) =>
  bundle.components.filter((c) => c.id !== componentId && (c.dependencies.some((d) => d.componentId === componentId) || c.slots.some((s) => s.allowedComponentIds?.includes(componentId))));
