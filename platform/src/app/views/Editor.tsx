/** The properties drawer: every part of the canonical component model, edited in place. */
import { Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Bundle, Component, TokenBinding } from '../../modules/specification/index.ts';
import { collectIds, removePart, removeProperty, removeSlot, removeState, renameProperty, renameSlot, setAllowedValues, setPropertyType, uniqueId, uniqueName } from '../../modules/studio/index.ts';
import { contrastRatio, createTokenIndex, resolveToken } from '../../modules/tokens/index.ts';
import { propertyTokenTypes } from '../../modules/validation/index.ts';
import { Check, Chip, IconButton, SelectField, TextField, title } from '../ui.tsx';
import { componentCategories } from './categories.ts';

export const editorSections = [
  ['identity', 'Identity'], ['anatomy', 'Anatomy'], ['properties', 'Properties'], ['variants', 'Variants'], ['states', 'States'], ['slots', 'Slots and events'],
  ['styles', 'Base tokens'], ['accessibility', 'Accessibility'], ['responsive', 'Responsive'], ['usage', 'Usage guidance'], ['dependencies', 'Dependencies'], ['mappings', 'Framework mappings'],
] as const;
export type EditorSection = (typeof editorSections)[number][0];

type Change = (next: Component | ((draft: Component) => void)) => string | undefined;

interface Props {
  bundle: Bundle;
  component: Component;
  change: Change;
}

function Item({ title: heading, onRemove, children, open }: { title: ReactNode; onRemove?: () => void; children: ReactNode; open?: boolean }) {
  return (
    <details className="item" open={open}>
      <summary>{heading}</summary>
      <div className="item__body">
        {children}
        {onRemove && <button type="button" className="btn btn--ghost btn--sm" onClick={onRemove}><Trash2 size={14} aria-hidden="true" />Remove</button>}
      </div>
    </details>
  );
}

const Add = ({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) => (
  <button type="button" className="btn btn--outline btn--sm add" onClick={onClick} disabled={disabled}><Plus size={15} aria-hidden="true" />{label}</button>
);

const lines = (text: string) => text.split('\n').map((s) => s.trim()).filter(Boolean);
const required = (v: string, then: () => string | undefined) => (v.trim() ? then() : 'This cannot be empty.');

function tokenOptions(bundle: Bundle, type: string): [string, string][] {
  return bundle.tokenCollections.flatMap((c) => c.tokens).filter((t) => t.type === type).map((t) => [t.id, t.path.join('.')] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]));
}

/** A list of "this part's CSS property comes from this token" rows. */
function Bindings({ bundle, component, list, label, onChange }: { bundle: Bundle; component: Component; list: TokenBinding[]; label: string; onChange: (next: TokenBinding[]) => void }) {
  const properties = Object.keys(propertyTokenTypes) as TokenBinding['property'][];
  const usable = properties.filter((p) => tokenOptions(bundle, propertyTokenTypes[p]).length);
  const update = (i: number, patch: Partial<TokenBinding>) =>
    onChange(list.map((binding, j) => {
      if (j !== i) return binding;
      const next = { ...binding, ...patch };
      // A new CSS property may need a different kind of token.
      const options = tokenOptions(bundle, propertyTokenTypes[next.property]);
      return options.some(([id]) => id === next.tokenId) ? next : { ...next, tokenId: options[0]![0] };
    }));
  return (
    <div className="bindings" role="group" aria-label={label}>
      {list.map((b, i) => (
        <div className="binding" key={i}>
          <SelectField label="Part" bare value={b.partId} options={component.anatomy.map((p) => [p.id, p.name])} onChange={(partId) => update(i, { partId })} />
          <SelectField label="CSS property" bare value={b.property} options={usable.map((p) => [p, p])} onChange={(property) => update(i, { property: property as TokenBinding['property'] })} />
          <IconButton label={`Remove ${b.property} binding`} onClick={() => onChange(list.filter((_, j) => j !== i))}><Trash2 size={14} aria-hidden="true" /></IconButton>
          <SelectField label="Token" bare value={b.tokenId} options={tokenOptions(bundle, propertyTokenTypes[b.property])} onChange={(tokenId) => update(i, { tokenId })} />
        </div>
      ))}
      <Add label="Add token reference" disabled={!usable.length} onClick={() => {
        const property = usable.includes('color') ? 'color' : usable[0]!;
        onChange([...list, { partId: component.anatomy[0].id, property, tokenId: tokenOptions(bundle, propertyTokenTypes[property])[0]![0] }]);
      }} />
      {!usable.length && <p className="hint">Add tokens under Foundations before referencing them.</p>}
    </div>
  );
}

