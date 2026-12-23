import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../samples/demo.ts';
import { dtcg } from '../src/modules/export/index.ts';
import { adapters, analyse, commit, fetchFigma, figmaFileKey, type Draft, type SourceId } from '../src/modules/import/index.ts';
import { validateProject } from '../src/modules/validation/index.ts';
import { newProject } from '../src/modules/workspace/index.ts';

const file = (name: string) => ({ name, contents: readFileSync(`tests/fixtures/import/${name}`, 'utf8') });
const read = (source: SourceId, ...files: { name: string; contents: string }[]) => adapters.find((a) => a.id === source)!.read(files, '2026-12-23T00:00:00Z');
const empty = () => newProject('Target', { starter: false });
const commitAll = (draft: Draft, bundle = empty()) => {
  const result = commit(draft, bundle, {});
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};
const token = (bundle: ReturnType<typeof empty>, path: string) => bundle.tokenCollections.flatMap((c) => c.tokens).find((t) => t.path.join('.') === path)!;
const structural = (bundle: ReturnType<typeof empty>) => validateProject(bundle).issues.filter((i) => /^(schema|id|reference|token\.alias)/.test(i.code));

describe('DTCG', () => {
  const draft = read('dtcg', file('acme.light.tokens.json'), file('acme.dark.tokens.json'));
  it('merges theme files, keeps aliases and reports what it cannot read', () => {
    const analysis = analyse(draft, empty());
    expect(draft.tokens.map((t) => t.key)).toEqual(['color.palette.Blue', 'color.palette.white', 'color.brand', 'space.sm', 'broken']);
    expect(analysis.findings.unresolved.join()).toContain('color.nothing');
    expect(analysis.findings.naming.join()).toContain('color.palette.blue');
    expect(analysis.diagnostics.map((d) => d.message).join()).toContain('"gradient" is not supported');
  });
  it('preserves the relationship in both themes and leaves out the unresolved token', () => {
    const { bundle, notes } = commitAll(draft);
    const brand = token(bundle, 'color.brand');
    expect(brand.values).toEqual({ mod_light: { ref: token(bundle, 'color.palette.blue').id }, mod_dark: { ref: token(bundle, 'color.palette.white').id } });
    expect(token(bundle, 'space.sm').values.mod_spacing).toEqual({ value: 4, unit: 'px' });
    expect(token(bundle, 'broken')).toBeUndefined();
    expect(notes.join()).toContain('broken has no usable value');
    expect(structural(bundle)).toEqual([]);
  });
  it('round-trips what Lattice itself exports', () => {
    const demo = demoProject();
    const files = ['light', 'dark'].map((mode) => ({ name: `demo.${mode}.tokens.json`, contents: JSON.stringify(dtcg(demo, mode)) }));
    const again = read('dtcg', ...files);
    expect(again.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(again.tokens).toHaveLength(81);
    const { bundle } = commitAll(again);
    expect(token(bundle, 'color.action.primary').tier).toBe('semantic');
    expect(validateProject(bundle).valid).toBe(true);
  });
});

describe('CSS custom properties', () => {
  const draft = read('css', file('theme.css'));
  it('types values, keeps var() aliases and themes, and lists what it skipped', () => {
    expect(draft.tokens.map((t) => [t.path.join('.'), t.type])).toEqual([['color.blue', 'color'], ['color.primary', 'color'], ['color.primary-hover', 'color'], ['space.2', 'dimension'], ['radius.md', 'dimension'], ['shadow.raised', 'shadow'], ['motion.fast', 'duration'], ['font.sans', 'fontFamily']]);
    expect(draft.tokens[1]!.values).toMatchObject({ light: { ref: '--ds-color-blue' }, dark: { colorSpace: 'srgb' } });
    const messages = draft.diagnostics.map((d) => d.message).join();
    expect(messages).toContain('clamp(');
    expect(messages).toContain('".card"');
  });
  it('commits to the right foundations', () => {
    const { bundle } = commitAll(draft);
    expect(bundle.tokenCollections.map((c) => c.category).sort()).toEqual(['color', 'elevation', 'motion', 'radius', 'spacing', 'typography']);
    expect(token(bundle, 'color.primary').values.mod_light).toEqual({ ref: token(bundle, 'color.blue').id });
    expect(structural(bundle)).toEqual([]);
  });
});

describe('Storybook', () => {
  it('maps props, slots and events from the components manifest', () => {
    const draft = read('storybook', file('components.json'));
    const { component, unsupported } = draft.components[0]!;
    expect(component.properties.map((p) => [p.name, p.type])).toEqual([['variant', 'enum'], ['disabled', 'boolean']]);
    expect(component.slots.map((s) => s.name)).toEqual(['children']);
    expect(component.events.map((e) => e.name)).toEqual(['press']);
    expect(unsupported.join()).toContain('items: Item[]');
    expect(component.documentation.supplementary).toContain('<Button>Go</Button>');
    expect(analyse(draft, empty()).findings.accessibility).toHaveLength(1);
    expect(validateProject(commitAll(draft).bundle).valid).toBe(true);
  });
  it('takes names only from index.json and says so', () => {
    const draft = read('storybook', file('index.json'));
    expect(draft.components.map((c) => [c.component.name, c.component.category, c.component.properties.length])).toEqual([['Input', 'forms', 0]]);
    expect(draft.diagnostics[0]!.message).toContain('no properties');
  });
});

describe('TypeScript', () => {
  it('reads an interface without running it', () => {
    const draft = read('typescript', file('Field.tsx'));
    const { component, unsupported } = draft.components[0]!;
    expect(component.name).toBe('TextField');
    expect(component.description).toBe('A labelled text field.');
    expect(component.properties.map((p) => [p.name, p.type, p.required])).toEqual([['label', 'string', true], ['size', 'enum', false], ['invalid', 'boolean', false], ['maxLength', 'number', false]]);
    expect(component.properties[1]).toMatchObject({ default: 'md' });
    expect(component.states.map((s) => s.name)).toEqual(['invalid']);
    expect(component.slots.map((s) => s.name)).toEqual(['hint']);
    expect(component.events.map((e) => e.name)).toEqual(['change']);
    expect(unsupported.join()).toMatch(/options.*cannot be described/);
    expect(unsupported.join()).toContain('inherited from Base');
  });
  it('reports a file that is not TypeScript', () => {
    expect(read('typescript', { name: 'x.ts', contents: 'interface {' }).diagnostics[0]!.severity).toBe('error');
  });
});

describe('Figma', () => {
  const draft = read('figma', file('figma-file.json'), file('figma-variables.json'));
  it('reads variables with modes and aliases, and component sets with properties', () => {
    const { bundle } = commitAll(draft);
    expect(token(bundle, 'color.action').values.mod_dark).toEqual({ ref: token(bundle, 'color.blue').id });
    const button = bundle.components.find((c) => c.name === 'Button')!;
    expect(button.properties.map((p) => [p.name, p.type])).toEqual([['state', 'enum'], ['label', 'string'], ['showIcon', 'boolean']]);
    expect(button.slots.map((s) => s.name)).toEqual(['swap']);
    expect(button.dependencies.map((d) => d.componentId)).toEqual(['cmp_icon']);
    expect(button.description).toBe('Press to act.');
    expect(draft.diagnostics.map((d) => d.message).join()).toContain('BOOLEAN variables');
    expect(structural(bundle)).toEqual([]);
  });
  it('accepts a file link or key', () => {
    expect(figmaFileKey('https://www.figma.com/design/AbC123xyz9/Kit?node-id=1')).toBe('AbC123xyz9');
    expect(figmaFileKey('nope')).toBeUndefined();
  });
  const respond = (routes: Record<string, Response>) => (async (url: string | URL | Request) => routes[String(url).includes('variables') ? 'variables' : 'file']!) as typeof fetch;
  it('keeps components when the plan does not allow variables', async () => {
    const result = await fetchFigma('key', 'token', respond({ file: new Response('{}'), variables: new Response('', { status: 403 }) }));
    expect('files' in result && [result.files.length, result.diagnostics[0]!.message]).toEqual([1, expect.stringContaining('Enterprise')]);
  });
  it('explains rate limits and a blocked request', async () => {
    const limited = await fetchFigma('key', 'token', respond({ file: new Response('', { status: 429, headers: { 'Retry-After': '42' } }) }));
    expect('error' in limited && limited.error).toContain('42 seconds');
    const blocked = await fetchFigma('key', 'token', (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch);
    expect('error' in blocked && blocked.error).toContain('import them as files');
  });
});

describe('review and mapping', () => {
  const demo = demoProject();
  const lattice = () => read('lattice', { name: 'demo.json', contents: JSON.stringify(demo) });
  it('recognises what the project already has and changes nothing', () => {
    const analysis = analyse(lattice(), demo);
    expect(new Set([...analysis.tokens, ...analysis.components].map((i) => i.status))).toEqual(new Set(['identical']));
    expect(commitAll(lattice(), demo).bundle).toEqual(demo);
  });
  it('brings a whole system into an empty project with ids and relationships intact', () => {
    const { bundle, added } = commitAll(lattice());
    expect(added).toEqual({ tokens: 81, components: 11 });
    expect(bundle.components).toEqual(demo.components);
    expect(validateProject(bundle).valid).toBe(true);
  });
  it('lets the person rename, skip, map and replace', () => {
    const draft = read('css', file('theme.css'));
    const result = commit(draft, demo, { '--ds-color-blue': { action: 'use', target: 'tok_color-palette-indigo-600' }, '--ds-space-2': { action: 'skip' }, '--ds-radius-md': { action: 'add', name: 'radius.imported' } });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(token(result.value.bundle, 'color.primary').values.mod_light).toEqual({ ref: 'tok_color-palette-indigo-600' });
    expect(token(result.value.bundle, 'color.blue')).toBeUndefined();
    expect(token(result.value.bundle, 'radius.imported')).toBeDefined();
    const changed = structuredClone(demo);
    changed.components[0]!.description = 'Changed elsewhere.';
    const draft2 = read('lattice', { name: 'b.json', contents: JSON.stringify(changed) });
    expect(analyse(draft2, demo).components[0]!.status).toBe('conflict');
    expect(commitAll(draft2, demo).bundle.components[0]!.description).toBe('Triggers an action.');
    const replaced = commit(draft2, demo, { cmp_button: { action: 'replace' } });
    expect(replaced.ok && replaced.value.bundle.components[0]!.description).toBe('Changed elsewhere.');
  });
  it('commits nothing when the choices would break the project', () => {
    const result = commit(read('css', file('theme.css')), demo, { '--ds-space-2': { action: 'add', name: 'color.action.primary' } });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.message).toContain('Nothing was imported');
  });
  it('reads a project saved in the 1.0 format', () => {
    const draft = read('lattice', { name: 'acme-1.0.json', contents: readFileSync('tests/fixtures/acme-1.0.json', 'utf8') });
    expect(draft.diagnostics).toEqual([]);
    expect(validateProject(commitAll(draft).bundle).valid).toBe(true);
  });
  it('rejects invalid Lattice files with a location', () => {
    const draft = read('lattice', { name: 'bad.json', contents: '{"schemaVersion":"1.1.0","kind":"Component"}' });
    expect(draft.diagnostics[0]).toMatchObject({ severity: 'error', at: 'bad.json' });
  });
});
