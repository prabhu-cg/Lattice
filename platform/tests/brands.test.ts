import { describe, expect, it } from 'vitest';
import { newRegistry, planRelease, openRegistry, publish, releaseHash } from '../src/modules/registry/index.ts';
import { applyBrand, migrate, type Brand, type Bundle } from '../src/modules/specification/index.ts';
import { css } from '../src/modules/export/index.ts';
import { validateProject } from '../src/modules/validation/index.ts';
import { byName, demo, edited, release } from './distribution.fixtures.ts';

const colour = demo.tokenCollections.find((c) => c.category === 'color')!;
const token = colour.tokens.find((t) => t.path.join('.') === 'color.action.primary')!;
const mode = colour.modes[0]!.id;
const red = { colorSpace: 'srgb' as const, components: [0.6, 0.05, 0.05] as [number, number, number] };
const brand = (id: string, extra: Partial<Brand> = {}): Brand => ({ id: `brand_${id}`, name: id, overrides: [], variants: [], ...extra });
const value = (bundle: Bundle) => bundle.tokenCollections.flatMap((c) => c.tokens).find((t) => t.id === token.id)!.values[mode];
const withBrands = (...brands: Brand[]) => ({ ...structuredClone(demo), brands });

/** A 1.1 document, as V1.5 wrote it. */
const as11 = (bundle: Bundle) => JSON.parse(JSON.stringify(bundle).replaceAll('"schemaVersion":"1.2.0"', '"schemaVersion":"1.1.0"'));

describe('multi-brand', () => {
  const parent = brand('parent', { overrides: [{ tokenId: token.id, values: { [mode]: red } }] });
  const child = brand('child', { parentId: 'brand_parent' });

  it('inherits overrides, lets the child win, and leaves the shared system alone', () => {
    const bundle = withBrands(parent, child);
    expect(validateProject(bundle).issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(value(applyBrand(bundle, 'brand_child'))).toEqual(red);
    const own = withBrands(parent, { ...child, overrides: [{ tokenId: token.id, values: { [mode]: { ...red, components: [0, 0, 0.6] } } }] });
    expect(value(applyBrand(own, 'brand_child'))).toMatchObject({ components: [0, 0, 0.6] });
    expect(value(bundle)).toEqual(value(demo));
    expect(applyBrand(bundle, undefined).brands).toBeUndefined();
  });

  it('adds and replaces variants for one brand only', () => {
    const button = byName(demo, 'Button');
    const variant = { ...structuredClone(button.variants[0]!), id: 'var_brand-extra' as never, name: 'Brand style' };
    const bundle = withBrands(brand('b', { variants: [{ componentId: button.id, variant }] }));
    expect(byName(applyBrand(bundle, 'brand_b'), 'Button').variants).toHaveLength(button.variants.length + 1);
    expect(byName(bundle, 'Button').variants).toHaveLength(button.variants.length);
  });

  it('allows a brand-only variant option', () => {
    const button = byName(demo, 'Button');
    const variant = structuredClone(button.variants[0]!);
    variant.options.push({ value: 'campaign', styles: [] });
    const bundle = withBrands(brand('b', { variants: [{ componentId: button.id, variant }] }));
    expect(validateProject(bundle).issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(byName(demo, 'Button').variants[0]!.options.some((o) => o.value === 'campaign')).toBe(false);
  });

  it('gives brand-specific exports from the ordinary exporters', () => {
    const bundle = withBrands(parent);
    const sheet = (b: Bundle) => { const r = css(b); return r.ok ? r.value : ''; };
    expect(sheet(applyBrand(bundle, 'brand_parent'))).not.toBe(sheet(applyBrand(bundle, undefined)));
  });

  it.each([
    ['brand.unknown-parent', brand('a', { parentId: 'brand_gone' })],
    ['brand.unknown-token', brand('a', { overrides: [{ tokenId: 'tok_gone', values: { [mode]: red } }] })],
    ['brand.unknown-mode', brand('a', { overrides: [{ tokenId: token.id, values: { mode_gone: red } }] })],
    ['brand.invalid-value', brand('a', { overrides: [{ tokenId: token.id, values: { [mode]: { value: 4, unit: 'px' } } }] })],
    ['brand.unknown-component', brand('a', { variants: [{ componentId: 'cmp_gone', variant: byName(demo, 'Button').variants[0]! }] })],
  ])('reports %s', (code, bad) => {
    expect(validateProject(withBrands(bad)).issues.map((i) => i.code)).toContain(code);
  });

  it('refuses a loop', () => {
    const issues = validateProject(withBrands(brand('a', { parentId: 'brand_b' }), brand('b', { parentId: 'brand_a' }))).issues;
    expect(issues.map((i) => i.code)).toContain('brand.cycle');
  });
});

describe('moving from 1.1', () => {
  it('migrates a project to 1.2 with nothing lost', () => {
    const result = migrate(as11(demo));
    expect(result.ok && result.value).toEqual(demo);
  });

  it('does not count the new format as a change to published releases', async () => {
    const first = await release(newRegistry('Acme', demo.workspace.id), demo, '1.0.0');
    // The same release as V1.5 stored it.
    const stored = { ...first.release, bundle: as11(first.release.bundle) };
    stored.hash = await releaseHash(stored);
    const registry = { ...first.registry, releases: [stored] };
    expect((await openRegistry(JSON.stringify(registry))).ok).toBe(true);
    expect(planRelease(registry, first.bundle).changes).toEqual([]);
    const next = edited(first.bundle, (b) => void (b.brands = [brand('new')]));
    expect(planRelease(registry, next)).toMatchObject({ level: 'minor', changes: [{ kind: 'brand', type: 'added' }] });
    expect((await publish(registry, next, { version: '1.1.0' })).ok).toBe(true);
  });
});
