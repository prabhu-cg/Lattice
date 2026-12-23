import { demoProject } from '../samples/demo.ts';
import { newRegistry, publish, type Registry } from '../src/modules/registry/index.ts';
import type { Bundle } from '../src/modules/specification/index.ts';

export const demo = demoProject();
export const byName = (bundle: Bundle, name: string) => bundle.components.find((c) => c.name === name)!;
export const edited = (bundle: Bundle, edit: (b: Bundle) => void) => {
  const next = structuredClone(bundle);
  edit(next);
  return next;
};
export async function release(registry: Registry, bundle: Bundle, version: string, migrationNotes = '') {
  const result = await publish(registry, bundle, { version, migrationNotes, now: '2026-12-23T10:00:00Z' });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

/** 1.0.0, then a breaking 2.0.0 that removes a Button property. */
export async function twoReleases(visibility: Registry['visibility'] = 'private') {
  const first = await release(newRegistry('Acme', demo.workspace.id, { visibility }), demo, '1.0.0');
  const next = edited(first.bundle, (b) => void byName(b, 'Button').events.pop());
  const second = await release(first.registry, next, '2.0.0', 'Stop listening for press on Button.');
  return { registry: second.registry, project: second.bundle };
}
