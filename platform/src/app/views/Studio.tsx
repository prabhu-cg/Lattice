import { Copy, Download, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adapters } from '../../modules/adapters/index.ts';
import { componentMarkdown } from '../../modules/documentation/index.ts';
import { exportComponent, propsSchema, typescriptTypes, type ComponentFormat } from '../../modules/export/index.ts';
import type { Bundle, Component } from '../../modules/specification/index.ts';
import { duplicateComponent, removeComponent, timestamp, usedBy } from '../../modules/studio/index.ts';
import { validateDocument } from '../../modules/validation/index.ts';
import { parseJson } from '../../shared/json.ts';
import { download } from '../download.ts';
import type { Apply } from '../store.ts';
import { Chip, Confirm, Dialog, IconButton, SelectField, Tabs, TextField, plural } from '../ui.tsx';
import { Editor } from './Editor.tsx';
import { Playground } from './Playground.tsx';
import { locate } from './Validation.tsx';
import type { Issue } from '../../modules/validation/index.ts';

export const studioTabs = [{ id: 'design', label: 'Design' }, { id: 'code', label: 'Code' }, { id: 'docs', label: 'Docs' }] as const;
export type StudioTab = (typeof studioTabs)[number]['id'];

type CodeFormat = ComponentFormat | 'react' | 'vue';
const formats: [ComponentFormat, string][] = [['json', 'Canonical JSON'], ['schema', 'JSON Schema of properties'], ['types', 'TypeScript types'], ['markdown', 'Markdown documentation']];
const codeFormats: [CodeFormat, string][] = [...formats, ['react', 'React component'], ['vue', 'Vue component']];

function generated(bundle: Bundle, id: string, framework: 'react' | 'vue') {
  const result = adapters.find((a) => a.framework === framework)!.generate(bundle, id);
  return result.ok ? result.value[0]!.contents : result.error.message;
}

function Code({ component, bundle, apply }: { component: Component; bundle: Bundle; apply: Apply }) {
  const [format, setFormat] = useState<CodeFormat>('json');
  const source = JSON.stringify(component, null, 2);
  const [draft, setDraft] = useState(source);
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  useEffect(() => { setDraft(source); setError(undefined); }, [source]);
  const shown = format === 'json' ? draft : format === 'schema' ? JSON.stringify(propsSchema(component), null, 2) : format === 'types' ? typescriptTypes(component) : format === 'markdown' ? componentMarkdown(bundle, component) : generated(bundle, component.id, format);

  const applyDraft = () => {
    const parsed = parseJson(draft);
    if (!parsed.ok) return setError(parsed.error.message);
    const report = validateDocument(parsed.value, 'Component');
    if (!report.valid) return setError(report.issues.slice(0, 5).map((i) => `${i.path}: ${i.message}`).join('\n'));
    const next = parsed.value as Component;
    if (next.id !== component.id) return setError('The id identifies this component and cannot be changed.');
    setError(apply({ ...bundle, components: bundle.components.map((c) => (c.id === component.id ? next : c)) }));
  };

  return (
    <div className="code-pane">
      <div className="playground__bar">
        <SelectField label="Format" value={format} options={codeFormats} onChange={(v) => { setFormat(v as CodeFormat); setCopied(false); }} />
        <button type="button" className="btn btn--outline btn--sm" onClick={() => void navigator.clipboard.writeText(shown).then(() => setCopied(true), () => setError('The browser would not allow copying.'))}><Copy size={15} aria-hidden="true" />{copied ? 'Copied' : 'Copy'}</button>
        {format === 'json' && draft !== source && (
          <>
            <button type="button" className="btn btn--primary btn--sm" onClick={applyDraft}>Apply changes</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setDraft(source); setError(undefined); }}>Discard</button>
          </>
        )}
      </div>
      {error && <pre className="bad error-list" role="alert">{error}</pre>}
      <textarea className="code" aria-label={`${component.name} as ${format}`} spellCheck={false} readOnly={format !== 'json'} value={shown} onChange={(e) => setDraft(e.target.value)} />
    </div>
  );
}

