-- Run after the Operations Admin migration. Only the switchable demo workspace is affected.
begin;

create or replace function public.resolveai_demo_field_update(
  actor_id uuid, record_id uuid, expected_updated_at timestamptz,
  action text, remarks text default '', photo text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  item resolveai_demo.complaints;
  team uuid;
  next_status text;
  note text := trim(coalesce(remarks,''));
  stamp timestamptz;
begin
  perform pg_advisory_xact_lock_shared(40260601);
  select organization_id into team from resolveai_demo.profiles where id = actor_id and role = 'organization';
  if team is null then raise exception 'Select a field organization account' using errcode='42501'; end if;
  select * into item from resolveai_demo.complaints where id = record_id and assigned_organization_id = team for update;
  if not found then raise exception 'This complaint is outside the selected organization' using errcode='42501'; end if;
  if expected_updated_at is distinct from item.updated_at then raise exception 'Complaint changed. Refresh before updating.'; end if;
  if action='start' and item.status='Assigned' then
    next_status := 'In Progress'; note := 'Field team started work.';
  elsif action in ('progress','submit') and item.status='In Progress' then
    if length(note) not between 1 and 1000 then raise exception 'Enter details of up to 1000 characters'; end if;
    if action='submit' and photo is null then raise exception 'Attach a resolution photo'; end if;
    next_status := case when action='submit' then 'Resolution Submitted' else 'In Progress' end;
  else raise exception 'This field action is unavailable at the current stage';
  end if;
  if photo is not null and (action='start' or length(photo)>700000 or photo !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$') then
    raise exception 'Invalid evidence photo';
  end if;
  stamp := greatest(clock_timestamp(),item.updated_at + interval '1 millisecond');
  update resolveai_demo.complaints set status=next_status,updated_at=stamp where id=item.id;
  insert into resolveai_demo.complaint_updates(complaint_id,updated_by,previous_status,new_status,remarks,created_at)
    values(item.id,actor_id,item.status,next_status,note,stamp);
  if photo is not null then
    insert into resolveai_demo.complaint_evidence(complaint_id,uploaded_by,evidence_type,file_url,description,created_at)
      values(item.id,actor_id,case when action='submit' then 'Resolution' else 'Progress' end,photo,
        case when action='submit' then 'Resolution photo' else 'Work in progress' end,stamp);
  end if;
end;
$$;

-- Public copy is separately reviewed. Private descriptions, AI summaries, coordinates
-- and free-form locations are never used as fallbacks. The catalog survives demo reset.
alter table resolveai_demo.complaints add column if not exists public_location text,
  add column if not exists public_summary text;
create or replace view resolveai_demo.community_issues with (security_barrier=true) as
select c.category, coalesce(nullif(trim(c.public_location),''),publication.generalized_location) as generalized_location, c.priority,
       (c.created_at at time zone 'UTC')::date as submission_date, c.status as current_status,
       coalesce(nullif(trim(c.public_summary),''),publication.anonymized_summary) as anonymized_summary
from resolveai_demo.complaints c left join (values
  ('00000000-0000-4000-8003-000000000001'::uuid,'Academic buildings'::text,'A teaching-space lighting switch required repair.'::text)
) publication(complaint_id,generalized_location,anonymized_summary) on publication.complaint_id=c.id
where c.is_public and c.category in ('Water and Sanitation','Waste Management','Electrical','Roads and Facilities','General Facilities')
  and coalesce(nullif(trim(c.public_location),''),publication.generalized_location) is not null
  and coalesce(nullif(trim(c.public_summary),''),publication.anonymized_summary) is not null;

create or replace function public.resolveai_demo_community_issues()
returns table(category text,generalized_location text,priority text,submission_date date,current_status text,anonymized_summary text)
language sql stable security definer set search_path='' as $$
  select v.category,v.generalized_location,v.priority,v.submission_date,v.current_status,v.anonymized_summary
  from resolveai_demo.community_issues v order by v.submission_date desc;
$$;
revoke all on resolveai_demo.community_issues from public, anon, authenticated;
revoke all on function public.resolveai_demo_field_update(uuid,uuid,timestamptz,text,text,text), public.resolveai_demo_community_issues() from public;
grant execute on function public.resolveai_demo_field_update(uuid,uuid,timestamptz,text,text,text), public.resolveai_demo_community_issues() to anon, authenticated;
notify pgrst,'reload schema';
commit;
