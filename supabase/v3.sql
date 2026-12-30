-- Apply only to a new, dedicated project. Clients upload client-encrypted snapshots.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('brain-v3','brain-v3',false,49152000,array['application/octet-stream'])
 on conflict(id) do nothing;
do $$ begin
 if exists(select 1 from storage.buckets where id='brain-v3' and public) then
   raise exception 'Refusing to use public bucket';
 end if;
end $$;
create policy brain_read_own on storage.objects for select to authenticated using
 (bucket_id='brain-v3' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy brain_write_own on storage.objects for insert to authenticated with check
 (bucket_id='brain-v3' and (storage.foldername(name))[1]=(select auth.uid())::text and storage.extension(name)='brain');
create policy brain_update_own on storage.objects for update to authenticated using
 (bucket_id='brain-v3' and (storage.foldername(name))[1]=(select auth.uid())::text)
 with check (bucket_id='brain-v3' and (storage.foldername(name))[1]=(select auth.uid())::text and storage.extension(name)='brain');
commit;
