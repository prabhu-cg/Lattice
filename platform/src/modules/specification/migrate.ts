import { fail, ok, type Result } from '../../shared/result.ts';

export const CURRENT_SCHEMA_VERSION = '1.2.0';

export interface Migration {
  from: string;
  to: string;
  /** Pure: returns a new document and never mutates its input. */
  migrate(document: Record<string, unknown>): Record<string, unknown>;
}

type Doc = Record<string, any>;

/** 1.1 added optional fields. Token tiers are inferred: a token that only aliases is semantic. */
const toTier = (token: Doc): Doc => ({ tier: Object.values(token.values ?? {}).every((v: any) => v && typeof v === 'object' && 'ref' in v) ? 'semantic' : 'global', ...token });
const upgrade = (doc: Doc): Doc => {
  const next: Doc = { ...doc, schemaVersion: '1.1.0' };
  if (doc.kind === 'TokenCollection' && Array.isArray(doc.tokens)) next.tokens = doc.tokens.map(toTier);
  if (doc.kind === 'Bundle') {
    if (doc.workspace) next.workspace = upgrade(doc.workspace);
    for (const key of ['designSystems', 'tokenCollections', 'components']) if (Array.isArray(doc[key])) next[key] = doc[key].map(upgrade);
  }
  return next;
};

/** 1.2 only adds optional brands and human reviews, so only the version changes. */
const restamp = (doc: Doc): Doc => {
  const next: Doc = { ...doc, schemaVersion: '1.2.0' };
  if (doc.kind === 'Bundle') {
    if (doc.workspace) next.workspace = restamp(doc.workspace);
    for (const key of ['designSystems', 'tokenCollections', 'components']) if (Array.isArray(doc[key])) next[key] = doc[key].map(restamp);
  }
  return next;
};

export const migrations: Migration[] = [
  { from: '1.0.0', to: '1.1.0', migrate: upgrade },
  { from: '1.1.0', to: '1.2.0', migrate: restamp },
];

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
