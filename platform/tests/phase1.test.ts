import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import { demoProject } from '../samples/demo.ts';
import { componentMarkdown, MANUAL_START } from '../src/modules/documentation/index.ts';
import { css, dtcg, exportComponent, exportProject, propsSchema, typescriptTypes } from '../src/modules/export/index.ts';
import { addComponent, openProject, openValue, readComponent, readDocument } from '../src/modules/import/index.ts';
import { buildPreview, type PreviewNode } from '../src/modules/preview/index.ts';
import { addToken, removeToken, tokenUses, updateToken } from '../src/modules/foundations/index.ts';
import { addBlank, addFromTemplate, duplicateComponent, removeComponent, removePart, removeProperty, removeSlot, removeState, renameProperty, setAllowedValues, setPropertyType, templates, usedBy } from '../src/modules/studio/index.ts';
import { validateDocument, validateProject } from '../src/modules/validation/index.ts';
import { copyProject, indexedDbRepository, newProject } from '../src/modules/workspace/index.ts';

const demo = demoProject();
const component = (name: string) => demo.components.find((c) => c.name === name)!;
const find = (node: PreviewNode, part: string): PreviewNode | undefined => (node.part === part ? node : node.children.map((c) => find(c, part)).find(Boolean));
const docs = componentMarkdown;

describe('templates and demo', () => {
  it('covers the eleven required templates and every component category', () => {
    expect(templates.map((t) => t.name)).toEqual(['Button', 'IconButton', 'TextInput', 'Checkbox', 'Radio', 'Select', 'Badge', 'Alert', 'Card', 'Dialog', 'Tabs']);
    expect(new Set(demo.components.map((c) => c.category)).size).toBe(7);
  });
  it('is valid with no errors or warnings, and matches the committed file', () => {
    expect(validateProject(demo)).toEqual({ valid: true, issues: [] });
    expect(`${JSON.stringify(demo, null, 2)}\n`).toBe(readFileSync('samples/demo.lattice.json', 'utf8'));
  });
  it.each(templates.map((t) => t.id))('adds %s to an empty project, bringing the tokens it needs', (id) => {
    const { bundle } = addFromTemplate(newProject('Empty', { starter: false }), id);
    expect(validateProject(bundle)).toEqual({ valid: true, issues: [] });
  });
  it('can add a template twice, duplicate it and add a blank component', () => {
    let bundle = addFromTemplate(addFromTemplate(newProject('Two', { starter: true }), 'button').bundle, 'button').bundle;
    bundle = duplicateComponent(bundle, 'cmp_button')!.bundle;
    bundle = addBlank(bundle, 'date picker', 'forms').bundle;
    expect(bundle.components.map((c) => c.name)).toEqual(['Button', 'Button2', 'ButtonCopy', 'DatePicker']);
    expect(validateProject(bundle)).toEqual({ valid: true, issues: [] });
  });
  it('knows what depends on a component before it is removed', () => {
    expect(usedBy(demo, 'cmp_button').map((c) => c.name)).toEqual(['Card', 'Dialog']);
    expect(removeComponent(demo, 'cmp_badge').designSystems[0]!.componentIds).not.toContain('cmp_badge');
    expect(validateProject(removeComponent(demo, 'cmp_button')).valid).toBe(false);
  });
});

describe('preview', () => {
  const button = (extra = {}) => buildPreview({ bundle: demo, componentId: 'cmp_button', ...extra })!.root;
  it('applies variants, sizes, content and mode from the specification', () => {
    expect(button().style).toMatchObject({ 'background-color': '#4152d9', 'min-height': '40px' });
    expect(button({ props: { variant: 'secondary', size: 'lg' } }).style).toMatchObject({ 'background-color': '#ffffff', 'min-height': '48px', 'border-style': 'solid' });
    expect(button({ mode: 'dark' }).style['background-color']).toBe('#8b98f8');
    expect(find(button({ slots: { label: 'Send' } }), 'label')!.text).toBe('Send');
    expect(find(button(), 'leadingIcon')).toBeUndefined();
  });
  it('applies forced and property-driven states', () => {
    expect(button({ state: 'hover' }).style['background-color']).toBe('#4152d9');
    expect(button({ state: 'focus-visible' }).style).toMatchObject({ 'outline-width': '2px', 'outline-style': 'solid' });
    expect(button({ props: { disabled: true } }).style.opacity).toBe('0.55');
  });
  it('shows list items with the selected state, and real nested components', () => {
    const tabs = buildPreview({ bundle: demo, componentId: 'cmp_tabs', props: { selected: 'Activity' } })!.root;
    const items = find(tabs, 'tab')!.children;
    expect(items.map((i) => [i.text, i.selected])).toEqual([['Overview', false], ['Activity', true], ['Settings', false]]);
    expect(items[1]!.style['background-color']).toBe('#4152d9');
    const card = buildPreview({ bundle: demo, componentId: 'cmp_card', slots: { actions: 'Open, Share' } })!.root;
    expect(find(card, 'actions')!.children.map((c) => find(c, 'label')!.text)).toEqual(['Open', 'Share']);
  });
  it('says what it cannot show', () => {
    const broken = structuredClone(demo);
    broken.components[0]!.styles[0]!.tokenId = 'tok_nope';
    expect(buildPreview({ bundle: broken, componentId: 'cmp_button' })!.notes).toHaveLength(1);
  });
});

