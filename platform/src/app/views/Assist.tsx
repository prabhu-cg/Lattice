import { useRef, useState, type FormEvent } from 'react';
import { createProvider, presets, runTask, type Proposal, type Task } from '../../modules/ai/index.ts';
import type { Bundle } from '../../modules/specification/index.ts';
import type { Apply } from '../store.ts';
import { SelectField } from '../ui.tsx';
import { useAction } from '../useAction.tsx';
import { Changes } from './Changes.tsx';

/** Kept in memory for this page only. The key is never written to storage. */
const settings = { preset: 'anthropic', model: presets[0].model as string, baseUrl: '', apiKey: '' };

const jobs = [
  ['generate', 'Create a component from a description'],
  ['properties', 'Suggest properties'],
  ['variants', 'Suggest variants and states'],
  ['documentation', 'Draft usage documentation'],
  ['accessibility', 'Suggest accessibility improvements'],
  ['tokens', 'Propose token mappings'],
  ['analyse', 'Analyse the component library'],
  ['consolidate', 'Suggest components to merge'],
  ['migrate', 'Write a migration plan'],
] as const;
type Job = (typeof jobs)[number][0];

export function Assist({ bundle, apply }: { bundle: Bundle; apply: Apply }) {
  const [form, setForm] = useState({ ...settings });
  const [job, setJob] = useState<Job>(bundle.components.length ? 'documentation' : 'generate');
  const [componentId, setComponentId] = useState(bundle.components[0]?.id ?? '');
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ proposal: Proposal; from: Bundle }>();
  const abort = useRef<AbortController>(undefined);
  const { busy, run, notices } = useAction();
  const preset = presets.find((p) => p.id === form.preset)!;
  const set = (change: Partial<typeof settings>) => {
    Object.assign(settings, change);
    setForm({ ...settings });
  };
  const needsComponent = ['properties', 'variants', 'documentation', 'accessibility', 'tokens'].includes(job);
  const needsText = job === 'generate' || job === 'migrate';

  const task = (): Task =>
    job === 'generate' ? { kind: 'generate', description: text }
    : job === 'tokens' ? { kind: 'tokens', componentId }
    : job === 'analyse' || job === 'consolidate' || job === 'migrate' ? { kind: 'review', focus: job, ...(text && { detail: text }) }
    : { kind: 'improve', componentId, focus: job };

  const ask = (event: FormEvent) => {
    event.preventDefault();
    setResult(undefined);
    abort.current = new AbortController();
    const signal = abort.current.signal;
    void run(async () => {
      const provider = createProvider(preset.kind === 'anthropic' ? { kind: 'anthropic', apiKey: form.apiKey, model: form.model } : { kind: 'openai-compatible', apiKey: form.apiKey, model: form.model, baseUrl: form.baseUrl });
      try {
        setResult({ proposal: await runTask(provider, bundle, task(), { signal }), from: bundle });
      } catch (error) {
        if (!signal.aborted) throw error;
        return 'Stopped.';
      }
    });
  };

  const stale = result && result.from !== bundle;
  const approve = () =>
    void run(async () => {
      const refused = apply(result!.proposal.next!);
      if (refused) throw new Error(refused);
      setResult(undefined);
      return 'Applied. Undo reverses it.';
    });

  return (
    <>
      <div className="page-head"><h1>AI assist</h1></div>
      <p className="lead-line">Optional. You choose the provider and use your own key. Suggestions are checked against the model, and nothing changes until you approve it.</p>
      <form className="form" onSubmit={ask}>
        <fieldset>
          <legend>Provider</legend>
          <SelectField label="Service" value={form.preset} options={presets.map((p) => [p.id, p.name])} onChange={(id) => { const p = presets.find((x) => x.id === id)!; set({ preset: id, model: p.model, baseUrl: p.baseUrl, apiKey: '' }); }} />
          {preset.kind === 'openai-compatible' && <label className="field">Address<input value={form.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} required placeholder="https://example.com/v1" /></label>}
          <label className="field">Model<input value={form.model} onChange={(e) => set({ model: e.target.value })} required /></label>
          <label className="field">API key{form.preset === 'local' && ' (if it needs one)'}<input type="password" autoComplete="off" spellCheck={false} value={form.apiKey} onChange={(e) => set({ apiKey: e.target.value })} required={form.preset !== 'local' && form.preset !== 'other'} /></label>
          <p className="hint">The key stays in this page’s memory and is forgotten when you close or reload it. Requests go straight from your browser to the service, with the project details needed for the task.</p>
        </fieldset>
        <SelectField label="Task" value={job} options={jobs.map(([v, l]) => [v, l])} onChange={(v) => { setJob(v as Job); setResult(undefined); }} />
        {needsComponent && (bundle.components.length ? <SelectField label="Component" value={componentId} options={bundle.components.map((c) => [c.id, c.name])} onChange={setComponentId} /> : <p className="empty-note">This project has no components yet.</p>)}
        {needsText && <label className="field">{job === 'generate' ? 'Describe the component' : 'Describe the change'}<textarea rows={4} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} required /></label>}
        <div className="actions">
          <button type="submit" className="btn btn--primary" disabled={busy || (needsComponent && !componentId)}>{busy ? 'Waiting for the model…' : 'Suggest'}</button>
          {busy && <button type="button" className="btn btn--outline" onClick={() => abort.current?.abort()}>Stop</button>}
        </div>
      </form>
      {notices}
      {result && (
        <section className="group" aria-labelledby="suggestion">
          <h2 id="suggestion">Suggestion</h2>
          {result.proposal.advice.length > 0 && <ul className="findings">{result.proposal.advice.map((a, i) => <li key={i}><strong>{a.subject}</strong><br />{a.message}</li>)}</ul>}
          {result.proposal.next ? <Changes changes={result.proposal.changes} /> : result.proposal.advice.length === 0 && <p className="empty-note">Nothing new was suggested.</p>}
          {result.proposal.notes.length > 0 && <ul className="muted">{result.proposal.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          <p className="muted">Written by a model and not checked by a person. Read it before relying on it.</p>
          {stale && <p className="notice notice--warn" role="status">The project changed since this was suggested. Ask again.</p>}
          {result.proposal.next && (
            <div className="actions">
              <button type="button" className="btn btn--primary" disabled={stale} onClick={approve}>Approve and apply</button>
              <button type="button" className="btn btn--outline" onClick={() => setResult(undefined)}>Discard</button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
