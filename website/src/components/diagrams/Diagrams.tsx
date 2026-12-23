/** Original SVG illustrations. Colours come from tokens through the .d-* classes, so they follow the theme. */
import { useId } from 'react';
import type { Glyph } from '../../content/platform';

type Item = [title: string, sub?: string, kind?: 'box' | 'desk' | 'core' | 'soft'];
type Stage = Item[];

/** Vertical composition for small screens: each stage sits below the one that feeds it. */
function Stacked({ stages, label }: { stages: Stage[]; label: string }) {
  let y = 4;
  const parts: React.ReactNode[] = [];
  const joints: number[] = [];
  stages.forEach((stage, i) => {
    if (i > 0) {
      parts.push(<g key={`l${i}`}><path d={`M150 ${y} V${y + 28}`} className="d-line" /></g>);
      joints.push(y + 2, y + 26);
      y += 28;
    }
    stage.forEach(([title, sub, kind], j) => {
      parts.push(<Box key={`${i}-${j}`} x={10} y={y} w={280} h={sub ? 50 : 40} title={title} sub={sub} kind={kind} />);
      y += (sub ? 50 : 40) + (j < stage.length - 1 ? 8 : 0);
    });
  });
  return (
    <svg className="narrow" viewBox={`0 0 300 ${y + 4}`} role="img" aria-label={label}>
      {parts}
      {joints.map((cy) => <Node key={cy} x={150} y={cy} />)}
    </svg>
  );
}

function Figure({ title, desc, viewBox, children, caption, width, narrow }: { title: string; desc: string; viewBox: string; children: React.ReactNode; caption?: string; width?: number; narrow?: Stage[] }) {
  const id = useId();
  return (
    <figure className="diagram">
      <div className="diagram__frame">
        <svg className={narrow ? 'wide' : undefined} viewBox={viewBox} role="img" aria-labelledby={`${id}t ${id}d`} style={width ? { maxWidth: width } : undefined}>
          <title id={`${id}t`}>{title}</title>
          <desc id={`${id}d`}>{desc}</desc>
          {children}
        </svg>
        {narrow && <Stacked label={`${title}. ${desc}`} stages={narrow} />}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

function Box({ x, y, w, h = 52, title, sub, kind = 'box' }: { x: number; y: number; w: number; h?: number; title: string; sub?: string; kind?: 'box' | 'desk' | 'core' | 'soft' }) {
  const core = kind === 'core' ? ' d-oncore' : '';
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="11" className={`d-${kind}`} />
      <text x={x + w / 2} y={y + (sub ? h / 2 - 3 : h / 2 + 5)} textAnchor="middle" className={`d-t${core}`}>{title}</text>
      {sub && <text x={x + w / 2} y={y + h / 2 + 15} textAnchor="middle" className={`d-s${core}`}>{sub}</text>}
    </g>
  );
}

const Node = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r="4.5" className="d-node" />;

export function Architecture() {
  const top = ['Foundations', 'Component Studio', 'Import Engine', 'Specification Engine'];
  const bottom = ['Validation Engine', 'Documentation', 'Registry and Distribution', 'AI and MCP'];
  const x = (i: number) => 10 + i * 195;
  return (
    <Figure
      title="Lattice architecture"
      narrow={[top.map((t): Item => [t, undefined, 'desk']), [['Canonical design-system model', 'one shared source', 'core']], bottom.map((t): Item => [t])]}
      desc="Eight modules all read and write one canonical design-system model. Foundations, Component Studio, Import Engine and Specification Engine feed it. Validation, Documentation, Registry and Distribution, and AI and MCP integration read from it."
      viewBox="0 0 775 340"
      caption="Every module shares one canonical model, so nothing has to be copied between them."
    >
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <path d={`M${x(i) + 85} 62 V92 C${x(i) + 85} 120 ${250 + i * 92} 104 ${250 + i * 92} 134`} className="d-line" />
          <path d={`M${250 + i * 92} 206 C${250 + i * 92} 236 ${x(i) + 85} 220 ${x(i) + 85} 250 V278`} className="d-line" />
          <Box x={x(i)} y={10} w={170} title={top[i]!} />
          <Box x={x(i)} y={278} w={170} title={bottom[i]!} />
          <Node x={250 + i * 92} y={134} />
          <Node x={250 + i * 92} y={206} />
        </g>
      ))}
      <Box x={200} y={134} w={375} h={72} kind="core" title="Canonical design-system model" sub="tokens, components, rules, relationships" />
      {[0, 1, 2, 3].map((i) => <g key={i}><Node x={250 + i * 92} y={134} /><Node x={250 + i * 92} y={206} /></g>)}
    </Figure>
  );
}

