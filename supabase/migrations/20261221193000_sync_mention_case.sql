-- Allow a tag-only edit and match display names regardless of capitalisation.
create or replace function cyphers_internal.sync_mention_notice() returns trigger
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
    if recipient<>new.user_id and not recipient=any(seen) then
      seen := array_append(seen,recipient);
      if cardinality(seen)>10 then raise exception 'Mention up to 10 members.'; end if;
    end if;
    if prior @> jsonb_build_array(jsonb_build_object('id',recipient,'name',label)) then continue; end if;
    if public.is_blocked(new.user_id,recipient) or not exists (
      select from public.member_cards m where m.id=recipient and lower(m.display_name)=lower(label) and (m.public_profile or m.id=new.user_id)
    ) then raise exception 'That member is unavailable. Review your @mentions.'; end if;
    if recipient=new.user_id or exists (select from public.social_notifications
      where post_id=new.id and user_id=recipient and kind='sync_mention') then continue; end if;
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
