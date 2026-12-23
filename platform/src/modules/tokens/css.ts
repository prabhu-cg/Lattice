import type { TokenValue } from '../specification/index.ts';
import { cssColor } from './color.ts';

const weights: Record<string, number> = { thin: 100, hairline: 100, 'extra-light': 200, 'ultra-light': 200, light: 300, normal: 400, regular: 400, book: 400, medium: 500, 'semi-bold': 600, 'demi-bold': 600, bold: 700, 'extra-bold': 800, 'ultra-bold': 800, black: 900, heavy: 900, 'extra-black': 950, 'ultra-black': 950 };

const family = (v: string | string[]) => (Array.isArray(v) ? v : [v]).map((f) => (/^[a-z-]+$/i.test(f) ? f : `"${f.replace(/["\\]/g, '')}"`)).join(', ');

/** CSS text for a resolved (non-alias, non-typography) token value of a known type. */
export function cssValue(type: string, value: TokenValue): string {
  const v = value as any;
  switch (type) {
    case 'color': return cssColor(v);
    case 'dimension': case 'duration': return `${v.value}${v.unit}`;
    case 'fontFamily': return family(v);
    case 'fontWeight': return String(typeof v === 'string' ? weights[v] : v);
    case 'cubicBezier': return `cubic-bezier(${v.join(', ')})`;
    case 'number': return String(v);
    case 'shadow': return `${v.inset ? 'inset ' : ''}${[v.offsetX, v.offsetY, v.blur, v.spread].map((d) => `${d.value}${d.unit}`).join(' ')} ${cssColor(v.color)}`;
    case 'border': return `${v.width.value}${v.width.unit} ${v.style} ${cssColor(v.color)}`;
    case 'typography': return `${weights[v.fontWeight] ?? v.fontWeight} ${v.fontSize.value}${v.fontSize.unit}/${v.lineHeight} ${family(v.fontFamily)}`;
    default: return '';
  }
}
