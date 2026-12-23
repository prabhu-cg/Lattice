import { ArrowUpRight, Menu, Moon, Redo2, Sun, Undo2 } from 'lucide-react';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { categoryNames, foundationCategories } from '../modules/foundations/index.ts';
import { validateProject } from '../modules/validation/index.ts';
import { copyProject } from '../modules/workspace/index.ts';
import { cloudEnabled } from './cloud.ts';
import { hasSignedIn, sharedLabel, useLinks } from './sharing.ts';
import { repository, useProject } from './store.ts';
import { Mark } from './Logo.tsx';
import { IconButton } from './ui.tsx';
import { Components } from './views/Components.tsx';
import { Dashboard, createDemo, openProjectRoute } from './views/Dashboard.tsx';
import { Export } from './views/Export.tsx';
import { Foundations } from './views/Foundations.tsx';
import { Settings } from './views/Settings.tsx';
import { Studio, studioTabs, type StudioTab } from './views/Studio.tsx';
import { Validation, locate } from './views/Validation.tsx';

// The parsers are only needed here, so they are not part of the first load.
const Import = lazy(() => import('./views/Import.tsx').then((m) => ({ default: m.Import })));
const Publish = lazy(() => import('./views/Publish.tsx').then((m) => ({ default: m.Publish })));
const Registries = lazy(() => import('./views/Registries.tsx').then((m) => ({ default: m.Registries })));
const GitHub = lazy(() => import('./views/GitHub.tsx').then((m) => ({ default: m.GitHub })));
const Brands = lazy(() => import('./views/Brands.tsx').then((m) => ({ default: m.Brands })));
const Health = lazy(() => import('./views/Health.tsx').then((m) => ({ default: m.Health })));
const Assist = lazy(() => import('./views/Assist.tsx').then((m) => ({ default: m.Assist })));
const Share = lazy(() => import('./views/Share.tsx').then((m) => ({ default: m.Share })));
const Cloud = lazy(() => import('./views/Cloud.tsx').then((m) => ({ default: m.Cloud })));
const headings: Record<string, string> = { github: 'GitHub', assist: 'AI assist' };
const opening = <p role="status">Opening…</p>;

const siteUrl = import.meta.env.VITE_SITE_URL as string | undefined;
const readRoute = () => location.hash.replace(/^#\//, '').split('/');

function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const update = () => {
      // Commit a field still being edited while its screen is there to receive it.
      (document.activeElement as HTMLElement | null)?.blur();
      setRoute(readRoute());
    };
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return route;
}

function Bar({ children, end }: { children?: React.ReactNode; end?: React.ReactNode }) {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try { localStorage.setItem('lattice-theme', next ? 'dark' : 'light'); } catch { /* theme lasts this page */ }
    setDark(next);
  };
  return (
    <header className={end ? 'bar bar--project' : 'bar'}>
      <a className="brand" href="#/" aria-label="Lattice, all projects">
        <Mark size={26} />
        <span>Lattice</span>
      </a>
      {children}
      <div className="bar__end">
        {end}
        {cloudEnabled && !end && hasSignedIn() && <a className="site" href="#/cloud">Teams</a>}
        {siteUrl && <a className="site" href={siteUrl}><span className="hide-s">Website</span><span className="sr-only"> (marketing site)</span><ArrowUpRight size={16} aria-hidden="true" /></a>}
        <button type="button" className="icon-btn" onClick={toggle} aria-pressed={dark} aria-label="Dark theme">{dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}</button>
      </div>
    </header>
  );
}

const statusText = { saved: 'Saved', saving: 'Saving…', error: 'Not saved', conflict: 'Not saved' };