describe('outputs', () => {
  it('derives a JSON Schema and TypeScript from the properties', () => {
    const schema = propsSchema(component('TextInput'));
    expect(schema.required).toEqual(['label']);
    expect(schema.properties.type).toMatchObject({ enum: ['text', 'email', 'password', 'search'], default: 'text' });
    const types = typescriptTypes(component('Button'));
    expect(types).toContain('variant?: "primary" | "secondary" | "ghost";');
    expect(types).toContain('onPress?: () => void;');
    expect(types).toContain('label: string;');
  });
  it('keeps hand-written notes apart from generated documentation', () => {
    const card = structuredClone(component('Card'));
    expect(componentMarkdown(demo, card)).not.toContain(MANUAL_START);
    card.documentation.supplementary = 'Ask design before adding a third action.';
    const text = componentMarkdown(demo, card);
    expect(text.indexOf(MANUAL_START)).toBeGreaterThan(text.indexOf('## Dependencies'));
    expect(text).toContain('Ask design before adding a third action.');
  });
  it('writes DTCG with aliases as references and ids preserved', () => {
    const dark = dtcg(demo, 'dark') as any;
    expect(dark.color.action.primary).toMatchObject({ $type: 'color', $value: '{color.palette.indigo-400}', $extensions: { 'com.lattice': { id: 'tok_color-action-primary', tier: 'semantic' } } });
    expect(dark.space['1'].$value).toEqual({ value: 4, unit: 'px' });
  });
  it('writes CSS variables with a dark override', () => {
    const result = css(demo);
    expect(result.ok && result.value).toContain('--md-color-action-primary: var(--md-color-palette-indigo-600);');
    expect(result.ok && result.value.split('[data-theme="dark"]')[1]).toContain('--md-color-action-primary: var(--md-color-palette-indigo-400);');
  });
  it.each(['project', 'dtcg', 'css', 'docs', 'schemas', 'types'] as const)('exports %s', (format) => {
    const result = exportProject(demo, format, docs);
    expect(result.ok && result.value.length).toBeGreaterThan(0);
  });
  it('refuses to export a project with errors, but still exports unaffected components', () => {
    const broken = structuredClone(demo);
    broken.components.find((c) => c.name === 'Badge')!.styles[0]!.tokenId = 'tok_nope';
    expect(exportProject(broken, 'css', docs).ok).toBe(false);
    expect(exportComponent(broken, 'cmp_badge', 'json', docs).ok).toBe(false);
    expect(exportComponent(broken, 'cmp_button', 'json', docs).ok).toBe(true);
  });
});

describe('import', () => {
  it('round-trips the demo through JSON and YAML without changing ids', async () => {
    for (const [name, text] of [['a.json', JSON.stringify(demo)], ['a.yaml', stringify(demo, { aliasDuplicateObjects: false })]] as const) {
      const read = await readDocument(text, name);
      expect(read.ok).toBe(true);
      const opened = read.ok ? openValue(read.value) : read;
      expect(opened.ok && opened.value.bundle).toEqual(demo);
    }
  });
  it('rejects bad YAML and unsafe keys with a clear message', async () => {
    const bad = await readDocument('a: [', 'a.yml');
    expect(!bad.ok && bad.error.code).toBe('parse.invalid-yaml');
    const unsafe = await readDocument('constructor: 1', 'a.yaml');
    expect(!unsafe.ok && unsafe.error.code).toBe('parse.forbidden-key');
  });
  it('adds an exported component to another project only when everything resolves', () => {
    const file = exportComponent(demo, 'cmp_badge', 'json', docs);
    const read = file.ok ? readComponent(JSON.parse(file.value.contents)) : file;
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(addComponent(newProject('Bare', { starter: false }), read.value).ok).toBe(false);
    expect(addComponent(newProject('Ready', { starter: true }), read.value).ok).toBe(true);
    expect(addComponent(demo, read.value).ok).toBe(false);
  });
  it('upgrades a 1.0 project file', () => {
    const opened = openProject(readFileSync('tests/fixtures/acme-1.0.json', 'utf8'));
    expect(opened.ok && opened.value.report).toMatchObject({ valid: true });
    expect(opened.ok && opened.value.bundle!.schemaVersion).toBe('1.2.0');
    expect(opened.ok && opened.value.bundle!.tokenCollections[0]!.tokens.find((t) => t.id === 'tok_surface')!.tier).toBe('semantic');
  });
  it('refuses a component from a newer format', () => {
    expect(readComponent({ ...component('Badge'), schemaVersion: '9.0.0' }).ok).toBe(false);
    expect(validateDocument(component('Badge'), 'Component').valid).toBe(true);
  });
});

