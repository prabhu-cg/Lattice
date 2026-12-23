import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { adapters } from '../../modules/adapters/index.ts';
import { exportContext } from '../../modules/context/index.ts';
import { componentMarkdown } from '../../modules/documentation/index.ts';
import { blockingIssues, exportProject, fileStem, type ExportFile, type ProjectFormat } from '../../modules/export/index.ts';
import { ok, type Result } from '../../shared/result.ts';
import { applyBrand, brandsOf, type Bundle } from '../../modules/specification/index.ts';
import { download } from '../download.ts';
import { SelectField, plural } from '../ui.tsx';

type Output = ProjectFormat | 'context' | 'react' | 'vue';

const outputs: [Output, string, string][] = [
  ['project', 'Complete project', 'One .lattice.json file with everything. Use it as your backup; importing it restores the same ids.'],
  ['dtcg', 'Design tokens (DTCG)', 'DTCG 2025.10 JSON, one file per theme.'],
  ['css', 'CSS custom properties', 'Variables for :root, with overrides for the dark theme.'],
  ['docs', 'Documentation', 'One Markdown file per component, including your notes.'],
  ['schemas', 'JSON Schemas', 'A JSON Schema of each component’s properties.'],
  ['types', 'TypeScript types', 'A props interface for each component.'],
  ['react', 'React components', 'A component, its stylesheet, an example and a mapping table for each component.'],
  ['vue', 'Vue components', 'The same for Vue 3, using slots and emitted events.'],
  ['context', 'AI context', 'DESIGN.md, COMPONENTS.md, a file per component, JSON specifications and agent instructions. No AI service is called.'],
];

export function Export({ bundle: shared, base }: { bundle: Bundle; base: string }) {
  const [brandId, setBrandId] = useState('');
  const brand = brandsOf(shared).find((b) => b.id === brandId);
  // A brand is exported as an ordinary project: the shared system with its differences applied.
  const bundle = useMemo(() => {
    if (!brand) return shared;
    const applied = applyBrand(shared, brand.id);
    return { ...applied, workspace: { ...applied.workspace, name: `${applied.workspace.name} ${brand.name}` } };
  }, [shared, brand]);
  const [error, setError] = useState<string>();
  const blocked = blockingIssues(bundle).length;
  const build = (format: Output): Result<ExportFile[]> => {
    if (format === 'context') return exportContext(bundle);
    if (format !== 'react' && format !== 'vue') return exportProject(bundle, format, componentMarkdown);
    const adapter = adapters.find((a) => a.framework === format)!;
    const files = new Map<string, ExportFile>();
    for (const component of bundle.components) {
      const result = adapter.generate(bundle, component.id);
      if (!result.ok) return result;
      for (const file of result.value) files.set(file.name, file);
    }
    return ok([...files.values()]);
  };
  const run = (format: Output) => {
    const result = build(format);
    if (!result.ok) return setError(result.error.message);
    if (!result.value.length) return setError('There are no components to export yet.');
    setError(undefined);
    void download(result.value, `${fileStem(bundle.workspace.name)}-${format}`);
  };
  return (
    <>
      <div className="page-head"><h1>Export</h1>{brandsOf(shared).length > 0 && <SelectField label="Brand" value={brand?.id ?? ''} options={[['', 'Shared system'], ...brandsOf(shared).map((b): [string, string] => [b.id, b.name])]} onChange={setBrandId} />}</div>
      {blocked > 0 && <p className="notice notice--error">{plural(blocked, 'error')} to fix before anything can be exported. <a href={`${base}/validation`}>Review them</a></p>}
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <ul className="projects">
        {outputs.map(([format, name, description]) => (
          <li key={format}>
            <span className="export-name"><strong>{name}</strong><span className="muted">{description}</span></span>
            <button type="button" className={format === 'project' ? 'btn btn--primary btn--sm' : 'btn btn--outline btn--sm'} disabled={blocked > 0} onClick={() => run(format)} aria-label={`Download ${name}`}><Download size={15} aria-hidden="true" />Download</button>
          </li>
        ))}
      </ul>
      <section className="after-list">
        <h2>Use with an MCP client</h2>
        <p>A local server lets coding agents read this design system. It is optional and cannot change anything. Download the complete project, then point your client at the server in your copy of the Lattice repository:</p>
        <pre><code>{`node platform/src/mcp/main.ts /path/to/${fileStem(bundle.workspace.name)}.lattice.json`}</code></pre>
        <p className="muted">Setup for common clients is in <code>platform/docs/mcp.md</code>.</p>
      </section>
      {blocked > 0 && (
        <p className="muted storage-note">To back up work that is not finished, <button type="button" className="link" onClick={() => void download([{ name: `${fileStem(bundle.workspace.name)}.draft.lattice.json`, mediaType: 'application/json', contents: `${JSON.stringify(shared, null, 2)}\n` }], 'draft')}>download a draft backup</button>. It can be imported again and keeps the errors.</p>
      )}
    </>
  );
}
