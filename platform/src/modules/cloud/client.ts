/**
 * The only code that talks to the cloud database. It holds no rules: every
 * permission and limit is enforced by the database. The anonymous key is meant
 * to be public; nothing else secret is ever in the browser.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Role } from '../collaboration/index.ts';
import type { Bundle } from '../specification/index.ts';
import type { Remote } from './sync.ts';

export class CloudError extends Error {}

const messages: Record<string, string> = {
  not_allowed: 'Your role does not allow that.',
  limit_reached: 'Your plan’s limit is reached.',
  rate_limited: 'Too many requests. Wait a minute and try again.',
  conflict: 'Someone else saved first. Sync and try again.',
  invitation_invalid: 'This invitation is used, expired or meant for a different email address.',
  last_owner: 'A team needs at least one owner.',
  approval_required: 'This revision needs an approval before it can be published.',
  own_change: 'Someone else has to approve your own changes.',
  review_closed: 'That review is already closed.',
  name_mismatch: 'The name does not match.',
  cancel_subscription_first: 'Cancel the paid plan first.',
  not_found: 'That no longer exists.',
  workspace_not_empty: 'Delete or move its projects first.',
};

export const explain = (error: { message?: string; code?: string } | null | undefined): string => {
  if (!error) return 'Something went wrong.';
  if (error.code === '23505') return 'That version has already been published.';
  if (error.code === '23514') return 'That value is too long, too large or not in the expected form.';
  return messages[error.message ?? ''] ?? error.message ?? 'Something went wrong.';
};

/** Why a sign-in code could not be sent, and what to do about it. */
export const explainSignIn = (error: { message: string; code?: string | undefined }): string => {
  if (error.code === 'over_email_send_rate_limit' || /email rate limit/i.test(error.message)) return 'No more sign-in emails can be sent for now. Try again in an hour. If you already have a code, you can enter it.';
  if (error.code === 'over_request_rate_limit' || /only request this after/i.test(error.message)) return 'A code was just requested. Wait a minute before asking for another.';
  if (error.code === 'email_address_not_authorized' || /not authorized/i.test(error.message)) return 'Sign-in email cannot be sent to this address yet. Whoever set up sharing needs to add an email provider.';
  return `The code could not be sent. ${error.message}`;
};

export interface Organisation {
  id: string;
  name: string;
  role: Role;
}

export interface Member {
  user_id: string;
  role: Role;
  display_name: string;
}

export interface OrganisationDetail extends Organisation {
  require_approval: boolean;
  members: Member[];
  workspaces: { id: string; name: string }[];
  projects: { id: string; name: string; workspace_id: string; revision: number; updated_at: string }[];
  plan: { id: string; name: string; max_workspaces: number; max_projects: number; max_members: number };
  plans: OrganisationDetail['plan'][];
  subscription: { plan_id: string; status: string; current_period_end: string | null };
  /** Empty unless the role may see it. */
  activity: { id: number; actor: string | null; action: string; at: string }[];
}

export interface ProjectRoom {
  orgId: string;
  revision: number;
  comments: { id: string; target: string; body: string; author: string | null; created_at: string; resolved_at: string | null }[];
  reviews: { id: string; revision: number; title: string; status: 'open' | 'approved' | 'changes_requested' | 'withdrawn'; requested_by: string | null; decided_by: string | null; note: string }[];
  releases: { id: string; version: string; revision: number; notes: string; published_at: string }[];
  history: { revision: number; message: string; saved_by: string | null; saved_at: string }[];
}

export interface SharedProject {
  id: string;
  name: string;
  team: string;
}

export interface CloudSession {
  userId: string;
  email: string;
}

export type CloudClient = ReturnType<typeof cloudClient>;

