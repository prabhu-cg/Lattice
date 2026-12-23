import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { exportProject, type ExportFile } from '../../modules/export/index.ts';
import { componentMarkdown } from '../../modules/documentation/index.ts';
import { createGitHub, type ExportPlan, type FileStatus, type GitHub as Client, type Repository } from '../../modules/github/index.ts';
import { openProject } from '../../modules/import/index.ts';
import { buildPackage } from '../../modules/packages/index.ts';
import { findRelease, latest, openRegistry, type Registry } from '../../modules/registry/index.ts';
import type { Bundle } from '../../modules/specification/index.ts';
import { copyProject } from '../../modules/workspace/index.ts';
import { registries } from '../registries.ts';
import { repository as projects } from '../store.ts';
import { Check, Chip, Dialog, SelectField, plural } from '../ui.tsx';

interface Connection {
  api: Client;
  repository: Repository;
}

const statusChip: Record<FileStatus, ['pass' | 'neutral' | 'warning', string]> = { new: ['pass', 'New'], update: ['neutral', 'Update'], unchanged: ['neutral', 'Unchanged'], conflict: ['warning', 'Edited there'] };

export function GitHub({ bundle }: { bundle: Bundle }) {
  // Held in memory only: leaving this screen forgets the token.
  const [connection, setConnection] = useState<Connection>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const connect = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const api = createGitHub(String(data.get('token')).trim());
    setBusy(true);
    const result = await api.connect(String(data.get('repository')));
    setBusy(false);
    setError(result.ok ? undefined : result.error.message);
    if (result.ok) setConnection({ api, repository: result.value });
  };

  return (
    <>
      <div className="page-head">
        <h1>GitHub</h1>
        {connection && <button type="button" className="btn btn--outline btn--sm" onClick={() => setConnection(undefined)}>Disconnect</button>}
      </div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {!connection ? (
        <form className="form" onSubmit={(e) => void connect(e)}>
          <p>Optional. Keep the design system in a repository of yours. Your browser talks to GitHub directly, and nothing is written until you have seen the list of files.</p>
          <label className="field">Repository<input name="repository" required placeholder="owner/name" autoComplete="off" spellCheck={false} /></label>
          <div className="field">
            <label htmlFor="github-token">Access token</label>
            <input id="github-token" name="token" type="password" required autoComplete="off" aria-describedby="token-hint" />
            <p id="token-hint" className="hint">A fine-grained token limited to this repository, with Contents read and write, and Pull requests if you want them. It is kept in memory only.</p>
          </div>
          <button type="submit" className="btn btn--primary add" disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
        </form>
      ) : (
        <>
          <p className="lead-line"><strong>{connection.repository.owner}/{connection.repository.name}</strong> <Chip kind="neutral">{connection.repository.private ? 'Private repository' : 'Public repository'}</Chip></p>
          <Send connection={connection} bundle={bundle} />
          <Receive connection={connection} />
        </>
      )}
    </>
  );
}

