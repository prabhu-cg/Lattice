import { Download } from 'lucide-react';
import { useState } from 'react';
import { componentMarkdown } from '../../modules/documentation/index.ts';
import { blockingIssues, exportProject, fileStem, type ProjectFormat } from '../../modules/export/index.ts';
import type { Bundle } from '../../modules/specification/index.ts';
import { download } from '../download.ts';
import { plural } from '../ui.tsx';

const outputs: [ProjectFormat, string, string][] = [
  ['project', 'Complete project', 'One .lattice.json file with everything. Use it as your backup; importing it restores the same ids.'],
  ['dtcg', 'Design tokens (DTCG)', 'DTCG 2025.10 JSON, one file per theme.'],
  ['css', 'CSS custom properties', 'Variables for :root, with overrides for the dark theme.'],
  ['docs', 'Documentation', 'One Markdown file per component, including your notes.'],
  ['schemas', 'JSON Schemas', 'A JSON Schema of each component’s properties.'],
  ['types', 'TypeScript types', 'A props interface for each component.'],
];

export function Export({ bundle, base }: { bundle: Bundle; base: string }) {
  const [error, setError] = useState<string>();
  const blocked = blockingIssues(bundle).length;
  const run = (format: ProjectFormat) => {
    const result = exportProject(bundle, format, componentMarkdown);
    if (!result.ok) return setError(result.error.message);
    if (!result.value.length) return setError('There are no components to export yet.');
    setError(undefined);
    void download(result.value, `${fileStem(bundle.workspace.name)}-${format}`);
  };
  return (
    <>
      <div className="page-head"><h1>Export</h1></div>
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
      {blocked > 0 && (
        <p className="muted storage-note">To back up work that is not finished, <button type="button" className="link" onClick={() => void download([{ name: `${fileStem(bundle.workspace.name)}.draft.lattice.json`, mediaType: 'application/json', contents: `${JSON.stringify(bundle, null, 2)}\n` }], 'draft')}>download a draft backup</button>. It can be imported again and keeps the errors.</p>
      )}
    </>
  );
}
