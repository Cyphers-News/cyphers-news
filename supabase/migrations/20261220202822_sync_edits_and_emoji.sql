-- Author-only text edits. Keep attachment, ownership, point in the feed and links intact.
alter table public.posts add column edited_at timestamptz;
alter table public.sync_comments add column edited_at timestamptz;
grant update(body) on public.posts,public.sync_comments to authenticated;
create policy edit_own_post on public.posts for update to authenticated
 using (user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy edit_own_comment on public.sync_comments for update to authenticated
 using (user_id=(select auth.uid()) and exists(select from public.posts p where p.id=post_id))
 with check(user_id=(select auth.uid()) and exists(select from public.posts p where p.id=post_id));

create function cyphers_internal.check_sync_text() returns trigger
language plpgsql security definer set search_path='' as $$
declare chk record;
begin
  if new.user_id is distinct from auth.uid() then raise exception 'Only the author can change this.'; end if;
  perform public.account_check(new.user_id);
  if new.body is null then raise exception 'Missing text.'; end if;
  if new.body !~ '[^[:space:]]' then
    if tg_table_name='sync_comments' then raise exception 'Write a comment.'; end if;
    if new.photo_url is null then raise exception 'Write something or add a photo.'; end if;
  else
    select * into chk from public.mod_check(new.body);
    if not chk.ok then raise exception '%',coalesce(chk.note,'Please revise the wording.'); end if;
  end if;
  if tg_op='UPDATE' then new.edited_at=now(); end if;
  return new;
end $$;
revoke all on function cyphers_internal.check_sync_text() from public,anon,authenticated;
create trigger sync_post_text before update of body on public.posts for each row execute function cyphers_internal.check_sync_text();
create trigger sync_comment_text before insert or update of body on public.sync_comments for each row execute function cyphers_internal.check_sync_text();

-- One changeable emoji per member per target. Keep existing likes independent.
create table public.sync_emoji (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  post_id uuid references public.posts on delete cascade,
  comment_id uuid references public.sync_comments on delete cascade,
  emoji text not null,
  target_id uuid generated always as (coalesce(post_id,comment_id)) stored,
  primary key(user_id,target_id),
  check (num_nonnulls(post_id,comment_id)=1),
  check (char_length(emoji) between 1 and 32 and emoji collate "C" ~
    U&'^([#*0-9]\FE0F?\20E3|[©®‼⁉™ℹ↔-↙↩↪⌚-⏺Ⓜ▪-◾☀-➿⤴⤵⬅-⭕〰〽㊗㊙🀀-🫿][\FE0F\200D↔-↙↩↪🀀-🫿☀-➿⬅-⭕\+0E0020-\+0E007F]*)$')
);
create index sync_emoji_post on public.sync_emoji(post_id);
create index sync_emoji_comment on public.sync_emoji(comment_id);
alter table public.sync_emoji enable row level security;
revoke all on public.sync_emoji from public,anon,authenticated;
grant select,insert(post_id,comment_id,emoji),update(emoji),delete on public.sync_emoji to authenticated;
create policy emoji_target on public.sync_emoji as restrictive for all to authenticated using (
  exists(select from public.posts p where p.id=post_id)
  or exists(select from public.sync_comments c where c.id=comment_id)
);
create policy read_emoji on public.sync_emoji for select to authenticated using(public.member_content_visible(user_id,false));
create policy add_emoji on public.sync_emoji for insert to authenticated with check(user_id=(select auth.uid()));
create policy change_emoji on public.sync_emoji for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy remove_emoji on public.sync_emoji for delete to authenticated using(user_id=(select auth.uid()));
create trigger sync_emoji_guard before insert or update on public.sync_emoji for each row execute function cyphers_internal.guard_sync_member();

create function public.sync_emoji_counts(ids uuid[], for_comments boolean default false)
returns table(target_id uuid,emoji text,total bigint,mine boolean)
language sql stable security invoker set search_path='' as $$
 select e.target_id,e.emoji,count(*),bool_or(e.user_id=(select auth.uid()))
 from public.sync_emoji e where (case when for_comments then e.comment_id else e.post_id end)=any(ids)
 group by e.target_id,e.emoji order by count(*) desc,e.emoji
$$;
revoke all on function public.sync_emoji_counts(uuid[],boolean) from public,anon,authenticated;
grant execute on function public.sync_emoji_counts(uuid[],boolean) to authenticated;

create function public.sync_details(ids uuid[],for_comments boolean default false)
returns table(target_id uuid,edited_at timestamptz,reactions jsonb)
language sql stable security invoker set search_path='' as $$
 with targets as (
   select p.id,p.edited_at from public.posts p where not for_comments and p.id=any(ids)
   union all
   select c.id,c.edited_at from public.sync_comments c where for_comments and c.id=any(ids)
 )
 select t.id,t.edited_at,coalesce(jsonb_agg(jsonb_build_object('emoji',r.emoji,'total',r.total,'mine',r.mine)
   order by r.total desc,r.emoji) filter(where r.emoji is not null),'[]'::jsonb)
 from targets t left join public.sync_emoji_counts(ids,for_comments) r on r.target_id=t.id
 group by t.id,t.edited_at
$$;
revoke all on function public.sync_details(uuid[],boolean) from public,anon,authenticated;
grant execute on function public.sync_details(uuid[],boolean) to authenticated;