export function Studio({ bundle, component, tab, issues, base, apply }: { bundle: Bundle; component: Component; tab: StudioTab; issues: Issue[]; base: string; apply: Apply }) {
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();
  const dependants = usedBy(bundle, component.id);
  const here = `${base}/components/${component.id}`;
  const mine = issues.filter((i) => locate(i, bundle, base).href === here);

  const change = (next: Component | ((draft: Component) => void)) => {
    let updated: Component;
    if (typeof next === 'function') {
      updated = structuredClone(component);
      next(updated);
    } else updated = next;
    if (updated === component || JSON.stringify(updated) === JSON.stringify(component)) return undefined;
    const stamped = { ...updated, metadata: { ...updated.metadata, updatedAt: timestamp() } };
    const message = apply({ ...bundle, components: bundle.components.map((c) => (c.id === component.id ? stamped : c)) });
    setError(message);
    return message;
  };

  const save = (format: ComponentFormat) => {
    const result = exportComponent(bundle, component.id, format, componentMarkdown);
    if (!result.ok) return setError(result.error.message);
    void download([result.value], component.name);
    setExporting(false);
  };

  const saveCode = (framework: 'react' | 'vue') => {
    const result = adapters.find((a) => a.framework === framework)!.generate(bundle, component.id);
    if (!result.ok) return setError(result.error.message);
    void download(result.value, `${component.name}-${framework}`);
    setExporting(false);
  };

  return (
    <div className={tab === 'design' ? 'split split--drawer split--wide' : 'split'}>
      <div className="split__main">
        <div className="page-head">
          <div className="title"><h1>{component.name}</h1><Chip kind="neutral">{component.status}</Chip></div>
          <div className="actions">
            <IconButton label="Duplicate component" onClick={() => { const result = duplicateComponent(bundle, component.id)!; const message = apply(result.bundle); setError(message); if (!message) location.hash = `${base}/components/${result.component.id}`; }}><Copy size={15} aria-hidden="true" /></IconButton>
            <IconButton label="Delete component" onClick={() => setDeleting(true)}><Trash2 size={15} aria-hidden="true" /></IconButton>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => { setError(undefined); setExporting(true); }}><Download size={15} aria-hidden="true" />Export</button>
          </div>
        </div>
        <Tabs label={`${component.name} views`} tabs={[...studioTabs]} active={tab} onSelect={(t) => (location.hash = `${here}/${t}`)} />
        {mine.length > 0 && <p className="notice notice--warn">{plural(mine.length, 'issue')}: {mine[0]!.message} <a href={`${base}/validation`}>See all</a></p>}
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === 'design' && <Playground key={component.id} bundle={bundle} component={component} />}
          {tab === 'code' && (
            <div className="code-split">
              <Code key={component.id} component={component} bundle={bundle} apply={apply} />
              <Playground key={component.id} bundle={bundle} component={component} />
            </div>
          )}
          {tab === 'docs' && (
            <div className="code-split">
              <div>
                <h2>Written by hand</h2>
                <TextField key={component.id} label="Supplementary notes" multiline rows={14} hint="Saved with the component, kept in its own section, never overwritten by generation." value={component.documentation.supplementary ?? ''} onCommit={(v) => change((d) => { if (v.trim()) d.documentation.supplementary = v; else delete d.documentation.supplementary; })} />
              </div>
              <div>
                <h2>Generated preview</h2>
                <pre className="code markdown" tabIndex={0}>{componentMarkdown(bundle, component)}</pre>
              </div>
            </div>
          )}
        </div>
      </div>
      {tab === 'design' && <Editor key={component.id} bundle={bundle} component={component} change={change} />}

      {exporting && (
        <Dialog title={`Export ${component.name}`} onClose={() => setExporting(false)}>
          {error && <p className="bad" role="alert">{error}</p>}
          <div className="export-list">{formats.map(([f, label]) => <button key={f} type="button" className="btn btn--outline" onClick={() => save(f)}>{label}</button>)}
            {adapters.map((a) => <button key={a.framework} type="button" className="btn btn--outline" onClick={() => saveCode(a.framework)}>{a.label} component, styles and mapping</button>)}
          </div>
        </Dialog>
      )}
      {deleting && (dependants.length ? (
        <Dialog title={`${component.name} is in use`} onClose={() => setDeleting(false)}>
          <p>{dependants.map((c) => c.name).join(', ')} {dependants.length === 1 ? 'depends' : 'depend'} on it. Remove those dependencies first.</p>
        </Dialog>
      ) : (
        <Confirm title={`Delete ${component.name}?`} body={<p>It will be removed from this project. You can undo this.</p>} action="Delete component" onClose={() => setDeleting(false)} onConfirm={() => { apply(removeComponent(bundle, component.id)); location.hash = `${base}/components`; }} />
      ))}
    </div>
  );
}
