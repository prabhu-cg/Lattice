import { FileUp } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { healthReport, openUsage, recordReview, reviewKinds, type Finding, type HealthReport, type Usage } from '../../modules/governance/index.ts';
import type { Registry } from '../../modules/registry/index.ts';
import type { Bundle, HumanReview } from '../../modules/specification/index.ts';
import { registries } from '../registries.ts';
import type { Apply } from '../store.ts';
import { Chip, Dialog, Table, plural, title } from '../ui.tsx';
import { Changes } from './Changes.tsx';

const states = { passed: ['pass', 'Passed'], failed: ['error', 'Failed'], stale: ['warning', 'Out of date'], none: ['neutral', 'Not reviewed'] } as const;

function Findings({ heading, items, none, base }: { heading: string; items: Finding[]; none: string; base: string }) {
  return (
    <details className="changes" open={items.length > 0 && items.length <= 8}>
      <summary><strong>{heading}</strong> <Chip kind={items.length ? 'warning' : 'pass'}>{items.length ? plural(items.length, 'finding') : 'None'}</Chip></summary>
      {items.length === 0 ? <p className="muted">{none}</p> : (
        <ul>{items.map((f) => <li key={f.id}>{f.componentId ? <a href={`${base}/components/${f.componentId}`}><strong>{f.subject}</strong></a> : <strong>{f.subject}</strong>}<br />{f.message}</li>)}</ul>
      )}
    </details>
  );
}

export function Health({ bundle, apply, base }: { bundle: Bundle; apply: Apply; base: string }) {
  const [registry, setRegistry] = useState<Registry>();
  const [usage, setUsage] = useState<Usage>();
  const [error, setError] = useState<string>();
  const [reviewing, setReviewing] = useState<HealthReport['humanReview'][number]>();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => void registries.list().then((r) => r.ok && setRegistry(r.value.find((x) => x.workspaceId === bundle.workspace.id))), [bundle.workspace.id]);
  const report = useMemo(() => healthReport(bundle, { ...(registry && { registry }), ...(usage && { usage }) }), [bundle, registry, usage]);
  const { automated, humanReview, drift, adoption } = report;
  const reviewed = humanReview.filter((r) => r.state === 'passed').length;

  const load = async (file: File | undefined) => {
    if (!file) return;
    const opened = openUsage(await file.text());
    if (opened.ok) setUsage(opened.value);
    setError(opened.ok ? undefined : opened.error.message);
  };

  const record = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = recordReview(bundle, {
      componentId: reviewing!.componentId,
      kind: data.get('kind') as HumanReview['kind'],
      result: data.get('result') as HumanReview['result'],
      reviewer: String(data.get('reviewer')).trim(),
      at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      ...(String(data.get('notes')).trim() && { notes: String(data.get('notes')).trim() }),
    });
    setError(apply(next));
    setReviewing(undefined);
  };

  return (
    <>
      <div className="page-head"><h1>Health</h1></div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}

      <section className="group" aria-labelledby="automated">
        <h2 id="automated">Automated checks</h2>
        <p className="lead-line">{plural(automated.errors, 'error')} and {plural(automated.warnings, 'warning')} from <a href={`${base}/validation`}>validation</a>. These are computed from the files and do not show that anything is accessible or compliant.</p>
        <Findings heading="Accessibility rules" items={automated.accessibility} none="No rule found a problem. A person still has to test with a keyboard and a screen reader." base={base} />
        <Findings heading="Missing documentation" items={automated.missingDocumentation} none="Every component has a summary and usage guidance." base={base} />
        <Findings heading="Token consistency" items={automated.tokens} none="No literal, unused or duplicated tokens." base={base} />
        <Findings heading="Deprecated usage" items={automated.deprecated} none="Nothing uses a deprecated component or token." base={base} />
      </section>

      <section className="group" aria-labelledby="human">
        <h2 id="human">Reviewed by people</h2>
        <p className="lead-line">{reviewed} of {humanReview.length} reviews passed and current. A review goes out of date when its component changes.</p>
        {bundle.components.length === 0 ? <p className="empty-note">Add a component to review it.</p> : (
          <Table label="Human review by component" head={['Component', ...reviewKinds.map(title), 'Record']} rows={bundle.components.map((c) => [
            <a key="n" href={`${base}/components/${c.id}`}>{c.name}</a>,
            ...reviewKinds.map((kind) => {
              const r = humanReview.find((x) => x.componentId === c.id && x.kind === kind)!;
              return <span key={kind}><Chip kind={states[r.state][0]}>{states[r.state][1]}</Chip>{r.reviewer && <span className="muted"> {r.reviewer}</span>}</span>;
            }),
            <button key="r" type="button" className="btn btn--outline btn--sm" aria-label={`Record a review of ${c.name}`} onClick={() => setReviewing(humanReview.find((x) => x.componentId === c.id))}>Record</button>,
          ])} />
        )}
      </section>

      <section className="group" aria-labelledby="drift">
        <h2 id="drift">Changes since the last release</h2>
        {drift ? <><p className="lead-line">Compared with {drift.release} of {registry!.name}.</p><Changes changes={drift.changes} /></> : <p className="empty-note">Nothing released yet. <a href={`${base}/publish`}>Publish a release</a> to measure drift from it.</p>}
      </section>

      <section className="group" aria-labelledby="adoption">
        <h2 id="adoption">Adoption</h2>
        <p className="muted">Count component tags in your own code with <code>npm run usage -- project.lattice.json ../your-app</code>, then open the report. The scan runs on your computer and nothing is tracked.</p>
        <input ref={input} type="file" accept=".json" hidden onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ''; }} />
        <button type="button" className="btn btn--outline btn--sm" onClick={() => input.current?.click()}><FileUp size={16} aria-hidden="true" />Open usage report</button>
        {adoption && <Table label="Component adoption" head={['Component', 'Files', 'Uses', 'Status']} rows={adoption.map((a) => [a.name, a.files, a.instances, a.deprecated ? <Chip key="d" kind="warning">Deprecated</Chip> : ''])} />}
      </section>

      {reviewing && (
        <Dialog title={`Review ${reviewing.name}`} onClose={() => setReviewing(undefined)}>
          <form className="form" onSubmit={record}>
            <label className="field">What you checked<select name="kind">{reviewKinds.map((k) => <option key={k} value={k}>{title(k)}</option>)}</select></label>
            <label className="field">Result<select name="result"><option value="passed">Passed</option><option value="failed">Failed</option></select></label>
            <label className="field">Your name<input name="reviewer" required maxLength={120} /></label>
            <label className="field">How you checked it<textarea name="notes" rows={3} maxLength={4000} /></label>
            <button type="submit" className="btn btn--primary add">Record review</button>
          </form>
        </Dialog>
      )}
    </>
  );
}
