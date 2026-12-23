import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { changelog, compare, componentVersions, deprecate, discover, newRegistry, openRegistry, planRelease, publish, registryStore, resolveReference } from '../src/modules/registry/index.ts';
import { byName, demo, edited, release, twoReleases } from './distribution.fixtures.ts';

const empty = () => newRegistry('Acme', demo.workspace.id);

describe('versioning', () => {
  it('starts at the design system version and records every component', async () => {
    const plan = planRelease(empty(), demo);
    expect(plan.problems).toEqual([]);
    expect(plan.changes.every((c) => c.type === 'added')).toBe(true);
    expect((await release(empty(), demo, plan.minimum)).release.bundle.components).toHaveLength(demo.components.length);
  });

  it('classifies patch, minor and breaking changes', async () => {
    const first = await release(empty(), demo, '1.0.0');
    const patch = edited(first.bundle, (b) => void (byName(b, 'Button').description = 'Reworded.'));
    expect(planRelease(first.registry, patch)).toMatchObject({ level: 'patch', minimum: '1.0.1' });
    const minor = edited(first.bundle, (b) => byName(b, 'Button').properties.push({ id: 'prop_extra', name: 'extra', description: '', type: 'boolean', required: false, since: '1.1.0' } as never));
    expect(compare(first.release.bundle, minor)[0]).toMatchObject({ level: 'minor', details: ['Property "extra" added.'] });
    const major = edited(first.bundle, (b) => void (byName(b, 'Button').properties.find((p) => !p.required)!.required = true));
    expect(planRelease(first.registry, major)).toMatchObject({ level: 'major', minimum: '2.0.0' });
    expect(planRelease(first.registry, major).breaking).toHaveLength(1);
  });

  it('versions each component on its own, never backwards', async () => {
    const first = await release(empty(), demo, '1.0.0');
    const before = byName(first.bundle, 'Badge').version;
    const next = edited(first.bundle, (b) => void (byName(b, 'Button').description = 'Reworded.'));
    const second = await release(first.registry, next, '1.0.1');
    expect(byName(second.bundle, 'Badge').version).toBe(before);
    expect(byName(second.bundle, 'Button').version).not.toBe(byName(first.bundle, 'Button').version);
    const lowered = edited(second.bundle, (b) => void (byName(b, 'Button').version = '0.0.1'));
    expect(byName(planRelease(second.registry, lowered).bundle, 'Button').version).toBe(byName(second.bundle, 'Button').version);
  });

  it('keeps dependency ranges satisfiable when a component goes major, and says so', async () => {
    const first = await release(empty(), demo, '1.0.0');
    const next = edited(first.bundle, (b) => void byName(b, 'Button').events.pop());
    const plan = planRelease(first.registry, next);
    expect(plan.problems).toEqual([]);
    expect(plan.rangeUpdates.length).toBeGreaterThan(0);
    expect(plan.rangeUpdates.every((u) => u.dependency === 'Button' && u.range === '^2.0.0')).toBe(true);
  });

  it('refuses a version that understates the change, repeats one, or lacks migration notes', async () => {
    const first = await release(empty(), demo, '1.0.0');
    const next = edited(first.bundle, (b) => void byName(b, 'Button').events.pop());
    const message = async (version: string, migrationNotes = 'Notes') => {
      const r = await publish(first.registry, next, { version, migrationNotes });
      return r.ok ? '' : r.error.message;
    };
    expect(await message('1.1.0')).toContain('2.0.0 or higher');
    expect(await message('1.0.0')).toContain('already published');
    expect(await message('two')).toContain('not a semantic version');
    expect(await message('2.0.0', '')).toContain('migration notes');
    expect(await publish(first.registry, first.bundle, { version: '1.0.1' })).toMatchObject({ ok: false, error: { message: 'Nothing has changed since the last release.' } });
  });

  it('treats a new CSS prefix as breaking', async () => {
    const first = await release(empty(), demo, '1.0.0');
    const next = edited(first.bundle, (b) => void (b.designSystems[0]!.cssPrefix = 'zz'));
    expect(planRelease(first.registry, next)).toMatchObject({ level: 'major', minimum: '2.0.0' });
  });

  it('will not publish another project or an invalid one', async () => {
    const first = await release(empty(), demo, '1.0.0');
    expect(planRelease(first.registry, edited(demo, (b) => void (b.workspace.id = 'wsp_other' as never))).problems[0]).toContain('different project');
    expect(planRelease(empty(), edited(demo, (b) => void (byName(b, 'Button').name = ''))).problems[0]).toContain('validation');
  });
});

