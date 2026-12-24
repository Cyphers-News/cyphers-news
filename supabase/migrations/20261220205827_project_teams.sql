-- The original maker stays on projects for existing clients. Extra credits
-- are private until moderation and individual consent are complete.
create schema project_private;
revoke all on schema project_private from public, anon;
grant usage on schema project_private to authenticated;
alter table public.projects add column maker_role text not null default 'Maker';
create table project_private.makers (
 project_id uuid references public.projects on delete cascade,
 position int check(position between 2 and 12),
 member_id uuid references public.profiles on delete cascade,
 external_name text,
 site text,
 job text not null,
 confirmed boolean not null,
 primary key(project_id,position),
 unique(project_id,member_id),
 check(num_nonnulls(member_id,external_name)=1)
);
create index maker_member_idx on project_private.makers(member_id);
create unique index maker_named_idx on project_private.makers(project_id,lower(external_name));
alter table project_private.makers enable row level security;
revoke all on project_private.makers from public,anon,authenticated;

create function project_private.submit(item jsonb, makers jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); first_maker jsonb:=makers->0; pid uuid; m jsonb;
 who uuid; label text; link text; job text; piece text; chk record;
 i int:=0; leaders int:=0;
begin
 if me is null or jsonb_typeof(makers) is distinct from 'array' or jsonb_array_length(makers) not between 1 and 12 then
   raise exception 'Choose between 1 and 12 makers'; end if;
 select public.project_submit(item->>'title',item->>'url',item->>'category',item->>'description',item->>'cover_url',
   coalesce((first_maker->>'member')::uuid=me,false),(first_maker->>'member')::uuid,first_maker->>'name',first_maker->>'site') into pid;
 for m in select value from jsonb_array_elements(makers) loop
   i:=i+1;
   who:=(m->>'member')::uuid;
   label:=nullif(btrim(regexp_replace(m->>'name','[[:space:]]+',' ','g')),'');
   job:=btrim(regexp_replace(coalesce(m->>'role',''),'[[:space:]]+',' ','g'));
   link:=nullif(btrim(m->>'site'),'');
   if char_length(job) not between 1 and 40 then raise exception 'Check the role for maker %',i;end if;
   if lower(job) in ('ceo','chief executive officer') then leaders:=leaders+1; end if;
   if leaders>1 then raise exception 'Choose a single CEO';end if;
   if who is not null then
     label:=null;link:=null;
     if who<>me and (not exists(select from public.profiles p where p.id=who and public.member_in_good_standing(p.id))
        or exists(select from public.blocks b where (b.blocker_id=me and b.blocked_id=who) or (b.blocker_id=who and b.blocked_id=me)))
     then raise exception 'That member cannot be tagged'; end if;
   elsif label is null or length(label)>80 or (link is not null and (length(link)>2048 or link !~ '^https://[A-Za-z0-9-]+([.][A-Za-z0-9-]+)+(:[0-9]{1,5})?([/?#][^[:space:]<>"]*)?$'))
   then raise exception 'Check the name and website of maker %',i;end if;
   foreach piece in array array_remove(array[job,label],null) loop
     select * into chk from public.mod_check(piece);
     if chk.ok is not true then raise exception '%',coalesce(chk.note,'Please revise the credit.');end if;
   end loop;
   if i=1 then
     update public.projects set maker_role=job where id=pid;
   else
     if exists(select from public.projects p where p.id=pid and (p.developer_member_id=who or lower(p.developer_name)=lower(label)))
     then raise exception 'Each maker can only be credited once';end if;
     insert into project_private.makers values(pid,i,who,label,link,job,who is null or who=me);
   end if;
 end loop;
 return pid;
end $$;

create function project_private.notify() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.social_notifications(user_id,actor_id,kind,project_id)
 select m.member_id,new.submitter_id,'credit_request',new.id from project_private.makers m
 where m.project_id=new.id and not m.confirmed and public.member_in_good_standing(m.member_id)
 and not exists(select from public.blocks b where (b.blocker_id=m.member_id and b.blocked_id=new.submitter_id)
 or (b.blocked_id=m.member_id and b.blocker_id=new.submitter_id));
 return new;
