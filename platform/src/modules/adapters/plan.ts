/** What a specification means for markup and styling, independent of any framework. */
import { cssVarName } from '../export/index.ts';
import type { AnatomyPart, Bundle, Component, ComponentEvent, ComponentProperty, ComponentSlot, TokenBinding } from '../specification/index.ts';

export const kebab = (text: string) => text.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'part';
export const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const oneLine = (text: string) => text.replace(/\*\//g, '* /').replace(/-->/g, '-- >').replace(/\s+/g, ' ').trim();
/** A JavaScript literal that is also safe inside a .vue script block. */
export const literal = (value: unknown) => (typeof value === 'string' ? `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, '\\n').replace(/</g, '\\u003c')}'` : String(value));

export interface Property {
  spec: ComponentProperty;
  /** The name in the framework, after the implementation's propMap. */
  name: string;
  type: string;
}

export type Kind = 'box' | 'text' | 'heading' | 'icon' | 'input' | 'checkbox' | 'radio' | 'select' | 'list';

export interface Node {
  part: AnatomyPart;
  className: string;
  kind: Kind;
  root: boolean;
  slot?: ComponentSlot;
  /** A property shown as this part's text. */
  text?: Property;
  children: Node[];
}

export interface Plan {
  component: Component;
  name: string;
  block: string;
  root: Node;
  nodes: Node[];
  properties: Property[];
  role: string;
  property(spec: string): Property | undefined;
  event(name: string): ComponentEvent | undefined;
  /** Events the generated code raises, and from where. */
  wired: Map<string, string>;
  dismissible: boolean;
  announcement?: { property: Property; message: string; politeness: string };
  notes: string[];
}

export function plan(component: Component, framework: 'react' | 'vue'): Plan {
  const implementation = component.implementations.find((i) => i.framework === framework);
  const name = /^[A-Z][A-Za-z0-9]*$/.test(implementation?.exportName ?? '') ? implementation!.exportName : component.name;
  const block = `lx-${kebab(component.name)}`;
  const properties: Property[] = component.properties.map((spec) => {
    const mapped = implementation?.propMap?.[spec.name];
    return { spec, name: mapped && /^[a-z][A-Za-z0-9]*$/.test(mapped) ? mapped : spec.name, type: spec.type === 'enum' ? spec.allowedValues.map((v) => literal(v.value)).join(' | ') : spec.type };
  });
  const property = (specName: string) => properties.find((p) => p.spec.name === specName);
  const event = (eventName: string) => component.events.find((e) => e.name === eventName);
  const notes: string[] = [];

  const build = (part: AnatomyPart, root: boolean): Node => {
    const slot = component.slots.find((s) => s.partId === part.id);
    const text = slot ? undefined : properties.find((p) => p.spec.name === part.name && p.spec.type === 'string');
    const element = (part.element ?? 'box') as Kind;
    const holdsComponents = slot?.accepts.includes('component');
    return {
      part, root, slot, text, kind: holdsComponents ? 'box' : element,
      className: root ? block : `${block}__${kebab(part.name)}`,
      children: component.anatomy.filter((child) => child.parentId === part.id).map((child) => build(child, false)),
    };
  };
  const tops = component.anatomy.filter((p) => !p.parentId || !component.anatomy.some((q) => q.id === p.parentId));
  const root = tops.length === 1 ? build(tops[0]!, true) : { part: { id: 'part_root', name: 'root', description: '', required: true, layout: 'column' } as AnatomyPart, className: block, kind: 'box' as const, root: true, children: tops.map((p) => build(p, false)) };
  const nodes: Node[] = [];
  const walk = (node: Node) => { nodes.push(node); node.children.forEach(walk); };
  walk(root);

  const role = component.accessibility.role.replace(/[^a-z]/g, '') || 'group';
  const wired = new Map<string, string>();
  const has = (kind: Kind) => nodes.some((n) => n.kind === kind);
  if (event('press') && role === 'button') wired.set('press', 'click on the root button');
  if (event('valueChange') && (has('input') || has('select'))) wired.set('valueChange', 'change on the native control');
  if (event('checkedChange') && has('checkbox')) wired.set('checkedChange', 'change on the checkbox');
  if (event('select') && has('radio')) wired.set('select', 'change on the radio');
  if (event('selectionChange') && has('list')) wired.set('selectionChange', 'activating an item, or moving to it with the arrow keys');
  const dismissible = Boolean(event('dismiss'));
  if (dismissible) wired.set('dismiss', 'the Escape key');
  for (const e of component.events) if (!wired.has(e.name)) notes.push(`The "${e.name}" event is declared but nothing in the generated markup raises it.`);

  const first = component.accessibility.announcements[0];
  const state = first && component.states.find((s) => s.id === first.stateId);
  const stateProp = state?.propertyId ? properties.find((p) => p.spec.id === state.propertyId) : undefined;
  const announcement = first && stateProp ? { property: stateProp, message: first.message, politeness: first.politeness } : undefined;

  if (has('select')) notes.push('The specification lists no options for the select; pass <option> elements as its content.');
  if (role === 'dialog') notes.push('Focus trapping, initial focus and making the page behind inert are not generated. Use a native <dialog> or a tested headless primitive.');
  for (const s of component.slots) if (s.allowedComponentIds?.length) notes.push(`The "${s.name}" slot should hold only the specified components; the framework cannot enforce that.`);

  return { component, name, block, root, nodes, properties, role, property, event, wired, dismissible, ...(announcement && { announcement }), notes };
}

export function stylesheet(bundle: Bundle, p: Plan): string {
  const { component, block, root } = p;
  const prefix = bundle.designSystems[0]?.cssPrefix;
  const vars = new Map(bundle.tokenCollections.flatMap((c) => c.tokens.map((t) => [t.id as string, cssVarName(prefix, t.path)] as const)));
  const nodeOf = new Map(p.nodes.map((n) => [n.part.id as string, n]));
  const native = (n: Node) => ['input', 'checkbox', 'radio', 'select'].includes(n.kind) || (n.root && p.role === 'button');
  const rules: string[] = [];
  const rule = (selector: string, lines: string[], indent = '') => {
    if (lines.length) rules.push(`${indent}${selector} {\n${lines.map((l) => `${indent}  ${l}`).join('\n')}\n${indent}}`);
  };
  const select = (n: Node, condition = '') => (n.root ? `.${block}${condition}` : condition ? `.${block}${condition} .${n.className}` : `.${n.className}`);
  const grouped = (bindings: TokenBinding[], selector: (n: Node) => string, indent = '') => {
    const byPart = new Map<string, string[]>();
    for (const b of bindings) {
      const variable = vars.get(b.tokenId);
      if (!variable || !nodeOf.has(b.partId)) continue;
      const lines = byPart.get(b.partId) ?? [];
      lines.push(`${b.property === 'typography' ? 'font' : b.property}: var(${variable});`);
      if (b.property === 'border-width') lines.push('border-style: solid;');
      if (b.property === 'outline-width') lines.push('outline-style: solid;');
      byPart.set(b.partId, lines);
    }
    for (const [part, lines] of byPart) rule(selector(nodeOf.get(part)!), lines, indent);
  };

  // Layout only; every colour, size and space comes from a token.
  for (const n of p.nodes) {
    const lines: string[] = [];
    if (n.kind === 'box') lines.push('display: flex;', `flex-direction: ${n.part.layout ?? 'row'};`, `align-items: ${n.part.layout === 'column' ? 'stretch' : 'center'};`);
    if (n.kind === 'list') lines.push('cursor: pointer;', 'border: 0;', 'background: transparent;', 'font: inherit;');
    if (n.kind === 'checkbox' || n.kind === 'radio') lines.push('appearance: none;', 'display: inline-grid;', 'place-content: center;', 'margin: 0;', 'aspect-ratio: 1;', ...(n.kind === 'radio' ? ['border-radius: 50%;'] : []));
    if (n.root && p.role === 'button') lines.push('justify-content: center;', 'border: 0;', 'background: transparent;', 'cursor: pointer;', 'font: inherit;');
    rule(`.${n.className}`, lines);
    if (n.kind === 'checkbox' || n.kind === 'radio') rule(`.${n.className}:checked::after`, n.kind === 'radio' ? ["content: '';", 'width: 0.5em;', 'height: 0.5em;', 'border-radius: 50%;', 'background: currentColor;'] : ["content: '✓';", 'line-height: 1;']);
  }
  const list = p.nodes.find((n) => n.kind === 'list');
  grouped(component.styles, (n) => select(n));
  for (const variant of component.variants) {
    const prop = p.properties.find((o) => o.spec.id === variant.propertyId);
    if (!prop) continue;
    for (const option of variant.options) grouped(option.styles, (n) => select(n, `[data-${kebab(prop.name)}="${option.value.replace(/["\\\n]/g, '')}"]`));
  }
  for (const state of component.states) {
    if (state.name === 'default') continue;
    if (state.name === 'selected' && list) grouped(state.styles, (n) => `.${n.className}[aria-selected='true']`);
    else if (state.trigger === 'property') grouped(state.styles, (n) => select(n, `[data-${state.name}]`));
    else if (state.name === 'focus-visible') grouped(state.styles, (n) => (native(n) || n.kind === 'list' ? `.${n.className}:focus-visible` : n.root ? `.${block}:focus-visible` : `.${block}:focus-within .${n.className}`));
    else if (state.name === 'hover' || state.name === 'active') grouped(state.styles, (n) => select(n, `:${state.name}`));
    else grouped(state.styles, (n) => select(n, `[data-${state.name}]`));
  }
  if (p.property('disabled')) rule(`.${block}[data-disabled]`, ['opacity: 0.55;', 'cursor: not-allowed;']);
  if (p.announcement) rule(`.${block}__status`, ['position: absolute;', 'width: 1px;', 'height: 1px;', 'overflow: hidden;', 'clip-path: inset(50%);', 'white-space: nowrap;']);
  for (const r of component.responsive) {
    const start = rules.length;
    grouped(r.styles, (n) => select(n), '  ');
    const inner = rules.splice(start);
    if (inner.length) rules.push(`@media (${r.maxWidth !== undefined ? `max-width: ${r.maxWidth}px` : `min-width: ${r.minWidth}px`}) {\n${inner.join('\n')}\n}`);
  }
  return `/* Generated by Lattice from ${component.id} ${component.version}. Load tokens.css before this file. */\n${root ? rules.join('\n\n') : ''}\n`;
}

/** The mapping table that ships beside each component. */
export function mappingDocument(bundle: Bundle, p: Plan, framework: 'React' | 'Vue', content: (slot: ComponentSlot) => string, eventName: (e: ComponentEvent) => string): string {
  const { component, block } = p;
  const prefix = bundle.designSystems[0]?.cssPrefix;
  const tokens = bundle.tokenCollections.flatMap((c) => c.tokens);
  const used = new Set([...JSON.stringify([component.styles, component.variants, component.states, component.responsive]).matchAll(/"tokenId":"([^"]+)"/g)].map((m) => m[1]));
  const cell = (text: string) => oneLine(text).replace(/\|/g, '\\|');
  const table = (head: string[], rows: string[][]) => (rows.length ? [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- |').join('')}`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`), ''] : ['None.', '']);
  const realised = (prop: Property) => {
    if (component.variants.some((v) => v.propertyId === prop.spec.id)) return `\`data-${kebab(prop.name)}\` attribute, styled per value`;
    if (component.states.some((s) => s.propertyId === prop.spec.id)) return 'state attribute and ARIA';
    if (p.nodes.some((n) => n.text === prop)) return 'shown as text';
    return 'passed to the markup where it applies';
  };
  const nativeKeys = /^(Enter|Space| |ArrowUp|ArrowDown|Tab)$/;
  const keyboard = (keys: string[]) => {
    if (keys.every((k) => /^(Arrow(Left|Right)|Home|End)$/.test(k)) && p.nodes.some((n) => n.kind === 'list')) return 'Implemented';
    if (keys.includes('Escape') && p.dismissible) return 'Implemented';
    if (keys.every((k) => nativeKeys.test(k)) && (p.role === 'button' || p.nodes.some((n) => ['input', 'checkbox', 'radio', 'select'].includes(n.kind)))) return 'Native element';
    return 'Not implemented';
  };
  return `${[
    `# ${p.name} (${framework}) mapping`,
    '',
    `Generated from ${component.id} ${component.version}. ${framework === 'React' ? 'Content is passed as props; events are callback props.' : 'Content is passed through named slots; events are emitted.'}`,
    '',
    '## Properties', '', ...table(['Specification', `${framework} prop`, 'Type', 'Default', 'Realised as'], p.properties.map((o) => [o.spec.name, o.name, o.type, o.spec.default === undefined ? '' : String(o.spec.default), realised(o)])),
    '## Content', '', ...table(['Slot', framework], component.slots.map((s) => [s.name, content(s)])),
    '## Variants', '', ...table(['Variant', 'Selector'], component.variants.flatMap((v) => { const o = p.properties.find((x) => x.spec.id === v.propertyId); return o ? v.options.map((option) => [`${v.name}: ${option.value}`, `.${block}[data-${kebab(o.name)}="${option.value}"]`]) : []; })),
    '## States', '', ...table(['State', 'Selector'], component.states.filter((s) => s.name !== 'default').map((s) => [s.name, s.name === 'selected' && p.nodes.some((n) => n.kind === 'list') ? "[aria-selected='true']" : s.trigger === 'property' ? `[data-${s.name}]` : `:${s.name}`])),
    '## Events', '', ...table(['Specification', framework, 'Raised by'], component.events.map((e) => [e.name, eventName(e), p.wired.get(e.name) ?? 'Nothing: wire it yourself'])),
    '## Tokens', '', ...table(['Token', 'CSS variable'], tokens.filter((t) => used.has(t.id)).map((t) => [t.path.join('.'), cssVarName(prefix, t.path)])),
    '## Accessibility', '', `- Role: ${oneLine(component.accessibility.role)}`, `- Name: ${oneLine(component.accessibility.nameSource)}`, `- Focus: ${oneLine(component.accessibility.focus)}`, '',
    ...table(['Keys', 'Action', 'Status'], component.accessibility.keyboard.map((k) => [k.keys.join(', '), k.action, keyboard(k.keys)])),
    '## Not covered', '', ...(p.notes.length ? p.notes.map((n) => `- ${oneLine(n)}`) : ['Nothing further was detected. Test the result with a keyboard and a screen reader.']),
  ].join('\n')}\n`;
}
