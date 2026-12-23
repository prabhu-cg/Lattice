import { ClipboardCopy, Download, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { checkout, type CloudClient, type CloudSession, type Organisation, type OrganisationDetail } from '../../modules/cloud/index.ts';
import { can, roles, roleSummary, type Role } from '../../modules/collaboration/index.ts';
import { cloudEnabled } from '../cloud.ts';
import { download } from '../download.ts';
import { forgetTeam, links } from '../sharing.ts';
import { repository } from '../store.ts';
import { Check, Chip, Confirm, Dialog, IconButton, SelectField, Table, Tabs, plural, title } from '../ui.tsx';
import { useAction } from '../useAction.tsx';
import { SignIn, useCloud } from './SignIn.tsx';

const field = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? '').trim();
const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
/** An invitation token stays after the #, so it is never sent to a web server. */
const inviteLink = (token: string) => `${location.origin}${location.pathname}#/cloud/join/${token}`;

const optional = 'Optional. Only needed to work with others: your projects work without an account.';

export function Cloud({ route }: { route: string[] }) {
  const { client, session, setSession, problem, refresh } = useCloud();
  useEffect(() => { document.title = 'Teams · Lattice'; }, []);

  if (!cloudEnabled || problem) {
    return (
      <>
        <h1>Teams</h1>
        <p className="lead">{problem ?? 'Sharing is not set up in this copy of Lattice. Everything else works without it.'}</p>
        <p><a href="#/">Back to projects</a></p>
      </>
    );
  }
  if (!client || session === undefined) return <p role="status">Opening…</p>;
  const [first, second] = route;
  if (!session) {
    return (
      <>
        <h1>{first === 'join' ? 'Join a team' : 'Teams'}</h1>
        <p className="lead">{first === 'join' ? 'Sign in with the address your invitation was sent to.' : optional}</p>
        <SignIn client={client} onDone={() => void refresh(client)} />
      </>
    );
  }
  if (first === 'join' && second) return <Join client={client} token={second} />;
  if (first) return <TeamView key={first} client={client} session={session} id={first} tab={tabs.find((t) => t.id === second)?.id ?? 'projects'} />;
  return <Home client={client} session={session} onSignedOut={() => setSession(null)} />;
}

function Join({ client, token }: { client: CloudClient; token: string }) {
  const { busy, run, notices } = useAction();
  return (
    <>
      <h1>Join a team</h1>
      {notices}
      <form className="form" onSubmit={(e) => { e.preventDefault(); const name = field(e.currentTarget, 'name'); void run(async () => { location.hash = `#/cloud/${await client.accept(token, name)}`; }); }}>
        <label className="field">Your name, as others will see it<input name="name" required maxLength={80} /></label>
        <button type="submit" className="btn btn--primary add" disabled={busy}>Accept invitation</button>
      </form>
    </>
  );
}

function Home({ client, session, onSignedOut }: { client: CloudClient; session: CloudSession; onSignedOut: () => void }) {
  const [all, setAll] = useState<Organisation[]>();
  const [deleting, setDeleting] = useState(false);
  const { run, notices, setError } = useAction();
  useEffect(() => void client.organisations(session.userId).then(setAll, (e: Error) => { setAll([]); setError(e.message); }), [client, session.userId, setError]);

  return (
    <>
      <div className="page-head"><h1>Teams</h1><button type="button" className="btn btn--outline" onClick={() => void run(async () => { await client.signOut(); onSignedOut(); })}>Sign out</button></div>
      <p className="lead-line">{optional} Signed in as {session.email}.</p>
      {notices}
      {all === undefined ? <p className="muted" role="status">Loading your teams…</p> : all.length === 0 ? <p className="empty-note">You are not in a team yet. To start one, open a <a href="#/">project</a> and choose Share. To join one, open your invitation link.</p> : (
        <ul className="projects">
          {all.map((o) => <li key={o.id}><a href={`#/cloud/${o.id}`}><strong>{o.name}</strong><span className="muted">{title(o.role)}</span></a></li>)}
        </ul>
      )}
      <section className="group">
        <h2>Your account</h2>
        <p className="muted">Deleting your account removes your sign-in and any team where you are the only member. Projects on this computer stay.</p>
        <button type="button" className="btn btn--outline btn--sm" onClick={() => setDeleting(true)}>Delete account</button>
      </section>
      {deleting && <Confirm title="Delete your account?" body={<p>Teams with no other members are deleted with all their projects. This cannot be undone.</p>} action="Delete account" onClose={() => setDeleting(false)} onConfirm={() => void run(async () => { await client.deleteAccount(); await forgetTeam(); onSignedOut(); })} />}
    </>
  );
}

