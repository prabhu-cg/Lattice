import type { Token, TokenValue } from '../specification/index.ts';

export const tokenPath = (token: Token) => token.path.join('.');

/** A short, human-readable form of a resolved value. */
export function formatValue(value: TokenValue): string {
  if (typeof value === 'number' || typeof value === 'string') return String(value);
  if (Array.isArray(value)) return value.map((v) => (typeof v === 'object' ? 'shadow' : v)).join(', ');
  if ('components' in value) return value.hex ?? `${value.colorSpace}(${value.components.join(' ')})`;
  if ('unit' in value) return `${value.value}${value.unit}`;
  if ('ref' in value) return `→ ${value.ref}`;
  if ('fontSize' in value) return `${formatValue(value.fontSize)} / ${value.lineHeight}`;
  if ('style' in value) return `${formatValue(value.width)} ${value.style}`;
  return `${formatValue(value.offsetX)} ${formatValue(value.offsetY)} ${formatValue(value.blur)}`;
}
