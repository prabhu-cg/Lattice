/** Preview Renderer: turns a component specification into a plain node tree. No HTML from the specification is ever used. */
import type { AnatomyPart, Bundle, Component, ComponentState, PropertyValue, TokenBinding } from '../specification/index.ts';
import { createTokenIndex, cssValue, resolveToken, type TokenIndex } from '../tokens/index.ts';

export interface PreviewRequest {
  bundle: Bundle;
  componentId: string;
  /** Property values by property name. Missing ones take the specified default. */
  props?: Record<string, PropertyValue>;
  /** Slot content by slot name. An empty string leaves the slot empty. */
  slots?: Record<string, string>;
  /** An interaction state to force, such as hover. */
  state?: ComponentState['name'];
  mode?: string;
  /** Viewport width, for responsive rules. */
  width?: number;
}

export type Element = NonNullable<AnatomyPart['element']>;

export interface PreviewNode {
  key: string;
  part: string;
  element: Element;
  /** CSS declarations, keyed by property name. */
  style: Record<string, string>;
  text?: string;
  checked?: boolean;
  selected?: boolean;
  inputType?: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** Token styles to add while the pointer is over, or the keyboard is on, this component. */
  hover?: Record<string, string>;
  focus?: Record<string, string>;
  /** Set on the outermost node of each component: what a person can do with it. */
  component?: { role: string; name: string; disabled: boolean; events: string[] };
  children: PreviewNode[];
}

export interface Preview {
  root: PreviewNode;
  role: string;
  name: string;
  /** What could not be shown, so the preview never pretends. */
  notes: string[];
}

/** The values a preview starts from: defaults, then the first example. */
export function initialContent(component: Component): { props: Record<string, PropertyValue>; slots: Record<string, string> } {
  const example = component.documentation.examples[0];
  const props: Record<string, PropertyValue> = {};
  for (const p of component.properties) {
    const value = p.default ?? (p.type === 'string' && p.required ? p.name.charAt(0).toUpperCase() + p.name.slice(1) : undefined);
    if (value !== undefined) props[p.name] = value;
  }
  const slots: Record<string, string> = {};
  for (const s of component.slots) slots[s.name] = example?.slots[s.name] ?? (s.required ? s.name : '');
  return { props: { ...props, ...example?.props }, slots };
}

const typographyStyle = (value: any): Record<string, string> => ({
  'font-family': cssValue('fontFamily', value.fontFamily),
  'font-size': cssValue('dimension', value.fontSize),
  'font-weight': cssValue('fontWeight', value.fontWeight),
  'letter-spacing': cssValue('dimension', value.letterSpacing),
  'line-height': String(value.lineHeight),
});

function styleFor(bindings: TokenBinding[], index: TokenIndex, mode: string | undefined, notes: Set<string>): Record<string, string> {
  const style: Record<string, string> = {};
  for (const binding of bindings) {
    const resolved = resolveToken(index, binding.tokenId, mode);
    if (!resolved.ok) {
      notes.add(`${binding.property} is not shown: ${resolved.error.reason === 'missing' ? 'its token does not exist' : 'its token cannot be resolved'}.`);
      continue;
    }
    const { type } = resolved.value.token;
    if (binding.property === 'typography' && type === 'typography') Object.assign(style, typographyStyle(resolved.value.value));
    else style[binding.property] = cssValue(type, resolved.value.value);
  }
  if (style['border-width'] || style['border-color']) style['border-style'] = 'solid';
  if (style['outline-width']) style['outline-style'] = 'solid';
  return style;
}

