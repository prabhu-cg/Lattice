import { useEffect, useMemo, useState, type FormEvent } from 'react';
import semver from 'semver';
import { newRegistry, planRelease, publish, type Registry } from '../../modules/registry/index.ts';
import type { Bundle } from '../../modules/specification/index.ts';
import { registries } from '../registries.ts';
import type { Apply } from '../store.ts';
import { Dialog, SelectField, plural } from '../ui.tsx';
import { Changes } from './Changes.tsx';

export function Publish({ bundle, apply }: { bundle: Bundle; apply: Apply }) {
  const [all, setAll] = useState<Registry[]>();
  const [chosen, setChosen] = useState<string>();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const mine = useMemo(() => all?.filter((r) => r.workspaceId === bundle.workspace.id) ?? [], [all, bundle.workspace.id]);
  const registry = mine.find((r) => r.id === chosen) ?? mine[0];

  const refresh = async () => {
    const result = await registries.list();
    if (result.ok) setAll(result.value);
    else { setAll([]); setError(result.error.message); }
  };
  useEffect(() => void refresh(), []);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name'));
    const result = await registries.create(newRegistry(name, bundle.workspace.id, { key: crypto.randomUUID().slice(0, 6) }));
    if (!result.ok) return setError(result.error.message);
    setError(undefined);
    setChosen(result.value.id);
    await refresh();
  };

  return (
    <>
      <div className="page-head">
        <h1>Publish</h1>
        {mine.length > 1 && <SelectField bare label="Registry" value={registry!.id} options={mine.map((r) => [r.id, r.name])} onChange={(id) => { setChosen(id); setDone(undefined); }} />}
      </div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {done && <p className="notice notice--done" role="status">Published {done}.</p>}
      {all === undefined ? <p className="muted" role="status">Loading registries…</p> : !registry ? (
        <form className="form" onSubmit={(e) => void create(e)}>
          <p>A registry keeps numbered releases of this design system. A release never changes once published, so others can depend on it. The registry starts private and stays in this browser.</p>
          <label className="field">Registry name<input name="name" required maxLength={120} defaultValue={bundle.workspace.name} /></label>
          <button type="submit" className="btn btn--primary add">Create registry</button>
        </form>
      ) : (
        <Release key={`${registry.id}-${registry.revision}`} registry={registry} bundle={bundle} onPublished={async (next, version) => {
          const refused = apply(next);
          setError(refused && `Published, but the new version numbers were not written back to the project. ${refused}`);
          setDone(version);
          await refresh();
        }} onError={setError} />
      )}
    </>
  );
}

function Release({ registry, bundle, onPublished, onError }: { registry: Registry; bundle: Bundle; onPublished: (bundle: Bundle, version: string) => Promise<void>; onError: (message: string) => void }) {
  const plan = useMemo(() => planRelease(registry, bundle), [registry, bundle]);
  const [typed, setTyped] = useState<string>();
  const [notes, setNotes] = useState('');
  const [migration, setMigration] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const version = typed ?? plan.minimum;
  const invalid = !semver.valid(version) ? 'Use three numbers, such as 1.4.0.' : registry.releases.some((r) => r.version === version) ? 'This version is already published.' : plan.previous && semver.lt(version, plan.minimum) ? `These changes need ${plan.minimum} or higher.` : undefined;
  const needsNotes = plan.breaking.length > 0 && !semver.prerelease(version);
  const raised = plan.components.filter((c) => c.from && c.from !== c.to);

  if (plan.problems.length) return <p className="empty-note">{plan.problems[0]} {plan.previous && <>The latest release is {plan.previous}. <a href={`#/r/${registry.id}`}>Open the registry</a></>}</p>;

  const submit = async () => {
    setConfirming(false);
    setBusy(true);
    const result = await publish(registry, bundle, { version, notes, migrationNotes: migration });
    const saved = result.ok ? await registries.save(result.value.registry) : result;
    setBusy(false);
    if (!saved.ok) return onError(saved.error.message);
    if (result.ok) await onPublished(result.value.bundle, version);
  };

  return (
    <>
      <p className="lead-line">{plan.previous ? `${plural(plan.changes.length, 'change')} since ${plan.previous} in ${registry.name}.` : `First release of ${registry.name}: ${plural(bundle.components.length, 'component')}.`}</p>
      {plan.breaking.length > 0 && <p className="notice notice--warn" role="status"><strong>Breaking release.</strong> {plural(plan.breaking.length, 'change')} can break code or designs that use the previous version.</p>}
      {plan.rangeUpdates.length > 0 && (
        <div className="notice"><strong>Dependency ranges will be updated</strong><ul>{plan.rangeUpdates.map((u) => <li key={`${u.component}-${u.dependency}`}>{u.component} will require {u.dependency} {u.range}</li>)}</ul></div>
      )}
      {plan.previous && <Changes changes={plan.changes} />}
      {raised.length > 0 && <p className="muted lead-line">Component versions: {raised.map((c) => `${c.name} ${c.from} → ${c.to}`).join(', ')}.</p>}

      <form className="form group" onSubmit={(e) => { e.preventDefault(); if (!invalid) setConfirming(true); }}>
        <div className="field">
          <label htmlFor="release-version">Version</label>
          <input id="release-version" value={version} spellCheck={false} aria-invalid={invalid ? true : undefined} aria-describedby="version-hint" onChange={(e) => setTyped(e.target.value.trim())} />
          <p id="version-hint" className={invalid ? 'hint bad' : 'hint'}>{invalid ?? (plan.previous ? `At least ${plan.minimum} for these changes.` : 'Suggested from the design system.')}</p>
        </div>
        <label className="field">Release notes<textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        {plan.previous && <label className="field">Migration notes{needsNotes ? '' : ' (optional)'}<textarea rows={4} required={needsNotes} value={migration} onChange={(e) => setMigration(e.target.value)} placeholder={needsNotes ? 'What someone using the previous version has to do.' : undefined} /></label>}
        <button type="submit" className="btn btn--primary add" disabled={Boolean(invalid) || busy}>{busy ? 'Publishing…' : `Publish ${semver.valid(version) ?? ''}`}</button>
      </form>
      {confirming && (
        <Dialog title={`Publish ${version}?`} onClose={() => setConfirming(false)}>
          <p>A published release cannot be edited or replaced. To correct it you publish a newer version.</p>
          <div className="dialog__actions">
            <button type="button" className="btn btn--outline" onClick={() => setConfirming(false)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={() => void submit()}>Publish</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
