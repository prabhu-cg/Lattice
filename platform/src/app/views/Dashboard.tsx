import { Copy, FileUp, Monitor, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { Suspense, lazy, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { demoProject } from '../../../samples/demo.ts';
import { openValue, readDocument } from '../../modules/import/index.ts';
import type { Bundle } from '../../modules/specification/index.ts';
import { copyProject, newProject, type ProjectSummary } from '../../modules/workspace/index.ts';
import { defaultLimits } from '../../shared/json.ts';
import { cloudEnabled } from '../cloud.ts';
import { hasSignedIn, sharedLabel, useLinks } from '../sharing.ts';
import { repository } from '../store.ts';
import { Check, Chip, Confirm, Dialog, IconButton, TextField, plural } from '../ui.tsx';

const SharedWithYou = lazy(() => import('./SharedWithYou.tsx').then((m) => ({ default: m.SharedWithYou })));

export const openProjectRoute = (id: string) => `#/p/${id}/components`;

export async function createDemo(): Promise<string | undefined> {
  const demo = demoProject();
  const existing = await repository.load(demo.workspace.id);
  if (!existing.ok) {
    const created = await repository.create(demo);
    if (!created.ok) return created.error.message;
  }
  location.hash = openProjectRoute(demo.workspace.id);
}

export function Dashboard() {
  const [projects, setProjects] = useState<ProjectSummary[]>();
  const [error, setError] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [starter, setStarter] = useState(true);
  const [deleting, setDeleting] = useState<ProjectSummary>();
  const [renaming, setRenaming] = useState<ProjectSummary>();
  const [clash, setClash] = useState<Bundle>();
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const linked = useLinks();

  const refresh = async () => {
    const result = await repository.list();
    if (result.ok) setProjects(result.value);
    else { setProjects([]); setError(result.error.message); }
  };
  useEffect(() => { document.title = 'Projects · Lattice'; void refresh(); }, []);

  const add = async (bundle: Bundle) => {
    const result = await repository.create(bundle);
    if (!result.ok) return setError(result.error.message);
    location.hash = openProjectRoute(bundle.workspace.id);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setError(undefined);
    const refuse = (message: string) => setError(`Could not import ${file.name}. ${message}`);
    if (file.size > defaultLimits.maxBytes) return refuse('The file is larger than 5 MB.');
    const read = await readDocument(await file.text(), file.name);
    const opened = read.ok ? openValue(read.value) : read;
    if (!opened.ok) return refuse(opened.error.message);
    const { bundle, report } = opened.value;
    if (!bundle) return refuse(`${plural(report.issues.length, 'structural problem')}. ${report.issues.slice(0, 3).map((i) => `${i.path}: ${i.message}`).join('; ')}`);
    if (projects?.some((p) => p.workspaceId === bundle.workspace.id)) return setClash(bundle);
    await add(bundle);
  };

  const duplicate = async (summary: ProjectSummary) => {
    const source = await repository.load(summary.workspaceId);
    if (!source.ok) return setError(source.error.message);
    const result = await repository.create(copyProject(source.value));
    if (!result.ok) setError(result.error.message);
    await refresh();
  };

  const rename = async (summary: ProjectSummary, next: string) => {
    const source = await repository.load(summary.workspaceId);
    if (!source.ok) return setError(source.error.message);
    const result = await repository.save({ ...source.value, workspace: { ...source.value.workspace, name: next } }, source.value.workspace.revision);
    if (!result.ok) setError(result.error.message);
    setRenaming(undefined);
    await refresh();
  };

  const create = (event: FormEvent) => {
    event.preventDefault();
    void add(newProject(name, { starter }));
  };

  const drop = {
    onDragOver: (e: DragEvent) => { e.preventDefault(); setDragging(true); },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); },
    onDrop: (e: DragEvent) => { e.preventDefault(); setDragging(false); void importFile(e.dataTransfer.files[0]); },
  };

  const actions = (
    <div className="actions">
      <button type="button" className="btn btn--primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden="true" />New project</button>
      <button type="button" className="btn btn--outline" onClick={() => input.current?.click()}><FileUp size={16} aria-hidden="true" />Import project</button>
      <button type="button" className="btn btn--outline" onClick={() => void createDemo().then((m) => m && setError(m))}>Open the demo</button>
    </div>
  );

  return (
    <div className={dragging ? 'dashboard dashboard--over' : 'dashboard'} {...drop}>
      <input ref={input} type="file" accept=".json,.yaml,.yml" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="page-head"><h1>Projects</h1>{Boolean(projects?.length) && actions}</div>
      {error && <div className="notice notice--error" role="alert">{error}</div>}

      {projects === undefined ? <p className="muted" role="status">Loading projects…</p> : projects.length === 0 ? (
        <section className="empty">
          <h2>Start a design system</h2>
          <p className="lead">Create one from starter foundations, import a Lattice project (JSON or YAML, or drop it here), or explore the demo with eleven components.</p>
          {actions}
        </section>
      ) : (
        <ul className="projects">
          {projects.map((p, i) => (
            <li key={p.workspaceId}>
              <a href={openProjectRoute(p.workspaceId)}>
                <strong>{p.name}</strong>
                <span className="muted">{plural(p.components, 'component')}, {plural(p.tokens, 'token')}</span>
                {linked && (
                  <span className="muted where">
                    {linked.has(p.workspaceId) ? <Users size={14} aria-hidden="true" /> : <Monitor size={14} aria-hidden="true" />}
                    {sharedLabel(linked.get(p.workspaceId))}
                  </span>
                )}
              </a>
              {i === 0 && projects.length > 1 && <Chip kind="neutral">Last opened</Chip>}
              <span className="muted projects__date">Edited {new Date(p.updatedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
              <span className="row-actions">
                <IconButton label={`Rename ${p.name}`} onClick={() => setRenaming(p)}><Pencil size={15} aria-hidden="true" /></IconButton>
                <IconButton label={`Duplicate ${p.name}`} onClick={() => void duplicate(p)}><Copy size={15} aria-hidden="true" /></IconButton>
                <IconButton label={`Delete ${p.name}`} onClick={() => setDeleting(p)}><Trash2 size={15} aria-hidden="true" /></IconButton>
              </span>
            </li>
          ))}
        </ul>
      )}
      {cloudEnabled && projects && hasSignedIn() && <Suspense fallback={null}><SharedWithYou here={projects.map((p) => p.workspaceId)} /></Suspense>}
      <p className="muted storage-note footnote">{cloudEnabled ? 'Projects are kept in this browser unless you share them.' : 'Projects are kept in this browser only.'} Export them to back them up: clearing site data removes them. Published releases are under <a href="#/registries">Registries</a>.{cloudEnabled && !hasSignedIn() && <> Already in a team? <a href="#/cloud">Sign in</a>.</>}</p>

      {creating && (
        <Dialog title="New project" onClose={() => setCreating(false)}>
          <form onSubmit={create}>
            <label className="field">Name<input autoFocus required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <Check label="Include starter foundations (colour, type, spacing and more)" checked={starter} onChange={setStarter} />
            <div className="dialog__actions">
              <button type="button" className="btn btn--outline" onClick={() => setCreating(false)}>Cancel</button>
              <button type="submit" className="btn btn--primary">Create project</button>
            </div>
          </form>
        </Dialog>
      )}
      {renaming && (
        <Dialog title="Rename project" onClose={() => setRenaming(undefined)}>
          <TextField label="Name" value={renaming.name} onCommit={(v) => (v.trim() ? void rename(renaming, v.trim()) : 'Enter a name.')} hint="Saved when you press Enter or leave the field." />
        </Dialog>
      )}
      {deleting && (
        <Confirm title={`Delete ${deleting.name}?`} body={<p>This removes the project from this browser and cannot be undone. Export it first if you may need it.</p>} action="Delete project" onClose={() => setDeleting(undefined)} onConfirm={() => void repository.remove(deleting.workspaceId).then((r) => { if (!r.ok) setError(r.error.message); void refresh(); })} />
      )}
      {clash && (
        <Dialog title="This project is already here" onClose={() => setClash(undefined)}>
          <p>A project with the same id as “{clash.workspace.name}” exists. Import a copy beside it, or cancel and keep what you have. Nothing is overwritten.</p>
          <div className="dialog__actions">
            <button type="button" className="btn btn--outline" onClick={() => setClash(undefined)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={() => { const b = clash; setClash(undefined); void add(copyProject(b, `${b.workspace.name} (imported)`)); }}>Import as a copy</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
