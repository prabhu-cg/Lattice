import { RefreshCw, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { sync, type CloudClient, type CloudSession, type Link, type Organisation, type OrganisationDetail, type ProjectRoom } from '../../modules/cloud/index.ts';
import { can, publishBlock, type Conflict, type Side } from '../../modules/collaboration/index.ts';
import { openValue } from '../../modules/import/index.ts';
import type { Bundle } from '../../modules/specification/index.ts';
import { cloud, cloudEnabled } from '../cloud.ts';
import { links } from '../sharing.ts';
import { repository, type Apply } from '../store.ts';
import { Chip, SelectField, Table, plural, title } from '../ui.tsx';
import { useAction } from '../useAction.tsx';
import { SignIn } from './SignIn.tsx';

interface Props {
  bundle: Bundle;
  apply: Apply;
  /** Writes pending edits, then re-reads the stored project. */
  flush: () => Promise<void>;
  reload: () => Promise<void>;
}

const show = (value: unknown) => {
  if (value === undefined) return 'Removed';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > 160 ? `${text.slice(0, 160)}…` : text;
};
const field = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? '').trim();
const reviewChip = { open: 'neutral', approved: 'pass', changes_requested: 'warning', withdrawn: 'neutral' } as const;

export function Share({ bundle, apply, flush, reload }: Props) {
  const [state, setState] = useState<{ link?: Link; client?: CloudClient; session?: CloudSession; room?: ProjectRoom; org?: OrganisationDetail; teams?: Organisation[] }>();
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [choices, setChoices] = useState<Record<string, Side>>({});
  const { busy, run, notices, setError } = useAction();
  const localId = bundle.workspace.id;

  const load = useCallback(async () => {
    if (!cloudEnabled) return setState({});
    try {
      const [client, link] = await Promise.all([cloud(), links.get(localId)]);
      const session = await client.session();
      setState({ client, ...(link && { link }), ...(session && { session }) });
      if (!session) return;
      if (!link) {
        const teams = (await client.organisations(session.userId)).filter((t) => can(t.role, 'edit'));
        return setState({ client, session, teams });
      }
      const [room, org] = await Promise.all([client.room(link.projectId), client.organisation(link.orgId, session.userId)]);
      if (link.orgName !== org.name) await links.put({ ...link, orgName: org.name });
      setState({ link, client, session, room, org });
    } catch (error) {
      setState((previous) => previous ?? {});
      setError((error as Error).message);
    }
  }, [localId, setError]);
  useEffect(() => void load(), [load]);

  if (!state) return <p role="status">Opening…</p>;
  const { link, client, session, room, org, teams } = state;
  if (client && !session) {
    return (
      <>
        <div className="page-head"><h1>Share</h1></div>
        <p className="lead-line">{link ? `${link.orgName ? `Shared with ${link.orgName}` : 'This project is shared'}. Sign in to sync it. You can keep editing meanwhile.` : 'This project is only on this computer. To work on it with others, sign in with your email. A code is sent to you, with no password.'}</p>
        {notices}
        <SignIn client={client} onDone={() => void load()} />
      </>
    );
  }
  if (client && session && !link && teams) {
    return (
      <>
        <div className="page-head"><h1>Share</h1></div>
        <p className="lead-line">This project is only on this computer. Sharing puts a copy online for your team. Your copy stays here.</p>
        {notices}
        <ShareForm bundle={bundle} client={client} session={session} teams={teams} flush={flush} busy={busy} run={run} done={load} />
      </>
    );
  }
  if (!link || !client || !session || !room || !org) {
    return (
      <>
        <div className="page-head"><h1>Share</h1></div>
        {notices}
        <p className="empty-note">{cloudEnabled ? <>Sharing could not be loaded. Your local copy is unaffected. <button type="button" className="link" onClick={() => void load()}>Try again</button></> : 'Sharing is not set up in this copy of Lattice. This project works fully on its own.'}</p>
      </>
    );
  }

  const name = (id: string | null) => org.members.find((m) => m.user_id === id)?.display_name ?? 'Former member';
  const after = async (work: () => Promise<unknown>) => run(async () => { await work(); await load(); });

  const runSync = (chosen: Record<string, Side> = {}) => void run(async () => {
    await flush();
    const result = await sync(client.remote, repository, links, localId, { canEdit: can(org.role, 'edit'), choices: chosen });
    if (result.status === 'conflicts') {
      setConflicts(result.conflicts);
      setChoices(chosen);
      return;
    }
    if (result.status === 'invalid') throw new Error(`The two sets of changes do not fit together, so nothing was saved. ${result.problems.join(' ')}`);
    setConflicts([]);
    setChoices({});
    await reload();
    await load();
    return { 'up-to-date': 'Already up to date.', sent: 'Your changes are saved to the cloud.', received: 'Brought in the latest changes.', merged: 'Merged your changes with others’ and saved.' }[result.status];
  });

  const restore = (revision: number) => void run(async () => {
    const opened = openValue(await client.version(link.projectId, revision));
    if (!opened.ok || !opened.value.bundle) throw new Error('That revision could not be read.');
    const refused = apply({ ...opened.value.bundle, workspace: bundle.workspace });
    if (refused) throw new Error(refused);
    return `Revision ${revision} is loaded here. Sync to save it for everyone, or undo.`;
  });

  const post = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    void after(async () => { await client.addComment(link.projectId, field(form, 'target'), field(form, 'body')); form.reset(); });
  };
  const open = room.reviews.find((r) => r.status === 'open');
  // The database refuses self-approval; say so instead of offering it.
  const own = open && (open.requested_by === session.userId || room.history.some((h) => h.revision === open.revision && h.saved_by === session.userId));
  const blocked = publishBlock(org.role, room.revision, org.require_approval, room.reviews);
  const targetName = (id: string) => bundle.components.find((c) => c.id === id)?.name ?? 'Whole project';

  return (
    <>
      <div className="page-head">
        <h1>Share</h1>
        <div className="actions">
          {can(org.role, 'manageMembers') && <a className="btn btn--outline" href={`#/cloud/${org.id}/people`}><UserPlus size={16} aria-hidden="true" />Invite people</a>}
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => runSync()}><RefreshCw size={16} aria-hidden="true" />Sync</button>
        </div>
      </div>
      <p className="lead-line">Shared with <a href={`#/cloud/${org.id}`}>{org.name}</a>, revision {room.revision}{room.revision !== link.revision && '. There are newer changes to bring in'}. You are {org.role === 'editor' || org.role === 'owner' || org.role === 'admin' ? 'able to save' : `a ${org.role}`}.</p>
      {notices}

      {conflicts.length > 0 && (
        <form className="notice notice--warn" onSubmit={(e) => { e.preventDefault(); runSync(choices); }}>
          <strong>{plural(conflicts.length, 'conflict')}. Choose what to keep; nothing is saved until you do.</strong>
          {conflicts.map((c) => (
            <fieldset key={c.path}>
              <legend>{c.label}</legend>
              {(['mine', 'theirs'] as const).map((side) => (
                <label key={side} className="check"><input type="radio" name={c.path} required checked={choices[c.path] === side} onChange={() => setChoices({ ...choices, [c.path]: side })} /> {side === 'mine' ? 'Mine' : 'Theirs'}: {show(c[side])}</label>
              ))}
            </fieldset>
          ))}
          <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>Sync with these choices</button>
        </form>
      )}

      <section className="group" aria-labelledby="reviews">
        <h2 id="reviews">Review and approval</h2>
        {can(org.role, 'requestReview') && (
          <form className="inline inline--end" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; void after(async () => { await client.requestReview(link.projectId, field(form, 'title')); form.reset(); }); }}>
            <label className="field">Ask for a review of revision {room.revision}<input name="title" required maxLength={200} placeholder="What changed" /></label>
            <button type="submit" className="btn btn--outline" disabled={busy}>Request review</button>
          </form>
        )}
        {open && can(org.role, 'review') && (
          <form className="form" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const approve = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'approve'; void after(() => client.decideReview(open.id, approve, field(form, 'note'))); }}>
            <label className="field">Note on “{open.title}”<textarea name="note" rows={2} maxLength={4000} /></label>
            <div className="actions">
              {!own && <button type="submit" value="approve" className="btn btn--primary btn--sm" disabled={busy}>Approve revision {open.revision}</button>}
              <button type="submit" value="changes" className="btn btn--outline btn--sm" disabled={busy}>Request changes</button>
            </div>
            {own && <p className="hint">You saved or asked for this revision, so someone else has to approve it.</p>}
          </form>
        )}
        {room.reviews.length === 0 ? <p className="empty-note">No reviews yet.</p> : (
          <ul className="findings">{room.reviews.slice(0, 10).map((r) => (
            <li key={r.id}><strong>{r.title}</strong> <Chip kind={reviewChip[r.status]}>{title(r.status.replace('_', ' '))}</Chip><br /><span className="muted">Revision {r.revision}, asked by {name(r.requested_by)}{r.decided_by && `, decided by ${name(r.decided_by)}`}{r.note && `: ${r.note}`}</span></li>
          ))}</ul>
        )}
      </section>

      <section className="group" aria-labelledby="releases">
        <h2 id="releases">Releases</h2>
        {blocked ? <p className="muted">{blocked}</p> : (
          <form className="inline inline--end" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; void after(async () => { await client.publish(link.projectId, field(form, 'version'), field(form, 'notes')); form.reset(); }); }}>
            <label className="field">Version<input name="version" required pattern="\d+\.\d+\.\d+(-[0-9A-Za-z.\-]+)?" placeholder="1.0.0" /></label>
            <label className="field">Notes<input name="notes" maxLength={4000} /></label>
            <button type="submit" className="btn btn--primary" disabled={busy}>Publish revision {room.revision}</button>
          </form>
        )}
        {room.releases.length === 0 ? <p className="empty-note">Nothing published to the team yet.</p> : <Table label="Cloud releases" head={['Version', 'Revision', 'Notes']} rows={room.releases.map((r) => [r.version, r.revision, r.notes])} />}
      </section>

      <section className="group" aria-labelledby="comments">
        <h2 id="comments">Comments</h2>
        {can(org.role, 'comment') && (
          <form className="form" onSubmit={post}>
            <label className="field">About<select name="target"><option value="">Whole project</option>{bundle.components.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="field">Comment<textarea name="body" rows={3} required maxLength={4000} /></label>
            <button type="submit" className="btn btn--outline add" disabled={busy}>Comment</button>
          </form>
        )}
        {room.comments.length === 0 ? <p className="empty-note">No comments yet.</p> : (
          <ul className="findings">{room.comments.map((c) => (
            <li key={c.id}>
              <strong>{name(c.author)}</strong> <span className="muted">on {targetName(c.target)}</span> {c.resolved_at && <Chip kind="pass">Resolved</Chip>}<br />{c.body}
              {!c.resolved_at && can(org.role, 'comment') && <><br /><button type="button" className="link" onClick={() => void after(() => client.resolveComment(c.id))}>Resolve</button></>}
            </li>
          ))}</ul>
        )}
      </section>

      <section className="group" aria-labelledby="history">
        <h2 id="history">History</h2>
        <Table label="Change history" head={['Revision', 'Saved by', 'When', 'Restore']} rows={room.history.map((h) => [
          h.revision, name(h.saved_by), new Date(h.saved_at).toLocaleString(),
          can(org.role, 'edit') && h.revision !== room.revision ? <button key="r" type="button" className="btn btn--outline btn--sm" aria-label={`Restore revision ${h.revision}`} onClick={() => restore(h.revision)}>Restore</button> : '',
        ])} />
      </section>
      {session && <p className="muted footnote">Signed in as {session.email}.</p>}
    </>
  );
}

