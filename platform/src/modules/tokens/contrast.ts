import type { ColorValue } from '../specification/index.ts';

function luminance(c: ColorValue): number | undefined {
  if (c.colorSpace !== 'srgb' || (c.alpha ?? 1) < 1) return undefined;
  const [r, g, b] = c.components.map((v) => {
    if (typeof v !== 'number') return NaN;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return Number.isNaN(l) ? undefined : l;
}

/** WCAG contrast ratio. Undefined when it cannot be computed (non-sRGB or translucent colours). */
export function contrastRatio(a: ColorValue, b: ColorValue): number | undefined {
  const x = luminance(a);
  const y = luminance(b);
  if (x === undefined || y === undefined) return undefined;
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