export function cloudClient(db: SupabaseClient) {
  const value = <T>({ data, error }: { data: unknown; error: { message: string; code?: string } | null }): T => {
    if (error) throw new CloudError(explain(error));
    return data as T;
  };
  const call = async <T = void>(fn: string, args: Record<string, unknown> = {}) => value<T>(await db.rpc(fn, args));
  const invoke = async <T>(name: string, body: Record<string, unknown>): Promise<T> => {
    const { data, error } = await db.functions.invoke(name, { body });
    if (error) {
      const detail = await (error as { context?: Response }).context?.json().catch(() => undefined);
      throw new CloudError((detail as { error?: string } | undefined)?.error ?? 'That service could not be reached.');
    }
    return data as T;
  };

  const remote: Remote = {
    load: async (projectId) => {
      const row = value<{ bundle: unknown; revision: number; org_id: string }>(await db.from('projects').select('bundle, revision, org_id').eq('id', projectId).single());
      return { bundle: row.bundle, revision: row.revision, orgId: row.org_id };
    },
    save: async (project, expected_revision, bundle, message) => {
      const { data, error } = await db.rpc('save_project', { project, expected_revision, bundle, message });
      if (error?.message === 'conflict') return undefined;
      return value<number>({ data, error });
    },
  };

  return {
    remote,
    async session(): Promise<CloudSession | undefined> {
      const user = (await db.auth.getSession()).data.session?.user;
      return user && { userId: user.id, email: user.email ?? '' };
    },
    /** Emails a one-time code, so no password is ever handled. */
    async requestCode(email: string) {
      const { error } = await db.auth.signInWithOtp({ email });
      if (error) throw new CloudError(explainSignIn(error));
    },
    async verifyCode(email: string, code: string) {
      const { error } = await db.auth.verifyOtp({ email, token: code, type: 'email' });
      if (error) throw new CloudError('That code is wrong or has expired.');
    },
    signOut: async () => void (await db.auth.signOut()),

    async organisations(userId: string): Promise<Organisation[]> {
      const rows = value<{ role: Role; organisations: { id: string; name: string } }[]>(await db.from('memberships').select('role, organisations(id, name)').eq('user_id', userId));
      return rows.map((r) => ({ ...r.organisations, role: r.role })).sort((a, b) => a.name.localeCompare(b.name));
    },
    async organisation(id: string, userId: string): Promise<OrganisationDetail> {
      const [org, members, workspaces, projects, plans, subscription, activity] = await Promise.all([
        db.from('organisations').select('id, name, require_approval').eq('id', id).single(),
        db.from('memberships').select('user_id, role, display_name').eq('org_id', id),
        db.from('workspaces').select('id, name').eq('org_id', id).order('created_at'),
        db.from('projects').select('id, name, workspace_id, revision, updated_at').eq('org_id', id).order('name'),
        db.from('plans').select('*').order('max_projects'),
        db.from('subscriptions').select('plan_id, status, current_period_end').eq('org_id', id).single(),
        db.from('audit_log').select('id, actor, action, at').eq('org_id', id).order('at', { ascending: false }).limit(50),
      ]);
      const list = value<OrganisationDetail['plan'][]>(plans);
      const sub = value<OrganisationDetail['subscription']>(subscription);
      const people = value<Member[]>(members);
      const paid = ['active', 'trialing', 'past_due'].includes(sub.status) ? sub.plan_id : 'free';
      return {
        ...value<{ id: string; name: string; require_approval: boolean }>(org),
        role: people.find((m) => m.user_id === userId)?.role ?? 'viewer',
        members: people,
        workspaces: value(workspaces),
        projects: value(projects),
        plans: list,
        plan: list.find((p) => p.id === paid)!,
        subscription: sub,
        activity: value(activity),
      };
    },
    /** Every project this person can open. The database returns only their teams' rows. */
    async sharedProjects(): Promise<SharedProject[]> {
      const [projects, teams] = await Promise.all([db.from('projects').select('id, name, org_id').order('name'), db.from('organisations').select('id, name')]);
      const names = new Map(value<{ id: string; name: string }[]>(teams).map((t) => [t.id, t.name]));
      return value<{ id: string; name: string; org_id: string }[]>(projects).map((p) => ({ id: p.id, name: p.name, team: names.get(p.org_id) ?? 'a team' }));
    },
    createOrganisation: (name: string, display_name: string) => call<string>('create_organisation', { name, display_name }),
    updateOrganisation: (org: string, name: string, require_approval: boolean) => call('update_organisation', { org, name, require_approval }),
    invite: (org: string, email: string, role: Role) => call<string>('create_invitation', { org, email, role }),
    accept: (token: string, display_name: string) => call<string>('accept_invitation', { token, display_name }),
    setRole: (org: string, member: string, role: Role) => call('set_member_role', { org, member, role }),
    removeMember: (org: string, member: string) => call('remove_member', { org, member }),
    createWorkspace: (org: string, name: string) => call<string>('create_workspace', { org, name }),
    renameWorkspace: (workspace: string, name: string) => call('rename_workspace', { workspace, name }),
    deleteWorkspace: (workspace: string) => call('delete_workspace', { workspace }),
    createProject: (workspace: string, name: string, bundle: Bundle) => call<string>('create_project', { workspace, name, bundle }),
    deleteProject: (project: string) => call('delete_project', { project }),

    async room(project: string): Promise<ProjectRoom> {
      const [head, comments, reviews, releases, history] = await Promise.all([
        db.from('projects').select('org_id, revision').eq('id', project).single(),
        db.from('comments').select('id, target, body, author, created_at, resolved_at').eq('project_id', project).order('created_at'),
        db.from('review_requests').select('id, revision, title, status, requested_by, decided_by, note').eq('project_id', project).order('created_at', { ascending: false }),
        db.from('releases').select('id, version, revision, notes, published_at').eq('project_id', project).order('published_at', { ascending: false }),
        db.from('project_versions').select('revision, message, saved_by, saved_at').eq('project_id', project).order('revision', { ascending: false }).limit(30),
      ]);
      const { org_id, revision } = value<{ org_id: string; revision: number }>(head);
      return { orgId: org_id, revision, comments: value(comments), reviews: value(reviews), releases: value(releases), history: value(history) };
    },
    async version(project: string, revision: number): Promise<unknown> {
      return value<{ bundle: unknown }>(await db.from('project_versions').select('bundle').eq('project_id', project).eq('revision', revision).single()).bundle;
    },
    addComment: (project: string, target: string, body: string) => call('add_comment', { project, target, body }),
    resolveComment: (comment: string) => call('resolve_comment', { comment }),
    requestReview: (project: string, title: string) => call('request_review', { project, title }),
    decideReview: (review: string, approve: boolean, note: string) => call('decide_review', { review, approve, note }),
    publish: (project: string, version: string, notes: string) => call('publish_release', { project, version, notes }),

    exportOrganisation: (org: string) => call<unknown>('export_organisation', { org }),
    deleteOrganisation: (org: string, confirm_name: string) => call('delete_organisation', { org, confirm_name }),
    async deleteAccount() {
      await invoke('delete-account', {});
      await db.auth.signOut({ scope: 'local' });
    },
    billing: (org: string, action: 'checkout' | 'portal', plan?: string) => invoke<{ url: string }>('billing', { org, action, plan }),
  };
}

export const cloudConfig = (url: string | undefined, anonKey: string | undefined) => {
  if (!url || !anonKey) return undefined;
  // A service key bypasses every access rule, so refuse to run with one.
  if (anonKey.startsWith('sb_secret_')) return undefined;
  try {
    const payload = anonKey.split('.')[1];
    if (payload && JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role') return undefined;
  } catch { /* not a JWT; publishable keys are not */ }
  return { url, anonKey };
};
