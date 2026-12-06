-- Run this file in the Supabase SQL Editor as the project owner.
-- Only the fictional workspace lives here. Keep resolveai_demo outside PostgREST's
-- exposed schemas. The public RPCs below are the browser interface.
begin;
create schema if not exists resolveai_demo;

create table if not exists resolveai_demo.organizations (
  id uuid primary key default gen_random_uuid(), name text not null unique,
  category text not null, description text, contact_email text, is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists resolveai_demo.profiles (
  -- Demo profiles can be selected without signing up. Real identities link to Supabase Auth.
  id uuid primary key default gen_random_uuid(), full_name text not null, email text not null unique,
  role text not null check (role in ('citizen','organization','admin')),
  organization_id uuid references resolveai_demo.organizations,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((role = 'organization') = (organization_id is not null))
);
create table if not exists resolveai_demo.complaints (
  id uuid primary key default gen_random_uuid(), reference_number text not null unique,
  citizen_id uuid not null references resolveai_demo.profiles, title text not null, description text not null,
  category text not null, subcategory text, priority text not null check (priority in ('Low','Medium','High')),
  ai_summary text, ai_suggested_organization_id uuid references resolveai_demo.organizations,
  assigned_organization_id uuid references resolveai_demo.organizations,
  status text not null default 'Submitted' check (status in ('Submitted','Under Review','Assigned','In Progress','Resolution Submitted','Resolved','Rejected','Needs More Information')),
  image_url text, location_text text not null, latitude double precision, longitude double precision,
  is_public boolean not null default false, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists resolveai_demo.complaint_updates (
  id uuid primary key default gen_random_uuid(), complaint_id uuid not null references resolveai_demo.complaints on delete cascade,
  updated_by uuid not null references resolveai_demo.profiles, previous_status text, new_status text not null,
  remarks text, created_at timestamptz not null default now()
);
create table if not exists resolveai_demo.complaint_evidence (
  id uuid primary key default gen_random_uuid(), complaint_id uuid not null references resolveai_demo.complaints on delete cascade,
  uploaded_by uuid not null references resolveai_demo.profiles, evidence_type text not null check (evidence_type in ('Complaint','Progress','Resolution')),
  file_url text not null, description text, created_at timestamptz not null default now()
);

-- Demo identities and teams form the public switcher roster. Complaint scope
-- is set for each RPC transaction and never changes an authenticated user's role.
grant usage on schema resolveai_demo to anon, authenticated;
revoke all on all tables in schema resolveai_demo from public, anon, authenticated;
grant select on all tables in schema resolveai_demo to anon, authenticated;
alter table resolveai_demo.organizations enable row level security;
drop policy if exists demo_read on resolveai_demo.organizations;
alter table resolveai_demo.profiles enable row level security;
drop policy if exists demo_read on resolveai_demo.profiles;
alter table resolveai_demo.complaints enable row level security;
drop policy if exists demo_read on resolveai_demo.complaints;
alter table resolveai_demo.complaint_updates enable row level security;
drop policy if exists demo_read on resolveai_demo.complaint_updates;
alter table resolveai_demo.complaint_evidence enable row level security;
drop policy if exists demo_read on resolveai_demo.complaint_evidence;

create policy demo_read on resolveai_demo.organizations for select to anon, authenticated using (true);
create policy demo_read on resolveai_demo.profiles for select to anon, authenticated using (true);
create policy demo_read on resolveai_demo.complaints for select to anon, authenticated using (
  exists (select 1 from resolveai_demo.profiles p
    where p.id = nullif(current_setting('resolveai.actor', true), '')::uuid
      and (p.role = 'admin' or p.id = citizen_id or p.organization_id = assigned_organization_id))
);
create policy demo_read on resolveai_demo.complaint_updates for select to anon, authenticated using (
  exists (select 1 from resolveai_demo.complaints c where c.id = complaint_id)
);
create policy demo_read on resolveai_demo.complaint_evidence for select to anon, authenticated using (
  exists (select 1 from resolveai_demo.complaints c, resolveai_demo.profiles p
    where c.id = complaint_id and p.id = nullif(current_setting('resolveai.actor', true), '')::uuid
      and (p.role <> 'citizen' or evidence_type <> 'Resolution' or c.status = 'Resolved'))
);

create or replace function resolveai_demo.seed_data() returns void
language plpgsql set search_path = '' as $$
begin
  insert into resolveai_demo.organizations (id, name, category, description, contact_email, is_active, created_at) values
    ('00000000-0000-4000-8001-000000000001', 'Water and Sanitation Department', 'Water and Sanitation', 'Water supply, plumbing and drainage', 'water@northgate.example', true, '2026-11-01T08:00:00Z'),
    ('00000000-0000-4000-8001-000000000002', 'Waste Management Department', 'Waste Management', 'Waste collection and recycling', 'waste@northgate.example', true, '2026-11-01T08:00:00Z'),
    ('00000000-0000-4000-8001-000000000003', 'Electricity Department', 'Electrical', 'Power distribution and campus lighting', 'power@northgate.example', true, '2026-11-01T08:00:00Z'),
    ('00000000-0000-4000-8001-000000000004', 'Municipal and Roads Department', 'Roads and Facilities', 'Walkways, roads and civil repairs', 'roads@northgate.example', true, '2026-11-01T08:00:00Z')
  on conflict (id) do nothing;

  insert into resolveai_demo.profiles (id, full_name, email, role, organization_id, created_at, updated_at) values
    ('00000000-0000-4000-8002-000000000001', 'Maya Shah', 'maya.shah@northgate.example', 'admin', null, '2026-11-01T08:00:00Z', '2026-11-01T08:00:00Z'),
    ('00000000-0000-4000-8002-000000000002', 'Samira Khan', 'samira.khan@northgate.example', 'citizen', null, '2026-11-01T08:00:00Z', '2026-11-01T08:00:00Z'),
    ('00000000-0000-4000-8002-000000000003', 'Daniel Park', 'daniel.park@northgate.example', 'citizen', null, '2026-11-01T08:00:00Z', '2026-11-01T08:00:00Z'),
    ('00000000-0000-4000-8002-000000000004', 'Imran Ali', 'imran.ali@northgate.example', 'organization', '00000000-0000-4000-8001-000000000001', '2026-11-01T08:00:00Z', '2026-11-01T08:00:00Z'),
    ('00000000-0000-4000-8002-000000000005', 'Mira Chen', 'mira.chen@northgate.example', 'organization', '00000000-0000-4000-8001-000000000002', '2026-11-01T08:00:00Z', '2026-11-01T08:00:00Z'),
    ('00000000-0000-4000-8002-000000000006', 'Omar Aziz', 'omar.aziz@northgate.example', 'organization', '00000000-0000-4000-8001-000000000003', '2026-11-01T08:00:00Z', '2026-11-01T08:00:00Z'),
    ('00000000-0000-4000-8002-000000000007', 'Eva Martin', 'eva.martin@northgate.example', 'organization', '00000000-0000-4000-8001-000000000004', '2026-11-01T08:00:00Z', '2026-11-01T08:00:00Z')
  on conflict (id) do nothing;

  insert into resolveai_demo.complaints (id, reference_number, citizen_id, title, description, category, subcategory, priority, ai_summary, ai_suggested_organization_id, assigned_organization_id, status, image_url, location_text, latitude, longitude, is_public, created_at, updated_at) values
    ('00000000-0000-4000-8003-000000000006', 'RA-2026-006', '00000000-0000-4000-8002-000000000002', 'Water pooling at library entrance', 'A supply joint beside the accessible entrance is leaking. Water has spread across the entry tiles.', 'Water and Sanitation', 'Plumbing', 'High', 'A supply joint beside the accessible entrance is leaking. Water has spread across the entry tiles.', '00000000-0000-4000-8001-000000000001', '00000000-0000-4000-8001-000000000001', 'In Progress', null, 'West Library · Ground floor', null, null, false, '2026-12-06T07:10:00.000Z', '2026-12-06T10:10:00.000Z'),
    ('00000000-0000-4000-8003-000000000005', 'RA-2026-005', '00000000-0000-4000-8002-000000000003', 'Lighting failure on east walkway', 'Three path lights are out along the evening route between the science block and the east gate.', 'Electrical', 'Path lighting', 'High', 'Three path lights are out along the evening route between the science block and the east gate.', '00000000-0000-4000-8001-000000000003', '00000000-0000-4000-8001-000000000003', 'Assigned', null, 'East Walk · Science block', null, null, false, '2026-12-05T07:13:00.000Z', '2026-12-05T09:13:00.000Z'),
    ('00000000-0000-4000-8003-000000000004', 'RA-2026-004', '00000000-0000-4000-8002-000000000002', 'Overflowing bins near dining hall', 'The recycling enclosure is full after the weekend event. Bags are obstructing the service entrance.', 'Waste Management', 'Collection', 'Medium', 'The recycling enclosure is full after the weekend event. Bags are obstructing the service entrance.', '00000000-0000-4000-8001-000000000002', null, 'Under Review', null, 'Commons · Dining hall', null, null, false, '2026-12-04T07:16:00.000Z', '2026-12-04T08:16:00.000Z'),
    ('00000000-0000-4000-8003-000000000003', 'RA-2026-003', '00000000-0000-4000-8002-000000000003', 'Uneven paving at residence gate', 'A lifted paving slab catches wheels at the pedestrian gate. The adjacent path remains clear.', 'Roads and Facilities', 'Paving', 'Medium', 'A lifted paving slab catches wheels at the pedestrian gate. The adjacent path remains clear.', '00000000-0000-4000-8001-000000000004', null, 'Submitted', null, 'Residence Court · North gate', null, null, false, '2026-12-03T07:19:00.000Z', '2026-12-03T07:19:00.000Z'),
    ('00000000-0000-4000-8003-000000000002', 'RA-2026-002', '00000000-0000-4000-8002-000000000002', 'Blocked drain in courtyard', 'Rainwater is backing up over the courtyard drain. The grate needs clearing before the next rainfall.', 'Water and Sanitation', 'Drainage', 'Medium', 'Rainwater is backing up over the courtyard drain. The grate needs clearing before the next rainfall.', '00000000-0000-4000-8001-000000000001', '00000000-0000-4000-8001-000000000001', 'Resolution Submitted', null, 'Arts Court · South arcade', null, null, false, '2026-12-02T07:22:00.000Z', '2026-12-02T11:22:00.000Z'),
    ('00000000-0000-4000-8003-000000000001', 'RA-2026-001', '00000000-0000-4000-8002-000000000003', 'Faulty switch in seminar room', 'The lighting switch in the seminar room is intermittent and requires electrical inspection.', 'Electrical', 'Switchgear', 'Low', 'The lighting switch in the seminar room is intermittent and requires electrical inspection.', '00000000-0000-4000-8001-000000000003', '00000000-0000-4000-8001-000000000003', 'Resolved', null, 'Foundry Hall · Room 204', null, null, true, '2026-12-01T07:25:00.000Z', '2026-12-01T12:25:00.000Z')
  on conflict (id) do nothing;

  insert into resolveai_demo.complaint_updates (id, complaint_id, updated_by, previous_status, new_status, remarks, created_at) values
    ('00000000-0000-4000-8004-000000000060', '00000000-0000-4000-8003-000000000006', '00000000-0000-4000-8002-000000000002', null, 'Submitted', 'Report received.', '2026-12-06T07:10:00.000Z'),
    ('00000000-0000-4000-8004-000000000061', '00000000-0000-4000-8003-000000000006', '00000000-0000-4000-8002-000000000001', 'Submitted', 'Under Review', 'Leak and slip risk reviewed.', '2026-12-06T08:10:00.000Z'),
    ('00000000-0000-4000-8004-000000000062', '00000000-0000-4000-8003-000000000006', '00000000-0000-4000-8002-000000000001', 'Under Review', 'Assigned', 'Dispatched to plumbing crew.', '2026-12-06T09:10:00.000Z'),
    ('00000000-0000-4000-8004-000000000063', '00000000-0000-4000-8003-000000000006', '00000000-0000-4000-8002-000000000004', 'Assigned', 'In Progress', 'Supply isolated. Replacement joint is on site.', '2026-12-06T10:10:00.000Z'),
    ('00000000-0000-4000-8004-000000000050', '00000000-0000-4000-8003-000000000005', '00000000-0000-4000-8002-000000000003', null, 'Submitted', 'Report received.', '2026-12-05T07:13:00.000Z'),
    ('00000000-0000-4000-8004-000000000051', '00000000-0000-4000-8003-000000000005', '00000000-0000-4000-8002-000000000001', 'Submitted', 'Under Review', 'Night access risk confirmed.', '2026-12-05T08:13:00.000Z'),
    ('00000000-0000-4000-8004-000000000052', '00000000-0000-4000-8003-000000000005', '00000000-0000-4000-8002-000000000001', 'Under Review', 'Assigned', 'Assigned to the campus lighting team.', '2026-12-05T09:13:00.000Z'),
    ('00000000-0000-4000-8004-000000000040', '00000000-0000-4000-8003-000000000004', '00000000-0000-4000-8002-000000000002', null, 'Submitted', 'Report received.', '2026-12-04T07:16:00.000Z'),
    ('00000000-0000-4000-8004-000000000041', '00000000-0000-4000-8003-000000000004', '00000000-0000-4000-8002-000000000001', 'Submitted', 'Under Review', 'Checking the collection schedule with dining services.', '2026-12-04T08:16:00.000Z'),
    ('00000000-0000-4000-8004-000000000030', '00000000-0000-4000-8003-000000000003', '00000000-0000-4000-8002-000000000003', null, 'Submitted', 'Report received.', '2026-12-03T07:19:00.000Z'),
    ('00000000-0000-4000-8004-000000000020', '00000000-0000-4000-8003-000000000002', '00000000-0000-4000-8002-000000000002', null, 'Submitted', 'Report received.', '2026-12-02T07:22:00.000Z'),
    ('00000000-0000-4000-8004-000000000021', '00000000-0000-4000-8003-000000000002', '00000000-0000-4000-8002-000000000001', 'Submitted', 'Under Review', 'Drainage issue confirmed.', '2026-12-02T08:22:00.000Z'),
    ('00000000-0000-4000-8004-000000000022', '00000000-0000-4000-8003-000000000002', '00000000-0000-4000-8002-000000000001', 'Under Review', 'Assigned', 'Assigned to drainage crew.', '2026-12-02T09:22:00.000Z'),
    ('00000000-0000-4000-8004-000000000023', '00000000-0000-4000-8003-000000000002', '00000000-0000-4000-8002-000000000004', 'Assigned', 'In Progress', 'Grate lifted and silt removed.', '2026-12-02T10:22:00.000Z'),
    ('00000000-0000-4000-8004-000000000024', '00000000-0000-4000-8003-000000000002', '00000000-0000-4000-8002-000000000004', 'In Progress', 'Resolution Submitted', 'Flow test complete. Inspection record submitted.', '2026-12-02T11:22:00.000Z'),
    ('00000000-0000-4000-8004-000000000010', '00000000-0000-4000-8003-000000000001', '00000000-0000-4000-8002-000000000003', null, 'Submitted', 'Report received.', '2026-12-01T07:25:00.000Z'),
    ('00000000-0000-4000-8004-000000000011', '00000000-0000-4000-8003-000000000001', '00000000-0000-4000-8002-000000000001', 'Submitted', 'Under Review', 'Electrical inspection approved.', '2026-12-01T08:25:00.000Z'),
    ('00000000-0000-4000-8004-000000000012', '00000000-0000-4000-8003-000000000001', '00000000-0000-4000-8002-000000000001', 'Under Review', 'Assigned', 'Electrician assigned.', '2026-12-01T09:25:00.000Z'),
    ('00000000-0000-4000-8004-000000000013', '00000000-0000-4000-8003-000000000001', '00000000-0000-4000-8002-000000000006', 'Assigned', 'In Progress', 'Switch isolated for replacement.', '2026-12-01T10:25:00.000Z'),
    ('00000000-0000-4000-8004-000000000014', '00000000-0000-4000-8003-000000000001', '00000000-0000-4000-8002-000000000006', 'In Progress', 'Resolution Submitted', 'New switch installed and tested.', '2026-12-01T11:25:00.000Z'),
    ('00000000-0000-4000-8004-000000000015', '00000000-0000-4000-8003-000000000001', '00000000-0000-4000-8002-000000000001', 'Resolution Submitted', 'Resolved', 'Inspection record verified. Room returned to service.', '2026-12-01T12:25:00.000Z')
  on conflict (id) do nothing;

  insert into resolveai_demo.complaint_evidence (id, complaint_id, uploaded_by, evidence_type, file_url, description, created_at) values
    ('00000000-0000-4000-8005-000000000002', '00000000-0000-4000-8003-000000000002', '00000000-0000-4000-8002-000000000004', 'Resolution', '/evidence/drainage-test.txt', 'Courtyard drainage flow test', '2026-12-02T11:22:00.000Z'),
    ('00000000-0000-4000-8005-000000000001', '00000000-0000-4000-8003-000000000001', '00000000-0000-4000-8002-000000000006', 'Resolution', '/evidence/electrical-test.txt', 'Seminar room electrical inspection', '2026-12-01T11:25:00.000Z')
  on conflict (id) do nothing;
end;
$$;
revoke all on function resolveai_demo.seed_data() from public, anon, authenticated;
select resolveai_demo.seed_data();

create or replace function public.resolveai_demo_load(actor_id uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from resolveai_demo.profiles where id = actor_id) then
    raise exception 'Unknown demo account';
  end if;
  perform set_config('resolveai.actor', actor_id::text, true);
  return jsonb_build_object(
    'organizations', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.id), '[]'::jsonb) from resolveai_demo.organizations r),
    'profiles', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.id), '[]'::jsonb) from resolveai_demo.profiles r),
    'complaints', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.id), '[]'::jsonb) from resolveai_demo.complaints r),
    'complaint_updates', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.id), '[]'::jsonb) from resolveai_demo.complaint_updates r),
    'complaint_evidence', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.id), '[]'::jsonb) from resolveai_demo.complaint_evidence r)
  );
