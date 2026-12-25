(async () => {
'use strict';
const A=window.MeyaAuth, root=document.querySelector('#root');
const notice=document.createElement('div');
notice.id='notice';
notice.setAttribute('role','status');
document.body.append(notice);
let lang=localStorage.getItem('language')==='en'?'en':'ar';
let page=/recover=1|type=recovery/.test(location.href)?'reset_password':'home';
let db, me, course, student, teacher, tab=5, focusTask, revision=0, timer;
const t=(ar,en)=>lang==='ar'?ar:en;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const date=x=>x?new Date(x).toLocaleString(lang==='ar'?'ar-EG':'en-GB'):'';
const title=x=>esc(lang==='ar'&&x.title_ar||x.title);
const button=(key,label,active=false)=>`<button type="button" data-go="${esc(key)}" class="${active?'active':''}">${label}</button>`;
function toast(msg){
  clearTimeout(timer);notice.textContent=msg;
  timer=setTimeout(()=>notice.textContent='',5500);
}
async function query(q){
  const {data,error}=await q;
  if(error)throw error;
  return data;
}
function go(next){ page=next;draw(); }
window._draw=draw;

const demo=new URLSearchParams(location.search).get('demo');
const preview=['student','teacher'].includes(demo);
let support='';
const incoming=new URLSearchParams(location.search).get('join');
if(!preview&&/^[0-9a-f-]{36}$/i.test(incoming||''))sessionStorage.setItem('mmInvite',incoming);
const pending=()=>preview?'':sessionStorage.getItem('mmInvite')||'';
function landing(){
  return `<main class="landing"><section class="hero">
  <small>${t('مية مية • من أول درس لآخر امتحان','Meya Meya • From first lesson to final exam')}</small>
  <h1>${t('معانا هتقفل','Aim for full marks')}</h1>
  <p>${t('افهم الدرس، جرّب بنفسك، واعرف من مدرسك إزاي تتحسن.','Learn at your pace, practise and get feedback from your teacher.')}</p>
  <div class="flex">${button('regS',t('إنشاء حساب','Sign up'))}${button('login',t('تسجيل الدخول','Log in'))}
  <a href="#demo">${t('جرّب المنصة','Try a demo')}</a></div></section>
  <div class="gridbox" id="demo">${['student','teacher'].map((role,i)=>`<section>
  <h2>${i?t('للمدرس','For teachers'):t('للطالب','For students')}</h2>
  <p>${i?t('نظّم وحداتك، صحّح الإجابات وتابع تقدم كل طالب.','Organize units, review answers and follow individual progress.'):t('شاهد الشرح، صوّر حلك وتابع مواعيدك ودرجاتك.','Watch lessons, photograph your work and track deadlines and marks.')}</p>
  <a class="try" href="/?demo=${role}">${i?t('جرّب كمدرس','Try as teacher'):t('جرّب كطالب','Try as student')}</a></section>`).join('')}</div>
  ${contact(support)}</main>`;
}
// Read-only, per-page personas. Never initialize the production client on demo routes.
function sample(){
  const now=new Date().toISOString(),due=new Date(Date.now()+86400000).toISOString();
  const person={student:'s',label:t('مريم حسن','Mariam Hassan'),address:'student@example.invalid'};
  const lesson={id:'l',course_id:'c',unit_name:t('الوحدة الأولى','Unit 1'),title:'Binary numbers',title_ar:'الأعداد الثنائية',materials:[],student_progress:[],created_at:now};
  const task={id:'a',course_id:'c',lesson_id:'l',title:'Convert 1101 to decimal',title_ar:'حوّل 1101 إلى النظام العشري',instructions:'1101₂ = ?₁₀',max_score:5,due_at:due,created_at:now};
  const records={profiles:{id:demo==='student'?'s':'t',role:demo,full_name:demo==='student'?person.label:t('أحمد عادل','Ahmed Adel')},
    courses:[{id:'c',teacher_id:'t',title:'ICT · Senior 2',title_ar:'تكنولوجيا المعلومات · الصف الثاني الثانوي'}],
    teacher_brand:[{teacher_id:'t',display_name:t('أحمد عادل','Ahmed Adel')}],subjects:[],lessons:[lesson],
    assignments:[task,{...task,id:'b',title:'Convert 1001',title_ar:'حوّل 1001',instructions:'1001₂ = ?₁₀'}],
    submissions:[{assignment_id:'a',student_id:'s',id:'w',answer_text:'8 + 4 + 1 = 13',submitted_at:now,score:5,feedback:t('إجابة صحيحة','Correct')}],
    homework_opens:[{assignment_id:'a',student_id:'s',opened_at:now}],
    announcements:[{id:'n',title:'Welcome',title_ar:'أهلاً بكم',body:t('شاهدوا الدرس قبل حل الواجب','Watch the lesson before attempting the exercise.'),published_at:now}]};
  return {auth:{getSession:()=>({data:{session:{user:records.profiles}}})},rpc:()=>({data:[person]}),
    from(name){
      const q={data:records[name]||[],select:()=>q,order:()=>q,single:()=>q,eq:()=>q,in:()=>q};
      return q;
    }};
}

if(!preview)A.setupAuthEventHandlers(draw,go,toast,()=>lang);
function header(){
  document.documentElement.lang=lang;
  document.documentElement.dir=lang==='ar'?'rtl':'ltr';
  document.documentElement.dataset.theme='light';
  return `<header class="top"><img src="/css/mark.svg" width="50" alt=""><strong>${t('مية مية','Meya Meya')}</strong>
    ${button('lang',t('English','العربية'))}${preview?'<a href="/">↩ '+t('خروج من التجربة','Exit demo')+'</a>':A.isAuthenticated()?button('out',t('خروج','Sign out')):''}</header>`;
}
function input(name,label,type='text',attrs=''){
  return `<label>${label}<input name="${name}" type="${type}" required ${attrs}></label>`;
}
const form=(action,fields,id='',label=t('حفظ','Save'))=>`<form class="fields" data-action="${action}" data-id="${id}">${fields}<button>${label}</button><progress hidden max="100"></progress></form>`;
const pick=(items,id,key)=>`<select data-pick="${key}" aria-label="${key}">${items.map(([v,l])=>`<option value="${v}" ${v===id?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
const empty=()=>t('لا توجد إضافات حتى الآن','Nothing here yet');
const names=()=>[t('أعمال الصف','Classwork'),t('الواجبات','Homework'),t('الدرجات','Grades'),t('التقييم الأسبوعي','Weekly review'),t('ساحة الصف','Stream')];
function editContent(table,item,key){
  if(!teacher)return '';
  const label=t('تعديل','Edit');
  const field=(name,text)=>input(name,text,'text',`value="${esc(item[name])}"`);
  return `<details><summary>${label}</summary>${form(table+'-edit',
    field('title',t('العنوان','Title'))+(table==='lessons'?unitField(item.unit_name):'')+field(key,t('التفاصيل','Details')),item.id)}</details>`;
}
function longText(name,label,value='',limit=8000){
  return `<label class="long-text">${label}<textarea name="${name}" dir="auto" maxlength="${limit}" rows="4">${esc(value)}</textarea></label>`;
}
function guideForm(task,guide){
  return `<details class="guide"><summary>${t('دليل التصحيح · خاص بالمدرس','Marking guide · Teacher only')}</summary>
    ${form('guide',longText('solution',t('الإجابة النموذجية','Model answer'),guide?.solution,20000)+
      longText('rubric',t('معايير توزيع الدرجات','Marking criteria'),guide?.rubric)+
      '<label>'+t('درجات الأسئلة مثل ٢،٣ بالإنجليزية','Question marks, e.g. 2,3')+'<input name="distribution" dir="ltr" maxlength="512" value="'+esc(guide?.distribution||'')+'"></label>'+
      '<label>'+t('نموذج خاص','Private model')+' · PDF/JPG/PNG ≤ 5 MB '+(guide?.model_path?'✓':'')+'<input type="file" name="model" accept="image/jpeg,image/png,application/pdf"></label>',task.id,t('حفظ الدليل','Save guide'))}</details>`;
}
function reviewForm(task,attempt,draft){
  const values=draft||attempt;
  return `<form class="fields review" data-action="correct" data-id="${attempt.id}">
    ${grading&&!draft&&attempt.score==null&&me.role==='teacher'?button('suggest:'+attempt.id,t('اقتراح تصحيح','Suggest marks')):''}
    ${draft?`<strong class="badge">${draft.source==='agent'?t('اقتراح للمراجعة','Suggested review'):t('مسودة خاصة','Private draft')}</strong>`:''}
    <label>${t('الدرجة','Score')} / ${task.max_score}
    <input type="number" min="0" max="${task.max_score}" step=".01" name="score" value="${esc(values.score)}"></label>
    ${longText('feedback',t('ملاحظات الطالب بعد النشر','Feedback for the student after publication'),values.feedback)}
    <small>${t('المسودة لا تظهر للطالب أو ولي الأمر.','Drafts are hidden from students and parents.')}</small>
    <button type="submit" value="draft">${t('حفظ مسودة','Save draft')}</button>
    <button type="submit" value="publish">${t('نشر الدرجة والملاحظات','Publish grade and feedback')}</button>
  </form>`;
}

function courseName(c){
  return [lang==='ar'&&c.subjects?.name_ar||c.subjects?.name,lang==='ar'&&c.title_ar||c.title].filter(Boolean).join(' · ');
}
function inviteForm(){
  return form('join',input('invitation',t('كود الدعوة','Invitation code'),'text','dir="ltr" autocomplete="off" value="'+esc(pending())+'"'),'',t('انضم للمقرر','Join course'));
}
function contact(email){
  const href=email?'mailto:'+encodeURIComponent(email).replace('%40','@'):'mailto:';
  return `<a class="action" href="${href}?subject=Meya%20Meya">${t('راسل المدرس','Contact teacher')}</a>`;
}
async function thumbnail(file){
  if(!file?.size)return undefined;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8388608)throw Error('IMAGE');
  const bitmap=await createImageBitmap(file);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=280;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,280,280);
  const scale=280/Math.max(bitmap.width,bitmap.height);
  const w=bitmap.width*scale,h=bitmap.height*scale;
  ctx.drawImage(bitmap,(280-w)/2,(280-h)/2,w,h);
  bitmap.close();
  return canvas.toDataURL('image/jpeg',.84);
}
function brandPanel(b,owner){
  const name=b?.display_name||me.full_name;
  const photo=(key,alt)=>b?.[key]?.startsWith('data:image/jpeg;base64,')?`<img class="${key}" src="${esc(b[key])}" alt="${alt}">`:'';
  const upload=(key,label)=>`<label>${label}<input type="file" name="${key}" accept="image/jpeg,image/png,image/webp"></label>`;
  return `<div class="identity">${photo('portrait',t('صورة المدرس','Teacher photo'))||`<b class="portrait">${esc(name?.slice(0,1))}</b>`}
    <div><small>${t('المدرس','Teacher')}</small><h2>${esc(name)}</h2></div>
    ${photo('logo',t('شعار المدرس','Teacher logo'))}
    ${!owner&&b?.contact?contact(b.contact):''}</div>`+
    (owner?`<details class="panel"><summary>${t('صورتي وشعاري وبيانات التواصل','My photo, logo and contact')}</summary>
    ${form('brand',input('display_name',t('الاسم الظاهر','Display name'),'text',`maxlength="90" value="${esc(name)}"`)+
      `<label>${t('بريد التواصل للطلاب','Contact email for students')}<input name="contact" type="email" value="${esc(b?.contact)}"></label>`+
      upload('portrait',t('صورة المدرس','Teacher photo'))+upload('logo',t('شعارك','Your logo')))}
    <small>${t('تظهر هذه البيانات لطلابك وأولياء أمورهم.','Visible to your students and their parents.')}</small></details>`:'');
}
async function studentList(roster){
  const [invite]=await query(db.from('course_invites').select('*').eq('course_id',course));
  return `<section><h2>${t('دعوة الطلاب','Invite students')}</h2>
    ${invite?`<label>${t('انسخ الكود','Copy this code')}<input class="search" readonly dir="ltr" value="${esc(invite.code)}" onclick="this.select()"></label><label>${t('رابط الدعوة','Invite link')}<input dir="ltr" readonly value="${esc(location.origin+'/?join='+invite.code)}" onclick="this.select()"></label>
      <small>${t('ينتهي في','Expires')} ${date(invite.expires_at)}</small>`:''}
    ${form('rotate','','',invite?t('إلغاء الكود وإصدار بديل','Replace code'):t('إنشاء كود لمدة أسبوع','Create 7-day code'))}
    ${form('batch',longText('addresses',t('بريد كل طالب في سطر، بحد أقصى ٥٠','Verified emails, one per line (up to 50)')),'',t('إضافة الطلاب','Enroll students'))}</section>
    <section><h2>${t('قائمة الطلاب','Students')} · ${roster.length}</h2>
    <input class="search" type="search" id="rosterFilter" placeholder="${t('ابحث بالاسم أو البريد','Search name or email')}">
    ${roster.map(r=>`<article class="person"><div><b>${esc(r.label)}</b><br><small dir="ltr">${esc(r.address)}</small></div>${button('person:'+r.student,t('الدرجات','Grades'))}</article>`).join('')||empty()}</section>`;
}
async function dueNow(){
  const [tasks,work,grades]=await Promise.all([
    query(db.from('assignments').select('id,title,title_ar,due_at,course_id').order('due_at')),
    query(db.from('submissions').select('assignment_id,score,submitted_at').eq('student_id',me.id).order('submitted_at',{ascending:false})),
    query(db.from('grades').select('score,max_score,created_at').eq('student_id',me.id).order('created_at',{ascending:false}))
  ]);
  const due=tasks.filter(a=>!work.some(w=>w.assignment_id===a.id));
  const recent=work.find(w=>w.score!=null);
  const task=tasks.find(a=>a.id===recent?.assignment_id);
  return `<section><h2>${t('مطلوب منك','Due now')} · ${due.length}</h2>
    ${due.map(a=>`<article class="person"><div><b>${title(a)}</b><br><small>${a.due_at?date(a.due_at):t('بدون موعد','No deadline')}</small>
    ${Date.parse(a.due_at)<Date.now()?`<span class="badge">${t('متأخر','Overdue')}</span>`:''}</div>${button('due:'+a.course_id+':'+a.id,t('افتح الواجب','Open homework'))}</article>`).join('')||t('أنهيت كل الواجبات المطلوبة','You’re all caught up.')}
    <div class="metrics"><div>${t('آخر واجب مصحح','Recent homework')}<bdi>${recent?recent.score:'—'}</bdi>${task?title(task):''}</div>
    <div>${t('آخر درجة مسجلة','Latest recorded grade')}<bdi>${grades.length?grades[0].score+'/'+grades[0].max_score:'—'}</bdi></div></div></section>`;
}


let tracked=false,grading=false;
async function administration(){
  const people=await query(db.from('profiles').select('id,email,full_name,role,requested_role').or('role.eq.teacher,requested_role.eq.teacher'));
  const plans=await query(db.from('teacher_plans').select('*'));
  const month=new Date().toISOString().slice(0,7);
  return '<details><summary>'+t('إدارة المدرسين','Teacher management')+'</summary>'+people.filter(p=>p.role!=='admin').map(p=>{
    const plan=plans.find(x=>x.teacher===p.id);
    return form('plan','<b>'+esc(p.full_name)+' · '+esc(p.email)+'</b>'+
      '<label>'+t('الاشتراك','Subscription')+'<select name="state">'+['trial','active','paused'].map((s,i)=>'<option value="'+s+'" '+(plan?.status===s?'selected':'')+'>'+t(['تجريبي','نشط','موقوف'][i],s)+'</option>').join('')+'</select></label>'+
      input('cap',t('طلبات التصحيح هذا الشهر / الحد','Reviews this month / limit')+' · '+(plan?.period?.startsWith(month)?plan.used:0),'number','min="0" max="10000" value="'+(plan?.monthly_limit||0)+'"'),p.id,p.role==='teacher'?t('حفظ','Save'):t('اعتماد المدرس','Approve teacher'));
  }).join('')+'</details>';
}
async function reportView(roster){
  const get=(table,fields='*')=>query(db.from(table).select(fields).eq('course_id',course));
  const [lessons,tasks]=await Promise.all([get('lessons','*,materials(*)'),get('assignments','*,assignment_recipients(student_id)')]);
  const related=(table,key,items,fields='*')=>items.length?query(db.from(table).select(fields).in(key,items.map(i=>i.id))):[];
  const [opens,coverage,attempts]=await Promise.all([related('homework_opens','assignment_id',tasks),related('video_coverage','lesson_id',lessons,'student_id,lesson_id,file_id,percentage'),related('submissions','assignment_id',tasks,'assignment_id,student_id,submitted_at,score')]);
  const headings=[t('الطالب','Student'),t('الدرس','Lesson'),t('الواجب','Homework'),t('أول فتح','First opened'),t('الشرح','Explanation'),t('الحل','Solution'),t('التسليم','Submission'),t('الدرجة','Grade')];
  const entries=[];
  const pairs=tasks.map(a=>[lessons.find(l=>l.id===a.lesson_id),a]);
  for(const lesson of lessons)if(!tasks.some(a=>a.lesson_id===lesson.id))pairs.push([lesson,null]);
  for(const person of roster)for(const [l,a] of pairs){
    if(a?.selected_only&&!a.assignment_recipients.some(r=>r.student_id===person.student))continue;
    const matches=row=>row.student_id===person.student&&row.assignment_id===a?.id;
    const open=opens.find(matches);
    const history=attempts.filter(matches).sort((x,y)=>Date.parse(y.submitted_at)-Date.parse(x.submitted_at));
    const first=history.at(-1),graded=history.find(w=>w.score!=null);
    const flags=[];
    if(a&&!open)flags.push('unopened');
    if(a&&!first)flags.push('missing');
    const watched=(id,flag)=>{
      if(!id)return '—';
      const entry=coverage.find(r=>r.student_id===person.student&&r.lesson_id===l.id&&r.file_id===id);
      if(!entry&&!tracked)return t('غير متاح','Unavailable');
      if(!entry)flags.push(flag);
      return entry?entry.percentage+'%':t('لا مشاهدة مسجلة','No recorded play');
    };
    const cells=[person.label,l?title(l):'—',a?title(a):'—',open?date(open.opened_at):a?t('لم يفتح','Not opened'):'—',
      watched(l?.video_file_id,'video'),l?.materials.filter(m=>m.kind==='solution').map(m=>watched(m.storage_file_id,'solution')).join(', ')||'—',
      first?(Date.parse(first.submitted_at)>Date.parse(a.due_at)?t('متأخر','Late'):t('في الموعد','On time')):a?t('لم يسلم','Missing'):'—',
      graded?graded.score+'/'+a.max_score:'—'];
    entries.push(`<tr data-flags="${flags.join(' ')}">${cells.map((value,i)=>`<td>${i===1||i===2?value:esc(value)}</td>`).join('')}</tr>`);
  }
  return `<section id="report"><h2>${t('تقرير متابعة المقرر','Course progress')}</h2>
    <p>${t('أول تسليم وآخر درجة منشورة. النسب تخص المشغل المتتبع فقط.','First submission and latest published mark. Percentages cover tracked playback only.')}</p>
    <div class="fields"><select id="reportFilter">${[['',t('الكل','All')],['unopened',t('لم يفتح','Not opened')],['missing',t('لم يسلم','Not submitted')],['video',t('لا مشاهدة للشرح','No explanation playback')],['solution',t('لا مشاهدة للحل','No solution playback')]].map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select>
    ${button('xlsx','Excel')}${button('print',t('طباعة / PDF','Print / PDF'))}</div>
    <div class="scroll"><table><thead><tr>${headings.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${entries.join('')}</tbody></table></div>${entries.length?'':empty()}</section>`;
}
async function exportReport(){
  const rows=[...document.querySelectorAll('#report tr:not([hidden])')].map(row=>[...row.cells].map(c=>c.textContent));
  const token=(await query(db.auth.getSession())).session.access_token;
  const res=await fetch('/api/learning/export',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(rows)});
  if(!res.ok)throw Error();
  const link=document.createElement('a');
  link.href=URL.createObjectURL(await res.blob());link.download='progress.xlsx';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function recordVideo(v){
  if(teacher||me.role!=='student'||!Number.isFinite(v.duration)||!v.played.length)return;
  const segments=[];
  for(let i=0;i<v.played.length;i++)segments.push([Math.round(v.played.start(i)*1000),Math.round(v.played.end(i)*1000)]);
  return query(db.rpc('record_playback',{lesson:v.dataset.lesson,media:v.dataset.media,duration:Math.round(v.duration*1000),segments}))
    .catch(()=>toast(t('تعذر حفظ المشاهدة','Playback progress could not be saved')));
}
root.addEventListener('timeupdate',e=>{
  const v=e.target;
  if(v.matches('video[data-media]')&&Date.now()-Number(v.dataset.last||0)>15000){
    if(Date.now()-Number(v.dataset.renew)>600000){v.dataset.renew=Date.now();drive('playback',{}).catch(()=>v.pause())}
    v.dataset.last=Date.now();recordVideo(v);
  }
},true);
root.addEventListener('pause',e=>{if(e.target.matches('video[data-media]'))recordVideo(e.target)},true);
function flushPlayback(){
  root.querySelectorAll('video[data-media]').forEach(v=>{if(!v.paused)recordVideo(v)});
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushPlayback()});

