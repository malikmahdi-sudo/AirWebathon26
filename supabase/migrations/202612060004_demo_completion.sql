-- Apply after field_and_public. Public summaries are fixed by category and deliberately
-- independent of report text, addresses, attachments and private audit remarks.
begin;
create or replace function public.resolveai_demo_publish(actor_id uuid, record_id uuid, zone text)
returns void language plpgsql security definer set search_path='' as $$
declare item resolveai_demo.complaints;
begin
  perform pg_advisory_xact_lock_shared(40260601);
  if not exists(select 1 from resolveai_demo.profiles where id=actor_id and role='admin') then
    raise exception 'Operations admin required' using errcode='42501'; end if;
  select * into strict item from resolveai_demo.complaints where id=record_id for update;
  if item.status <> 'Resolved' or zone is null or zone not in ('Academic buildings','Residential grounds','Commercial campus','Shared outdoor areas') then
    raise exception 'Select a general area for a resolved complaint'; end if;
  if item.is_public then return; end if;
  update resolveai_demo.complaints set is_public=true, public_location=zone,
    public_summary=case category when 'Water and Sanitation' then 'A water and sanitation repair was verified.'
    when 'Waste Management' then 'A waste management issue was resolved.'
    when 'Electrical' then 'An electrical repair was verified.'
    when 'Roads and Facilities' then 'A grounds or building repair was verified.'
    else 'A facility repair was verified.' end where id=item.id;
  insert into resolveai_demo.complaint_updates(complaint_id,updated_by,previous_status,new_status,remarks)
    values(item.id,actor_id,'Resolved','Resolved','Anonymized update published to the community board.');
end;
$$;

create or replace function public.resolveai_demo_reply(actor_id uuid, record_id uuid, expected_updated_at timestamptz, reply text)
returns void language plpgsql security definer set search_path='' as $$
declare item resolveai_demo.complaints; stamp timestamptz;
begin
  perform pg_advisory_xact_lock_shared(40260601);
  select c.* into item from resolveai_demo.complaints c join resolveai_demo.profiles p on p.id=c.citizen_id
    where c.id=record_id and p.id=actor_id and p.role='citizen' for update of c;
  if not found then raise exception 'Requester does not own this report' using errcode='42501'; end if;
  if item.status <> 'Needs More Information' or item.updated_at is distinct from expected_updated_at
    or length(trim(coalesce(reply,''))) not between 1 and 1000 then raise exception 'Check the request and enter a reply'; end if;
  stamp := greatest(clock_timestamp(),item.updated_at+interval '1 millisecond');
  update resolveai_demo.complaints set status='Under Review', updated_at=stamp where id=item.id;
  insert into resolveai_demo.complaint_updates(complaint_id,updated_by,previous_status,new_status,remarks,created_at)
    values(item.id,actor_id,item.status,'Under Review',trim(reply),stamp);
end;
$$;
revoke all on function public.resolveai_demo_publish(uuid,uuid,text), public.resolveai_demo_reply(uuid,uuid,timestamptz,text) from public;
grant execute on function public.resolveai_demo_publish(uuid,uuid,text), public.resolveai_demo_reply(uuid,uuid,timestamptz,text) to anon, authenticated;
notify pgrst,'reload schema';
commit;