end $$;
create trigger project_team_notice after update of status on public.projects for each row
 when (old.status='pending' and new.status='approved') execute function project_private.notify();

create function project_private.respond(pid uuid, decision boolean) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); owner_id uuid;
begin
 if me is null or decision is null then raise exception 'Choose whether to accept this credit';end if;
 perform public.account_check(me);
 select p.submitter_id into owner_id from public.projects p where p.id=pid and p.status='approved' for update;
 if not found then raise exception 'Project unavailable';end if;
 if not exists(select from project_private.makers where project_id=pid and member_id=me and not confirmed) then
   perform public.project_credit_respond(pid,decision);return;
 end if;
 if decision then
   if not public.member_content_visible(owner_id) then raise exception 'Project unavailable';end if;
   update project_private.makers set confirmed=true where project_id=pid and member_id=me;
 else
   delete from project_private.makers where project_id=pid and member_id=me;
 end if;
 update public.social_notifications set read_at=now() where user_id=me and project_id=pid and kind='credit_request';
 insert into public.social_notifications(user_id,actor_id,kind,project_id)
 values(owner_id,me,case when decision then 'credit_confirmed' else 'credit_declined' end,pid);
end $$;

create function project_private.mine() returns setof jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(x)||jsonb_build_object('role',p.maker_role) from public.project_mine() x join public.projects p on p.id=x.id
 union all
 select jsonb_build_object('id',p.id,'title',p.title,'url',p.url,'category',p.category,'cover_url',p.cover_url,
 'status',p.status,'is_submitter',false,'credit_pending',true,'submitter_name',sc.display_name,'created_at',p.created_at,'role',m.job)
 from project_private.makers m join public.projects p on p.id=m.project_id
 left join public.member_cards sc on sc.id=p.submitter_id
 where m.member_id=auth.uid() and not m.confirmed and p.status='approved' and public.member_content_visible(p.submitter_id)
$$;

create function project_private.credits(ids uuid[],review boolean) returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or cardinality(ids)>200 then raise exception 'Invalid request';end if;
 if review is true then perform public.admin_require(); end if;
 return query
 select jsonb_build_object('id',p.id,'role',case when review or p.developer_confirmed or p.developer_name is not null then p.maker_role end,
 'extra',coalesce((select jsonb_agg(jsonb_build_object('member',m.member_id,'name',coalesce(mc.display_name,m.external_name,'Member'),
 'role',m.job,'site',m.site) order by m.position)
 from project_private.makers m left join public.member_cards mc on mc.id=m.member_id
 where m.project_id=p.id and (review or (m.confirmed and (m.member_id is null or
 (public.member_in_good_standing(m.member_id) and public.member_content_visible(m.member_id)))))),'[]'::jsonb))
 from public.projects p where p.id=any(ids) and (review or (p.status='approved' and public.member_content_visible(p.submitter_id)
 and public.member_in_good_standing(p.submitter_id)));
end $$;
revoke all on all functions in schema project_private from public,anon,authenticated;
grant execute on function project_private.submit(jsonb,jsonb),project_private.respond(uuid,boolean),project_private.mine(),project_private.credits(uuid[],boolean) to authenticated;
create function public.project_team_submit(item jsonb,makers jsonb) returns uuid language sql security invoker set search_path='' as $$select project_private.submit(item,makers)$$;
create function public.project_team_respond(pid uuid,decision boolean) returns void language sql security invoker set search_path='' as $$select project_private.respond(pid,decision)$$;
create function public.project_team_mine() returns setof jsonb language sql stable security invoker set search_path='' as $$select * from project_private.mine()$$;
create function public.project_credits(ids uuid[],review boolean default false) returns setof jsonb language sql stable security invoker set search_path='' as $$select * from project_private.credits(ids,review)$$;
revoke all on function public.project_team_submit(jsonb,jsonb),public.project_team_respond(uuid,boolean),public.project_team_mine(),public.project_credits(uuid[],boolean) from public,anon,authenticated;
grant execute on function public.project_team_submit(jsonb,jsonb),public.project_team_respond(uuid,boolean),public.project_team_mine(),public.project_credits(uuid[],boolean) to authenticated;
