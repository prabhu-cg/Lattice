import type { ComponentEvent, ComponentSlot } from '../specification/index.ts';
import { literal, oneLine, upper, type Node, type Plan } from './plan.ts';

export const reactContent = (slot: ComponentSlot) => `\`${slot.name}\` prop (${slot.accepts.length === 1 && slot.accepts[0] === 'text' ? 'string' : 'ReactNode'})`;
export const reactEvent = (event: ComponentEvent) => `on${upper(event.name)}`;

export function reactSource(p: Plan): string {
  const { component, block, role } = p;
  const has = (kind: Node['kind']) => p.nodes.some((n) => n.kind === kind);
  const disabled = p.property('disabled')?.name;
  const loading = p.property('loading')?.name;
  const blocked = [disabled, loading].filter(Boolean).join(' || ');
  const value = p.property('value')?.name;
  const checked = p.property('checked')?.name;
  const invalid = p.property('invalid')?.name;
  const open = role === 'dialog' ? p.property('open')?.name : undefined;
  const items = p.nodes.find((n) => n.kind === 'list');
  const itemsProp = items && p.properties.find((o) => o.spec.id === items.part.itemsPropertyId);
  const selected = p.property('selected')?.name;
  const control = p.nodes.find((n) => n.kind === 'input' || n.kind === 'select');
  const heading = p.nodes.find((n) => n.kind === 'heading');
  const labelProp = p.property('label');
  const hiddenLabel = labelProp && !p.nodes.some((n) => n.text === labelProp) ? labelProp.name : undefined;
  const fire = (name: string, argument = '') => (p.wired.has(name) ? `on${upper(name)}?.(${argument})` : '');
  const needsId = Boolean(control || (role === 'dialog' && heading));

  const members: string[] = [];
  const names = new Set<string>();
  const member = (name: string, type: string, about: string, optional = true) => {
    if (names.has(name)) return;
    names.add(name);
    members.push(`  /** ${oneLine(about)} */\n  ${name}${optional ? '?' : ''}: ${type};`);
  };
  for (const o of p.properties) member(o.name, o.type, o.spec.description, !o.spec.required);
  for (const s of component.slots) member(s.name, s.accepts.length === 1 && s.accepts[0] === 'text' ? 'string' : 'ReactNode', s.description, !s.required);
  for (const e of component.events) member(`on${upper(e.name)}`, `(${e.payload.length ? `event: { ${e.payload.map((f) => `${f.name}: ${f.type}`).join('; ')} }` : ''}) => void`, e.description);
  if (has('select')) member('children', 'ReactNode', 'The <option> elements.');
  member('className', 'string', 'Extra classes on the root.');
  member("'aria-label'", 'string', 'Accessible name, when no visible text names the component.');

  const destructured = [...names].map((name) => {
    if (name === "'aria-label'") return "'aria-label': ariaLabel";
    const prop = p.properties.find((o) => o.name === name);
    return prop?.spec.default !== undefined ? `${name} = ${literal(prop.spec.default)}` : name;
  });

  const rootAttributes = () => {
    const out = [`className={['${block}', className].filter(Boolean).join(' ')}`];
    for (const variant of component.variants) {
      const prop = p.properties.find((o) => o.spec.id === variant.propertyId);
      if (prop) out.push(`data-${prop.name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}={${prop.name}}`);
    }
    for (const state of component.states) {
      const prop = p.properties.find((o) => o.spec.id === state.propertyId);
      if (state.trigger === 'property' && prop?.spec.type === 'boolean') out.push(`data-${state.name}={${prop.name} || undefined}`);
    }
    if (role === 'button') {
      out.unshift('type="button"');
      if (disabled) out.push(`disabled={${disabled}}`);
      if (loading) out.push(`aria-busy={${loading} || undefined}`);
      if (p.wired.has('press')) out.push(blocked ? `onClick={() => { if (!(${blocked})) ${fire('press')}; }}` : `onClick={() => ${fire('press')}}`);
      out.push(hiddenLabel ? `aria-label={ariaLabel ?? ${hiddenLabel}}` : 'aria-label={ariaLabel}');
    } else {
      // Native controls carry their own role; the wrapper must not repeat it.
      if (!['textbox', 'checkbox', 'radio', 'combobox', 'tablist'].includes(role)) out.push(`role="${role}"`, 'aria-label={ariaLabel}');
      if (role === 'dialog') {
        out.push('aria-modal="true"');
        if (heading) out.push('aria-labelledby={`${id}-title`}');
      }
      if (p.dismissible) out.push('tabIndex={-1}', `onKeyDown={(event) => { if (event.key === 'Escape') ${fire('dismiss')}; }}`);
    }
    return out;
  };

  const content = (node: Node) => (node.slot ? node.slot.name : node.text?.name);

  const render = (node: Node, indent: string): string => {
    const tag = node.root ? (role === 'button' ? 'button' : has('checkbox') || has('radio') ? 'label' : 'div') : undefined;
    const attributes = node.root ? rootAttributes() : [`className="${node.className}"`];
    const open_ = (name: string, extra: string[] = []) => `<${name} ${[...attributes, ...extra].join(' ')}`;
    const inner = node.children.map((child) => render(child, `${indent}  `)).join('\n');
    const text = content(node);
    let out: string;
    switch (node.kind) {
      case 'input': {
        const extra = ['id={id}', `type={${p.property('type')?.name ?? "'text'"}}`];
        if (value) extra.push(`value={${value} ?? ''}`);
        if (p.property('placeholder')) extra.push(`placeholder={${p.property('placeholder')!.name}}`);
        if (disabled) extra.push(`disabled={${disabled}}`);
        if (invalid) extra.push(`aria-invalid={${invalid} || undefined}`);
        extra.push(`onChange={(event) => ${p.wired.has('valueChange') ? fire('valueChange', '{ value: event.target.value }') : 'void event'}}`, 'aria-label={ariaLabel}');
        return `${indent}${open_('input', extra)} />`;
      }
      case 'select': {
        const extra = ['id={id}'];
        if (value) extra.push(`value={${value} ?? ''}`);
        if (disabled) extra.push(`disabled={${disabled}}`);
        extra.push(`onChange={(event) => ${p.wired.has('valueChange') ? fire('valueChange', '{ value: event.target.value }') : 'void event'}}`, 'aria-label={ariaLabel}');
        return `${indent}${open_('select', extra)}>\n${indent}  {children ?? <option value={${value ?? "''"}}>{${value ?? "''"}}</option>}\n${indent}</select>`;
      }
      case 'checkbox':
      case 'radio': {
        const extra = [`type="${node.kind}"`];
        if (checked) extra.push(`checked={${checked}}`);
        if (disabled) extra.push(`disabled={${disabled}}`);
        const name = node.kind === 'checkbox' ? 'checkedChange' : 'select';
        const handler = !p.wired.has(name) ? '(event) => void event' : name === 'checkedChange' ? `(event) => ${fire(name, '{ checked: event.target.checked }')}` : `() => ${fire(name)}`;
        extra.push(`onChange={${handler}}`, 'aria-label={ariaLabel}');
        return `${indent}${open_('input', extra)} />`;
      }
      case 'list': {
        const source = itemsProp ? `String(${itemsProp.name} ?? '')` : "''";
        return `${indent}{(() => {
${indent}  const all = ${source}.split(',').map((item) => item.trim()).filter(Boolean);
${indent}  const current = ${selected ?? 'undefined'} ?? all[0];
${indent}  return all.map((item, index) => (
${indent}    <button
${indent}      key={item}
${indent}      type="button"
${indent}      role="tab"
${indent}      className="${node.className}"
${indent}      aria-selected={item === current}
${indent}      tabIndex={item === current ? 0 : -1}
${indent}      onClick={() => ${fire('selectionChange', '{ selected: item }') || 'undefined'}}
${indent}      onKeyDown={(event) => {
${indent}        const next = { ArrowRight: (index + 1) % all.length, ArrowLeft: (index - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[event.key];
${indent}        if (next === undefined) return;
${indent}        event.preventDefault();
${indent}        event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
${indent}        ${fire('selectionChange', '{ selected: all[next]! }') || 'undefined'};
${indent}      }}
${indent}    >
${indent}      {item}
${indent}    </button>
${indent}  ));
${indent}})()}`;
      }
      case 'heading':
        out = `${indent}${open_('h2', role === 'dialog' ? ['id={`${id}-title`}'] : [])}>{${text ?? "''"}}</h2>`;
        break;
      case 'icon':
        out = `${indent}${open_('span', ['aria-hidden="true"'])}>{${text ?? 'null'}}</span>`;
        break;
      case 'text': {
        const name = control && node.part.name === 'label' ? 'label' : 'span';
        out = `${indent}${open_(name, name === 'label' ? ['htmlFor={id}'] : [])}>{${text ?? "''"}}</${name}>`;
        break;
      }
      default: {
        const name = tag ?? 'div';
        const list_ = node.children.some((c) => c.kind === 'list') ? ['role="tablist"', 'aria-label={ariaLabel}'] : [];
        const own = text ? `${indent}  {${text}}` : '';
        const status = node.root && p.announcement ? `${indent}  <span className="${block}__status" aria-live="${p.announcement.politeness}">{${p.announcement.property.name} ? ${literal(p.announcement.message)} : ''}</span>` : '';
        out = `${indent}${open_(name, list_)}>\n${[own, inner, status].filter(Boolean).join('\n')}\n${indent}</${name}>`;
      }
    }
    // Optional parts are left out when they have nothing to show.
    const optional = !node.root && !node.part.required;
    const sources = [...new Set([node, ...node.children].map(content).filter(Boolean))];
    if (optional && sources.length) return `${indent}{(${sources.join(' || ')}) && (\n${out}\n${indent})}`;
    return out;
  };

  const body = render(p.root, '    ');
  const hooks = needsId ? '  const id = useId();\n' : '';
  const imports = [needsId && 'useId', [...members].some((m) => m.includes('ReactNode')) && 'type ReactNode'].filter(Boolean);
  // Props that only the specification uses must still be accepted.
  const rest = destructured.join(',\n  ');
  const unused = p.properties.filter((o) => !body.includes(o.name)).map((o) => o.name);
  return `/* Generated by Lattice from ${component.id} ${component.version}. Regenerate rather than edit. */
${imports.length ? `import { ${imports.join(', ')} } from 'react';\n` : ''}import './${p.name}.css';

export interface ${p.name}Props {
${members.join('\n')}
}

/** ${oneLine(component.description)} */
export function ${p.name}({
  ${rest},
}: ${p.name}Props) {
${hooks}${unused.map((name) => `  void ${name};\n`).join('')}${open ? `  if (!${open}) return null;\n` : ''}  return (
${body}
  );
}
`;
}

