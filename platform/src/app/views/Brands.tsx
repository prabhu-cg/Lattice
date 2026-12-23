import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { applyBrand, brandChain, brandsOf, type Brand, type Bundle, type Token, type TokenValue } from '../../modules/specification/index.ts';
import { slug, uniqueId } from '../../modules/studio/index.ts';
import { cssColor, formatValue, fromHex, toHex, tokenPath } from '../../modules/tokens/index.ts';
import { validateProject } from '../../modules/validation/index.ts';
import type { Apply } from '../store.ts';
import { Confirm, IconButton, SelectField, Table, TextField, plural } from '../ui.tsx';

const editable = ['color', 'dimension', 'number', 'fontFamily', 'fontWeight', 'duration'];
const properties = ['background-color', 'color', 'border-color', 'border-radius', 'padding-inline', 'padding-block', 'gap', 'min-height', 'font-family', 'font-size', 'font-weight'] as const;

/** Text the person typed, as a value of the token's type. */
function parseValue(token: Token, text: string): TokenValue | undefined {
  const t = text.trim();
  if (token.type === 'color') return fromHex(t);
  if (token.type === 'fontFamily') return t || undefined;
  if (token.type === 'number' || token.type === 'fontWeight') return t && Number.isFinite(Number(t)) ? Number(t) : undefined;
  const match = t.match(token.type === 'duration' ? /^([\d.]+)\s*(ms|s)$/ : /^(-?[\d.]+)\s*(px|rem)$/);
  return match ? ({ value: Number(match[1]), unit: match[2] } as TokenValue) : undefined;
}

export function Brands({ bundle, apply, selected, base }: { bundle: Bundle; apply: Apply; selected?: string; base: string }) {
  const brands = brandsOf(bundle);
  const brand = brands.find((b) => b.id === selected) ?? brands[0];
  const [error, setError] = useState<string>();
  const [deleting, setDeleting] = useState<Brand>();

  const save = (next: Brand[]) => {
    const candidate: Bundle = { ...bundle, brands: next };
    const before = new Set(validateProject(bundle).issues.map((i) => i.message));
    const problem = validateProject(candidate).issues.find((i) => i.severity === 'error' && !before.has(i.message));
    const refused = problem ? problem.message : apply(candidate);
    setError(refused);
    return !refused;
  };
  const update = (changed: Brand) => save(brands.map((b) => (b.id === changed.id ? changed : b)));
  const create = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name')).trim();
    if (!name) return;
    const parentId = String(data.get('parent'));
    const id = uniqueId('brand', slug(name), brands.map((b) => b.id));
    if (save([...brands, { id, name, ...(parentId && { parentId }), overrides: [], variants: [] }])) {
      form.reset();
      location.hash = `${base}/brands/${id}`;
    }
  };
  const remove = (gone: Brand) =>
    // Brands that inherited from it now inherit from what it inherited from.
    save(brands.filter((b) => b.id !== gone.id).map((b) => {
      if (b.parentId !== gone.id) return b;
      const { parentId: _, ...rest } = b;
      return gone.parentId ? { ...rest, parentId: gone.parentId } : rest;
    }));

  return (
    <>
      <div className="page-head"><h1>Brands</h1></div>
      <p className="lead-line">A brand shares every component and changes only what you list here. Choose a brand on the Export screen to get its files.</p>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <form className="inline inline--end" onSubmit={create}>
        <label className="field">New brand name<input name="name" required maxLength={80} /></label>
        <label className="field">Inherits from<select name="parent"><option value="">The shared system</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <button type="submit" className="btn btn--primary"><Plus size={16} aria-hidden="true" />Add brand</button>
      </form>
      {brands.length === 0 ? <p className="empty-note">No brands yet. Add one to give the same components a second look.</p> : (
        <ul className="projects">
          {brands.map((b) => (
            <li key={b.id}>
              <a href={`${base}/brands/${b.id}`} aria-current={b.id === brand?.id ? 'true' : undefined}>
                <strong>{b.name}</strong>
                <span className="muted">{[...brandChain(bundle, b.id).slice(0, -1).map((p) => p.name).reverse(), 'shared system'].join(', then ')} · {plural(b.overrides.length, 'token')}, {plural(b.variants.length, 'variant')}</span>
              </a>
              <IconButton label={`Delete ${b.name}`} onClick={() => setDeleting(b)}><Trash2 size={15} aria-hidden="true" /></IconButton>
            </li>
          ))}
        </ul>
      )}
      {brand && <Editor key={brand.id} bundle={bundle} brand={brand} update={update} />}
      {deleting && <Confirm title={`Delete ${deleting.name}?`} body={<p>Its token values and variants are removed. You can undo this.</p>} action="Delete brand" onClose={() => setDeleting(undefined)} onConfirm={() => void remove(deleting)} />}
    </>
  );
}

