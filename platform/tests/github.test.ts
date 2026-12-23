import { describe, expect, it } from 'vitest';
import { createGitHub, repositoryName, safeDirectory } from '../src/modules/github/index.ts';
import { gitBlobSha } from '../src/modules/registry/index.ts';
import { twoReleases } from './distribution.fixtures.ts';

const file = (name: string, contents: string) => ({ name, mediaType: 'text/plain', contents });

/** A repository in memory that answers the few calls the client makes. */
async function fake(existing: Record<string, string>, options: { push?: boolean; moved?: boolean; tagExists?: boolean } = {}) {
  const calls: { method: string; path: string; body?: any }[] = [];
  const entries = await Promise.all(Object.entries(existing).map(async ([path, text]) => ({ path, type: 'blob', sha: await gitBlobSha(text) })));
  const request = (async (url: string, init: RequestInit) => {
    const path = url.replace('https://api.github.com/repos/o/r', '');
    const body = init.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ method: init.method!, path, ...(body && { body }) });
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer t0ken');
    const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
    if (path === '') return json({ default_branch: 'main', private: true, permissions: { push: options.push ?? true } });
    if (path === '/git/ref/heads/main') return json({ object: { sha: 'head1' } });
    if (path === '/git/commits/head1') return json({ tree: { sha: 'tree1' } });
    if (path.startsWith('/git/trees/tree1')) return json({ truncated: false, tree: entries });
    if (path.startsWith('/contents/')) {
      const name = decodeURIComponent(path.slice(10).split('?')[0]!);
      return existing[name] === undefined ? json({}, 404) : json({ content: Buffer.from(existing[name]!).toString('base64'), encoding: 'base64', sha: 'x', size: 1 });
    }
    if (path === '/git/trees') return json({ sha: 'tree2' }, 201);
    if (path === '/git/commits') return json({ sha: 'commit2abc', html_url: 'https://github.com/o/r/commit/commit2abc' }, 201);
    if (path === '/git/refs') return json({}, body.ref.startsWith('refs/tags/') && options.tagExists ? 422 : 201);
    if (path === '/git/refs/heads/main') return json({}, options.moved ? 422 : 200);
    if (path === '/pulls') return json({ html_url: 'https://github.com/o/r/pull/1' }, 201);
    return json({}, 404);
  }) as unknown as typeof fetch;
  return { api: createGitHub('t0ken', request), calls, writes: () => calls.filter((c) => c.method !== 'GET') };
}
const connect = async (api: ReturnType<typeof createGitHub>) => {
  const r = await api.connect('https://github.com/o/r.git');
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};
const manifest = async (files: Record<string, string>) => JSON.stringify({ files: await Promise.all(Object.entries(files).map(async ([path, text]) => ({ path, gitSha: await gitBlobSha(text) }))) });

const scenario = async (options?: Parameters<typeof fake>[1]) => {
  const git = await fake({
    'ds/lattice-manifest.json': await manifest({ 'same.txt': 'same', 'mine.txt': 'v1', 'edited.txt': 'v1', 'gone.txt': 'v1' }),
    'ds/same.txt': 'same', 'ds/mine.txt': 'v1', 'ds/edited.txt': 'someone else changed this', 'ds/gone.txt': 'v1', 'ds/theirs.txt': 'hand written',
  }, options);
  const repository = await connect(git.api);
  const plan = await git.api.plan(repository, { branch: 'main', directory: '/ds/', files: [file('same.txt', 'same'), file('mine.txt', 'v2'), file('edited.txt', 'v2'), file('theirs.txt', 'generated'), file('new.txt', 'n'), file('lattice-manifest.json', '{}')] });
  if (!plan.ok) throw new Error(plan.error.message);
  return { ...git, repository, plan: plan.value };
};

