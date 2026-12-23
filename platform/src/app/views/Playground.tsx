/** The live preview and the controls that drive it. Nothing here changes the specification. */
import { useId, useState, type ReactNode } from 'react';
import { buildPreview, initialContent } from '../../modules/preview/index.ts';
import type { Bundle, Component, ComponentProperty, ComponentSlot, ComponentState, PropertyValue } from '../../modules/specification/index.ts';
import { createTokenIndex, cssValue, resolveToken } from '../../modules/tokens/index.ts';
import { Check, SelectField, title } from '../ui.tsx';
import { PreviewCanvas, iconNames, type Live } from './Preview.tsx';

/** A few exclusive choices, all visible at once. */
function Segmented({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  const name = useId();
  return (
    <fieldset className="seg">
      <legend>{label}</legend>
      <div className="seg__options">
        {options.map(([option, text]) => (
          <label key={option}><input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} /><span>{text}</span></label>
        ))}
      </div>
    </fieldset>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="controls__group" aria-labelledby={id}>
      <h3 id={id}>{label}</h3>
      <div className="controls__fields">{children}</div>
    </section>
  );
}

// These show in the preview even without their own token styles.
const drawn = ['default', 'disabled', 'invalid', 'checked', 'selected'];

export function Playground({ bundle, component }: { bundle: Bundle; component: Component }) {
  const [props, setProps] = useState<Record<string, PropertyValue>>({});
  const [slots, setSlots] = useState<Record<string, string>>({});
  const [state, setState] = useState('');
  const [fired, setFired] = useState<{ event: string; times: number }>();
  const [closed, setClosed] = useState(false);
  const modes = [...new Set(bundle.tokenCollections.flatMap((c) => c.modes.map((m) => m.name)))].filter((m) => m !== 'default');
  const [mode, setMode] = useState(modes[0] ?? 'default');
  const [width, setWidth] = useState('full');

  const start = initialContent(component);
  const has = (name: string) => component.properties.some((p) => p.name === name);
  // A dialog is previewed open, whatever its default, so there is something to see.
  const value: Record<string, PropertyValue> = { ...start.props, ...(has('open') && { open: true }), ...props };
  const content = { ...start.slots, ...slots };
  const narrow = width === 'narrow' ? 375 : undefined;
  const preview = buildPreview({ bundle, componentId: component.id, props: value, slots: content, ...(state && { state: state as Component['states'][number]['name'] }), mode, width: narrow ?? 1280 });

  // The canvas uses the system's own page and text colours when it defines them.
  const index = createTokenIndex(bundle.tokenCollections);
  const colour = (path: string, fallback: string) => {
    const token = bundle.tokenCollections.flatMap((c) => c.tokens).find((t) => t.path.join('.') === path);
    const resolved = token && resolveToken(index, token.id, mode);
    return resolved?.ok ? cssValue('color', resolved.value.value) : fallback;
  };

  // Only states nobody can switch on with a property are offered here; the rest have their own checkbox.
  const interactions = component.states.filter((s) => s.trigger === 'interaction' && s.name !== 'default' && s.name !== 'selected');
  const active = component.states.filter((s) => s.name === state || (s.propertyId && value[component.properties.find((p) => p.id === s.propertyId)?.name ?? ''] === true));
  const unstyled = active.filter((s: ComponentState) => !s.styles.length && !drawn.includes(s.name));

  const field = (p: ComponentProperty) => {
    const set = (v: PropertyValue) => setProps({ ...props, [p.name]: v });
    if (p.type === 'boolean') return <Check key={p.id} label={p.name} checked={value[p.name] === true} onChange={set} />;
    if (p.type === 'enum') return <SelectField key={p.id} label={p.name} value={String(value[p.name] ?? p.allowedValues[0].value)} options={p.allowedValues.map((v) => [v.value, v.value])} onChange={set} />;
    return (
      <label key={p.id} className="field">{p.name}
        <input type={p.type === 'number' ? 'number' : 'text'} value={String(value[p.name] ?? '')} min={p.type === 'number' ? p.minimum : undefined} max={p.type === 'number' ? p.maximum : undefined} onChange={(e) => set(p.type === 'number' ? Number(e.target.value) : e.target.value)} />
      </label>
    );
  };
  const slot = (s: ComponentSlot) => {
    const set = (v: string) => setSlots({ ...slots, [s.name]: v });
    if (s.accepts.includes('icon') && s.accepts.length === 1) return <SelectField key={s.id} label={`${s.name} (slot)`} value={content[s.name] ?? ''} options={[...(s.required ? [] : [['', 'None'] as [string, string]]), ...iconNames.map((n) => [n, n] as [string, string])]} onChange={set} />;
    return <label key={s.id} className="field">{s.name} (slot)<input value={content[s.name] ?? ''} onChange={(e) => set(e.target.value)} /></label>;
  };

  const appearance = component.properties.filter((p) => p.type === 'enum');
  const text = component.properties.filter((p) => p.type === 'string' || p.type === 'number');
  const toggles = component.properties.filter((p) => p.type === 'boolean');
  const changed = Boolean(state) || Object.keys(props).length > 0 || Object.keys(slots).length > 0;

  const live: Live = {
    set: (name, next) => { if (has(name)) setProps((previous) => ({ ...previous, [name]: next })); else if (name === 'selected' && has('value')) setProps((previous) => ({ ...previous, value: next })); },
    fire: (event, nested) => {
      setFired((previous) => ({ event, times: previous?.event === event ? previous.times + 1 : 1 }));
      // A button inside a dialog closes it, as it would in an app.
      if (nested && component.accessibility.role === 'dialog') setClosed(true);
    },
    dismiss: () => { setClosed(true); setFired({ event: 'dismiss', times: 1 }); },
  };
  const shut = closed || value.open === false;
  const silent = component.states.filter((s) => s.name === 'hover' && !s.styles.length);

  return (
    <div className="playground">
      <div className="playground__tools">
        {modes.length > 1 && <Segmented label="Theme" value={mode} options={modes.map((m) => [m, title(m)])} onChange={setMode} />}
        <Segmented label="Width" value={width} options={[['full', 'Desktop'], ['narrow', 'Phone']]} onChange={setWidth} />
        <button type="button" className="btn btn--ghost btn--sm" disabled={!changed && !closed && !fired} onClick={() => { setProps({}); setSlots({}); setState(''); setClosed(false); setFired(undefined); }}>Reset</button>
      </div>
      {preview && !shut && <PreviewCanvas preview={preview} background={colour('color.surface.default', '#ffffff')} color={colour('color.text.default', '#111111')} width={narrow} live={live} />}
      {shut && (
        <div className="canvas" style={{ background: colour('color.surface.default', '#ffffff') }}>
          <button type="button" className="btn btn--outline" autoFocus onClick={() => { setClosed(false); setProps({ ...props, open: true }); }}>Open {component.name.toLowerCase()} again</button>
        </div>
      )}
      <p className="hint playground__log" role="status">{fired ? `${fired.event} fired${fired.times > 1 ? ` ×${fired.times}` : ''}` : 'Live preview. Point at it, click it, or use the keyboard.'}</p>
      {!state && silent.length > 0 && <p className="hint">Hover has no token styles yet, so pointing at it changes nothing. Add them under States.</p>}
      {unstyled.length > 0 && <p className="hint">{title(unstyled.map((s) => s.name.replace('-', ' ')).join(' and '))} {unstyled.length > 1 ? 'have' : 'has'} no token styles yet, so the preview looks the same.</p>}
      <div className="controls">
        {appearance.length > 0 && <Group label="Appearance">{appearance.map(field)}</Group>}
        {text.length + component.slots.length > 0 && <Group label="Content">{text.map(field)}{component.slots.map(slot)}</Group>}
        {interactions.length + toggles.length > 0 && (
          <Group label="State">
            {interactions.length > 0 && <Segmented label="Interaction" value={state} options={[['', 'Live'], ...interactions.map((s) => [s.name, title(s.name.replace('-', ' '))] as [string, string])]} onChange={setState} />}
            {toggles.length > 0 && <div className="controls__toggles">{toggles.map(field)}</div>}
          </Group>
        )}
      </div>
    </div>
  );
}