function Editor({ bundle, brand, update }: { bundle: Bundle; brand: Brand; update: (b: Brand) => boolean }) {
  const effective = applyBrand(bundle, brand.id);
  const tokens = effective.tokenCollections.flatMap((c) => c.tokens.filter((t) => editable.includes(t.type)).map((token) => ({ token, collection: c })));
  const [tokenId, setTokenId] = useState(tokens.find((t) => t.token.tier === 'semantic')?.token.id ?? tokens[0]?.token.id ?? '');
  const chosen = tokens.find((t) => t.token.id === tokenId);
  const [mode, setMode] = useState('');
  const modeId = chosen?.collection.modes.find((m) => m.id === mode)?.id ?? chosen?.collection.modes[0]?.id ?? '';
  const current = chosen?.token.values[modeId];
  const shown = current === undefined ? '' : typeof current === 'object' && 'ref' in current ? '' : chosen!.token.type === 'color' ? (toHex(current as never) ?? '') : formatValue(current);

  const setValue = (text: string) => {
    if (!chosen) return undefined;
    const value = parseValue(chosen.token, text);
    if (value === undefined) return chosen.token.type === 'color' ? 'Use a colour such as #0055aa.' : 'That value does not suit this token.';
    const own = brand.overrides.find((o) => o.tokenId === tokenId);
    const next = { tokenId, values: { ...own?.values, [modeId]: value } };
    return update({ ...brand, overrides: own ? brand.overrides.map((o) => (o === own ? next : o)) : [...brand.overrides, next] }) ? undefined : 'Not applied.';
  };

  const byId = new Map(bundle.tokenCollections.flatMap((c) => c.tokens.map((t) => [t.id as string, { token: t, modes: c.modes }] as const)));

  return (
    <section className="group" aria-labelledby="brand-name">
      <h2 id="brand-name">{brand.name}</h2>
      <TextField label="Name" value={brand.name} onCommit={(name) => (name.trim() && update({ ...brand, name: name.trim() }) ? undefined : 'Give the brand a name.')} />
      <h3>Token values</h3>
      {chosen && (
        <div className="inline inline--end">
          <SelectField label="Token" value={tokenId} options={tokens.map((t) => [t.token.id, tokenPath(t.token)])} onChange={setTokenId} />
          <SelectField label="Theme" value={modeId} options={chosen.collection.modes.map((m) => [m.id, m.name])} onChange={setMode} />
          <TextField label="Value for this brand" value={shown} onCommit={setValue} placeholder={chosen.token.type === 'color' ? '#0055aa' : ''} />
        </div>
      )}
      {brand.overrides.length === 0 ? <p className="empty-note">No token changes. This brand looks like what it inherits.</p> : (
        <Table label={`${brand.name} token values`} head={['Token', 'Values', 'Remove']} rows={brand.overrides.map((o) => {
          const found = byId.get(o.tokenId);
          const name = found ? tokenPath(found.token) : o.tokenId;
          return [
            <code key="n">{name}</code>,
            <span key="v">{Object.entries(o.values).map(([m, v]) => (
              <span key={m} className="value">{found?.token.type === 'color' && !(typeof v === 'object' && 'ref' in v) && <span className="swatch" style={{ background: cssColor(v as never) }} aria-hidden="true" />}{found?.modes.find((x) => x.id === m)?.name ?? m}: {formatValue(v)}</span>
            ))}</span>,
            <IconButton key="r" label={`Remove ${name}`} onClick={() => update({ ...brand, overrides: brand.overrides.filter((x) => x !== o) })}><Trash2 size={15} aria-hidden="true" /></IconButton>,
          ];
        })} />
      )}
      <Variants bundle={bundle} brand={brand} update={update} />
    </section>
  );
}

