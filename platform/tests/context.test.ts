import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demoProject } from '../samples/demo.ts';
import { createServer } from '../src/mcp/server.ts';
import { exportContext } from '../src/modules/context/index.ts';
import { componentMarkdown, guidance } from '../src/modules/documentation/index.ts';
import { adapters, analyse } from '../src/modules/import/index.ts';
import { validateDocument } from '../src/modules/validation/index.ts';

const demo = demoProject();
const component = (name: string) => demo.components.find((c) => c.name === name)!;

describe('documentation intelligence', () => {
  it('derives guidance from the specification and finds related components', () => {
    const button = guidance(demo, component('Button'));
    expect(button.usage).toContain('Always provide `label`.');
    expect(button.dont.join()).toContain('Do not rely on `press` while the component is disabled and loading');
    expect(button.related.map((r) => r.name)).toContain('IconButton');
    const markdown = componentMarkdown(demo, component('Button'));
    for (const heading of ['Overview', 'Usage', 'Anatomy', 'Properties', 'Variants', 'Accessibility', 'Do', "Don't", 'Related components']) expect(markdown).toContain(`## ${heading}\n`);
    expect(markdown).toContain('Do not place two primary buttons in one group.');
    expect(markdown).toContain('Worked out from the specification:');
  });
});

describe('AI context export', () => {
  const result = exportContext(demo);
  const files = new Map(result.ok ? result.value.map((f) => [f.name, f.contents]) : []);
  it('writes the documents, the specifications and the agent instructions', () => {
    expect([...files.keys()]).toEqual(expect.arrayContaining(['AGENTS.md', 'DESIGN.md', 'COMPONENTS.md', 'components/button.md', 'spec/button.component.json', 'spec/project.lattice.json', 'spec/dark.tokens.json']));
    expect(files.get('DESIGN.md')).toContain('| color.action.primary |');
    expect(files.get('COMPONENTS.md')).toContain('## TextInput');
  });
  it('produces JSON that passes schema validation and imports again', () => {
    for (const c of demo.components) expect(validateDocument(JSON.parse(files.get(`spec/${c.name.replace(/([a-z])([A-Z])/g, '$1$2').toLowerCase()}.component.json`)!), 'Component').valid).toBe(true);
    expect(validateDocument(JSON.parse(files.get('spec/project.lattice.json')!), 'Bundle').valid).toBe(true);
    const draft = adapters.find((a) => a.id === 'dtcg')!.read([{ name: 'light.tokens.json', contents: files.get('spec/light.tokens.json')! }], '');
    expect(analyse(draft, demo).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
  it('refuses a project with errors', () => {
    const broken = structuredClone(demo);
    broken.components[0]!.styles.push({ partId: 'part_button-label', property: 'color', tokenId: 'tok_missing' });
    expect(exportContext(broken).ok).toBe(false);
  });
});

describe('MCP server', () => {
  const folder = mkdtempSync(join(tmpdir(), 'lattice-mcp-'));
  const path = join(folder, 'demo.lattice.json');
  const client = new Client({ name: 'test', version: '1.0.0' });
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    return { error: result.isError === true, data: JSON.parse((result.content as { text: string }[])[0]!.text) };
  };

  beforeAll(async () => {
    writeFileSync(path, JSON.stringify(demo));
    const [a, b] = InMemoryTransport.createLinkedPair();
    await createServer([folder]).connect(b);
    await client.connect(a);
  });
  afterAll(async () => {
    await client.close();
    rmSync(folder, { recursive: true, force: true });
  });

  it('exposes exactly the nine read-only tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(['list_design_systems', 'get_design_tokens', 'search_components', 'get_component', 'get_component_schema', 'get_usage_guidelines', 'get_component_examples', 'get_component_dependencies', 'get_design_system_context']);
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
  });
  it('answers with the canonical data', async () => {
    expect((await call('list_design_systems')).data.designSystems[0]).toMatchObject({ name: 'Meridian UI', components: 11, tokens: 81 });
    expect((await call('get_component', { component: 'button' })).data).toEqual(component('Button'));
    const colours = (await call('get_design_tokens', { category: 'color', query: 'action.primary' })).data;
    expect(colours[0].values.light.aliasOf).toBeDefined();
    expect((await call('search_components', { query: 'view' })).data.map((c: { name: string }) => c.name)).toContain('Tabs');
    expect((await call('get_component_schema', { component: 'Button' })).data.properties.properties.variant.enum).toEqual(['primary', 'secondary', 'ghost']);
    expect((await call('get_usage_guidelines', { component: 'Button' })).data.authored.summary).toBe(component('Button').documentation.summary);
    expect((await call('get_component_examples', { component: 'Button' })).data.code.map((c: { framework: string }) => c.framework)).toEqual(['react', 'vue']);
    expect((await call('get_component_dependencies', { component: 'Button' })).data.tokens.length).toBeGreaterThan(5);
    expect((await call('get_design_system_context')).data.themes).toContain('dark');
  });
  it('explains what is wrong', async () => {
    const missing = await call('get_component', { component: 'Nope' });
    expect(missing).toMatchObject({ error: true, data: { error: expect.stringContaining('search_components') } });
    writeFileSync(join(folder, 'bad.lattice.json'), '{');
    expect((await call('list_design_systems')).data.errors[0]).toContain('bad.lattice.json');
    writeFileSync(join(folder, 'second.lattice.json'), JSON.stringify({ ...demo, designSystems: [{ ...demo.designSystems[0]!, id: 'dsy_other', name: 'Other' }] }));
    expect((await call('get_design_system_context')).data.error).toContain('Several design systems');
    expect((await call('get_component', { design_system: 'Other', component: 'Button' })).error).toBe(false);
  });
  it('works as a separate process over stdio', async () => {
    const other = new Client({ name: 'stdio-test', version: '1.0.0' });
    await other.connect(new StdioClientTransport({ command: process.execPath, args: [resolve('src/mcp/main.ts'), resolve('samples/demo.lattice.json')], stderr: 'ignore' }));
    expect((await other.listTools()).tools).toHaveLength(9);
    await other.close();
  }, 30_000);
});
