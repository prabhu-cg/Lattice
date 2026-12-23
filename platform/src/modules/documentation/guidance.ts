/** Guidance worked out from the specification itself. No model writes it, and it never replaces what a person wrote. */
import type { Bundle, Component } from '../specification/index.ts';

export interface Related {
  id: string;
  name: string;
  why: string;
}

export interface Guidance {
  overview: string;
  usage: string[];
  do: string[];
  dont: string[];
  related: Related[];
}

const listed = (items: string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const code = (text: string) => `\`${text}\``;

export function guidance(bundle: Bundle, component: Component): Guidance {
  const name = component.name;
  const required = [...component.properties.filter((p) => p.required).map((p) => p.name), ...component.slots.filter((s) => s.required).map((s) => s.name)];
  const enums = component.properties.flatMap((p) => (p.type === 'enum' ? [p] : []));
  const flags = component.states.filter((s) => s.trigger === 'property').map((s) => s.name);

  const overview = [
    `${name} is a ${component.status} ${component.category.replace('-', ' ')} component with the ${component.accessibility.role} role.`,
    `It has ${count(component.anatomy.length, 'part')}, ${count(component.properties.length, 'property', 'properties')}, ${count(component.slots.length, 'slot')} and ${count(component.states.length, 'state')}.`,
  ].join(' ');

  const usage = [
    ...(required.length ? [`Always provide ${listed(required.map(code))}.`] : []),
    ...enums.map((p) => `Choose ${code(p.name)} from ${listed(p.allowedValues.map((v) => code(v.value)))}${p.default === undefined ? '' : `; it is ${code(String(p.default))} when not set`}.`),
    ...component.events.map((e) => `Handle ${code(e.name)}: ${e.description}`),
    ...(component.responsive.map((r) => `${r.maxWidth !== undefined ? `Up to ${r.maxWidth}px` : `From ${r.minWidth}px`}: ${r.description}`)),
  ];

  const rules = component.accessibility.requirements.map((r) => `Meet ${r.criterion}: ${r.description}`);
  const doList = [
    ...(component.accessibility.nameSource ? [`Give it an accessible name. Source: ${component.accessibility.nameSource}`] : []),
    ...(component.accessibility.keyboard.length ? [`Keep it usable with ${listed([...new Set(component.accessibility.keyboard.flatMap((k) => k.keys))])}.`] : []),
    ...rules,
  ];
  const suppressed = component.events.flatMap((e) => {
    const names = (e.suppressedInStateIds ?? []).flatMap((id) => component.states.find((s) => s.id === id)?.name ?? []);
    return names.length ? [`Do not rely on ${code(e.name)} while the component is ${listed(names)}; it is not raised.`] : [];
  });
  const deprecated = component.properties.filter((p) => p.deprecated).map((p) => `Do not use ${code(p.name)}; it is deprecated. ${p.deprecated!.reason}`);
  const dont = [
    ...suppressed,
    ...deprecated,
    ...(component.styles.length ? ['Do not override its token-bound styles with literal values; change the token instead.'] : []),
    ...(flags.length > 1 ? [`Do not assume ${listed(flags)} can be combined; the specification does not say.`] : []),
  ];

  const related = new Map<string, Related>();
  const relate = (other: Component | undefined, why: string) => {
    if (other && other.id !== component.id && !related.has(other.id)) related.set(other.id, { id: other.id, name: other.name, why });
  };
  const byId = (id: string) => bundle.components.find((c) => c.id === id);
  for (const d of component.dependencies) relate(byId(d.componentId), 'Used by this component.');
  for (const s of component.slots) for (const id of s.allowedComponentIds ?? []) relate(byId(id), `Goes in the ${s.name} slot.`);
  for (const other of bundle.components) {
    if (other.dependencies.some((d) => d.componentId === component.id) || other.slots.some((s) => s.allowedComponentIds?.includes(component.id))) relate(other, 'Uses this component.');
  }
  for (const other of bundle.components) if (other.category === component.category) relate(other, 'Same category.');

  return { overview, usage, do: doList, dont, related: [...related.values()] };
}
