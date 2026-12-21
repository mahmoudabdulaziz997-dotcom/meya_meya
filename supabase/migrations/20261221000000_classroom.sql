-- Roles come from owner approval, never from editable auth metadata.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare m jsonb:=new.raw_user_meta_data; r text:=coalesce(m->>'role','student');
begin
 if r='student' and (trim(coalesce(m->>'guardian_name',''))='' or coalesce(m->>'guardian_email','') not like '%@%.%' or trim(coalesce(m->>'guardian_phone',''))='' or lower(trim(m->>'guardian_email'))=lower(new.email)) then raise exception 'Guardian required'; end if;
 insert into profiles(id,email,full_name,role,requested_role,guardian_name,guardian_email,guardian_phone)
 values(new.id,new.email,coalesce(m->>'full_name',''),case when r='parent' then 'parent' else 'student' end,r,coalesce(m->>'guardian_name',''),lower(trim(coalesce(m->>'guardian_email',''))),coalesce(m->>'guardian_phone',''));
 return new;
end $$;
revoke insert,update,delete on profiles from authenticated,anon;
grant update(full_name) on profiles to authenticated;
drop policy "Users can update own profile" on profiles;
create policy rename_self on profiles for update using(id=auth.uid()) with check(id=auth.uid());

create table weekly_evaluations(
 course_id uuid references courses not null, student_id uuid references profiles not null,
 week_start date not null check(extract(isodow from week_start)=1),
 attendance int not null check(attendance between 0 and 100),
 participation int not null check(participation between 0 and 100),
 comments text not null, primary key(course_id,student_id,week_start));
alter table weekly_evaluations enable row level security;
alter table submissions drop constraint if exists submissions_assignment_id_student_id_key;
create index submission_history on submissions(assignment_id,student_id,submitted_at desc);
create function teaches(c uuid) returns boolean language sql stable security definer set search_path=public as $$
 select my_role()='admin' or (my_role()='teacher' and exists(select from courses where id=c and teacher_id=auth.uid())) $$;
create function family(s uuid) returns boolean language sql stable security definer set search_path=public as $$
 select s=auth.uid() or (my_role()='parent' and exists(select from parent_children where parent_id=auth.uid() and child_id=s)) $$;
create function attends(c uuid,s uuid) returns boolean language sql stable security definer set search_path=public as $$
 select (family(s) or teaches(c)) and exists(select from enrollments where course_id=c and student_id=s) $$;
create function classroom_roster(c uuid) returns table(student uuid, label text) language sql stable security definer set search_path=public as $$
 select p.id,p.full_name from profiles p join enrollments e on e.student_id=p.id where e.course_id=c and (teaches(c) or family(p.id)) $$;