export function TokenHierarchy() {
  return (
    <Figure
      title="Token hierarchy"
      narrow={[[['amber.500', 'primitive', 'desk']], [['action.primary', 'semantic: {amber.500}', 'soft']], [['button.background', 'component: {action.primary}'], ['tab.indicator', 'component: {action.primary}']]]}
      desc="A primitive token, color.amber.500, is referenced by the semantic token color.action.primary, which is referenced by the component token button.background."
      viewBox="0 0 640 250"
      caption="Change the primitive once and every reference follows."
    >
      {['Primitive', 'Semantic', 'Component'].map((label, i) => (
        <text key={label} x={95 + i * 225} y={22} textAnchor="middle" className="d-t">{label}</text>
      ))}
      <path d="M170 75 C215 75 225 75 245 75 M395 75 C440 75 450 75 470 75" className="d-line" />
      <path d="M395 75 C440 75 430 145 470 145" className="d-line" />
      <path d="M170 185 C215 185 225 185 245 185 M395 185 C440 185 430 215 470 215" className="d-line" />
      <Box x={20} y={49} w={150} title="amber.500" sub="color" kind="desk" />
      <Box x={20} y={159} w={150} title="ink.900" sub="color" kind="desk" />
      <Box x={245} y={49} w={150} title="action.primary" sub="{amber.500}" kind="soft" />
      <Box x={245} y={159} w={150} title="text.default" sub="{ink.900}" kind="soft" />
      <Box x={470} y={49} w={150} title="button.background" sub="{action.primary}" />
      <Box x={470} y={119} w={150} title="tab.indicator" sub="{action.primary}" />
      <Box x={470} y={189} w={150} title="card.title" sub="{text.default}" />
      {[[170, 75], [245, 75], [395, 75], [470, 75], [470, 145], [170, 185], [245, 185], [395, 185], [470, 215]].map(([cx, cy]) => <Node key={`${cx}-${cy}`} x={cx!} y={cy!} />)}
    </Figure>
  );
}

export function Anatomy() {
  const id = useId();
  return (
    <svg viewBox="0 0 320 170" role="img" aria-labelledby={id} style={{ width: '100%', maxWidth: 320 }}>
      <title id={id}>Button anatomy: a container holding an optional leading icon slot, a required label and an optional trailing icon slot</title>
      <rect x="30" y="58" width="260" height="56" rx="28" className="d-core" />
      <rect x="54" y="74" width="24" height="24" rx="6" className="d-dash" />
      <text x="160" y="91" textAnchor="middle" className="d-t d-oncore">Save changes</text>
      <rect x="242" y="74" width="24" height="24" rx="6" className="d-dash" />
      <path d="M66 74 V34 M160 74 V34 M254 74 V34 M160 114 V140" className="d-thin" />
      <Node x={66} y={74} /><Node x={160} y={74} /><Node x={254} y={74} /><Node x={160} y={114} />
      <text x="66" y="14" textAnchor="middle" className="d-s">leadingIcon</text><text x="66" y="28" textAnchor="middle" className="d-s">optional</text>
      <text x="160" y="14" textAnchor="middle" className="d-s">label</text><text x="160" y="28" textAnchor="middle" className="d-s">required</text>
      <text x="254" y="14" textAnchor="middle" className="d-s">trailingIcon</text><text x="254" y="28" textAnchor="middle" className="d-s">optional</text>
      <text x="160" y="157" textAnchor="middle" className="d-s">container</text>
    </svg>
  );
}

export function ComponentAnatomy() {
  return (
    <div className="explorer__visual">
      <Anatomy />
      <p className="muted">Named slots, each marked required or optional.</p>
    </div>
  );
}

