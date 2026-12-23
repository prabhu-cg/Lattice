import { Upload } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { adapters, analyse, commit, fetchFigma, figmaFileKey, type Analysis, type Committed, type Decision, type Decisions, type Draft, type InputFile, type ReviewItem, type SourceId } from '../../modules/import/index.ts';
import type { Bundle } from '../../modules/specification/index.ts';
import { tokenPath } from '../../modules/tokens/index.ts';
import { timestamp } from '../../modules/studio/index.ts';
import type { Apply } from '../store.ts';
import { Chip, SelectField, plural } from '../ui.tsx';
import { componentCategories } from './categories.ts';

const MAX_FILE = 40 * 1024 * 1024;
const themes: [string, string][] = [['', 'From the file name'], ['default', 'No theme'], ['light', 'Light'], ['dark', 'Dark']];

const findingLabels: [keyof Analysis['findings'], string][] = [
  ['missing', 'Missing metadata'],
  ['duplicates', 'Duplicate definitions'],
  ['unresolved', 'Unresolved references'],
  ['naming', 'Naming inconsistencies'],
  ['unsupported', 'Unsupported properties'],
  ['accessibility', 'Potential accessibility gaps'],
];

const statusChip = { new: ['pass', 'New'], identical: ['neutral', 'Already here'], conflict: ['warning', 'Differs'] } as const;

interface Loaded {
  draft: Draft;
  files: InputFile[];
  /** The project as it was when the source was read, so the review does not shift underneath the reader. */
  from: string;
}

function Finding({ label, items }: { label: string; items: string[] }) {
  return (
    <li>
      {items.length ? (
        <details>
          <summary>{label}<span className="count">{items.length}</span></summary>
          <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
        </details>
      ) : (
        <p>{label}<span className="muted">None found</span></p>
      )}
    </li>
  );
}

interface RowProps {
  item: ReviewItem;
  decision: Decision;
  onChange: (decision: Decision) => void;
  targets: [string, string][];
  component?: boolean;
}

function Row({ item, decision, onChange, targets, component }: RowProps) {
  const [chip, label] = statusChip[item.status];
  const actions: [string, string][] =
    item.status === 'new'
      ? [['add', 'Add'], ...(targets.length ? [['use', 'Map to existing'] as [string, string]] : []), ['skip', 'Skip']]
      : item.status === 'identical'
        ? [['use', 'Keep existing'], ['skip', 'Skip']]
        : [['skip', 'Keep existing'], ['replace', 'Replace'], ['add', 'Add as a copy']];
  const choose = (action: string) => {
    if (action === 'use') return onChange({ ...item.suggested, action: 'use', target: item.match ?? targets[0]![0] });
    // A copy of a token needs a name of its own.
    if (action === 'add' && item.status === 'conflict' && !component) return onChange({ ...item.suggested, action: 'add', name: `${item.name}-imported` });
    onChange({ ...item.suggested, action: action as Decision['action'], ...(decision.category && { category: decision.category }) });
  };
  return (
    <li className={decision.action === 'skip' ? 'map-row map-row--off' : 'map-row'}>
      <span className="map-row__name"><code>{item.name}</code><Chip kind={chip}>{label}</Chip></span>
      <SelectField bare label={`What to do with ${item.name}`} value={decision.action} options={actions} onChange={choose} />
      <span className="map-row__detail">
        {decision.action === 'use' && item.status === 'new' && <SelectField bare label={`Map ${item.name} to`} value={decision.target ?? ''} options={targets} onChange={(target) => onChange({ ...decision, target })} />}
        {decision.action === 'add' && (
          <label className="field"><span className="sr-only">Name for {item.name}</span><input value={decision.name ?? item.name} spellCheck={false} onChange={(e) => onChange({ ...decision, name: e.target.value })} /></label>
        )}
        {component && (decision.action === 'add' || decision.action === 'replace') && (
          <SelectField bare label={`Category of ${item.name}`} value={decision.category ?? 'layout'} options={componentCategories} onChange={(category) => onChange({ ...decision, category: category as Decision['category'] })} />
        )}
      </span>
    </li>
  );
}

