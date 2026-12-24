-- Use the same confirmed credits for profile placement and edit access.
create function project_private.role_for(p public.projects, maker uuid) returns text
language sql stable security invoker set search_path='' as $$
  select case when p.developer_confirmed and p.developer_member_id=maker then p.maker_role
    else (select m.job from project_private.makers m
          where m.project_id=p.id and m.member_id=maker and m.confirmed limit 1) end
$$;
revoke all on function project_private.role_for(public.projects,uuid) from public, anon, authenticated;

create function project_private.portfolio(maker uuid) returns setof jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',p.id,'title',p.title,'url',p.url,'description',p.description,
    'category',p.category,'cover_url',p.cover_url,'role',project_private.role_for(p,maker))
  from public.projects p
  where auth.uid() is not null and public.account_active(auth.uid())
    and p.status='approved' and public.member_content_visible(p.submitter_id)
    and public.member_in_good_standing(p.submitter_id)
    and public.member_content_visible(maker) and public.member_in_good_standing(maker)
    and project_private.role_for(p,maker) is not null
  order by p.decided_at desc, p.id
$$;

create table project_private.edits (
  id uuid primary key default gen_random_uuid(),
  project_id uuid unique not null references public.projects on delete cascade,
  editor uuid not null references public.profiles on delete cascade,
  title text not null, url text not null, description text, category text not null,
  created_at timestamptz not null default now()
);
alter table project_private.edits enable row level security;
revoke all on project_private.edits from public,anon,authenticated;

create function project_private.suggest(pid uuid, changes jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  p public.projects;
  t text:=btrim(regexp_replace(coalesce(changes->>'title',''),'\s+',' ','g'));
  d text:=nullif(btrim(changes->>'description'),'');
  link text:=btrim(coalesce(changes->>'url',''));
  cat text:=changes->>'category';
  piece text;
  chk record;
begin
  if me is null then raise exception 'Sign in first'; end if;
  perform public.account_check(me);
  select * into p from public.projects where id=pid and status='approved' for update;
  if not found or project_private.role_for(p,me) is null or not public.member_content_visible(p.submitter_id)
    or not public.member_in_good_standing(p.submitter_id) or not public.member_in_good_standing(me)
    then raise exception 'Only confirmed makers can edit a live project'; end if;
  if length(t) not between 1 and 80 or length(d)>400 then raise exception 'Check the title and description length'; end if;
  if length(link)>2048 or link !~ '^https://[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]{1,5})?([/?#][^\s<>"]*)?$'
    then raise exception 'Enter a full https:// address'; end if;
  if not exists(select from public.project_categories where slug=cat and active) then raise exception 'Choose a category'; end if;
  if (t,d,link,cat) is not distinct from (p.title,p.description,p.url,p.category) then raise exception 'Nothing changed'; end if;
  if exists(select from project_private.edits where project_id=pid) then raise exception 'This project already has changes awaiting review'; end if;
  if (select count(*) from project_private.edits where editor=me)>=3 then raise exception 'Wait for your other edits to be reviewed'; end if;
  foreach piece in array array_remove(array[t,d],null) loop
    select * into chk from public.mod_check(piece);
    if chk.ok is not true then raise exception 'Please revise the project text'; end if;
  end loop;
  insert into project_private.edits(project_id,editor,title,url,description,category) values(pid,me,t,link,d,cat);
end $$;

create function project_private.edit_queue() returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform public.admin_require();
  return query select to_jsonb(e)||jsonb_build_object('editor_name',mc.display_name,
    'previous',jsonb_build_object('title',p.title,'url',p.url,'description',p.description,'category',p.category))
    from project_private.edits e join public.projects p on p.id=e.project_id
    left join public.member_cards mc on mc.id=e.editor
    where p.status='approved' order by e.created_at limit 100;
end $$;

create function project_private.review_edit(eid uuid, accept boolean) returns void
language plpgsql security definer set search_path='' as $$
declare e project_private.edits; p public.projects;
begin
  perform public.admin_require();
  select * into e from project_private.edits where id=eid for update;
  if not found or accept is null then raise exception 'Invalid or completed review'; end if;
  select * into p from public.projects where id=e.project_id for update;
  if accept then
    if p.status<>'approved' or project_private.role_for(p,e.editor) is null
      or not public.member_in_good_standing(e.editor) or not public.member_in_good_standing(p.submitter_id)
      then raise exception 'Project or maker is no longer eligible'; end if;
    update public.projects set title=e.title,url=e.url,description=e.description,category=e.category where id=e.project_id;
  end if;
  perform public.admin_log(case when accept then 'project:edit_approved' else 'project:edit_declined' end,e.editor,
    jsonb_build_object('project',p.id,'title',e.title,'previous_title',p.title));
  insert into public.social_notifications(user_id,kind,project_id,detail)
    values(e.editor,case when accept then 'project_approved' else 'project_declined' end,p.id,'project_edit');
  delete from project_private.edits where id=e.id;
end $$;

create function public.creator_projects(maker uuid) returns setof jsonb
language sql security invoker set search_path='' as $$ select * from project_private.portfolio(maker) $$;
revoke all on function project_private.portfolio(uuid), public.creator_projects(uuid) from public,anon,authenticated;
grant execute on function project_private.portfolio(uuid), public.creator_projects(uuid) to authenticated;

create function public.project_edit(pid uuid, changes jsonb) returns void
language sql security invoker set search_path='' as $$ select project_private.suggest(pid, changes) $$;
revoke all on function project_private.suggest(uuid, jsonb), public.project_edit(uuid, jsonb) from public,anon,authenticated;
grant execute on function project_private.suggest(uuid, jsonb), public.project_edit(uuid, jsonb) to authenticated;

create function public.admin_project_edits() returns setof jsonb
language sql security invoker set search_path='' as $$ select * from project_private.edit_queue() $$;
revoke all on function project_private.edit_queue(), public.admin_project_edits() from public,anon,authenticated;
grant execute on function project_private.edit_queue(), public.admin_project_edits() to authenticated;

create function public.admin_review_project_edit(eid uuid, accept boolean) returns void
language sql security invoker set search_path='' as $$ select project_private.review_edit(eid, accept) $$;
revoke all on function project_private.review_edit(uuid, boolean), public.admin_review_project_edit(uuid, boolean) from public,anon,authenticated;
grant execute on function project_private.review_edit(uuid, boolean), public.admin_review_project_edit(uuid, boolean) to authenticated;
notify pgrst,'reload schema';
