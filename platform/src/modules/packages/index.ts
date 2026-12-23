/** Export packages: one release, with a machine-readable manifest of every file in it. */
import { adapters } from '../adapters/index.ts';
import { exportContext } from '../context/index.ts';
import { componentMarkdown } from '../documentation/index.ts';
import { css, dtcg, fileStem, modeNames, propsSchema, typescriptTypes, type ExportFile } from '../export/index.ts';
import { buildSite } from '../publishing/index.ts';
import { changelog, closure, gitBlobSha, sha256, type Registry, type Release } from '../registry/index.ts';
import type { Bundle, Component } from '../specification/index.ts';
import { fail, ok, type Result } from '../../shared/result.ts';

export const packageTypes = ['complete', 'components', 'tokens', 'docs', 'react', 'vue'] as const;
export type PackageType = (typeof packageTypes)[number];

export interface Manifest {
  kind: 'PackageManifest';
  formatVersion: '1.0.0';
  type: PackageType;
  name: string;
  version: string;
  registry: { id: string; visibility: Registry['visibility'] };
  releaseHash: string;
  components: { id: string; name: string; version: string; status: Component['status']; deprecated?: { reason: string; replacementId?: string }; dependencies: string[] }[];
  files: { path: string; bytes: number; sha256: string; gitSha: string }[];
}

export const MANIFEST = 'lattice-manifest.json';
const file = (name: string, mediaType: string, contents: string): ExportFile => ({ name, mediaType, contents });
const json = (name: string, value: unknown) => file(name, 'application/json', `${JSON.stringify(value, null, 2)}\n`);

function tokenFiles(bundle: Bundle): Result<ExportFile[]> {
  const sheet = css(bundle);
  if (!sheet.ok) return sheet;
  const modes = modeNames(bundle).filter((m, _, all) => m !== 'default' || all.length === 1);
  return ok([...modes.map((m) => json(`tokens/${fileStem(m)}.tokens.json`, dtcg(bundle, m))), file('tokens/tokens.css', 'text/css', sheet.value)]);
}

function framework(bundle: Bundle, components: Component[], name: 'react' | 'vue'): Result<ExportFile[]> {
  const adapter = adapters.find((a) => a.framework === name)!;
  const files = new Map<string, ExportFile>();
  for (const component of components) {
    const result = adapter.generate(bundle, component.id);
    if (!result.ok) return result;
    for (const f of result.value) files.set(f.name, f);
  }
  return ok([...files.values()]);
}

function contents(registry: Registry, release: Release, components: Component[], type: PackageType): Result<ExportFile[]> {
  const { bundle } = release;
  const specs = components.flatMap((c) => [json(`components/${fileStem(c.name)}.component.json`, c), json(`schemas/${fileStem(c.name)}.props.schema.json`, propsSchema(c)), file(`types/${c.name}.types.ts`, 'text/plain', typescriptTypes(c))]);
  const docs = components.map((c) => file(`docs/${fileStem(c.name)}.md`, 'text/markdown', componentMarkdown(bundle, c)));
  const history = file('CHANGELOG.md', 'text/markdown', changelog({ ...registry, releases: registry.releases.slice(0, registry.releases.indexOf(release) + 1) }));
  switch (type) {
    case 'components':
      return ok(specs);
    case 'tokens':
      return tokenFiles(bundle);
    case 'docs':
      return ok([...docs, ...buildSite(registry, { versions: [release.version] }).map((f) => ({ ...f, name: `site/${f.name}` })), history]);
    case 'react':
    case 'vue':
      return framework(bundle, components, type);
    case 'complete': {
      const parts = [tokenFiles(bundle), framework(bundle, components, 'react'), framework(bundle, components, 'vue'), exportContext(bundle)] as const;
      for (const part of parts) if (!part.ok) return part;
      const [tokens, react, vue, context] = parts.map((p) => (p as { value: ExportFile[] }).value);
      return ok([json('design-system.lattice.json', bundle), ...tokens!, ...specs, ...docs, ...react!, ...vue!, ...context!.map((f) => ({ ...f, name: `context/${f.name}` })), history]);
    }
  }
}

export async function buildPackage(registry: Registry, release: Release, type: PackageType, only?: string): Promise<Result<{ manifest: Manifest; files: ExportFile[] }>> {
  let components = release.bundle.components;
  if (only) {
    const wanted = components.find((c) => c.id === only);
    if (!wanted) return fail('validation.failed', `That component is not in release ${release.version}.`);
    components = [...closure(registry, release, wanted).dependencies, wanted];
  }
  const built = contents(registry, release, components, type);
  if (!built.ok) return built;
  if (!built.value.length) return fail('validation.failed', 'There is nothing of that kind in this release.');
  const files = [...built.value].sort((a, b) => a.name.localeCompare(b.name));
  const unsafe = files.find((f) => f.name.startsWith('/') || f.name.split('/').some((s) => s === '..' || s === ''));
  if (unsafe) return fail('validation.failed', `"${unsafe.name}" is not a safe file name.`);
  const manifest: Manifest = {
    kind: 'PackageManifest',
    formatVersion: '1.0.0',
    type,
    name: registry.name,
    version: release.version,
    registry: { id: registry.id, visibility: registry.visibility },
    releaseHash: release.hash,
    components: components.map((c) => {
      const notice = registry.deprecations.find((d) => d.componentId === c.id);
      return { id: c.id, name: c.name, version: c.version, status: notice ? 'deprecated' : c.status, ...(notice && { deprecated: { reason: notice.reason, ...(notice.replacementId && { replacementId: notice.replacementId }) } }), dependencies: c.dependencies.map((d) => d.componentId) };
    }),
    files: await Promise.all(files.map(async (f) => ({ path: f.name, bytes: new TextEncoder().encode(f.contents).length, sha256: await sha256(f.contents), gitSha: await gitBlobSha(f.contents) }))),
  };
  return ok({ manifest, files: [...files, json(MANIFEST, manifest)] });
}
