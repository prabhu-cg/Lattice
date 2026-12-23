export const slug = (text: string) => text.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item';

/** The first of `prefix_base`, `prefix_base-2`, … that is not taken. */
export function uniqueId(prefix: string, base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const root = `${prefix}_${slug(base)}`.slice(0, 72);
  let id = root;
  for (let n = 2; used.has(id); n++) id = `${root}-${n}`;
  return id;
}

export function uniqueName(base: string, taken: Iterable<string>, join = ''): string {
  const used = new Set(taken);
  let name = base;
  for (let n = 2; used.has(name); n++) name = `${base}${join}${n}`;
  return name;
}

/** Every id in a document tree. */
export function collectIds(node: unknown, into: Set<string> = new Set()): Set<string> {
  if (node && typeof node === 'object') {
    const id = (node as { id?: unknown }).id;
    if (typeof id === 'string') into.add(id);
    for (const child of Object.values(node)) collectIds(child, into);
  }
  return into;
}
