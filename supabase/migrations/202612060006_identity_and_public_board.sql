-- Run after 005 and supabase/storage.sql.
--  1. Retires the anon "shared Supabase demo" RPCs that trusted an actor_id sent by the
--     browser. Every live read and write now goes through resolveai_account_* and takes
--     the caller's identity from the Supabase Auth JWT (auth.uid()). The sample workspace
--     still exists, but only in the visitor's own browser (localStorage).
--  2. Lets admins publish reviewed, anonymized summaries of open and in-progress work
--     to the public Community Issues board (spec section 7), and unpublish them.
--  3. Adds staff provisioning: admins invite organization or admin accounts by email.
--  4. Lets admins edit a department's name, category, description and contact email.
--  5. Lets requesters edit a report while it is still Submitted, and withdraw it
--     before a department is assigned.
-- Requires email confirmation to stay enabled in Supabase Auth (the default), because
-- an invitation is claimed by the account that proves it owns the invited address.
begin;

-- 1. No browser-supplied identity anywhere --------------------------------------------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as signature from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'resolveai\_demo\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.signature);
  end loop;
end $$;
revoke all on all tables in schema resolveai_demo from public, anon, authenticated;
revoke usage on schema resolveai_demo from public, anon, authenticated;
drop policy if exists "resolveai demo evidence upload" on storage.objects;
drop policy if exists "resolveai demo evidence read" on storage.objects;

-- 2. Public board -----------------------------------------------------------------------
create or replace function resolveai_workspace.unsafe_public_summary(item resolveai_workspace.complaints, summary text)
returns text language plpgsql stable set search_path = '' as $$
declare reporter resolveai_workspace.profiles; words text[] := regexp_split_to_array(lower(summary), '[^a-z0-9]+');
begin
  if length(trim(coalesce(summary, ''))) not between 10 and 200 then return 'Write a public summary of 10 to 200 characters.'; end if;
  if summary ~* '[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z0-9.-]+' or summary ~* 'https?://|www\.' then
    return 'Remove email addresses and links from the public summary.'; end if;
  if summary ~ '[0-9][0-9 ()+.-]{5,}[0-9]' then return 'Remove phone numbers and long reference numbers from the public summary.'; end if;
  select * into reporter from resolveai_workspace.profiles where id = item.citizen_id;
  if exists(select 1 from regexp_split_to_table(lower(coalesce(reporter.full_name, '')), '[^a-z0-9]+') n
      where length(n) >= 3 and n = any(words)) then
    return 'Remove the reporter''s name from the public summary.'; end if;
  if length(trim(item.location_text)) >= 4 and position(lower(trim(item.location_text)) in lower(summary)) > 0 then
    return 'Use a generalized area instead of the exact reported location.'; end if;
  if length(item.title) >= 12 and position(lower(trim(item.title)) in lower(summary)) > 0 then
    return 'Rewrite the summary instead of copying the reporter''s title.'; end if;
  return null;
end $$;

create or replace function resolveai_workspace.publish_issue(actor_id uuid, record_id uuid, zone text, summary text)
returns void language plpgsql security definer set search_path = '' as $$
declare item resolveai_workspace.complaints; problem text;
begin
  if not exists(select 1 from resolveai_workspace.profiles where id = actor_id and role = 'admin') then
    raise exception 'Operations admin required' using errcode = '42501'; end if;
  select * into strict item from resolveai_workspace.complaints where id = record_id for update;
  if item.status in ('Submitted', 'Rejected', 'Needs More Information') then
    raise exception 'Review the complaint before publishing it'; end if;
  if zone is null or zone not in ('Academic buildings', 'Residential grounds', 'Commercial campus', 'Shared outdoor areas') then
    raise exception 'Select a general public area'; end if;
  problem := resolveai_workspace.unsafe_public_summary(item, summary);
  if problem is not null then raise exception '%', problem; end if;
  update resolveai_workspace.complaints set is_public = true, public_location = zone, public_summary = trim(summary) where id = item.id;
  insert into resolveai_workspace.complaint_updates(complaint_id, updated_by, previous_status, new_status, remarks)
    values(item.id, actor_id, item.status, item.status,
      case when item.is_public then 'Public board entry updated.' else 'Anonymized summary published to the community board.' end);
end $$;

