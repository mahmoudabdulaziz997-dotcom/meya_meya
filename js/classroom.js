(async () => {
'use strict';
const A=window.MeyaAuth, root=document.querySelector('#root');
const notice=document.createElement('div');
notice.id='notice';
notice.setAttribute('role','status');
document.body.append(notice);
let lang=localStorage.getItem('language')==='en'?'en':'ar';
let page=/recover=1|type=recovery/.test(location.href)?'reset_password':'home';
let db, me, course, student, teacher, tab=0, revision=0, timer;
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
A.setupAuthEventHandlers(draw,go,toast,()=>lang);
function header(){
  document.documentElement.lang=lang;
  document.documentElement.dir=lang==='ar'?'rtl':'ltr';
  document.documentElement.dataset.theme='light';
  return `<header class="top"><img src="/css/mark.svg" width="50" alt=""><strong>${t('مية مية','Meya Meya')}</strong>
    ${button('lang',t('English','العربية'))}${A.isAuthenticated()?button('out',t('خروج','Sign out')):''}</header>`;
}
function input(name,label,type='text',attrs=''){
  return `<label>${label}<input name="${name}" type="${type}" required ${attrs}></label>`;
}
const form=(action,fields,id='',label=t('حفظ','Save'))=>`<form class="fields" data-action="${action}" data-id="${id}">${fields}<button>${label}</button><progress hidden max="100"></progress></form>`;
const pick=(items,id,key)=>`<select data-pick="${key}" aria-label="${key}">${items.map(([v,l])=>`<option value="${v}" ${v===id?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
const empty=()=>t('لا توجد إضافات حتى الآن','Nothing here yet');
const names=()=>[t('الدروس','Lessons'),t('الواجبات','Homework'),t('الدرجات','Grades'),t('التقييم الأسبوعي','Weekly review'),t('الإعلانات','Updates')];
async function dashboard(){
  const user=(await query(db.auth.getSession())).session.user;
  me=await query(db.from('profiles').select('*').eq('id',user.id).single());
  teacher=['teacher','admin'].includes(me.role);
  let html=`<h1>${t('أهلًا، ','Welcome, ')}${esc(me.full_name)}</h1>`;
  if(me.role==='student'&&me.requested_role==='teacher')return html+t('طلب التدريس بانتظار موافقة الإدارة','Teacher approval pending');
  if(me.role==='parent')await query(db.rpc('link_guardian'));
  const courses=await query(db.from('courses').select('*,subjects(name,name_ar)').order('created_at'));
  if(teacher){
    const subjects=await query(db.from('subjects').select('*'));
    html+=`<details class="panel"><summary>${t('إضافة مادة أو مقرر','Add subject or course')}</summary>
      ${form('subjects',input('name',t('مادة جديدة','New subject')))}
      ${subjects.length?form('courses',`<label>${t('المادة','Subject')}<select name="subject_id">${subjects.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>`+input('title',t('اسم المقرر','Course name'))):''}</details>`;
  }
  if(!courses.length)return html+`<section>${t('لا توجد مقررات مرتبطة بحسابك. تواصل مع المدرس.','No courses linked yet. Contact your teacher.')}</section>`;
  if(!courses.some(c=>c.id===course))course=courses[0].id;
  const roster=await query(db.rpc('classroom_roster',{c:course}));
  if(!roster.some(s=>s.student===student))student=roster[0]?.student;
  html+=`<section><div class="fields"><label>${t('المقرر','Course')}${pick(courses.map(c=>[c.id,[c.subjects?.name,lang==='ar'&&c.title_ar||c.title].filter(Boolean).join(' · ')]),course,'course')}</label>
    ${roster.length&&me.role!=='student'?`<label>${t('الطالب','Student')}${pick(roster.map(s=>[s.student,s.label]),student,'student')}</label>`:''}</div>
    ${teacher?form('enroll',input('address',t('البريد المؤكد للطالب','Verified student email'),'email'),'',t('ضم للمقرر','Enroll')):''}</section>`;
  const tabs=names();
  if(me.role==='parent'&&!tab)tab=1;
  html+=`<nav class="flex">${tabs.map((n,i)=>!i&&me.role==='parent'?'':button('tab'+i,n,tab===i)).join('')}</nav>`;
  const rows=(table,sort)=>query(db.from(table).select('*').eq('course_id',course).order(sort,{ascending:table==='lessons'}));
  const heading=input('title',t('العنوان','Title'));
  let body='';
  if(tab===0){
    const lessons=await query(db.from('lessons').select('*,materials(*),student_progress(*)').eq('course_id',course).order('position').order('created_at'));
    if(teacher)body+=form('lessons',heading+input('description',t('شرح مختصر','Summary')));
    const player=id=>/^[\w-]+$/.test(id||'')?`<iframe loading="lazy" title="${t('محتوى الدرس','Lesson resource')}" allowfullscreen allow="autoplay; fullscreen" src="https://drive.google.com/file/d/${id}/preview"></iframe>`:'';
    for(const l of lessons){
      body+=`<article><h3>${title(l)}</h3><p>${esc(l.description)}</p>
      ${l.video_provider==='google_drive'?player(l.video_file_id):''}
      ${l.materials.map(m=>`<details><summary>${title(m)}</summary>${player(m.storage_file_id)}</details>`).join('')}
      ${teacher?form('drive',input('file',t('فيديو أو ملف','Video or material'),'file','accept="video/mp4,video/webm,application/pdf,image/png,image/jpeg"'),l.id,t('رفع','Upload')):l.student_progress.some(p=>p.completed)?t('✓ مكتمل','✓ Completed'):form('complete','',l.id,t('أنهيت الدرس','Mark complete'))}</article>`;
    }
  }else if(tab===4){
    if(teacher)body+=form('announcements',heading+input('body',t('نص الإعلان','Message')));
    for(const a of await rows('announcements','published_at'))body+=`<article><small>${date(a.published_at)}</small><h3>${title(a)}</h3>${esc(lang==='ar'&&a.body_ar||a.body)}</article>`;
  }else{
    const [tasks,exams]=await Promise.all([rows('assignments','due_at'),rows('exams','starts_at')]);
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
      return `<p>${t('تسليم الواجبات','Submitted')} <bdi>${due.filter(a=>attempts(a).length).length}/${due.length}</bdi> · ${t('الواجبات','Homework')} ${avg(hw)} · ${t('الامتحانات','Exams')} ${avg(marks)} · <b>${t('المتوسط','Average')} ${avg([...hw,...marks])}</b></p>`;
    }
    if(tab===1){
      if(teacher)body+=form('assignments',heading+input('instructions',t('التعليمات','Instructions'))+input('due_at',t('آخر موعد','Deadline'),'datetime-local')+max);
      for(const a of tasks){
        body+=`<article><h3>${title(a)}</h3><p>${esc(a.instructions)}</p><small>${date(a.due_at)}</small>`;
        if(student&&!attempts(a).length)body+=`<p>${t('لم يتم التسليم','Not submitted')}</p>`;
        if(me.role==='student')body+=form('submit',input('file','PDF / JPG / PNG · 10 MB','file','accept="application/pdf,image/png,image/jpeg"'),a.id,t('تسليم','Submit'));
        for(const w of attempts(a)){
          body+=`<section>${date(w.submitted_at)} · ${w.score!=null?t('تم التصحيح','Corrected'):t('تم التسليم','Submitted')}
          ${a.due_at&&Date.parse(w.submitted_at)>Date.parse(a.due_at)?t(' · متأخر',' · Late'):''}
          <p>${esc(w.answer_text)} ${w.attachment_file_id?button('download:'+w.attachment_file_id,t('تحميل الإجابة','Download work')):''}</p>
          ${w.score!=null?`<bdi>${w.score}/${a.max_score}</bdi> ${esc(w.feedback)}`:''}
          ${teacher?form('correct',mark(a),w.id):''}</section>`;
        }
        body+='</article>';
      }
    }else if(tab===2){
      body+=summary();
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
      for(const w of await query(db.from('weekly_evaluations').select('*').eq('course_id',course).eq('student_id',student).order('week_start',{ascending:false}))){
        body+=`<article><h3>${t('أسبوع','Week of')} ${w.week_start}</h3>${summary(Date.parse(w.week_start))}<p>${attendance} ${w.attendance}% · ${participation} ${w.participation}%</p>${esc(w.comments)}</article>`;
      }
    }
  }
  return html+`<section><h2>${tabs[tab]}</h2>${body||empty()}</section>`;
}

async function draw(){
  const id=++revision;
  if(A.isAuthModulePage(page)){
    root.innerHTML=header()+A.getAuthPageHTML(page,lang,go);
    return;
  }
  if(!A.isAuthenticated()){
    root.innerHTML=header()+`<main><section class="welcome"><img src="/css/mark.svg" width="90" alt=""><h1>${t('خطوة كل يوم، لحد ما تجيب مية مية','One step closer to full marks')}</h1><p>${t('دروسك وواجباتك ونتائجك في مكان واحد.','Your lessons, homework and results in one place.')}</p><div class="flex">${button('login',t('تسجيل الدخول','Sign in'))}${button('regS',t('إنشاء حساب','Create account'))}</div></section></main>`;
    return;
  }
  root.innerHTML=header()+'<main><progress></progress></main>';
  try{
    const content=await dashboard();
    if(id===revision)root.innerHTML=header()+'<main>'+content+'</main>';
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
async function upload(file,lesson_id,progress){
  const {handle,chunk_size}=await drive('upload-session',{lesson_id,name:file.name,size:file.size,mime_type:file.type});
  progress.hidden=false;
  let start=0,retries=0,probe=false;
  while(true){
    let result;
    try{
      result=await drive('chunk',probe?null:file.slice(start,start+chunk_size),handle,start);
    }catch(err){
      if(++retries>3)throw err;
      await new Promise(resolve=>setTimeout(resolve,1000*retries));
      probe=true;continue;
    }
    if(result.file_id)return drive('register-file',{lesson_id,file_id:result.file_id});
    if(result.offset>start)retries=0;
    else if(++retries>3)throw Error();
    start=result.offset;probe=false;progress.value=100*start/file.size;
  }
}
root.addEventListener('submit',async event=>{
  const f=event.target,{action,id}=f.dataset;
  if(!action)return;
  event.preventDefault();
  const data=Object.fromEntries(new FormData(f)), uid=me.id;
  f.querySelector('button').disabled=true;
  try{
    for(const k of ['due_at','starts_at'])if(data[k])data[k]=new Date(data[k]).toISOString();
    switch(action){
      case 'enroll':await query(db.rpc('enroll_student',{c:course,address:data.address}));break;
      case 'drive':await upload(data.file,id,f.querySelector('progress'));break;
      case 'complete':await query(db.from('student_progress').upsert({student_id:uid,lesson_id:id,completed:true}));break;
      case 'submit':{
        const ext={'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'}[data.file.type];
        if(!ext||data.file.size>10485760||!data.file.size)throw Error();
        const path=uid+'/'+id+'/'+crypto.randomUUID()+'.'+ext;
        await query(db.storage.from('homework').upload(path,data.file));
        await query(db.from('submissions').insert({attachment_file_id:path,student_id:uid,assignment_id:id}));
        break;
      }
      case 'correct':await query(db.from('submissions').update(data).eq('id',id).select('id').single());break;
      case 'grade':await query(db.from('grades').insert({...data,course_id:course,student_id:student,graded_by:uid,exam_id:id}));break;
      case 'week':{
        const monday=new Date(data.week_start);
        monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
        await query(db.from('weekly_evaluations').upsert({...data,week_start:monday.toISOString().slice(0,10),course_id:course,student_id:student}));
        break;
      }
      default:
        if(action==='courses')data.teacher_id=uid;
        else if(action!=='subjects')data.course_id=course;
        if(action==='announcements')data.author_id=uid;
        await query(db.from(action).insert(data));
    }
    toast(action==='drive'?t('تم الرفع. امنح الطلاب صلاحية المشاهدة في درايف.','Uploaded. Give students Viewer access in Drive.'):t('تم الحفظ','Saved'));
    draw();
  }catch(err){
    f.querySelector('button').disabled=false;
    toast(err.message==='DRIVE_NOT_CONFIGURED'?t('لم يتم ربط درايف','Drive not configured'):t('تعذر الحفظ. راجع البيانات وحاول مرة أخرى.','Could not save. Check your details and retry.'));
  }
});
root.addEventListener('change',e=>{
  const key=e.target.dataset.pick;
  if(!key)return;
  if(key==='course')course=e.target.value;
  else student=e.target.value;
  draw();
});
root.addEventListener('click',async e=>{
  const key=e.target.closest('[data-go]')?.dataset.go;
  if(!key)return;
  if(key==='lang'){lang=t('en','ar');localStorage.setItem('language',lang)}
  else if(key==='out'){await A.signOut();tab=0;page='home'}
  else if(key.startsWith('tab'))tab=Number(key.slice(3));
  else if(key.startsWith('download:')){
    try{
      const path=key.slice(9);
      const blob=await query(db.storage.from('homework').download(path));
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);link.download=path.split('/').pop();link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }catch{toast(t('تعذر التحميل','Download failed'))}
    return;
  }else page=key;
  draw();
});
try{
  const config=await (await fetch('/api/config')).json();
  if(!config.url||!config.key||config.key.startsWith('sb_secret'))throw Error();
  window.__ENV__={VITE_SUPABASE_URL:config.url,VITE_SUPABASE_ANON_KEY:config.key};
  await A.initAuthState();
  db=A.getSupabase();
  if(!db)throw Error();
  A.onAuthChange(event=>{if(event==='SIGNED_OUT')setTimeout(()=>go('home'),0)});
  if(location.search||location.hash)history.replaceState(null,'','/');
  draw();
}catch{root.textContent=t('تعذر الاتصال. أعد تحميل الصفحة.','Connection failed. Reload the page.')}
})();
