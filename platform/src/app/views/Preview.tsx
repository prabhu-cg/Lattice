/** Draws the preview tree. Only text and token values from the specification reach the DOM. */
import { Check, ChevronDown, Circle, Plus, Search, Star, X, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { Preview, PreviewNode } from '../../modules/preview/index.ts';

const icons: Record<string, LucideIcon> = { x: X, plus: Plus, search: Search, check: Check, star: Star };
export const iconNames = Object.keys(icons);

const toReact = (style: Record<string, string>) => Object.fromEntries(Object.entries(style).map(([k, v]) => [k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()), v])) as CSSProperties;

function Node({ node }: { node: PreviewNode }) {
  const style = toReact(node.style);
  const data = { 'data-part': node.part };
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
      return <input className="pv-input" style={style} {...data} readOnly tabIndex={-1} type={node.inputType} value={node.text} placeholder={node.placeholder} disabled={node.disabled} aria-invalid={node.invalid || undefined} aria-label={node.part} />;
    case 'select':
      return <span className="pv-select" style={style} {...data}>{node.text}<ChevronDown size={16} aria-hidden="true" /></span>;
    case 'text':
    case 'heading':
      return <span className={`pv-${node.element}`} style={style} {...data} data-selected={node.selected}>{node.text}</span>;
    default:
      return <div className="pv-box" style={style} {...data}>{node.text}{node.children.map((child) => <Node key={child.key} node={child} />)}</div>;
  }
}

export function PreviewCanvas({ preview, background, color, width }: { preview: Preview; background: string; color: string; width?: number }) {
  return (
    <>
      <div className="canvas" style={{ background, color }} role="img" aria-label={`Preview of ${preview.name}`}>
        <div className="canvas__frame" style={{ width: width ?? '100%' }}><Node node={preview.root} /></div>
      </div>
      {preview.notes.map((note) => <p key={note} className="hint bad">{note}</p>)}
    </>
  );
}
