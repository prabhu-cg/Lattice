import type { Bundle, ColorValue, Component, ComponentProperty, TokenBinding } from '../../modules/specification/index.ts';
import { contrastRatio, resolveToken, tokenPath, type TokenIndex } from '../../modules/tokens/index.ts';
import { Chip, Section, Table, Tabs } from '../ui.tsx';
import { TokenValue } from './Tokens.tsx';

export const componentTabs = [
  { id: 'overview', label: 'Overview' },
  { id: 'api', label: 'API' },
  { id: 'styles', label: 'Styles' },
  { id: 'accessibility', label: 'Accessibility' },
  { id: 'usage', label: 'Usage' },
  { id: 'json', label: 'JSON' },
] as const;
export type ComponentTab = (typeof componentTabs)[number]['id'];

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const none = <p className="muted">None declared.</p>;
const yesNo = (v: boolean) => (v ? 'Required' : 'Optional');
const typeOf = (p: ComponentProperty) => (p.type === 'enum' ? p.allowedValues.map((v) => v.value).join(' | ') : p.type);

function Overview({ c, bundle }: { c: Component; bundle: Bundle }) {
  const name = (id: string) => bundle.components.find((x) => x.id === id)?.name ?? id;
  return (
    <>
      <Section title="Anatomy">
        <Table label="Anatomy" head={['Part', 'Presence', 'Purpose']} rows={c.anatomy.map((p) => [<code>{p.name}</code>, yesNo(p.required), p.description])} />
      </Section>
      <Section title="Framework mappings">
        {c.implementations.length ? <Table label="Framework mappings" head={['Framework', 'Export', 'Import from', 'Status']} rows={c.implementations.map((i) => [i.framework, <code>{i.exportName}</code>, <code>{i.importPath ?? '—'}</code>, <Chip kind="neutral">{i.status}</Chip>])} /> : none}
      </Section>
      <Section title="Dependencies">
        {c.dependencies.length ? <Table label="Dependencies" head={['Component', 'Versions', 'Kind']} rows={c.dependencies.map((d) => [<a href={`#/components/${d.componentId}`}>{name(d.componentId)}</a>, <code>{d.range}</code>, d.kind])} /> : none}
      </Section>
    </>
  );
}

function Api({ c }: { c: Component }) {
  return (
    <>
      <Section title="Properties">
        <Table label="Properties" head={['Name', 'Type', 'Default', 'Presence', 'Description']} rows={c.properties.map((p) => [<code>{p.name}</code>, <code>{typeOf(p)}</code>, p.default === undefined ? '—' : <code>{String(p.default)}</code>, yesNo(p.required), p.description])} />
      </Section>
      <Section title="Slots">
        {c.slots.length ? <Table label="Slots" head={['Slot', 'Accepts', 'Presence', 'Description']} rows={c.slots.map((s) => [<code>{s.name}</code>, s.accepts.join(', '), yesNo(s.required), s.description])} /> : none}
      </Section>
      <Section title="Events">
        {c.events.length ? <Table label="Events" head={['Event', 'Payload', 'Silent while', 'Description']} rows={c.events.map((e) => [<code>{e.name}</code>, e.payload.map((f) => `${f.name}: ${f.type}`).join(', ') || '—', e.suppressedInStateIds?.map((id) => c.states.find((s) => s.id === id)?.name).join(', ') || '—', e.description])} /> : none}
      </Section>
    </>
  );
}

function Styles({ c, index, mode }: { c: Component; index: TokenIndex; mode: string }) {
  const part = (id: string) => c.anatomy.find((p) => p.id === id)?.name ?? id;
  const table = (label: string, list: TokenBinding[]) => (
    <Table aligned label={label} head={['Part', 'Property', 'Token', 'Value']} rows={list.map((b) => {
      const entry = index.get(b.tokenId);
      return [<code>{part(b.partId)}</code>, <code>{b.property}</code>, <code>{entry ? tokenPath(entry.token) : b.tokenId}</code>, <TokenValue index={index} id={b.tokenId} mode={mode} />];
    })} />
  );
  return (
    <>
      <Section title="Base">{c.styles.length ? table('Base styles', c.styles) : none}</Section>
      {c.variants.map((v) => v.options.map((o) => <Section key={v.id + o.value} title={`${v.name}: ${o.value}`}>{table(`${v.name} ${o.value}`, o.styles)}</Section>))}
      {c.states.map((s) => <Section key={s.id} title={`State: ${s.name}`}><p className="muted">{s.description}</p>{s.styles.length > 0 && table(`${s.name} state`, s.styles)}</Section>)}
      <Section title="Responsive">
        {c.responsive.length ? c.responsive.map((r, i) => (
          <div key={i}>
            <p>{r.maxWidth !== undefined && <code>max-width: {r.maxWidth}px</code>} {r.minWidth !== undefined && <code>min-width: {r.minWidth}px</code>} {r.description}</p>
            {r.styles.length > 0 && table(`Responsive rule ${i + 1}`, r.styles)}
          </div>
        )) : none}
      </Section>
    </>
  );
}