function Send({ connection: { api, repository }, bundle }: { connection: Connection; bundle: Bundle }) {
  const [mine, setMine] = useState<Registry[]>([]);
  const [source, setSource] = useState('project');
  const [branch, setBranch] = useState(repository.defaultBranch);
  const [directory, setDirectory] = useState('design-system');
  const [plan, setPlan] = useState<ExportPlan>();
  const [overwrite, setOverwrite] = useState<string[]>([]);
  const [mode, setMode] = useState<'pull-request' | 'direct'>('pull-request');
  const [message, setMessage] = useState('');
  const [tag, setTag] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<{ url: string; branch: string; written: number; notes: string[]; tag?: string }>();

  useEffect(() => void registries.list().then((r) => r.ok && setMine(r.value.filter((x) => x.workspaceId === bundle.workspace.id && x.releases.length))), [bundle.workspace.id]);
  // A plan is only good for the choices it was made with.
  useEffect(() => { setPlan(undefined); setOverwrite([]); }, [source, branch, directory]);

  const [kind, registryId] = source.split(':');
  const registry = mine.find((r) => r.id === registryId);

  const files = async (): Promise<ExportFile[] | string> => {
    if (kind === 'project') {
      const built = exportProject(bundle, 'project', componentMarkdown);
      return built.ok ? built.value : built.error.message;
    }
    if (!registry) return 'Choose what to export.';
    if (kind === 'registry') return [{ name: `${registry.id.slice(4)}.registry.json`, mediaType: 'application/json', contents: `${JSON.stringify(registry, null, 2)}\n` }];
    const built = await buildPackage(registry, latest(registry)!, 'complete');
    return built.ok ? built.value.files : built.error.message;
  };

  const review = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setResult(undefined);
    const made = await files();
    const planned = typeof made === 'string' ? undefined : await api.plan(repository, { branch, directory, files: made });
    setBusy(false);
    if (typeof made === 'string') return setError(made);
    if (!planned!.ok) return setError(planned!.error.message);
    setError(undefined);
    setPlan(planned!.value);
    const version = registry && findRelease(registry)!.version;
    setMessage(version ? `Design system ${version}` : `Update ${bundle.workspace.name} design system`);
    setTag(version ? `v${version}` : '');
  };

  const writing = useMemo(() => plan?.files.filter((f) => f.status === 'new' || f.status === 'update' || overwrite.includes(f.path)) ?? [], [plan, overwrite]);
  const commit = async () => {
    setConfirming(false);
    setBusy(true);
    const notes = registry && findRelease(registry)!.notes;
    const done = await api.commit(repository, plan!, { message: notes ? `${message}\n\n${notes}` : message, mode, overwrite, ...(mode === 'direct' && tag.trim() && { tag: tag.trim() }) });
    setBusy(false);
    if (!done.ok) return setError(done.error.message);
    setError(undefined);
    setPlan(undefined);
    setResult(done.value);
  };

  if (!repository.canPush) return <p className="notice notice--warn">This token can read the repository but not write to it, so exporting is off.</p>;
  return (
    <section className="group">
      <h2>Export to the repository</h2>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {result && (
        <div className="notice notice--done" role="status">
          Wrote {plural(result.written, 'file')} to <code>{result.branch}</code>{result.tag && <> and tagged <code>{result.tag}</code></>}. <a href={result.url} target="_blank" rel="noreferrer">View on GitHub</a>
          {result.notes.map((n) => <p key={n}>{n}</p>)}
        </div>
      )}
      <form className="form group" onSubmit={(e) => void review(e)}>
        <SelectField label="What to export" value={source} onChange={setSource} options={[['project', 'This project (one file)'], ...mine.flatMap((r): [string, string][] => [[`package:${r.id}`, `${r.name} ${latest(r)!.version}, complete package`], [`registry:${r.id}`, `${r.name}, registry file`]])]} />
        <label className="field">Branch<input value={branch} required spellCheck={false} onChange={(e) => setBranch(e.target.value)} /></label>
        <label className="field">Folder<input value={directory} spellCheck={false} onChange={(e) => setDirectory(e.target.value)} /></label>
        <button type="submit" className="btn btn--outline add" disabled={busy}>{busy ? 'Working…' : 'Review changes'}</button>
      </form>

      {plan && (
        <div className="group">
          <p role="status">{plural(writing.length, 'file')} to write, {plural(plan.files.filter((f) => f.status === 'unchanged').length, 'file')} unchanged. No file is deleted.</p>
          {plan.files.some((f) => f.status === 'conflict') && <p className="notice notice--warn">Some files were changed in the repository, or were not written by Lattice. They are left as they are unless you tick them.</p>}
          {plan.leftBehind.length > 0 && <p className="muted lead-line">No longer part of this export, and left in place: {plan.leftBehind.join(', ')}</p>}
          <ul className="findings files">
            {plan.files.filter((f) => f.status !== 'unchanged').map((f) => (
              <li key={f.path}>
                <p><code>{f.path}</code><Chip kind={statusChip[f.status][0]}>{statusChip[f.status][1]}</Chip></p>
                {f.status === 'conflict' && <Check label={`Overwrite ${f.path}`} checked={overwrite.includes(f.path)} onChange={(on) => setOverwrite(on ? [...overwrite, f.path] : overwrite.filter((p) => p !== f.path))} />}
              </li>
            ))}
          </ul>
          <form className="form group" onSubmit={(e) => { e.preventDefault(); setConfirming(true); }}>
            <SelectField label="How" value={mode} onChange={(m) => setMode(m as typeof mode)} options={[['pull-request', 'Open a pull request'], ['direct', `Commit to ${plan.branch}`]]} />
            <label className="field">Commit message<input value={message} required onChange={(e) => setMessage(e.target.value)} /></label>
            {mode === 'direct' && <label className="field">Version tag (optional)<input value={tag} spellCheck={false} onChange={(e) => setTag(e.target.value)} /></label>}
            <button type="submit" className="btn btn--primary add" disabled={busy || !writing.length}>{mode === 'direct' ? 'Commit' : 'Open pull request'}</button>
          </form>
        </div>
      )}
      {confirming && plan && (
        <Dialog title={mode === 'direct' ? `Commit to ${plan.branch}?` : 'Open a pull request?'} onClose={() => setConfirming(false)}>
          <p>{plural(writing.length, 'file')} will be written to {repository.owner}/{repository.name}{overwrite.length > 0 && `, replacing ${plural(overwrite.length, 'file')} edited there`}.{!repository.private && ' This repository is public, so anyone can read them.'}</p>
          <div className="dialog__actions">
            <button type="button" className="btn btn--outline" onClick={() => setConfirming(false)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={() => void commit()}>{mode === 'direct' ? 'Commit' : 'Open pull request'}</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function Receive({ connection: { api, repository } }: { connection: Connection }) {
  const [paths, setPaths] = useState<string[]>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error?: boolean; text: string; href?: string }>();

  const look = async () => {
    setBusy(true);
    const found = await api.find(repository, repository.defaultBranch);
    setBusy(false);
    if (!found.ok) return setNotice({ error: true, text: found.error.message });
    setNotice(undefined);
    setPaths(found.value);
  };

  /** Never replaces a project: a clash becomes a copy. */
  const bring = async (path: string) => {
    const fail = (text: string) => setNotice({ error: true, text: `Could not import ${path}. ${text}` });
    const file = await api.read(repository, path, repository.defaultBranch);
    if (!file.ok) return fail(file.error.message);
    if (path.endsWith('.registry.json')) {
      const opened = await openRegistry(file.value);
      const saved = opened.ok ? await registries.receive(opened.value) : opened;
      return saved.ok ? setNotice({ text: `Registry ${saved.value.name} is up to date here.`, href: `#/r/${saved.value.id}` }) : fail(saved.error.message);
    }
    const opened = openProject(file.value);
    if (!opened.ok) return fail(opened.error.message);
    const found = opened.value.bundle;
    if (!found) return fail(opened.value.report.issues[0]?.message ?? 'It is not a valid project.');
    let created = await projects.create(found);
    if (!created.ok && created.error.code === 'storage.conflict') created = await projects.create(copyProject(found, `${found.workspace.name} (from GitHub)`));
    return created.ok ? setNotice({ text: `Imported ${created.value.name} as a project.`, href: `#/p/${created.value.workspaceId}/components` }) : fail(created.error.message);
  };

  return (
    <section className="group">
      <h2>Import from the repository</h2>
      <p className="lead-line">Project and registry files on <code>{repository.defaultBranch}</code>. An existing project is never replaced.</p>
      {notice && <p className={notice.error ? 'notice notice--error' : 'notice notice--done'} role={notice.error ? 'alert' : 'status'}>{notice.text} {notice.href && <a href={notice.href}>Open</a>}</p>}
      <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={() => void look()}>{busy ? 'Looking…' : 'Find files'}</button>
      {paths && (paths.length === 0 ? <p className="empty-note">No <code>.lattice.json</code> or <code>.registry.json</code> files.</p> : (
        <ul className="projects group">
          {paths.map((p) => (
            <li key={p}><span className="export-name"><code>{p}</code></span><button type="button" className="btn btn--outline btn--sm" aria-label={`Import ${p}`} onClick={() => void bring(p)}>Import</button></li>
          ))}
        </ul>
      ))}
    </section>
  );
}
