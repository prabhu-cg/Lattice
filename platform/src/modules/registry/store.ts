/**
 * Private local registries, in their own database so projects (and a return to an
 * earlier version of Lattice) are not affected.
 */
import { fail, ok, type Result } from '../../shared/result.ts';
import { keepsHistory } from './file.ts';
import type { Registry } from './types.ts';

export interface RegistryStore {
  list(): Promise<Result<Registry[]>>;
  load(id: string): Promise<Result<Registry>>;
  create(registry: Registry): Promise<Result<Registry>>;
  /** Refuses a stale revision, and anything that would change a published release. */
  save(registry: Registry): Promise<Result<Registry>>;
  /** Adds a verified registry, or brings the local one up to date without losing any release. */
  receive(registry: Registry): Promise<Result<Registry>>;
  remove(id: string): Promise<Result<void>>;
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

export function registryStore(factory: IDBFactory = indexedDB, name = 'lattice-registry'): RegistryStore {
  let opening: Promise<IDBDatabase> | undefined;
  const database = () =>
    (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const open = factory.open(name, 1);
      open.onupgradeneeded = () => void open.result.createObjectStore('registries', { keyPath: 'id' });
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    }));
  const guard = async <T>(work: (db: IDBDatabase) => Promise<Result<T>>): Promise<Result<T>> => {
    try {
      return await work(await database());
    } catch (error) {
      return fail('storage.unavailable', `The browser could not use local storage. ${(error as Error)?.message ?? ''}`.trim());
    }
  };

  return {
    list: () => guard(async (db) => ok((await request<Registry[]>(db.transaction('registries').objectStore('registries').getAll())).sort((a, b) => a.name.localeCompare(b.name)))),
    load: (id) =>
      guard(async (db) => {
        const found = await request<Registry | undefined>(db.transaction('registries').objectStore('registries').get(id));
        return found ? ok(found) : fail('storage.unavailable', 'That registry is not in this browser.');
      }),
    create: (registry) =>
      guard(async (db) => {
        const transaction = db.transaction('registries', 'readwrite');
        const store = transaction.objectStore('registries');
        if (await request(store.getKey(registry.id))) return fail('storage.conflict', 'A registry with this id already exists here.');
        store.add(registry);
        await done(transaction);
        return ok(registry);
      }),
    save: (registry) =>
      guard(async (db) => {
        const transaction = db.transaction('registries', 'readwrite');
        const store = transaction.objectStore('registries');
        const current = await request<Registry | undefined>(store.get(registry.id));
        if (!current || current.revision !== registry.revision) return fail('storage.conflict', 'This registry changed in another tab. Reload and try again.');
        if (!keepsHistory(current, registry)) return fail('storage.conflict', 'Published releases cannot be changed or removed.');
        const next = { ...registry, revision: registry.revision + 1 };
        store.put(next);
        await done(transaction);
        return ok(next);
      }),
    receive: (incoming) =>
      guard(async (db) => {
        const transaction = db.transaction('registries', 'readwrite');
        const store = transaction.objectStore('registries');
        const current = await request<Registry | undefined>(store.get(incoming.id));
        if (current && (current.workspaceId !== incoming.workspaceId || !keepsHistory(current, incoming))) return fail('storage.conflict', `"${current.name}" here has releases or notices the file does not. Nothing was changed.`);
        const next = { ...incoming, revision: current ? current.revision + 1 : 0 };
        store.put(next);
        await done(transaction);
        return ok(next);
      }),
    remove: (id) =>
      guard(async (db) => {
        const transaction = db.transaction('registries', 'readwrite');
        transaction.objectStore('registries').delete(id);
        await done(transaction);
        return ok(undefined);
      }),
  };
}
