// Run with playwright-core and Edge. No live accounts or network requests.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:375,height:810}});
 await page.route('**/*',r=>r.fulfill({json:{url:'https://example.org',key:'sb_publishable_test'}}));
 await page.route('http://localhost/',r=>r.fulfill({contentType:'text/html',body:'<html></html>'}));
 await page.goto('http://localhost/');
 page.on('pageerror',e=>console.error(e.message));
 await page.setContent('<html><body><div id="root"></div></body></html>');
 await page.evaluate(()=>{
   window.calls=[];
   window.records={
    profiles:{id:'u',full_name:'Test',role:'teacher'},courses:[{id:'c',title:'ICT'}],
    teacher_brand:[],subjects:[], lessons:[], exams:[], grades:[], marking_guides:[], review_drafts:[],
    assignments:[{id:'a',title:'Task',max_score:10}],
    video_coverage:[],homework_opens:[],submissions:[{assignment_id:'a',id:'w',answer_text:'42'}]
   };
   const db={auth:{getSession:async()=>({data:{session:{user:{id:'u'}}}})},
    rpc:async()=>({data:[{student:'u',label:'Student'}]}),
    from:table=>{
      const write=data=>{window.calls.push([table,data]);return q};
      const q={data:records[table],select:()=>q,single:()=>q,order:()=>q,in:()=>q,eq:()=>q,
        upsert:write,insert:write,update:write};
      return q;
    }};
   window.MeyaAuth={setupAuthEventHandlers(){},isAuthModulePage:()=>false,isAuthenticated:()=>true,
     getSupabase:()=>db,onAuthChange(){},initAuthState(){}};
 });
 await page.addStyleTag({path:'css/classroom.css'});
 await page.addScriptTag({path:'js/classroom.js'});
 page.setDefaultTimeout(3000);
 await page.locator('[data-go=tab7]').click();
 await page.selectOption('#reportFilter','missing');
 assert.equal(await page.locator('#report tbody tr:visible').count(),1);
 await page.selectOption('#reportFilter','video');
 assert.equal(await page.locator('#report tbody tr:visible').count(),0);
 await page.locator('[data-go=tab1]').click();
 await page.locator('.guide summary').click();
 await page.fill('[name=solution]','42');
 await page.click('[data-action=guide] button');
 await page.fill('.review [name=score]','0');
 await page.fill('.review [name=feedback]','Check');
 await page.click('[value=draft]');
 await page.fill('.review [name=score]','8');
 await page.fill('.review [name=feedback]','Good');
 await page.click('[value=publish]');
 await page.evaluate(async()=>{records.profiles.role='student';await window._draw()});
 assert.equal(await page.locator('.guide,.review').count(),0);
 await page.click('[data-task] summary');
 await page.fill('[name=answer_text]','My answer');
 await page.click('[data-action=submit] button');
 const writes=await page.evaluate(()=>window.calls);
 assert.deepEqual(writes.map(x=>x[0]),['marking_guides','review_drafts','submissions','homework_opens','submissions']);
 assert.equal(writes[1][1].score,0);
 assert.equal(writes[2][1].score,8);
 assert.equal(writes[4][1].answer_text,'My answer');
 console.log('Review UI PASS');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
