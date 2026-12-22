-- Explicit teacher action. Reuse subjects, keep existing course records intact.
create function public.setup_senior_courses() returns void
language plpgsql security invoker set search_path=public as $$
declare
  item record;
  subject_key uuid;
begin
  if auth.uid() is null or my_role() is distinct from 'teacher' and my_role() is distinct from 'admin' then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(hashtext('meya:senior2'));
  for item in select * from (values ('Programming','البرمجة'), ('ICT','تكنولوجيا المعلومات والاتصالات')) as curriculum(en,ar)
  loop
    select id into subject_key from subjects
      where lower(trim(name))=lower(item.en) or trim(name)=item.ar or trim(name_ar)=item.ar
      order by created_at,id limit 1;
    if subject_key is null then
      insert into subjects(name,name_ar) values(item.en,item.ar) returning id into subject_key;
    end if;
    if not exists(select from courses where subject_id=subject_key and teacher_id=auth.uid()
        and (lower(trim(title))='senior 2' or title_ar='الصف الثاني الثانوي')) then
      insert into courses(subject_id,teacher_id,title,title_ar)
        values(subject_key,auth.uid(),'Senior 2','الصف الثاني الثانوي');
    end if;
  end loop;
end $$;
revoke all on function public.setup_senior_courses() from public;
grant execute on function public.setup_senior_courses() to authenticated;
