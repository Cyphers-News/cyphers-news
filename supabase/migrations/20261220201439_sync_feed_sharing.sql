-- A post and the reference it quotes must succeed or fail together.
create function public.sync_quote(original_id uuid, words text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null or words is null or words !~ '[^[:space:]]' or length(words)>1000
    then raise exception 'Write a quote of 1 to 1000 characters.'; end if;
  insert into public.posts(user_id,body) values(auth.uid(),btrim(words)) returning id into new_id;
  insert into public.sync_shares(post_id,quote_id) values(original_id,new_id);
  return new_id;
end $$;

-- Keep one card per original. A repost moves it to the top, retaining its
-- original authorship and thread. All joins use the reader's access policies.
create index sync_reposts_by_post on public.sync_shares(post_id,created_at desc) where quote_id is null;
create function public.sync_feed(member_id uuid default null, older_than timestamptz default null,
 page_size int default 20, single_id uuid default null, search_term text default null)
returns table(id uuid,user_id uuid,body text,photo_url text,created_at timestamptz,
 feed_at timestamptz, shared_by uuid, reposted boolean, original jsonb)
language sql stable security invoker set search_path = '' as $$
  with page as (
    select p.id,p.user_id,p.body,p.photo_url,p.created_at,
           greatest(p.created_at,r.created_at) as feed_at,r.user_id as shared_by
    from public.posts p
    left join lateral (
      select s.user_id,s.created_at from public.sync_shares s
      where s.post_id=p.id and s.quote_id is null and single_id is null
      and (member_id is null or s.user_id=member_id)
      order by s.created_at desc,s.user_id limit 1
    ) r on true
    where (single_id is null or p.id=single_id)
      and (member_id is null or p.user_id=member_id or r.user_id is not null)
      and (search_term is null or strpos(lower(p.body),lower(search_term))>0)
      and (older_than is null or greatest(p.created_at,r.created_at)<older_than)
    order by feed_at desc,p.id desc limit least(greatest(page_size,1),100)
  )
  select page.*, exists(select from public.sync_shares m where m.user_id=(select auth.uid())
    and m.post_id=page.id and m.quote_id is null),
    case when o.id is not null then jsonb_build_object('id',o.id,'user_id',o.user_id,'body',o.body,
      'photo_url',o.photo_url,'created_at',o.created_at) end
  from page
  left join public.sync_shares q on q.quote_id=page.id
  left join public.posts o on o.id=q.post_id
  order by page.feed_at desc,page.id desc
$$;
revoke all on function public.sync_quote(uuid,text),public.sync_feed(uuid,timestamptz,int,uuid,text) from public,anon,authenticated;
grant execute on function public.sync_quote(uuid,text),public.sync_feed(uuid,timestamptz,int,uuid,text) to authenticated;