function Accessibility({ c, index, modes }: { c: Component; index: TokenIndex; modes: string[] }) {
  const a = c.accessibility;
  const ratio = (fg: string, bg: string, min: number, mode: string) => {
    const x = resolveToken(index, fg, mode);
    const y = resolveToken(index, bg, mode);
    const r = x.ok && y.ok ? contrastRatio(x.value.value as ColorValue, y.value.value as ColorValue) : undefined;
    if (r === undefined) return <Chip kind="warning">Not computed</Chip>;
    return <Chip kind={r >= min ? 'pass' : 'error'}>{r.toFixed(2)}:1 {r >= min ? 'passes' : 'fails'}</Chip>;
  };
  return (
    <>
      <Section title="Semantics">
        <dl className="pairs"><dt>Role</dt><dd><code>{a.role}</code></dd><dt>Accessible name</dt><dd>{a.nameSource}</dd><dt>Focus</dt><dd>{a.focus}</dd></dl>
      </Section>
      <Section title="Contrast">
        {a.contrastPairs.length ? <Table label="Contrast requirements" head={['Where', 'Needs', ...modes.map(title)]} rows={a.contrastPairs.map((p) => [p.context, `${p.minRatio}:1`, ...modes.map((m) => ratio(p.foregroundTokenId, p.backgroundTokenId, p.minRatio, m))])} /> : none}
      </Section>
      <Section title="Keyboard">
        {a.keyboard.length ? <Table label="Keyboard" head={['Keys', 'Action']} rows={a.keyboard.map((k) => [<>{k.keys.map((key) => <kbd key={key}>{key}</kbd>)}</>, k.action])} /> : <p className="muted">Not keyboard-operable.</p>}
      </Section>
      <Section title="Requirements">
        <Table label="Requirements" head={['Criterion', 'Requirement']} rows={a.requirements.map((r) => [r.criterion, r.description])} />
      </Section>
      <Section title="Announcements">
        {a.announcements.length ? <Table label="Announcements" head={['State', 'Politeness', 'Announces']} rows={a.announcements.map((n) => [c.states.find((s) => s.id === n.stateId)?.name ?? n.stateId, n.politeness, n.message])} /> : none}
      </Section>
    </>
  );
}

function Usage({ c }: { c: Component }) {
  const d = c.documentation;
  const list = (items: string[]) => (items.length ? <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul> : none);
  return (
    <>
      <p className="prose">{d.summary}</p>
      <div className="two">
        <Section title="Use it when">{list(d.whenToUse)}</Section>
        <Section title="Use something else when">{list(d.whenNotToUse)}</Section>
        <Section title="Do">{list(d.do)}</Section>
        <Section title="Don’t">{list(d.dont)}</Section>
      </div>
      <Section title="Anti-patterns">
        <Table label="Anti-patterns" head={['Anti-pattern', 'Problem', 'Instead']} rows={d.antiPatterns.map((p) => [p.title, p.problem, p.instead])} />
      </Section>
      <Section title="Examples">
        <Table label="Examples" head={['Example', 'Properties', 'Slots']} rows={d.examples.map((e) => [e.title, <code>{Object.entries(e.props).map(([k, v]) => `${k}=${String(v)}`).join(' ') || '—'}</code>, Object.entries(e.slots).map(([k, v]) => `${k}: ${v}`).join(', ') || '—'])} />
      </Section>
    </>
  );
}

export function ComponentView({ component: c, bundle, index, tab, mode, onTab, onMode }: { component: Component; bundle: Bundle; index: TokenIndex; tab: ComponentTab; mode: string; onTab: (t: ComponentTab) => void; onMode: (m: string) => void }) {
  const modes = [...new Set(bundle.tokenCollections.flatMap((x) => x.modes.map((m) => m.name)))];
  return (
    <>
      <header className="title">
        <h1>{c.name}</h1>
        <Chip kind="neutral">{c.status}</Chip>
        <span className="muted">{c.version}, {c.category}</span>
      </header>
      <p className="lead">{c.description}</p>
      <Tabs label={`${c.name} specification`} tabs={[...componentTabs]} active={tab} onSelect={onTab} />
      <div id="tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' && <Overview c={c} bundle={bundle} />}
        {tab === 'api' && <Api c={c} />}
        {tab === 'styles' && (
          <>
            <label className="mode">Token mode
              <select value={mode} onChange={(e) => onMode(e.target.value)}>{modes.map((m) => <option key={m}>{m}</option>)}</select>
            </label>
            <Styles c={c} index={index} mode={mode} />
          </>
        )}
        {tab === 'accessibility' && <Accessibility c={c} index={index} modes={modes} />}
        {tab === 'usage' && <Usage c={c} />}
        {tab === 'json' && <pre className="code" tabIndex={0} aria-label={`${c.name} specification as JSON`}>{JSON.stringify(c, null, 2)}</pre>}
      </div>
    </>
  );
}