function Variants({ bundle, brand, update }: { bundle: Bundle; brand: Brand; update: (b: Brand) => boolean }) {
  const effective = applyBrand(bundle, brand.id);
  const components = effective.components.filter((c) => c.variants.length);
  const [componentId, setComponentId] = useState(components[0]?.id ?? '');
  const component = components.find((c) => c.id === componentId) ?? components[0];
  const [variantId, setVariantId] = useState('');
  const variant = component?.variants.find((v) => v.id === variantId) ?? component?.variants[0];
  const [error, setError] = useState<string>();
  if (!component || !variant) return null;
  const tokens = effective.tokenCollections.flatMap((c) => c.tokens.filter((t) => t.tier !== 'global'));

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = String(data.get('option')).trim();
    if (!/^[a-z][a-zA-Z0-9-]*$/.test(value)) return setError('Name the option with letters and digits, starting with a small letter.');
    const binding = { partId: String(data.get('part')), property: String(data.get('property')), tokenId: String(data.get('token')) } as (typeof variant.options)[number]['styles'][number];
    const next = structuredClone(variant);
    let option = next.options.find((o) => o.value === value);
    if (!option) next.options.push((option = { value, styles: [] }));
    option.styles = [...option.styles.filter((s) => !(s.partId === binding.partId && s.property === binding.property)), binding];
    const rest = brand.variants.filter((v) => !(v.componentId === component.id && v.variant.id === next.id));
    setError(update({ ...brand, variants: [...rest, { componentId: component.id, variant: next }] }) ? undefined : 'Not applied. Check that the token suits the CSS property.');
  };

  return (
    <>
      <h3>Variants</h3>
      <p className="muted">Restyle an existing option, or name a new one that only this brand has.</p>
      <div className="inline">
        <SelectField label="Component" value={component.id} options={components.map((c) => [c.id, c.name])} onChange={setComponentId} />
        <SelectField label="Variant" value={variant.id} options={component.variants.map((v) => [v.id, v.name])} onChange={setVariantId} />
      </div>
      <form className="inline inline--end" onSubmit={add} key={`${component.id}-${variant.id}`}>
        <label className="field">Option<input name="option" required list="brand-options" defaultValue={variant.options[0]?.value} /></label>
        <datalist id="brand-options">{variant.options.map((o) => <option key={o.value} value={o.value} />)}</datalist>
        <label className="field">Part<select name="part">{component.anatomy.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="field">CSS property<select name="property">{properties.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label className="field">Token<select name="token">{tokens.map((t) => <option key={t.id} value={t.id}>{tokenPath(t)}</option>)}</select></label>
        <button type="submit" className="btn btn--outline">Set style</button>
      </form>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {brand.variants.length > 0 && (
        <ul className="projects">
          {brand.variants.map((v) => {
            const name = `${bundle.components.find((c) => c.id === v.componentId)?.name ?? v.componentId}, ${v.variant.name}`;
            return (
              <li key={`${v.componentId}-${v.variant.id}`}>
                <span className="export-name"><strong>{name}</strong><span className="muted">{v.variant.options.map((o) => o.value).join(', ')}</span></span>
                <IconButton label={`Remove ${name}`} onClick={() => update({ ...brand, variants: brand.variants.filter((x) => x !== v) })}><Trash2 size={15} aria-hidden="true" /></IconButton>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
