-- Lattice Cloud. Every table is private to an organisation. Signed-in users may
-- only read rows of organisations they belong to; all writes go through the
-- functions below, which check the role, the plan limits and the rate limit and
-- record an audit entry. Nothing here is needed by the local product.

create table public.plans (
  id text primary key,
  name text not null,
  max_workspaces integer not null,
  max_projects integer not null,
  max_members integer not null
);
insert into public.plans values
  ('free', 'Free', 1, 3, 3),
  ('team', 'Team', 10, 100, 25),
  ('business', 'Business', 100, 1000, 500);

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  require_approval boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.memberships (
  org_id uuid not null references public.organisations on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('owner', 'admin', 'editor', 'reviewer', 'viewer')),
  display_name text not null check (char_length(display_name) between 1 and 80),
  joined_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on public.memberships (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations on delete cascade,
  email text not null check (char_length(email) between 3 and 254),
  role text not null check (role in ('admin', 'editor', 'reviewer', 'viewer')),
  token_hash text not null unique,
  invited_by uuid references auth.users on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (id, org_id)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  workspace_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  bundle jsonb not null check (jsonb_typeof(bundle) = 'object' and pg_column_size(bundle) <= 5242880),
  revision integer not null default 1,
  updated_by uuid references auth.users on delete set null,
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, org_id) references public.workspaces (id, org_id) on delete cascade,
  unique (id, org_id)
);

create table public.project_versions (
  project_id uuid not null,
  org_id uuid not null,
  revision integer not null,
  bundle jsonb not null,
  message text not null default '' check (char_length(message) <= 500),
  saved_by uuid references auth.users on delete set null,
  saved_at timestamptz not null default now(),
  primary key (project_id, revision),
  foreign key (project_id, org_id) references public.projects (id, org_id) on delete cascade
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  project_id uuid not null,
  target text not null default '' check (char_length(target) <= 120),
  body text not null check (char_length(body) between 1 and 4000),
  author uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  foreign key (project_id, org_id) references public.projects (id, org_id) on delete cascade
);

create table public.review_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  project_id uuid not null,
  revision integer not null,
  title text not null check (char_length(title) between 1 and 200),
  status text not null default 'open' check (status in ('open', 'approved', 'changes_requested', 'withdrawn')),
  requested_by uuid references auth.users on delete set null,
  decided_by uuid references auth.users on delete set null,
  note text not null default '' check (char_length(note) <= 4000),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key (project_id, org_id) references public.projects (id, org_id) on delete cascade
);

create table public.releases (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  project_id uuid not null,
  version text not null check (version ~ '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z.-]+)?$'),
  revision integer not null,
  bundle jsonb not null,
  notes text not null default '' check (char_length(notes) <= 4000),
  published_by uuid references auth.users on delete set null,
  published_at timestamptz not null default now(),
  unique (project_id, version),
  foreign key (project_id, org_id) references public.projects (id, org_id) on delete cascade
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organisations on delete cascade,
  actor uuid references auth.users on delete set null,
  action text not null,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);
create index on public.audit_log (org_id, at desc);

create table public.subscriptions (
  org_id uuid primary key references public.organisations on delete cascade,
  plan_id text not null default 'free' references public.plans,
  status text not null default 'active',
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  current_period_end timestamptz,
  stripe_event_at timestamptz
);

create table public.rate_events (
  user_id uuid not null,
  action text not null,
  at timestamptz not null default now()
);
create index on public.rate_events (user_id, action, at);

-- Helpers ---------------------------------------------------------------------

