/** What every adapter produces: canonical tokens and components, waiting to be reviewed. */
import type { AnatomyPart, Component, ComponentProperty, PropertyValue, Token, TokenType, TokenValue } from '../specification/index.ts';
import { slug, uniqueId } from '../studio/index.ts';

export const sources = ['dtcg', 'lattice', 'storybook', 'typescript', 'css', 'figma'] as const;
export type SourceId = (typeof sources)[number];

export interface InputFile {
  name: string;
  contents: string;
  /** Token files only: the theme this file holds, when the name does not say. */
  mode?: string;
}

export interface Diagnostic {
  severity: 'error' | 'warning';
  message: string;
  /** File or entity the message is about. */
  at: string;
}

export interface DraftToken {
  /** How other drafted entities refer to this token. */
  key: string;
  path: string[];
  type: TokenType;
  description?: string;
  deprecated?: string;
  tier?: Token['tier'];
  /** By mode name. An alias names another draft token's key. */
  values: Record<string, TokenValue>;
  at: string;
}

export interface DraftComponent {
  /** The component's id inside the draft; dependencies refer to it. */
  key: string;
  component: Component;
  /** Facts the source did not give, filled with a clearly marked placeholder. */
  missing: string[];
  unsupported: string[];
  at: string;
}

export interface Draft {
  source: SourceId;
  tokens: DraftToken[];
  components: DraftComponent[];
  diagnostics: Diagnostic[];
}

export const emptyDraft = (source: SourceId): Draft => ({ source, tokens: [], components: [], diagnostics: [] });

export const NO_DESCRIPTION = 'No description in the source.';
export const NO_A11Y = 'Not described by the source.';

export const pascal = (text: string) => text.replace(/[^A-Za-z0-9]+/g, ' ').split(' ').filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join('').replace(/^[0-9]+/, '') || 'Component';
export const camel = (text: string) => {
  const p = pascal(text);
  return p[0]!.toLowerCase() + p.slice(1);
};

const categories: [RegExp, Component['category']][] = [
  [/dialog|modal|drawer|popover|tooltip|sheet/i, 'overlay'],
  [/tab|breadcrumb|nav|menu|pagination|link|sidebar|stepper/i, 'navigation'],
  [/alert|toast|banner|progress|spinner|skeleton|notification/i, 'feedback'],
  [/input|select|checkbox|radio|switch|slider|field|textarea|form|picker|combobox|upload/i, 'forms'],
  [/button|action|fab/i, 'actions'],
  [/table|list|badge|avatar|chip|tag|stat|chart|calendar|tree/i, 'data-display'],
];
/** A guess from the name, always reported as one so it can be changed. */
export const guessCategory = (name: string): Component['category'] => categories.find(([pattern]) => pattern.test(name))?.[1] ?? 'layout';

export interface PropertyInput {
  name: string;
  type: 'string' | 'number' | 'boolean' | string[];
  description?: string;
  required?: boolean;
  default?: PropertyValue;
}

export interface ComponentInput {
  name: string;
  description?: string;
  category?: Component['category'];
  version?: string;
  props?: PropertyInput[];
  slots?: { name: string; accepts?: 'text' | 'icon' | 'component'; description?: string; required?: boolean }[];
  events?: { name: string; description?: string }[];
  parts?: { name: string; description?: string }[];
  notes?: string;
  dependencyKeys?: string[];
  examples?: { title: string; props: Record<string, PropertyValue> }[];
}

const stateProps = ['disabled', 'loading', 'invalid', 'checked', 'selected', 'expanded', 'read-only'] as const;

