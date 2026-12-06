-- Run after 004. The switchable sample workspace and password-authenticated
-- facilities workspace have independent records, permissions and reset behavior.
begin;

create or replace function public.resolveai_demo_reopen(actor_id uuid, record_id uuid, expected_updated_at timestamptz, note text)
returns void language plpgsql security definer set search_path='' as $$
declare item resolveai_demo.complaints; stamp timestamptz;
begin
  perform pg_advisory_xact_lock_shared(40260601);
  if not exists(select 1 from resolveai_demo.profiles where id=actor_id and role='admin') then
    raise exception 'Operations admin required' using errcode='42501'; end if;
  select * into strict item from resolveai_demo.complaints where id=record_id for update;
  if item.status <> 'Assigned' or item.updated_at is distinct from expected_updated_at then
    raise exception 'Assignment changed. Refresh before reopening.'; end if;
  if length(trim(coalesce(note,''))) not between 1 and 1000 then raise exception 'Enter the reason for reopening'; end if;
  stamp := greatest(clock_timestamp(),item.updated_at+interval '1 millisecond');
  update resolveai_demo.complaints set assigned_organization_id=null,status='Under Review',updated_at=stamp where id=item.id;
  insert into resolveai_demo.complaint_updates(complaint_id,updated_by,previous_status,new_status,remarks,created_at)
    values(item.id,actor_id,'Assigned','Under Review',trim(note),stamp);
end $$;