export function SpecSheet() {
  const rows = [
    ['identity', 'button, 0.1.0'],
    ['props', 'variant, size, loading, disabled'],
    ['states', 'default, hover, focus-visible, …'],
    ['slots', 'leadingIcon, label, trailingIcon'],
    ['events', 'press'],
    ['tokens', '{color.action.primary}, …'],
    ['a11y', 'role button, Enter, Space'],
  ];
  return (
    <Figure title="Component specification"
      narrow={[[['button.spec.json', 'version 0.1.0', 'core']], [['identity, props, states'], ['slots and events'], ['tokens and accessibility']]]} desc="A Button specification listing identity, properties, states, slots, events, token references and accessibility requirements." viewBox="0 0 560 320">
      <rect x="10" y="10" width="540" height="300" rx="14" className="d-desk" />
      <text x="34" y="42" className="d-t">button.spec.json</text>
      {rows.map(([k, v], i) => (
        <g key={k}>
          <path d={`M34 ${58 + i * 35} H526`} className="d-thin" opacity="0.4" />
          <Node x={40} y={75 + i * 35} />
          <text x="56" y={79 + i * 35} className="d-t">{k}</text>
          <text x="180" y={79 + i * 35} className="d-m">{v}</text>
        </g>
      ))}
    </Figure>
  );
}

export function ValidationFlow() {
  return (
    <Figure
      title="Validation workflow"
      narrow={[[['Specification', 'draft', 'desk']], [['Schema and references', undefined, 'soft'], ['Completeness and accessibility', undefined, 'soft']], [['Validated', 'ready to publish'], ['Issues', 'rule and path, fix and re-run']]]}
      desc="A component specification passes through schema, reference, completeness and accessibility rules. The result is either a validated component or a list of issues with their paths, which return to the specification for fixing."
      viewBox="0 0 640 300"
      caption="A failing rule names the path to fix. Fix, run again, get the same answer every time."
    >
      <path d="M145 116 H205 M365 90 C420 90 420 60 465 60 M365 142 C420 142 420 190 465 190" className="d-line" />
      <path d="M545 216 V268 H80 V142" className="d-dash" />
      <Box x={15} y={90} w={130} title="Specification" sub="draft" kind="desk" />
      <rect x="205" y="30" width="160" height="172" rx="14" className="d-soft" />
      {['Schema', 'References', 'Completeness', 'Accessibility'].map((rule, i) => (
        <g key={rule}>
          <Node x={228} y={62 + i * 36} />
          <text x="244" y={67 + i * 36} className="d-t">{rule}</text>
        </g>
      ))}
      <Box x={465} y={34} w={160} title="Validated" sub="ready to publish" />
      <Box x={465} y={164} w={160} title="Issues" sub="rule and path" />
      <circle cx="475" cy="44" r="6" className="d-ok" />
      <circle cx="475" cy="174" r="6" className="d-bad" />
      <text x="312" y="290" textAnchor="middle" className="d-s">fix and re-run</text>
      <Node x={145} y={116} /><Node x={205} y={116} />
    </Figure>
  );
}

export function ImportFlow() {
  const sources = ['DTCG token files', 'Structured JSON', 'TypeScript types', 'Storybook stories'];
  return (
    <Figure
      title="Import workflow"
      narrow={[sources.map((t): Item => [t, undefined, 'desk']), [['Parse and map', 'explicit rules', 'soft']], [['Canonical model', 'one structure', 'core'], ['Review list', 'unmapped items']]]}
      desc="Token files, structured JSON, TypeScript types and Storybook stories are parsed, mapped to the canonical model and reviewed, with unmapped items listed for a person to resolve."
      viewBox="0 0 640 290"
      caption="Planned for V1.1. Nothing is dropped silently: what cannot be mapped is listed."
    >
      {sources.map((s, i) => (
        <g key={s}>
          <path d={`M170 ${40 + i * 66} C215 ${40 + i * 66} 205 139 250 139`} className="d-line" />
          <Box x={15} y={18 + i * 66} w={155} h={44} title={s} kind="desk" />
          <Node x={170} y={40 + i * 66} />
        </g>
      ))}
      <path d="M380 139 H465 M545 165 V218" className="d-line" />
      <Box x={250} y={113} w={130} title="Parse and map" sub="explicit rules" kind="soft" />
      <Box x={465} y={113} w={160} title="Canonical model" sub="one structure" kind="core" />
      <Box x={465} y={218} w={160} title="Review list" sub="unmapped items" />
      <Node x={250} y={139} /><Node x={380} y={139} /><Node x={465} y={139} />
    </Figure>
  );
}

