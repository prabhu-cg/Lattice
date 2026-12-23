/** IndexedDB persistence. One record per project, so projects never share state. */
import { fail, ok, type Result } from '../../shared/result.ts';
import { CURRENT_SCHEMA_VERSION, migrate, type Bundle } from '../specification/index.ts';

export interface ProjectSummary {
  workspaceId: string;
  name: string;
  revision: number;
  updatedAt: string;
  openedAt: string;
  components: number;
  tokens: number;
}

export interface ProjectRepository {
  list(): Promise<Result<ProjectSummary[]>>;
  load(workspaceId: string): Promise<Result<Bundle>>;
  create(bundle: Bundle): Promise<Result<ProjectSummary>>;
  /** Fails with storage.conflict when expectedRevision is stale (another tab saved first). */
  save(bundle: Bundle, expectedRevision: number): Promise<Result<ProjectSummary>>;
  remove(workspaceId: string): Promise<Result<void>>;
}

interface Stored extends ProjectSummary {
  bundle: unknown;
}

const request = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
const done = (t: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = t.onabort = () => reject(t.error);
  });

const summary = ({ bundle: _, ...rest }: Stored): ProjectSummary => rest;
const record = (bundle: Bundle, openedAt: string): Stored => ({
  workspaceId: bundle.workspace.id,
  name: bundle.workspace.name,
  revision: bundle.workspace.revision,
  updatedAt: bundle.workspace.updatedAt,
  openedAt,
  components: bundle.components.length,
  tokens: bundle.tokenCollections.reduce((n, c) => n + c.tokens.length, 0),
  bundle,
});
const now = () => new Date().toISOString();

export function indexedDbRepository(factory: IDBFactory = indexedDB, name = 'lattice'): ProjectRepository {
  let opening: Promise<IDBDatabase> | undefined;
  const database = () =>
    (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const open = factory.open(name, 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore('projects', { keyPath: 'workspaceId' });
        open.result.createObjectStore('backups', { autoIncrement: true });
      };
      open.onsuccess = () => {
        open.result.onversionchange = () => open.result.close();
        resolve(open.result);
      };
      open.onerror = () => reject(open.error);
    }));

  const guard = async <T>(work: (db: IDBDatabase) => Promise<Result<T>>): Promise<Result<T>> => {
    try {
      return await work(await database());
    } catch (error) {
      const quota = (error as DOMException | undefined)?.name === 'QuotaExceededError';
      return fail('storage.unavailable', quota ? 'This browser is out of storage space. Export the project to keep your work.' : `The browser could not use local storage. ${(error as Error)?.message ?? ''}`.trim());
    }
  };

  return {
    list: () =>
      guard(async (db) => {
        const all = await request<Stored[]>(db.transaction('projects').objectStore('projects').getAll());
        return ok(all.map(summary).sort((a, b) => b.openedAt.localeCompare(a.openedAt) || a.name.localeCompare(b.name)));
      }),

    load: (workspaceId) =>
      guard(async (db) => {
        const transaction = db.transaction(['projects', 'backups'], 'readwrite');
        const projects = transaction.objectStore('projects');
        const stored = await request<Stored | undefined>(projects.get(workspaceId));
        if (!stored) return fail('storage.unavailable', 'That project is not in this browser. It may have been deleted.');
        const original = stored.bundle as { schemaVersion?: string };
        const migrated = migrate(original);
        if (!migrated.ok) return migrated;
        const bundle = migrated.value as unknown as Bundle;
        // Keep the original before writing an upgraded copy.
        if (original.schemaVersion !== CURRENT_SCHEMA_VERSION) transaction.objectStore('backups').add({ workspaceId, savedAt: now(), bundle: original });
        projects.put({ ...stored, bundle, openedAt: now() });
        await done(transaction);
        return ok(bundle);
      }),

    create: (bundle) =>
      guard(async (db) => {
        const transaction = db.transaction('projects', 'readwrite');
        const store = transaction.objectStore('projects');
        if (await request(store.getKey(bundle.workspace.id))) return fail('storage.conflict', 'A project with this id already exists.');
        const stored = record(bundle, now());
        store.add(stored);
        await done(transaction);
        return ok(summary(stored));
      }),

    save: (bundle, expectedRevision) =>
      guard(async (db) => {
        const transaction = db.transaction('projects', 'readwrite');
        const store = transaction.objectStore('projects');
        const current = await request<Stored | undefined>(store.get(bundle.workspace.id));
        if (!current || current.revision !== expectedRevision) return fail('storage.conflict', current ? 'This project was changed in another tab.' : 'This project was deleted in another tab.');
        const next = { ...bundle, workspace: { ...bundle.workspace, revision: expectedRevision + 1, updatedAt: now().replace(/\.\d{3}Z$/, 'Z') } };
        const stored = record(next, current.openedAt);
        store.put(stored);
        await done(transaction);
        return ok(summary(stored));
      }),

    remove: (workspaceId) =>
      guard(async (db) => {
        const transaction = db.transaction('projects', 'readwrite');
        transaction.objectStore('projects').delete(workspaceId);
        await done(transaction);
        return ok(undefined);
      }),
  };
}
