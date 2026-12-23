import { beforeAll, describe, expect, it } from 'vitest';
import { can, type Role } from '../src/modules/collaboration/index.ts';
import { database, type Person } from './database.fixtures.ts';
import { demo } from './distribution.fixtures.ts';

let t: Awaited<ReturnType<typeof database>>;
let owner: Person, admin: Person, editor: Person, reviewer: Person, viewer: Person, outsider: Person;
let org: string, other: string, workspace: string, project: string;
const bundle = JSON.stringify(demo);

const join = async (who: Person, role: string) => {
  const token = await t.call(owner, 'create_invitation', org, who.email, role);
  await t.call(who, 'accept_invitation', token, role);
};
const tables = ['organisations', 'memberships', 'invitations', 'workspaces', 'projects', 'project_versions', 'comments', 'review_requests', 'releases', 'audit_log', 'subscriptions'];

beforeAll(async () => {
  t = await database();
  [owner, admin, editor, reviewer, viewer, outsider] = [await t.person('owner'), await t.person('admin'), await t.person('editor'), await t.person('reviewer'), await t.person('viewer'), await t.person('outsider')];
  org = await t.call(owner, 'create_organisation', 'Acme', 'Owner');
  await t.call('service', 'apply_subscription', org, 'team', 'active', 'cus_test', 'sub_test', null, '2026-01-01T00:00:00Z');
  for (const [who, role] of [[admin, 'admin'], [editor, 'editor'], [reviewer, 'reviewer'], [viewer, 'viewer']] as const) await join(who, role);
  other = await t.call(outsider, 'create_organisation', 'Other', 'Outsider');
  workspace = (await t.as<{ id: string }>(owner, 'select id from public.workspaces where org_id = $1', [org]))[0]!.id;
  project = await t.call(editor, 'create_project', workspace, 'Demo', bundle);
  await t.call(editor, 'add_comment', project, '', 'Looks good.');
  await t.call(editor, 'request_review', project, 'First');
}, 60_000);

describe('isolation between organisations', () => {
  it.each(tables)('shows an outsider nothing of another organisation in %s', async (table) => {
    const column = table === 'organisations' ? 'id' : 'org_id';
    expect(await t.as(outsider, `select ${column} from public.${table} where ${column} = $1`, [org])).toEqual([]);
  });

  it.each(tables)('refuses anonymous reads of %s', async (table) => {
    await expect(t.as('anon', `select 1 from public.${table}`)).rejects.toThrow(/permission denied/);
  });

  it.each(tables)('refuses direct writes to %s, even by the owner', async (table) => {
    await expect(t.as(owner, `delete from public.${table}`)).rejects.toThrow(/permission denied/);
  });

  it('refuses every function on another organisation', async () => {
    for (const [fn, ...args] of [
      ['save_project', project, 1, bundle, ''], ['delete_project', project], ['add_comment', project, '', 'x'], ['request_review', project, 'x'],
      ['publish_release', project, '9.0.0', ''], ['export_organisation', org], ['delete_organisation', org, 'Acme'], ['create_invitation', org, 'a@example.test', 'admin'],
      ['set_member_role', org, owner.id, 'viewer'], ['remove_member', org, owner.id], ['create_workspace', org, 'x'], ['create_project', workspace, 'x', bundle], ['update_organisation', org, 'x', false], ['rename_workspace', workspace, 'x'], ['delete_workspace', workspace],
    ] as [string, ...unknown[]][]) {
      await expect(t.call(outsider, fn, ...args), fn).rejects.toThrow(/not_allowed/);
    }
    expect(other).toBeDefined();
  });

  it('keeps internal functions and secrets closed', async () => {
    await expect(t.call(owner, 'apply_subscription', org, 'business', 'active', 'c', 's', null, '2030-01-01T00:00:00Z')).rejects.toThrow(/permission denied/);
    await expect(t.call(owner, 'audit', org, 'forged', '{}')).rejects.toThrow(/permission denied/);
    await expect(t.as(owner, 'select token_hash from public.invitations')).rejects.toThrow(/permission denied/);
    await expect(t.as(owner, 'select stripe_customer_id from public.subscriptions')).rejects.toThrow(/permission denied/);
    await expect(t.call('anon', 'create_organisation', 'x', 'x')).rejects.toThrow(/permission denied/);
  });
});

describe('roles match the interface rules', () => {
  const attempts = {
    edit: async (who: Person) => t.call(who, 'save_project', project, (await t.as<{ revision: number }>(owner, 'select revision from public.projects where id = $1', [project]))[0]!.revision, bundle, ''),
    comment: (who: Person) => t.call(who, 'add_comment', project, '', 'Hi'),
    manageMembers: (who: Person) => t.call(who, 'create_invitation', org, 'new@example.test', 'viewer'),
    exportData: (who: Person) => t.call(who, 'export_organisation', org),
  };
  it.each(Object.keys(attempts) as (keyof typeof attempts)[])('%s', async (permission) => {
    for (const [who, role] of [[viewer, 'viewer'], [reviewer, 'reviewer'], [editor, 'editor'], [admin, 'admin']] as [Person, Role][]) {
      const run = attempts[permission](who);
      if (can(role, permission)) await expect(run, role).resolves.toBeDefined();
      else await expect(run, role).rejects.toThrow(/not_allowed/);
    }
  });
});