create or replace function resolveai_workspace.unpublish_issue(actor_id uuid, record_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare item resolveai_workspace.complaints;
begin
  if not exists(select 1 from resolveai_workspace.profiles where id = actor_id and role = 'admin') then
    raise exception 'Operations admin required' using errcode = '42501'; end if;
  select * into strict item from resolveai_workspace.complaints where id = record_id for update;
  if not item.is_public then return; end if;
  update resolveai_workspace.complaints set is_public = false where id = item.id;
  insert into resolveai_workspace.complaint_updates(complaint_id, updated_by, previous_status, new_status, remarks)
    values(item.id, actor_id, item.status, item.status, 'Removed from the community board.');
end $$;

-- Only the six approved fields leave the database. Rejected or withdrawn reports drop off.
create or replace function public.resolveai_community_issues()
returns table(category text, generalized_location text, priority text, submission_date date, current_status text, anonymized_summary text)
language sql stable security definer set search_path = '' as $$
  select c.category, c.public_location, c.priority, (c.created_at at time zone 'UTC')::date, c.status, c.public_summary
  from resolveai_workspace.complaints c
  where c.is_public and c.status <> 'Rejected'
    and c.public_location in ('Academic buildings', 'Residential grounds', 'Commercial campus', 'Shared outdoor areas')
    and length(trim(coalesce(c.public_summary, ''))) > 0
  order by 4 desc, c.updated_at desc
$$;

-- 3. Staff provisioning ------------------------------------------------------------------
create table if not exists resolveai_workspace.account_invites (
  email text primary key check (email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  full_name text not null check (length(full_name) between 1 and 100),
  role text not null check (role in ('organization', 'admin')),
  organization_id uuid references resolveai_workspace.organizations,
  invited_by uuid not null references resolveai_workspace.profiles,
  created_at timestamptz not null default now(),
  check ((role = 'organization') = (organization_id is not null))
);
alter table resolveai_workspace.account_invites enable row level security;
revoke all on resolveai_workspace.account_invites from public, anon, authenticated;

create or replace function resolveai_workspace.manage_account(actor_id uuid, account jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  action text := account->>'action';
  mail text := lower(trim(coalesce(account->>'email', '')));
  label text := trim(coalesce(account->>'full_name', ''));
  next_role text := account->>'role';
  team uuid := nullif(account->>'organization_id', '')::uuid;
  target resolveai_workspace.profiles;
begin
  perform pg_advisory_xact_lock(40260602);
  if not exists(select 1 from resolveai_workspace.profiles where id = actor_id and role = 'admin') then
    raise exception 'Operations admin required' using errcode = '42501'; end if;
  if action in ('invite', 'set_role') then
    if next_role not in ('citizen', 'organization', 'admin') or (action = 'invite' and next_role = 'citizen') then
      raise exception 'Choose an organization or admin role'; end if;
    if next_role = 'organization' and not exists(select 1 from resolveai_workspace.organizations where id = team and is_active) then
      raise exception 'Choose an active department for an organization account'; end if;
    if next_role <> 'organization' then team := null; end if;
  end if;
  if action = 'invite' then
    if mail !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(mail) > 200 then raise exception 'Enter a valid email address'; end if;
    if length(label) not between 1 and 100 then raise exception 'Enter the person''s name'; end if;
    -- Change the role directly only when the address belongs to an account that has
    -- confirmed it. An unconfirmed sign-up keeps the invitation pending until it confirms.
    select p.* into target from resolveai_workspace.profiles p join auth.users u on u.id = p.id
      where lower(p.email) = mail and u.email_confirmed_at is not null;
    if found then
      if target.id = actor_id then raise exception 'You cannot change your own role'; end if;
      update resolveai_workspace.profiles set role = next_role, organization_id = team, updated_at = now() where id = target.id;
      delete from resolveai_workspace.account_invites where email = mail;
    else
      insert into resolveai_workspace.account_invites(email, full_name, role, organization_id, invited_by)
        values(mail, label, next_role, team, actor_id)
        on conflict(email) do update set full_name = excluded.full_name, role = excluded.role,
          organization_id = excluded.organization_id, invited_by = excluded.invited_by, created_at = now();
    end if;
  elsif action = 'revoke_invite' then
    delete from resolveai_workspace.account_invites where email = mail;
  elsif action = 'set_role' then
    select * into strict target from resolveai_workspace.profiles where id = (account->>'profile_id')::uuid for update;
    if target.id = actor_id then raise exception 'You cannot change your own role'; end if;
    if next_role <> 'citizen' and not exists(select 1 from auth.users where id = target.id and email_confirmed_at is not null) then
      raise exception 'This account has not confirmed its email yet'; end if;
    update resolveai_workspace.profiles set role = next_role, organization_id = team, updated_at = now() where id = target.id;
  else raise exception 'Unknown account action';
  end if;
end $$;

-- Claim a pending invitation once the address is confirmed by Supabase Auth.
create or replace function public.resolveai_account_profile() returns jsonb language plpgsql security definer set search_path = '' as $$
declare account resolveai_workspace.profiles; invite resolveai_workspace.account_invites; confirmed boolean;
begin
  insert into resolveai_workspace.profiles(id, full_name, email, role)
    select u.id, coalesce(nullif(left(trim(u.raw_user_meta_data->>'full_name'), 100), ''), split_part(u.email, '@', 1)), u.email, 'citizen'
    from auth.users u where u.id = auth.uid()
    on conflict(id) do update set email = excluded.email returning * into account;
  if account.id is null then raise exception 'Sign in to open your workspace' using errcode = '42501'; end if;
  select u.email_confirmed_at is not null into confirmed from auth.users u where u.id = account.id;
  if confirmed then
    delete from resolveai_workspace.account_invites where email = lower(account.email) returning * into invite;
    if invite.email is not null then
      update resolveai_workspace.profiles set role = invite.role, organization_id = invite.organization_id,
        full_name = invite.full_name, updated_at = now() where id = account.id returning * into account;
    end if;
  end if;
  return to_jsonb(account);
end $$;

-- 4. Department management ---------------------------------------------------------------
create or replace function resolveai_workspace.manage_department(actor_id uuid, department jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  dept_id uuid := (department->>'id')::uuid;
  label text := trim(coalesce(department->>'name', ''));
  about text := nullif(trim(coalesce(department->>'description', '')), '');
  mail text := nullif(lower(trim(coalesce(department->>'contact_email', ''))), '');
begin
  perform pg_advisory_xact_lock(40260601);
  if not exists(select 1 from resolveai_workspace.profiles where id = actor_id and role = 'admin') then
    raise exception 'Select an operations admin account' using errcode = '42501'; end if;
  if department->>'action' in ('add', 'update') then
    if length(label) not between 1 and 100 or coalesce(department->>'category', '') not in
      ('Water and Sanitation', 'Waste Management', 'Electrical', 'Roads and Facilities', 'General Facilities') then
      raise exception 'Enter a department name and service category'; end if;
    if length(coalesce(about, '')) > 500 then raise exception 'Keep the description within 500 characters'; end if;
    if mail is not null and (mail !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(mail) > 200) then
      raise exception 'Enter a valid contact email'; end if;
    if exists(select 1 from resolveai_workspace.organizations where lower(name) = lower(label) and id <> dept_id) then
      raise exception 'Department name already exists'; end if;
  end if;
  if department->>'action' = 'add' then
    insert into resolveai_workspace.organizations(id, name, category, description, contact_email)
      values(dept_id, label, department->>'category', about, mail);
  elsif department->>'action' = 'update' then
    update resolveai_workspace.organizations set name = label, category = department->>'category',
      description = about, contact_email = mail where id = dept_id;
    if not found then raise exception 'Unknown department'; end if;
  elsif department->>'action' = 'set_active' and jsonb_typeof(department->'active') = 'boolean' then
    update resolveai_workspace.organizations set is_active = (department->>'active')::boolean where id = dept_id;
    if not found then raise exception 'Unknown department'; end if;
  else raise exception 'Unknown department action';
  end if;
end $$;

-- 5. Requester edit and withdraw ---------------------------------------------------------
create or replace function resolveai_workspace.edit_report(actor_id uuid, record_id uuid, expected_updated_at timestamptz, draft jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  item resolveai_workspace.complaints; analysis jsonb := draft->'analysis'; recommendation uuid; stamp timestamptz;
  lat float8 := (draft->>'latitude')::float8; lon float8 := (draft->>'longitude')::float8;
begin
  perform pg_advisory_xact_lock_shared(40260601);
  select * into item from resolveai_workspace.complaints where id = record_id and citizen_id = actor_id for update;
  if not found then raise exception 'Requester does not own this report' using errcode = '42501'; end if;
  if item.status <> 'Submitted' then raise exception 'Operations has started reviewing this report. Add details when asked instead.'; end if;
  if item.updated_at is distinct from expected_updated_at then raise exception 'Report changed. Refresh before editing.'; end if;
  if length(trim(coalesce(draft->>'title', ''))) not between 1 and 140
     or length(trim(coalesce(draft->>'description', ''))) not between 1 and 4000
     or length(trim(coalesce(draft->>'location', ''))) not between 1 and 200 then
    raise exception 'Enter a valid title, description and location'; end if;
  if (lat is null) <> (lon is null) or (lat is not null and (lat not between -90 and 90 or lon not between -180 and 180)) then
    raise exception 'Enter both latitude and longitude within range'; end if;
  if coalesce(analysis->>'priority', '') not in ('Low', 'Medium', 'High')
     or coalesce(analysis->>'category', '') not in ('Water and Sanitation', 'Waste Management', 'Electrical', 'Roads and Facilities', 'General Facilities') then
    raise exception 'Invalid triage recommendation'; end if;
  select id into recommendation from resolveai_workspace.organizations
    where id = nullif(analysis->>'suggested_organization_id', '')::uuid and is_active and lower(category) = lower(analysis->>'category');
  stamp := greatest(clock_timestamp(), item.updated_at + interval '1 millisecond');
  update resolveai_workspace.complaints set title = trim(draft->>'title'), description = trim(draft->>'description'),
    location_text = trim(draft->>'location'), latitude = lat, longitude = lon, category = analysis->>'category',
    subcategory = left(analysis->>'subcategory', 100), priority = analysis->>'priority', ai_summary = left(analysis->>'summary', 240),
    ai_suggested_organization_id = recommendation, updated_at = stamp where id = item.id;
  insert into resolveai_workspace.complaint_updates(complaint_id, updated_by, previous_status, new_status, remarks, created_at)
    values(item.id, actor_id, item.status, item.status, 'Requester edited the report. Triage was refreshed.', stamp);
end $$;

create or replace function resolveai_workspace.withdraw_report(actor_id uuid, record_id uuid, expected_updated_at timestamptz, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare item resolveai_workspace.complaints; stamp timestamptz; note text := trim(coalesce(reason, ''));
begin
  perform pg_advisory_xact_lock_shared(40260601);
  select * into item from resolveai_workspace.complaints where id = record_id and citizen_id = actor_id for update;
  if not found then raise exception 'Requester does not own this report' using errcode = '42501'; end if;
  if item.status not in ('Submitted', 'Under Review', 'Needs More Information') then
    raise exception 'A department is already working on this report, so it can no longer be withdrawn.'; end if;
  if item.updated_at is distinct from expected_updated_at then raise exception 'Report changed. Refresh before withdrawing.'; end if;
  if length(note) > 500 then raise exception 'Keep the reason within 500 characters'; end if;
  stamp := greatest(clock_timestamp(), item.updated_at + interval '1 millisecond');
  update resolveai_workspace.complaints set status = 'Rejected', is_public = false, updated_at = stamp where id = item.id;
  insert into resolveai_workspace.complaint_updates(complaint_id, updated_by, previous_status, new_status, remarks, created_at)
    values(item.id, actor_id, item.status, 'Rejected', trim('Withdrawn by the requester. ' || note), stamp);
end $$;

-- Load: admins also receive the staff roster and pending invitations ----------------------
create or replace function public.resolveai_account_load() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor resolveai_workspace.profiles; result jsonb;
begin
  select * into strict actor from resolveai_workspace.profiles where id = auth.uid();
  with visible as materialized (select * from resolveai_workspace.complaints where actor.role = 'admin'
    or citizen_id = actor.id or assigned_organization_id = actor.organization_id),
  updates as (select u.* from resolveai_workspace.complaint_updates u join visible c on c.id = u.complaint_id),
  evidence as (select e.* from resolveai_workspace.complaint_evidence e join visible c on c.id = e.complaint_id
    where actor.role <> 'citizen' or e.evidence_type <> 'Resolution' or
      (c.status = 'Resolved' and exists(select 1 from updates u where u.complaint_id = c.id and u.previous_status = 'Resolution Submitted' and u.new_status = 'Resolved')
        and not exists(select 1 from updates r where r.complaint_id = c.id and r.previous_status = 'Resolution Submitted' and r.new_status = 'In Progress' and r.created_at >= e.created_at))),
  actors as (select p.id, p.full_name, p.role from resolveai_workspace.profiles p where p.id = actor.id or exists(select 1 from updates u where u.updated_by = p.id))
  select jsonb_build_object('organizations', coalesce((select jsonb_agg(o order by o.name) from resolveai_workspace.organizations o), '[]'),
    'profiles', coalesce((select jsonb_agg(p) from actors p), '[]'), 'complaints', coalesce((select jsonb_agg(c) from visible c), '[]'),
    'complaint_updates', coalesce((select jsonb_agg(u) from updates u), '[]'), 'complaint_evidence', coalesce((select jsonb_agg(e) from evidence e), '[]'),
    'staff', case when actor.role = 'admin' then coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'full_name', s.full_name, 'email', s.email,
        'role', s.role, 'organization_id', s.organization_id) order by s.role, s.full_name)
      from resolveai_workspace.profiles s where s.role <> 'citizen'), '[]') else '[]' end,
    'account_invites', case when actor.role = 'admin' then coalesce((select jsonb_agg(i order by i.created_at desc)
      from resolveai_workspace.account_invites i), '[]') else '[]' end) into result;
  return result;
end $$;

-- Dispatcher: the browser names an operation; the actor always comes from the JWT --------
create or replace function public.resolveai_account_action(operation text, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); record_id uuid := (payload->>'record_id')::uuid; version timestamptz := (payload->>'expected_updated_at')::timestamptz;
begin
  if actor is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  case operation
    when 'submit' then perform resolveai_workspace.submit(actor, (payload->>'request_id')::uuid, payload->'draft');
    when 'submit_with_location' then perform resolveai_workspace.submit_with_location(actor, (payload->>'request_id')::uuid, payload->'draft');
    when 'admin_review' then perform resolveai_workspace.admin_review(actor, record_id, version, payload->'decision');
    when 'reopen' then perform resolveai_workspace.reopen(actor, record_id, version, payload->>'note');
    when 'admin_department' then perform resolveai_workspace.manage_department(actor, payload->'department');
    when 'admin_account' then perform resolveai_workspace.manage_account(actor, payload->'account');
    when 'add_note' then perform resolveai_workspace.add_note(actor, record_id, payload->>'note');
    when 'publish' then perform resolveai_workspace.publish_issue(actor, record_id, payload->>'zone', payload->>'summary');
    when 'unpublish' then perform resolveai_workspace.unpublish_issue(actor, record_id);
    when 'reply' then perform resolveai_workspace.reply(actor, record_id, version, payload->>'reply');
    when 'edit_report' then perform resolveai_workspace.edit_report(actor, record_id, version, payload->'draft');
    when 'withdraw' then perform resolveai_workspace.withdraw_report(actor, record_id, version, payload->>'reason');
    when 'field_update' then perform resolveai_workspace.field_update(actor, record_id, version, payload->>'action', payload->>'remarks', payload->>'photo');
    when 'duplicates' then return to_jsonb(resolveai_workspace.duplicates(actor, array(select jsonb_array_elements_text(payload->'terms')), array(select jsonb_array_elements_text(payload->'places'))));
    else raise exception 'Unknown workspace action';
  end case;
  return null;
end $$;

revoke all on all functions in schema resolveai_workspace from public, anon, authenticated;
revoke all on function public.resolveai_account_profile(), public.resolveai_account_load(), public.resolveai_account_action(text, jsonb) from public, anon;
grant execute on function public.resolveai_account_profile(), public.resolveai_account_load(), public.resolveai_account_action(text, jsonb) to authenticated;
revoke all on function public.resolveai_community_issues() from public;
grant execute on function public.resolveai_community_issues() to anon, authenticated;
notify pgrst, 'reload schema';
commit;

-- First admin: after signing up and confirming the email, run once in the SQL Editor
--   update resolveai_workspace.profiles set role = 'admin', organization_id = null
--   where email = 'you@example.com';
-- Every later admin or department account can be invited from Organizations > Staff accounts.
