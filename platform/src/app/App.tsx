import { ArrowUpRight, Download, FolderOpen, Moon, Sun, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { acme } from '../../samples/acme/index.ts';
import { canonicalJsonExporter } from '../modules/export/index.ts';
import { openProject, type OpenedProject } from '../modules/import/index.ts';
import { createTokenIndex } from '../modules/tokens/index.ts';
import { defaultLimits } from '../shared/json.ts';
import { plural } from './ui.tsx';
import { ComponentView, componentTabs, type ComponentTab } from './views/Component.tsx';
import { Start } from './views/Start.tsx';
import { Tokens } from './views/Tokens.tsx';
import { Validation } from './views/Validation.tsx';

const siteUrl = import.meta.env.VITE_SITE_URL as string | undefined;
const readRoute = () => location.hash.replace(/^#\//, '').split('/');

function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const update = () => setRoute(readRoute());
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return route;
}

export function App() {
  const [project, setProject] = useState<OpenedProject>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const [mode, setMode] = useState('light');
  const input = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLElement>(null);
  const [section, id, tabName] = useRoute();

  const bundle = project?.bundle;
  const index = useMemo(() => createTokenIndex(bundle?.tokenCollections ?? []), [bundle]);
  const component = section === 'components' ? (bundle?.components.find((c) => c.id === id) ?? bundle?.components[0]) : undefined;
  const tab: ComponentTab = componentTabs.find((t) => t.id === tabName)?.id ?? 'overview';
  const view = !bundle ? 'validation' : section === 'tokens' || section === 'validation' ? section : 'components';

  useEffect(() => {
    document.title = project ? `${view === 'components' ? (component?.name ?? bundle?.components[0]?.name) : view === 'tokens' ? 'Tokens' : 'Validation'} · Lattice preview` : 'Lattice preview';
  }, [project, view, component, bundle]);

  const show = (opened: OpenedProject) => {
    setProject(opened);
    setError(undefined);
    const first = opened.bundle?.components[0];
    // Problems first: a file with issues opens on its report.
    location.hash = opened.report.issues.length || !first ? '#/validation' : `#/components/${first.id}`;
  };

  const load = (text: string, name: string) => {
    const result = openProject(text);
    if (result.ok) show(result.value);
    else setError(`Could not open ${name}. ${result.error.message}`);
  };

  // `?example` opens the sample directly, so it can be linked to. A route in the hash is kept.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('example')) return;
    const wanted = location.hash;
    load(JSON.stringify(acme), 'the example');
    if (wanted) location.hash = wanted;
  }, []);

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > defaultLimits.maxBytes) return setError(`Could not open ${file.name}. The file is larger than 5 MB.`);
    setBusy(true);
    try {
      load(await file.text(), file.name);
    } catch {
      setError(`Could not read ${file.name}. Check that the file still exists and try again.`);
    } finally {
      setBusy(false);
    }
  };

  const exportProject = () => {
    if (!bundle) return;
    const result = canonicalJsonExporter.export(bundle);
    if (!result.ok) return setError(result.error.message);
    for (const file of result.value) {
      const url = URL.createObjectURL(new Blob([file.contents], { type: file.mediaType }));
      Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
      URL.revokeObjectURL(url);
    }
  };

  const toggleTheme = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try { localStorage.setItem('lattice-theme', next ? 'dark' : 'light'); } catch { /* theme lasts this page */ }
    setDark(next);
  };

  const drag = {
    onDragOver: (e: DragEvent) => { e.preventDefault(); setDragging(true); },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); },
    onDrop: (e: DragEvent) => { e.preventDefault(); setDragging(false); void openFile(e.dataTransfer.files[0]); },
  };

  const count = (componentIndex: number) => project?.report.issues.filter((i) => i.path.startsWith(`/components/${componentIndex}/`)).length ?? 0;
  const link = (hash: string, active: boolean, label: string, badge?: number) => (
    <li key={hash}>
      <a href={hash} aria-current={active ? 'page' : undefined}>
        {label}
        {Boolean(badge) && <span className="badge"><span className="sr-only">, </span>{badge}<span className="sr-only"> issues</span></span>}
      </a>
    </li>
  );

  return (
    <div className="app" {...drag}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to content</a>
      <header className="bar">
        <span className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="24" height="24" />
          Lattice <span className="chip chip--neutral">Preview</span>
        </span>
        {project && <span className="project">{bundle?.workspace.name ?? 'Unreadable project'}</span>}
        <div className="bar__end">
          {project && (
            <>
              <button type="button" className="btn btn--outline btn--sm" onClick={() => input.current?.click()} aria-label="Open file"><FolderOpen size={16} aria-hidden="true" /><span className="hide-s">Open file</span></button>
              {bundle && <button type="button" className="btn btn--primary btn--sm" onClick={exportProject} aria-label="Export JSON"><Download size={16} aria-hidden="true" /><span className="hide-s">Export JSON</span></button>}
              <button type="button" className="icon-btn" onClick={() => { setProject(undefined); setError(undefined); location.hash = ''; }} aria-label="Close project"><X size={16} aria-hidden="true" /></button>
            </>
          )}
          {siteUrl && <a className="site" href={siteUrl}><span className="hide-s">Website</span><span className="sr-only"> (marketing site)</span><ArrowUpRight size={16} aria-hidden="true" /></a>}
          <button type="button" className="icon-btn" onClick={toggleTheme} aria-pressed={dark} aria-label="Dark theme">{dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}</button>
        </div>
      </header>

      <input ref={input} type="file" accept=".json,application/json" hidden onChange={(e) => { void openFile(e.target.files?.[0]); e.target.value = ''; }} />
      {error && (
        <div className="alert" role="alert">
          <p>{error}{project && ' The previous project is still open.'}</p>
          <button type="button" className="icon-btn" onClick={() => setError(undefined)} aria-label="Dismiss"><X size={16} aria-hidden="true" /></button>
        </div>
      )}

      {!project ? (
        <main id="main" ref={main} tabIndex={-1}>
          <Start busy={busy} dragging={dragging} onOpen={() => input.current?.click()} onExample={() => load(JSON.stringify(acme), 'the example')} />
        </main>
      ) : (
        <div className="shell">
          <nav className="side" aria-label="Project">
            {bundle && (
              <>
                <h2 id="nav-components">Components</h2>
                <ul aria-labelledby="nav-components">
                  {bundle.components.map((c, i) => link(`#/components/${c.id}`, view === 'components' && component?.id === c.id, c.name, count(i)))}
                </ul>
              </>
            )}
            <h2 id="nav-project">Project</h2>
            <ul aria-labelledby="nav-project">
              {bundle && link('#/tokens', view === 'tokens', 'Tokens')}
              {link('#/validation', view === 'validation', 'Validation', project.report.issues.length)}
            </ul>
            {bundle && <p className="side__note">{plural(bundle.components.length, 'component')}, {plural(bundle.tokenCollections.length, 'token collection')}</p>}
          </nav>
          <main id="main" ref={main} tabIndex={-1} className="content">
            {view === 'validation' && <Validation report={project.report} bundle={bundle} />}
            {view === 'tokens' && bundle && <Tokens bundle={bundle} index={index} />}
            {view === 'components' && bundle && (component ?? bundle.components[0]) && (
              <ComponentView component={component ?? bundle.components[0]!} bundle={bundle} index={index} tab={tab} mode={mode} onMode={setMode} onTab={(t) => (location.hash = `#/components/${(component ?? bundle.components[0]!).id}/${t}`)} />
            )}
          </main>
        </div>
      )}
    </div>
  );
}
