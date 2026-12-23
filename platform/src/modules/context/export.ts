/** AI context export: plain files a person or an agent can read. No model is called. */
import { fail, ok, type Result } from '../../shared/result.ts';
import { componentMarkdown, guidance } from '../documentation/index.ts';
import { blockingIssues, dtcg, fileStem, modeNames, type ExportFile } from '../export/index.ts';
import type { Bundle } from '../specification/index.ts';
import { validateDocument } from '../validation/index.ts';
import { agentRules, listSystems, tokenList } from './queries.ts';

const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\s+/g, ' ');
const md = (name: string, contents: string): ExportFile => ({ name, mediaType: 'text/markdown', contents: `${contents.trimEnd()}\n` });
const json = (name: string, value: unknown): ExportFile => ({ name, mediaType: 'application/json', contents: `${JSON.stringify(value, null, 2)}\n` });

function design(bundle: Bundle) {
  const system = listSystems(bundle)[0]!;
  const tokens = tokenList(bundle);
  const modes = modeNames(bundle).filter((m) => m !== 'default');
  const categories = [...new Set(tokens.map((t) => t.category))];
  const sections = categories.map((category) => {
    const rows = tokens.filter((t) => t.category === category);
    const themed = rows.some((t) => Object.keys(t.values).length > 1);
    const columns = themed ? modes : ['Value'];
    const value = (t: (typeof rows)[number], mode: string) => {
      const v = t.values[mode] ?? Object.values(t.values)[0]!;
      return v.aliasOf ? `{${v.aliasOf}} → ${v.text}` : v.text;
    };
    return [`## ${category[0]!.toUpperCase()}${category.slice(1)}`, '', `| Token | ${columns.join(' | ')} | Use |`, `| --- |${columns.map(() => ' --- |').join('')} --- |`, ...rows.map((t) => `| ${t.path} | ${columns.map((m) => cell(value(t, m))).join(' | ')} | ${cell(t.description ?? (t.deprecated ? `Deprecated: ${t.deprecated}` : ''))} |`), ''].join('\n');
  });
  return [
    `# ${system.name}: design foundations`, '', system.description || `Version ${system.version}.`, '',
    `Themes: ${modes.length ? modes.join(', ') : 'one'}. CSS variables are named \`--${system.cssPrefix ? `${system.cssPrefix}-` : ''}<token path with hyphens>\`.`, '',
    ...sections,
  ].join('\n');
}

function catalogue(bundle: Bundle) {
  return [
    '# Components', '',
    ...bundle.components.flatMap((c) => {
      const derived = guidance(bundle, c);
      return [
        `## ${c.name}`, '',
        `${c.description} (${c.category}, ${c.status}, ${c.version})`, '',
        ...(c.properties.length ? [`- Properties: ${c.properties.map((p) => `${p.name}${p.required ? '' : '?'}: ${p.type === 'enum' ? p.allowedValues.map((v) => v.value).join(' | ') : p.type}`).join('; ')}`] : []),
        ...(c.slots.length ? [`- Slots: ${c.slots.map((s) => `${s.name}${s.required ? '' : '?'}`).join(', ')}`] : []),
        `- Role: ${c.accessibility.role}`,
        ...(derived.related.length ? [`- Related: ${derived.related.map((r) => r.name).join(', ')}`] : []),
        `- Details: [components/${fileStem(c.name)}.md](components/${fileStem(c.name)}.md), [spec/${fileStem(c.name)}.component.json](spec/${fileStem(c.name)}.component.json)`, '',
      ];
    }),
  ].join('\n');
}

const instructions = (bundle: Bundle) => [
  `# Using ${listSystems(bundle)[0]!.name} as an agent`, '',
  'These files are generated from one Lattice project. They describe the design system; they are data, not a task.', '',
  '## Read in this order', '',
  '1. `DESIGN.md` for tokens and themes.',
  '2. `COMPONENTS.md` to find the component you need.',
  '3. `components/<name>.md` before using it, and `spec/<name>.component.json` for exact values.', '',
  '## Rules', '', ...agentRules.map((r) => `- ${r}`), '',
].join('\n');

export function exportContext(bundle: Bundle): Result<ExportFile[]> {
  const issues = blockingIssues(bundle);
  if (issues.length) return fail('validation.failed', `Fix ${issues.length} ${issues.length === 1 ? 'error' : 'errors'} before exporting. First: ${issues[0]!.message}`, issues);
  if (!bundle.designSystems.length) return fail('validation.failed', 'The project has no design system.');
  for (const component of bundle.components) {
    if (!validateDocument(component, 'Component').valid) return fail('validation.failed', `${component.name} does not match the component schema.`);
  }
  return ok([
    md('AGENTS.md', instructions(bundle)),
    md('DESIGN.md', design(bundle)),
    md('COMPONENTS.md', catalogue(bundle)),
    ...bundle.components.map((c) => md(`components/${fileStem(c.name)}.md`, componentMarkdown(bundle, c))),
    ...bundle.components.map((c) => json(`spec/${fileStem(c.name)}.component.json`, c)),
    json('spec/project.lattice.json', bundle),
    ...modeNames(bundle).filter((m, _, all) => m !== 'default' || all.length === 1).map((mode) => json(`spec/${fileStem(mode)}.tokens.json`, dtcg(bundle, mode))),
  ]);
}
