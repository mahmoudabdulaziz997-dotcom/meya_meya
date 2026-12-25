alter table assignments add column selected_only boolean not null default false,
 add column resource_path text;
create table assignment_recipients(
 assignment_id uuid references assignments on delete cascade,
 student_id uuid references profiles on delete cascade,
 primary key(assignment_id,student_id)
);
alter table assignment_recipients enable row level security;
revoke all on assignment_recipients from public,anon,authenticated;
grant select on assignment_recipients to authenticated;
create policy recipients_read on assignment_recipients for select to authenticated
using(family(student_id) or exists(select from assignments a where a.id=assignment_id and teaches(a.course_id)));

create function assignment_visible(a uuid,c uuid,restricted boolean) returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select from enrollments e where e.course_id=c and family(e.student_id)
 and (not restricted or exists(select from assignment_recipients r where r.assignment_id=a and r.student_id=e.student_id)))
$$;
drop policy view_assignments on assignments;
create policy view_assignments on assignments for select to authenticated using(assignment_visible(id,course_id,selected_only));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('question-files','question-files',false,10485760,array['image/jpeg','image/png','application/pdf']);
create policy upload_question on storage.objects for insert to authenticated
 with check(bucket_id='question-files' and split_part(name,'/',1)=auth.uid()::text
 and exists(select from courses c where c.id::text=split_part(objects.name,'/',2) and teaches(c.id)));
create policy view_question on storage.objects for select to authenticated
 using(bucket_id='question-files' and (split_part(name,'/',1)=auth.uid()::text or
 exists(select from assignments a where a.resource_path=objects.name and a.course_id::text=split_part(objects.name,'/',2))));

create function assign_homework(c uuid,lesson uuid,heading text,question text,deadline timestamptz,marks numeric,resource text,recipients uuid[])
returns uuid language plpgsql security definer set search_path=public as $$
declare task uuid;
begin
 if not coalesce(teaches(c),false) or (lesson is not null and not exists(select from lessons where id=lesson and course_id=c))
 or (resource is not null and (not starts_with(resource,auth.uid()::text||'/'||c::text||'/') or not exists(select from storage.objects where bucket_id='question-files' and name=resource)))
 then raise insufficient_privilege; end if;
 if nullif(trim(heading),'') is null or (nullif(trim(question),'') is null and resource is null) or deadline is null or marks<=0
 or cardinality(recipients)=0 then raise exception 'Incomplete homework'; end if;
 insert into assignments(course_id,lesson_id,title,instructions,due_at,max_score,resource_path,selected_only)
 values(c,lesson,heading,coalesce(question,''),deadline,marks,resource,recipients is not null) returning id into task;
 if recipients is not null then
  if exists(select from unnest(recipients) s where not exists(select from enrollments e where e.course_id=c and e.student_id=s))
    then raise insufficient_privilege; end if;
  insert into assignment_recipients select distinct task,s from unnest(recipients) s;
 end if;
 return task;
end $$;
revoke all on function assign_homework(uuid,uuid,text,text,timestamptz,numeric,text,uuid[]) from public;
grant execute on function assign_homework(uuid,uuid,text,text,timestamptz,numeric,text,uuid[]) to authenticated;

create table homework_opens(
 assignment_id uuid references assignments on delete cascade,
 student_id uuid references profiles on delete cascade,
 opened_at timestamptz not null default now(),
 primary key(assignment_id,student_id)
);
alter table homework_opens enable row level security;
revoke all on homework_opens from public,anon,authenticated;
grant select,insert(assignment_id,student_id) on homework_opens to authenticated;
create policy open_work on homework_opens for insert to authenticated with check(student_id=auth.uid() and my_role()='student' and exists(select from assignments where id=assignment_id and attends(course_id,auth.uid())));
create policy read_open on homework_opens for select to authenticated using(family(student_id) or exists(select from assignments where id=assignment_id and teaches(course_id)));
