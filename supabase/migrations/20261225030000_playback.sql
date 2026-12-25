-- Store unique played time (milliseconds), not seek position or visits.
create table video_coverage(
 student_id uuid references profiles on delete cascade,
 lesson_id uuid references lessons on delete cascade,
 file_id text not null, duration_ms bigint not null, played int8multirange not null,
 percentage numeric(5,2) not null default 0, updated_at timestamptz not null default now(),
 primary key(student_id,lesson_id,file_id)
);
alter table video_coverage enable row level security;
revoke all on video_coverage from public,anon,authenticated;
grant select on video_coverage to authenticated;
create policy playback_read on video_coverage for select to authenticated using(
 family(student_id) or exists(select from lessons l where l.id=lesson_id and teaches(l.course_id)));

create function record_playback(lesson uuid,media text,duration bigint,segments jsonb)
returns numeric language plpgsql security definer set search_path=public as $$
declare spans int8multirange; percentage_seen numeric;
begin
 if duration is null or duration not between 1 and 86400000 or jsonb_array_length(segments)>500
 or my_role() is distinct from 'student' or not exists(
 select from lessons l where l.id=lesson and attends(l.course_id,auth.uid()) and
 (l.video_file_id=media or exists(select from materials m where m.lesson_id=l.id and m.kind='solution' and m.storage_file_id=media)))
 then raise insufficient_privilege; end if;
 select range_agg(int8range((r->>0)::bigint,(r->>1)::bigint,'[)')) into spans from jsonb_array_elements(segments) r
 where (r->>0)::bigint>=0 and (r->>1)::bigint<=duration and (r->>0)::bigint<(r->>1)::bigint;
 if spans is null then raise exception 'No playback'; end if;
 insert into video_coverage(student_id,lesson_id,file_id,duration_ms,played) values(auth.uid(),lesson,media,duration,spans)
 on conflict(student_id,lesson_id,file_id) do update set played=video_coverage.played+excluded.played,updated_at=now()
 returning played,duration_ms into spans,duration;
 select least(100,round(100.0*sum(upper(s)-lower(s))/duration,2)) into percentage_seen from unnest(spans) s;
 update video_coverage set percentage=percentage_seen where lesson_id=lesson and file_id=media and student_id=auth.uid();
 return percentage_seen;
end $$;
revoke all on function record_playback(uuid,text,bigint,jsonb) from public;
grant execute on function record_playback(uuid,text,bigint,jsonb) to authenticated;
