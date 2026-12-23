import type { ComponentEvent, ComponentSlot } from '../specification/index.ts';
import { literal, oneLine, upper, type Node, type Plan } from './plan.ts';

export const vueContent = (slot: ComponentSlot) => `\`#${slot.name}\` slot`;
export const vueEvent = (event: ComponentEvent) => `@${hyphen(event.name)}`;
const hyphen = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const attribute = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function vueSource(p: Plan): string {
  const { component, block, role } = p;
  const has = (kind: Node['kind']) => p.nodes.some((n) => n.kind === kind);
  const prop = (name: string) => p.property(name)?.name;
  const disabled = prop('disabled');
  const loading = prop('loading');
  const blocked = [disabled, loading].filter(Boolean).join(' || ');
  const open = role === 'dialog' ? prop('open') : undefined;
  const list = p.nodes.find((n) => n.kind === 'list');
  const itemsProp = list && p.properties.find((o) => o.spec.id === list.part.itemsPropertyId);
  const control = p.nodes.find((n) => n.kind === 'input' || n.kind === 'select');
  const heading = p.nodes.find((n) => n.kind === 'heading');
  const labelProp = p.property('label');
  const hiddenLabel = labelProp && !p.nodes.some((n) => n.text === labelProp) ? labelProp.name : undefined;
  const needsId = Boolean(control || (role === 'dialog' && heading));
  const emit = (name: string, argument = '') => (p.wired.has(name) ? `emit('${name}'${argument && `, ${argument}`})` : '');

  const rootAttributes = () => {
    const out = [`class="${block}"`];
    for (const variant of component.variants) {
      const o = p.properties.find((x) => x.spec.id === variant.propertyId);
      if (o) out.push(`:data-${hyphen(o.name)}="${o.name}"`);
    }
    for (const state of component.states) {
      const o = p.properties.find((x) => x.spec.id === state.propertyId);
      if (state.trigger === 'property' && o?.spec.type === 'boolean') out.push(`:data-${state.name}="${o.name} || undefined"`);
    }
    if (role === 'button') {
      out.unshift('type="button"');
      if (disabled) out.push(`:disabled="${disabled}"`);
      if (loading) out.push(`:aria-busy="${loading} || undefined"`);
      if (p.wired.has('press')) out.push(blocked ? `@click="!(${blocked}) && ${emit('press')}"` : `@click="${emit('press')}"`);
      if (hiddenLabel) out.push(`:aria-label="${hiddenLabel}"`);
    } else {
      if (!['textbox', 'checkbox', 'radio', 'combobox', 'tablist'].includes(role)) out.push(`role="${role}"`);
      if (role === 'dialog') {
        out.push('aria-modal="true"');
        if (heading) out.push(':aria-labelledby="`${id}-title`"');
      }
      if (p.dismissible) out.push('tabindex="-1"', `@keydown.esc="${emit('dismiss')}"`);
    }
    if (open) out.push(`v-if="${open}"`);
    return out;
  };

  const source = (node: Node) => (node.slot ? `$slots.${node.slot.name}` : node.text?.name);
  const content = (node: Node) => (node.slot ? `<slot name="${node.slot.name}" />` : node.text ? `{{ ${node.text.name} }}` : '');

  const render = (node: Node, indent: string): string => {
    const attributes = node.root ? rootAttributes() : [`class="${node.className}"`];
    const sources = [...new Set([node, ...node.children].map(source).filter(Boolean))];
    if (!node.root && !node.part.required && sources.length) attributes.unshift(`v-if="${sources.join(' || ')}"`);
    const tag = (name: string, extra: string[] = [], inner?: string) => {
      const start = `${indent}<${name} ${[...attributes, ...extra].join(' ')}`;
      if (inner === undefined) return `${start} />`;
      return inner.includes('\n') ? `${start}>\n${inner}\n${indent}</${name}>` : `${start}>${inner}</${name}>`;
    };
    switch (node.kind) {
      case 'input': {
        const extra = [':id="id"', prop('type') ? `:type="${prop('type')}"` : 'type="text"'];
        if (prop('value')) extra.push(`:value="${prop('value')} ?? ''"`);
        if (prop('placeholder')) extra.push(`:placeholder="${prop('placeholder')}"`);
        if (disabled) extra.push(`:disabled="${disabled}"`);
        if (prop('invalid')) extra.push(`:aria-invalid="${prop('invalid')} || undefined"`);
        if (p.wired.has('valueChange')) extra.push(`@input="${emit('valueChange', '{ value: ($event.target as HTMLInputElement).value }')}"`);
        return tag('input', extra);
      }
      case 'select': {
        const extra = [':id="id"'];
        if (prop('value')) extra.push(`:value="${prop('value')}"`);
        if (disabled) extra.push(`:disabled="${disabled}"`);
        if (p.wired.has('valueChange')) extra.push(`@change="${emit('valueChange', '{ value: ($event.target as HTMLSelectElement).value }')}"`);
        const value = prop('value') ?? "''";
        return tag('select', extra, `${indent}  <slot><option :value="${value}">{{ ${value} }}</option></slot>`);
      }
      case 'checkbox':
      case 'radio': {
        const extra = [`type="${node.kind}"`];
        if (prop('checked')) extra.push(`:checked="${prop('checked')}"`);
        if (disabled) extra.push(`:disabled="${disabled}"`);
        const name = node.kind === 'checkbox' ? 'checkedChange' : 'select';
        if (p.wired.has(name)) extra.push(`@change="${emit(name, name === 'checkedChange' ? '{ checked: ($event.target as HTMLInputElement).checked }' : '')}"`);
        return tag('input', extra);
      }
      case 'list':
        return `${indent}<button
${indent}  v-for="(item, index) in all"
${indent}  :key="item"
${indent}  type="button"
${indent}  role="tab"
${indent}  class="${node.className}"
${indent}  :aria-selected="item === current"
${indent}  :tabindex="item === current ? 0 : -1"
${indent}  @click="${attribute(emit('selectionChange', '{ selected: item }') || 'undefined')}"
${indent}  @keydown="move($event, index)"
${indent}>{{ item }}</button>`;
      case 'heading':
        return tag('h2', role === 'dialog' ? [':id="`${id}-title`"'] : [], content(node));
      case 'icon':
        return tag('span', ['aria-hidden="true"'], content(node));
      case 'text':
        return control && node.part.name === 'label' ? tag('label', [':for="id"'], content(node)) : tag('span', [], content(node));
      default: {
        const name = node.root ? (role === 'button' ? 'button' : has('checkbox') || has('radio') ? 'label' : 'div') : 'div';
        const extra = node.children.some((c) => c.kind === 'list') ? ['role="tablist"'] : [];
        const status = node.root && p.announcement ? `${indent}  <span class="${block}__status" aria-live="${p.announcement.politeness}">{{ ${p.announcement.property.name} ? ${attribute(literal(p.announcement.message))} : '' }}</span>` : '';
        const own = content(node) && `${indent}  ${content(node)}`;
        return tag(name, extra, [own, ...node.children.map((c) => render(c, `${indent}  `)), status].filter(Boolean).join('\n'));
      }
    }
  };

  const template = render(p.root, '  ');
  const declared = p.properties.map((o) => `  /** ${oneLine(o.spec.description)} */\n  ${o.name}${o.spec.required ? '' : '?'}: ${o.type};`);
  const defaults = p.properties.filter((o) => o.spec.default !== undefined).map((o) => `  ${o.name}: ${literal(o.spec.default)},`);
  // Vue casts an absent boolean to false, which is what an unset flag means here.
  const emits = component.events.map((e) => `  ${e.name}: [${e.payload.length ? `event: { ${e.payload.map((f) => `${f.name}: ${f.type}`).join('; ')} }` : ''}];`);
  const slots = component.slots.map((s) => `  /** ${oneLine(s.description)} */\n  ${s.name}?(): unknown;`);
  if (has('select')) slots.push('  /** The <option> elements. */\n  default?(): unknown;');
  const lines = [`/* Generated by Lattice from ${component.id} ${component.version}. Regenerate rather than edit. */`];
  if (needsId || list) lines.push(`import { ${[list && 'computed', needsId && 'useId'].filter(Boolean).join(', ')} } from 'vue';`);
  lines.push(`import './${p.name}.css';`, '');
  if (declared.length) lines.push(defaults.length ? `const props = withDefaults(defineProps<{\n${declared.join('\n')}\n}>(), {\n${defaults.join('\n')}\n});` : `const props = defineProps<{\n${declared.join('\n')}\n}>();`, 'void props;');
  if (emits.length) lines.push(`const emit = defineEmits<{\n${emits.join('\n')}\n}>();`, ...(p.wired.size ? [] : ['void emit;']));
  if (slots.length) lines.push(`defineSlots<{\n${slots.join('\n')}\n}>();`);
  if (needsId) lines.push('const id = useId();');
  if (list) {
    lines.push(
      `const all = computed(() => ${itemsProp ? `String(props.${itemsProp.name} ?? '')` : "''"}.split(',').map((item) => item.trim()).filter(Boolean));`,
      `const current = computed(() => ${prop('selected') ? `props.${prop('selected')}` : 'undefined'} ?? all.value[0]);`,
      `function move(event: KeyboardEvent, index: number) {
  const count = all.value.length;
  const next = { ArrowRight: (index + 1) % count, ArrowLeft: (index - 1 + count) % count, Home: 0, End: count - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  ${p.wired.has('selectionChange') ? "emit('selectionChange', { selected: all.value[next]! });" : ''}
}`,
    );
  }
  return `<!-- ${oneLine(component.description)} -->
<script setup lang="ts">
${lines.join('\n')}
</script>

<template>
${template}
</template>
`;
}

