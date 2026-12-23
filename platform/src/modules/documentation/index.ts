/** Documentation Generator: Markdown derived from the specification, with hand-written notes kept separate. */
import type { Bundle, Component, TokenBinding } from '../specification/index.ts';
import { guidance } from './guidance.ts';

export { guidance, type Guidance, type Related } from './guidance.ts';

const cell = (text: unknown) => String(text ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
const table = (head: string[], rows: unknown[][]) => (rows.length ? [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- |').join('')}`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`), ''] : ['None.', '']);
const list = (items: string[]) => (items.length ? [...items.map((i) => `- ${cell(i)}`), ''] : ['None.', '']);

export const GENERATED_START = '<!-- lattice:generated -->';
export const MANUAL_START = '<!-- lattice:manual -->';

export function componentMarkdown(bundle: Bundle, component: Component): string {
  const tokenNames = new Map(bundle.tokenCollections.flatMap((c) => c.tokens.map((t) => [t.id, t.path.join('.')] as const)));
  const partNames = new Map(component.anatomy.map((p) => [p.id, p.name]));
  const bindings = (when: string, styles: TokenBinding[]) => styles.map((s) => [when, partNames.get(s.partId) ?? s.partId, s.property, tokenNames.get(s.tokenId) ?? s.tokenId]);
  const doc = component.documentation;
  const a11y = component.accessibility;
  const derived = guidance(bundle, component);
  const fromSpec = (items: string[]) => (items.length ? ['Worked out from the specification:', '', ...list(items)] : []);

  const lines = [
    GENERATED_START,
    `# ${component.name}`,
    '',
    component.description,
    '',
    `Version ${component.version} · ${component.status} · ${component.category}`,
    '',
    doc.summary,
    '',
    '## Overview', '', derived.overview, '',
    '## Usage', '', ...list(derived.usage),
    '## When to use', '', ...list(doc.whenToUse),
    '## When not to use', '', ...list(doc.whenNotToUse),
    '## Anatomy', '', ...table(['Part', 'Required', 'Description'], component.anatomy.map((p) => [p.name, p.required ? 'Yes' : 'No', p.description])),
    '## Properties', '', ...table(['Name', 'Type', 'Required', 'Default', 'Description'], component.properties.map((p) => [p.name, p.type === 'enum' ? p.allowedValues.map((v) => v.value).join(', ') : p.type, p.required ? 'Yes' : 'No', p.default === undefined ? '' : JSON.stringify(p.default), p.description])),
    '## Variants', '', ...table(['Variant', 'Property', 'Values'], component.variants.map((v) => [v.name, component.properties.find((p) => p.id === v.propertyId)?.name, v.options.map((o) => o.value).join(', ')])),
    '## Slots', '', ...table(['Name', 'Accepts', 'Required', 'Description'], component.slots.map((s) => [s.name, s.accepts.join(', '), s.required ? 'Yes' : 'No', s.description])),
    '## Events', '', ...table(['Name', 'Payload', 'Description'], component.events.map((e) => [e.name, e.payload.map((f) => `${f.name}: ${f.type}`).join(', '), e.description])),
    '## States', '', ...table(['State', 'Set by', 'Description'], component.states.map((s) => [s.name, s.trigger, s.description])),
    '## Tokens', '', ...table(['When', 'Part', 'CSS property', 'Token'], [
      ...bindings('Always', component.styles),
      ...component.variants.flatMap((v) => v.options.flatMap((o) => bindings(`${v.name}: ${o.value}`, o.styles))),
      ...component.states.flatMap((s) => bindings(s.name, s.styles)),
      ...component.responsive.flatMap((r) => bindings(r.maxWidth !== undefined ? `max-width ${r.maxWidth}px` : `min-width ${r.minWidth}px`, r.styles)),
    ]),
    '## Accessibility', '', `- Role: ${cell(a11y.role)}`, `- Name: ${cell(a11y.nameSource)}`, `- Focus: ${cell(a11y.focus)}`, '',
    ...table(['Keys', 'Action'], a11y.keyboard.map((k) => [k.keys.join(', '), k.action])),
    ...table(['Criterion', 'Requirement'], a11y.requirements.map((r) => [r.criterion, r.description])),
    '## Responsive behaviour', '', ...list(component.responsive.map((r) => `${r.maxWidth !== undefined ? `Up to ${r.maxWidth}px` : `From ${r.minWidth}px`}: ${r.description}`)),
    '## Do', '', ...list(doc.do), ...fromSpec(derived.do),
    "## Don't", '', ...list(doc.dont), ...fromSpec(derived.dont),
    '## Anti-patterns', '', ...list(doc.antiPatterns.map((a) => `${a.title}: ${a.problem} Instead: ${a.instead}`)),
    '## Dependencies', '', ...list(component.dependencies.map((d) => `${bundle.components.find((c) => c.id === d.componentId)?.name ?? d.componentId} ${d.range} (${d.kind})`)),
    '## Related components', '', ...list(derived.related.map((r) => `${r.name}: ${r.why}`)),
  ];
  if (doc.supplementary?.trim()) lines.push(MANUAL_START, '## Notes (written by hand)', '', doc.supplementary.trim(), '');
  return `${lines.join('\n').trimEnd()}\n`;
}