export function buildPreview(request: PreviewRequest): Preview | undefined {
  const { bundle, componentId, mode, state: forced, width } = request;
  const index = createTokenIndex(bundle.tokenCollections);
  const notes = new Set<string>();
  const render = (component: Component, props: Record<string, PropertyValue>, slots: Record<string, string>, forcedState: ComponentState['name'] | undefined, prefix: string, depth: number): PreviewNode => {
    const byId = new Map(component.properties.map((p) => [p.id as string, p]));
    const value = (name: string) => props[name];
    const variantStyles = component.variants.flatMap((variant) => {
      const prop = byId.get(variant.propertyId);
      return variant.options.find((o) => prop && o.value === value(prop.name))?.styles ?? [];
    });
    const responsive = component.responsive.filter((r) => width !== undefined && (r.maxWidth === undefined || width <= r.maxWidth) && (r.minWidth === undefined || width >= r.minWidth)).flatMap((r) => r.styles);
    const active = component.states.filter((s) => s.name === forcedState || (s.trigger === 'property' && s.propertyId && value(byId.get(s.propertyId)?.name ?? '') === true));
    // "selected" applies to the chosen item of a list, not to the whole component.
    const whole = active.filter((s) => s.name !== 'selected').flatMap((s) => s.styles);
    const selectedStyles = component.states.find((s) => s.name === 'selected')?.styles ?? [];
    const bindings = [...component.styles, ...variantStyles, ...responsive, ...whole];
    const disabled = value('disabled') === true || forcedState === 'disabled';
    const invalid = value('invalid') === true || forcedState === 'invalid';

    const node = (part: AnatomyPart): PreviewNode | undefined => {
      const element: Element = part.element ?? 'box';
      const style = styleFor(bindings.filter((b) => b.partId === part.id), index, mode, notes);
      if (element === 'box') style['flex-direction'] = part.layout ?? 'row';
      const slot = component.slots.find((s) => s.partId === part.id);
      const content = slot ? (slots[slot.name] ?? '') : String(value(part.name) ?? '');
      const children = component.anatomy.filter((child) => child.parentId === part.id).flatMap((child) => node(child) ?? []);
      const during = (state: string) => {
        const own = component.states.find((s) => s.name === state)?.styles.filter((b) => b.partId === part.id) ?? [];
        return own.length ? styleFor(own, index, mode, notes) : undefined;
      };
      const hover = during('hover');
      const focus = during('focus-visible');
      const base = { key: `${prefix}${part.id}`, part: part.name, element, style, children, ...(hover && { hover }), ...(focus && { focus }) };

      // A slot that holds components shows the real referenced component.
      if (slot?.accepts.includes('component')) {
        const target = bundle.components.find((c) => c.id === slot.allowedComponentIds?.[0]);
        if (!content) return part.required ? base : undefined;
        if (!target || depth > 2) return { ...base, element: 'text', text: content };
        const nested = content.split(',').map((label, i) => {
          const start = initialContent(target);
          const labelSlot = target.slots.find((s) => s.accepts.includes('text'));
          return render(target, start.props, { ...start.slots, ...(labelSlot && { [labelSlot.name]: label.trim() }) }, undefined, `${prefix}${part.id}-${i}-`, depth + 1);
        });
        return { ...base, children: nested };
      }

      if (element === 'list') {
        const source = byId.get(part.itemsPropertyId ?? '');
        const items = String(source ? (value(source.name) ?? '') : '').split(',').map((s) => s.trim()).filter(Boolean);
        const chosen = String(value('selected') ?? value('value') ?? items[0] ?? '');
        const picked = styleFor([...bindings, ...selectedStyles].filter((b) => b.partId === part.id), index, mode, notes);
        return { ...base, element: 'box', style: { 'flex-direction': 'row', ...(style.gap && { gap: style.gap }) }, children: items.map((item, i) => ({ key: `${base.key}-${i}`, part: part.name, element: 'text' as const, ...(hover && { hover }), ...(focus && { focus }), text: item, selected: item === chosen, style: item === chosen ? picked : style, children: [] })) };
      }
      if (element === 'checkbox' || element === 'radio') return { ...base, checked: value('checked') === true || forcedState === 'checked', disabled };
      if (element === 'input') return { ...base, text: String(value('value') ?? ''), placeholder: String(value('placeholder') ?? ''), inputType: String(value('type') ?? 'text'), disabled, invalid };
      if (element === 'select') return { ...base, text: String(value('value') ?? ''), disabled };
      if (element === 'icon') return content ? { ...base, text: content } : undefined;
      if (element === 'text' || element === 'heading') return content ? { ...base, text: content } : part.required ? { ...base, text: '' } : undefined;
      if (!children.length && !part.required && !content) return undefined;
      return content && !children.length ? { ...base, text: content } : base;
    };

    const roots = component.anatomy.filter((p) => !p.parentId || !component.anatomy.some((q) => q.id === p.parentId));
    const rendered = roots.flatMap((p) => node(p) ?? []);
    const root = rendered.length === 1 ? rendered[0]! : { key: `${prefix}root`, part: 'root', element: 'box' as const, style: { 'flex-direction': 'column' }, children: rendered };
    if (disabled) root.style.opacity = '0.55';
    const inert = disabled || value('loading') === true;
    root.component = { role: component.accessibility.role, name: String(props.label ?? slots.label ?? component.name), disabled: inert, events: component.events.map((e) => e.name) };
    return root;
  };

  const component = bundle.components.find((c) => c.id === componentId);
  if (!component) return undefined;
  const start = initialContent(component);
  const props = { ...start.props, ...request.props };
  const slots = { ...start.slots, ...request.slots };
  const root = render(component, props, slots, forced, '', 0);
  const name = String(props.label ?? slots.label ?? slots.title ?? component.name);
  return { root, role: component.accessibility.role, name, notes: [...notes] };
}