create or replace function public.resolveai_demo_submit_with_location(actor_id uuid, request_id uuid, draft jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare lat float8 := (draft->>'latitude')::float8; lon float8 := (draft->>'longitude')::float8; existing boolean;
begin
  if lat is null or lon is null or lat not between -90 and 90 or lon not between -180 and 180 then
    raise exception 'Enter valid latitude and longitude'; end if;
  perform pg_advisory_xact_lock(40260601);
  existing := exists(select 1 from resolveai_demo.complaints where id=request_id);
  perform public.resolveai_demo_submit(actor_id, request_id, draft);
  if not existing then update resolveai_demo.complaints set latitude=lat,longitude=lon where id=request_id; end if;
  return request_id;
end $$;

-- Compare unique normalized words. Return a reference only, even across requesters.
create or replace function resolveai_demo.words(value text) returns text[] language sql immutable set search_path='' as $$
  select array(select distinct regexp_replace(w,'s$','') from regexp_split_to_table(lower(value),'[^a-z0-9]+') w
    where length(w)>1 and w <> all(array['the','and','near','outside','inside','with','from','this','that','there','for','are','has','was','the','at','of','is','in','to','on','an','issue','please','report','broken']) order by 1)
$$;
create or replace function public.resolveai_demo_duplicates(actor_id uuid, terms text[], places text[])
returns text language sql stable security definer set search_path='' as $$
  with matches as (
    select c.reference_number, c.created_at,
      cardinality(array(select unnest(terms) intersect select unnest(resolveai_demo.words(c.title||' '||c.description)))) as keywords,
      cardinality(array(select unnest(places) intersect select unnest(resolveai_demo.words(c.location_text)))) as landmarks
    from resolveai_demo.complaints c where c.status not in ('Rejected','Resolved')
    and exists(select 1 from resolveai_demo.profiles where id=actor_id and role='citizen')
  ) select reference_number from matches where keywords>=1 and landmarks>=greatest(1,ceil(cardinality(places)*0.6))
      and cardinality(terms) between 1 and 100 and cardinality(places) between 1 and 40
    order by keywords desc,landmarks desc,created_at desc,reference_number limit 1
$$;
revoke all on function resolveai_demo.words(text) from public;
grant execute on function public.resolveai_demo_reopen(uuid,uuid,timestamptz,text), public.resolveai_demo_submit_with_location(uuid,uuid,jsonb),public.resolveai_demo_duplicates(uuid,text[],text[]) to anon,authenticated;

create schema if not exists resolveai_workspace;
revoke all on schema resolveai_workspace from public,anon,authenticated;
do $$
declare t text; fk record; f record; definition text;
begin
  foreach t in array array['organizations','profiles','complaints','complaint_updates','complaint_evidence'] loop
    execute format('create table if not exists resolveai_workspace.%I (like resolveai_demo.%I including all)',t,t);
    execute format('alter table resolveai_workspace.%I enable row level security',t);
  end loop;
  for fk in select conname,rel.relname,pg_get_constraintdef(c.oid) as definition from pg_constraint c
    join pg_class rel on rel.oid=c.conrelid where rel.relnamespace='resolveai_demo'::regnamespace and c.contype='f'
  loop
    if not exists(select 1 from pg_constraint where connamespace='resolveai_workspace'::regnamespace and conname=fk.conname) then
      execute format('alter table resolveai_workspace.%I add constraint %I %s',fk.relname,fk.conname,
        replace(fk.definition,'resolveai_demo.','resolveai_workspace.'));
    end if;
  end loop;
  -- Install the same version of each validated workflow in the private workspace.
  for f in select p.oid from pg_proc p where (p.pronamespace='public'::regnamespace and p.proname in (
      'resolveai_demo_submit','resolveai_demo_submit_with_location','resolveai_demo_admin_review','resolveai_demo_admin_department',
      'resolveai_demo_reopen','resolveai_demo_reply','resolveai_demo_publish','resolveai_demo_field_update','resolveai_demo_add_note','resolveai_demo_duplicates'))
      or (p.pronamespace='resolveai_demo'::regnamespace and p.proname='words')
    order by case p.proname when 'words' then 0 when 'resolveai_demo_submit_with_location' then 2 else 1 end
  loop
    definition := replace(pg_get_functiondef(f.oid),'public.resolveai_demo_','resolveai_workspace.');
    execute replace(definition,'resolveai_demo.','resolveai_workspace.');
  end loop;
end $$;
revoke all on all functions in schema resolveai_workspace from public,anon,authenticated;
revoke all on all tables in schema resolveai_workspace from public,anon,authenticated;
insert into resolveai_workspace.organizations(id,name,category,description,contact_email,is_active,created_at)
select id,name,category,description,contact_email,true,created_at from resolveai_demo.organizations
where id::text like '00000000-0000-4000-8001-%' on conflict do nothing;

do $$ begin
  if not exists(select 1 from pg_constraint where conname='profiles_auth_user' and connamespace='resolveai_workspace'::regnamespace) then
    alter table resolveai_workspace.profiles add constraint profiles_auth_user foreign key(id) references auth.users(id);
  end if;
end $$;
create or replace function resolveai_workspace.register_citizen() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.email is not null then
    insert into resolveai_workspace.profiles(id,full_name,email,role) values(new.id,
      coalesce(nullif(left(trim(new.raw_user_meta_data->>'full_name'),100),''),split_part(new.email,'@',1)),new.email,'citizen')
      on conflict(id) do nothing;
  end if;
  return new;
end $$;
revoke all on function resolveai_workspace.register_citizen() from public,anon,authenticated;
drop trigger if exists resolveai_create_profile on auth.users;
create trigger resolveai_create_profile after insert on auth.users for each row execute function resolveai_workspace.register_citizen();

create or replace function public.resolveai_account_profile() returns jsonb language plpgsql security definer set search_path='' as $$
declare account resolveai_workspace.profiles;
begin
  insert into resolveai_workspace.profiles(id,full_name,email,role)
    select u.id,coalesce(nullif(left(trim(u.raw_user_meta_data->>'full_name'),100),''),split_part(u.email,'@',1)),u.email,'citizen'
    from auth.users u where u.id=auth.uid()
    on conflict(id) do update set email=excluded.email returning * into account;
  if account.id is null then raise exception 'Sign in to open your workspace' using errcode='42501'; end if;
  return to_jsonb(account);
end $$;

create or replace function public.resolveai_account_load() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor resolveai_workspace.profiles; result jsonb;
begin
  select * into strict actor from resolveai_workspace.profiles where id=auth.uid();
  with visible as materialized (select * from resolveai_workspace.complaints where actor.role='admin'
    or citizen_id=actor.id or assigned_organization_id=actor.organization_id),
  updates as (select u.* from resolveai_workspace.complaint_updates u join visible c on c.id=u.complaint_id),
  evidence as (select e.* from resolveai_workspace.complaint_evidence e join visible c on c.id=e.complaint_id
    where actor.role<>'citizen' or e.evidence_type<>'Resolution' or
      (c.status='Resolved' and exists(select 1 from updates u where u.complaint_id=c.id and u.previous_status='Resolution Submitted' and u.new_status='Resolved')
        and not exists(select 1 from updates r where r.complaint_id=c.id and r.previous_status='Resolution Submitted' and r.new_status='In Progress' and r.created_at>=e.created_at))),
  actors as (select p.id,p.full_name,p.role from resolveai_workspace.profiles p where p.id=actor.id or exists(select 1 from updates u where u.updated_by=p.id))
  select jsonb_build_object('organizations',coalesce((select jsonb_agg(o order by o.name) from resolveai_workspace.organizations o),'[]'),
    'profiles',coalesce((select jsonb_agg(p) from actors p),'[]'),'complaints',coalesce((select jsonb_agg(c) from visible c),'[]'),
    'complaint_updates',coalesce((select jsonb_agg(u) from updates u),'[]'),'complaint_evidence',coalesce((select jsonb_agg(e) from evidence e),'[]')) into result;
  return result;
end $$;

-- The browser supplies an operation and its payload. Identity always comes from the JWT.
create or replace function public.resolveai_account_action(operation text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); record_id uuid := (payload->>'record_id')::uuid; version timestamptz := (payload->>'expected_updated_at')::timestamptz;
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  case operation
    when 'submit' then perform resolveai_workspace.submit(actor,(payload->>'request_id')::uuid,payload->'draft');
    when 'submit_with_location' then perform resolveai_workspace.submit_with_location(actor,(payload->>'request_id')::uuid,payload->'draft');
    when 'admin_review' then perform resolveai_workspace.admin_review(actor,record_id,version,payload->'decision');
    when 'reopen' then perform resolveai_workspace.reopen(actor,record_id,version,payload->>'note');
    when 'admin_department' then perform resolveai_workspace.admin_department(actor,payload->'department');
    when 'add_note' then perform resolveai_workspace.add_note(actor,record_id,payload->>'note');
    when 'publish' then perform resolveai_workspace.publish(actor,record_id,payload->>'zone');
    when 'reply' then perform resolveai_workspace.reply(actor,record_id,version,payload->>'reply');
    when 'field_update' then perform resolveai_workspace.field_update(actor,record_id,version,payload->>'action',payload->>'remarks',payload->>'photo');
    when 'duplicates' then return to_jsonb(resolveai_workspace.duplicates(actor,array(select jsonb_array_elements_text(payload->'terms')),array(select jsonb_array_elements_text(payload->'places'))));
    else raise exception 'Unknown workspace action';
  end case;
  return null;
end $$;

create or replace function public.resolveai_demo_community_issues()
returns table(category text,generalized_location text,priority text,submission_date date,current_status text,anonymized_summary text)
language sql stable security definer set search_path='' as $$
  select * from resolveai_demo.community_issues union all
  select c.category,c.public_location,c.priority,(c.created_at at time zone 'UTC')::date,c.status,c.public_summary
    from resolveai_workspace.complaints c where c.is_public and c.status='Resolved'
    and c.public_location is not null and c.public_summary is not null order by submission_date desc
$$;
revoke all on function public.resolveai_account_profile(),public.resolveai_account_load(),public.resolveai_account_action(text,jsonb) from public,anon;
grant execute on function public.resolveai_account_profile(),public.resolveai_account_load(),public.resolveai_account_action(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