create function public.role_of(org uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.memberships where org_id = org and user_id = auth.uid()
$$;

create function public.require_role(org uuid, allowed text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.role_of(org) = any (allowed), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end $$;

create function public.throttle(what text, per_minute integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from public.rate_events where user_id = auth.uid() and action = what and at < now() - interval '1 minute';
  if (select count(*) from public.rate_events where user_id = auth.uid() and action = what) >= per_minute then
    raise exception 'rate_limited';
  end if;
  insert into public.rate_events (user_id, action) values (auth.uid(), what);
end $$;

create function public.audit(org uuid, what text, detail jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (org_id, actor, action, detail) values (org, auth.uid(), what, detail)
$$;

-- Locks the organisation's subscription row, so two requests cannot both pass a limit.
create function public.plan_of(org uuid) returns public.plans
language plpgsql security definer set search_path = '' as $$
declare result public.plans; chosen text;
begin
  select case when status in ('active', 'trialing', 'past_due') then plan_id else 'free' end into chosen
    from public.subscriptions where org_id = org for update;
  select * into result from public.plans where id = coalesce(chosen, 'free');
  return result;
end $$;

create function public.project_org(project uuid, allowed text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  select org_id into org from public.projects where id = project;
  perform public.require_role(org, allowed);
  return org;
end $$;

-- Organisations and people ----------------------------------------------------

create function public.create_organisation(name text, display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  perform public.throttle('create_organisation', 3);
  if (select count(*) from public.memberships where user_id = auth.uid() and role = 'owner') >= 5 then raise exception 'limit_reached'; end if;
  insert into public.organisations (name) values (create_organisation.name) returning id into org;
  insert into public.memberships values (org, auth.uid(), 'owner', create_organisation.display_name);
  insert into public.subscriptions (org_id) values (org);
  insert into public.workspaces (org_id, name) values (org, 'Main');
  perform public.audit(org, 'organisation.created');
  return org;
end $$;

create function public.update_organisation(org uuid, name text, require_approval boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_role(org, array['owner', 'admin']);
  update public.organisations o set name = update_organisation.name, require_approval = update_organisation.require_approval where o.id = org;
  perform public.audit(org, 'organisation.updated', jsonb_build_object('require_approval', require_approval));
end $$;

create function public.create_invitation(org uuid, email text, role text) returns text
language plpgsql security definer set search_path = '' as $$
declare token text; allowance public.plans;
begin
  perform public.require_role(org, array['owner', 'admin']);
  perform public.throttle('invite', 20);
  allowance := public.plan_of(org);
  delete from public.invitations i where i.org_id = org and lower(i.email) = lower(create_invitation.email) and i.accepted_at is null;
  if (select count(*) from public.memberships m where m.org_id = org)
     + (select count(*) from public.invitations i where i.org_id = org and i.accepted_at is null and i.expires_at > now()) >= allowance.max_members then
    raise exception 'limit_reached';
  end if;
  token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.invitations (org_id, email, role, token_hash, invited_by)
    values (org, lower(create_invitation.email), create_invitation.role, encode(sha256(convert_to(token, 'UTF8')), 'hex'), auth.uid());
  perform public.audit(org, 'member.invited', jsonb_build_object('role', role));
  return token;
end $$;

create function public.accept_invitation(token text, display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare invite public.invitations;
begin
  perform public.throttle('accept', 10);
  select * into invite from public.invitations i
    where i.token_hash = encode(sha256(convert_to(accept_invitation.token, 'UTF8')), 'hex') and i.accepted_at is null and i.expires_at > now()
    for update;
  -- The link is only good for the address it was made for.
  if invite.id is null or lower(coalesce(auth.jwt() ->> 'email', '')) <> invite.email then
    raise exception 'invitation_invalid';
  end if;
  insert into public.memberships values (invite.org_id, auth.uid(), invite.role, accept_invitation.display_name)
    on conflict (org_id, user_id) do nothing;
  update public.invitations set accepted_at = now() where id = invite.id;
  perform public.audit(invite.org_id, 'member.joined', jsonb_build_object('role', invite.role));
  return invite.org_id;
end $$;

create function public.set_member_role(org uuid, member uuid, role text) returns void
language plpgsql security definer set search_path = '' as $$
declare current_role_name text;
begin
  perform public.require_role(org, array['owner', 'admin']);
  perform 1 from public.organisations where id = org for update;
  select m.role into current_role_name from public.memberships m where m.org_id = org and m.user_id = member;
  if current_role_name is null then raise exception 'not_found'; end if;
  if (current_role_name = 'owner' or role = 'owner') then perform public.require_role(org, array['owner']); end if;
  if current_role_name = 'owner' and role <> 'owner'
     and (select count(*) from public.memberships m where m.org_id = org and m.role = 'owner') = 1 then
    raise exception 'last_owner';
  end if;
  update public.memberships m set role = set_member_role.role where m.org_id = org and m.user_id = member;
  perform public.audit(org, 'member.role_changed', jsonb_build_object('member', member, 'role', role));
end $$;

create function public.remove_member(org uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare target text;
begin
  if member is distinct from auth.uid() then perform public.require_role(org, array['owner', 'admin']);
  else perform public.require_role(org, array['owner', 'admin', 'editor', 'reviewer', 'viewer']); end if;
  perform 1 from public.organisations where id = org for update;
  select m.role into target from public.memberships m where m.org_id = org and m.user_id = member;
  if target is null then raise exception 'not_found'; end if;
  if target = 'owner' then
    perform public.require_role(org, array['owner']);
    if (select count(*) from public.memberships m where m.org_id = org and m.role = 'owner') = 1 then raise exception 'last_owner'; end if;
  end if;
  delete from public.memberships m where m.org_id = org and m.user_id = member;
  perform public.audit(org, 'member.removed', jsonb_build_object('member', member));
end $$;

-- Workspaces and projects -----------------------------------------------------

create function public.create_workspace(org uuid, name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare allowance public.plans; made uuid;
begin
  perform public.require_role(org, array['owner', 'admin']);
  allowance := public.plan_of(org);
  if (select count(*) from public.workspaces w where w.org_id = org) >= allowance.max_workspaces then raise exception 'limit_reached'; end if;
  insert into public.workspaces (org_id, name) values (org, create_workspace.name) returning id into made;
  perform public.audit(org, 'workspace.created', jsonb_build_object('workspace', made));
  return made;
end $$;

create function public.rename_workspace(workspace uuid, name text) returns void
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  select w.org_id into org from public.workspaces w where w.id = workspace;
  perform public.require_role(org, array['owner', 'admin']);
  update public.workspaces w set name = rename_workspace.name where w.id = workspace;
  perform public.audit(org, 'workspace.renamed', jsonb_build_object('workspace', workspace));
end $$;

-- Only an empty workspace can go, so no project is ever deleted by accident.
create function public.delete_workspace(workspace uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  select w.org_id into org from public.workspaces w where w.id = workspace for update;
  perform public.require_role(org, array['owner', 'admin']);
  if exists (select 1 from public.projects p where p.workspace_id = workspace) then raise exception 'workspace_not_empty'; end if;
  delete from public.workspaces w where w.id = workspace;
  perform public.audit(org, 'workspace.deleted', jsonb_build_object('workspace', workspace));
end $$;

create function public.create_project(workspace uuid, name text, bundle jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare org uuid; allowance public.plans; made uuid;
begin
  select w.org_id into org from public.workspaces w where w.id = workspace;
  perform public.require_role(org, array['owner', 'admin', 'editor']);
  perform public.throttle('create_project', 20);
  allowance := public.plan_of(org);
  if (select count(*) from public.projects p where p.org_id = org) >= allowance.max_projects then raise exception 'limit_reached'; end if;
  insert into public.projects (org_id, workspace_id, name, bundle, updated_by)
    values (org, workspace, create_project.name, create_project.bundle, auth.uid()) returning id into made;
  insert into public.project_versions (project_id, org_id, revision, bundle, message, saved_by)
    values (made, org, 1, create_project.bundle, 'Created', auth.uid());
  perform public.audit(org, 'project.created', jsonb_build_object('project', made));
  return made;
end $$;

-- Optimistic concurrency: a save based on an old revision is refused, never applied over newer work.
create function public.save_project(project uuid, expected_revision integer, bundle jsonb, message text default '') returns integer
language plpgsql security definer set search_path = '' as $$
declare org uuid; next_revision integer;
begin
  org := public.project_org(project, array['owner', 'admin', 'editor']);
  perform public.throttle('save', 120);
  update public.projects p set bundle = save_project.bundle, revision = p.revision + 1, updated_by = auth.uid(), updated_at = now()
    where p.id = project and p.revision = expected_revision returning p.revision into next_revision;
  if next_revision is null then raise exception 'conflict'; end if;
  insert into public.project_versions (project_id, org_id, revision, bundle, message, saved_by)
    values (project, org, next_revision, save_project.bundle, save_project.message, auth.uid());
  -- Keep the last 200 saves; published releases are kept separately.
  delete from public.project_versions v where v.project_id = project and v.revision <= next_revision - 200;
  perform public.audit(org, 'project.saved', jsonb_build_object('project', project, 'revision', next_revision));
  return next_revision;
end $$;

create function public.delete_project(project uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  org := public.project_org(project, array['owner', 'admin']);
  delete from public.projects where id = project;
  perform public.audit(org, 'project.deleted', jsonb_build_object('project', project));
end $$;

-- Comments, reviews and releases ----------------------------------------------

create function public.add_comment(project uuid, target text, body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare org uuid; made uuid;
begin
  org := public.project_org(project, array['owner', 'admin', 'editor', 'reviewer']);
  perform public.throttle('comment', 30);
  insert into public.comments (org_id, project_id, target, body, author)
    values (org, project, add_comment.target, add_comment.body, auth.uid()) returning id into made;
  return made;
end $$;

create function public.resolve_comment(comment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  select c.org_id into org from public.comments c where c.id = comment;
  perform public.require_role(org, array['owner', 'admin', 'editor', 'reviewer']);
  update public.comments c set resolved_at = now() where c.id = comment;
end $$;

create function public.request_review(project uuid, title text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare org uuid; made uuid; current_revision integer;
begin
  org := public.project_org(project, array['owner', 'admin', 'editor']);
  perform public.throttle('request_review', 10);
  select p.revision into current_revision from public.projects p where p.id = project;
  update public.review_requests r set status = 'withdrawn' where r.project_id = project and r.status = 'open';
  insert into public.review_requests (org_id, project_id, revision, title, requested_by)
    values (org, project, current_revision, request_review.title, auth.uid()) returning id into made;
  perform public.audit(org, 'review.requested', jsonb_build_object('project', project, 'revision', current_revision));
  return made;
end $$;

create function public.decide_review(review uuid, approve boolean, note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare request public.review_requests;
begin
  select * into request from public.review_requests r where r.id = review for update;
  perform public.require_role(request.org_id, array['owner', 'admin', 'reviewer']);
  if request.status <> 'open' then raise exception 'review_closed'; end if;
  -- Nobody approves their own work, or work they saved.
  if approve and (request.requested_by = auth.uid() or exists (
       select 1 from public.project_versions v where v.project_id = request.project_id and v.revision = request.revision and v.saved_by = auth.uid())) then
    raise exception 'own_change';
  end if;
  update public.review_requests r set status = case when approve then 'approved' else 'changes_requested' end,
    decided_by = auth.uid(), decided_at = now(), note = decide_review.note where r.id = review;
  perform public.audit(request.org_id, case when approve then 'review.approved' else 'review.changes_requested' end,
    jsonb_build_object('project', request.project_id, 'revision', request.revision));
end $$;

create function public.publish_release(project uuid, version text, notes text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare org uuid; made uuid; current_project public.projects;
begin
  org := public.project_org(project, array['owner', 'admin']);
  perform public.throttle('publish', 10);
  select * into current_project from public.projects p where p.id = project for update;
  if (select o.require_approval from public.organisations o where o.id = org) and not exists (
       select 1 from public.review_requests r where r.project_id = project and r.revision = current_project.revision and r.status = 'approved') then
    raise exception 'approval_required';
  end if;
  insert into public.releases (org_id, project_id, version, revision, bundle, notes, published_by)
    values (org, project, publish_release.version, current_project.revision, current_project.bundle, publish_release.notes, auth.uid())
    returning id into made;
  perform public.audit(org, 'release.published', jsonb_build_object('project', project, 'version', version));
  return made;
end $$;

-- A published release never changes. It can only disappear with its project.
create function public.freeze_release() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.bundle, new.version, new.revision, new.notes, new.published_at) is distinct from (old.bundle, old.version, old.revision, old.notes, old.published_at) then
    raise exception 'release_is_immutable';
  end if;
  return new;
end $$;
create trigger releases_immutable before update on public.releases for each row execute function public.freeze_release();

-- Data export and deletion ----------------------------------------------------

create function public.export_organisation(org uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  perform public.require_role(org, array['owner', 'admin']);
  perform public.throttle('export', 3);
  select jsonb_build_object(
    'organisation', (select to_jsonb(o) from public.organisations o where o.id = org),
    'members', (select coalesce(jsonb_agg(to_jsonb(m) - 'org_id'), '[]') from public.memberships m where m.org_id = org),
    'workspaces', (select coalesce(jsonb_agg(to_jsonb(w)), '[]') from public.workspaces w where w.org_id = org),
    'projects', (select coalesce(jsonb_agg(to_jsonb(p)), '[]') from public.projects p where p.org_id = org),
    'versions', (select coalesce(jsonb_agg(to_jsonb(v)), '[]') from public.project_versions v where v.org_id = org),
    'comments', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.comments c where c.org_id = org),
    'reviews', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.review_requests r where r.org_id = org),
    'releases', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.releases r where r.org_id = org),
    'audit', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.audit_log a where a.org_id = org)
  ) into result;
  perform public.audit(org, 'organisation.exported');
  return result;
end $$;

create function public.delete_organisation(org uuid, confirm_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_role(org, array['owner']);
  if (select name from public.organisations where id = org) is distinct from confirm_name then raise exception 'name_mismatch'; end if;
  if exists (select 1 from public.subscriptions s where s.org_id = org and s.plan_id <> 'free' and s.status in ('active', 'trialing', 'past_due')) then
    raise exception 'cancel_subscription_first';
  end if;
  delete from public.organisations where id = org;
end $$;

-- Removes the caller's data. The account row itself is removed by the delete-account function.
create function public.leave_everything() returns void
language plpgsql security definer set search_path = '' as $$
declare mine record;
begin
  if auth.uid() is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  for mine in select org_id, role from public.memberships where user_id = auth.uid() loop
    if (select count(*) from public.memberships where org_id = mine.org_id) = 1 then
      perform public.delete_organisation(mine.org_id, (select name from public.organisations where id = mine.org_id));
    else
      perform public.remove_member(mine.org_id, auth.uid());
    end if;
  end loop;
  delete from public.rate_events where user_id = auth.uid();
end $$;

-- Billing. Only the Stripe webhook (service role) may call this.
create function public.apply_subscription(org uuid, plan text, new_status text, customer text, subscription text, period_end timestamptz, event_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.subscriptions s set plan_id = plan, status = new_status, stripe_customer_id = customer,
      stripe_subscription_id = subscription, current_period_end = period_end, stripe_event_at = event_at
    -- Stripe may deliver events late or twice; an older one never undoes a newer one.
    where s.org_id = org and (s.stripe_event_at is null or s.stripe_event_at <= event_at);
  if found then
    insert into public.audit_log (org_id, action, detail) values (org, 'billing.updated', jsonb_build_object('plan', plan, 'status', new_status));
  end if;
end $$;

-- Remembers which Stripe customer is an organisation's, before the first checkout.
create function public.link_customer(org uuid, customer text) returns void
language sql security definer set search_path = '' as $$
  update public.subscriptions set stripe_customer_id = customer where org_id = org and stripe_customer_id is null
$$;

-- Access ----------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['plans', 'organisations', 'memberships', 'invitations', 'workspaces', 'projects', 'project_versions',
    'comments', 'review_requests', 'releases', 'audit_log', 'subscriptions', 'rate_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

grant select on public.plans, public.organisations, public.memberships, public.workspaces, public.projects,
  public.project_versions, public.comments, public.review_requests, public.releases, public.audit_log to authenticated;
-- Neither the invitation token hash nor the Stripe identifiers are readable by clients.
grant select (id, org_id, email, role, expires_at, accepted_at) on public.invitations to authenticated;
grant select (org_id, plan_id, status, current_period_end) on public.subscriptions to authenticated;

create policy read on public.plans for select to authenticated using (true);
create policy read on public.organisations for select to authenticated using (public.role_of(id) is not null);
create policy read on public.memberships for select to authenticated using (public.role_of(org_id) is not null);
create policy read on public.invitations for select to authenticated using (public.role_of(org_id) in ('owner', 'admin'));
create policy read on public.workspaces for select to authenticated using (public.role_of(org_id) is not null);
create policy read on public.projects for select to authenticated using (public.role_of(org_id) is not null);
create policy read on public.project_versions for select to authenticated using (public.role_of(org_id) is not null);
create policy read on public.comments for select to authenticated using (public.role_of(org_id) is not null);
create policy read on public.review_requests for select to authenticated using (public.role_of(org_id) is not null);
create policy read on public.releases for select to authenticated using (public.role_of(org_id) is not null);
create policy read on public.audit_log for select to authenticated using (public.role_of(org_id) in ('owner', 'admin'));
create policy read on public.subscriptions for select to authenticated using (public.role_of(org_id) is not null);

-- Functions are closed by default, then opened one by one.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.role_of(uuid), public.create_organisation(text, text), public.update_organisation(uuid, text, boolean),
  public.create_invitation(uuid, text, text), public.accept_invitation(text, text), public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid), public.create_workspace(uuid, text), public.create_project(uuid, text, jsonb),
  public.save_project(uuid, integer, jsonb, text), public.delete_project(uuid), public.add_comment(uuid, text, text),
  public.resolve_comment(uuid), public.request_review(uuid, text), public.decide_review(uuid, boolean, text),
  public.publish_release(uuid, text, text), public.export_organisation(uuid), public.delete_organisation(uuid, text),
  public.leave_everything(), public.rename_workspace(uuid, text), public.delete_workspace(uuid)
  to authenticated;
grant execute on function public.apply_subscription(uuid, text, text, text, text, timestamptz, timestamptz),
  public.link_customer(uuid, text) to service_role;