export function reactExample(p: Plan): string {
  const examples = p.component.documentation.examples.length ? p.component.documentation.examples : [{ id: 'ex_default', title: 'Default', props: {}, slots: {} }];
  const usage = examples.map((example) => {
    const values: Record<string, unknown> = {};
    for (const o of p.properties) if (o.spec.required) values[o.name] = o.spec.default ?? (o.spec.type === 'enum' ? o.spec.allowedValues[0]!.value : o.spec.type === 'string' ? upper(o.name) : o.spec.type === 'number' ? 0 : true);
    for (const [key, value] of Object.entries(example.props)) {
      const o = p.property(key);
      if (o) values[o.name] = value;
    }
    for (const s of p.component.slots) {
      const value = (example.slots as Record<string, string>)[s.name] ?? (s.required ? upper(s.name) : undefined);
      if (value) values[s.name] = value;
    }
    const open = p.role === 'dialog' && p.property('open');
    if (open) values[open.name] = true;
    const attributes = Object.entries(values).map(([key, value]) => ` ${key}={${literal(value)}}`).join('');
    return `      {/* ${oneLine(example.title)} */}\n      <${p.name}${attributes} />`;
  });
  return `import { ${p.name} } from './${p.name}';
import './tokens.css';

export function ${p.name}Examples() {
  return (
    <>
${usage.join('\n')}
    </>
  );
}
`;
}
