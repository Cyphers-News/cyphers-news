alter table public.social_notifications drop constraint social_notifications_kind_check;
alter table public.social_notifications add constraint social_notifications_kind_check check (kind in (
 'project_approved','project_declined','project_removed','credit_request','credit_confirmed','credit_declined',
 'stream_approved','stream_declined','stream_cancelled','stream_invite','invite_accepted','invite_declined',
 'project_submitted','stream_submitted','friend_received','friend_sent','friend_accepted',
 'sync_like','sync_comment','sync_repost','sync_quote','sync_reply','sync_mention'));

alter table public.posts add column mentions jsonb not null default '[]'
  check (jsonb_typeof(mentions) = 'array' and jsonb_array_length(mentions) <= 50 and octet_length(mentions::text) <= 16000);
grant select(mentions), insert(mentions), update(mentions) on public.posts to authenticated;
create unique index sync_mention_once on public.social_notifications(post_id,user_id) where kind='sync_mention';
create index sync_mentions_by_actor on public.social_notifications(actor_id,created_at) where kind='sync_mention';

-- Only selected public members whose exact names appear at the supplied character
-- positions are valid. Existing tags may move after a rename without notifying again.
create function cyphers_internal.sync_mention_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  tag jsonb;
  recipient uuid;
  label text;
  pos integer;
  stop_at integer := 0;
  prior jsonb := '[]';
  seen uuid[] := '{}';
begin
  if new.user_id is distinct from auth.uid() then raise exception 'Only the author can tag members.'; end if;
  if tg_op='UPDATE' then
    prior := old.mentions;
    if new.body=old.body and new.mentions<>prior then raise exception 'Edit the post to change its tags.'; end if;
  end if;
  perform public.account_check(new.user_id);
  for tag in select value from jsonb_array_elements(new.mentions) loop
    recipient := (tag->>'id')::uuid;
    label := tag->>'name';
    pos := (tag->>'start')::integer;
    if recipient is null or label is null or label='' or pos is null or pos<stop_at or pos>1000
      or tag<>jsonb_build_object('id',recipient,'name',label,'start',pos)
      or substring(new.body from pos+1 for length(label)+1) <> '@'||label
      or (pos>0 and substring(new.body from pos for 1) ~ '[[:alnum:]_@]')
      or substring(new.body from pos+length(label)+2 for 1) ~ '[[:alnum:]_]'
    then raise exception 'Check your @mentions and try again.'; end if;
    stop_at := pos+length(label)+1;
    if prior @> jsonb_build_array(jsonb_build_object('id',recipient,'name',label)) then continue; end if;
    if public.is_blocked(new.user_id,recipient) or not exists (
      select from public.member_cards m where m.id=recipient and m.display_name=label and (m.public_profile or m.id=new.user_id)
    ) then raise exception 'That member is unavailable. Review your @mentions.'; end if;
    if recipient=new.user_id or recipient=any(seen) then continue; end if;
    seen := array_append(seen,recipient);
    if cardinality(seen)>10 then raise exception 'Mention up to 10 members.'; end if;
    if (select count(*) from public.social_notifications n where n.actor_id=new.user_id
      and n.kind='sync_mention' and n.created_at>now()-interval '24 hours') >= 100
    then raise exception 'Daily mention limit reached.'; end if;
    insert into public.social_notifications(user_id,actor_id,kind,post_id,detail)
      values(recipient,new.user_id,'sync_mention',new.id,new.id::text)
      on conflict (post_id,user_id) where kind='sync_mention' do nothing;
  end loop;
  return new;
end $$;
revoke all on function cyphers_internal.sync_mention_notice() from public,anon,authenticated;
create trigger sync_mention_notice after insert or update of body,mentions on public.posts
  for each row when (new.mentions <> '[]'::jsonb) execute function cyphers_internal.sync_mention_notice();

-- Preserve the two-argument quote RPC for open tabs.
create function public.sync_quote(original_id uuid, words text, tags jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare new_id uuid;
begin
  if auth.uid() is null or words is null or words !~ '[^[:space:]]' or length(words)>1000
    then raise exception 'Write a quote of 1 to 1000 characters.'; end if;
  insert into public.posts(user_id,body,mentions) values(auth.uid(),btrim(words),tags) returning id into new_id;
  insert into public.sync_shares(post_id,quote_id) values(original_id,new_id);
  return new_id;
end $$;
revoke all on function public.sync_quote(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.sync_quote(uuid,text,jsonb) to authenticated;
