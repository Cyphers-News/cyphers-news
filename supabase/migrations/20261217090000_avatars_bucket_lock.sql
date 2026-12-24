-- =====================================================================
-- Lock the avatars bucket: only the server stores pictures.
--
-- Needs 20261217040000_stories_hardening.sql (it adds
-- avatars_room_for_member, which the upload route asks before storing) and
-- SUPABASE_SECRET_KEY on the server. After it, a picture can only be stored
-- through /api/upload/image. Check afterwards that no other policy lets
-- members write to the bucket (permissive policies add up):
--   select policyname, cmd, roles, qual, with_check from pg_policies
--    where schemaname = 'storage' and tablename = 'objects'
--      and cmd in ('INSERT', 'UPDATE', 'ALL');
--
-- Why: every picture that goes through /api/upload/image is decoded, rebuilt
-- without metadata, size-limited and checked for explicit content before it
-- is stored. But members can also write to their own folder of this public
-- bucket directly with the Supabase API, skipping all of that: any bytes, any
-- type, straight onto a public URL. This file takes that away.
--
-- After this file:
--   * members can still read and delete files in their own folder (removing
--     a post photo, a story, an old avatar keeps working)
--   * members can no longer insert or overwrite files; the upload route
--     stores them with the service key, in the member's own folder only
--   * the per-member file caps are checked by avatars_room_for_member
--     (from 20261217040000), which only the service key can call; the
--     route asks it before every store
--   * avatars_room_for (the members' version) is left in place, unused
--
-- Non-destructive: two storage policies dropped. No
-- files or rows are touched. Safe to run more than once.
-- Undo: none. Without this lock a picture can skip the checks.
-- =====================================================================

-- Members stop writing to the bucket directly.
drop policy if exists "avatars_insert_own_folder" on storage.objects;
drop policy if exists "avatars_update_own_folder" on storage.objects;

-- Kept as they are: avatars_read_own_folder and avatars_delete_own_folder.
-- (avatars_public_read went in 20261214030000: public URLs of a public bucket
-- work without it.)
