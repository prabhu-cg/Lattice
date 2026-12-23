/**
 * Optional GitHub integration with the person's own token. Nothing is written without a
 * plan they have seen, files are never deleted, and a branch is never force-updated.
 */
import { fail, ok, type Result } from '../../shared/result.ts';
import type { ExportFile } from '../export/index.ts';
import { gitBlobSha, keepsHistory, openRegistry } from '../registry/index.ts';

export interface Repository {
  owner: string;
  name: string;
  defaultBranch: string;
  canPush: boolean;
  private: boolean;
}

export type FileStatus = 'new' | 'unchanged' | 'update' | 'conflict';
export interface PlannedFile {
  path: string;
  status: FileStatus;
  contents: string;
}
export interface ExportPlan {
  branch: string;
  head: string;
  tree: string;
  directory: string;
  files: PlannedFile[];
  /** Files written last time that this export no longer has. They are left alone. */
  leftBehind: string[];
}

export const repositoryName = (input: string) => input.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '').match(/^([\w.-]+)\/([\w.-]+)$/)?.slice(1) as [string, string] | undefined;

/** A folder inside the repository. `.github` and `.git` are refused so no workflow is ever written. */
export function safeDirectory(input: string): Result<string> {
  const parts = input.trim().replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  if (parts.some((p) => p === '.' || p === '..' || /^\.git(hub)?$/i.test(p) || !/^[\w.@ -]+$/.test(p))) return fail('validation.failed', 'Choose a folder of plain names inside the repository, not .git or .github.');
  return ok(parts.join('/'));
}