/** Builds a valid component from the little a foreign source says, marking everything it did not say. */
export function draftComponent(input: ComponentInput, source: SourceId, at: string, now: string): DraftComponent {
  const name = pascal(input.name);
  const key = slug(name);
  const taken = new Set<string>();
  const id = (prefix: string, base: string) => {
    const next = uniqueId(prefix, `${key}-${base}`, taken);
    taken.add(next);
    return next;
  };
  const missing: string[] = [];
  const unsupported: string[] = [];
  const description = input.description?.trim();
  if (!description) missing.push('description');

  const properties: ComponentProperty[] = [];
  for (const p of input.props ?? []) {
    const propName = /^[a-z][a-zA-Z0-9]*$/.test(p.name) ? p.name : camel(p.name);
    if (properties.some((o) => o.name === propName)) {
      unsupported.push(`${p.name}: a second property with the same name`);
      continue;
    }
    const base = { id: id('prop', propName), name: propName, description: p.description?.trim() || NO_DESCRIPTION, required: p.required ?? false, since: '1.0.0' };
    if (Array.isArray(p.type)) {
      const values = [...new Set(p.type.filter(Boolean))];
      if (!values.length) {
        unsupported.push(`${p.name}: a list with no values`);
        continue;
      }
      properties.push({ ...base, type: 'enum', allowedValues: values.map((value) => ({ value })) as [{ value: string }], ...(values.includes(p.default as string) && { default: p.default as string }) });
    } else {
      properties.push({ ...base, type: p.type, ...(typeof p.default === p.type && { default: p.default }) } as ComponentProperty);
    }
  }
  if (properties.some((p) => p.description === NO_DESCRIPTION)) missing.push('property descriptions');

  const rootId = id('part', 'container');
  const anatomy: AnatomyPart[] = [{ id: rootId, name: 'container', description: 'The outer element.', required: true, layout: 'row' }];
  const addPart = (partName: string, about: string, element?: AnatomyPart['element']) => {
    const found = anatomy.find((a) => a.name === partName);
    if (found) return found.id;
    const partId = id('part', partName);
    anatomy.push({ id: partId, name: partName, description: about, required: false, parentId: rootId, ...(element && { element }) });
    return partId;
  };
  for (const part of input.parts ?? []) addPart(camel(part.name), part.description || NO_DESCRIPTION);
  const slots = (input.slots ?? []).map((s) => {
    const accepts = s.accepts ?? 'component';
    const slotName = camel(s.name);
    return { id: id('slot', slotName), name: slotName, partId: addPart(slotName, s.description || NO_DESCRIPTION, accepts === 'component' ? undefined : accepts === 'icon' ? 'icon' : 'text'), required: s.required ?? false, description: s.description || NO_DESCRIPTION, accepts: [accepts] as [typeof accepts] };
  });

  const states = stateProps.flatMap((state) => {
    const prop = properties.find((p) => p.type === 'boolean' && p.name.toLowerCase() === state.replace('-', ''));
    return prop ? [{ id: id('state', state), name: state, description: `Set by ${prop.name}.`, trigger: 'property' as const, propertyId: prop.id, styles: [] }] : [];
  });
  missing.push('accessibility', 'usage guidance');
  const announcements = states.filter((s) => s.name === 'loading').map((s) => ({ stateId: s.id, politeness: 'polite' as const, message: 'Loading' }));

  const component: Component = {
    schemaVersion: '1.1.0', kind: 'Component', id: `cmp_${key}`, name, version: input.version ?? '1.0.0', status: 'draft', category: input.category ?? guessCategory(name),
    description: description || NO_DESCRIPTION,
    metadata: { createdAt: now, updatedAt: now, tags: ['imported', source] },
    anatomy: anatomy as Component['anatomy'],
    properties,
    variants: properties.flatMap((p) => (p.type === 'enum' ? [{ id: id('var', p.name), name: p.name[0]!.toUpperCase() + p.name.slice(1), propertyId: p.id, since: '1.0.0', options: p.allowedValues.map((v) => ({ value: v.value, styles: [] })) as unknown as Component['variants'][number]['options'] }] : [])),
    states,
    slots,
    events: (input.events ?? []).map((e) => ({ id: id('evt', camel(e.name)), name: camel(e.name), description: e.description?.trim() || NO_DESCRIPTION, payload: [] })),
    styles: [],
    accessibility: { id: `a11y_${key}`, role: 'group', nameSource: NO_A11Y, focus: NO_A11Y, keyboard: [], requirements: [], contrastPairs: [], announcements },
    responsive: [], implementations: [],
    dependencies: (input.dependencyKeys ?? []).map((target) => ({ id: id('dep', target.replace(/^cmp_/, '')), componentId: target, range: '*', kind: 'optional' })),
    documentation: {
      id: `doc_${key}`, summary: description?.split('\n')[0] || NO_DESCRIPTION, whenToUse: [], whenNotToUse: [], do: [], dont: [], antiPatterns: [],
      examples: (input.examples ?? []).map((e, i) => ({ id: `ex_${key}-${i + 1}`, title: e.title, props: e.props, slots: {} })),
      ...(input.notes && { supplementary: input.notes.slice(0, 20000) }),
    },
  };
  return { key: component.id, component, missing, unsupported, at };
}