describe('collaboration', () => {
  const revision = async () => (await t.as<{ revision: number }>(owner, 'select revision from public.projects where id = $1', [project]))[0]!.revision;

  it('refuses a save over newer work', async () => {
    const at = await revision();
    await t.call(editor, 'save_project', project, at, bundle, 'first');
    await expect(t.call(admin, 'save_project', project, at, bundle, 'second')).rejects.toThrow(/conflict/);
    expect(await revision()).toBe(at + 1);
  });

  it('publishes only an approved revision, and not one the approver wrote', async () => {
    await t.call(admin, 'save_project', project, await revision(), bundle, 'by admin');
    const review = await t.call(editor, 'request_review', project, 'Please');
    await expect(t.call(admin, 'publish_release', project, '1.0.0', '')).rejects.toThrow(/approval_required/);
    await expect(t.call(admin, 'decide_review', review, true, '')).rejects.toThrow(/own_change/);
    await expect(t.call(editor, 'decide_review', review, true, '')).rejects.toThrow(/not_allowed/);
    await t.call(reviewer, 'decide_review', review, true, 'ok');
    await expect(t.call(editor, 'publish_release', project, '1.0.0', '')).rejects.toThrow(/not_allowed/);
    await t.call(admin, 'publish_release', project, '1.0.0', 'First');
    await expect(t.call(admin, 'publish_release', project, '1.0.0', 'Again')).rejects.toThrow(/duplicate key/);
    // A later edit needs its own approval.
    await t.call(editor, 'save_project', project, await revision(), bundle, 'more');
    await expect(t.call(admin, 'publish_release', project, '1.1.0', '')).rejects.toThrow(/approval_required/);
  });

  it('never changes a published release', async () => {
    await expect(t.db.query(`update public.releases set notes = 'changed'`)).rejects.toThrow(/release_is_immutable/);
  });

  it('records who did what', async () => {
    const actions = (await t.as<{ action: string }>(admin, 'select action from public.audit_log where org_id = $1', [org])).map((r) => r.action);
    for (const action of ['organisation.created', 'member.invited', 'member.joined', 'project.saved', 'review.approved', 'release.published', 'billing.updated']) expect(actions).toContain(action);
    expect(await t.as(editor, 'select * from public.audit_log')).toEqual([]);
  });
});

describe('invitations, limits and deletion', () => {
  it('accepts an invitation only once and only for its own address', async () => {
    const guest = await t.person('guest');
    const token = await t.call(owner, 'create_invitation', org, guest.email, 'viewer');
    await expect(t.call(outsider, 'accept_invitation', token, 'x')).rejects.toThrow(/invitation_invalid/);
    await t.call(guest, 'accept_invitation', token, 'Guest');
    await expect(t.call(guest, 'accept_invitation', token, 'Guest')).rejects.toThrow(/invitation_invalid/);
    await t.call(guest, 'remove_member', org, guest.id);
  });

  it('protects the last owner and owner roles', async () => {
    await expect(t.call(owner, 'remove_member', org, owner.id)).rejects.toThrow(/last_owner/);
    await expect(t.call(owner, 'set_member_role', org, owner.id, 'admin')).rejects.toThrow(/last_owner/);
    await expect(t.call(admin, 'set_member_role', org, admin.id, 'owner')).rejects.toThrow(/not_allowed/);
    await expect(t.call(admin, 'remove_member', org, owner.id)).rejects.toThrow(/not_allowed/);
  });

  it('renames a workspace and deletes only an empty one', async () => {
    await t.call(admin, 'rename_workspace', workspace, 'Renamed');
    await expect(t.call(admin, 'delete_workspace', workspace)).rejects.toThrow(/workspace_not_empty/);
    const spare = await t.call(admin, 'create_workspace', org, 'Spare');
    await expect(t.call(editor, 'delete_workspace', spare)).rejects.toThrow(/not_allowed/);
    await t.call(admin, 'delete_workspace', spare);
  });

  it('stops at the free plan limits', async () => {
    const solo = await t.person('solo');
    const mine = await t.call(solo, 'create_organisation', 'Solo', 'Solo');
    const space = (await t.as<{ id: string }>(solo, 'select id from public.workspaces where org_id = $1', [mine]))[0]!.id;
    for (let i = 0; i < 3; i++) await t.call(solo, 'create_project', space, `p${i}`, bundle);
    await expect(t.call(solo, 'create_project', space, 'p4', bundle)).rejects.toThrow(/limit_reached/);
    await expect(t.call(solo, 'create_workspace', mine, 'two')).rejects.toThrow(/limit_reached/);
  });

  it('ignores an older Stripe event', async () => {
    await t.call('service', 'apply_subscription', org, 'free', 'canceled', 'cus_test', 'sub_test', null, '2025-01-01T00:00:00Z');
    expect((await t.as<{ plan_id: string }>(owner, 'select plan_id from public.subscriptions where org_id = $1', [org]))[0]!.plan_id).toBe('team');
  });

  it('rate limits', async () => {
    let refused = false;
    for (let i = 0; i < 5 && !refused; i++) refused = await t.call(owner, 'export_organisation', org).then(() => false, (e: Error) => /rate_limited/.test(e.message));
    expect(refused).toBe(true);
  });

  it('will not delete a paying organisation, then deletes everything', async () => {
    await expect(t.call(owner, 'delete_organisation', org, 'Acme')).rejects.toThrow(/cancel_subscription_first/);
    await t.call('service', 'apply_subscription', org, 'team', 'canceled', 'cus_test', 'sub_test', null, '2027-01-01T00:00:00Z');
    await expect(t.call(owner, 'delete_organisation', org, 'acme')).rejects.toThrow(/name_mismatch/);
    await t.call(owner, 'delete_organisation', org, 'Acme');
    for (const table of tables.slice(1)) expect((await t.db.query(`select 1 from public.${table} where org_id = $1`, [org])).rows, table).toEqual([]);
  });

  it('removes a person and their own organisation', async () => {
    await t.call(outsider, 'leave_everything');
    expect((await t.db.query('select 1 from public.organisations where id = $1', [other])).rows).toEqual([]);
  });
});