describe('immutability', () => {
  it('leaves published releases alone when the project or a later release changes', async () => {
    const first = await release(empty(), demo, '1.0.0');
    const snapshot = JSON.stringify(first.release);
    first.bundle.components[0]!.description = 'Edited after publishing';
    const second = await release(first.registry, first.bundle, '1.0.1');
    expect(JSON.stringify(second.registry.releases[0])).toBe(snapshot);
  });

  it('detects a release that was edited in the file', async () => {
    const { registry } = await twoReleases();
    expect((await openRegistry(JSON.stringify(registry))).ok).toBe(true);
    const tampered = structuredClone(registry);
    tampered.releases[0]!.bundle.components[0]!.description = 'changed';
    expect(await openRegistry(JSON.stringify(tampered))).toMatchObject({ ok: false, error: { message: expect.stringContaining('1.0.0 does not match') } });
    expect(await openRegistry(JSON.stringify({ ...registry, releases: [...registry.releases].reverse() }))).toMatchObject({ ok: false });
    expect(await openRegistry('{"kind":"Registry"}')).toMatchObject({ ok: false });
    expect(await openRegistry('{"__proto__":{}}')).toMatchObject({ ok: false, error: { code: 'parse.forbidden-key' } });
  });

  it('accepts a newer copy of a registry and refuses an older one', async () => {
    const store = registryStore(new IDBFactory());
    const { registry } = await twoReleases();
    const older = { ...registry, releases: registry.releases.slice(0, 1) };
    expect((await store.receive(older)).ok).toBe(true);
    expect(await store.receive(registry)).toMatchObject({ ok: true, value: { revision: 1 } });
    expect(await store.receive(older)).toMatchObject({ ok: false, error: { code: 'storage.conflict' } });
  });

  it('cannot be rewritten through the browser store', async () => {
    const store = registryStore(new IDBFactory());
    const { registry } = await twoReleases();
    expect((await store.create(registry)).ok).toBe(true);
    expect(await store.save({ ...registry, releases: registry.releases.slice(1) })).toMatchObject({ ok: false, error: { code: 'storage.conflict' } });
    const saved = await store.save({ ...registry, description: 'New words' });
    expect(saved).toMatchObject({ ok: true, value: { revision: 1 } });
    expect(await store.save(registry)).toMatchObject({ ok: false, error: { message: expect.stringContaining('another tab') } });
    expect((await store.list())).toMatchObject({ ok: true, value: [{ id: registry.id }] });
  });
});

describe('discovery and references', () => {
  it('searches and filters by category, status and version', async () => {
    const { registry } = await twoReleases();
    expect(discover(registry, { query: 'butt' }).map((e) => e.name)).toContain('Button');
    expect(discover(registry, { category: 'forms' }).every((e) => e.category === 'forms')).toBe(true);
    expect(discover(registry, { version: '1.0.0' })).toHaveLength(demo.components.length);
    expect(discover(registry, { version: '9.0.0' })).toEqual([]);
  });

  it('resolves a range against component versions', async () => {
    const { registry } = await twoReleases();
    const [newest, oldest] = componentVersions(registry, 'Button');
    expect(resolveReference(registry, 'Button')).toMatchObject({ ok: true, value: { release: '2.0.0', component: { version: newest!.version } } });
    expect(resolveReference(registry, `lattice:${registry.id}/Button@${oldest!.version}`)).toMatchObject({ ok: true, value: { release: '1.0.0' } });
    expect(resolveReference(registry, 'Button@^9.0.0')).toMatchObject({ ok: false });
    expect(resolveReference(registry, 'lattice:reg_other/Button')).toMatchObject({ ok: false });
    expect(resolveReference(registry, 'Button@nonsense')).toMatchObject({ ok: false });
  });

  it('brings required dependencies and their tokens, once, even in a cycle', async () => {
    const depends = (id: string, on: string) => ({ id: `dep_${id}`, componentId: on, range: '*', kind: 'required' }) as never;
    const linked = edited(demo, (b) => {
      const [a, c] = [byName(b, 'Button'), byName(b, 'Badge')];
      a.dependencies = [depends('a', c.id)];
      c.dependencies = [depends('b', a.id)];
    });
    const plan = planRelease(empty(), linked);
    if (plan.problems.length) return expect(plan.problems[0]).toMatch(/validation/);
    const { registry } = await release(empty(), linked, '1.0.0');
    const found = resolveReference(registry, 'Button');
    expect(found.ok && found.value.dependencies.map((d) => d.name)).toEqual(['Badge']);
    expect(found.ok && found.value.tokenIds.length).toBeGreaterThan(0);
  });

  it('keeps deprecation notices and puts them in the changelog', async () => {
    const { registry } = await twoReleases();
    const badge = byName(demo, 'Badge');
    const result = deprecate(registry, { componentId: badge.id, reason: 'Use a chip.', replacementId: byName(demo, 'Button').id });
    if (!result.ok) throw new Error(result.error.message);
    expect(discover(result.value, { status: 'deprecated' }).map((e) => e.name)).toEqual(['Badge']);
    expect(resolveReference(result.value, 'Badge')).toMatchObject({ ok: true, value: { deprecation: { reason: 'Use a chip.' } } });
    expect(changelog(result.value)).toContain('**Badge** (since 2.0.0): Use a chip. Use Button instead.');
    expect(changelog(result.value)).toContain('### Breaking changes');
    expect(deprecate(result.value, { componentId: badge.id, reason: 'again' }).ok).toBe(false);
    expect((await openRegistry(JSON.stringify(result.value))).ok).toBe(true);
  });
});
