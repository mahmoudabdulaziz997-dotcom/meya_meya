-- Keep teacher-only content away from the learner-readable tables.
create table public.marking_guides (
  assignment_id uuid primary key references public.assignments on delete cascade,
  solution text not null default '' check (length(solution)<=20000),
  rubric text not null default '' check (length(rubric)<=8000),
  updated_at timestamptz not null default now()
);
create table public.review_drafts (
  submission_id uuid primary key references public.submissions on delete cascade,
  score numeric(6,2) check (score>=0),
  feedback text not null check (length(feedback)<=8000),
  source text not null default 'teacher' check (source in ('teacher','agent')),
  updated_at timestamptz not null default now(),
  check (score is not null or feedback ~ '[^[:space:]]')
);
alter table public.marking_guides enable row level security;
alter table public.review_drafts enable row level security;
revoke all on public.marking_guides,public.review_drafts from public,anon,authenticated;
grant select,insert,update,delete on public.marking_guides,public.review_drafts to authenticated;

create policy guide_owner on public.marking_guides for all to authenticated
using (exists(select from public.assignments a where a.id=assignment_id and public.teaches(a.course_id)));

create policy draft_owner on public.review_drafts for all to authenticated
using (exists(select from public.submissions s join public.assignments a on a.id=s.assignment_id
  where s.id=submission_id and public.teaches(a.course_id)))
with check (exists(select from public.submissions s join public.assignments a on a.id=s.assignment_id
  where s.id=submission_id and public.teaches(a.course_id)
  and (review_drafts.score is null or review_drafts.score<=a.max_score)));

create trigger guide_time before insert or update on public.marking_guides
for each row execute function public.update_updated_at();
create trigger draft_time before insert or update on public.review_drafts
for each row execute function public.update_updated_at();

-- The existing grade policy and timestamp trigger still apply. Clear only
-- the reviewed attempt, in the same transaction as the published result.
create function public.clear_review_draft() returns trigger language plpgsql
set search_path='' as $$
begin
  delete from public.review_drafts where submission_id=new.id;
  return new;
end $$;
create trigger clear_review after update of score,feedback on public.submissions
for each row execute function public.clear_review_draft();

-- Add a text-only option without weakening the existing attachment checks.
create policy submit_text on public.submissions for insert to authenticated
with check (student_id=auth.uid() and public.my_role()='student'
  and attachment_file_id is null and answer_text ~ '[^[:space:]]'
  and length(answer_text)<=20000 and exists(select from public.assignments a
    where a.id=assignment_id and public.attends(a.course_id,auth.uid())));
