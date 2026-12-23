import { ArrowRight, Plus } from 'lucide-react';
import { buttonSpec, facets, type FacetId } from '../../content/spec';
import { Anatomy } from '../diagrams/Diagrams';
import { Json } from './Code';
import { Specimens } from './Screens';

function Visual({ facet }: { facet: FacetId }) {
  const s = buttonSpec;
  const primary = <span className="demo demo--primary">Save changes</span>;
  switch (facet) {
    case 'identity':
      return <>{primary}<p><strong>{s.identity.name}</strong> <span className="muted">{s.identity.category}, v{s.identity.version}, {s.identity.status}</span></p></>;
    case 'props':
      return (
        <div className="specimens">
          {['sm', 'md', 'lg'].map((size, i) => (
            <figure key={size}><span className="demo demo--primary" style={{ height: `${2 + i * 0.5}rem` }}>Save</span><figcaption>size: {size}</figcaption></figure>
          ))}
        </div>
      );
    case 'variants':
      return (
        <>
          <div className="specimens">
            {s.props.variant.values.map((v) => (
              <figure key={v}><span className={`demo demo--${v}`}>Save</span><figcaption>{v}</figcaption></figure>
            ))}
          </div>
          <Specimens />
        </>
      );
    case 'anatomy':
      return <Anatomy />;
    case 'events':
      return <>{primary}<ArrowRight size={20} aria-hidden="true" style={{ rotate: '90deg' }} /><code>press: PressEvent</code><p className="muted">Silent while disabled or loading</p></>;
    case 'tokens':
      return (
        <>
          {primary}
          <ul className="rows" style={{ width: '100%' }}>
            {Object.entries(s.tokens).map(([k, v]) => <li key={k}>{k}<span className="end"><code>{v}</code></span></li>)}
          </ul>
        </>
      );
    case 'accessibility':
      return <><span className="demo demo--primary demo--focus">Save changes</span><p>Focus ring visible, activates with <code>Enter</code> and <code>Space</code></p></>;
    case 'responsive':
      return (
        <div style={{ width: '13rem', display: 'grid', gap: '0.75rem' }}>
          <span className="demo demo--primary" style={{ justifyContent: 'center' }}>Save changes</span>
          <p className="muted" style={{ textAlign: 'center' }}>Below 640px the button fills its container</p>
        </div>
      );
    case 'usage':
      return (
        <div className="specimens">
          <figure><span className="specimens">{primary}<span className="demo demo--ghost">Cancel</span></span><figcaption>Do: one primary action</figcaption></figure>
          <figure><span className="specimens">{primary}<span className="demo demo--primary"><Plus size={16} aria-hidden="true" />New</span></span><figcaption>Do not: two primaries</figcaption></figure>
        </div>
      );
    case 'implementations':
      return (
        <ul className="rows" style={{ width: '100%' }}>
          {Object.entries(s.implementations).map(([framework, m]) => <li key={framework}>{framework === 'react' ? 'React' : 'Vue'}<span className="end"><code>{`<${m.component}>`}</code></span></li>)}
        </ul>
      );
  }
}

export function SpecExplorer() {
  return (
    <div>
      <div className="explorer" data-tabs>
        <div className="explorer__list" role="tablist" aria-label="Parts of a component specification">
          {facets.map((f, i) => (
            <button key={f.id} type="button" role="tab" id={`facet-tab-${f.id}`} aria-controls={`facet-${f.id}`} aria-selected={i === 0} tabIndex={i === 0 ? 0 : -1}>{f.label}</button>
          ))}
        </div>
        <div>
          {facets.map((f, i) => (
            <div key={f.id} role="tabpanel" id={`facet-${f.id}`} aria-labelledby={`facet-tab-${f.id}`} className={i === 0 ? 'is-active' : undefined}>
              <div className="explorer__panel">
                <p className="explorer__note"><strong>{f.label}.</strong> {f.note}</p>
                <div className="explorer__visual"><Visual facet={f.id} /></div>
                <Json label={`${f.label} in button.spec.json`} data={{ [f.id]: buttonSpec[f.id] }} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="caption">Illustrative specification. The published schema may differ.</p>
    </div>
  );
}
