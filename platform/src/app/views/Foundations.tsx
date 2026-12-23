import { Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { addToken, categoryNames, categoryTypes, defaultValue, removeToken, tokenUses, updateToken } from '../../modules/foundations/index.ts';
import type { Bundle, Token, TokenCollection, TokenValue } from '../../modules/specification/index.ts';
import { cssValue, createTokenIndex, formatValue, fromHex, isAlias, resolveToken, toHex, type TokenIndex } from '../../modules/tokens/index.ts';
import type { Apply } from '../store.ts';
import { Confirm, IconButton, SelectField, TextField, title } from '../ui.tsx';

type Category = TokenCollection['category'];
const tiers = ['global', 'semantic', 'component'] as const;

export function TokenSample({ id, mode, index }: { id: string; mode: string; index: TokenIndex }) {
  const result = resolveToken(index, id, mode);
  if (!result.ok) return <span className="bad">Unresolved ({result.error.reason})</span>;
  const { value, token, chain } = result.value;
  const text = cssValue(token.type, value);
  return (
    <span className="value">
      {token.type === 'color' && <span className="swatch" style={{ background: text }} aria-hidden="true" />}
      {token.type === 'shadow' && <span className="swatch swatch--shadow" style={{ boxShadow: text }} aria-hidden="true" />}
      {token.type === 'dimension' && <span className="ruler" style={{ width: `min(${text}, 4rem)` }} aria-hidden="true" />}
      <code>{formatValue(value)}</code>
      {chain.length > 1 && <span className="muted">via {index.get(chain[1]!)?.token.path.join('.')}</span>}
    </span>
  );
}

/** Edits one literal token value. Returns a message from apply when the value is refused. */
function ValueEditor({ type, value, label, onChange }: { type: Token['type']; value: TokenValue; label: string; onChange: (value: TokenValue) => string | undefined }) {
  const v = value as any;
  const num = (text: string, make: (n: number) => TokenValue) => (text.trim() === '' || !Number.isFinite(Number(text)) ? 'Enter a number.' : onChange(make(Number(text))));
  if (type === 'color') {
    const hex = toHex(v) ?? '';
    const set = (text: string) => {
      const next = fromHex(text);
      return next ? onChange({ ...next, ...(v.alpha !== undefined && { alpha: v.alpha }) }) : 'Enter a hex colour such as #3341b8.';
    };
    return (
      <div className="inline">
        <input type="color" aria-label={`${label} colour picker`} value={hex || '#000000'} onChange={(e) => set(e.target.value)} />
        <TextField label={label} bare value={hex} onCommit={set} />
      </div>
    );
  }
  if (type === 'dimension' || type === 'duration') {
    return (
      <div className="inline">
        <TextField label={label} bare type="number" value={String(v.value)} onCommit={(t) => num(t, (n) => ({ ...v, value: n }))} />
        <SelectField label={`${label} unit`} bare value={v.unit} options={(type === 'dimension' ? ['px', 'rem'] : ['ms', 's']).map((u) => [u, u])} onChange={(unit) => onChange({ ...v, unit })} />
      </div>
    );
  }
  if (type === 'number') return <TextField label={label} bare type="number" value={String(v)} onCommit={(t) => num(t, (n) => n)} />;
  if (type === 'fontWeight') return <TextField label={label} bare type="number" value={String(v)} hint="1 to 1000" onCommit={(t) => num(t, (n) => n)} />;
  if (type === 'fontFamily') return <TextField label={label} bare value={(Array.isArray(v) ? v : [v]).join(', ')} hint="Comma-separated, most preferred first" onCommit={(t) => onChange(t.split(',').map((s) => s.trim()).filter(Boolean) as [string, ...string[]])} />;
  if (type === 'cubicBezier') return <TextField label={label} bare value={v.join(', ')} hint="Four numbers" onCommit={(t) => { const parts = t.split(',').map(Number); return parts.length === 4 && parts.every(Number.isFinite) ? onChange(parts as [number, number, number, number]) : 'Enter four numbers separated by commas.'; }} />;

  // Composite values: one labelled input per field.
  const px = (key: string, name: string) => <TextField key={key} label={name} type="number" value={String(v[key].value)} onCommit={(t) => num(t, (n) => ({ ...v, [key]: { ...v[key], value: n } }))} />;
  const colour = (
    <TextField label="Colour" value={toHex(v.color ?? {}) ?? ''} onCommit={(t) => { const next = fromHex(t); return next ? onChange({ ...v, color: { ...next, ...(v.color.alpha !== undefined && { alpha: v.color.alpha }) } }) : 'Enter a hex colour.'; }} />
  );
  return (
    <fieldset className="composite">
      <legend className="sr-only">{label}</legend>
      {type === 'shadow' && (
        <>
          {colour}
          <TextField label="Opacity" type="number" value={String(v.color.alpha ?? 1)} onCommit={(t) => num(t, (n) => ({ ...v, color: { ...v.color, alpha: n } }))} />
          {px('offsetX', 'Offset X')}{px('offsetY', 'Offset Y')}{px('blur', 'Blur')}{px('spread', 'Spread')}
        </>
      )}
      {type === 'border' && (
        <>
          {colour}{px('width', 'Width')}
          <SelectField label="Style" value={v.style} options={['solid', 'dashed', 'dotted', 'double'].map((s) => [s, s])} onChange={(style) => onChange({ ...v, style })} />
        </>
      )}
      {type === 'typography' && (
        <>
          <TextField label="Family" value={[v.fontFamily].flat().join(', ')} onCommit={(t) => onChange({ ...v, fontFamily: t.split(',').map((s) => s.trim()).filter(Boolean) })} />
          {px('fontSize', 'Size')}
          <TextField label="Weight" type="number" value={String(v.fontWeight)} onCommit={(t) => num(t, (n) => ({ ...v, fontWeight: n }))} />
          <TextField label="Line height" type="number" value={String(v.lineHeight)} onCommit={(t) => num(t, (n) => ({ ...v, lineHeight: n }))} />
          {px('letterSpacing', 'Letter spacing')}
        </>
      )}
    </fieldset>
  );
}

function TokenDrawer({ bundle, token, collection, index, apply, onClose }: { bundle: Bundle; token: Token; collection: TokenCollection; index: TokenIndex; apply: Apply; onClose: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const change = (mutate: (t: Token) => void) => {
    const message = apply(updateToken(bundle, token.id, mutate));
    setError(message);
    return message;
  };
  const uses = tokenUses(bundle, token.id);
  const aliasable = bundle.tokenCollections.flatMap((c) => c.tokens).filter((t) => t.type === token.type && t.id !== token.id);

  return (
    <aside className="drawer" aria-label={`Edit ${token.path.join('.')}`}>
      <header><h2>Token</h2><IconButton label="Close token editor" onClick={onClose}><X size={16} aria-hidden="true" /></IconButton></header>
      <TextField label="Name" value={token.path.join('.')} hint="Dots make groups. The id stays the same, so references are kept." onCommit={(text) => {
        const path = text.split('.').map((s) => s.trim());
        if (path.some((s) => !s)) return 'Each part of the name needs at least one character.';
        const name = path.join('.');
        const clash = bundle.tokenCollections.flatMap((c) => c.tokens).find((t) => t.id !== token.id && (t.path.join('.') === name || t.path.join('.').startsWith(`${name}.`) || name.startsWith(`${t.path.join('.')}.`)));
        if (clash) return `That name collides with ${clash.path.join('.')}.`;
        return change((t) => (t.path = path as Token['path']));
      }} />
      <SelectField label="Tier" value={token.tier ?? 'global'} options={tiers.map((t) => [t, title(t)])} onChange={(tier) => change((t) => (t.tier = tier as Token['tier']))} hint="Global holds values, semantic names a purpose, component is for one component." />
      <SelectField label="Type" value={token.type} options={categoryTypes[collection.category].map((t) => [t, t])} onChange={(type) => {
        if (uses.length) return setError(`The type cannot change while ${uses.length} ${uses.length === 1 ? 'thing uses' : 'things use'} this token.`);
        change((t) => { t.type = type as Token['type']; t.values = { [collection.defaultModeId]: defaultValue(t.type) }; });
      }} />
      <TextField label="Description" value={token.description ?? ''} multiline rows={2} onCommit={(text) => change((t) => { if (text) t.description = text; else delete t.description; })} />

      {collection.modes.map((mode) => {
        const own = token.values[mode.id];
        const isDefault = mode.id === collection.defaultModeId;
        const value = own ?? token.values[collection.defaultModeId]!;
        const label = collection.modes.length > 1 ? `${title(mode.name)} value` : 'Value';
        const set = (next: TokenValue) => change((t) => (t.values[mode.id] = next));
        const resolved = resolveToken(index, token.id, mode.name);
        return (
          <div className="mode-value" key={mode.id}>
            <h3>{label}</h3>
            <SelectField label={`${label} source`} bare value={own === undefined ? 'inherit' : isAlias(own) ? own.ref : 'literal'} options={[
              ...(isDefault ? [] : [['inherit', 'Same as default'] as [string, string]]),
              ['literal', 'Own value'],
              ...aliasable.map((t) => [t.id, `Alias: ${t.path.join('.')}`] as [string, string]),
            ]} onChange={(choice) => {
              if (choice === 'inherit') return change((t) => delete t.values[mode.id]);
              if (choice === 'literal') return set(resolved.ok ? structuredClone(resolved.value.value) : defaultValue(token.type));
              set({ ref: choice });
            }} />
            {own !== undefined && !isAlias(value) && <ValueEditor type={token.type} label={label} value={value} onChange={set} />}
            <TokenSample id={token.id} mode={mode.name} index={index} />
          </div>
        );
      })}

      {error && <p className="bad" role="alert">{error}</p>}
      <div className="drawer__foot">
        <p className="hint">{uses.length ? `Used by ${uses.slice(0, 6).join(', ')}${uses.length > 6 ? ` and ${uses.length - 6} more` : ''}. Remove those references to delete it.` : 'Not used anywhere.'}</p>
        <button type="button" className="btn btn--outline btn--sm" disabled={uses.length > 0} onClick={() => setConfirming(true)}><Trash2 size={15} aria-hidden="true" />Delete token</button>
      </div>
      {confirming && <Confirm title="Delete token?" body={<p>{token.path.join('.')} will be removed. You can undo this.</p>} action="Delete token" onClose={() => setConfirming(false)} onConfirm={() => { apply(removeToken(bundle, token.id)); onClose(); }} />}
    </aside>
  );
}

export function Foundations({ bundle, category, selected, base, apply }: { bundle: Bundle; category: Category; selected: string | undefined; base: string; apply: Apply }) {
  const [tier, setTier] = useState('all');
  const [error, setError] = useState<string>();
  const index = createTokenIndex(bundle.tokenCollections);
  const collections = bundle.tokenCollections.filter((c) => c.category === category);
  const modes = [...new Set(collections.flatMap((c) => c.modes.map((m) => m.name)))];
  const columns = modes.length ? modes : ['default'];
  const rows = collections.flatMap((collection) => collection.tokens.map((token) => ({ token, collection }))).filter((r) => tier === 'all' || (r.token.tier ?? 'global') === tier);
  const current = collections.flatMap((collection) => collection.tokens.map((token) => ({ token, collection }))).find((r) => r.token.id === selected);
  const here = `${base}/foundations/${category}`;

  const add = () => {
    const types = categoryTypes[category];
    const result = addToken(bundle, category, types[0]!);
    const message = apply(result.bundle);
    setError(message);
    setTier('all');
    if (!message) location.hash = `${here}/${result.id}`;
  };

  return (
    <div className={current ? 'split split--drawer' : 'split'}>
      <div className="split__main">
        <div className="page-head">
          <h1>{categoryNames[category]}</h1>
          <div className="actions">
            <SelectField label="Tier" bare value={tier} options={[['all', 'All tiers'], ...tiers.map((t) => [t, title(t)] as [string, string])]} onChange={setTier} />
            <button type="button" className="btn btn--primary btn--sm" onClick={add}><Plus size={16} aria-hidden="true" />Add token</button>
          </div>
        </div>
        {error && <p className="bad" role="alert">{error}</p>}
        {rows.length === 0 ? (
          <p className="empty-note">{tier === 'all' ? 'No tokens in this foundation yet. Add one to begin.' : `No ${tier} tokens here.`}</p>
        ) : (
          <div className="table" role="region" aria-label={`${categoryNames[category]} tokens`} tabIndex={0}>
            <table>
              <thead><tr><th scope="col">Token</th><th scope="col">Tier</th>{columns.map((m) => <th key={m} scope="col">{m === 'default' ? 'Value' : title(m)}</th>)}</tr></thead>
              <tbody>
                {rows.map(({ token }) => (
                  <tr key={token.id} aria-current={token.id === selected ? 'true' : undefined}>
                    <td data-label="Token"><a className="token-link" href={`${here}/${token.id}`}>{token.path.join('.')}</a></td>
                    <td data-label="Tier"><span className="muted">{title(token.tier ?? 'global')}</span></td>
                    {columns.map((m) => <td key={m} data-label={m === 'default' ? 'Value' : title(m)}><TokenSample id={token.id} mode={m} index={index} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {current && <TokenDrawer key={current.token.id} bundle={bundle} token={current.token} collection={current.collection} index={index} apply={apply} onClose={() => (location.hash = here)} />}
    </div>
  );
}
