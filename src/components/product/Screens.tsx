import { FileText, Plus } from 'lucide-react';
import { buttonSpec } from '../../content/spec';
import { Code, Json } from './Code';
import { Window } from './Window';

export function Specimens() {
  const states = [
    ['default', ''],
    ['hover', 'demo--hover'],
    ['focus-visible', 'demo--focus'],
    ['disabled', 'demo--disabled'],
  ];
  return (
    <div className="specimens">
      {states.map(([name, cls]) => (
        <figure key={name}>
          <span className={`demo demo--primary ${cls}`} aria-disabled={name === 'disabled' || undefined}>Save changes</span>
          <figcaption>{name}</figcaption>
        </figure>
      ))}
    </div>
  );
}

export function TokensScreen() {
  const rows = [
    ['color.action.primary', '{color.amber.500}', 'var(--primary)'],
    ['color.action.on-primary', '{color.ink.900}', 'var(--primary-foreground)'],
    ['color.focus.ring', '{color.ochre.700}', 'var(--primary-text)'],
  ];
  return (
    <Window active="Foundations" crumb="Tokens" chip={<span className="chip chip--pass">3 references resolve</span>}>
      <div className="pane pane--2">
        <div>
          <p className="label">Semantic colour</p>
          <ul className="rows">
            {rows.map(([name, ref, swatch]) => (
              <li key={name}>
                <span className="swatch" style={{ background: swatch }} />
                <code>{name}</code>
                <span className="end"><code>{ref}</code></span>
              </li>
            ))}
            <li><code>radius.control</code><span className="end"><code>999px</code></span></li>
            <li><code>space.5</code><span className="end"><code>20px</code></span></li>
          </ul>
        </div>
        <div>
          <p className="label">DTCG source</p>
          <Code
            label="Token in DTCG format"
            source={'{\n  "color": {\n    "action": {\n      "primary": {\n        "$type": "color",\n        "$value": "{color.amber.500}"\n      }\n    }\n  }\n}'}
          />
        </div>
      </div>
    </Window>
  );
}

export function SpecScreen() {
  const { identity, props, anatomy, tokens } = buttonSpec;
  return (
    <Window active="Specification" crumb="Button" chip={<span className="chip chip--warn">Draft 0.1.0</span>}>
      <div className="pane pane--2">
        <div>
          <p className="label">Preview</p>
          <Specimens />
          <p className="label" style={{ marginTop: '1.5rem' }}>Properties</p>
          <ul className="rows">
            {Object.entries(props).map(([name, p]) => (
              <li key={name}><code>{name}</code><span className="end">{p.type}, default <code>{String(p.default)}</code></span></li>
            ))}
          </ul>
        </div>
        <div>
          <p className="label">button.spec.json</p>
          <Json label="Excerpt of the Button specification" data={{ id: identity.id, anatomy: anatomy.map((a) => a.slot), tokens }} />
        </div>
      </div>
    </Window>
  );
}

export function ValidationScreen() {
  const results: [string, 'pass' | 'warn' | 'fail', string, string][] = [
    ['Every token reference resolves', 'pass', 'Pass', 'tokens'],
    ['Text contrast is at least 4.5:1', 'pass', 'Pass', 'accessibility.minContrast'],
    ['Keyboard interaction is declared', 'pass', 'Pass', 'accessibility.keyboard'],
    ['Loading state has no announcement', 'fail', 'Error', 'variants.states.loading'],
    ['Usage guidance covers only one variant', 'warn', 'Warning', 'usage'],
  ];
  return (
    <Window active="Validation" crumb="Button" chip={<span className="chip chip--fail">1 error, 1 warning</span>}>
      <p className="label">Rule results</p>
      <ul className="rows">
        {results.map(([rule, level, word, path]) => (
          <li key={rule}>
            <span className={`chip chip--${level}`}>{word}</span>
            {rule}
            <span className="end"><code>{path}</code></span>
          </li>
        ))}
      </ul>
      <p className="muted" style={{ marginTop: '1rem' }}>Same input, same result: every rule is deterministic and points at a path in the specification.</p>
    </Window>
  );
}

export function DocsScreen() {
  return (
    <Window active="Documentation" crumb="Button" chip={<span className="chip chip--pass">Generated from spec</span>}>
      <div className="pane pane--2">
        <div>
          <p style={{ fontSize: '1.75rem', lineHeight: 1.2, fontFamily: 'var(--font-display)', fontWeight: 500 }}>Button</p>
          <p className="muted">Triggers an action. Name the action: "Save changes".</p>
          <div style={{ marginBlock: '1.25rem' }} className="specimens">
            <span className="demo demo--primary"><Plus size={16} aria-hidden="true" />Add item</span>
            <span className="demo demo--secondary">Cancel</span>
            <span className="demo demo--ghost">Learn more</span>
          </div>
          <ul className="rows">
            <li><FileText size={16} aria-hidden="true" />button.md <span className="end">Markdown</span></li>
            <li><FileText size={16} aria-hidden="true" />button.schema.json <span className="end">JSON Schema</span></li>
          </ul>
        </div>
        <div>
          <p className="label">Keyboard</p>
          <ul className="rows">
            <li><code>Enter</code><span className="end">Activates the button</span></li>
            <li><code>Space</code><span className="end">Activates the button</span></li>
          </ul>
          <p className="label" style={{ marginTop: '1.25rem' }}>Do not</p>
          <p>{buttonSpec.usage.dont}</p>
        </div>
      </div>
    </Window>
  );
}

export function IntegrationScreen() {
  return (
    <Window active="Integrations" crumb="Developer and AI access" chip={<span className="chip chip--warn">Planned</span>}>
      <div className="pane pane--2">
        <div>
          <p className="label">An agent asks</p>
          <Code label="Example MCP tool call" source={'{\n  "tool": "get_component",\n  "arguments": {\n    "id": "button",\n    "include": ["props", "accessibility"]\n  }\n}'} />
        </div>
        <div>
          <p className="label">Lattice answers from the specification</p>
          <Json label="Example response" data={{ id: 'button', variant: buttonSpec.props.variant.values, keyboard: buttonSpec.accessibility.keyboard, version: buttonSpec.identity.version }} />
        </div>
      </div>
    </Window>
  );
}