const tabs = [{ id: 'projects', label: 'Projects' }, { id: 'people', label: 'People' }, { id: 'activity', label: 'Activity' }, { id: 'plan', label: 'Plan' }, { id: 'settings', label: 'Settings' }] as const;
type Tab = (typeof tabs)[number]['id'];

interface PaneProps {
  client: CloudClient;
  session: CloudSession;
  org: OrganisationDetail;
  run: (work: () => Promise<string | void>) => Promise<void>;
  busy: boolean;
  reload: () => Promise<void>;
}

function TeamView({ client, session, id, tab }: { client: CloudClient; session: CloudSession; id: string; tab: Tab }) {
  const [org, setOrg] = useState<OrganisationDetail>();
  const { busy, run, notices, setError } = useAction();
  const reload = useCallback(() => client.organisation(id, session.userId).then(setOrg, (e: Error) => setError(e.message)), [client, id, session.userId, setError]);
  useEffect(() => void reload(), [reload]);

  if (!org) return <>{notices}<p role="status">Opening…</p><p><a href="#/cloud">All teams</a></p></>;
  const props = { client, session, org, run, busy, reload };
  const shown = tabs.filter((t) => t.id !== 'activity' || can(org.role, 'viewAudit'));
  return (
    <>
      <p><a href="#/cloud">All teams</a></p>
      <div className="page-head"><h1>{org.name}</h1><Chip kind="neutral">{title(org.role)}</Chip></div>
      <Tabs label="Team" tabs={[...shown]} active={tab} onSelect={(t) => (location.hash = `#/cloud/${id}/${t}`)} />
      {notices}
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'projects' && <Projects {...props} />}
        {tab === 'people' && <People {...props} />}
        {tab === 'activity' && <Activity {...props} />}
        {tab === 'plan' && <Plan {...props} />}
        {tab === 'settings' && <OrgSettings {...props} />}
      </div>
    </>
  );
}

