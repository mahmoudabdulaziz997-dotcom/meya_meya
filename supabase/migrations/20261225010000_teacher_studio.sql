-- Small, re-encoded thumbnails. Never expose raw profiles or private contact details.
create table teacher_brand (
 teacher_id uuid primary key references profiles on delete cascade,
 display_name text not null check (length(trim(display_name)) between 1 and 90),
 portrait text check (length(portrait)<180000 and portrait ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'),
 logo text check (length(logo)<180000 and logo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'),
 contact text not null default '' check(contact='' or contact ~ '^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+$')
);
create table course_invites (
 course_id uuid primary key references courses on delete cascade,
 code uuid not null unique default gen_random_uuid(),
 expires_at timestamptz not null default now()+interval '7 days'
);
alter table teacher_brand enable row level security;
alter table course_invites enable row level security;
revoke all on teacher_brand,course_invites from public,anon,authenticated;
grant select,insert,update on teacher_brand to authenticated;
grant select,delete on course_invites to authenticated;
create policy brand_staff on teacher_brand for all to authenticated using(teacher_id=auth.uid() and my_role() in ('teacher','admin'));
create policy brand_read on teacher_brand for select to authenticated using(exists(select from courses c where c.teacher_id=teacher_brand.teacher_id));
create policy invite_staff on course_invites for all to authenticated using(teaches(course_id));

create function rotate_invite(c uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare result uuid;
begin
 if not coalesce(teaches(c),false) then raise insufficient_privilege; end if;
 insert into course_invites(course_id) values(c) on conflict(course_id) do update
 set code=gen_random_uuid(),expires_at=now()+interval '7 days' returning code into result;
 return result;
end $$;

create function join_invite(invitation uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare c uuid;
begin
 if not exists(select from profiles p join auth.users u on u.id=p.id where p.id=auth.uid()
 and u.email_confirmed_at is not null and p.role='student' and p.requested_role='student') then raise insufficient_privilege; end if;
 select course_id into c from course_invites where code=invitation and expires_at>now() for share;
 if c is null then raise exception 'Invalid or expired invite'; end if;
 insert into enrollments(course_id,student_id) values(c,auth.uid()) on conflict do nothing;
 return c;
end $$;

create function enroll_batch(c uuid,addresses text[]) returns int language plpgsql security definer set search_path=public as $$
declare address text; added int:=0;
begin
 if not coalesce(teaches(c),false) or cardinality(addresses) not between 1 and 50 then raise insufficient_privilege; end if;
 for address in select distinct lower(trim(x)) from unnest(addresses) x loop
   if not exists(select from enrollments e join auth.users u on u.id=e.student_id where e.course_id=c and lower(u.email)=address) then
     perform enroll_student(c,address);
     added:=added+1;
   end if;
 end loop;
 return added;
end $$;

create function teacher_roster(c uuid) returns table(student uuid,label text,address text)
language sql stable security definer set search_path=public as $$
 select p.id,p.full_name,u.email::text from profiles p join enrollments e on e.student_id=p.id
 join auth.users u on u.id=p.id where e.course_id=c and teaches(c) order by p.full_name
$$;
revoke all on function rotate_invite(uuid),join_invite(uuid),enroll_batch(uuid,text[]),teacher_roster(uuid) from public;
grant execute on function rotate_invite(uuid),join_invite(uuid),enroll_batch(uuid,text[]),teacher_roster(uuid) to authenticated;