function Project({ workspaceId, route }: { workspaceId: string; route: string[] }) {
  const project = useProject(workspaceId);
  const { bundle, undo, redo } = project;
  const linked = useLinks();
  const [section = 'components', id, sub] = route;
  const base = `#/p/${workspaceId}`;
  const main = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState(false);
  const issues = useMemo(() => (bundle ? validateProject(bundle).issues : []), [bundle]);
  const component = section === 'components' ? bundle?.components.find((c) => c.id === id) : undefined;
  const category = [...foundationCategories].find((c) => c === id) ?? 'color';
  const heading = component?.name ?? (section === 'foundations' ? categoryNames[category] : headings[section] ?? section.charAt(0).toUpperCase() + section.slice(1));

  useEffect(() => { document.title = `${heading} · ${bundle?.workspace.name ?? 'Project'} · Lattice`; }, [heading, bundle]);
  useEffect(() => { scrollTo(0, 0); setMenu(false); }, [section, id]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      // Text fields keep their own undo.
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z' || (event.target as HTMLElement).closest('input, textarea, select, dialog')) return;
      event.preventDefault();
      (event.shiftKey ? redo : undo)();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [undo, redo]);

  if (project.loadError) return <><Bar /><main className="content"><h1>Project not opened</h1><p className="lead">{project.loadError}</p><p><a href="#/">Back to projects</a></p></main></>;
  if (!bundle) return <><Bar /><main className="content"><p role="status">Opening…</p></main></>;

  const count = (href: string) => issues.filter((i) => locate(i, bundle, base).href.startsWith(href)).length;
  const link = (href: string, label: string, active: boolean, badge?: number) => (
    <li key={href}>
      <a href={href} aria-current={active ? 'page' : undefined}>
        {label}
        {Boolean(badge) && <span className="badge"><span className="sr-only">, </span>{badge}<span className="sr-only"> issues</span></span>}
      </a>
    </li>
  );
  const keepMine = async () => {
    const copy = copyProject(bundle, `${bundle.workspace.name} (my changes)`);
    const result = await repository.create(copy);
    if (result.ok) location.hash = openProjectRoute(copy.workspace.id);
  };

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to content</a>
      <Bar end={
        <>
          <span className={`save save--${project.status}`} role="status">{statusText[project.status]}</span>
          <IconButton label="Undo" disabled={!project.canUndo} onClick={undo}><Undo2 size={16} aria-hidden="true" /></IconButton>
          <IconButton label="Redo" disabled={!project.canRedo} onClick={redo}><Redo2 size={16} aria-hidden="true" /></IconButton>
          {cloudEnabled && <a className="btn btn--primary btn--sm" href={`${base}/share`} aria-current={section === 'share' ? 'page' : undefined}>Share</a>}
        </>
      }>
        <span className="project">
          <span>{bundle.workspace.name}</span>
          {linked && <small>{sharedLabel(linked.get(workspaceId))}</small>}
        </span>
      </Bar>
      {project.status === 'conflict' && (
        <div className="alert" role="alert">
          <p>{project.saveError} Your latest edits here are not saved.</p>
          <span className="actions">
            <button type="button" className="btn btn--outline btn--sm" onClick={() => void keepMine()}>Keep mine as a copy</button>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => void project.reload()}>Discard mine and reload</button>
          </span>
        </div>
      )}
      {project.status === 'error' && (
        <div className="alert" role="alert"><p>{project.saveError}</p><button type="button" className="btn btn--outline btn--sm" onClick={() => void project.retry()}>Try again</button></div>
      )}
      <div className="shell">
        <nav className={menu ? 'side side--open' : 'side'} aria-label="Project">
          <button type="button" className="btn btn--outline btn--sm menu-toggle" aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={16} aria-hidden="true" />Menu</button>
          {linked && <p className="side__where muted">{sharedLabel(linked.get(workspaceId))}</p>}
          <ul>
            {link('#/', 'All projects', false)}
            {link('#/registries', 'Registries', false)}
            {link(`${base}/components`, 'Components', section === 'components' && !component, count(`${base}/components`))}
          </ul>
          {bundle.components.length > 0 && <ul className="side__sub">{bundle.components.map((c) => link(`${base}/components/${c.id}`, c.name, component?.id === c.id))}</ul>}
          <h2 id="nav-foundations">Foundations</h2>
          <ul aria-labelledby="nav-foundations">{foundationCategories.map((c) => link(`${base}/foundations/${c}`, categoryNames[c], section === 'foundations' && category === c, count(`${base}/foundations/${c}`)))}</ul>
          <h2 id="nav-project">Project</h2>
          <ul aria-labelledby="nav-project">
            {link(`${base}/brands`, 'Brands', section === 'brands')}
            {link(`${base}/health`, 'Health', section === 'health')}
            {link(`${base}/assist`, 'AI assist', section === 'assist')}
            {link(`${base}/import`, 'Import', section === 'import')}
            {link(`${base}/validation`, 'Validation', section === 'validation', issues.length)}
            {link(`${base}/export`, 'Export', section === 'export')}
            {link(`${base}/publish`, 'Publish', section === 'publish')}
            {link(`${base}/github`, 'GitHub', section === 'github')}
            {link(`${base}/settings`, 'Settings', section === 'settings')}
          </ul>
        </nav>
        <main id="main" ref={main} tabIndex={-1} className="content">
          {section === 'components' && (component
            ? <Studio bundle={bundle} component={component} tab={studioTabs.find((t) => t.id === sub)?.id ?? ('design' as StudioTab)} issues={issues} base={base} apply={project.apply} />
            : <Components bundle={bundle} base={base} apply={project.apply} />)}
          {section === 'foundations' && <Foundations key={category} bundle={bundle} category={category} selected={sub} base={base} apply={project.apply} />}
          {section === 'import' && <Suspense fallback={<p role="status">Opening…</p>}><Import bundle={bundle} base={base} apply={project.apply} /></Suspense>}
          {section === 'brands' && <Suspense fallback={opening}><Brands bundle={bundle} apply={project.apply} base={base} {...(id && { selected: id })} /></Suspense>}
          {section === 'health' && <Suspense fallback={opening}><Health bundle={bundle} apply={project.apply} base={base} /></Suspense>}
          {section === 'assist' && <Suspense fallback={opening}><Assist bundle={bundle} apply={project.apply} /></Suspense>}
          {section === 'share' && <Suspense fallback={opening}><Share bundle={bundle} apply={project.apply} flush={project.retry} reload={project.reload} /></Suspense>}
          {section === 'validation' && <Validation issues={issues} bundle={bundle} base={base} />}
          {section === 'export' && <Export bundle={bundle} base={base} />}
          {section === 'settings' && <Settings bundle={bundle} apply={project.apply} />}
          {section === 'publish' && <Suspense fallback={<p role="status">Opening…</p>}><Publish bundle={bundle} apply={project.apply} /></Suspense>}
          {section === 'github' && <Suspense fallback={<p role="status">Opening…</p>}><GitHub bundle={bundle} /></Suspense>}
        </main>
      </div>
    </>
  );
}

export function App() {
  const [first, id, ...rest] = useRoute();

  // `?example` opens the demo project, so the website can link to it.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('example')) return;
    const clean = `${location.pathname}${location.hash}`;
    history.replaceState(null, '', clean);
    if (!location.hash.startsWith('#/p/')) void createDemo();
  }, []);

  return (
    <div className="app">
      {first === 'p' && id ? <Project key={id} workspaceId={id} route={rest} />
        : first === 'cloud' ? <><Bar /><main className="content content--narrow"><Suspense fallback={opening}><Cloud route={[id, ...rest].filter((part): part is string => Boolean(part))} /></Suspense></main></>
        : first === 'registries' || first === 'r' ? <><Bar /><main className="content content--narrow"><Suspense fallback={<p role="status">Opening…</p>}><Registries key={id ?? 'all'} {...(first === 'r' && id && { id })} /></Suspense></main></>
        : <><Bar /><main className="content content--narrow"><Dashboard /></main></>}
    </div>
  );
}