function Review({ loaded, bundle, apply, onDone, onDiscard }: { loaded: Loaded; bundle: Bundle; apply: Apply; onDone: (result: Committed) => void; onDiscard: () => void }) {
  const { draft } = loaded;
  const analysis = useMemo(() => analyse(draft, bundle), [draft, bundle]);
  const [decisions, setDecisions] = useState<Decisions>({});
  const [only, setOnly] = useState<'all' | 'decide'>('all');
  const [error, setError] = useState<string>();
  const decide = (item: ReviewItem) => decisions[item.key] ?? item.suggested;
  const change = (key: string) => (decision: Decision) => {
    setDecisions((all) => ({ ...all, [key]: decision }));
    setError(undefined);
  };
  const existing = useMemo(() => bundle.tokenCollections.flatMap((c) => c.tokens).map((t) => ({ id: t.id as string, type: t.type, path: tokenPath(t) })), [bundle]);
  const bringing = (items: ReviewItem[]) => items.filter((i) => decide(i).action === 'add' || decide(i).action === 'replace').length;
  const tokens = bringing(analysis.tokens);
  const components = bringing(analysis.components);
  const errors = analysis.diagnostics.filter((d) => d.severity === 'error');
  const warnings = analysis.diagnostics.filter((d) => d.severity === 'warning');
  const changed = JSON.stringify(bundle) !== loaded.from;

  const run = () => {
    const result = commit(draft, bundle, decisions);
    if (!result.ok) return setError(result.error.message);
    const message = apply(result.value.bundle);
    if (message) return setError(message);
    onDone(result.value);
  };

  const section = (heading: string, items: ReviewItem[], component: boolean) => {
    const shown = only === 'all' ? items : items.filter((i) => i.status === 'conflict');
    if (!items.length) return null;
    return (
      <section className="group">
        <h2>{heading}</h2>
        {shown.length === 0 && <p className="empty-note">Nothing here differs from the project.</p>}
        <ul className="map">
          {shown.map((item) => {
            const type = component ? undefined : draft.tokens.find((t) => t.key === item.key)?.type;
            const targets: [string, string][] = component ? bundle.components.map((c) => [c.id, c.name]) : existing.filter((t) => t.type === type).map((t) => [t.id, t.path]);
            return <Row key={item.key} item={item} decision={decide(item)} onChange={change(item.key)} targets={targets} component={component} />;
          })}
        </ul>
      </section>
    );
  };

  const conflicts = [...analysis.tokens, ...analysis.components].filter((i) => i.status === 'conflict').length;

  return (
    <>
      <section className="group" aria-label="Analysis">
        <h2>Analysis</h2>
        <p className="lead-line">
          Found {plural(analysis.components.length, 'component')} and {plural(analysis.tokens.length, 'token')} in {loaded.files.map((f) => f.name).join(', ')}.
          {conflicts > 0 && ` ${conflicts} ${conflicts === 1 ? 'differs' : 'differ'} from what the project has.`}
        </p>
        {errors.length > 0 && (
          <div className="notice notice--error" role="alert">
            <strong>{plural(errors.length, 'problem')} in the source</strong>
            <ul>{errors.slice(0, 20).map((d, i) => <li key={i}><code>{d.at}</code> {d.message}</li>)}</ul>
          </div>
        )}
        <ul className="findings">
          {findingLabels.map(([key, label]) => <Finding key={key} label={label} items={analysis.findings[key]} />)}
          <Finding label="Notes from reading the source" items={warnings.map((d) => `${d.at}: ${d.message}`)} />
        </ul>
      </section>

      {conflicts > 0 && (
        <div className="playground__bar">
          <SelectField label="Show" value={only} options={[['all', 'Everything'], ['decide', `Only what differs (${conflicts})`]]} onChange={(v) => setOnly(v as 'all' | 'decide')} />
        </div>
      )}
      {section('Components', analysis.components, true)}
      {section('Tokens', analysis.tokens, false)}

      <div className="commit">
        {changed && <p className="muted">The project changed since these files were read. The review reflects the project as it is now.</p>}
        {error && <p className="bad" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={!tokens && !components} onClick={run}>Import {[tokens && plural(tokens, 'token'), components && plural(components, 'component')].filter(Boolean).join(' and ') || 'nothing'}</button>
          <button type="button" className="btn btn--outline" onClick={onDiscard}>Discard</button>
        </div>
        <p className="muted">Nothing is changed until you import. You can undo it afterwards.</p>
      </div>
    </>
  );
}

export function Import({ bundle, base, apply }: { bundle: Bundle; base: string; apply: Apply }) {
  const [source, setSource] = useState<SourceId>('dtcg');
  const [files, setFiles] = useState<InputFile[]>([]);
  const [loaded, setLoaded] = useState<Loaded>();
  const [done, setDone] = useState<Committed>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  const [token, setToken] = useState('');
  const adapter = adapters.find((a) => a.id === source)!;

  const read = (inputs: InputFile[], extra: Draft['diagnostics'] = []) => {
    const draft = adapter.read(inputs, timestamp());
    draft.diagnostics.push(...extra);
    setLoaded({ draft, files: inputs, from: JSON.stringify(bundle) });
    setDone(undefined);
  };
  const choose = async (list: FileList | null) => {
    setError(undefined);
    setLoaded(undefined);
    const picked = [...(list ?? [])];
    const large = picked.find((f) => f.size > MAX_FILE);
    if (large) return setError(`${large.name} is larger than 40 MB.`);
    setFiles(await Promise.all(picked.map(async (f) => ({ name: f.name, contents: await f.text() }))));
  };
  const fromFigma = async (event: FormEvent) => {
    event.preventDefault();
    const key = figmaFileKey(link);
    if (!key) return setError('That is not a Figma file link or key.');
    setBusy(true);
    setError(undefined);
    setLoaded(undefined);
    const result = await fetchFigma(key, token.trim());
    setBusy(false);
    setToken('');
    if ('error' in result) return setError(result.error);
    read(result.files, result.diagnostics);
  };
  const reset = () => {
    setLoaded(undefined);
    setFiles([]);
    setError(undefined);
  };

  return (
    <>
      <div className="page-head"><h1>Import</h1></div>

      {done && (
        <div className="notice notice--done" role="status">
          <p><strong>Imported.</strong> Added {plural(done.added.tokens, 'token')} and {plural(done.added.components, 'component')}, replaced {done.replaced.tokens + done.replaced.components}. <a href={`${base}/validation`}>Check validation</a></p>
          {done.notes.length > 0 && (
            <details><summary>{plural(done.notes.length, 'note')} to follow up</summary><ul>{done.notes.map((n) => <li key={n}>{n}</li>)}</ul></details>
          )}
        </div>
      )}

      {!loaded && (
        <div className="form">
          <SelectField label="Source" value={source} options={adapters.map((a) => [a.id, a.label])} hint={adapter.help} onChange={(v) => { setSource(v as SourceId); reset(); setDone(undefined); }} />
          <label className="field">{source === 'figma' ? 'Saved Figma responses' : 'Files'}
            <input key={source} type="file" multiple accept={adapter.accept} onChange={(e) => void choose(e.target.files)} />
          </label>
          {source === 'dtcg' && files.map((file, i) => (
            <SelectField key={file.name} label={`Theme in ${file.name}`} value={file.mode ?? ''} options={themes} onChange={(mode) => setFiles(files.map((f, j) => (i === j ? { ...f, mode } : f)))} />
          ))}
          <div><button type="button" className="btn btn--primary" disabled={!files.length} onClick={() => read(files)}><Upload size={16} aria-hidden="true" />Analyse files</button></div>
          {error && <p className="bad" role="alert">{error}</p>}

          {source === 'figma' && (
            <form className="figma" onSubmit={(e) => void fromFigma(e)}>
              <h2>Or read the file from Figma</h2>
              <p className="muted">Uses your own personal access token with the <code>file_content:read</code> scope, plus <code>file_variables:read</code> for variables, which Figma offers only to Enterprise organisations. The token goes to api.figma.com only and is not saved.</p>
              <label className="field">File link or key<input required value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.figma.com/design/…" /></label>
              <label className="field">Access token<input required type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} /></label>
              <div><button type="submit" className="btn btn--outline" disabled={busy}>{busy ? 'Reading…' : 'Read from Figma'}</button></div>
            </form>
          )}
        </div>
      )}

      {loaded && <Review loaded={loaded} bundle={bundle} apply={apply} onDiscard={reset} onDone={(result) => { setDone(result); reset(); scrollTo(0, 0); }} />}
    </>
  );
}