function Projects({ client, org, run, busy, reload }: PaneProps) {
  const many = org.workspaces.length > 1;
  const open = (projectId: string) => void run(async () => {
    const localId = await checkout(client.remote, repository, links, projectId);
    const link = await links.get(localId);
    if (link) await links.put({ ...link, orgName: org.name });
    location.hash = `#/p/${localId}/share`;
  });

  return (
    <>
      {org.workspaces.map((w) => {
        const projects = org.projects.filter((p) => p.workspace_id === w.id);
        return (
          <section className="group" key={w.id} aria-label={w.name}>
            {many && <h2>{w.name}</h2>}
            {many && can(org.role, 'manageWorkspaces') && (
              <details className="changes">
                <summary>Workspace settings</summary>
                <form className="inline inline--end" onSubmit={(e) => { e.preventDefault(); const name = field(e.currentTarget, 'rename'); void run(async () => { await client.renameWorkspace(w.id, name); await reload(); return 'Workspace renamed.'; }); }}>
                  <label className="field">Name<input name="rename" required maxLength={80} defaultValue={w.name} /></label>
                  <button type="submit" className="btn btn--outline" disabled={busy}>Rename</button>
                  {projects.length === 0 && <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => void run(async () => { await client.deleteWorkspace(w.id); await reload(); return 'Workspace deleted.'; })}>Delete empty workspace</button>}
                </form>
              </details>
            )}
            {projects.length === 0 ? <p className="empty-note">{many ? 'No projects in this workspace.' : 'No projects shared yet.'}</p> : (
              <ul className="projects">
                {projects.map((p) => (
                  <li key={p.id}>
                    <span className="export-name"><strong>{p.name}</strong><span className="muted">Revision {p.revision}, {date(p.updated_at)}</span></span>
                    <button type="button" className="btn btn--outline btn--sm" disabled={busy} aria-label={`Open ${p.name}`} onClick={() => open(p.id)}>Open</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {can(org.role, 'edit') && <p className="muted">To add a project, open it from <a href="#/">your projects</a> and choose Share.</p>}
    </>
  );
}

function People({ client, session, org, run, busy, reload }: PaneProps) {
  const [link, setLink] = useState<string>();
  const [leaving, setLeaving] = useState<OrganisationDetail['members'][number]>();
  const manage = can(org.role, 'manageMembers');
  const assignable = roles.filter((r) => r !== 'owner' || org.role === 'owner');
  const change = (member: string, role: Role) => void run(async () => { await client.setRole(org.id, member, role); await reload(); });

  return (
    <>
      <p className="lead-line">{org.members.length} of {org.plan.max_members} people on the {org.plan.name} plan.</p>
      <Table label="Members" head={['Name', 'Role', 'Remove']} rows={org.members.map((m) => [
        <span key="n">{m.display_name}{m.user_id === session.userId && <span className="muted"> (you)</span>}</span>,
        manage && assignable.includes(m.role) ? <SelectField key="r" bare label={`Role of ${m.display_name}`} value={m.role} options={assignable.map((r) => [r, title(r)])} onChange={(r) => change(m.user_id, r as Role)} /> : title(m.role),
        manage || m.user_id === session.userId ? <IconButton key="x" label={m.user_id === session.userId ? 'Leave this team' : `Remove ${m.display_name}`} onClick={() => setLeaving(m)}><Trash2 size={15} aria-hidden="true" /></IconButton> : '',
      ])} />
      <dl className="muted">{roles.map((r) => <div key={r}><dt><strong>{title(r)}</strong></dt><dd>{roleSummary[r]}</dd></div>)}</dl>
      {manage && (
        <form className="inline inline--end" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const email = field(form, 'email'); const role = field(form, 'role') as Role; void run(async () => { setLink(inviteLink(await client.invite(org.id, email, role))); form.reset(); }); }}>
          <label className="field">Invite by email<input name="email" type="email" required /></label>
          <label className="field">Role<select name="role" defaultValue="editor">{roles.filter((r) => r !== 'owner').map((r) => <option key={r} value={r}>{title(r)}</option>)}</select></label>
          <button type="submit" className="btn btn--primary" disabled={busy}>Create invitation</button>
        </form>
      )}
      {link && (
        <Dialog title="Send this link yourself" onClose={() => setLink(undefined)}>
          <p>Lattice does not email it. It works once, for that address only, for seven days, and is not shown again.</p>
          <label className="field">Invitation link<input readOnly value={link} onFocus={(e) => e.target.select()} /></label>
          <div className="dialog__actions"><button type="button" className="btn btn--primary" onClick={() => void navigator.clipboard.writeText(link)}><ClipboardCopy size={16} aria-hidden="true" />Copy link</button></div>
        </Dialog>
      )}
      {leaving && <Confirm title={leaving.user_id === session.userId ? `Leave ${org.name}?` : `Remove ${leaving.display_name}?`} body={<p>Access ends at once. Anything already saved stays with the team.</p>} action={leaving.user_id === session.userId ? 'Leave' : 'Remove'} onClose={() => setLeaving(undefined)} onConfirm={() => void run(async () => { await client.removeMember(org.id, leaving.user_id); if (leaving.user_id === session.userId) { await forgetTeam(org.id); location.hash = '#/cloud'; } else await reload(); })} />}
    </>
  );
}

function Activity({ org }: PaneProps) {
  const name = (id: string | null) => org.members.find((m) => m.user_id === id)?.display_name ?? (id ? 'Former member' : 'System');
  return org.activity.length === 0 ? <p className="empty-note">Nothing has happened yet.</p> : (
    <Table label="Audit log" head={['When', 'Who', 'What']} rows={org.activity.map((a) => [new Date(a.at).toLocaleString(), name(a.actor), title(a.action.replace(/[._]/g, ' '))])} />
  );
}

function Plan({ client, org, run, busy }: PaneProps) {
  const manage = can(org.role, 'manageBilling');
  const go = (action: 'checkout' | 'portal', plan?: string) => void run(async () => { location.assign((await client.billing(org.id, action, plan)).url); });
  const paid = org.plan.id !== 'free';
  return (
    <>
      <p className="notice"><strong>Test mode.</strong> No real money is taken. Prices are not decided yet.</p>
      <p className="lead-line">This team is on {org.plan.name}{org.subscription.status !== 'active' && `, ${org.subscription.status.replace('_', ' ')}`}. The local app is free and has none of these limits.</p>
      <Table label="Plans" head={['Plan', 'Workspaces', 'Projects', 'People', 'Choose']} rows={org.plans.map((p) => [
        p.name, p.max_workspaces, p.max_projects, p.max_members,
        p.id === org.plan.id ? <Chip key="c" kind="pass">Current</Chip> : manage && !paid && p.id !== 'free' ? <button key="c" type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={() => go('checkout', p.id)}>Choose {p.name}</button> : '',
      ])} />
      <p className="muted">{plural(org.workspaces.length, 'workspace')}, {plural(org.projects.length, 'project')}, {plural(org.members.length, 'person').replace('persons', 'people')} in use.</p>
      {manage && paid && <button type="button" className="btn btn--outline" disabled={busy} onClick={() => go('portal')}>Manage or cancel the subscription</button>}
      {!manage && <p className="muted">Only an owner can change the plan.</p>}
    </>
  );
}

function OrgSettings({ client, org, run, busy, reload }: PaneProps) {
  const [approval, setApproval] = useState(org.require_approval);
  const [name, setName] = useState(org.name);
  const [confirm, setConfirm] = useState('');
  return (
    <>
      {can(org.role, 'manageMembers') && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); void run(async () => { await client.updateOrganisation(org.id, name.trim(), approval); await reload(); return 'Settings saved.'; }); }}>
          <label className="field">Team name<input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} /></label>
          <Check label="Require an approval before publishing" checked={approval} onChange={setApproval} />
          <button type="submit" className="btn btn--primary add" disabled={busy}>Save settings</button>
        </form>
      )}
      {can(org.role, 'manageWorkspaces') && (
        <section className="group">
          <h2>Workspaces</h2>
          <p className="muted">Optional folders for grouping projects. They appear once there are two.</p>
          <form className="inline inline--end" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; void run(async () => { await client.createWorkspace(org.id, field(form, 'workspace')); form.reset(); await reload(); return 'Workspace added.'; }); }}>
            <label className="field">New workspace<input name="workspace" required maxLength={80} /></label>
            <button type="submit" className="btn btn--outline" disabled={busy}>Add workspace</button>
          </form>
        </section>
      )}
      {can(org.role, 'exportData') && (
        <section className="group">
          <h2>Export data</h2>
          <p className="muted">Everything the team stores, as one JSON file.</p>
          <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={() => void run(async () => { const data = await client.exportOrganisation(org.id); await download([{ name: `${org.name.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}-export.json`, contents: `${JSON.stringify(data, null, 2)}\n`, mediaType: 'application/json' }], 'export'); })}><Download size={16} aria-hidden="true" />Export team data</button>
        </section>
      )}
      {can(org.role, 'deleteOrganisation') && (
        <section className="group">
          <h2>Delete team</h2>
          <p className="muted">Removes its projects, history, releases and audit log for everyone. This cannot be undone. Cancel any paid plan first.</p>
          <label className="field">Type the team name to confirm<input value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
          <button type="button" className="btn btn--danger btn--sm" disabled={busy || confirm !== org.name} onClick={() => void run(async () => { await client.deleteOrganisation(org.id, confirm); await forgetTeam(org.id); location.hash = '#/cloud'; })}>Delete {org.name}</button>
        </section>
      )}
    </>
  );
}
