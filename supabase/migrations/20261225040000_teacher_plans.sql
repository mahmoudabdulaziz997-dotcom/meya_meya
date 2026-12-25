alter table public.marking_guides add column distribution text not null default '' check(length(distribution)<=512),
 add column model_path text;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('model-answers','model-answers',false,5242880,array['image/jpeg','image/png','application/pdf']);
create policy own_model on storage.objects for select to authenticated using
 (bucket_id='model-answers' and split_part(name,'/',1)=auth.uid()::text and public.my_role()='teacher');
create policy add_model on storage.objects for insert to authenticated with check
 (bucket_id='model-answers' and split_part(name,'/',1)=auth.uid()::text and public.my_role()='teacher');

create table public.teacher_plans(
 teacher uuid primary key references public.profiles on delete cascade,
 status text not null check(status in ('trial','active','paused')),
 monthly_limit int not null check(monthly_limit between 0 and 10000),
 period date, used integer not null default 0);
alter table public.teacher_plans enable row level security;
revoke all on public.teacher_plans from anon,authenticated;
grant select on public.teacher_plans to authenticated;
create policy read_plan on public.teacher_plans for select to authenticated using(teacher=auth.uid() or public.my_role()='admin');

create function public.manage_teacher(target uuid, state text, cap int) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if my_role() is distinct from 'admin' or target=auth.uid() then raise exception 'Forbidden' using errcode='42501'; end if;
 update profiles p set role='teacher' from auth.users u
 where p.id=target and u.id=p.id and u.email_confirmed_at is not null
 and (p.role='teacher' or (p.role='student' and p.requested_role='teacher'));
 if not found then raise exception 'Verified teacher request required'; end if;
 insert into teacher_plans(teacher,status,monthly_limit) values(target,state,cap)
 on conflict(teacher) do update set status=excluded.status, monthly_limit=excluded.monthly_limit;
end $$;
create function public.reserve_review() returns boolean language plpgsql security definer
set search_path=public,pg_temp as $$
declare m date:=date_trunc('month',now() at time zone 'UTC')::date;
begin
 update teacher_plans set used=case when period=m then used+1 else 1 end,period=m
 where teacher=auth.uid() and my_role()='teacher' and status in ('trial','active')
 and monthly_limit>0 and (period is distinct from m or used<monthly_limit);
 return found;
end $$;
revoke all on function public.manage_teacher(uuid,text,int),public.reserve_review() from public,anon;
grant execute on function public.manage_teacher(uuid,text,int),public.reserve_review() to authenticated;

-- Existing catalog rows have no author. Keep them available to staff.
alter table public.subjects add column created_by uuid references public.profiles;
alter table public.subjects alter column created_by set default auth.uid();
alter policy staff_subject on public.subjects with check
 (created_by=auth.uid() and public.my_role() in ('teacher','admin'));
alter policy subjects_read on public.subjects using
 (created_by=auth.uid() or public.my_role()='admin' or (created_by is null and public.my_role()='teacher')
 or exists(select from public.courses c where c.subject_id=subjects.id));