function Identity({ component: c, change }: Props) {
  return (
    <>
      <TextField label="Name" value={c.name} hint="PascalCase, such as DatePicker" onCommit={(v) => (/^[A-Z][A-Za-z0-9]*$/.test(v) ? change((d) => (d.name = v)) : 'Use letters and digits, starting with a capital.')} />
      <TextField label="Description" multiline value={c.description} onCommit={(v) => required(v, () => change((d) => (d.description = v)))} />
      <SelectField label="Category" value={c.category} options={componentCategories} onChange={(v) => change((d) => (d.category = v as Component['category']))} />
      <SelectField label="Status" value={c.status} options={['draft', 'review', 'stable', 'deprecated'].map((s) => [s, title(s)])} onChange={(v) => change((d) => {
        d.status = v as Component['status'];
        if (v !== 'deprecated') delete d.deprecated;
      })} />
      <TextField label="Version" value={c.version} hint="Semantic version, such as 1.2.0" onCommit={(v) => (/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v) ? change((d) => (d.version = v)) : 'Use three numbers, such as 1.2.0.')} />
      <TextField label="Tags" value={c.metadata.tags.join(', ')} hint="Comma-separated" onCommit={(v) => change((d) => (d.metadata.tags = v.split(',').map((s) => s.trim()).filter(Boolean)))} />
      <p className="hint">Id <code>{c.id}</code> never changes.</p>
    </>
  );
}

const elements = ['box', 'text', 'heading', 'icon', 'input', 'checkbox', 'radio', 'select', 'list'] as const;

function Anatomy({ bundle, component: c, change }: Props) {
  const descendants = (id: string): string[] => c.anatomy.filter((p) => p.parentId === id).flatMap((p) => [p.id, ...descendants(p.id)]);
  return (
    <>
      {c.anatomy.map((part, i) => (
        <Item key={part.id} title={<>{part.name} <span className="muted">{part.element ?? 'box'}</span></>} onRemove={c.anatomy.length > 1 ? () => change(removePart(c, part.id)) : undefined}>
          <TextField label="Name" value={part.name} onCommit={(v) => required(v, () => change((d) => (d.anatomy[i]!.name = v.trim())))} />
          <TextField label="Description" value={part.description} onCommit={(v) => required(v, () => change((d) => (d.anatomy[i]!.description = v)))} />
          <SelectField label="Preview as" value={part.element ?? 'box'} options={elements.map((e) => [e, title(e)])} onChange={(v) => change((d) => (d.anatomy[i]!.element = v as (typeof elements)[number]))} />
          {(part.element ?? 'box') === 'box' && <SelectField label="Layout" value={part.layout ?? 'row'} options={[['row', 'Row'], ['column', 'Column']]} onChange={(v) => change((d) => (d.anatomy[i]!.layout = v as 'row' | 'column'))} />}
          {part.element === 'list' && <SelectField label="Items come from" value={part.itemsPropertyId ?? ''} options={[['', 'Choose a text property'], ...c.properties.filter((p) => p.type === 'string').map((p) => [p.id, p.name] as [string, string])]} onChange={(v) => change((d) => { if (v) d.anatomy[i]!.itemsPropertyId = v; else delete d.anatomy[i]!.itemsPropertyId; })} />}
          <SelectField label="Inside" value={part.parentId ?? ''} options={[['', 'Nothing (top level)'], ...c.anatomy.filter((p) => p.id !== part.id && !descendants(part.id).includes(p.id)).map((p) => [p.id, p.name] as [string, string])]} onChange={(v) => change((d) => { if (v) d.anatomy[i]!.parentId = v; else delete d.anatomy[i]!.parentId; })} />
          <Check label="Required" checked={part.required} onChange={(v) => change((d) => (d.anatomy[i]!.required = v))} />
        </Item>
      ))}
      <Add label="Add part" onClick={() => change((d) => d.anatomy.push({ id: uniqueId('part', `${d.name}-part`, collectIds(bundle)), name: uniqueName('part', d.anatomy.map((p) => p.name)), description: 'Describe this part.', required: false, parentId: d.anatomy[0].id }))} />
    </>
  );
}

