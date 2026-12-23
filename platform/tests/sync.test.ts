import { explainSignIn } from '../src/modules/cloud/client.ts';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { checkout, cloudConfig, indexedDbLinks, sync, type Remote } from '../src/modules/cloud/index.ts';
import type { Bundle } from '../src/modules/specification/index.ts';
import { indexedDbRepository } from '../src/modules/workspace/index.ts';
import { byName, demo, edited } from './distribution.fixtures.ts';

/** The cloud: one project with the same refusal of stale saves as the database. */
function cloud(start: Bundle) {
  const state = { bundle: structuredClone(start) as unknown, revision: 1 };
  const remote: Remote = {
    load: async () => ({ ...structuredClone(state), orgId: 'org' }),
    save: async (_, expected, bundle) => {
      if (expected !== state.revision) return undefined;
      state.bundle = structuredClone(bundle);
      return ++state.revision;
    },
  };
  return { state, remote };
}
const device = () => {
  const factory = new IDBFactory();
  return { repository: indexedDbRepository(factory), links: indexedDbLinks(factory) };
};
type Device = ReturnType<typeof device>;
const edit = async (d: Device, id: string, change: (b: Bundle) => void) => {
  const loaded = await d.repository.load(id);
  if (!loaded.ok) throw new Error();
  await d.repository.save(edited(loaded.value, change), loaded.value.workspace.revision);
};
const description = (b: unknown, name: string) => byName(b as Bundle, name).description;

describe('shared editing', () => {
  let server: ReturnType<typeof cloud>, a: Device, b: Device, idA: string, idB: string;
  const run = (d: Device, id: string, options = {}) => sync(server.remote, d.repository, d.links, id, { canEdit: true, ...options });
  beforeEach(async () => {
    server = cloud(demo);
    a = device();
    b = device();
    idA = await checkout(server.remote, a.repository, a.links, 'p1');
    idB = await checkout(server.remote, b.repository, b.links, 'p1');
  });

  it('does nothing when nothing changed', async () => {
    expect(await run(a, idA)).toEqual({ status: 'up-to-date', revision: 1 });
  });

  it('merges two people’s work', async () => {
    await edit(a, idA, (x) => void (byName(x, 'Button').description = 'From A.'));
    await edit(b, idB, (x) => void (byName(x, 'Card').description = 'From B.'));
    expect((await run(a, idA)).status).toBe('sent');
    expect((await run(b, idB)).status).toBe('merged');
    expect((await run(a, idA)).status).toBe('received');
    expect([description(server.state.bundle, 'Button'), description(server.state.bundle, 'Card')]).toEqual(['From A.', 'From B.']);
  });

  it('asks before choosing between conflicting edits and saves nothing meanwhile', async () => {
    await edit(a, idA, (x) => void (byName(x, 'Button').description = 'From A.'));
    await edit(b, idB, (x) => void (byName(x, 'Button').description = 'From B.'));
    await run(a, idA);
    const result = await run(b, idB);
    expect(result.status).toBe('conflicts');
    expect(server.state.revision).toBe(2);
    if (result.status !== 'conflicts') return;
    const choices = Object.fromEntries(result.conflicts.map((c) => [c.path, 'mine' as const]));
    expect((await run(b, idB, { choices })).status).toBe('merged');
    expect(description(server.state.bundle, 'Button')).toBe('From B.');
  });

  it('merges again when someone saves mid-sync', async () => {
    await edit(a, idA, (x) => void (byName(x, 'Button').description = 'From A.'));
    let raced = false;
    const racing: Remote = {
      load: server.remote.load,
      save: async (p, expected, bundle, message) => {
        if (!raced) {
          raced = true;
          await server.remote.save(p, expected, edited(server.state.bundle as Bundle, (x) => void (byName(x, 'Card').description = 'Raced.')), '');
        }
        return server.remote.save(p, expected, bundle, message);
      },
    };
    expect((await sync(racing, a.repository, a.links, idA, { canEdit: true })).status).toBe('merged');
    expect(description(server.state.bundle, 'Card')).toBe('Raced.');
  });

  it('never saves for a role that cannot edit, and keeps the local work', async () => {
    await edit(a, idA, (x) => void (byName(x, 'Button').description = 'Local.'));
    await expect(run(a, idA, { canEdit: false })).rejects.toThrow(/cannot save/);
    const local = await a.repository.load(idA);
    expect(local.ok && description(local.value, 'Button')).toBe('Local.');
  });

  it('refuses an invalid cloud copy and leaves local projects alone', async () => {
    server.state.bundle = { kind: 'Bundle', schemaVersion: '1.2.0' };
    await expect(run(a, idA)).rejects.toThrow();
    expect((await a.repository.load(idA)).ok).toBe(true);
  });

  it('does not take over a local project with the same id', async () => {
    const c = device();
    await c.repository.create(demo);
    const id = await checkout(server.remote, c.repository, c.links, 'p1');
    expect(id).not.toBe(demo.workspace.id);
    await edit(c, id, (x) => void (byName(x, 'Button').description = 'Copy.'));
    await sync(server.remote, c.repository, c.links, id, { canEdit: true });
    expect((server.state.bundle as Bundle).workspace.id).toBe(demo.workspace.id);
  });
});

describe('configuration', () => {
  it('is off without settings and refuses a secret key', () => {
    const jwt = (role: string) => `x.${btoa(JSON.stringify({ role }))}.y`;
    expect(cloudConfig(undefined, undefined)).toBeUndefined();
    expect(cloudConfig('https://x.supabase.co', jwt('service_role'))).toBeUndefined();
    expect(cloudConfig('https://x.supabase.co', 'sb_secret_abc')).toBeUndefined();
    expect(cloudConfig('https://x.supabase.co', jwt('anon'))).toBeDefined();
    expect(cloudConfig('https://x.supabase.co', 'sb_publishable_abc')).toBeDefined();
  });
});

describe('sign-in errors', () => {
  it('says what to do instead of repeating the service message', () => {
    expect(explainSignIn({ message: 'email rate limit exceeded' })).toMatch(/Try again in an hour/);
    expect(explainSignIn({ message: 'x', code: 'email_address_not_authorized' })).toMatch(/email provider/);
    expect(explainSignIn({ message: 'Signups not allowed' })).toContain('Signups not allowed');
  });
});