describe('token rules', () => {
  it('warns about naming and tier problems', () => {
    const bundle = structuredClone(demo);
    const tokens = bundle.tokenCollections[0]!.tokens;
    tokens[0]!.path = ['color', 'palette', 'Pure White'];
    tokens.find((t) => t.id === 'tok_color-text-default')!.values.mod_light = { colorSpace: 'srgb', components: [0, 0, 0] };
    const codes = validateProject(bundle).issues.map((i) => i.code);
    expect(codes).toContain('token.naming');
    expect(codes).toContain('token.tier');
  });
});

describe('local persistence', () => {
  const repository = () => indexedDbRepository(new IDBFactory());
  it('creates, saves, lists and removes isolated projects', async () => {
    const repo = repository();
    const first = newProject('First', { starter: true });
    const second = copyProject(first, 'Second');
    expect((await repo.create(first)).ok).toBe(true);
    expect((await repo.create(second)).ok).toBe(true);
    expect((await repo.create(first)).ok).toBe(false);
    const changed = addFromTemplate(first, 'button').bundle;
    const saved = await repo.save(changed, 1);
    expect(saved.ok && saved.value.revision).toBe(2);
    const loaded = await repo.load(first.workspace.id);
    expect(loaded.ok && loaded.value.components).toHaveLength(1);
    const other = await repo.load(second.workspace.id);
    expect(other.ok && other.value.components).toHaveLength(0);
    await repo.remove(first.workspace.id);
    const list = await repo.list();
    expect(list.ok && list.value.map((p) => p.name)).toEqual(['Second']);
  });
  it('never overwrites newer work from another tab', async () => {
    const repo = repository();
    const project = newProject('Shared', { starter: false });
    await repo.create(project);
    await repo.save({ ...project, workspace: { ...project.workspace, name: 'From tab A' } }, 1);
    const stale = await repo.save({ ...project, workspace: { ...project.workspace, name: 'From tab B' } }, 1);
    expect(!stale.ok && stale.error.code).toBe('storage.conflict');
    const loaded = await repo.load(project.workspace.id);
    expect(loaded.ok && loaded.value.workspace.name).toBe('From tab A');
  });
  it('migrates a stored 1.0 project and keeps the original', async () => {
    const factory = new IDBFactory();
    const repo = indexedDbRepository(factory, 'old');
    const old = JSON.parse(readFileSync('tests/fixtures/acme-1.0.json', 'utf8'));
    await repo.create(old);
    const loaded = await repo.load('wsp_acme');
    expect(loaded.ok && loaded.value.schemaVersion).toBe('1.2.0');
    const db = await new Promise<IDBDatabase>((resolve) => (factory.open('old').onsuccess = (e) => resolve((e.target as IDBOpenDBRequest).result)));
    const backups = await new Promise<any[]>((resolve) => (db.transaction('backups').objectStore('backups').getAll().onsuccess = (e) => resolve((e.target as IDBRequest).result)));
    expect(backups.map((b) => b.bundle.schemaVersion)).toEqual(['1.0.0']);
  });
});

describe('edits keep references intact', () => {
  const button = () => structuredClone(component('Button'));
  const swap = (next: ReturnType<typeof button>) => ({ ...demo, components: demo.components.map((c) => (c.id === next.id ? next : c)) });
  const prop = (name: string) => component('Button').properties.find((p) => p.name === name)!.id;
  it.each([
    ['removing a part', () => removePart(button(), 'part_button-label')],
    ['removing a property that drives variants', () => removeProperty(button(), prop('variant'))],
    ['removing a property that drives a state', () => removeProperty(button(), prop('loading'))],
    ['removing a state', () => removeState(button(), 'state_button-disabled')],
    ['removing a slot', () => removeSlot(button(), 'slot_button-leading-icon')],
    ['renaming a property', () => renameProperty(button(), prop('size'), 'scale')],
    ['narrowing allowed values', () => setAllowedValues(button(), prop('variant'), ['primary', 'quiet'])],
    ['changing a property type', () => setPropertyType(button(), prop('variant'), 'string')],
  ])('%s', (_, change) => {
    expect(validateProject(swap(change())).issues.filter((i) => i.severity === 'error')).toEqual([]);
  });
  it('adds, renames and removes tokens, and reports where one is used', () => {
    const added = addToken(demo, 'color', 'color');
    expect(validateProject(added.bundle).valid).toBe(true);
    expect(tokenUses(added.bundle, added.id)).toEqual([]);
    expect(removeToken(added.bundle, added.id).tokenCollections).toEqual(demo.tokenCollections);
    expect(tokenUses(demo, 'tok_color-action-primary')).toContain('Button');
    const renamed = updateToken(demo, 'tok_color-action-primary', (t) => (t.path = ['color', 'brand']));
    expect(validateProject(renamed).valid).toBe(true);
  });
});
