/**
 * Shared editing. A cloud project is opened as an ordinary local project, so it
 * can be edited offline. Sync brings in others' changes with a three-way merge
 * against the last synced copy, then saves on top of the revision it merged with.
 */
import { merge, type Conflict, type Side } from '../collaboration/index.ts';
import { openValue } from '../import/index.ts';
import { canonical, type Bundle } from '../specification/index.ts';
import { validateProject } from '../validation/index.ts';
import { randomKey, type ProjectRepository } from '../workspace/index.ts';

export interface Link {
  localId: string;
  projectId: string;
  orgId: string;
  /** Kept so the project can be labelled without asking the server. */
  orgName?: string;
  /** The workspace id inside the cloud copy, which may differ from the local one. */
  remoteId: string;
  revision: number;
  /** The project as last synced: the common ancestor for the next merge. */
  base: Bundle;
}

export interface LinkStore {
  get(localId: string): Promise<Link | undefined>;
  all(): Promise<Link[]>;
  put(link: Link): Promise<void>;
  remove(localId: string): Promise<void>;
}

export interface Remote {
  load(projectId: string): Promise<{ bundle: unknown; revision: number; orgId: string }>;
  /** Resolves to undefined when someone else saved first. */
  save(projectId: string, expected: number, bundle: Bundle, message: string): Promise<number | undefined>;
}

export class SyncError extends Error {}

export type SyncResult =
  | { status: 'up-to-date' | 'sent' | 'received' | 'merged'; revision: number }
  | { status: 'conflicts'; conflicts: Conflict[] }
  | { status: 'invalid'; problems: string[] };

const withId = (bundle: Bundle, id: string): Bundle => ({ ...bundle, workspace: { ...bundle.workspace, id: id as Bundle['workspace']['id'] } });
/** Everything but the local save counter and clock. */
const content = (b: Bundle) => canonical({ ...b, workspace: { ...b.workspace, id: '', revision: 0, updatedAt: '' } });

/** Cloud data is checked like any imported file before it is used. */
function read(value: unknown): Bundle {
  const opened = openValue(value);
  if (!opened.ok) throw new SyncError(opened.error.message);
  if (!opened.value.bundle) throw new SyncError(`The cloud copy is not a valid project. ${opened.value.report.issues[0]?.message ?? ''}`);
  return opened.value.bundle;
}

export async function checkout(remote: Remote, repository: ProjectRepository, links: LinkStore, projectId: string): Promise<string> {
  const existing = (await links.all()).find((l) => l.projectId === projectId);
  if (existing && (await repository.load(existing.localId)).ok) return existing.localId;
  const loaded = await remote.load(projectId);
  const bundle = read(loaded.bundle);
  const remoteId = bundle.workspace.id;
  // Never take over a local project that happens to share the id.
  const localId = (await repository.load(remoteId)).ok ? `wsp_${randomKey()}` : remoteId;
  const local = withId(bundle, localId);
  const created = await repository.create(local);
  if (!created.ok) throw new SyncError(created.error.message);
  await links.put({ localId, projectId, orgId: loaded.orgId, remoteId, revision: loaded.revision, base: local });
  return localId;
}

export async function sync(
  remote: Remote,
  repository: ProjectRepository,
  links: LinkStore,
  localId: string,
  options: { canEdit: boolean; message?: string; choices?: Record<string, Side> },
): Promise<SyncResult> {
  const link = await links.get(localId);
  if (!link) throw new SyncError('This project is not connected to the cloud.');

  for (let attempt = 0; attempt < 3; attempt++) {
    const loaded = await repository.load(localId);
    if (!loaded.ok) throw new SyncError(loaded.error.message);
    const mine = loaded.value;
    const latest = await remote.load(link.projectId);
    const theirs = withId(read(latest.bundle), localId);
    const changedThere = content(theirs) !== content(link.base);

    let next = mine;
    if (changedThere) {
      const merged = merge(link.base, mine, theirs, options.choices);
      if (merged.conflicts.length) return { status: 'conflicts', conflicts: merged.conflicts };
      next = merged.bundle;
      // Two sound edits can still combine into an unsound whole.
      const errors = validateProject(next).issues.filter((i) => i.severity === 'error');
      if (errors.length) return { status: 'invalid', problems: errors.slice(0, 10).map((i) => `${i.path}: ${i.message}`) };
    }

    let revision = latest.revision;
    const send = content(next) !== content(theirs);
    if (send) {
      if (!options.canEdit) throw new SyncError('You have changes here, but your role cannot save to this project. Export them, or ask for the editor role.');
      const saved = await remote.save(link.projectId, latest.revision, withId(next, link.remoteId), options.message ?? '');
      if (saved === undefined) continue; // Someone saved in between; merge again.
      revision = saved;
    }

    if (content(next) !== content(mine)) {
      const written = await repository.save({ ...next, workspace: { ...next.workspace, revision: mine.workspace.revision } }, mine.workspace.revision);
      if (!written.ok) throw new SyncError(written.error.message);
    }
    await links.put({ ...link, revision, base: next });
    const status = send ? (changedThere ? 'merged' : 'sent') : changedThere ? 'received' : 'up-to-date';
    return { status, revision };
  }
  throw new SyncError('Others are saving very quickly. Try again in a moment.');
}

export function indexedDbLinks(factory: IDBFactory = indexedDB): LinkStore {
  let opening: Promise<IDBDatabase> | undefined;
  const run = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest): Promise<T> => {
    const db = await (opening ??= new Promise((resolve, reject) => {
      const open = factory.open('lattice-cloud', 1);
      open.onupgradeneeded = () => void open.result.createObjectStore('links', { keyPath: 'localId' });
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    }));
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('links', mode);
      const request = work(transaction.objectStore('links'));
      transaction.oncomplete = () => resolve(request.result as T);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  };
  return {
    get: (id) => run('readonly', (s) => s.get(id)),
    all: () => run('readonly', (s) => s.getAll()),
    put: (link) => run('readwrite', (s) => s.put(link)),
    remove: (id) => run('readwrite', (s) => s.delete(id)),
  };
}
