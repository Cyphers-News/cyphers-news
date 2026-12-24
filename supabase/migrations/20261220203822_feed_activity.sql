alter table public.social_notifications drop constraint social_notifications_kind_check;
alter table public.social_notifications add constraint social_notifications_kind_check check (kind in (
 'project_approved','project_declined','project_removed','credit_request','credit_confirmed','credit_declined',
 'stream_approved','stream_declined','stream_cancelled','stream_invite','invite_accepted','invite_declined',
 'project_submitted','stream_submitted','friend_received','friend_sent','friend_accepted',
 'sync_like','sync_comment','sync_repost','sync_quote','sync_reply'));

alter table public.sync_comments add column reply_to uuid references public.sync_comments(id) on delete set null;
grant insert(reply_to) on public.sync_comments to authenticated;
create index sync_comments_reply_to on public.sync_comments(reply_to);
create index sync_comments_recent on public.sync_comments(created_at desc);
create index sync_shares_recent on public.sync_shares(created_at desc);

-- Validate through the caller's visibility rules before generating a notice.
create function cyphers_internal.validate_reply() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select from public.sync_comments c where c.id=new.reply_to and c.post_id=new.post_id)
 then raise exception 'This comment is no longer available.'; end if;
 return new;
end $$;
revoke all on function cyphers_internal.validate_reply() from public,anon,authenticated;
create trigger check_reply before insert on public.sync_comments for each row
 when (new.reply_to is not null) execute function cyphers_internal.validate_reply();

create function cyphers_internal.reply_notice() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.social_notifications(user_id,actor_id,kind,post_id,detail)
 select c.user_id,new.user_id,'sync_reply',new.post_id,new.post_id::text
 from public.sync_comments c where c.id=new.reply_to and c.post_id=new.post_id
 and c.user_id<>new.user_id and new.user_id=auth.uid();
 return new;
end $$;
revoke all on function cyphers_internal.reply_notice() from public,anon,authenticated;
create or replace trigger comment_notice after insert on public.sync_comments for each row
 when (new.reply_to is null) execute function cyphers_internal.record_member_activity();
create trigger notify_reply after insert on public.sync_comments for each row
 when (new.reply_to is not null) execute function cyphers_internal.reply_notice();

create function public.feed_activity() returns table(sync_at timestamptz, log_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select greatest(
   (select max(created_at) from public.posts where user_id<>(select auth.uid()) and created_at<=now()),
   (select max(created_at) from public.sync_shares where user_id<>(select auth.uid()) and created_at<=now()),
   (select max(created_at) from public.sync_comments where user_id<>(select auth.uid()) and created_at<=now())
 ),(select max(created_at) from public.phrase_submissions where user_id<>(select auth.uid()) and created_at<=now())
$$;
revoke all on function public.feed_activity() from public,anon,authenticated;
grant execute on function public.feed_activity() to authenticated;