describe('GitHub', () => {
  it('parses repository names and refuses dangerous folders', () => {
    expect(repositoryName('https://github.com/a/b.git')).toEqual(['a', 'b']);
    expect(repositoryName('nope')).toBeUndefined();
    for (const bad of ['../x', '.github/workflows', 'a/.git', 'a/./b']) expect(safeDirectory(bad).ok).toBe(false);
    expect(safeDirectory('design/system')).toEqual({ ok: true, value: 'design/system' });
  });

  it('tells its own earlier files from someone else’s, and deletes nothing', async () => {
    const { plan, writes } = await scenario();
    expect(Object.fromEntries(plan.files.map((f) => [f.path.slice(3), f.status]))).toEqual({ 'same.txt': 'unchanged', 'mine.txt': 'update', 'edited.txt': 'conflict', 'theirs.txt': 'conflict', 'new.txt': 'new', 'lattice-manifest.json': 'update' });
    expect(plan.leftBehind).toEqual(['ds/gone.txt']);
    expect(writes()).toEqual([]);
  });

  it('adds a manifest, and never writes over releases it does not have', async () => {
    const { registry } = await twoReleases();
    const behind = { ...registry, releases: registry.releases.slice(0, 1) };
    const git = await fake({ 'ds/acme.registry.json': JSON.stringify(registry) });
    const repository = await connect(git.api);
    const refused = await git.api.plan(repository, { branch: 'main', directory: 'ds', files: [file('acme.registry.json', JSON.stringify(behind))] });
    expect(refused).toMatchObject({ ok: false, error: { code: 'storage.conflict' } });
    const fresh = await git.api.plan(repository, { branch: 'main', directory: 'other', files: [file('a.lattice.json', '{}')] });
    expect(fresh.ok && fresh.value.files.map((f) => f.path)).toEqual(['other/a.lattice.json', 'other/lattice-manifest.json']);
  });

  it('opens a pull request without the conflicting files unless they are chosen', async () => {
    const { api, repository, plan, writes } = await scenario();
    const result = await api.commit(repository, plan, { message: 'Export 2.0.0', mode: 'pull-request', tag: 'v2.0.0' });
    expect(result).toMatchObject({ ok: true, value: { url: 'https://github.com/o/r/pull/1', written: 3 } });
    expect(writes()[0]!.body.tree.map((e: { path: string }) => e.path)).toEqual(['ds/mine.txt', 'ds/new.txt', 'ds/lattice-manifest.json']);
    expect(writes()[0]!.body.base_tree).toBe('tree1');
    expect(writes().some((c) => c.method === 'PATCH' || c.body?.ref?.startsWith('refs/tags/'))).toBe(false);
  });

  it('commits directly only as a fast-forward, with chosen overwrites and a tag', async () => {
    const { api, repository, plan, writes } = await scenario();
    const result = await api.commit(repository, plan, { message: 'Export', mode: 'direct', overwrite: ['ds/edited.txt'], tag: 'v2.0.0' });
    expect(result).toMatchObject({ ok: true, value: { tag: 'v2.0.0', written: 4 } });
    expect(writes().find((c) => c.method === 'PATCH')!.body).toEqual({ sha: 'commit2abc', force: false });
    const moved = await scenario({ moved: true });
    expect(await moved.api.commit(moved.repository, moved.plan, { message: 'Export', mode: 'direct' })).toMatchObject({ ok: false, error: { code: 'storage.conflict' } });
    const tagged = await scenario({ tagExists: true });
    expect(await tagged.api.commit(tagged.repository, tagged.plan, { message: 'Export', mode: 'direct', tag: 'v1' })).toMatchObject({ ok: true, value: { notes: [expect.stringContaining('already exists')] } });
  });

  it('writes nothing without push permission, and never repeats the token in errors', async () => {
    const { api, repository, plan, writes } = await scenario({ push: false });
    expect(await api.commit(repository, plan, { message: 'x', mode: 'direct' })).toMatchObject({ ok: false });
    expect(writes()).toEqual([]);
    const denied = createGitHub('t0ken', (async () => new Response('{}', { status: 401 })) as typeof fetch);
    const result = await denied.connect('o/r');
    expect(JSON.stringify(result)).not.toContain('t0ken');
    expect(result).toMatchObject({ ok: false, error: { message: 'GitHub did not accept the token.' } });
  });
});
