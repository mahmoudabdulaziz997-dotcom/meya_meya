const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge'});
 try{
 for(const role of ['student','teacher','guest']){
 const p=await b.newPage({viewport:{width:375,height:800}});
 const errors=[];
 p.setDefaultTimeout(3500);
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
 const path=new URL(r.request().url()).pathname;
 if(role==='guest'&&path==='/api/config')return r.fulfill({json:{url:'https://example.invalid',key:'sb_publishable_fixture',contact:'team@example.invalid'}});
 if(role==='guest'&&path.endsWith('supabase-js@2'))return r.fulfill({contentType:'application/javascript',body:'window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}}})}'});
 if(path.startsWith('/api'))errors.push(path);
 if(path==='/css/binary.webm')return r.fulfill({path:'css/binary.webm',contentType:'video/webm'});
 if(path==='/')return r.fulfill({path:'index.html',contentType:'text/html'});
 if(['/js/classroom.js','/js/meya-auth.js','/css/classroom.css','/css/mark.svg'].includes(path))return r.fulfill({path:path.slice(1)});
 return r.abort();
 });
 await p.goto('http://localhost/?demo='+role);
 if(role==='guest'){
   await p.getByText('معانا هتقفل').waitFor();
   assert.equal(await p.locator('a[href^="mailto:team"]').count(),1);
   await p.click('[data-go=login]');
   await p.locator('input[type=password]').first().waitFor();
   await p.reload();
   await p.click('[data-go=regS]');
   await p.locator('input[type=email]').first().waitFor();
   assert.deepEqual(errors,[]);
   await p.close();continue;
 }
 await p.locator('.unit').waitFor();
 assert.equal(await p.locator('.stamped>span').count(),role==='student'?1:0);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.locator('video').evaluate(v=>v.play());
 for(const tab of [1,2,4,6,5]){
 await p.click('[data-go=tab'+tab+']');
 await p.waitForTimeout(80);
 if(tab===1){
   if(role==='student')await p.click('[data-task=a] summary');
   assert.ok((await p.innerText('[data-task=a]')).includes('13'));
 }
 if(tab===4)assert.equal(await p.locator('[data-action=reply]').count(),1);
 assert.ok(await p.locator('.demo-note').count(),await p.innerText('body'));
 }
 await p.click('[data-go=lang]');
 assert.equal(await p.getAttribute('html','dir'),'ltr');
 assert.deepEqual(errors,[]);
 await p.close();
 }
 console.log('Demo PASS');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
