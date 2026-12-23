/** Edits inside one component that carry their references with them, so nothing is left dangling. */
import type { Component } from '../specification/index.ts';

const edit = (component: Component, change: (draft: any) => void): Component => {
  const draft = structuredClone(component);
  change(draft);
  return draft;
};

const renameKey = (record: Record<string, unknown>, from: string, to: string) => {
  if (!(from in record)) return;
  record[to] = record[from];
  delete record[from];
};

const bindingLists = (c: any): any[][] => [c.styles, ...c.variants.flatMap((v: any) => v.options.map((o: any) => o.styles)), ...c.states.map((s: any) => s.styles), ...c.responsive.map((r: any) => r.styles)];

export const removePart = (component: Component, id: string) =>
  edit(component, (c) => {
    const part = c.anatomy.find((p: any) => p.id === id);
    if (!part) return;
    c.anatomy = c.anatomy.filter((p: any) => p.id !== id);
    for (const child of c.anatomy) {
      if (child.parentId !== id) continue;
      if (part.parentId) child.parentId = part.parentId;
      else delete child.parentId;
    }
    for (const list of bindingLists(c)) list.splice(0, list.length, ...list.filter((b) => b.partId !== id));
    for (const slot of c.slots.filter((s: any) => s.partId === id)) for (const e of c.documentation.examples) delete e.slots[slot.name];
    c.slots = c.slots.filter((s: any) => s.partId !== id);
  });

export const renameProperty = (component: Component, id: string, name: string) =>
  edit(component, (c) => {
    const property = c.properties.find((p: any) => p.id === id);
    if (!property || property.name === name) return;
    for (const e of c.documentation.examples) renameKey(e.props, property.name, name);
    property.name = name;
  });

const dropStates = (c: any, ids: string[]) => {
  c.states = c.states.filter((s: any) => !ids.includes(s.id));
  c.accessibility.announcements = c.accessibility.announcements.filter((a: any) => !ids.includes(a.stateId));
  for (const event of c.events) if (event.suppressedInStateIds) event.suppressedInStateIds = event.suppressedInStateIds.filter((s: string) => !ids.includes(s));
};

export const removeState = (component: Component, id: string) => edit(component, (c) => dropStates(c, [id]));

export const removeProperty = (component: Component, id: string) =>
  edit(component, (c) => {
    const property = c.properties.find((p: any) => p.id === id);
    if (!property) return;
    c.properties = c.properties.filter((p: any) => p.id !== id);
    c.variants = c.variants.filter((v: any) => v.propertyId !== id);
    dropStates(c, c.states.filter((s: any) => s.propertyId === id).map((s: any) => s.id));
    for (const part of c.anatomy) if (part.itemsPropertyId === id) delete part.itemsPropertyId;
    for (const e of c.documentation.examples) delete e.props[property.name];
  });

/** Replaces the allowed values of an enum property, keeping variant styling for values that remain. */
export const setAllowedValues = (component: Component, id: string, values: string[]) =>
  edit(component, (c) => {
    const property = c.properties.find((p: any) => p.id === id);
    const next = [...new Set(values.map((v) => v.trim()).filter(Boolean))];
    if (!property || property.type !== 'enum' || !next.length) return;
    property.allowedValues = next.map((value) => property.allowedValues.find((v: any) => v.value === value) ?? { value });
    if (property.default !== undefined && !next.includes(property.default)) property.default = next[0];
    for (const variant of c.variants.filter((v: any) => v.propertyId === id)) variant.options = next.map((value) => variant.options.find((o: any) => o.value === value) ?? { value, styles: [] });
    for (const e of c.documentation.examples) if (property.name in e.props && !next.includes(e.props[property.name])) delete e.props[property.name];
  });

/** Changing type starts the property again: old defaults, variants and example values would no longer fit. */
export const setPropertyType = (component: Component, id: string, type: 'string' | 'boolean' | 'number' | 'enum') =>
  edit(component, (c) => {
    const index = c.properties.findIndex((p: any) => p.id === id);
    const old = c.properties[index];
    if (!old || old.type === type) return;
    const { default: _d, allowedValues: _a, minimum: _min, maximum: _max, ...base } = old;
    c.properties[index] = { ...base, type, ...(type === 'enum' && { allowedValues: [{ value: 'option' }] }) };
    if (type !== 'enum') c.variants = c.variants.filter((v: any) => v.propertyId !== id);
    else for (const variant of c.variants) if (variant.propertyId === id) variant.options = [{ value: 'option', styles: [] }];
    for (const e of c.documentation.examples) delete e.props[old.name];
  });

export const renameSlot = (component: Component, id: string, name: string) =>
  edit(component, (c) => {
    const slot = c.slots.find((s: any) => s.id === id);
    if (!slot || slot.name === name) return;
    for (const e of c.documentation.examples) renameKey(e.slots, slot.name, name);
    slot.name = name;
  });

export const removeSlot = (component: Component, id: string) =>
  edit(component, (c) => {
    const slot = c.slots.find((s: any) => s.id === id);
    if (!slot) return;
    c.slots = c.slots.filter((s: any) => s.id !== id);
    for (const e of c.documentation.examples) delete e.slots[slot.name];
  });