function Properties({ bundle, component: c, change }: Props) {
  return (
    <>
      {c.properties.map((p, i) => (
        <Item key={p.id} title={<>{p.name} <span className="muted">{p.type}</span></>} onRemove={() => change(removeProperty(c, p.id))}>
          <TextField label="Name" value={p.name} hint="camelCase" onCommit={(v) => (!/^[a-z][a-zA-Z0-9]*$/.test(v) ? 'Start with a lowercase letter; letters and digits only.' : c.properties.some((o) => o.id !== p.id && o.name === v) ? 'Another property has that name.' : change(renameProperty(c, p.id, v)))} />
          <TextField label="Description" value={p.description} onCommit={(v) => required(v, () => change((d) => (d.properties[i]!.description = v)))} />
          <SelectField label="Type" value={p.type} options={[['string', 'Text'], ['boolean', 'Boolean'], ['number', 'Number'], ['enum', 'One of a list']]} onChange={(v) => change(setPropertyType(c, p.id, v as typeof p.type))} />
          {p.type === 'enum' && <TextField label="Allowed values" value={p.allowedValues.map((v) => v.value).join(', ')} hint="Comma-separated" onCommit={(v) => required(v, () => change(setAllowedValues(c, p.id, v.split(','))))} />}
          <Check label="Required" checked={p.required} onChange={(v) => change((d) => (d.properties[i]!.required = v))} />
          {p.type === 'boolean' && <SelectField label="Default" value={p.default === undefined ? '' : String(p.default)} options={[['', 'None'], ['true', 'true'], ['false', 'false']]} onChange={(v) => change((d) => { const x = d.properties[i] as { default?: boolean }; if (v) x.default = v === 'true'; else delete x.default; })} />}
          {p.type === 'enum' && <SelectField label="Default" value={p.default ?? ''} options={[['', 'None'], ...p.allowedValues.map((v) => [v.value, v.value] as [string, string])]} onChange={(v) => change((d) => { const x = d.properties[i] as { default?: string }; if (v) x.default = v; else delete x.default; })} />}
          {(p.type === 'string' || p.type === 'number') && <TextField label="Default" value={p.default === undefined ? '' : String(p.default)} hint="Leave empty for none" onCommit={(v) => (p.type === 'number' && v && !Number.isFinite(Number(v)) ? 'Enter a number.' : change((d) => { const x = d.properties[i] as { default?: string | number }; if (v === '') delete x.default; else x.default = p.type === 'number' ? Number(v) : v; }))} />}
        </Item>
      ))}
      <Add label="Add property" onClick={() => change((d) => d.properties.push({ id: uniqueId('prop', `${d.name}-property`, collectIds(bundle)), name: uniqueName('property', d.properties.map((p) => p.name)), type: 'string', required: false, description: 'Describe this property.', since: d.version }))} />
    </>
  );
}

