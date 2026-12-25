alter table public.lessons add column unit_name text not null default '' check(length(unit_name)<=100);

create table public.stream_comments(
 id uuid primary key default gen_random_uuid(),
 announcement_id uuid not null references public.announcements(id) on delete cascade,
 author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 author_name text not null,
 message text not null check(length(trim(message)) between 1 and 1200),
 created_at timestamptz not null default now()
);
create index stream_thread on public.stream_comments(announcement_id,created_at);
alter table public.stream_comments enable row level security;
revoke all on public.stream_comments from public,anon,authenticated;
grant select,delete,insert(announcement_id,message) on public.stream_comments to authenticated;

create function public.comment_author() returns trigger language plpgsql set search_path='' as $$
begin
 select full_name into new.author_name from public.profiles where id=auth.uid();
 return new;
end $$;
create trigger set_author before insert on public.stream_comments
 for each row execute function public.comment_author();

-- Parents can see announcements, not classroom discussions.
create policy thread_read on public.stream_comments for select to authenticated
 using(exists(select from public.announcements a where a.id=announcement_id
 and (public.teaches(a.course_id) or (public.my_role()='student' and public.attends(a.course_id,auth.uid())))));
create policy thread_reply on public.stream_comments for insert to authenticated
 with check(author_id=auth.uid() and exists(select from public.announcements a where a.id=announcement_id
 and (public.teaches(a.course_id) or (public.my_role()='student' and public.attends(a.course_id,auth.uid())))));
create policy thread_remove on public.stream_comments for delete to authenticated
 using(author_id=auth.uid() or exists(select from public.announcements a where a.id=announcement_id and public.teaches(a.course_id)));
