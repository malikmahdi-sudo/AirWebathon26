-- Apply after supabase/schema.sql. Existing demo records and references are preserved.
begin;

create or replace function public.resolveai_demo_submit(actor_id uuid, request_id uuid, draft jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  ref_prefix text := 'RA-' || to_char(now() at time zone 'UTC','YYYY') || '-';
  ref_no bigint;
  recommendation uuid;
  analysis jsonb := draft->'analysis';
  photo text := nullif(draft->>'photo','');
  existing_owner uuid;
begin
  if not exists (select 1 from resolveai_demo.profiles where id = actor_id and role = 'citizen') then
    raise exception 'A requester account is required' using errcode = '42501';
  end if;
  -- Serialize reference allocation with other submissions and demo resets.
  perform pg_advisory_xact_lock(40260601);
  select citizen_id into existing_owner from resolveai_demo.complaints where id = request_id;
  if found then
    if existing_owner <> actor_id then raise exception 'Request ID already in use'; end if;
    return request_id;
  end if;
  if request_id is null or length(trim(coalesce(draft->>'title',''))) not between 1 and 140
     or length(trim(coalesce(draft->>'description',''))) not between 1 and 4000
     or length(trim(coalesce(draft->>'location',''))) not between 1 and 200 then
    raise exception 'Enter a valid title, description and location';
  end if;
  if coalesce(analysis->>'priority','') not in ('Low','Medium','High')
     or coalesce(analysis->>'category','') not in ('Water and Sanitation','Waste Management','Electrical','Roads and Facilities','General Facilities') then
    raise exception 'Invalid triage recommendation';
  end if;
  if photo is not null and (length(photo) > 700000 or photo !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$') then
    raise exception 'Choose a JPEG, PNG or WebP image up to 500 KiB';
  end if;
  select id into recommendation from resolveai_demo.organizations
    where id = nullif(analysis->>'suggested_organization_id','')::uuid
      and is_active and lower(category) = lower(analysis->>'category');
  select coalesce(max(substring(reference_number from '[0-9]+$')::bigint),0)+1 into ref_no
    from resolveai_demo.complaints where reference_number ~ ('^' || ref_prefix || '[0-9]+$');
  insert into resolveai_demo.complaints(id,reference_number,citizen_id,title,description,location_text,
    category,subcategory,priority,ai_summary,ai_suggested_organization_id,status,image_url)
  values (request_id,ref_prefix || lpad(ref_no::text,greatest(3,length(ref_no::text)), '0'),actor_id,
    trim(draft->>'title'),trim(draft->>'description'),trim(draft->>'location'),analysis->>'category',
    left(analysis->>'subcategory',100),analysis->>'priority',left(analysis->>'summary',240),recommendation,'Submitted',photo);
  insert into resolveai_demo.complaint_updates(complaint_id,updated_by,new_status,remarks)
    values(request_id,actor_id,'Submitted','Report received for operations review.');
  if photo is not null then
    insert into resolveai_demo.complaint_evidence(complaint_id,uploaded_by,evidence_type,file_url,description)
      values(request_id,actor_id,'Complaint',photo,'Requester photo');
  end if;
  return request_id;
end;
$$;
revoke all on function public.resolveai_demo_submit(uuid,uuid,jsonb) from public;
grant execute on function public.resolveai_demo_submit(uuid,uuid,jsonb) to anon, authenticated;

-- A rejected repair can have photos of its own. Only the submission round
-- signed off by an admin supplies resolution evidence to the requester.
drop policy if exists demo_read on resolveai_demo.complaint_evidence;
create policy demo_read on resolveai_demo.complaint_evidence for select to anon, authenticated using (
  exists (select 1 from resolveai_demo.complaints c, resolveai_demo.profiles p
    where c.id = complaint_evidence.complaint_id and p.id = nullif(current_setting('resolveai.actor', true), '')::uuid
      and (p.role <> 'citizen' or evidence_type <> 'Resolution' or (c.status = 'Resolved' and exists (
        select 1 from resolveai_demo.complaint_updates submitted
        join resolveai_demo.complaint_updates approved on approved.complaint_id = submitted.complaint_id
        join resolveai_demo.profiles reviewer on reviewer.id = approved.updated_by and reviewer.role = 'admin'
        where submitted.complaint_id = c.id and submitted.previous_status = 'In Progress'
          and submitted.new_status = 'Resolution Submitted' and submitted.created_at >= complaint_evidence.created_at
          and approved.previous_status = 'Resolution Submitted' and approved.new_status = 'Resolved'
          and approved.created_at >= submitted.created_at and not exists (
            select 1 from resolveai_demo.complaint_updates rejected where rejected.complaint_id = c.id
              and rejected.previous_status = 'Resolution Submitted' and rejected.new_status = 'In Progress'
              and rejected.created_at >= complaint_evidence.created_at and rejected.created_at <= approved.created_at
          )
      ))))
);
notify pgrst,'reload schema';
commit;
