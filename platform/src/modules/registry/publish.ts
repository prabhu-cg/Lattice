/** Publishing adds a release. Nothing here can alter one that exists. */
import semver from 'semver';
import { fail, ok, type Result } from '../../shared/result.ts';
import type { Bundle } from '../specification/index.ts';
import { validateProject } from '../validation/index.ts';
import { canonical, compare, content, highest, nextVersion } from './diff.ts';
import { sha256 } from './hash.ts';
import type { Change, Level, Registry, Release } from './types.ts';

export const latest = (registry: Registry) => registry.releases.at(-1);
export const findRelease = (registry: Registry, version?: string) => (version === undefined || version === 'latest' ? latest(registry) : registry.releases.find((r) => r.version === version));

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'registry';

export function newRegistry(name: string, workspaceId: string, options: { description?: string; visibility?: Registry['visibility']; key?: string } = {}): Registry {
  return { kind: 'Registry', formatVersion: '1.0.0', id: `reg_${slug(name)}${options.key ? `-${options.key}` : ''}`, workspaceId, name: name.trim() || 'Registry', description: options.description ?? '', visibility: options.visibility ?? 'private', revision: 0, releases: [], deprecations: [] };
}

export interface Plan {
  previous?: string;
  changes: Change[];
  level: Level | undefined;
  /** The lowest release version that is allowed. */
  minimum: string;
  components: { id: string; name: string; from?: string; to: string; raised: boolean }[];
  /** Dependency ranges rewritten because a component's version was raised past them. */
  rangeUpdates: { component: string; dependency: string; range: string }[];
  /** The project as it would be published, with component versions raised where needed. */
  bundle: Bundle;
  breaking: Change[];
  problems: string[];
}

/** Works out what publishing this project would do. Changes nothing. */
export function planRelease(registry: Registry, project: Bundle): Plan {
  const previous = latest(registry);
  const bundle = structuredClone(project);
  const problems: string[] = [];
  if (bundle.workspace.id !== registry.workspaceId) problems.push('This registry belongs to a different project.');

  // A component's version is measured against the newest it has ever had here, so a number is never reused.
  const published = (id: string) => registry.releases.flatMap((r) => r.bundle.components.filter((c) => c.id === id)).sort((a, b) => semver.compare(a.version, b.version)).at(-1);
  const rangeUpdates: Plan['rangeUpdates'] = [];
  let changes: Change[];
  for (;;) {
    changes = compare(previous?.bundle, bundle);
    for (const component of bundle.components) {
      const old = published(component.id);
      if (!old) continue;
      const unchanged = canonical(content(old)) === canonical(content(component));
      const floor = unchanged ? old.version : nextVersion(old.version, changes.find((c) => c.id === component.id)?.level ?? 'patch');
      if (unchanged) component.version = old.version;
      else if (semver.lt(component.version, floor)) component.version = floor;
    }
    // A range that held for the project's own numbers must still hold for the published ones.
    let updated = false;
    for (const component of bundle.components) {
      for (const dependency of component.dependencies) {
        const target = bundle.components.find((c) => c.id === dependency.componentId);
        const before = project.components.find((c) => c.id === dependency.componentId);
        if (!target || !before || semver.satisfies(target.version, dependency.range) || !semver.satisfies(before.version, dependency.range)) continue;
        dependency.range = `^${target.version}`;
        rangeUpdates.push({ component: component.name, dependency: target.name, range: dependency.range });
        updated = true;
      }
    }
    if (!updated) break;
  }
  const errors = validateProject(bundle).issues.filter((i) => i.severity === 'error');
  if (errors.length) problems.push(`Fix ${errors.length} validation ${errors.length === 1 ? 'error' : 'errors'} first. ${errors[0]!.message}`);
  if (previous && !changes.length) problems.push('Nothing has changed since the last release.');
  if (!previous && !bundle.components.length && !bundle.tokenCollections.some((c) => c.tokens.length)) problems.push('There is nothing to publish.');
  const components = bundle.components.map((component) => {
    const old = published(component.id);
    const wanted = project.components.find((c) => c.id === component.id)!.version;
    return { id: component.id as string, name: component.name, ...(old && { from: old.version }), to: component.version, raised: component.version !== wanted };
  });

  const level = highest(changes.map((c) => c.level));
  const minimum = previous ? (level ? nextVersion(previous.version, level) : nextVersion(previous.version, 'patch')) : (bundle.designSystems[0]?.version ?? '1.0.0');
  return { ...(previous && { previous: previous.version }), changes, level, minimum, components, rangeUpdates, bundle, breaking: previous ? changes.filter((c) => c.level === 'major') : [], problems };
}

export const releaseHash = ({ hash: _, ...rest }: Release | (Omit<Release, 'hash'> & { hash?: string })) => sha256(canonical(rest));

export async function publish(registry: Registry, project: Bundle, request: { version: string; notes?: string; migrationNotes?: string; now?: string }): Promise<Result<{ registry: Registry; release: Release; bundle: Bundle }>> {
  const plan = planRelease(registry, project);
  if (plan.problems.length) return fail('validation.failed', plan.problems[0]!);
  const { version } = request;
  if (semver.valid(version) !== version) return fail('validation.failed', `"${version}" is not a semantic version such as 1.4.0.`);
  if (registry.releases.some((r) => r.version === version)) return fail('storage.conflict', `Version ${version} is already published and cannot be replaced.`);
  if (plan.previous && semver.lt(version, plan.minimum)) return fail('validation.failed', `These changes are ${plan.level}, so the version must be ${plan.minimum} or higher.`);
  const breaking = plan.breaking.length > 0 && semver.prerelease(version) === null;
  if (breaking && !request.migrationNotes?.trim()) return fail('validation.failed', 'This release has breaking changes. Write migration notes so people know what to do.');

  const bundle = plan.bundle;
  for (const system of bundle.designSystems) system.version = version;
  const unsigned = { version, publishedAt: request.now ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), notes: request.notes?.trim() ?? '', migrationNotes: request.migrationNotes?.trim() ?? '', changes: plan.changes, bundle };
  const release: Release = { ...unsigned, hash: await releaseHash(unsigned) };
  return ok({ registry: { ...registry, releases: [...registry.releases, release] }, release, bundle: structuredClone(bundle) });
}

export function deprecate(registry: Registry, notice: { componentId: string; reason: string; replacementId?: string; now?: string }): Result<Registry> {
  const current = latest(registry);
  const component = registry.releases.flatMap((r) => r.bundle.components).reverse().find((c) => c.id === notice.componentId);
  if (!current || !component) return fail('validation.failed', 'That component has not been published here.');
  if (!notice.reason.trim()) return fail('validation.failed', 'Say why it is deprecated.');
  if (notice.replacementId && (notice.replacementId === notice.componentId || !current.bundle.components.some((c) => c.id === notice.replacementId))) return fail('validation.failed', 'The replacement must be another component in the latest release.');
  if (registry.deprecations.some((d) => d.componentId === notice.componentId)) return fail('storage.conflict', `${component.name} is already deprecated.`);
  const entry = { componentId: notice.componentId, name: component.name, reason: notice.reason.trim(), ...(notice.replacementId && { replacementId: notice.replacementId }), since: current.version, at: notice.now ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') };
  return ok({ ...registry, deprecations: [...registry.deprecations, entry] });
}
