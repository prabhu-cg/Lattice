/** Turns a compact template description into a canonical Component. */
import { tokenId } from '../foundations/index.ts';
import type { AnatomyPart, Component, ComponentProperty, ComponentSlot, ComponentState, PropertyValue, TokenBinding } from '../specification/index.ts';
import { slug } from './ids.ts';

/** "part css-property token.path" */
export type Bind = string;

export interface Template {
  id: string;
  name: string;
  category: Component['category'];
  description: string;
  role: string;
  nameSource: string;
  focus: string;
  parts: [name: string, description: string, more?: Partial<Pick<AnatomyPart, 'element' | 'layout' | 'required'>> & { parent?: string; items?: string }][];
  props: [name: string, type: 'string' | 'boolean' | 'number' | string[], description: string, value?: PropertyValue, required?: boolean][];
  styles: Bind[];
  variants?: [property: string, label: string, options: Record<string, Bind[]>][];
  states?: [name: ComponentState['name'], description: string, styles?: Bind[], property?: string][];
  slots?: [name: string, part: string, accepts: ComponentSlot['accepts'], required: boolean, description: string, allowed?: string][];
  events?: [name: string, description: string, payload?: ['string' | 'number' | 'boolean', string], suppressedIn?: string[]][];
  keyboard?: [keys: string[], action: string][];
  contrast?: [foreground: string, background: string, ratio: number, context: string][];
  announcements?: [state: string, politeness: 'polite' | 'assertive', message: string][];
  requirements?: [criterion: string, description: string][];
  responsive?: [maxWidth: number, description: string, styles?: Bind[]][];
  dependencies?: string[];
  doc: { summary: string; use: string[]; avoid: string[]; do: string[]; dont: string[]; anti: [string, string, string] };
  examples: [title: string, props: Record<string, PropertyValue>, slots: Record<string, string>][];
}

export function buildComponent(t: Template, now: string): Component {
  const key = slug(t.name);
  const partId = (name: string) => `part_${key}-${slug(name)}`;
  const propId = (name: string) => `prop_${key}-${slug(name)}`;
  const stateId = (name: string) => `state_${key}-${name}`;
  const binds = (list: Bind[] = []): TokenBinding[] =>
    list.map((text) => {
      const [part, property, path] = text.split(' ') as [string, TokenBinding['property'], string];
      return { partId: partId(part), property, tokenId: tokenId(path) };
    });

  return {
    schemaVersion: '1.1.0',
    kind: 'Component',
    id: `cmp_${key}`,
    name: t.name,
    version: '1.0.0',
    status: 'draft',
    category: t.category,
    description: t.description,
    metadata: { createdAt: now, updatedAt: now, tags: [] },
    anatomy: t.parts.map(([name, description, more = {}], i) => ({
      id: partId(name),
      name,
      description,
      required: more.required ?? true,
      ...(i > 0 && { parentId: partId(more.parent ?? t.parts[0]![0]) }),
      ...(more.element && { element: more.element }),
      ...(more.layout && { layout: more.layout }),
      ...(more.items && { itemsPropertyId: propId(more.items) }),
    })) as Component['anatomy'],
    properties: t.props.map(([name, type, description, value, required = false]) => {
      const base = { id: propId(name), name, description, required, since: '1.0.0', ...(value !== undefined && { default: value }) };
      return (Array.isArray(type) ? { ...base, type: 'enum', allowedValues: type.map((v) => ({ value: v })) } : { ...base, type }) as ComponentProperty;
    }),
    variants: (t.variants ?? []).map(([property, label, options]) => ({
      id: `var_${key}-${slug(property)}`,
      name: label,
      propertyId: propId(property),
      since: '1.0.0',
      options: Object.entries(options).map(([value, styles]) => ({ value, styles: binds(styles) })) as Component['variants'][number]['options'],
    })),
    states: (t.states ?? []).map(([name, description, styles, property]) => ({
      id: stateId(name),
      name,
      description,
      trigger: property ? 'property' : 'interaction',
      ...(property && { propertyId: propId(property) }),
      styles: binds(styles),
    })),
    slots: (t.slots ?? []).map(([name, part, accepts, required, description, allowed]) => ({
      id: `slot_${key}-${slug(name)}`,
      name,
      partId: partId(part),
      required,
      description,
      accepts,
      ...(allowed && { allowedComponentIds: [allowed] }),
    })),
    events: (t.events ?? []).map(([name, description, payload, suppressed]) => ({
      id: `evt_${key}-${slug(name)}`,
      name,
      description,
      payload: payload ? [{ name: payload[1], type: payload[0] }] : [],
      ...(suppressed && { suppressedInStateIds: suppressed.map(stateId) }),
    })),
    styles: binds(t.styles),
    accessibility: {
      id: `a11y_${key}`,
      role: t.role,
      nameSource: t.nameSource,
      focus: t.focus,
      keyboard: (t.keyboard ?? []).map(([keys, action]) => ({ keys: keys as [string, ...string[]], action })),
      requirements: (t.requirements ?? []).map(([criterion, description]) => ({ criterion, description })),
      contrastPairs: (t.contrast ?? []).map(([fg, bg, minRatio, context]) => ({ foregroundTokenId: tokenId(fg), backgroundTokenId: tokenId(bg), minRatio, context })),
      announcements: (t.announcements ?? []).map(([state, politeness, message]) => ({ stateId: stateId(state), politeness, message })),
    },
    responsive: (t.responsive ?? []).map(([maxWidth, description, styles]) => ({ maxWidth, description, styles: binds(styles) })),
    implementations: [],
    dependencies: (t.dependencies ?? []).map((name) => ({ id: `dep_${key}-${slug(name)}`, componentId: `cmp_${slug(name)}`, range: '^1.0.0', kind: 'required' })),
    documentation: {
      id: `doc_${key}`,
      summary: t.doc.summary,
      whenToUse: t.doc.use,
      whenNotToUse: t.doc.avoid,
      do: t.doc.do,
      dont: t.doc.dont,
      antiPatterns: [{ title: t.doc.anti[0], problem: t.doc.anti[1], instead: t.doc.anti[2] }],
      examples: t.examples.map(([title, props, slots], i) => ({ id: `ex_${key}-${i + 1}`, title, props, slots })),
    },
  };
}