export function createGitHub(token: string, request: typeof fetch = fetch) {
  async function call<T>(method: string, path: string, body?: unknown): Promise<Result<T> & { status: number }> {
    let response: Response;
    try {
      response = await request(`https://api.github.com${path}`, {
        method,
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', Authorization: `Bearer ${token}`, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
    } catch {
      return { ...fail('storage.unavailable', 'GitHub could not be reached.'), status: 0 };
    }
    if (response.ok) return { ...ok((await response.json()) as T), status: response.status };
    const message =
      response.status === 401 ? 'GitHub did not accept the token.'
      : response.status === 403 || response.status === 429 ? (response.headers.get('x-ratelimit-remaining') === '0' ? "GitHub's rate limit was reached. Try again later." : 'The token is not allowed to do that. It needs Contents (read and write), and Pull requests to open one.')
      : response.status === 404 ? 'Not found, or the token cannot see it.'
      : response.status === 409 ? 'The repository is empty or in a state that cannot be written. Add a first commit.'
      : `GitHub answered with status ${response.status}.`;
    return { ...fail('storage.unavailable', message), status: response.status };
  }

  const base = (r: Repository) => `/repos/${encodeURIComponent(r.owner)}/${encodeURIComponent(r.name)}`;
  const ref = (branch: string) => branch.split('/').map(encodeURIComponent).join('/');

  async function tree(repository: Repository, branch: string) {
    const head = await call<{ object: { sha: string } }>('GET', `${base(repository)}/git/ref/heads/${ref(branch)}`);
    if (!head.ok) return head;
    const commit = await call<{ tree: { sha: string } }>('GET', `${base(repository)}/git/commits/${head.value.object.sha}`);
    if (!commit.ok) return commit;
    const listing = await call<{ truncated: boolean; tree: { path: string; type: string; sha: string }[] }>('GET', `${base(repository)}/git/trees/${commit.value.tree.sha}?recursive=1`);
    if (!listing.ok) return listing;
    if (listing.value.truncated) return fail('storage.unavailable', 'The repository is too large to compare safely.');
    return ok({ head: head.value.object.sha, tree: commit.value.tree.sha, entries: new Map(listing.value.tree.map((e) => [e.path, e])) });
  }

  async function read(repository: Repository, path: string, at: string): Promise<Result<string>> {
    const found = await call<{ content?: string; encoding?: string; size: number; sha: string }>('GET', `${base(repository)}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(at)}`);
    if (!found.ok) return found;
    let { content, encoding } = found.value;
    // Files over 1 MB come without content; the blob endpoint has it.
    if (encoding !== 'base64' || !content) {
      const blob = await call<{ content: string; encoding: string }>('GET', `${base(repository)}/git/blobs/${found.value.sha}`);
      if (!blob.ok) return blob;
      ({ content, encoding } = blob.value);
    }
    return ok(new TextDecoder().decode(Uint8Array.from(atob(content.replace(/\s/g, '')), (c) => c.charCodeAt(0))));
  }

  return {
    async connect(input: string): Promise<Result<Repository>> {
      const parts = repositoryName(input);
      if (!parts) return fail('validation.failed', 'Write the repository as owner/name.');
      const found = await call<{ default_branch: string; private: boolean; permissions?: { push?: boolean } }>('GET', `/repos/${parts[0]}/${parts[1]}`);
      return found.ok ? ok({ owner: parts[0], name: parts[1], defaultBranch: found.value.default_branch, private: found.value.private, canPush: Boolean(found.value.permissions?.push) }) : found;
    },

    read,

    /** Lattice files on a branch that could be imported. */
    async find(repository: Repository, branch: string): Promise<Result<string[]>> {
      const found = await tree(repository, branch);
      return found.ok ? ok([...found.value.entries.values()].filter((e) => e.type === 'blob' && /\.(lattice|registry)\.json$/.test(e.path)).map((e) => e.path).slice(0, 200)) : found;
    },

    async plan(repository: Repository, request_: { branch: string; directory: string; files: ExportFile[] }): Promise<Result<ExportPlan>> {
      const directory = safeDirectory(request_.directory);
      if (!directory.ok) return directory;
      const found = await tree(repository, request_.branch);
      if (!found.ok) return found;
      const at = (name: string) => (directory.value ? `${directory.value}/${name}` : name);

      // What was written here last time tells an update apart from somebody else's edit.
      const previous = new Map<string, string>();
      if (found.value.entries.has(at('lattice-manifest.json'))) {
        const text = await read(repository, at('lattice-manifest.json'), found.value.head);
        if (!text.ok) return text;
        try {
          for (const f of (JSON.parse(text.value) as { files: { path: string; gitSha: string }[] }).files) previous.set(at(f.path), f.gitSha);
        } catch {
          /* An unreadable manifest means nothing is assumed to be ours. */
        }
      }

      // Every export leaves a manifest behind, so the next one can recognise its own files.
      const outgoing = request_.files.some((f) => f.name === 'lattice-manifest.json')
        ? request_.files
        : [...request_.files, { name: 'lattice-manifest.json', mediaType: 'application/json', contents: `${JSON.stringify({ kind: 'ExportManifest', files: await Promise.all(request_.files.map(async (f) => ({ path: f.name, gitSha: await gitBlobSha(f.contents) }))) }, null, 2)}\n` }];

      const files: PlannedFile[] = [];
      for (const file of outgoing) {
        const path = at(file.name);
        const existing = found.value.entries.get(path);
        const manifest = file.name === 'lattice-manifest.json';
        let status: FileStatus = 'new';
        if (existing) status = existing.type !== 'blob' ? 'conflict' : existing.sha === (await gitBlobSha(file.contents)) ? 'unchanged' : existing.sha === previous.get(path) || (manifest && previous.size) ? 'update' : 'conflict';
        // A published release in the repository is never written over, whatever the person ticks.
        if (file.name.endsWith('.registry.json') && existing && status !== 'unchanged') {
          const text = await read(repository, path, found.value.head);
          if (!text.ok) return text;
          const [theirs, ours] = await Promise.all([openRegistry(text.value), openRegistry(file.contents)]);
          if (!theirs.ok || !ours.ok || !keepsHistory(theirs.value, ours.value)) return fail('storage.conflict', `${path} in the repository holds releases yours does not, or cannot be read. Import it first, or choose another folder.`);
        }
        files.push({ path, status, contents: file.contents });
      }
      const now = new Set(files.map((f) => f.path));
      return ok({ branch: request_.branch, head: found.value.head, tree: found.value.tree, directory: directory.value, files, leftBehind: [...previous.keys()].filter((p) => !now.has(p) && found.value.entries.has(p)) });
    },

    /** Writes the chosen files. `overwrite` lists the conflicting paths the person agreed to replace. */
    async commit(repository: Repository, plan: ExportPlan, options: { message: string; mode: 'pull-request' | 'direct'; branchName?: string; overwrite?: string[]; tag?: string }): Promise<Result<{ commit: string; branch: string; url: string; tag?: string; written: number; notes: string[] }>> {
      if (!repository.canPush) return fail('validation.failed', 'This token cannot write to the repository.');
      const chosen = plan.files.filter((f) => f.status === 'new' || f.status === 'update' || (f.status === 'conflict' && options.overwrite?.includes(f.path)));
      if (!chosen.length) return fail('validation.failed', 'There is nothing to write.');
      if (options.tag && !/^[\w.-]+$/.test(options.tag)) return fail('validation.failed', 'That tag name is not allowed.');

      const entries: { path: string; mode: '100644'; type: 'blob'; content: string }[] = chosen.map((f) => ({ path: f.path, mode: '100644', type: 'blob', content: f.contents }));
      const newTree = await call<{ sha: string }>('POST', `${base(repository)}/git/trees`, { base_tree: plan.tree, tree: entries });
      if (!newTree.ok) return newTree;
      const commit = await call<{ sha: string; html_url: string }>('POST', `${base(repository)}/git/commits`, { message: options.message, tree: newTree.value.sha, parents: [plan.head] });
      if (!commit.ok) return commit;
      const notes: string[] = [];
      const done = (branch: string, url: string, tag?: string) => ok({ commit: commit.value.sha, branch, url, ...(tag && { tag }), written: chosen.length, notes });

      if (options.mode === 'pull-request') {
        const branch = options.branchName?.trim() || `lattice/export-${commit.value.sha.slice(0, 7)}`;
        if (!/^[\w./-]+$/.test(branch) || branch.includes('..')) return fail('validation.failed', 'That branch name is not allowed.');
        const created = await call('POST', `${base(repository)}/git/refs`, { ref: `refs/heads/${branch}`, sha: commit.value.sha });
        if (!created.ok) return created.status === 422 ? fail('storage.conflict', `The branch ${branch} already exists. Choose another name.`) : created;
        const pull = await call<{ html_url: string }>('POST', `${base(repository)}/pulls`, { title: options.message.split('\n')[0], head: branch, base: plan.branch, body: `${chosen.length} files from Lattice.` });
        if (!pull.ok) {
          notes.push(`The branch ${branch} was pushed, but the pull request could not be opened: ${pull.error.message}`);
          return done(branch, commit.value.html_url);
        }
        if (options.tag) notes.push(`Tag ${options.tag} after the pull request is merged, so it points at what was released.`);
        return done(branch, pull.value.html_url);
      }

      // force: false means GitHub refuses if the branch moved since the plan was made.
      const moved = await call('PATCH', `${base(repository)}/git/refs/heads/${ref(plan.branch)}`, { sha: commit.value.sha, force: false });
      if (!moved.ok) return moved.status === 422 ? fail('storage.conflict', `${plan.branch} has moved or is protected. Review the changes again, or use a pull request.`) : moved;
      if (!options.tag) return done(plan.branch, commit.value.html_url);
      const tagged = await call('POST', `${base(repository)}/git/refs`, { ref: `refs/tags/${options.tag}`, sha: commit.value.sha });
      if (!tagged.ok) notes.push(tagged.status === 422 ? `The tag ${options.tag} already exists and was not moved.` : `The tag could not be created: ${tagged.error.message}`);
      return done(plan.branch, commit.value.html_url, tagged.ok ? options.tag : undefined);
    },
  };
}
export type GitHub = ReturnType<typeof createGitHub>;
