-- Supabase Storage for complaint photos and resolution evidence.
-- Run in the SQL Editor after schema.sql and migrations 001 to 005.
--
-- Objects live in the private `complaint-evidence` bucket:
--   demo/<record_id>/<file_id>.<ext>                 switchable sample workspace (anon key)
--   account/<auth_uid>/<record_id>/<file_id>.<ext>   password-authenticated workspace
-- The database stores `storage://complaint-evidence/<path>` in complaints.image_url and
-- complaint_evidence.file_url. The browser creates a short-lived signed URL to display it.
-- Inline data URLs remain valid so the app keeps working when Storage is unavailable.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('complaint-evidence', 'complaint-evidence', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Accepted evidence values. `scope` keeps sample-workspace records pointing at demo/
-- objects and account-workspace records pointing at account/ objects.
create or replace function resolveai_demo.valid_evidence(photo text, scope text) returns boolean
language sql immutable set search_path = '' as $$
  select photo ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$'
    or (scope = 'demo' and photo ~ '^storage://complaint-evidence/demo/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpeg|png|webp)$')
    or (scope = 'account' and photo ~ '^storage://complaint-evidence/account/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpeg|png|webp)$')
$$;
revoke all on function resolveai_demo.valid_evidence(text, text) from public, anon, authenticated;

-- Swap the data-URL-only check in the existing intake and field RPCs for the helper above.
-- Same technique as migration 005: rewrite the installed definition and re-create it.
do $$
declare
  target record;
  definition text;
  old_check constant text := $c$photo !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$'$c$;
begin
  for target in
    select p.oid, case when p.pronamespace = 'resolveai_workspace'::regnamespace then 'account' else 'demo' end as scope
    from pg_proc p
    where (p.pronamespace = 'public'::regnamespace and p.proname in ('resolveai_demo_submit', 'resolveai_demo_field_update'))
       or (p.pronamespace = 'resolveai_workspace'::regnamespace and p.proname in ('submit', 'field_update'))
  loop
    definition := pg_get_functiondef(target.oid);
    if position(old_check in definition) > 0 then
      execute replace(definition, old_check, format('not resolveai_demo.valid_evidence(photo, %L)', target.scope));
    end if;
  end loop;
end $$;
revoke all on all functions in schema resolveai_workspace from public, anon, authenticated;

-- Account evidence is readable by the people who can see its complaint in
-- resolveai_account_load: admins, the assigned team, and the requester (resolution
-- photos only once the repair is verified).
create or replace function public.resolveai_can_read_evidence(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from resolveai_workspace.complaint_evidence e
    join resolveai_workspace.complaints c on c.id = e.complaint_id
    join resolveai_workspace.profiles p on p.id = auth.uid()
    where e.file_url = 'storage://complaint-evidence/' || object_name
      and (p.role = 'admin' or c.assigned_organization_id = p.organization_id
        or (c.citizen_id = p.id and (e.evidence_type <> 'Resolution' or c.status = 'Resolved'))))
$$;
revoke all on function public.resolveai_can_read_evidence(text) from public, anon;
grant execute on function public.resolveai_can_read_evidence(text) to authenticated;

drop policy if exists "resolveai demo evidence upload" on storage.objects;
drop policy if exists "resolveai demo evidence read" on storage.objects;
drop policy if exists "resolveai account evidence upload" on storage.objects;
drop policy if exists "resolveai account evidence read" on storage.objects;

-- The sample workspace runs on the anon key, like its RPCs. The bucket's size and
-- type limits bound what can be uploaded. No update or delete policy: evidence is append-only.
create policy "resolveai demo evidence upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'complaint-evidence' and (storage.foldername(name))[1] = 'demo');
-- createSignedUrl needs select on the object.
create policy "resolveai demo evidence read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'complaint-evidence' and (storage.foldername(name))[1] = 'demo');

-- Signed-in accounts upload only into their own folder.
create policy "resolveai account evidence upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'complaint-evidence' and (storage.foldername(name))[1] = 'account'
    and (storage.foldername(name))[2] = (select auth.uid())::text);
create policy "resolveai account evidence read" on storage.objects for select to authenticated
  using (bucket_id = 'complaint-evidence' and (storage.foldername(name))[1] = 'account'
    and ((storage.foldername(name))[2] = (select auth.uid())::text or public.resolveai_can_read_evidence(name)));

notify pgrst, 'reload schema';
commit;
