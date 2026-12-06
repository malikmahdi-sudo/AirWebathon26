-- Apply after Citizen intake. All writes are confined to the shared demo.
begin;
alter table resolveai_demo.complaints add column if not exists ai_category text,
  add column if not exists ai_priority text, add column if not exists confirmed_summary text;

create or replace function public.resolveai_demo_admin_review(actor_id uuid, record_id uuid, expected_updated_at timestamptz, decision jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  item resolveai_demo.complaints;
  action text := decision->>'action';
  note text := trim(coalesce(decision->>'remarks',''));
  target text;
  team resolveai_demo.organizations;
  old_team text;
  stage text;
  message text;
  stamp timestamptz;
begin
  perform pg_advisory_xact_lock_shared(40260601);
  if not exists(select 1 from resolveai_demo.profiles where id=actor_id and role='admin') then
    raise exception 'Select an operations admin account' using errcode='42501';
  end if;
  select * into strict item from resolveai_demo.complaints where id=record_id for update;
  if item.updated_at is distinct from expected_updated_at then raise exception 'Record changed. Refresh before reviewing.'; end if;
  if length(note)>1000 then raise exception 'Remarks must fit within 1000 characters'; end if;
  if action in ('reject','request_info','approve','return') and note='' then raise exception 'Enter decision remarks'; end if;
  stage := item.status;
  if action in ('triage','assign','reject','request_info') and
     (stage in ('Submitted','Under Review') or (stage='Assigned' and action='assign')) then
    if action in ('triage','assign') then
      if coalesce(decision->>'category','') not in ('Water and Sanitation','Waste Management','Electrical','Roads and Facilities','General Facilities')
        or coalesce(decision->>'priority','') not in ('Low','Medium','High')
        or length(trim(coalesce(decision->>'summary',''))) not between 1 and 240 then raise exception 'Invalid triage fields'; end if;
      update resolveai_demo.complaints set ai_category=coalesce(ai_category,category), ai_priority=coalesce(ai_priority,priority),
        category=decision->>'category', priority=decision->>'priority', confirmed_summary=trim(decision->>'summary') where id=record_id;
    end if;
    if action='assign' then
      select * into team from resolveai_demo.organizations where id=(decision->>'organization_id')::uuid and is_active for share;
      if not found then raise exception 'Select an active department'; end if;
      if team.id=item.assigned_organization_id then raise exception 'Choose a different department'; end if;
    end if;
    if stage in ('Submitted','Assigned') then
      select name into old_team from resolveai_demo.organizations where id=item.assigned_organization_id;
      insert into resolveai_demo.complaint_updates(complaint_id,updated_by,previous_status,new_status,remarks,created_at)
        values(record_id,actor_id,stage,'Under Review',coalesce('Reopened assignment from '||old_team||'.','Operations review opened.'),clock_timestamp());
      stage := 'Under Review';
    end if;
    target := case action when 'triage' then 'Under Review' when 'assign' then 'Assigned' when 'reject' then 'Rejected' else 'Needs More Information' end;
    message := case action when 'triage' then 'Triage confirmed.' when 'assign' then 'Assigned to '||team.name||'.' else '' end;
    if action in ('assign','triage') then message := message||' '||(decision->>'category')||', '||(decision->>'priority')||' priority.'; end if;
  elsif stage='Resolution Submitted' and action in ('approve','return') then
    target := case action when 'approve' then 'Resolved' else 'In Progress' end;
    message := case action when 'approve' then 'Resolution approved.' else 'Evidence returned for further work.' end;
  else
    raise exception 'Decision unavailable at this stage';
  end if;
  stamp := clock_timestamp();
  update resolveai_demo.complaints set status=target, updated_at=stamp,
    assigned_organization_id=case when action='assign' then team.id else assigned_organization_id end where id=record_id;
  insert into resolveai_demo.complaint_updates(complaint_id,updated_by,previous_status,new_status,remarks,created_at)
    values(record_id,actor_id,stage,target,trim(message||' '||note),stamp);
end;
$$;

create or replace function public.resolveai_demo_admin_department(actor_id uuid, department jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  dept_id uuid := (department->>'id')::uuid;
  label text := trim(department->>'name');
begin
  perform pg_advisory_xact_lock(40260601);
  if not exists(select 1 from resolveai_demo.profiles where id=actor_id and role='admin') then
    raise exception 'Select an operations admin account' using errcode='42501';
  end if;
  if department->>'action'='add' then
    if length(coalesce(label,'')) not between 1 and 100 or coalesce(department->>'category','') not in
      ('Water and Sanitation','Waste Management','Electrical','Roads and Facilities','General Facilities') then raise exception 'Enter a department name and service category'; end if;
    if exists(select 1 from resolveai_demo.organizations where lower(name)=lower(label)) then raise exception 'Department name already exists'; end if;
    insert into resolveai_demo.organizations(id,name,category) values(dept_id,label,department->>'category');
  elsif department->>'action'='set_active' and jsonb_typeof(department->'active')='boolean' then
    update resolveai_demo.organizations set is_active=(department->>'active')::boolean where id=dept_id;
    if not found then raise exception 'Unknown department'; end if;
  else raise exception 'Unknown department action';
  end if;
end;
$$;
revoke all on function public.resolveai_demo_admin_review(uuid,uuid,timestamptz,jsonb), public.resolveai_demo_admin_department(uuid,jsonb) from public;
grant execute on function public.resolveai_demo_admin_review(uuid,uuid,timestamptz,jsonb), public.resolveai_demo_admin_department(uuid,jsonb) to anon, authenticated;
notify pgrst,'reload schema';
commit;
