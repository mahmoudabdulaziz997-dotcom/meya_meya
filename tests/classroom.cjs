const {PGlite}=require('@electric-sql/pglite'),fs=require('fs');
(async()=>{
const db=new PGlite(), run=s=>db.exec(s);
await run(`create role anon;create role authenticated;create schema auth;create schema storage;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated;grant insert,select on storage.objects to authenticated;`);
for(let f of fs.readdirSync('supabase/migrations').sort())await run(fs.readFileSync('supabase/migrations/'+f,'utf8'));
const id=n=>"'00000000-0000-0000-0000-00000000000"+n+"'",as=n=>run("reset role;set role authenticated;set test.uid="+id(n));
await run([1,2,3,4].map(n=>`insert into auth.users values(${id(n)},'${n}@e.com','{"role":"${n===1?'teacher':n===3?'parent':'student'}","guardian_name":"P","guardian_email":"3@e.com","guardian_phone":"010"}',now());`).join(''));
async function count(q,n){if((await db.query(q)).rows.length!==n)throw Error(q)}
await count("select * from profiles where role='teacher'",0);
await run(`update profiles set role='teacher' where id=${id(1)};`);
await as(1);await run(`insert into courses(id,teacher_id,title) values(${id(5)},auth.uid(),'ICT');select enroll_student(${id(5)},'2@e.com');insert into assignments(id,course_id,title) values(${id(6)},${id(5)},'work');insert into exams(id,course_id,title) values(${id(7)},${id(5)},'exam');insert into grades(student_id,course_id,exam_id,score,max_score,graded_by) values(${id(2)},${id(5)},${id(7)},90,100,auth.uid());insert into weekly_evaluations values(${id(5)},${id(2)},'2026-12-21',80,90,'great');`);
await run(`insert into lessons(id,course_id,title) values(${id(8)},${id(5)},'lesson');insert into materials(lesson_id,title) values(${id(8)},'reading');insert into announcements(course_id,title,author_id) values(${id(5)},'news',auth.uid());`);
await as(3);await run('select link_guardian()');
await as(2);await count('select * from materials',1);await run(`insert into student_progress(student_id,lesson_id,completed) values(auth.uid(),${id(8)},true); insert into storage.objects values('homework',auth.uid()::text||'/'||${id(6)}||'/a.pdf'); insert into submissions(assignment_id,student_id,attachment_file_id) select ${id(6)},auth.uid(),name from storage.objects;`);
await count("update submissions set score=100 returning *",0);
await as(1);await count("update submissions set score=80 returning *",1);
for(let n of [3,4]){await as(n);for(let t of ['courses','assignments','grades','weekly_evaluations','submissions','storage.objects','student_progress','announcements'])await count('select * from '+t,n===3?1:0)}
await count('select * from materials',0);
await as(2);
async function denied(q){try{await run(q)}catch(e){if(e.code==='42501')return;throw e}throw Error('Expected denial: '+q)}
await denied("update profiles set role='teacher'");
await denied("insert into courses(teacher_id,title) values(auth.uid(),'invalid')");
await denied("update submissions set submitted_at=now()");
await as(1);await denied("update submissions set score=101");
await run("insert into subjects(name) values('ICT'); select setup_senior_courses(); select setup_senior_courses()");
await count("select * from courses where title='Senior 2'",2);
await count("select * from subjects",2);
await as(2);
await denied("select setup_senior_courses()");
await count("select * from courses where title='Senior 2'",0);
await run(`insert into submissions(assignment_id,student_id,attachment_file_id) select ${id(6)},auth.uid(),name from storage.objects`);
await count("select * from submissions",2);
await as(3);await count("update submissions set score=20 returning *",0);
await as(4);await count("select * from submissions",0);
await as(2);
const submitText = answer => `insert into submissions(student_id,assignment_id,answer_text) values(auth.uid(),${id(6)},'${answer}')`;
await denied(submitText('   '));
await run(submitText('student response'));
const attempt="(select id from submissions where answer_text='student response')";
const saveDraft=score=>`insert into review_drafts(submission_id,score,feedback) values(${attempt},${score},'private feedback')`;
const guide=`insert into marking_guides(assignment_id,solution,rubric) values(${id(6)},'private answer','criteria')`;
await denied(guide);
await denied(saveDraft(80));
await as(1);
await run(guide);
await denied(saveDraft(101));
await run(saveDraft(80));
await count("select * from review_drafts",1);
await count("select * from marking_guides",1);
await run("reset role; update profiles set role='teacher' where id="+id(4));
for(const n of [2,3,4]){
  await as(n);
  await count("select * from review_drafts",0);
  await count("select * from marking_guides",0);
  await count("select * from submissions where answer_text='student response' and feedback is null and score is null",n===4?0:1);
}
await as(1);
await run(`update submissions set feedback='published',score=85 where id=${attempt}`);
await count("select * from review_drafts",0);
for(const n of [2,3]){
  await as(n);
  await count("select * from submissions where feedback='published' and score=85",1);
}
await as(1);
await run("insert into teacher_brand(teacher_id,display_name) values(auth.uid(),'Teacher')");
const course=(await db.query("select id from courses where title='Senior 2' order by id limit 1")).rows[0].id;
const invite=(await db.query(`select rotate_invite('${course}') code`)).rows[0].code;
await as(4);
await count("select * from teacher_brand",0);
await denied(`select rotate_invite('${course}')`);
await count(`select * from teacher_roster('${course}')`,0);
await as(2);
await count('select * from course_invites',0);
await run(`select join_invite('${invite}');select join_invite('${invite}')`);
await count(`select * from enrollments where course_id='${course}'`,1);
await denied(`select enroll_batch('${course}',array['2@e.com'])`);
await as(1);
await count(`select * from teacher_roster('${course}')`,1);
await run(`select enroll_batch('${course}',array['2@e.com','2@e.com'])`);
const publish=`select assign_homework(${id(5)},${id(8)},'Targeted','Question',now(),10,null,array[${id(2)}::uuid]) task`;
const task=(await db.query(publish)).rows[0].task;
await run(`reset role;insert into enrollments(course_id,student_id) values(${id(5)},${id(4)})`);
await as(4);await count("select * from assignments where title='Targeted'",0);
await as(2);await denied(publish);
await count("select * from assignments where title='Targeted'",1);
await run(`insert into homework_opens(assignment_id,student_id) values('${task}',auth.uid())`);
await as(1);await count("select * from homework_opens",1);
await run("update lessons set video_file_id='clip'");
await as(2);
const play=`select record_playback(${id(8)},'clip',10000,'[[0,2000],[1000,4000],[9000,10000]]')`;
await run(play);await run(play);
await count('select * from video_coverage where percentage=50',1);
await as(4);await denied(play);await count('select * from video_coverage',0);
await as(1);await count('select * from video_coverage where percentage=50',1);
const manage="select manage_teacher("+id(1)+",'active',1)";
await denied(manage);
await run("reset role;update profiles set role='admin' where id="+id(4));
await as(4);await run(manage);
await as(2);await denied(manage);await count('select * from teacher_plans',0);
await as(1);await count('select where reserve_review()',1);await count('select where reserve_review()',0);
await run("insert into storage.objects values('model-answers',auth.uid()::text||'/answer.pdf')");
await as(2);await count("select * from storage.objects where bucket_id='model-answers'",0);
console.log('PASS')
})().catch(e=>{console.error(e.message,e.where,e.position);process.exitCode=1})