interface ShareFormProps {
  bundle: Bundle;
  client: CloudClient;
  session: CloudSession;
  teams: Organisation[];
  flush: () => Promise<void>;
  busy: boolean;
  run: (work: () => Promise<string | void>) => Promise<void>;
  done: () => Promise<void>;
}

/** One step: pick or name a team, and the project is shared with it. */
function ShareForm({ bundle, client, session, teams, flush, busy, run, done }: ShareFormProps) {
  const [team, setTeam] = useState(teams[0]?.id ?? '');
  const [workspaces, setWorkspaces] = useState<{ id: string; name: string }[]>([]);
  const [workspace, setWorkspace] = useState('');
  useEffect(() => {
    setWorkspaces([]);
    if (team) void client.organisation(team, session.userId).then((o) => setWorkspaces(o.workspaces), () => {});
  }, [client, session.userId, team]);

  const share = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    void run(async () => {
      await flush();
      const loaded = await repository.load(bundle.workspace.id);
      if (!loaded.ok) throw new Error(loaded.error.message);
      const orgId = team || (await client.createOrganisation(field(form, 'team'), field(form, 'you')));
      // If the upload fails, a retry must reuse the team just made.
      if (!team) setTeam(orgId);
      const org = await client.organisation(orgId, session.userId);
      const into = org.workspaces.find((w) => w.id === workspace) ?? org.workspaces[0]!;
      const projectId = await client.createProject(into.id, loaded.value.workspace.name, loaded.value);
      await links.put({ localId: bundle.workspace.id, projectId, orgId, orgName: org.name, remoteId: loaded.value.workspace.id, revision: 1, base: loaded.value });
      await done();
      return `${loaded.value.workspace.name} is now shared with ${org.name}.${org.members.length === 1 ? ' Invite people to work on it with you.' : ''}`;
    });
  };

  return (
    <form className="form" onSubmit={share}>
      {teams.length > 0 && <SelectField label="Team" value={team} options={[...teams.map((t): [string, string] => [t.id, t.name]), ['', 'A new team…']]} onChange={setTeam} />}
      {!team && (
        <>
          <label className="field">Team name<input name="team" required maxLength={80} /></label>
          <label className="field">Your name, as others will see it<input name="you" required maxLength={80} /></label>
        </>
      )}
      {team && workspaces.length > 1 && <SelectField label="Workspace" value={workspace || workspaces[0]!.id} options={workspaces.map((w) => [w.id, w.name])} onChange={setWorkspace} />}
      <button type="submit" className="btn btn--primary add" disabled={busy}>Share project</button>
    </form>
  );
}
