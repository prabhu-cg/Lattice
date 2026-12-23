import type { Bundle, ColorValue, TokenCollection } from '../../modules/specification/index.ts';
import { formatValue, resolveToken, tokenPath, type TokenIndex } from '../../modules/tokens/index.ts';
import { Table } from '../ui.tsx';

export function Swatch({ value }: { value: unknown }) {
  const hex = (value as ColorValue | undefined)?.hex;
  return hex ? <span className="swatch" style={{ background: hex }} aria-hidden="true" /> : null;
}

export function TokenValue({ index, id, mode }: { index: TokenIndex; id: string; mode?: string }) {
  const result = resolveToken(index, id, mode);
  if (!result.ok) return <span className="bad">unresolved</span>;
  const via = result.value.chain.slice(1).map((c) => index.get(c)).map((e) => e && tokenPath(e.token));
  return (
    <span className="value">
      <Swatch value={result.value.value} />
      <code>{formatValue(result.value.value)}</code>
      {via.length > 0 && <span className="muted">via {via.join(' → ')}</span>}
    </span>
  );
}

function Collection({ collection, index }: { collection: TokenCollection; index: TokenIndex }) {
  return (
    <section className="section">
      <h2>{collection.name} <span className="muted">{collection.version}</span></h2>
      <Table
        label={`Tokens in ${collection.name}`}
        head={['Token', 'Type', ...collection.modes.map((m) => m.name.charAt(0).toUpperCase() + m.name.slice(1))]}
        rows={collection.tokens.map((t) => [<code className="path">{tokenPath(t)}</code>, t.type, ...collection.modes.map((m) => <TokenValue index={index} id={t.id} mode={m.name} />)])}
      />
    </section>
  );
}

export function Tokens({ bundle, index }: { bundle: Bundle; index: TokenIndex }) {
  return (
    <>
      <header className="title"><h1>Tokens</h1></header>
      {bundle.tokenCollections.map((c) => <Collection key={c.id} collection={c} index={index} />)}
    </>
  );
}