function Variants({ bundle, component: c, change }: Props) {
  const free = c.properties.filter((p) => p.type === 'enum' && !c.variants.some((v) => v.propertyId === p.id));
  return (
    <>
      <p className="hint">A variant gives each value of a list property its own token references.</p>
      {c.variants.map((variant, i) => (
        <Item key={variant.id} title={variant.name} onRemove={() => change((d) => d.variants.splice(i, 1))}>
          <TextField label="Name" value={variant.name} onCommit={(v) => required(v, () => change((d) => (d.variants[i]!.name = v)))} />
          {variant.options.map((option, o) => (
            <div key={option.value}>
              <h4>{option.value}</h4>
              <Bindings bundle={bundle} component={c} label={`${variant.name} ${option.value} tokens`} list={option.styles} onChange={(styles) => change((d) => (d.variants[i]!.options[o]!.styles = styles))} />
            </div>
          ))}
        </Item>
      ))}
      {free.map((p) => (
        <Add key={p.id} label={`Add variant for ${p.name}`} onClick={() => change((d) => d.variants.push({ id: uniqueId('var', `${d.name}-${p.name}`, collectIds(bundle)), name: title(p.name), propertyId: p.id, since: d.version, options: (p.type === 'enum' ? p.allowedValues.map((v) => ({ value: v.value, styles: [] })) : []) as unknown as Component['variants'][number]['options'] }))} />
      ))}
      {!c.variants.length && !free.length && <p className="hint">Add a “One of a list” property first.</p>}
    </>
  );
}

const stateNames = ['default', 'hover', 'focus-visible', 'active', 'disabled', 'loading', 'invalid', 'selected', 'checked', 'expanded', 'read-only'] as const;

function States({ bundle, component: c, change }: Props) {
  const free = stateNames.filter((n) => !c.states.some((s) => s.name === n));
  const booleans = c.properties.filter((p) => p.type === 'boolean');
  return (
    <>
      {c.states.map((state, i) => (
        <Item key={state.id} title={<>{state.name} <span className="muted">{state.trigger}</span></>} onRemove={() => change(removeState(c, state.id))}>
          <TextField label="Description" value={state.description} onCommit={(v) => required(v, () => change((d) => (d.states[i]!.description = v)))} />
          <SelectField label="Set by" value={state.propertyId ?? ''} options={[['', 'Interaction'], ...booleans.map((p) => [p.id, `Property: ${p.name}`] as [string, string])]} onChange={(v) => change((d) => {
            const s = d.states[i]!;
            s.trigger = v ? 'property' : 'interaction';
            if (v) s.propertyId = v; else delete s.propertyId;
          })} />
          {state.name === 'loading' && <TextField label="Announcement" value={c.accessibility.announcements.find((a) => a.stateId === state.id)?.message ?? ''} hint="What assistive technology says" onCommit={(v) => required(v, () => change((d) => {
            const found = d.accessibility.announcements.find((a) => a.stateId === state.id);
            if (found) found.message = v; else d.accessibility.announcements.push({ stateId: state.id, politeness: 'polite', message: v });
          }))} />}
          <Bindings bundle={bundle} component={c} label={`${state.name} tokens`} list={state.styles} onChange={(styles) => change((d) => (d.states[i]!.styles = styles))} />
        </Item>
      ))}
      {free.length > 0 && <SelectField label="Add a state" value="" options={[['', 'Choose…'], ...free.map((n) => [n, title(n)] as [string, string])]} onChange={(name) => name && change((d) => {
        const id = uniqueId('state', `${d.name}-${name}`, collectIds(bundle));
        d.states.push({ id, name: name as (typeof stateNames)[number], description: `The ${name} state.`, trigger: 'interaction', styles: [] });
        if (name === 'loading') d.accessibility.announcements.push({ stateId: id, politeness: 'polite', message: 'Loading' });
      })} />}
    </>
  );
}

const kinds = ['text', 'icon', 'component'] as const;

