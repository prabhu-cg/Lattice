import { fail, ok, type Result } from '../../shared/result.ts';

export const CURRENT_SCHEMA_VERSION = '1.0.0';

export interface Migration {
  from: string;
  to: string;
  /** Pure: returns a new document and never mutates its input. */
  migrate(document: Record<string, unknown>): Record<string, unknown>;
}

/** 1.0.0 is the first format version, so there is nothing to migrate from yet. */
export const migrations: Migration[] = [];

const major = (v: string) => Number(v.split('.')[0]);

export function migrate(document: unknown, registry: Migration[] = migrations, target: string = CURRENT_SCHEMA_VERSION): Result<Record<string, unknown>> {
  const version = (document as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (typeof version !== 'string') return fail('migration.unsupported-version', 'The file does not declare a schemaVersion, so it is not a Lattice document.');
  let current = document as Record<string, unknown>;
  let at = version;
  const seen = new Set<string>();
  while (at !== target) {
    if (major(at) > major(target)) return fail('migration.unsupported-version', `This file uses format ${at}, which is newer than this app supports (${target}).`);
    const step = registry.find((m) => m.from === at);
    if (!step || seen.has(at)) return fail('migration.no-path', `There is no migration from format ${at} to ${target}.`);
    seen.add(at);
    current = { ...step.migrate(current), schemaVersion: step.to };
    at = step.to;
  }
  return ok(current);
}
