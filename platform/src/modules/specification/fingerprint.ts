/** Stable text and a short fingerprint of a value, ignoring key order. Not for security. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().filter((k) => (value as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

export function fingerprint(value: unknown): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (const ch of canonical(value)) {
    a = Math.imul(a ^ ch.codePointAt(0)!, 0x01000193);
    b = Math.imul(b ^ ch.codePointAt(0)!, 0x85ebca6b);
  }
  return `${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}`;
}
