import type { ColorValue } from '../specification/index.ts';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const channel = (v: number | 'none') => Math.round(clamp(v === 'none' ? 0 : v) * 255).toString(16).padStart(2, '0');

/** Parses #rgb or #rrggbb into an sRGB DTCG colour. */
export function fromHex(input: string): ColorValue | undefined {
  let hex = input.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(hex)) hex = [...hex].map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/.test(hex)) return undefined;
  const components = [0, 2, 4].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) / 255) * 1e6) / 1e6) as [number, number, number];
  return { colorSpace: 'srgb', components, hex: `#${hex}` };
}

export function toHex(color: ColorValue): string | undefined {
  if (color.colorSpace !== 'srgb') return color.hex;
  return `#${color.components.slice(0, 3).map((v) => channel(v as number | 'none')).join('')}`;
}

/** A CSS colour string. Spaces CSS cannot express directly use color(). */
export function cssColor(c: ColorValue): string {
  const [a, b, d] = c.components;
  const alpha = c.alpha === undefined || c.alpha >= 1 ? '' : ` / ${c.alpha}`;
  if (c.colorSpace === 'srgb' && !alpha) return toHex(c)!;
  if (c.colorSpace === 'hsl' || c.colorSpace === 'hwb') return `${c.colorSpace}(${a} ${b === 'none' ? b : `${b}%`} ${d === 'none' ? d : `${d}%`}${alpha})`;
  if (['lab', 'lch', 'oklab', 'oklch'].includes(c.colorSpace)) return `${c.colorSpace}(${a} ${b} ${d}${alpha})`;
  return `color(${c.colorSpace} ${a} ${b} ${d}${alpha})`;
}
