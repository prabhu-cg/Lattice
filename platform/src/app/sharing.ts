/** Which local projects are shared, readable without loading the cloud code until it is needed. */
import { useEffect, useState } from 'react';
import type { Link, LinkStore } from '../modules/cloud/index.ts';
import { cloudEnabled } from './cloud.ts';

const changed = new EventTarget();
let opened: Promise<LinkStore> | undefined;
const store = () => (opened ??= import('../modules/cloud/index.ts').then((m) => m.indexedDbLinks()));
const announce = () => void changed.dispatchEvent(new Event('change'));

export const links: LinkStore = {
  get: async (id) => (await store()).get(id),
  all: async () => (await store()).all(),
  put: async (link) => { await (await store()).put(link); announce(); },
  remove: async (id) => { await (await store()).remove(id); announce(); },
};

/** Call when access to a team, or to every team, has ended. */
export async function forgetTeam(orgId?: string) {
  for (const link of await links.all()) if (!orgId || link.orgId === orgId) await links.remove(link.localId);
}

/** Links by local project id. Undefined while loading, and when sharing is not set up. */
export function useLinks(): Map<string, Link> | undefined {
  const [all, setAll] = useState<Map<string, Link>>();
  useEffect(() => {
    if (!cloudEnabled) return;
    const read = () => void links.all().then((list) => setAll(new Map(list.map((l) => [l.localId, l]))), () => {});
    read();
    changed.addEventListener('change', read);
    return () => changed.removeEventListener('change', read);
  }, []);
  return all;
}

export const sharedLabel = (link: Link | undefined) => (link ? `Shared with ${link.orgName ?? 'a team'}` : 'Only on this computer');

/** Whether someone has signed in here before, so the home screen knows to look for shared projects. */
export function hasSignedIn(): boolean {
  try { return Object.keys(localStorage).some((key) => key.startsWith('sb-') && key.endsWith('-auth-token')); } catch { return false; }
}
