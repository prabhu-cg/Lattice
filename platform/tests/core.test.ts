import { describe, expect, it } from 'vitest';
import { acme } from '../samples/acme/index.ts';
import { exportProject } from '../src/modules/export/index.ts';
import { openProject } from '../src/modules/import/index.ts';
import { migrate } from '../src/modules/specification/index.ts';
import { contrastRatio, createTokenIndex, resolveToken } from '../src/modules/tokens/index.ts';
import { validateProject } from '../src/modules/validation/index.ts';
import { parseJson } from '../src/shared/json.ts';

describe('tokens', () => {
  const index = createTokenIndex(acme.tokenCollections);
  it('follows aliases per mode and falls back to the default mode', () => {
    const dark = resolveToken(index, 'tok_surface', 'dark');
    expect(dark.ok && dark.value.chain).toEqual(['tok_surface', 'tok_night']);
    const fallback = resolveToken(index, 'tok_action-primary', 'dark');
    expect(fallback.ok && fallback.value.value).toMatchObject({ hex: '#ebaf20' });
  });
  it('computes WCAG contrast', () => {
    const white = { colorSpace: 'srgb', components: [1, 1, 1] } as const;
    const black = { colorSpace: 'srgb', components: [0, 0, 0] } as const;
    expect(contrastRatio({ ...white, components: [1, 1, 1] }, { ...black, components: [0, 0, 0] })).toBeCloseTo(21);
    expect(contrastRatio({ colorSpace: 'oklch', components: [1, 0, 0] }, { ...black, components: [0, 0, 0] })).toBeUndefined();
  });
});

describe('untrusted input', () => {
  it.each([
    ['not json', 'parse.invalid-json'],
    ['{"__proto__": {"polluted": true}}', 'parse.forbidden-key'],
    [`${'['.repeat(60)}${']'.repeat(60)}`, 'parse.too-deep'],
  ])('rejects %s', (text, code) => {
    const result = parseJson(text);
    expect(!result.ok && result.error.code).toBe(code);
  });
  it('rejects files over the size limit', () => {
    const result = parseJson('"aaaaaaaaaa"', { maxBytes: 5, maxDepth: 5 });
    expect(!result.ok && result.error.code).toBe('parse.too-large');
  });
});

describe('migration', () => {
  const registry = [{ from: '0.9.0', to: '1.0.0', migrate: (d: Record<string, unknown>) => ({ ...d, renamed: d.old }) }];
  it('applies steps without mutating the input', () => {
    const input = { schemaVersion: '0.9.0', old: 1 };
    const result = migrate(input, registry, '1.0.0');
    expect(result.ok && result.value).toMatchObject({ schemaVersion: '1.0.0', renamed: 1 });
    expect(input.schemaVersion).toBe('0.9.0');
  });
  it.each(['2.0.0', '0.1.0', undefined])('refuses version %s', (schemaVersion) => {
    expect(migrate({ schemaVersion }, registry, '1.0.0').ok).toBe(false);
  });
});

describe('import and export', () => {
  it('round-trips the sample project', () => {
    const file = exportProject(acme, 'project', () => '');
    expect(file.ok).toBe(true);
    if (!file.ok) return;
    const reopened = openProject(file.value[0]!.contents);
    expect(reopened.ok && reopened.value.bundle).toEqual(acme);
  });
  it('withholds the bundle when the structure is wrong', () => {
    const result = openProject('{"schemaVersion":"1.1.0","kind":"Bundle"}');
    expect(result.ok && result.value.bundle).toBeUndefined();
    expect(result.ok && result.value.report.valid).toBe(false);
  });
});

describe('performance budget', () => {
  it('validates 300 components in under 1.5 seconds', () => {
    const big = structuredClone(acme) as any;
    for (let n = 0; n < 99; n++) {
      for (const source of acme.components) {
        // Re-id every entity of the copy so the project stays valid.
        const text = JSON.stringify(source).replace(/"(cmp|part|prop|var|state|slot|evt|a11y|impl|dep|doc|ex)_/g, `"$1_n${n}-`);
        const copy = JSON.parse(text);
        big.components.push(copy);
      }
    }
    const start = performance.now();
    const report = validateProject(big);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(report.issues.filter((i) => i.code === 'id.duplicate')).toEqual([]);
  });
});