end;
$$;

create or replace function public.resolveai_demo_add_note(actor_id uuid, record_id uuid, note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor resolveai_demo.profiles;
  item resolveai_demo.complaints;
begin
  perform pg_advisory_xact_lock_shared(40260601);
  select * into strict actor from resolveai_demo.profiles where id = actor_id;
  select * into strict item from resolveai_demo.complaints where id = record_id for update;
  if not (actor.role = 'admin' or (actor.role = 'organization' and actor.organization_id is not distinct from item.assigned_organization_id)) then
    raise exception 'This account cannot add a progress note' using errcode = '42501';
  end if;
  if note is null or length(trim(note)) not between 1 and 1000 then raise exception 'Enter a note of 1 to 1000 characters'; end if;
  insert into resolveai_demo.complaint_updates (complaint_id, updated_by, previous_status, new_status, remarks)
    values (item.id, actor.id, item.status, item.status, trim(note));
  update resolveai_demo.complaints set updated_at = now() where id = item.id;
end;
$$;

-- Reset is deliberately available to every demo role. These deletes and the
-- subsequent seed insertions are atomic and limited to this demo schema.
create or replace function public.resolveai_demo_reset() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(40260601);
  delete from resolveai_demo.complaints;
  delete from resolveai_demo.profiles;
  delete from resolveai_demo.organizations;
  perform resolveai_demo.seed_data();
end;
$$;
revoke all on function public.resolveai_demo_load(uuid), public.resolveai_demo_add_note(uuid,uuid,text), public.resolveai_demo_reset() from public;
grant execute on function public.resolveai_demo_load(uuid), public.resolveai_demo_add_note(uuid,uuid,text), public.resolveai_demo_reset() to anon, authenticated;
notify pgrst, 'reload schema';
commit;