function SlotsAndEvents({ bundle, component: c, change }: Props) {
  return (
    <>
      <h3>Slots</h3>
      {c.slots.map((slot, i) => (
        <Item key={slot.id} title={slot.name} onRemove={() => change(removeSlot(c, slot.id))}>
          <TextField label="Name" value={slot.name} onCommit={(v) => (!v.trim() ? 'This cannot be empty.' : c.slots.some((o) => o.id !== slot.id && o.name === v) ? 'Another slot has that name.' : change(renameSlot(c, slot.id, v.trim())))} />
          <TextField label="Description" value={slot.description} onCommit={(v) => required(v, () => change((d) => (d.slots[i]!.description = v)))} />
          <SelectField label="Fills part" value={slot.partId} options={c.anatomy.map((p) => [p.id, p.name])} onChange={(v) => change((d) => (d.slots[i]!.partId = v))} />
          <SelectField label="Accepts" value={slot.accepts[0]} options={kinds.map((k) => [k, title(k)])} onChange={(v) => change((d) => {
            d.slots[i]!.accepts = [v as (typeof kinds)[number]];
            if (v !== 'component') delete d.slots[i]!.allowedComponentIds;
          })} />
          {slot.accepts.includes('component') && <SelectField label="Component allowed" value={slot.allowedComponentIds?.[0] ?? ''} options={[['', 'Any'], ...bundle.components.filter((o) => o.id !== c.id).map((o) => [o.id, o.name] as [string, string])]} onChange={(v) => change((d) => { if (v) d.slots[i]!.allowedComponentIds = [v]; else delete d.slots[i]!.allowedComponentIds; })} />}
          <Check label="Required" checked={slot.required} onChange={(v) => change((d) => (d.slots[i]!.required = v))} />
        </Item>
      ))}
      <Add label="Add slot" onClick={() => change((d) => d.slots.push({ id: uniqueId('slot', `${d.name}-slot`, collectIds(bundle)), name: uniqueName('slot', d.slots.map((s) => s.name)), partId: d.anatomy[0].id, required: false, description: 'Describe what goes here.', accepts: ['text'] }))} />

      <h3>Events</h3>
      {c.events.map((event, i) => (
        <Item key={event.id} title={event.name} onRemove={() => change((d) => d.events.splice(i, 1))}>
          <TextField label="Name" value={event.name} hint="camelCase" onCommit={(v) => (!/^[a-z][a-zA-Z0-9]*$/.test(v) ? 'Start with a lowercase letter; letters and digits only.' : c.events.some((o) => o.id !== event.id && o.name === v) ? 'Another event has that name.' : change((d) => (d.events[i]!.name = v)))} />
          <TextField label="Description" value={event.description} onCommit={(v) => required(v, () => change((d) => (d.events[i]!.description = v)))} />
          <TextField label="Payload" value={event.payload.map((f) => `${f.name}: ${f.type}`).join(', ')} hint="name: string, count: number" onCommit={(v) => {
            const fields = v.split(',').map((s) => s.trim()).filter(Boolean).map((s) => s.split(':').map((x) => x.trim()));
            if (fields.some(([n, t]) => !n || !['string', 'number', 'boolean'].includes(t ?? ''))) return 'Write each field as name: string, number or boolean.';
            return change((d) => (d.events[i]!.payload = fields.map(([name, type]) => ({ name: name!, type: type as 'string' }))));
          }} />
          <fieldset><legend>Does not fire while</legend>
            {c.states.map((s) => <Check key={s.id} label={s.name} checked={Boolean(event.suppressedInStateIds?.includes(s.id))} onChange={(on) => change((d) => {
              const list = new Set(d.events[i]!.suppressedInStateIds);
              if (on) list.add(s.id); else list.delete(s.id);
              d.events[i]!.suppressedInStateIds = [...list];
            })} />)}
            {!c.states.length && <p className="hint">No states yet.</p>}
          </fieldset>
        </Item>
      ))}
      <Add label="Add event" onClick={() => change((d) => d.events.push({ id: uniqueId('evt', `${d.name}-event`, collectIds(bundle)), name: uniqueName('event', d.events.map((e) => e.name)), description: 'When does this happen?', payload: [] }))} />
    </>
  );
}