export function vueExample(p: Plan): string {
  const examples = p.component.documentation.examples.length ? p.component.documentation.examples : [{ id: 'ex_default', title: 'Default', props: {}, slots: {} }];
  const usage = examples.map((example) => {
    const values: Record<string, unknown> = {};
    for (const o of p.properties) if (o.spec.required) values[o.name] = o.spec.default ?? (o.spec.type === 'enum' ? o.spec.allowedValues[0]!.value : o.spec.type === 'string' ? upper(o.name) : o.spec.type === 'number' ? 0 : true);
    for (const [key, value] of Object.entries(example.props)) {
      const o = p.property(key);
      if (o) values[o.name] = value;
    }
    const open = p.role === 'dialog' && p.property('open');
    if (open) values[open.name] = true;
    const attributes = Object.entries(values).map(([key, value]) => (typeof value === 'string' ? ` ${hyphen(key)}="${attribute(value)}"` : ` :${hyphen(key)}="${value}"`)).join('');
    const slots = p.component.slots.flatMap((s) => {
      const value = (example.slots as Record<string, string>)[s.name] ?? (s.required ? upper(s.name) : undefined);
      return value ? [`    <template #${s.name}>{{ ${attribute(literal(value))} }}</template>`] : [];
    });
    return `  <!-- ${oneLine(example.title)} -->\n  ${slots.length ? `<${p.name}${attributes}>\n${slots.join('\n')}\n  </${p.name}>` : `<${p.name}${attributes} />`}`;
  });
  return `<script setup lang="ts">
import ${p.name} from './${p.name}.vue';
import './tokens.css';
</script>

<template>
${usage.join('\n')}
</template>
`;
}