async function notices(courses){
  const items=[];
  for(const table of ['lessons','assignments']){
    const rows=await query(db.from(table).select('id,course_id,title,title_ar,created_at').order('created_at',{ascending:false}));
    for(const row of rows){
      const group=courses.find(c=>c.id===row.course_id);
      if(!group||!row.created_at||localStorage.getItem('seen:'+me.id+':'+row.id))continue;
      const key=(table==='lessons'?'lesson:':'due:')+group.id+':'+row.id;
      items.push({time:Date.parse(row.created_at),link:button(key,esc(courseName(group))+' · '+(table==='lessons'?t('درس','Lesson'):t('واجب','Homework'))+' · '+title(row))});
    }
  }
  return items.length?`<details class="panel"><summary>${t('الجديد','New')} · ${items.length}</summary><div class="flex">${items.sort((a,b)=>b.time-a.time).map(i=>i.link).join('')}</div></details>`:'';
}
const unitField=(value='')=>`<label>${t('الوحدة','Unit')}<input maxlength="100" name="unit_name" value="${esc(value)}"></label>`;
async function dashboard(){
  const user=(await query(db.auth.getSession())).session.user;
  me=await query(db.from('profiles').select('*').eq('id',user.id).single());
  teacher=['teacher','admin'].includes(me.role);
  const roleLabel=teacher?t('لوحة المدرس','Teacher dashboard'):me.role==='parent'?t('متابعة الأبناء','Parent dashboard'):t('لوحة الطالب','Student dashboard');
  let html=`<div class="intro"><span>${roleLabel}</span><h1>${t('أهلًا، ','Welcome, ')}${esc(me.full_name)}</h1></div>`;
  if(me.role==='admin')html+=await administration();
  if(me.role==='student'&&me.requested_role==='teacher')return html+t('طلب التدريس بانتظار موافقة الإدارة','Teacher approval pending');
  if(me.role==='parent')await query(db.rpc('link_guardian'));
  const courses=await query(db.from('courses').select('*,subjects(name,name_ar)').order('created_at'));
  if(teacher&&(!courses.length||tab===5)){
    const [brand]=await query(db.from('teacher_brand').select('*').eq('teacher_id',me.id));
    html+=brandPanel(brand,true);
    const subjects=await query(db.from('subjects').select('*'));
    if(!courses.length)html+=`<section class="starter"><h2>${t('ابدأ بأول مقرر','Create your first course')}</h2>
      <p>${t('اختر مادة أو أضف واحدة، ثم أنشئ المقرر لضم طلابك وإضافة الدروس.','Choose a subject or add one below. Once you create a course you can enroll students and add lessons.')}</p>
      ${form('senior','','',t('إنشاء مقرري البرمجة وICT للصف الثاني الثانوي','Set up Programming & ICT · Senior 2'))}</section>`;
    html+=`<details class="panel" ${!courses.length?'open':''}><summary>${t('إضافة مادة أو مقرر','Add subject or course')}</summary>
      ${form('subjects',input('name',t('مادة جديدة','New subject')))}
      ${subjects.length?form('courses',`<label>${t('المادة','Subject')}<select name="subject_id">${subjects.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>`+input('title',t('اسم المقرر','Course name'))):''}</details>`;
  }
  if(!courses.length){
    if(teacher)return html;
    if(me.role==='parent')return html+`<section>${t('تأكد من تسجيل ابنك ببريدك كولي أمر وتأكيد الحسابين.','Your child must list your email as guardian. Verify both accounts.')}</section>`;
    return html+`<section class="starter"><h2>${t('كل دروسك في مكان واحد','All your classes in one place')}</h2>
    <p>${t('شاهد الشرح وسلّم الواجبات وتابع درجاتك أسبوعيًا. للاشتراك، اطلب كود الدعوة من مدرسك أو أرسل له بريد حسابك المؤكد.','Watch lessons, submit work and follow your results. Ask your teacher for a code or send them your verified email to subscribe.')}</p>
    ${inviteForm()}${contact(support)}<small> ${t('اكتب بريد مدرسك في الرسالة.','Enter your teacher’s address in your mail app.')}</small></section>`;
  }
  if(!courses.some(c=>c.id===course))course=courses[0].id;
  const roster=await query(db.rpc(teacher?'teacher_roster':'classroom_roster',{c:course}));
  if(!roster.some(s=>s.student===student))student=roster[0]?.student;
  const tabs=[...names(),t('المقررات','Courses'),t('الأشخاص','People'),t('التقارير','Reports')];
  const nav=teacher?[5,4,0,6,2,1,3,7]:me.role==='parent'?[1,2,3,4]:[5,4,0,6,2,1,3];
  if(!nav.includes(tab))tab=nav[0];
  html+=`<nav class="studio-nav">${nav.map(i=>button('tab'+i,tabs[i],tab===i)).join('')}</nav>`;
  html+=`<section class="picker"><div class="fields"><label>${t('المقرر','Course')}${pick(courses.map(c=>[c.id,[c.subjects?.name,lang==='ar'&&c.title_ar||c.title].filter(Boolean).join(' · ')]),course,'course')}</label>
    ${roster.length&&me.role!=='student'&&[1,2,3].includes(tab)?`<label>${t('الطالب','Student')}${pick(roster.map(s=>[s.student,s.label]),student,'student')}</label>`:''}</div>
    ${teacher?`<div class="flex">${button('quick0',t('＋ رفع درس','＋ Upload lesson'))}${button('quick1',t('＋ رفع واجب','＋ Upload homework'))}</div>`:''}</section>`;
  if(!teacher&&me.role==='student'){
    if(pending())html+='<section>'+inviteForm()+'</section>';
    html+=await notices(courses);
  }
  if(tab===6){
    if(teacher)return html+await studentList(roster);
    const [brand]=await query(db.from('teacher_brand').select('display_name,portrait,contact').eq('teacher_id',courses.find(c=>c.id===course).teacher_id));
    return html+(brand?brandPanel(brand,false):contact(support))+'<section>'+t('أنت','You')+' · '+esc(me.full_name)+'</section>';
  }
  if(tab===5){
    if(!teacher){
      const [b]=await query(db.from('teacher_brand').select('*').eq('teacher_id',courses.find(c=>c.id===course).teacher_id));
      return html+(b?brandPanel(b,false):'')+await dueNow()+`<details class="panel"><summary>${t('انضم لمقرر آخر','Join another course')}</summary>${inviteForm()}</details>`;
    }
    return html+`<div class="gridbox">${courses.map(c=>`<section class="course-tile"><small>${t('مقرر','Course')}</small><h2>${esc(courseName(c))}</h2>${button('course:'+c.id,t('فتح المقرر','Open course'))}</section>`).join('')}</div>`;
  }
  if(tab===7)return html+await reportView(roster);
  const rows=(table,sort)=>query(db.from(table).select('*').eq('course_id',course).order(sort,{ascending:table==='lessons'}));
  const heading=input('title',t('العنوان','Title'));
  let body='';
  if(tab===0){
    const linked=await rows('assignments','due_at');
    const lessons=await query(db.from('lessons').select('*,materials(*),student_progress(*)').eq('course_id',course).order('position').order('created_at'));
    if(teacher)body+=form('lessons',heading+unitField()+input('description',t('شرح مختصر','Summary')));
    const stamp=html=>!teacher&&html?`<div class="stamped">${html}<span dir="auto">${esc(me.full_name)}</span></div>`:html;
    const player=(id,lesson,video=true)=>video?stamp(resource(id,lesson,true)):resource(id,lesson,false);
    const resource=(id,lesson,video)=>tracked&&video&&/^[\w-]+$/.test(id||'')?button('play:'+lesson+':'+id,t('تشغيل الفيديو','Play video')):/^[\w-]+$/.test(id||'')?`<div class="resource"><iframe loading="lazy" title="${t('محتوى الدرس','Lesson resource')}" allowfullscreen allow="autoplay; fullscreen" src="https://drive.google.com/file/d/${id}/preview"></iframe>
      ${!teacher?button('viewer:'+lesson+':'+id,t('تفعيل الوصول بحسابي','Enable access for my account')):''}
      <small>${t(' للمشاهدة سجّل الدخول إلى جوجل بنفس بريدك الدراسي.',' Sign in to Google with your enrolled email to view.')}</small></div>`:'';
    let lastUnit;
    const unit=l=>l.unit_name?.trim()||t('عام','General');
    for(const l of lessons.sort((x,y)=>unit(x).localeCompare(unit(y),lang,{numeric:true}))){
      if(lastUnit!==unit(l)){lastUnit=unit(l);body+='<h3 class="unit">'+esc(lastUnit)+'</h3>'}
      body+=`<article id="task-${l.id}"><h3>${title(l)}</h3><p>${esc(l.description)}</p>${editContent('lessons',l,'description')}
      ${preview?stamp('<video controls playsinline src="/css/binary.webm"></video>'):l.video_provider==='google_drive'?player(l.video_file_id,l.id):''}
      ${l.materials.map(m=>`<details><summary>${m.kind==='solution'?t('حل الواجب · ','Solution · '):''}${title(m)}</summary>${player(m.storage_file_id,l.id,m.kind==="solution")}</details>`).join('')}
      ${linked.filter(a=>a.lesson_id===l.id).map(a=>button('due:'+course+':'+a.id,title(a))).join(' ')}
      ${teacher?form('drive',`<label>${t('نوع المحتوى','Resource')}<select name="kind"><option value="lesson">${t('شرح أو ملف','Explanation or file')}</option><option value="solution">${t('فيديو حل الواجب','Homework solution video')}</option></select></label>`+input('file',t('فيديو أو ملف','Video or material'),'file','accept="video/mp4,video/webm,application/pdf,image/png,image/jpeg"'),l.id,t('رفع','Upload')):l.student_progress.some(p=>p.completed)?t('✓ مكتمل','✓ Completed'):form('complete','',l.id,t('أنهيت الدرس','Mark complete'))}</article>`;
    }
    const general=linked.filter(a=>!lessons.some(l=>l.id===a.lesson_id));
    if(general.length)body+='<h3 class="unit">'+t('واجبات عامة','General homework')+'</h3>'+general.map(a=>button('due:'+course+':'+a.id,title(a))).join(' ');
  }else if(tab===4){
    if(teacher)body+=form('announcements',heading+input('body',t('نص الإعلان','Message')));
    const posts=await rows('announcements','published_at');
    const discuss=me.role!=='parent';
    const comments=discuss&&posts.length?await query(db.from('stream_comments').select('*').in('announcement_id',posts.map(a=>a.id)).order('created_at')):[];
    for(const a of posts){
      body+=`<article><small>${date(a.published_at)}</small><h3>${title(a)}</h3>${esc(lang==='ar'&&a.body_ar||a.body)}${editContent('announcements',a,'body')}
      ${comments.filter(c=>c.announcement_id===a.id).map(c=>`<p class="reply"><strong>${esc(c.author_name)}</strong> · ${date(c.created_at)}<br>${esc(c.message)}
      ${teacher||me.id===c.author_id?button('remove:'+c.id,t('حذف','Remove')):''}</p>`).join('')}
      ${discuss?form('reply',input('message',t('تعليق يراه الصف','Comment visible to class'),'text','maxlength="1200"'),a.id,t('نشر','Post')):''}</article>`;
    }
  }else{
    const [allTasks,exams]=await Promise.all([query(db.from('assignments').select('*,assignment_recipients(student_id)').eq('course_id',course).order('due_at',{ascending:false})),rows('exams','starts_at')]);
    const tasks=allTasks.filter(a=>!a.selected_only||me.role==='student'||a.assignment_recipients.some(r=>r.student_id===student));
    const work=student&&tasks.length?await query(db.from('submissions').select('*').in('assignment_id',tasks.map(a=>a.id)).eq('student_id',student).order('submitted_at',{ascending:false})):[];
    const results=student?await query(db.from('grades').select('*').eq('course_id',course).eq('student_id',student).order('created_at',{ascending:false})):[];
    const attempts=a=>work.filter(w=>w.assignment_id===a.id);
    const max=input('max_score',t('الدرجة النهائية','Maximum'),'number','min="1" max="9999"');
    const mark=a=>input('score',t('الدرجة','Score'),'number',`min="0" step=".01" max="${a.max_score}"`)+input('feedback',t('ملاحظات','Feedback'));
    function summary(start){
      const inWeek=x=>!start||(Date.parse(x)>=start&&Date.parse(x)<start+604800000);
      const due=tasks.filter(a=>inWeek(a.due_at||a.created_at));
      const hw=due.map(a=>attempts(a).find(w=>w.score!=null)||results.find(g=>g.assignment_id===a.id)).filter(Boolean);
      const marks=exams.filter(x=>inWeek(x.starts_at||x.created_at)).map(x=>results.find(g=>g.exam_id===x.id)).filter(Boolean);
      const avg=list=>list.length?Math.round(list.reduce((s,x)=>s+100*x.score/(x.max_score||tasks.find(a=>a.id===x.assignment_id).max_score),0)/list.length)+'%':'—';
      const metrics=[
        [t('تسليم الواجبات','Submitted'),due.filter(a=>attempts(a).length).length+'/'+due.length],
        [t('الواجبات','Homework'),avg(hw)],
        [t('الامتحانات','Exams'),avg(marks)],
        [t('المتوسط','Average'),avg([...hw,...marks])]
      ];
      return `<div class="metrics">${metrics.map(([label,value])=>`<div>${label}<bdi>${value}</bdi></div>`).join('')}</div>`;
    }
    if(teacher&&!student)body+='<p>'+t('ضم طالبًا للمقرر لتسجيل الدرجات والتقييمات.','Enroll a student to record grades and reviews.')+'</p>';
    if(tab===1){
      const [guides,drafts]=teacher?await Promise.all([
        tasks.length?query(db.from('marking_guides').select('*').in('assignment_id',tasks.map(a=>a.id))):[],
        work.length?query(db.from('review_drafts').select('*').in('submission_id',work.map(w=>w.id))):[]
      ]):[[],[]];
      if(teacher){
        const options=await rows('lessons','position');
        body+=form('assignments',heading+
          `<label>${t('الدرس','Lesson')}<select name="lesson"><option value="">${t('واجب عام','Course homework')}</option>${options.map(l=>`<option value="${l.id}">${title(l)}</option>`).join('')}</select></label>`+
          longText('instructions',t('الأسئلة أو التعليمات','Questions or instructions'))+
          `<label>PDF / JPG / PNG · 10 MB<input type="file" name="resource" accept="application/pdf,image/jpeg,image/png"></label>`+
          input('due_at',t('آخر موعد','Deadline'),'datetime-local')+max+
          `<label>${t('المستلمون','Assign to')}<select name="audience"><option value="all">${t('كل المقرر','Whole course')}</option><option value="some">${t('طلاب محددون','Selected students')}</option></select></label>
          <fieldset hidden>${roster.map(r=>`<label><input type="checkbox" name="recipient" value="${r.student}"> ${esc(r.label)}</label>`).join('')||empty()}</fieldset>`,'',t('إرسال الواجب','Assign homework'));
      }
      for(const a of tasks){
        body+=`<article id="task-${a.id}"><details data-task="${a.id}" ${teacher?'open':''}><summary>${title(a)} · ${date(a.due_at)}</summary>
          <p class="answer">${esc(a.instructions)}</p>${a.resource_path?button('question:'+a.resource_path,t('عرض الأسئلة','View questions')):''}${editContent('assignments',a,'instructions')}<small>${date(a.due_at)}</small>`;
        if(student&&!attempts(a).length)body+=`<p class="badge">${t('لم يتم التسليم','Not submitted')}${Date.parse(a.due_at)<Date.now()?t(' · فات الموعد',' · Overdue'):''}</p>`;
        if(teacher)body+=guideForm(a,guides.find(g=>g.assignment_id===a.id));
        if(me.role==='student')body+=form('submit',longText('answer_text',t('اكتب الإجابة أو أرفق ملفًا','Type an answer or attach a file'),'',20000)+
          '<label>PDF / JPG / PNG · 10 MB<input name="file" type="file" accept="application/pdf,image/png,image/jpeg"></label>'+ `<label>${t('صوّر الحل','Photograph answer')}<input name="camera" type="file" accept="image/*" capture="environment"></label>`,a.id,t('تسليم','Submit'));
        for(const w of attempts(a)){
          body+=`<section>${date(w.submitted_at)} · ${w.score!=null?t('تم التصحيح','Corrected'):t('تم التسليم','Submitted')}
          ${a.due_at&&Date.parse(w.submitted_at)>Date.parse(a.due_at)?t(' · متأخر',' · Late'):''}
          <p>${esc(w.answer_text)} ${w.attachment_file_id?button('preview:'+w.attachment_file_id,t('عرض الإجابة','View work'))+' '+button('download:'+w.attachment_file_id,t('تحميل الإجابة','Download work')):''}</p>
          ${w.score!=null?`<bdi>${w.score}/${a.max_score}</bdi> ${esc(w.feedback)}`:''}
          ${teacher?reviewForm(a,w,drafts.find(d=>d.submission_id===w.id)):''}</section>`;
        }
        body+='</details></article>';
      }
    }else if(tab===2){
      if(student)body+=summary();
      if(teacher)body+=form('exams',heading+input('starts_at',t('موعد الامتحان','Exam time'),'datetime-local')+max);
      for(const x of exams){
        body+=`<article><h3>${title(x)}</h3>${date(x.starts_at)} · ${t('من','Out of')} ${x.max_score}
          ${teacher&&student?form('grade',mark(x)+`<input type="hidden" name="max_score" value="${x.max_score}">`,x.id):''}</article>`;
      }
      for(const g of results)body+=`<p>${title([...exams,...tasks].find(x=>x.id===(g.exam_id||g.assignment_id))||{})} · ${date(g.created_at)} · <bdi>${g.score}/${g.max_score}</bdi> ${esc(g.feedback)}</p>`;
      for(const w of work.filter(w=>w.score!=null)){
        const a=tasks.find(x=>x.id===w.assignment_id);
        body+=`<p>${title(a)} · <bdi>${w.score}/${a.max_score}</bdi> ${esc(w.feedback)}</p>`;
      }
    }else if(student){
      const attendance=t('الحضور','Attendance'),participation=t('المشاركة','Participation');
      const pct=(key,label)=>input(key,label+' %','number','min="0" max="100"');
      if(teacher)body+=form('week',input('week_start',t('أي يوم في الأسبوع','Any day of week'),'date')+pct('attendance',attendance)+pct('participation',participation)+input('comments',t('تقييم المدرس','Teacher review')));
      const reviews=await query(db.from('weekly_evaluations').select('*').eq('course_id',course).eq('student_id',student).order('week_start',{ascending:false}));
      if(teacher){
        const selectedWeek=new Date().toISOString().slice(0,10);
        body=body.replace('name="week_start"','value="'+selectedWeek+'" name="week_start"');
        weekPreview=value=>{
          const start=mondayOf(value);
          return {html:summary(Date.parse(start)),record:reviews.find(r=>r.week_start===start)};
        };
      }
      for(const w of reviews){
        body+=`<article><h3>${t('أسبوع','Week of')} ${w.week_start}</h3>${summary(Date.parse(w.week_start))}<p>${attendance} ${w.attendance}% · ${participation} ${w.participation}%</p>${esc(w.comments)}</article>`;
      }
    }
  }
  return html+`<section><h2>${tabs[tab]}</h2>${body||empty()}</section>`;
}

let weekPreview;
function mondayOf(value){
  const day=new Date(value);
  day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7);
  return day.toISOString().slice(0,10);
}
function showWeek(field){
  if(!field?.value||!weekPreview)return;
  const {html,record}=weekPreview(field.value);
  const form=field.form;
  if(!form.previousElementSibling?.classList.contains('week-preview'))
    form.insertAdjacentHTML('beforebegin','<div class="week-preview"></div>');
  form.previousElementSibling.innerHTML=html;
  for(const key of ['attendance','participation','comments'])form.elements[key].value=record?.[key]??'';
}
async function draw(){
  flushPlayback();
  root.querySelector('dialog[open]')?.close();
  const id=++revision;
  if(A.isAuthModulePage(page)){
    root.innerHTML=header()+A.getAuthPageHTML(page,lang,go);
    return;
  }
  if(!preview&&!A.isAuthenticated()){
    root.innerHTML=header()+landing();
    return;
  }
  root.innerHTML=header()+'<main><progress></progress></main>';
  try{
    const content=await dashboard();
    if(id===revision){
      root.innerHTML=header()+'<main>'+(preview?'<aside class="demo-note">'+t('بيانات تجريبية للعرض فقط · تُعاد عند التحديث','Demo data · Read only · Resets on refresh')+'</aside>':'')+content+'</main>';
      root.querySelectorAll('.stamped').forEach(wrapper=>{
        const play=wrapper.querySelector('button[data-go^="play:"]');
        if(play)wrapper.classList.add('waiting');
      });
      if(preview)root.querySelectorAll('form button:not([data-go]),form input,form textarea,form select,[data-go=xlsx]').forEach(el=>el.disabled=true);
      if(focusTask){
        const target=document.getElementById('task-'+focusTask)||root.querySelector('form[data-action="'+focusTask+'"]');
        const detail=target?.querySelector('details[data-task]');
        if(detail)detail.open=true;
        target?.scrollIntoView({block:'center'});
        target?.querySelector('input')?.focus({preventScroll:true});
        focusTask=null;
      }
      showWeek(root.querySelector('input[name="week_start"]'));
    }
  }catch{
    if(id===revision)root.innerHTML=header()+'<main>'+t('تعذر تحميل البيانات. ','Unable to load your records. ')+button('home',t('حاول مجددًا','Retry'))+'</main>';
  }
}
async function drive(route,data,handle,start){
  const token=(await query(db.auth.getSession())).session.access_token;
  const response=await fetch('/api/drive/'+route+(handle?'?start='+start:''),{
    method:handle?'PUT':'POST',
    headers:{Authorization:'Bearer '+token,...(handle?{'X-Upload':handle}:{'Content-Type':'application/json'})},
    body:handle?data:JSON.stringify(data)
  });
  const result=await response.json();
  if(!response.ok)throw Error(result.error);
  return result;
}
async function upload(file,lesson_id,progress,kind){
  if(kind==='solution'&&!file.type.startsWith('video/'))throw Error('VIDEO');
  const {handle,chunk_size}=await drive('upload-session',{lesson_id,name:file.name,size:file.size,mime_type:file.type});
  progress.hidden=false;
  let start=0,retries=0,probe=false;
  while(true){
    let result;
    try{
      result=await drive('chunk',probe?null:file.slice(start,start+chunk_size),handle,start);
    }catch(err){
      if(!navigator.onLine){
        toast(t('انقطع الإنترنت، اترك الصفحة مفتوحة لاستكمال الرفع','Offline. Keep this page open to resume.'));
        await new Promise(resolve=>window.addEventListener('online',resolve,{once:true}));
      }else if(++retries>5)throw err;
      await new Promise(resolve=>setTimeout(resolve,1000*retries));
      probe=true;continue;
    }
    if(result.file_id)return drive('register-file',{lesson_id,file_id:result.file_id,kind});
    if(result.offset>start)retries=0;
    else if(++retries>3)throw Error();
    start=result.offset;probe=false;progress.value=100*start/file.size;
  }
}
root.addEventListener('submit',async event=>{
  const f=event.target,{action,id}=f.dataset;
  if(!action)return;
  if(preview){event.preventDefault();return}
  event.preventDefault();
  const data=Object.fromEntries(new FormData(f)), uid=me.id;
  if(f.dataset.busy)return;
  f.dataset.busy='1';
  f.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
    for(const k of ['due_at','starts_at'])if(data[k])data[k]=new Date(data[k]).toISOString();
    switch(action){
      case 'lessons-edit':
      case 'assignments-edit':
      case 'announcements-edit':
        await query(db.from(action.slice(0,-5)).update(data).eq('id',id).eq('course_id',course).select('id').single());
        break;
      case 'senior':
        await query(db.rpc('setup_senior_courses'));
        tab=0;
        break;
      case 'brand':
        await query(db.from('teacher_brand').upsert({teacher_id:uid,display_name:data.display_name.trim(),contact:data.contact.trim(),
          portrait:await thumbnail(data.portrait),logo:await thumbnail(data.logo)}));
        break;
      case 'rotate':await query(db.rpc('rotate_invite',{c:course}));break;
      case 'join':course=await query(db.rpc('join_invite',{invitation:data.invitation.trim()}));sessionStorage.removeItem("mmInvite");tab=4;break;
      case 'batch':await query(db.rpc('enroll_batch',{c:course,addresses:data.addresses.trim().split(/[\s,;،]+/)}));break;
      case 'enroll':await query(db.rpc('enroll_student',{c:course,address:data.address}));break;
      case 'drive':await upload(data.file,id,f.querySelector('progress'),data.kind);break;
      case 'complete':await query(db.from('student_progress').upsert({student_id:uid,lesson_id:id,completed:true}));break;
      case 'assignments':{
        const recipients=data.audience==='some'?new FormData(f).getAll('recipient'):null;
        if(recipients?.length===0||(!data.resource.name&&!data.instructions.trim()))throw Error('TASK');
        let resource=null;
        if(data.resource.name){
          const ext={'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'}[data.resource.type];
          if(!ext||data.resource.size>10485760)throw Error('TASK');
          resource=uid+'/'+course+'/'+crypto.randomUUID()+'.'+ext;
          await query(db.storage.from('question-files').upload(resource,data.resource));
        }
        await query(db.rpc('assign_homework',{c:course,lesson:data.lesson||null,heading:data.title,question:data.instructions,deadline:data.due_at,marks:Number(data.max_score),resource,recipients}));
        break;
      }
      case 'submit':{
        if(data.camera?.size&&data.file.name)throw Error('ONE_FILE');
        if(data.camera?.size)data.file=data.camera;
        const answer_text=data.answer_text.trim();
        if(!data.file.name){
          if(!answer_text)throw Error('EMPTY');
          await query(db.from('submissions').insert({answer_text,student_id:uid,assignment_id:id}));
          break;
        }
        const ext={'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'}[data.file.type];
        if(!ext||data.file.size>10485760||!data.file.size)throw Error();
        const path=uid+'/'+id+'/'+crypto.randomUUID()+'.'+ext;
        await query(db.storage.from('homework').upload(path,data.file));
        await query(db.from('submissions').insert({answer_text,attachment_file_id:path,student_id:uid,assignment_id:id}));
        break;
      }
      case 'reply':
        await query(db.from('stream_comments').insert({announcement_id:id,message:data.message.trim()}));break;
      case 'plan':
        await query(db.rpc('manage_teacher',{target:id,state:data.state,cap:Number(data.cap)}));break;
      case 'guide':
        if(data.model?.size){
          const ext={'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'}[data.model.type];
          if(!ext||data.model.size>5242880)throw Error();
          data.model_path=uid+'/'+crypto.randomUUID()+'.'+ext;
          await query(db.storage.from('model-answers').upload(data.model_path,data.model));
        }else{
          const existing=await query(db.from('marking_guides').select('model_path').eq('assignment_id',id));
          data.model_path=existing[0]?.model_path||null;
        }
        delete data.model;
        await query(db.from('marking_guides').upsert({...data,assignment_id:id}));
        break;
      case 'correct':{
        const score=data.score===''?null:Number(data.score),feedback=data.feedback.trim();
        if(event.submitter?.value==='publish'){
          if(score===null||!feedback)throw Error('INCOMPLETE');
          await query(db.from('submissions').update({score,feedback}).eq('id',id).select('id').single());
        }else{
          if(score===null&&!feedback)throw Error('INCOMPLETE');
          await query(db.from('review_drafts').upsert({submission_id:id,score,feedback,source:'teacher'}));
        }
        break;
      }
      case 'grade':await query(db.from('grades').insert({...data,course_id:course,student_id:student,graded_by:uid,exam_id:id}));break;
      case 'week':{
        await query(db.from('weekly_evaluations').upsert({...data,week_start:mondayOf(data.week_start),course_id:course,student_id:student}));
        break;
      }
      default:
        if(action==='courses'){
          data.teacher_id=uid;
          course=crypto.randomUUID();
          data.id=course;
          tab=0;
        }
        else if(action!=='subjects')data.course_id=course;
        if(action==='announcements')data.author_id=uid;
        await query(db.from(action).insert(data));
    }
    toast(action==='drive'?t('تم الرفع. امنح الطلاب صلاحية المشاهدة في درايف.','Uploaded. Check private Viewer access in Drive.'):t('تم الحفظ','Saved'));
    draw();
  }catch(err){
    delete f.dataset.busy;
    f.querySelectorAll('button').forEach(b=>b.disabled=false);
    if(err.message==='TASK')return toast(t('تحقق من الأسئلة والملف والطلاب المحددين','Check questions, attachment and recipients.'));
    if(err.message==='ONE_FILE')return toast(t('اختر ملفًا واحدًا فقط','Choose just one attachment.'));
    if(err.message==='EMPTY')return toast(t('اكتب إجابة أو أرفق ملفًا','Type an answer or attach a file.'));
    if(err.message==='INCOMPLETE')return toast(t('أدخل الدرجة والملاحظات قبل النشر','Enter a score and feedback before publishing.'));
    if(action==='join')return toast(t('الكود غير صالح أو منتهي','Invalid or expired code'));
    if(action==='enroll'||action==='batch')return toast(t('تحقق من تأكيد بريد الطالب وعدم ضمه مسبقًا','Check that the student confirmed their email and is not already enrolled.'));
    toast(err.message==='DRIVE_NOT_CONFIGURED'?t('لم يتم ربط درايف','Drive not configured'):t('تعذر الحفظ. راجع البيانات وحاول مرة أخرى.','Could not save. Check your details and retry.'));
  }
});
root.addEventListener('toggle',async e=>{
  const id=e.target.dataset.task;
  if(!id||!e.target.open||me.role!=='student')return;
  if(preview)return;
  localStorage.setItem('seen:'+me.id+':'+id,'1');
  const {error}=await db.from('homework_opens').insert({assignment_id:id,student_id:me.id});
  if(error&&error.code!=='23505')toast(t('تعذر تسجيل الفتح','Opening not recorded'));
},true);
root.addEventListener('dragover',e=>{if(e.target.closest('[data-action="drive"]'))e.preventDefault()});
root.addEventListener('drop',e=>{
  const file=e.target.closest('[data-action="drive"]')?.querySelector('input[type=file]');
  if(!file)return;
  e.preventDefault();
  if(e.dataTransfer.files.length===1)file.files=e.dataTransfer.files;
});
root.addEventListener('input',e=>{
  if(e.target.id==='rosterFilter')root.querySelectorAll('.person').forEach(p=>p.hidden=!p.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase()));
});
root.addEventListener('change',e=>{
  if(e.target.id==='reportFilter'){
    const key=e.target.value;
    root.querySelectorAll('#report tbody tr').forEach(row=>row.hidden=!!key&&!row.dataset.flags.split(' ').includes(key));
    return;
  }
  if(e.target.name==='audience')e.target.form.querySelector('fieldset').hidden=e.target.value!=='some';
  if(e.target.name==='week_start')showWeek(e.target);
  const key=e.target.dataset.pick;
  if(!key)return;

  if(key==='course')course=e.target.value;
  else student=e.target.value;
  draw();
});
root.addEventListener('click',async e=>{
  const key=e.target.closest('[data-go]')?.dataset.go;
  if(!key)return;
  if(key.startsWith('suggest:')){
    if(!confirm(t('إرسال الإجابة والنموذج إلى Gemini للتصحيح؟ يُحسب طلب من الحد الشهري.','Send this answer and guide to Gemini? Uses one monthly request.')))return;
    const trigger=e.target.closest('button');trigger.disabled=true;
    try{
      const token=(await query(db.auth.getSession())).session.access_token;
      const res=await fetch('/api/learning/suggest/'+key.slice(8),{method:'POST',headers:{Authorization:'Bearer '+token}});
      if(res.status===429)return toast(t('راجع الاشتراك والحد الشهري','Check subscription and monthly limit'));
      if(!res.ok)throw Error();
      return draw();
    }catch{toast(t('راجع النموذج وتوزيع الدرجات وصحح يدويًا','Check model and marks; review manually'))}
    finally{trigger.disabled=false}
    return;
  }
  if(key==='print')return window.print();
  if(key==='xlsx')return exportReport().catch(()=>toast(t('تعذر التصدير','Export failed')));
  if(key.startsWith('play:')){
    const trigger=e.target.closest('button'),[,lesson,media]=key.split(':');
    try{
      await drive('playback',{});
      const v=document.createElement('video');
      v.controls=true;v.playsInline=true;
      Object.assign(v.dataset,{lesson,media,renew:Date.now()});
      v.src='/api/drive/media/'+lesson+'/'+media;
      trigger.closest('.stamped')?.classList.remove('waiting');
      trigger.replaceWith(v);
      v.onerror=()=>{v.closest('.stamped')?.classList.add('waiting');v.replaceWith(trigger);toast(t('تعذر التشغيل','Playback unavailable'))};
      await v.play();
    }catch{toast(t('تعذر التشغيل','Playback unavailable'))}
    return;
  }
  if(key.startsWith('remove:')){
    if(preview||!confirm(t('حذف التعليق؟','Remove comment?')))return;
    try{await query(db.from('stream_comments').delete().eq('id',key.slice(7)));return draw()}
    catch{return toast(t('تعذر الحذف','Could not remove comment'))}
  }
  if(key==='lang'){lang=t('en','ar');localStorage.setItem('language',lang)}
  else if(key==='out'){await fetch('/api/drive/media/session',{method:'DELETE'}).catch(()=>{});await A.signOut();tab=5;page='home'}
  else if(key.startsWith('quick')){tab=Number(key.slice(5));focusTask=tab?'assignments':'lessons'}
  else if(key.startsWith('course:')){course=key.slice(7);tab=4}
  else if(key.startsWith('due:')||key.startsWith('lesson:')){
    [,course,focusTask]=key.split(':');tab=key.startsWith('due:')?1:0;
    if(!preview&&me.role==='student')localStorage.setItem('seen:'+me.id+':'+focusTask,'1');
  }
  else if(key.startsWith('person:')){student=key.slice(7);tab=2}
  else if(key.startsWith('tab'))tab=Number(key.slice(3));
  else if(key.startsWith('viewer:')){
    const [,lesson_id,file_id]=key.split(':');
    const trigger=e.target.closest('button');
    trigger.disabled=true;
    try{
      await drive('viewer',{lesson_id,file_id});
      const frame=trigger.closest('.resource').querySelector('iframe');
      frame.src=frame.src;
      toast(t('تم منح صلاحية المشاهدة','Viewer access enabled'));
    }catch{
      toast(t('اطلب من المدرس مشاركة الملف مع بريدك في جوجل','Ask your teacher to share the file with your Google address.'));
    }finally{trigger.disabled=false}
    return;
  }
  else if(key.startsWith('question:')||key.startsWith('preview:')||key.startsWith('download:')){
    try{
      const path=key.slice(key.indexOf(":")+1);
      const blob=await query(db.storage.from(key.startsWith('question:')?'question-files':'homework').download(path));
      if(!key.startsWith('download:')){
        if(!['application/pdf','image/jpeg','image/png'].includes(blob.type))throw Error();
        const dialog=document.createElement('dialog');
        const close=document.createElement('button');
        close.textContent=t('إغلاق','Close');
        close.onclick=()=>dialog.close();
        const view=document.createElement(blob.type==='application/pdf'?'iframe':'img');
        view.title=view.alt=t('إجابة الطالب','Student submission');
        const url=URL.createObjectURL(blob);
        view.src=url;
        dialog.append(close,view);
        dialog.onclose=()=>{URL.revokeObjectURL(url);dialog.remove()};
        root.append(dialog);
        dialog.showModal();
        return;
      }
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);link.download=path.split('/').pop();link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }catch{toast(t('تعذر التحميل','Download failed'))}
    return;
  }else page=key;
  draw();
});
if(preview){db=sample();tab=0;return draw()}
try{
  const config=await (await fetch('/api/config')).json();
  if(!config.url||!config.key||config.key.startsWith('sb_secret'))throw Error();
  support=config.contact||"";grading=config.grading===true;tracked=config.tracked===true;
  window.__ENV__={VITE_SUPABASE_URL:config.url,VITE_SUPABASE_ANON_KEY:config.key};
  if('serviceWorker' in navigator && window.isSecureContext)
    navigator.serviceWorker.register('/sw.js').catch(()=>{});
  const invalidLink=/(?:#|[?&])error=/.test(location.href);
  await A.initAuthState();
  if(invalidLink || (page==='reset_password'&&!A.isAuthenticated())){
    page=page==='reset_password'?'forgot':'login';
    A.formState.globalError=t('الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.','This link is invalid or expired. Request a new link.');
  }
  db=A.getSupabase();
  if(!db)throw Error();
  A.onAuthChange(event=>{if(event==='SIGNED_OUT')setTimeout(()=>go('home'),0)});
  if(location.search||location.hash)history.replaceState(null,'','/');
  draw();
}catch{root.textContent=t('تعذر الاتصال. أعد تحميل الصفحة.','Connection failed. Reload the page.')}
})();