function Accessibility({ bundle, component: c, change }: Props) {
  const a = c.accessibility;
  const colours = tokenOptions(bundle, 'color');
  const index = createTokenIndex(bundle.tokenCollections);
  const ratio = (fg: string, bg: string, mode: string) => {
    const [x, y] = [fg, bg].map((id) => resolveToken(index, id, mode));
    return x!.ok && y!.ok ? contrastRatio(x!.value.value as never, y!.value.value as never) : undefined;
  };
  const modes = [...new Set(bundle.tokenCollections.filter((col) => col.category === 'color' || col.category === 'mixed').flatMap((col) => col.modes.map((m) => m.name)))];
  return (
    <>
      <TextField label="Role" value={a.role} onCommit={(v) => required(v, () => change((d) => (d.accessibility.role = v)))} />
      <TextField label="Accessible name comes from" value={a.nameSource} onCommit={(v) => required(v, () => change((d) => (d.accessibility.nameSource = v)))} />
      <TextField label="Focus behaviour" multiline rows={2} value={a.focus} onCommit={(v) => required(v, () => change((d) => (d.accessibility.focus = v)))} />
      <TextField label="Keyboard" multiline value={a.keyboard.map((k) => `${k.keys.join(' + ')}: ${k.action}`).join('\n')} hint="One per line, such as Enter + Space: Activates" onCommit={(v) => {
        const rows = lines(v).map((l) => l.match(/^([^:]+):\s*(.+)$/));
        if (rows.some((r) => !r)) return 'Write each line as Keys: what happens.';
        return change((d) => (d.accessibility.keyboard = rows.map((r) => ({ keys: r![1]!.split('+').map((k) => k.trim()).filter(Boolean) as [string, ...string[]], action: r![2]! }))));
      }} />
      <TextField label="Requirements" multiline value={a.requirements.map((r) => `${r.criterion} | ${r.description}`).join('\n')} hint="One per line: criterion | requirement" onCommit={(v) => {
        const rows = lines(v).map((l) => l.split('|').map((x) => x.trim()));
        if (rows.some((r) => r.length !== 2 || !r[0] || !r[1])) return 'Write each line as criterion | requirement.';
        return change((d) => (d.accessibility.requirements = rows.map(([criterion, description]) => ({ criterion: criterion!, description: description! }))));
      }} />
      <h3>Contrast pairs</h3>
      {a.contrastPairs.map((pair, i) => (
        <Item key={i} title={<>{pair.context} {modes.map((m) => { const r = ratio(pair.foregroundTokenId, pair.backgroundTokenId, m); return r !== undefined && <Chip key={m} kind={r >= pair.minRatio ? 'pass' : 'error'}>{r.toFixed(1)}:1 {m}</Chip>; })}</>} onRemove={() => change((d) => d.accessibility.contrastPairs.splice(i, 1))}>
          <TextField label="Where" value={pair.context} onCommit={(v) => required(v, () => change((d) => (d.accessibility.contrastPairs[i]!.context = v)))} />
          <SelectField label="Foreground" value={pair.foregroundTokenId} options={colours} onChange={(v) => change((d) => (d.accessibility.contrastPairs[i]!.foregroundTokenId = v))} />
          <SelectField label="Background" value={pair.backgroundTokenId} options={colours} onChange={(v) => change((d) => (d.accessibility.contrastPairs[i]!.backgroundTokenId = v))} />
          <SelectField label="Minimum ratio" value={String(pair.minRatio)} options={[['3', '3:1 (large text and controls)'], ['4.5', '4.5:1 (text)'], ['7', '7:1 (enhanced)']]} onChange={(v) => change((d) => (d.accessibility.contrastPairs[i]!.minRatio = Number(v)))} />
        </Item>
      ))}
      <Add label="Add contrast pair" disabled={!colours.length} onClick={() => change((d) => d.accessibility.contrastPairs.push({ foregroundTokenId: colours[0]![0], backgroundTokenId: colours[0]![0], minRatio: 4.5, context: 'New pair' }))} />
    </>
  );
}

