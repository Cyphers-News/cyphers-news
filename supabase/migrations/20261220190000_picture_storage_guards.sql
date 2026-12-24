-- Apply after the server upload route, service key and member quota RPC
-- are in place on every site sharing storage. See 20261217090000.
-- Restrictive policies still apply if another permissive policy is added.
begin;
drop policy if exists cyphers_server_photo_insert on storage.objects;
create policy cyphers_server_photo_insert on storage.objects as restrictive
 for insert to anon, authenticated
 with check (bucket_id not in ('avatars','picture-review'));
drop policy if exists cyphers_server_photo_update on storage.objects;
create policy cyphers_server_photo_update on storage.objects as restrictive
 for update to anon, authenticated
 using (bucket_id not in ('avatars','picture-review'))
 with check (bucket_id not in ('avatars','picture-review'));
commit;
