import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createApp, type AuditEntry } from '../src/server/app.ts';
import { readConfig, type Config, type TokenGrant } from '../src/server/config.ts';
import { nodeServer } from '../src/server/node.ts';
import { newRegistry } from '../src/modules/registry/index.ts';
import { demo, edited, release, twoReleases } from './distribution.fixtures.ts';

const sha = (t: string) => `sha256:${createHash('sha256').update(t).digest('hex')}`;
const grant = (id: string, extra: Partial<TokenGrant> = {}): TokenGrant => ({ id, hash: sha(id), workspaces: [demo.workspace.id], scopes: ['mcp', 'docs', 'packages'], ...extra });

let folder: string;
let config: Config;
let mine: string;
let theirs: string;
const audit: AuditEntry[] = [];
const app = (extra: Partial<Config> = {}, now?: () => number) => createApp({ ...config, ...extra }, { audit: (e) => audit.push(e), ...(now && { now }) });

beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'lattice-server-'));
  const { registry } = await twoReleases();
  const other = await release(newRegistry('Secret', 'wsp_other'), edited(demo, (b) => {
    b.workspace.id = 'wsp_other' as never;

    b.components[0]!.description = 'CONFIDENTIAL';
  }), '1.0.0');
  mine = registry.id;
  theirs = other.registry.id;
  writeFileSync(join(folder, 'acme.registry.json'), JSON.stringify(registry));
  writeFileSync(join(folder, 'secret.registry.json'), JSON.stringify(other.registry));
  writeFileSync(join(folder, 'broken.registry.json'), '{');
  config = { registries: folder, requestsPerMinute: 1000, allowedOrigins: [], publicDocs: false, tokens: [grant('reader'), grant('docs-only', { scopes: ['docs'] }), grant('old', { expiresAt: '2020-01-01' }), grant('them', { workspaces: ['wsp_other'] })] };
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const request = (handle: ReturnType<typeof app>, path: string, token?: string, init: RequestInit = {}) => handle(new Request(`http://lattice.test${path}`, { ...init, headers: { ...(token && { authorization: `Bearer ${token}` }), ...init.headers } }), '10.0.0.1');
const rpc = (handle: ReturnType<typeof app>, token: string | undefined, body: unknown) => request(handle, '/mcp', token, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' } });
const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' };

describe('access control', () => {
  it('requires a valid, unexpired token everywhere except health', async () => {
    const handle = app();
    expect((await request(handle, '/health')).status).toBe(200);
    for (const path of [`/docs/${mine}/latest/index.html`, `/packages/${mine}/latest/tokens.zip`]) {
      expect((await request(handle, path)).status).toBe(401);
      expect((await request(handle, path, 'wrong')).status).toBe(401);
      expect((await request(handle, path, 'old')).status).toBe(401);
    }
    expect((await rpc(handle, undefined, list)).status).toBe(401);
  });

  it('gives a token only its own workspace, and hides the rest', async () => {
    const handle = app();
    expect((await request(handle, `/docs/${mine}/latest/index.html`, 'reader')).status).toBe(200);
    expect((await request(handle, `/docs/${theirs}/latest/index.html`, 'reader')).status).toBe(404);
    expect((await request(handle, `/packages/${theirs}/latest/tokens.zip`, 'reader')).status).toBe(404);
    expect((await request(app({ tokens: [grant('narrow', { registries: ['reg_none'] })] }), `/docs/${mine}/`, 'narrow')).status).toBe(404);
  });

  it('enforces scopes and accepts the token as a browser password', async () => {
    const handle = app();
    expect((await rpc(handle, 'docs-only', list)).status).toBe(403);
    expect((await request(handle, `/packages/${mine}/latest/tokens.zip`, 'docs-only')).status).toBe(403);
    const basic = `Basic ${Buffer.from('anyone:docs-only').toString('base64')}`;
    expect((await request(handle, `/docs/${mine}/latest/index.html`, undefined, { headers: { authorization: basic } })).status).toBe(200);
  });

  it('is read-only and refuses other origins and path tricks', async () => {
    const handle = app();
    expect((await request(handle, `/docs/${mine}/latest/index.html`, 'reader', { method: 'DELETE' })).status).toBe(405);
    expect((await request(handle, `/packages/${mine}/latest/tokens.zip`, 'reader', { method: 'PUT' })).status).toBe(405);
    expect((await request(handle, '/health', undefined, { headers: { origin: 'https://evil.example' } })).status).toBe(403);
    for (const path of ['..%2F..%2Fsecret.registry.json', '%2e%2e/%2e%2e/etc/passwd', '%']) expect((await request(handle, `/docs/${mine}/${path}`, 'reader')).status).toBe(404);
  });

  it('serves public documentation without a token only when both switches are on', async () => {
    const { registry } = await twoReleases('public');
    const open = mkdtempSync(join(tmpdir(), 'lattice-public-'));
    writeFileSync(join(open, 'p.registry.json'), JSON.stringify(registry));
    const at = `/docs/${registry.id}/latest/index.html`;
    expect((await request(app({ registries: open }), at)).status).toBe(401);
    expect((await request(app({ registries: open, publicDocs: true }), at)).status).toBe(200);
    expect((await request(app({ publicDocs: true }), at)).status).toBe(401);
    expect((await request(app({ registries: open, publicDocs: true }), `/packages/${registry.id}/latest/tokens.zip`)).status).toBe(401);
    rmSync(open, { recursive: true, force: true });
  });

  it('limits request rates, batches and failed sign-ins, and recovers', async () => {
    let time = 0;
    const handle = app({ requestsPerMinute: 2 }, () => time);
    expect((await request(handle, `/docs/${mine}/`, 'reader')).status).toBe(200);
    expect((await request(handle, `/docs/${mine}/`, 'reader')).status).toBe(200);
    const limited = await request(handle, `/docs/${mine}/`, 'reader');
    expect([limited.status, limited.headers.get('retry-after')]).toEqual([429, '60']);
    time = 61_000;
    expect((await request(handle, `/docs/${mine}/`, 'reader')).status).toBe(200);
    expect((await rpc(handle, 'reader', Array.from({ length: 5 }, () => list))).status).toBe(429);
    const guesses = app();
    for (let i = 0; i < 10; i++) await request(guesses, `/docs/${mine}/`, `guess${i}`);
    expect((await request(guesses, `/docs/${mine}/`, 'guess')).status).toBe(429);
  });

  it('audits who asked for what, without tokens or content', async () => {
    audit.length = 0;
    const handle = app();
    await rpc(handle, 'reader', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_component', arguments: { component: 'Button', version: '1.0.0' } } });
    await request(handle, `/docs/${theirs}/`, 'wrong-secret-value');
    expect(audit[0]).toMatchObject({ token: 'reader', rpc: 'tools/call', tool: 'get_component', release: '1.0.0', status: 200 });
    expect(audit[1]).toMatchObject({ status: 401 });
    expect(JSON.stringify(audit)).not.toMatch(/wrong-secret-value|Bearer|onClick|CONFIDENTIAL/);
  });

  it('rejects unsafe configuration', () => {
    const read = (c: unknown) => () => readConfig(JSON.stringify(c));
    expect(read({})).toThrow('registries');
    expect(read({ registries: '.', tokens: [{ id: 'a', hash: 'plaintext', workspaces: ['w'], scopes: ['mcp'] }] })).toThrow('hash');
    expect(read({ registries: '.', tokens: [grant('a', { workspaces: [] })] })).toThrow('workspace');
    expect(read({ registries: '.', tokens: [grant('a', { scopes: ['write' as never] })] })).toThrow('scopes');
    expect(readConfig(JSON.stringify({ registries: '.', tokens: [] }))).toMatchObject({ publicDocs: false, requestsPerMinute: 120 });
  });
});

describe('hosted MCP over HTTP', () => {
  it('serves a real client, version-pinned and isolated', async () => {
    const server = nodeServer(app());
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as { port: number };
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), { requestInit: { headers: { authorization: 'Bearer reader' } } }));
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const result = await client.callTool({ name, arguments: args });
      return { error: result.isError, text: (result.content as { text: string }[])[0]!.text };
    };
    const tools = (await client.listTools()).tools;
    expect(tools.map((t) => t.name)).toEqual(expect.arrayContaining(['get_component', 'list_versions', 'compare_versions', 'resolve_reference']));
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
    const systems = (await call('list_design_systems')).text;
    expect(systems).toContain(mine);
    expect(systems).not.toContain(theirs);
    const count = async (version?: string) => JSON.parse((await call('get_component', { component: 'Button', ...(version && { version }) })).text) as { release: string; data: unknown };
    expect((await count('1.0.0')).release).toBe('1.0.0');
    expect((await count()).release).toBe('2.0.0');
    expect((await call('compare_versions', { from: '1.0.0', to: '2.0.0' })).text).toContain('Event \\"press\\" removed.');
    expect((await call('get_component', { component: 'Button', version: '7.0.0' })).error).toBe(true);
    for (const attempt of [await call('get_component', { design_system: theirs, component: 'Button' }), await call('resolve_reference', { reference: `lattice:${theirs}/Button` }), await call('list_versions', { design_system: 'Secret' })]) {
      expect(attempt.error).toBe(true);
      expect(attempt.text).not.toContain('CONFIDENTIAL');
    }
    await client.close();
    server.close();
  });
});