function Responsive({ bundle, component: c, change }: Props) {
  return (
    <>
      {c.responsive.map((rule, i) => (
        <Item key={i} open title={rule.maxWidth !== undefined ? `Up to ${rule.maxWidth}px` : `From ${rule.minWidth}px`} onRemove={() => change((d) => d.responsive.splice(i, 1))}>
          <TextField label="Maximum width (px)" type="number" value={String(rule.maxWidth ?? '')} onCommit={(v) => change((d) => { if (v) d.responsive[i]!.maxWidth = Number(v); else delete d.responsive[i]!.maxWidth; })} />
          <TextField label="Minimum width (px)" type="number" value={String(rule.minWidth ?? '')} onCommit={(v) => change((d) => { if (v) d.responsive[i]!.minWidth = Number(v); else delete d.responsive[i]!.minWidth; })} />
          <TextField label="What changes" multiline rows={2} value={rule.description} onCommit={(v) => required(v, () => change((d) => (d.responsive[i]!.description = v)))} />
          <Bindings bundle={bundle} component={c} label="Responsive tokens" list={rule.styles} onChange={(styles) => change((d) => (d.responsive[i]!.styles = styles))} />
        </Item>
      ))}
      <Add label="Add rule" onClick={() => change((d) => d.responsive.push({ maxWidth: 640, description: 'What changes on narrow screens?', styles: [] }))} />
    </>
  );
}

function Usage({ bundle, component: c, change }: Props) {
  const doc = c.documentation;
  const list = (label: string, key: 'whenToUse' | 'whenNotToUse' | 'do' | 'dont') => (
    <TextField label={label} multiline value={doc[key].join('\n')} hint="One per line" onCommit={(v) => change((d) => (d.documentation[key] = lines(v)))} />
  );
  return (
    <>
      <TextField label="Summary" multiline rows={2} value={doc.summary} onCommit={(v) => required(v, () => change((d) => (d.documentation.summary = v)))} />
      {list('When to use', 'whenToUse')}
      {list('When not to use', 'whenNotToUse')}
      {list('Do', 'do')}
      {list('Don’t', 'dont')}
      <TextField label="Anti-patterns" multiline value={doc.antiPatterns.map((a) => `${a.title} | ${a.problem} | ${a.instead}`).join('\n')} hint="One per line: title | problem | do this instead" onCommit={(v) => {
        const rows = lines(v).map((l) => l.split('|').map((x) => x.trim()));
        if (rows.some((r) => r.length !== 3 || r.some((x) => !x))) return 'Each line needs a title, a problem and an alternative, separated by |.';
        return change((d) => (d.documentation.antiPatterns = rows.map(([t, problem, instead]) => ({ title: t!, problem: problem!, instead: instead! }))));
      }} />
      <h3>Examples</h3>
      {doc.examples.map((example, i) => (
        <Item key={example.id} title={example.title} onRemove={() => change((d) => d.documentation.examples.splice(i, 1))}>
          <TextField label="Title" value={example.title} onCommit={(v) => required(v, () => change((d) => (d.documentation.examples[i]!.title = v)))} />
          <p className="hint">Properties: <code>{JSON.stringify(example.props)}</code><br />Slots: <code>{JSON.stringify(example.slots)}</code></p>
        </Item>
      ))}
      <Add label="Add example from defaults" onClick={() => change((d) => d.documentation.examples.push({
        id: uniqueId('ex', `${d.name}-example`, collectIds(bundle)),
        title: 'New example',
        props: Object.fromEntries(d.properties.filter((p) => p.required).map((p) => [p.name, p.type === 'enum' ? p.allowedValues[0].value : p.type === 'number' ? (p.minimum ?? 0) : p.type === 'boolean' ? true : p.name])),
        slots: Object.fromEntries(d.slots.filter((s) => s.required).map((s) => [s.name, s.name])),
      }))} />
    </>
  );
}

