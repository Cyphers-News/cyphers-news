-- Deploy after sync_feedback. No client can choose the recipient of a notice.
begin;
alter table public.social_notifications drop constraint social_notifications_kind_check;
alter table public.social_notifications add constraint social_notifications_kind_check check (kind in (
 'project_approved','project_declined','project_removed','credit_request','credit_confirmed','credit_declined',
 'stream_approved','stream_declined','stream_cancelled','stream_invite','invite_accepted','invite_declined',
 'project_submitted','stream_submitted','friend_received','friend_sent','friend_accepted',
 'sync_like','sync_comment','sync_repost','sync_quote'));
alter table public.social_notifications add column post_id uuid references public.posts(id) on delete cascade;
create index on public.social_notifications(post_id) where post_id is not null;

-- A quote is an authored post pointing at an original. A repost has no added text.
create table public.sync_shares(
 user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 post_id uuid not null references public.posts(id) on delete cascade,
 quote_id uuid references public.posts(id) on delete cascade,
 created_at timestamptz not null default now(),
 check (quote_id is distinct from post_id)
);
create unique index on public.sync_shares(user_id,post_id) where quote_id is null;
create unique index on public.sync_shares(quote_id) where quote_id is not null;
create index on public.sync_shares(post_id);
alter table public.sync_shares enable row level security;
revoke all on public.sync_shares from public,anon,authenticated;
grant select,insert(post_id,quote_id),delete on public.sync_shares to authenticated;
create policy visible_shares on public.sync_shares for select to authenticated using (
 public.member_content_visible(user_id, false) and exists(select from public.posts p where p.id=post_id) and
 (quote_id is null or exists(select from public.posts q where q.id=quote_id)));
create policy own_share on public.sync_shares for insert to authenticated with check (
 user_id=auth.uid() and exists(select from public.posts p where p.id=post_id) and
 (quote_id is null or exists(select from public.posts q where q.id=quote_id and q.user_id=auth.uid())));
create policy undo_share on public.sync_shares for delete to authenticated using(user_id=auth.uid());

create trigger guard_sync_shares before insert on public.sync_shares for each row execute function cyphers_internal.guard_sync_member();

create function cyphers_internal.record_member_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare recipient uuid; action text; other_member uuid;
begin
 if tg_table_name='projects' then
   insert into public.social_notifications(user_id,project_id,kind) values(new.submitter_id,new.id,'project_submitted');
 elsif tg_table_name='streams' then
   insert into public.social_notifications(user_id,stream_id,kind) values(new.host_id,new.id,'stream_submitted');
 elsif tg_table_name='friendships' then
   other_member:=case when new.requested_by=new.user_a then new.user_b else new.user_a end;
   if tg_op='INSERT' and new.status='pending' then
     -- Pending requests already have their own badge and controls.
     insert into public.social_notifications(user_id,actor_id,kind,read_at)
       values(other_member,new.requested_by,'friend_received',now()),(new.requested_by,other_member,'friend_sent',now());
   elsif tg_op='UPDATE' and old.status='pending' and new.status::text in ('accepted','friends') then
     insert into public.social_notifications(user_id,actor_id,kind,read_at)
       values(new.requested_by,other_member,'friend_accepted',null),(other_member,new.requested_by,'friend_accepted',now());
   end if;
 else
   if auth.uid() is distinct from new.user_id then raise exception 'Sign in to interact.'; end if;
   select user_id into recipient from public.posts where id=new.post_id;
   if recipient is null or recipient=new.user_id then return new; end if;
   if tg_table_name='sync_comments' then action:='sync_comment';
   elsif tg_table_name='sync_likes' then action:='sync_like';
   elsif new.quote_id is null then action:='sync_repost';
   else action:='sync_quote';end if;
   -- Avoid bell spam when a member toggles a reaction or share.
   if action in ('sync_like','sync_repost') and exists(
     select from public.social_notifications n where n.post_id=new.post_id and n.actor_id=new.user_id
     and n.kind=action and n.created_at>now()-interval '1 hour') then return new; end if;
   insert into public.social_notifications(user_id,actor_id,kind,post_id,detail)
     values(recipient,new.user_id,action,new.post_id,new.post_id::text);
 end if;
 return new;
end $$;
revoke all on function cyphers_internal.record_member_activity() from public,anon,authenticated;
create trigger project_receipt after insert on public.projects for each row execute function cyphers_internal.record_member_activity();
create trigger stream_receipt after insert on public.streams for each row execute function cyphers_internal.record_member_activity();
create trigger friendship_history after insert or update of status on public.friendships for each row execute function cyphers_internal.record_member_activity();
create trigger like_notice after insert on public.sync_likes for each row execute function cyphers_internal.record_member_activity();
create trigger comment_notice after insert on public.sync_comments for each row execute function cyphers_internal.record_member_activity();
create trigger share_notice after insert on public.sync_shares for each row execute function cyphers_internal.record_member_activity();
commit;
