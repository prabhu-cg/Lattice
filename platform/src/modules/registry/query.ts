/** Finding components in a registry and resolving what they depend on. */
import semver from 'semver';
import { fail, ok, type Result } from '../../shared/result.ts';
import type { Bundle, Component } from '../specification/index.ts';
import { findRelease, latest } from './publish.ts';
import type { DeprecationNotice, Registry, Release } from './types.ts';

export interface Entry {
  id: string;
  name: string;
  category: Component['category'];
  description: string;
  version: string;
  status: Component['status'];
  deprecation?: DeprecationNotice;
}

const notice = (registry: Registry, id: string) => registry.deprecations.find((d) => d.componentId === id);

export function discover(registry: Registry, filter: { version?: string; query?: string; category?: string; status?: string } = {}): Entry[] {
  const release = findRelease(registry, filter.version);
  const words = (filter.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return (release?.bundle.components ?? [])
    .map((c): Entry => {
      const deprecation = notice(registry, c.id);
      return { id: c.id, name: c.name, category: c.category, description: c.description, version: c.version, status: deprecation ? 'deprecated' : c.status, ...(deprecation && { deprecation }) };
    })
    .filter((e) => (!filter.category || e.category === filter.category) && (!filter.status || e.status === filter.status) && words.every((w) => `${e.name} ${e.description} ${e.category}`.toLowerCase().includes(w)));
}

/** Every published version of one component, newest first, with the releases that carry it. */
export function componentVersions(registry: Registry, idOrName: string) {
  const versions = new Map<string, string[]>();
  const id = registry.releases.flatMap((r) => r.bundle.components).reverse().find((c) => c.id === idOrName || c.name.toLowerCase() === idOrName.toLowerCase())?.id;
  for (const release of registry.releases) {
    const found = release.bundle.components.find((c) => c.id === id);
    if (found) versions.set(found.version, [...(versions.get(found.version) ?? []), release.version]);
  }
  return [...versions].map(([version, releases]) => ({ version, releases })).sort((a, b) => semver.rcompare(a.version, b.version));
}

export interface Resolved {
  release: string;
  component: Component;
  /** Everything it needs, in the order to install it: dependencies before dependants. */
  dependencies: Component[];
  tokenIds: string[];
  missing: string[];
  deprecation?: DeprecationNotice;
}

export const referencePattern = /^(?:lattice:(reg_[a-z0-9-]+)\/)?([A-Za-z0-9_-]+)(?:@(.+))?$/;

/** `lattice:reg_acme/Button@^2.0.0`. The range applies to the component's own version. */
export function resolveReference(registry: Registry, reference: string): Result<Resolved> {
  const match = reference.trim().match(referencePattern);
  if (!match) return fail('validation.failed', 'A reference looks like lattice:reg_name/Button@^1.0.0.');
  const [, registryId, wanted, range = '*'] = match;
  if (registryId && registryId !== registry.id) return fail('validation.failed', `That reference is for ${registryId}, not ${registry.id}.`);
  if (!semver.validRange(range)) return fail('validation.failed', `"${range}" is not a version range.`);
  const named = (c: Component) => c.id === wanted || c.name.toLowerCase() === wanted!.toLowerCase();
  const candidates = registry.releases
    .flatMap((release) => release.bundle.components.filter(named).map((component) => ({ release, component })))
    .filter((x) => semver.satisfies(x.component.version, range));
  // Newest component version, and the newest release that carries it.
  const best = candidates.reduce<(typeof candidates)[number] | undefined>((a, b) => (!a || semver.gte(b.component.version, a.component.version) ? b : a), undefined);
  if (!best) return fail('validation.failed', `No published version of ${wanted} satisfies ${range}.`);
  return ok(closure(registry, best.release, best.component));
}

/** A component with its dependencies, all taken from one release so they are known to work together. */
export function closure(registry: Registry, release: Release, component: Component): Resolved {
  const dependencies: Component[] = [];
  const missing: string[] = [];
  const seen = new Set([component.id]);
  const visit = (current: Component) => {
    const needs = [...current.dependencies.filter((d) => d.kind === 'required').map((d) => d.componentId), ...current.slots.flatMap((s) => (s.required ? (s.allowedComponentIds ?? []) : []))];
    for (const id of needs) {
      if (seen.has(id)) continue;
      seen.add(id);
      const found = release.bundle.components.find((c) => c.id === id);
      if (!found) {
        missing.push(id);
        continue;
      }
      visit(found);
      dependencies.push(found);
    }
  };
  visit(component);
  const tokenIds = tokensUsed(release.bundle, [component, ...dependencies]);
  const deprecation = notice(registry, component.id);
  return { release: release.version, component, dependencies, tokenIds, missing, ...(deprecation && { deprecation }) };
}

/** Tokens the components refer to, including the ones those alias. */
export function tokensUsed(bundle: Bundle, components: Component[]): string[] {
  const tokens = new Map(bundle.tokenCollections.flatMap((c) => c.tokens.map((t) => [t.id as string, t] as const)));
  const used = new Set<string>();
  const add = (id: string) => {
    const token = tokens.get(id);
    if (!token || used.has(id)) return;
    used.add(id);
    for (const value of Object.values(token.values)) if (value && typeof value === 'object' && 'ref' in value) add(value.ref as string);
  };
  for (const match of JSON.stringify(components).matchAll(/"(tok_[a-z0-9-]+)"/g)) add(match[1]!);
  return [...used];
}

export function changelog(registry: Registry): string {
  const lines = [`# ${registry.name} changelog`, ''];
  for (const release of [...registry.releases].reverse()) {
    lines.push(`## ${release.version} (${release.publishedAt.slice(0, 10)})`, '');
    if (release.notes) lines.push(release.notes, '');
    if (release.migrationNotes) lines.push('### Migration', '', release.migrationNotes, '');
    for (const [heading, level] of [['Breaking changes', 'major'], ['Additions and changes', 'minor'], ['Fixes', 'patch']] as const) {
      const items = release.changes.filter((c) => c.level === level);
      if (items.length) lines.push(`### ${heading}`, '', ...items.map((c) => `- **${c.name}**: ${c.details.join(' ')}`), '');
    }
  }
  if (registry.deprecations.length) lines.push('## Deprecated components', '', ...registry.deprecations.map((d) => `- **${d.name}** (since ${d.since}): ${d.reason}${d.replacementId ? ` Use ${latest(registry)?.bundle.components.find((c) => c.id === d.replacementId)?.name ?? d.replacementId} instead.` : ''}`), '');
  return `${lines.join('\n').trimEnd()}\n`;
}