export function DocOutput() {
  const outputs = [['Markdown', 'reference pages'], ['JSON', 'specification'], ['JSON Schema', 'contract'], ['DTCG', 'tokens'], ['CSS', 'custom properties']];
  return (
    <Figure
      title="Documentation and export output"
      narrow={[[['Specification', 'button 0.1.0', 'core']], outputs.map(([name, sub]): Item => [name!, sub])]}
      desc="One specification produces Markdown documentation, JSON, JSON Schema, DTCG tokens and CSS custom properties."
      viewBox="0 0 560 320"
      caption="Outputs are generated from the specification, so they cannot quietly disagree with it."
    >
      {outputs.map(([name, sub], i) => (
        <g key={name}>
          <path d={`M180 160 C260 160 260 ${36 + i * 62} 340 ${36 + i * 62}`} className="d-line" />
          <Box x={340} y={12 + i * 62} w={200} h={48} title={name!} sub={sub} />
          <Node x={340} y={36 + i * 62} />
        </g>
      ))}
      <Box x={20} y={124} w={160} h={72} title="Specification" sub="button 0.1.0" kind="core" />
      <Node x={180} y={160} />
    </Figure>
  );
}

export function McpConnect() {
  const clients = ['Coding agents', 'Editor assistants', 'Your own tools'];
  return (
    <Figure
      title="AI and MCP connectivity"
      narrow={[[['Design system', 'canonical model', 'core']], [['MCP server', 'read-only queries', 'soft']], clients.map((c): Item => [c])]}
      desc="The design-system model is exposed by a planned Lattice MCP server, which MCP-capable clients such as coding agents, editor assistants and internal tools can query."
      viewBox="0 0 640 260"
      caption="Planned: local MCP in V1.1, hosted MCP in V1.5. Works only with clients that support MCP."
    >
      <path d="M160 130 H235" className="d-line" />
      {clients.map((c, i) => (
        <g key={c}>
          <path d={`M385 130 C430 130 430 ${50 + i * 80} 475 ${50 + i * 80}`} className="d-dash" />
          <Box x={475} y={24 + i * 80} w={150} title={c} />
          <Node x={475} y={50 + i * 80} />
        </g>
      ))}
      <Box x={15} y={94} w={145} h={72} title="Design system" sub="canonical model" kind="core" />
      <Box x={235} y={94} w={150} h={72} title="MCP server" sub="read-only queries" kind="soft" />
      <Node x={160} y={130} /><Node x={235} y={130} /><Node x={385} y={130} />
    </Figure>
  );
}

const glyphs: Record<Glyph, { lines: string; nodes: [number, number][] }> = {
  generator: { lines: 'M22 8V36M8 22H36', nodes: [[22, 8], [22, 36], [8, 22], [36, 22], [22, 22]] },
  tokens: { lines: 'M8 10H22V34H36M22 22H36', nodes: [[8, 10], [36, 22], [36, 34]] },
  studio: { lines: 'M9 9H35V35H9Z', nodes: [[9, 9], [35, 9], [35, 35], [9, 35]] },
  spec: { lines: 'M9 10H35M9 22H35M9 34H35', nodes: [[9, 10], [9, 22], [9, 34]] },
  validation: { lines: 'M8 24L18 34L36 11', nodes: [[8, 24], [18, 34], [36, 11]] },
  docs: { lines: 'M11 8H26L34 16V36H11Z', nodes: [[26, 8], [34, 16]] },
  import: { lines: 'M8 8L22 22M36 8L22 22M22 22V36', nodes: [[8, 8], [36, 8], [22, 36], [22, 22]] },
  distribution: { lines: 'M22 8V22M22 22L8 36M22 22L36 36M22 22V36', nodes: [[22, 8], [8, 36], [22, 36], [36, 36]] },
};

export function CapabilityGlyph({ name }: { name: Glyph }) {
  const g = glyphs[name];
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
      <path d={g.lines} className="d-line" />
      {g.nodes.map(([x, y]) => <Node key={`${x}-${y}`} x={x} y={y} />)}
    </svg>
  );
}
