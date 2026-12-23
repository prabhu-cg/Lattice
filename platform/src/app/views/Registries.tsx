import { ClipboardCopy, Download, FileUp, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { buildPackage, packageTypes, type PackageType } from '../../modules/packages/index.ts';
import { buildSite, themes, type Theme } from '../../modules/publishing/index.ts';
import { changelog, closure, compare, deprecate, discover, findRelease, latest, openRegistry, type Entry, type Registry } from '../../modules/registry/index.ts';
import { download } from '../download.ts';
import { registries } from '../registries.ts';
import { Check, Chip, Confirm, Dialog, IconButton, SelectField, Tabs, plural, title } from '../ui.tsx';
import { componentCategories } from './categories.ts';
import { Changes } from './Changes.tsx';

export function Registries({ id }: { id?: string }) {
  return id ? <Detail key={id} id={id} /> : <List />;
}

function List() {
  const [all, setAll] = useState<Registry[]>();
  const [error, setError] = useState<string>();
  const [deleting, setDeleting] = useState<Registry>();
  const input = useRef<HTMLInputElement>(null);
  const refresh = async () => {
    const result = await registries.list();
    if (result.ok) setAll(result.value);
    else { setAll([]); setError(result.error.message); }
  };
  useEffect(() => { document.title = 'Registries · Lattice'; void refresh(); }, []);

  const open = async (file: File | undefined) => {
    if (!file) return;
    const opened = await openRegistry(await file.text());
    const saved = opened.ok ? await registries.receive(opened.value) : opened;
    setError(saved.ok ? undefined : `Could not open ${file.name}. ${saved.error.message}`);
    await refresh();
  };

  return (
    <>
      <input ref={input} type="file" accept=".json" hidden onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="page-head"><h1>Registries</h1><button type="button" className="btn btn--outline" onClick={() => input.current?.click()}><FileUp size={16} aria-hidden="true" />Open registry file</button></div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {all === undefined ? <p className="muted" role="status">Loading registries…</p> : all.length === 0 ? (
        <p className="empty-note">No registries yet. Open a project and choose Publish to make its first release, or open a registry file someone shared with you.</p>
      ) : (
        <ul className="projects">
          {all.map((r) => (
            <li key={r.id}>
              <a href={`#/r/${r.id}`}><strong>{r.name}</strong><span className="muted">{latest(r) ? `${latest(r)!.version}, ${plural(latest(r)!.bundle.components.length, 'component')}, ${plural(r.releases.length, 'release')}` : 'No releases yet'}</span></a>
              <Chip kind="neutral">{title(r.visibility)}</Chip>
              <IconButton label={`Delete ${r.name}`} onClick={() => setDeleting(r)}><Trash2 size={15} aria-hidden="true" /></IconButton>
            </li>
          ))}
        </ul>
      )}
      <p className="muted storage-note footnote">Registries are kept in this browser only. Download the registry file to back one up or to serve it.</p>
      {deleting && (
        <Confirm title={`Delete ${deleting.name}?`} body={<p>This removes {plural(deleting.releases.length, 'published release')} from this browser and cannot be undone. Copies you downloaded or exported are not affected.</p>} action="Delete registry" onClose={() => setDeleting(undefined)} onConfirm={() => void registries.remove(deleting.id).then((r) => { if (!r.ok) setError(r.error.message); void refresh(); })} />
      )}
    </>
  );
}

const sections = [{ id: 'components', label: 'Components' }, { id: 'releases', label: 'Releases' }, { id: 'compare', label: 'Compare' }, { id: 'download', label: 'Download' }] as const;
type Section = (typeof sections)[number]['id'];

function Detail({ id }: { id: string }) {
  const [registry, setRegistry] = useState<Registry>();
  const [missing, setMissing] = useState<string>();
  const [error, setError] = useState<string>();
  const [section, setSection] = useState<Section>('components');
  useEffect(() => {
    void registries.load(id).then((r) => (r.ok ? setRegistry(r.value) : setMissing(r.error.message)));
  }, [id]);
  useEffect(() => { document.title = `${registry?.name ?? 'Registry'} · Lattice`; }, [registry?.name]);

  if (missing) return <><h1>Registry not opened</h1><p className="lead">{missing}</p><p><a href="#/registries">Back to registries</a></p></>;
  if (!registry) return <p role="status">Opening…</p>;
  const save = async (next: Registry) => {
    const result = await registries.save(next);
    if (result.ok) setRegistry(result.value);
    setError(result.ok ? undefined : result.error.message);
  };

  return (
    <>
      <p className="lead-line"><a href="#/registries">All registries</a></p>
      <div className="page-head">
        <h1>{registry.name}</h1>
        <Check label="Mark as public" checked={registry.visibility === 'public'} onChange={(on) => void save({ ...registry, visibility: on ? 'public' : 'private' })} />
      </div>
      <p className="muted">{registry.visibility === 'private' ? 'Private: its documentation asks search engines not to index it.' : 'Public: a Lattice server set to allow public documentation will show it without a token.'} Nothing leaves this browser until you download or export it.</p>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {!latest(registry) ? <p className="empty-note">No releases yet. Publish from the project.</p> : (
        <>
          <Tabs label="Registry" tabs={[...sections]} active={section} onSelect={setSection} />
          <div role="tabpanel" aria-labelledby={`tab-${section}`} className="group">
            {section === 'components' && <Components registry={registry} save={save} />}
            {section === 'releases' && <Releases registry={registry} />}
            {section === 'compare' && <Compare registry={registry} />}
            {section === 'download' && <Downloads registry={registry} />}
          </div>
        </>
      )}
    </>
  );
}

const versionOptions = (registry: Registry): [string, string][] => [...registry.releases].reverse().map((r) => [r.version, r.version]);

function Components({ registry, save }: { registry: Registry; save: (next: Registry) => Promise<void> }) {
  const [version, setVersion] = useState(latest(registry)!.version);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [retiring, setRetiring] = useState<Entry>();
  const [copied, setCopied] = useState<string>();
  const release = findRelease(registry, version)!;
  const found = discover(registry, { version, query, category, status });
  const reference = (e: Entry) => `lattice:${registry.id}/${e.name}@^${e.version}`;

  return (
    <>
      <div className="playground__bar">
        <label className="field">Search<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <SelectField label="Category" value={category} options={[['', 'All'], ...componentCategories]} onChange={setCategory} />
        <SelectField label="Status" value={status} options={[['', 'Any'], ['draft', 'Draft'], ['review', 'Review'], ['stable', 'Stable'], ['deprecated', 'Deprecated']]} onChange={setStatus} />
        <SelectField label="Release" value={version} options={versionOptions(registry)} onChange={setVersion} />
      </div>
      <p className="sr-only" role="status">{plural(found.length, 'component')} shown</p>
      {copied && <p className="notice notice--done" role="status">{copied}</p>}
      {!found.length ? <p className="empty-note">No component matches.</p> : (
        <ul className="projects group">
          {found.map((e) => {
            const needs = closure(registry, release, release.bundle.components.find((c) => c.id === e.id)!).dependencies;
            return (
              <li key={e.id}>
                <span className="export-name">
                  <strong>{e.name} <span className="muted">{e.version}</span></strong>
                  <span className="muted">{e.description}</span>
                  {needs.length > 0 && <span className="muted">Needs {needs.map((d) => `${d.name} ${d.version}`).join(', ')}</span>}
                  {e.deprecation && <span>Deprecated: {e.deprecation.reason}{e.deprecation.replacementId && ` Use ${release.bundle.components.find((c) => c.id === e.deprecation!.replacementId)?.name ?? 'its replacement'}.`}</span>}
                </span>
                <Chip kind={e.status === 'deprecated' ? 'warning' : e.status === 'stable' ? 'pass' : 'neutral'}>{title(e.status)}</Chip>
                <span className="row-actions">
                  <button type="button" className="btn btn--ghost btn--sm" aria-label={`Copy reference to ${e.name}`} onClick={() => void navigator.clipboard.writeText(reference(e)).then(() => setCopied(`Copied ${reference(e)}`), () => setCopied(`Copy this reference: ${reference(e)}`))}><ClipboardCopy size={15} aria-hidden="true" />Reference</button>
                  {!e.deprecation && version === latest(registry)!.version && <button type="button" className="btn btn--outline btn--sm" aria-label={`Deprecate ${e.name}`} onClick={() => setRetiring(e)}>Deprecate</button>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {retiring && <Deprecate registry={registry} entry={retiring} onClose={() => setRetiring(undefined)} onDone={save} />}
    </>
  );
}

function Deprecate({ registry, entry, onClose, onDone }: { registry: Registry; entry: Entry; onClose: () => void; onDone: (next: Registry) => Promise<void> }) {
  const [reason, setReason] = useState('');
  const [replacement, setReplacement] = useState('');
  const [error, setError] = useState<string>();
  const others = latest(registry)!.bundle.components.filter((c) => c.id !== entry.id && !registry.deprecations.some((d) => d.componentId === c.id));
  return (
    <Dialog title={`Deprecate ${entry.name}?`} onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault();
        const result = deprecate(registry, { componentId: entry.id, reason, ...(replacement && { replacementId: replacement }) });
        if (!result.ok) return setError(result.error.message);
        void onDone(result.value).then(onClose);
      }}>
        <p>The notice stays with the registry and appears wherever this component is read. It cannot be withdrawn, and no release is changed.</p>
        <label className="field">Reason<textarea rows={3} required value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <SelectField label="Replacement" value={replacement} options={[['', 'None'], ...others.map((c): [string, string] => [c.id, c.name])]} onChange={setReplacement} />
        {error && <p className="bad" role="alert">{error}</p>}
        <div className="dialog__actions">
          <button type="button" className="btn btn--outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn--primary">Deprecate</button>
        </div>
      </form>
    </Dialog>
  );
}

function Releases({ registry }: { registry: Registry }) {
  return (
    <ol className="releases" reversed>
      {[...registry.releases].reverse().map((r, i) => (
        <li key={r.version}>
          <h2>{r.version} <span className="muted">{new Date(r.publishedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span></h2>
          {r.changes.some((c) => c.level === 'major') && i < registry.releases.length - 1 && <Chip kind="warning">Breaking</Chip>}
          {r.notes && <p>{r.notes}</p>}
          {r.migrationNotes && <div className="notice notice--warn"><strong>Migration</strong><p>{r.migrationNotes}</p></div>}
          {i === registry.releases.length - 1 ? <p className="muted">First release: {plural(r.bundle.components.length, 'component')}.</p> : <Changes changes={r.changes} />}
        </li>
      ))}
    </ol>
  );
}

function Compare({ registry }: { registry: Registry }) {
  const [from, setFrom] = useState((registry.releases.at(-2) ?? latest(registry)!).version);
  const [to, setTo] = useState(latest(registry)!.version);
  if (registry.releases.length < 2) return <p className="empty-note">Publish a second release to compare two versions.</p>;
  return (
    <>
      <div className="playground__bar">
        <SelectField label="From" value={from} options={versionOptions(registry)} onChange={setFrom} />
        <SelectField label="To" value={to} options={versionOptions(registry)} onChange={setTo} />
      </div>
      <div className="group"><Changes changes={compare(findRelease(registry, from)!.bundle, findRelease(registry, to)!.bundle)} /></div>
    </>
  );
}

const packageNames: Record<PackageType, [string, string]> = {
  complete: ['Complete design system', 'Specifications, tokens, documentation, React, Vue, AI context and the changelog.'],
  components: ['Component bundle', 'Specifications, property schemas and TypeScript types.'],
  tokens: ['Token bundle', 'DTCG JSON per theme and CSS custom properties.'],
  docs: ['Documentation bundle', 'Markdown and a ready-to-host site for this release.'],
  react: ['React package', 'Components, stylesheets and examples.'],
  vue: ['Vue package', 'Components, stylesheets and examples.'],
};

function Downloads({ registry }: { registry: Registry }) {
  const [version, setVersion] = useState(latest(registry)!.version);
  const [theme, setTheme] = useState<Theme>('auto');
  const [error, setError] = useState<string>();
  const release = findRelease(registry, version)!;
  const stem = registry.id.replace(/^reg_/, '');
  const run = async (type: PackageType) => {
    const built = await buildPackage(registry, release, type);
    setError(built.ok ? undefined : built.error.message);
    if (built.ok) await download(built.value.files, `${stem}-${version}-${type}`);
  };
  const row = (name: string, description: string, action: () => void) => (
    <li key={name}>
      <span className="export-name"><strong>{name}</strong><span className="muted">{description}</span></span>
      <button type="button" className="btn btn--outline btn--sm" aria-label={`Download ${name}`} onClick={action}><Download size={15} aria-hidden="true" />Download</button>
    </li>
  );
  return (
    <>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <div className="playground__bar"><SelectField label="Release" value={version} options={versionOptions(registry)} onChange={setVersion} /></div>
      <p className="muted lead-line">Each package includes <code>lattice-manifest.json</code>, listing every file with its hash.</p>
      <ul className="projects">{packageTypes.map((type) => row(...packageNames[type], () => void run(type)))}</ul>

      <h2 className="group">Documentation site</h2>
      <p className="lead-line">Every release, with search, component pages and a token reference. Host the files on any static host, or serve them with the Lattice server.</p>
      {registry.visibility === 'private' && <p className="notice notice--warn">Plain files have no access control. Anyone who can reach the host can read them, so put them behind sign-in or use the Lattice server.</p>}
      <div className="playground__bar">
        <SelectField label="Theme" value={theme} options={themes.map((t) => [t, t === 'auto' ? 'Follow the reader' : title(t)])} onChange={(t) => setTheme(t as Theme)} />
        <button type="button" className="btn btn--outline btn--sm" onClick={() => void download(buildSite(registry, { theme }), `${stem}-site`)}><Download size={15} aria-hidden="true" />Download site</button>
      </div>

      <h2 className="group">Registry</h2>
      <ul className="projects">
        {row('Registry file', 'Every release and notice, for backup, the command line or the Lattice server.', () => void download([{ name: `${stem}.registry.json`, mediaType: 'application/json', contents: `${JSON.stringify(registry, null, 2)}\n` }], stem))}
        {row('Changelog', 'All releases in Markdown.', () => void download([{ name: 'CHANGELOG.md', mediaType: 'text/markdown', contents: changelog(registry) }], stem))}
      </ul>
    </>
  );
}
