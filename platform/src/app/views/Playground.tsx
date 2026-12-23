/** The live preview and the controls that drive it. Nothing here changes the specification. */
import { useState } from 'react';
import { buildPreview, initialContent } from '../../modules/preview/index.ts';
import type { Bundle, Component, PropertyValue } from '../../modules/specification/index.ts';
import { createTokenIndex, cssValue, resolveToken } from '../../modules/tokens/index.ts';
import { Check, SelectField, title } from '../ui.tsx';
import { PreviewCanvas, iconNames } from './Preview.tsx';

export function Playground({ bundle, component }: { bundle: Bundle; component: Component }) {
  const [props, setProps] = useState<Record<string, PropertyValue>>({});
  const [slots, setSlots] = useState<Record<string, string>>({});
  const [state, setState] = useState('');
  const modes = [...new Set(bundle.tokenCollections.flatMap((c) => c.modes.map((m) => m.name)))].filter((m) => m !== 'default');
  const [mode, setMode] = useState(modes[0] ?? 'default');
  const [width, setWidth] = useState('full');

  const start = initialContent(component);
  const value = { ...start.props, ...props };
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

  return (
    <div className="playground">
      <div className="playground__bar">
        {modes.length > 1 && <SelectField label="Theme" value={mode} options={modes.map((m) => [m, title(m)])} onChange={setMode} />}
        <SelectField label="State" value={state} options={[['', 'Live'], ...component.states.filter((s) => s.name !== 'default').map((s) => [s.name, title(s.name)] as [string, string])]} onChange={setState} />
        <SelectField label="Width" value={width} options={[['full', 'Desktop'], ['narrow', '375px']]} onChange={setWidth} />
        <button type="button" className="btn btn--outline btn--sm" onClick={() => { setProps({}); setSlots({}); setState(''); }}>Reset</button>
      </div>
      {preview && <PreviewCanvas preview={preview} background={colour('color.surface.default', '#ffffff')} color={colour('color.text.default', '#111111')} width={narrow} />}
      <div className="controls">
        {component.properties.map((p) => {
          const set = (v: PropertyValue) => setProps({ ...props, [p.name]: v });
          if (p.type === 'boolean') return <Check key={p.id} label={p.name} checked={value[p.name] === true} onChange={set} />;
          if (p.type === 'enum') return <SelectField key={p.id} label={p.name} value={String(value[p.name] ?? p.allowedValues[0].value)} options={p.allowedValues.map((v) => [v.value, v.value])} onChange={set} />;
          return (
            <label key={p.id} className="field">{p.name}
              <input type={p.type === 'number' ? 'number' : 'text'} value={String(value[p.name] ?? '')} min={p.type === 'number' ? p.minimum : undefined} max={p.type === 'number' ? p.maximum : undefined} onChange={(e) => set(p.type === 'number' ? Number(e.target.value) : e.target.value)} />
            </label>
          );
        })}
        {component.slots.map((s) => {
          const set = (v: string) => setSlots({ ...slots, [s.name]: v });
          if (s.accepts.includes('icon') && s.accepts.length === 1) return <SelectField key={s.id} label={`${s.name} (slot)`} value={content[s.name] ?? ''} options={[...(s.required ? [] : [['', 'None'] as [string, string]]), ...iconNames.map((n) => [n, n] as [string, string])]} onChange={set} />;
          return <label key={s.id} className="field">{s.name} (slot)<input value={content[s.name] ?? ''} onChange={(e) => set(e.target.value)} /></label>;
        })}
      </div>
    </div>
  );
}