create function enroll_student(c uuid,address text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not teaches(c) or auth.uid() is null then raise exception 'Forbidden'; end if;
 insert into enrollments(course_id,student_id)
 select c,p.id from profiles p join auth.users u on u.id=p.id where lower(u.email)=lower(trim(address)) and u.email_confirmed_at is not null and p.role='student' and p.requested_role='student';
 if not found then raise exception 'No verified student'; end if;
end $$;

drop policy courses_read on courses;
drop policy courses_teacher_write on courses;
drop policy lessons_read on lessons;
drop policy lessons_teacher_write on lessons;
drop policy enrollments_read on enrollments;
drop policy progress_owner on student_progress;
drop policy assignments_read on assignments;
drop policy submissions_access on submissions;
drop policy exams_read on exams;
drop policy grades_access on grades;
drop policy announcements_read on announcements;
create policy staff_subject on subjects for insert to authenticated with check(my_role() in ('teacher','admin'));
create policy own_course on courses for all to authenticated using(teaches(id)) with check(my_role() in ('teacher','admin') and teacher_id=auth.uid());
create policy view_enrollment on enrollments for select to authenticated using(teaches(course_id) or family(student_id));
create policy view_course on courses for select to authenticated using(exists(select from enrollments where course_id=courses.id));
create policy view_lessons on lessons for select to authenticated using(attends(course_id,auth.uid()));
create policy manage_lessons on lessons for all to authenticated using(teaches(course_id)) with check(teaches(course_id));
create policy view_assignments on assignments for select to authenticated using(exists(select from courses where id=course_id));
create policy manage_assignments on assignments for all to authenticated using(teaches(course_id)) with check(teaches(course_id));
create policy view_announcements on announcements for select to authenticated using(exists(select from courses where id=course_id));
create policy manage_announcements on announcements for all to authenticated using(teaches(course_id)) with check(teaches(course_id) and author_id=auth.uid());
create policy view_exams on exams for select to authenticated using(exists(select from courses where id=course_id));
create policy manage_exams on exams for all to authenticated using(teaches(course_id)) with check(teaches(course_id));
create policy add_material on materials for insert to authenticated with check(exists(select from lessons where id=lesson_id and teaches(course_id)));
create policy progress_self on student_progress for all to authenticated using(student_id=auth.uid()) with check(student_id=auth.uid() and exists(select from lessons where id=lesson_id and attends(course_id,auth.uid())));
create policy view_result on grades for select to authenticated using(teaches(course_id) or family(student_id));
create policy record_result on grades for insert to authenticated with check(teaches(course_id) and attends(course_id,student_id) and graded_by=auth.uid() and assignment_id is null and score between 0 and max_score and exists(select from exams x where x.id=exam_id and x.course_id=grades.course_id and x.max_score=grades.max_score));
create policy view_week on weekly_evaluations for select to authenticated using(family(student_id));
create policy record_week on weekly_evaluations for all to authenticated using(teaches(course_id)) with check(teaches(course_id) and attends(course_id,student_id));
grant select,insert,update on weekly_evaluations to authenticated;
alter table assignments add check(max_score>0) not valid;
alter table exams add check(max_score>0) not valid;
revoke all on submissions from authenticated,anon;
grant select,insert(student_id,assignment_id,answer_text,attachment_file_id),update(score,feedback) on submissions to authenticated;
create policy read_submission on submissions for select to authenticated using(family(student_id) or exists(select from assignments where id=assignment_id and teaches(course_id)));
create policy grade_submission on submissions for update to authenticated using(exists(select from assignments where id=assignment_id and teaches(course_id))) with check(score>=0 and exists(select from assignments where id=assignment_id and teaches(course_id) and score<=max_score));
create function stamp_grade() returns trigger language plpgsql as $$ begin new.graded_at=now(); return new; end $$;
create trigger stamp before update on submissions for each row execute function stamp_grade();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('homework','homework',false,10485760,array['application/pdf','image/jpeg','image/png']);
create policy upload_work on storage.objects for insert to authenticated with check(bucket_id='homework' and split_part(name,'/',1)=auth.uid()::text and exists(select from assignments a where a.id::text=split_part(objects.name,'/',2) and attends(a.course_id,auth.uid())));
create policy download_work on storage.objects for select to authenticated using(bucket_id='homework' and (split_part(name,'/',1)=auth.uid()::text or exists(select from submissions where attachment_file_id=objects.name)));
create function uploaded_work(path text) returns boolean language sql stable security definer set search_path=public as $$
 select starts_with(path,auth.uid()::text||'/') and exists(select from storage.objects where bucket_id='homework' and name=path) $$;
create policy submit_work on submissions for insert to authenticated with check(student_id=auth.uid() and exists(select from assignments where id=assignment_id and attends(course_id,auth.uid())) and starts_with(attachment_file_id,auth.uid()::text||'/'||assignment_id::text||'/') and uploaded_work(attachment_file_id));

-- Only match verified Auth addresses, not parent profile metadata.
create function link_guardian() returns void language sql security definer set search_path=public as $$
 insert into parent_children(parent_id,child_id)
 select u.id,s.id from auth.users u join profiles s on lower(trim(s.guardian_email))=lower(u.email)
 join auth.users child on child.id=s.id
 where u.id=auth.uid() and my_role()='parent' and s.role='student'
 and u.email_confirmed_at is not null and child.email_confirmed_at is not null
 and u.email<>'' and s.requested_role='student'
 on conflict do nothing
$$;
revoke execute on function link_guardian(),enroll_student(uuid,text),classroom_roster(uuid) from public;
grant execute on function link_guardian(),enroll_student(uuid,text),classroom_roster(uuid) to authenticated;
create policy family_progress on student_progress for select to authenticated using(family(student_id));
create policy family_profile on profiles for select to authenticated using(family(id) or my_role()='admin');
-- Avoid role or table changes through broad default API grants.
revoke truncate, references, trigger on profiles,subjects,courses,lessons,materials,enrollments,assignments,submissions,exams,grades,announcements,student_progress,parent_children,weekly_evaluations from anon,authenticated;
create index if not exists weekly_student on weekly_evaluations(student_id,course_id);
create index if not exists classroom_grades on grades(student_id,course_id,created_at desc);
create index if not exists work_files on submissions(attachment_file_id);