function Dependencies({ bundle, component: c, change }: Props) {
  const free = bundle.components.filter((o) => o.id !== c.id && !c.dependencies.some((d) => d.componentId === o.id));
  return (
    <>
      {c.dependencies.map((dep, i) => (
        <Item key={dep.id} open title={bundle.components.find((o) => o.id === dep.componentId)?.name ?? dep.componentId} onRemove={() => change((d) => d.dependencies.splice(i, 1))}>
          <TextField label="Version range" value={dep.range} hint="Such as ^1.0.0" onCommit={(v) => required(v, () => change((d) => (d.dependencies[i]!.range = v)))} />
          <SelectField label="Kind" value={dep.kind} options={[['required', 'Required'], ['optional', 'Optional']]} onChange={(v) => change((d) => (d.dependencies[i]!.kind = v as 'required'))} />
        </Item>
      ))}
      {!c.dependencies.length && <p className="hint">This component depends on no other.</p>}
      {free.length > 0 && <SelectField label="Add a dependency" value="" options={[['', 'Choose…'], ...free.map((o) => [o.id, o.name] as [string, string])]} onChange={(id) => id && change((d) => d.dependencies.push({ id: uniqueId('dep', `${d.name}-dependency`, collectIds(bundle)), componentId: id, range: `^${bundle.components.find((o) => o.id === id)!.version}`, kind: 'required' }))} />}
    </>
  );
}

const frameworks = ['react', 'vue', 'web-component', 'angular'] as const;

function Mappings({ bundle, component: c, change }: Props) {
  return (
    <>
      <p className="hint">Where this component lives in each codebase. Code generation arrives in a later release.</p>
      {c.implementations.map((impl, i) => (
        <Item key={impl.id} title={<>{impl.framework} <span className="muted">{impl.exportName}</span></>} onRemove={() => change((d) => d.implementations.splice(i, 1))}>
          <SelectField label="Framework" value={impl.framework} options={frameworks.map((f) => [f, f])} onChange={(v) => change((d) => (d.implementations[i]!.framework = v as (typeof frameworks)[number]))} />
          <TextField label="Export name" value={impl.exportName} onCommit={(v) => required(v, () => change((d) => (d.implementations[i]!.exportName = v)))} />
          <TextField label="Import path" value={impl.importPath ?? ''} onCommit={(v) => change((d) => { if (v) d.implementations[i]!.importPath = v; else delete d.implementations[i]!.importPath; })} />
          <SelectField label="Status" value={impl.status} options={[['planned', 'Planned'], ['experimental', 'Experimental'], ['available', 'Available']]} onChange={(v) => change((d) => (d.implementations[i]!.status = v as 'planned'))} />
        </Item>
      ))}
      <Add label="Add mapping" onClick={() => change((d) => d.implementations.push({ id: uniqueId('impl', `${d.name}-react`, collectIds(bundle)), framework: 'react', status: 'planned', exportName: d.name }))} />
    </>
  );
}

const sections: Record<EditorSection, (props: Props) => ReactNode> = { identity: Identity, anatomy: Anatomy, properties: Properties, variants: Variants, states: States, slots: SlotsAndEvents, styles: ({ bundle, component, change }) => <Bindings bundle={bundle} component={component} label="Base tokens" list={component.styles} onChange={(styles) => change((d) => (d.styles = styles))} />, accessibility: Accessibility, responsive: Responsive, usage: Usage, dependencies: Dependencies, mappings: Mappings };

export function Editor(props: Props) {
  const [section, setSection] = useState<EditorSection>('identity');
  const Section = sections[section];
  return (
    <aside className="drawer" aria-label="Component properties">
      <SelectField label="Editing" value={section} options={editorSections.map(([v, l]) => [v, l])} onChange={(v) => setSection(v as EditorSection)} />
      <div className="drawer__section"><Section {...props} /></div>
    </aside>
  );
}
