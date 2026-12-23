/** Registry files: validated on the way in, with every release checked against its hash. */
import { Ajv2020 } from 'ajv/dist/2020.js';
import semver from 'semver';
import schema from '../../../schemas/distribution/registry.schema.json' with { type: 'json' };
import { parseJson } from '../../shared/json.ts';
import { fail, ok, type Result } from '../../shared/result.ts';
import { migrate, type Bundle } from '../specification/index.ts';
import { validateDocument } from '../validation/index.ts';
import { releaseHash } from './publish.ts';
import type { Registry } from './types.ts';

const check = new Ajv2020({ allErrors: false }).compile(schema);

export async function verifyRegistry(value: unknown): Promise<Result<Registry>> {
  if (!check(value)) return fail('validation.failed', `Not a Lattice registry. ${check.errors?.[0]?.instancePath || '/'} ${check.errors?.[0]?.message}`);
  const registry = value as unknown as Registry;
  let previous: string | undefined;
  for (const release of registry.releases) {
    if (previous && !semver.gt(release.version, previous)) return fail('validation.failed', `Release ${release.version} is out of order or repeated.`);
    previous = release.version;
    if ((await releaseHash(release)) !== release.hash) return fail('validation.failed', `Release ${release.version} does not match its recorded hash. It was changed after publishing.`);
    const migrated = migrate(release.bundle);
    if (!migrated.ok) return fail('validation.failed', `Release ${release.version}: ${migrated.error.message}`);
    const report = validateDocument(migrated.value, 'Bundle');
    if (!report.valid) return fail('validation.failed', `Release ${release.version} does not hold a valid design system. ${report.issues[0]!.message}`);
    if ((migrated.value as unknown as Bundle).workspace.id !== registry.workspaceId) return fail('validation.failed', `Release ${release.version} belongs to another project.`);
  }
  return ok(registry);
}

export async function openRegistry(text: string): Promise<Result<Registry>> {
  const parsed = parseJson(text, { maxBytes: 40 * 1024 * 1024, maxDepth: 60 });
  return parsed.ok ? verifyRegistry(parsed.value) : parsed;
}

/** Whether `next` keeps every release of `current` untouched. */
export function keepsHistory(current: Registry, next: Registry): boolean {
  return current.releases.every((r, i) => next.releases[i]?.version === r.version && next.releases[i].hash === r.hash) && current.deprecations.every((d, i) => next.deprecations[i]?.componentId === d.componentId);
}
