/** Draws the preview tree. Only text and token values from the specification reach the DOM. */
import { Check, ChevronDown, Circle, Plus, Search, Star, X, type LucideIcon } from 'lucide-react';
import { createContext, useContext, useState, type CSSProperties, type FocusEvent, type KeyboardEvent } from 'react';
import type { Preview, PreviewNode } from '../../modules/preview/index.ts';

const icons: Record<string, LucideIcon> = { x: X, plus: Plus, search: Search, check: Check, star: Star };
export const iconNames = Object.keys(icons);

const toReact = (style: Record<string, string>) => Object.fromEntries(Object.entries(style).map(([k, v]) => [k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()), v])) as CSSProperties;

/** What the preview reports back. Nothing here edits the specification. */
export interface Live {
  /** A person used the component: a property changes, as it would in an app. */
  set: (property: 'checked' | 'selected' | 'value', value: boolean | string) => void;
  /** An event fired. `nested` is true for a component inside a slot. */
  fire: (event: string, nested: boolean) => void;
  dismiss: () => void;
}

/** Whether the component styles its own focus; if not, the preview draws a plain ring so focus is never invisible. */
const ownsFocus = (node: PreviewNode): boolean => Boolean(node.focus) || node.children.some((c) => !c.component && ownsFocus(c));
const Pointer = createContext({ hover: false, focus: false });
const press = (act: () => void) => (e: KeyboardEvent) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  act();
};

/** A component's outermost node tracks the pointer and keyboard for everything inside it. */
function Root({ node, live, nested }: { node: PreviewNode; live: Live; nested: boolean }) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const { role, name, disabled, events } = node.component!;
  const act = {
    button: () => live.fire(events[0] ?? 'click', nested),
    checkbox: () => { const on = !node.children.some((c) => c.checked); live.set('checked', on); live.fire(events[0] ?? 'change', nested); },
    radio: () => { live.set('checked', true); live.fire(events[0] ?? 'change', nested); },
  }[role];
  const checked = role === 'checkbox' || role === 'radio' ? node.children.some((c) => c.checked) : undefined;
  return (
    <Pointer.Provider value={{ hover: hover && !disabled, focus: focus && !disabled }}>
      <div
        className={['pv-root', act && !disabled && 'pv-root--act', !ownsFocus(node) && 'pv-root--ring'].filter(Boolean).join(' ')}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        onFocus={(e: FocusEvent) => setFocus(e.target.matches(':focus-visible'))}
        onBlur={() => setFocus(false)}
        {...(act && { role, 'aria-label': name, tabIndex: disabled ? -1 : 0, 'aria-disabled': disabled || undefined, 'aria-checked': checked, onClick: () => !disabled && act(), onKeyDown: press(() => !disabled && act()) })}
        {...(role === 'dialog' && { role, 'aria-label': 'Dialog preview', onKeyDown: (e: KeyboardEvent) => e.key === 'Escape' && live.dismiss() })}
      >
        <Body node={node} live={live} nested={nested} />
      </div>
    </Pointer.Provider>
  );
}

function Node({ node, live, nested }: { node: PreviewNode; live: Live; nested: boolean }) {
  return node.component ? <Root node={node} live={live} nested={nested} /> : <Body node={node} live={live} nested={nested} />;
}

/** One tab. It tracks its own pointer so only the one under it changes. */
function Tab({ node, live, choose }: { node: PreviewNode; live: Live; choose: (step: number) => void }) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const select = () => { live.set('selected', node.text ?? ''); live.fire('selectionChange', false); };
  return (
    <button
      type="button" role="tab" aria-selected={node.selected} tabIndex={node.selected ? 0 : -1} className="pv-text pv-tab" data-part={node.part} data-selected={node.selected}
      style={toReact({ ...node.style, ...(hover && node.hover), ...(focus && node.focus) })}
      onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}
      onFocus={(e) => setFocus(e.target.matches(':focus-visible'))} onBlur={() => setFocus(false)}
      onClick={select}
      onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); choose(e.key === 'ArrowRight' ? 1 : -1); } }}
    >{node.text}</button>
  );
}

function Body({ node, live, nested }: { node: PreviewNode; live: Live; nested: boolean }) {
  const pointer = useContext(Pointer);
  const style = toReact({ ...node.style, ...(pointer.hover && node.hover), ...(pointer.focus && node.focus) });
  const data = { 'data-part': node.part };
  const type = (value: string) => { live.set('value', value); live.fire('valueChange', nested); };
  switch (node.element) {
    case 'icon': {
      const Icon = icons[node.text ?? ''] ?? Circle;
      return <span className="pv-icon" style={style} {...data}><Icon size={16} aria-hidden="true" /></span>;
    }
    case 'checkbox':
    case 'radio':
      return (
        <span className="pv-check" style={style} {...data} data-checked={node.checked}>
          {node.checked && (node.element === 'checkbox' ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <span className="pv-dot" />)}
        </span>
      );
    case 'input':
      return <input className="pv-input" style={style} {...data} type={node.inputType} value={node.text} placeholder={node.placeholder} disabled={node.disabled} aria-invalid={node.invalid || undefined} aria-label={node.part} autoComplete="off" onChange={(e) => type(e.target.value)} />;
    case 'select': {
      // The specification lists no options, so these are stand-ins.
      const options = [...new Set([node.text ?? '', 'Option 1', 'Option 2', 'Option 3'])];
      return (
        <span className="pv-select" style={style} {...data}>
          {node.text}<ChevronDown size={16} aria-hidden="true" />
          <select aria-label={node.part} value={node.text} disabled={node.disabled} onChange={(e) => type(e.target.value)}>{options.map((o) => <option key={o} value={o}>{o || 'Choose…'}</option>)}</select>
        </span>
      );
    }
    case 'text':
    case 'heading':
      return <span className={`pv-${node.element}`} style={style} {...data}>{node.text}</span>;
    default: {
      const tabs = node.children.some((c) => c.selected !== undefined);
      const choose = (step: number) => {
        const at = node.children.findIndex((c) => c.selected);
        const next = (at + step + node.children.length) % node.children.length;
        live.set('selected', node.children[next]!.text ?? '');
        requestAnimationFrame(() => document.querySelector<HTMLElement>('.canvas [role="tab"][aria-selected="true"]')?.focus());
      };
      return (
        <div className="pv-box" style={style} {...data} {...(tabs && { role: 'tablist' })}>
          {node.text}
          {node.children.map((child) => (tabs ? <Tab key={child.key} node={child} live={live} choose={choose} /> : <Node key={child.key} node={child} live={live} nested={nested || Boolean(child.component)} />))}
        </div>
      );
    }
  }
}

export function PreviewCanvas({ preview, background, color, width, live }: { preview: Preview; background: string; color: string; width?: number; live: Live }) {
  return (
    <>
      <div className="canvas" style={{ background, color }} role="group" aria-label={`Live preview of ${preview.name}`}>
        <div className="canvas__frame" style={{ width: width ?? '100%' }}><Node node={preview.root} live={live} nested={false} /></div>
      </div>
      {preview.notes.map((note) => <p key={note} className="hint bad">{note}</p>)}
    </>
  );
}
