-- No table privileges for browsers. Keep the existing per-row admin audit
-- inside one transaction and refuse stale snapshots.
create schema phrase_review;
revoke all on schema phrase_review from public,anon;
grant usage on schema phrase_review to authenticated;

create function phrase_review.progress() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.admin_require();
 return (select jsonb_build_object(
   'remaining',count(*) filter(where q.status='approved'),
   'recent',count(*) filter(where q.status='exported' and q.reviewed_at>=now()-interval '24 hours'),
   'exported',count(*) filter(where q.status='exported'))
 from public.phrase_db_queue q join public.phrase_submissions s on s.id=q.submission_id);
end $$;

create function phrase_review.finish(batch jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare item record; done int:=0;
begin
 perform public.admin_require();
 if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch) not between 1 and 100 then
   raise exception 'Choose 1 to 100 approved entries.';end if;
 for item in
   select q.id from public.phrase_db_queue q
   join public.phrase_submissions s on s.id=q.submission_id
   where q.status='approved' and exists (
     select from jsonb_to_recordset(batch) as b(id uuid, phrase text, final_text text)
     where b.id=q.id and b.phrase=s.phrase and b.final_text is not distinct from q.final_text
   )
   order by q.id for update of q,s
 loop
   perform public.admin_phrase_decide(item.id,'exported',null);
   done:=done+1;
 end loop;
 if done<>jsonb_array_length(batch) then raise exception 'The list changed. Refresh before trying again.'; end if;
 return jsonb_build_object('done',done);
end $$;
create function public.admin_export_progress() returns jsonb language sql stable security invoker set search_path=''
 as $$select phrase_review.progress()$$;
create function public.admin_finish_export(batch jsonb) returns jsonb language sql security invoker set search_path=''
 as $$select phrase_review.finish(batch)$$;
revoke all on function public.admin_export_progress(),public.admin_finish_export(jsonb),phrase_review.progress(),phrase_review.finish(jsonb) from public,anon,authenticated;
grant execute on function public.admin_export_progress(),public.admin_finish_export(jsonb),phrase_review.progress(),phrase_review.finish(jsonb) to authenticated;
