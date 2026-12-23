import { describe, expect, it } from 'vitest';
import { buildPackage, MANIFEST, packageTypes } from '../src/modules/packages/index.ts';
import { buildSite } from '../src/modules/publishing/index.ts';
import { deprecate, newRegistry, sha256 } from '../src/modules/registry/index.ts';
import { validateDocument } from '../src/modules/validation/index.ts';
import { byName, demo, edited, release, twoReleases } from './distribution.fixtures.ts';

describe('documentation site', () => {
  it('has a page per component for each version, plus latest, tokens and search', async () => {
    const { registry } = await twoReleases();
    const files = new Map(buildSite(registry).map((f) => [f.name, f.contents]));
    for (const path of ['index.html', 'latest/index.html', '1.0.0/components/button.html', '2.0.0/components/button.html', 'latest/tokens.html', 'latest/changes.html', 'assets/search-2.0.0.js', 'PRIVATE.txt']) expect([...files.keys()]).toContain(path);
    expect(files.get('latest/changes.html')).toContain('Migration notes');
    expect(files.get('latest/index.html')).toContain('noindex');
    // Every local link and asset resolves to a generated file.
    for (const [name, html] of files) {
      if (!name.endsWith('.html')) continue;
      for (const [, target] of html.matchAll(/(?:href|src)="([^"#]+)(?:#[^"]*)?"/g)) expect([...files.keys()], `${name} → ${target}`).toContain(new URL(target!, `http://x/${name}`).pathname.slice(1));
    }
  });

  it('escapes design-system text and allows no inline script or style', async () => {
    const hostile = edited(demo, (b) => {
      byName(b, 'Button').description = '<script>alert(1)</script>"><img src=x onerror=alert(2)>';
      byName(b, 'Button').documentation.supplementary = '</pre><script>alert(3)</script>';
    });
    const { registry } = await release(newRegistry('<b>Acme</b>', demo.workspace.id, { visibility: 'public' }), hostile, '1.0.0');
    const files = buildSite(registry);
    for (const f of files) {
      if (f.mediaType === 'text/html') {
        expect(f.contents).not.toMatch(/<script>|<img |<b>Acme|\sstyle=|\son\w+="/);
        expect(f.contents).not.toContain('noindex');
      }
      if (f.name.startsWith('assets/search')) expect(f.contents).not.toContain('<');
    }
  });

  it('marks deprecated components', async () => {
    const { registry } = await twoReleases();
    const result = deprecate(registry, { componentId: byName(demo, 'Badge').id, reason: 'Retired.' });
    const page = result.ok && buildSite(result.value).find((f) => f.name === 'latest/components/badge.html')!.contents;
    expect(page).toContain('<strong>Deprecated.</strong> Retired.');
  });
});

describe('packages', () => {
  it.each(packageTypes)('builds a %s package whose manifest matches its files', async (type) => {
    const { registry } = await twoReleases();
    const built = await buildPackage(registry, registry.releases.at(-1)!, type);
    if (!built.ok) throw new Error(built.error.message);
    const { manifest, files } = built.value;
    expect(files.at(-1)!.name).toBe(MANIFEST);
    expect(manifest.files).toHaveLength(files.length - 1);
    for (const entry of manifest.files) expect(await sha256(files.find((f) => f.name === entry.path)!.contents)).toBe(entry.sha256);
    expect(manifest.releaseHash).toBe(registry.releases.at(-1)!.hash);
  });

  it('bundles one component with what it needs, from the pinned release', async () => {
    const { registry } = await twoReleases();
    const built = await buildPackage(registry, registry.releases[0]!, 'components', byName(demo, 'Button').id);
    expect(built.ok && built.value.manifest.components.map((c) => c.name)).toEqual(['Button']);
    const spec = built.ok && built.value.files.find((f) => f.name === 'components/button.component.json')!;
    expect(spec && validateDocument(JSON.parse(spec.contents), 'Component').valid).toBe(true);
    expect(await buildPackage(registry, registry.releases[0]!, 'components', 'cmp_missing')).toMatchObject({ ok: false });
  });
});
