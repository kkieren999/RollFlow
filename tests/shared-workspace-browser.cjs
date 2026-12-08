// Current role-based navigation and full workspace rendering smoke.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs');
const screenshotDir=process.env.RF_UI_SCREENSHOTS;
if(screenshotDir)fs.mkdirSync(screenshotDir,{recursive:true});
async function capture(page,name){
 if(!screenshotDir)return;
 await page.screenshot({path:path.join(screenshotDir,name.replace(/[^a-zA-Z0-9_-]/g,'-')+'.png'),animations:'disabled',fullPage:false});
}
// Exercise the actual search UI when allocating staff/classes; the original
// assertions below still validate the values and existing scheduling logic.
async function smartChoose(native,value){
 const w=native.locator('..'),input=w.getByRole('combobox');
 const label=await native.locator('option').evaluateAll((os,v)=>os.find(o=>o.value===v)?.label,value);
 assert(label,'Option must be available: '+value);
 await input.fill(value);
 const suggestions=w.getByRole('option');
 if(await suggestions.count()===1)await suggestions.click();
 else{await input.fill(label);await suggestions.filter({hasText:label.split(' · ')[0]}).first().click()}
 assert.equal(await native.inputValue(),value);
}
// All eligible pickers rendered as roles/tabs change must use the same search-first design.
async function assertSearchFirstControls(page,stage){
 const errors=await page.locator('select[data-smart-select]').evaluateAll(xs=>xs.filter(s=>!s.hidden&&!s.multiple&&s.size<=1&&s.options.length>=Number(s.dataset.smartMin||0)).filter(s=>{
  const w=s.closest('.rf-smart-select');return !w||!w.querySelector('.rf-smart-search-icon circle')||!w.querySelector('.rf-smart-toggle svg')||w.querySelector('.rf-smart-toggle').textContent.trim()!=='';
 }).map(s=>s.name||s.id||s.dataset.smartSelect));
 assert.deepEqual(errors,[],stage+' search-first controls');
}
const users=['admin','principal','deputy','hod','ylc','business','office','teacher','swilliams','learning','aide','relief','guidance'];
const schoolDay='2026-12-01';
const counts={admin:18,principal:13,deputy:13,hod:11,ylc:11,business:6,office:6,teacher:8,swilliams:8,learning:8,aide:7,relief:2,guidance:4};
async function run(){
 const {server,url}=await startPublicServer();
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  // An existing browser has the earlier demo data and may have an expired, untouched training account.
  {
   const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
   await page.clock.setFixedTime(new Date('2026-12-08T11:10:00+10:00'));
   await context.addInitScript(()=>{
    const recordsKey='rollflow_unified_records_v1';
    if(localStorage.getItem(recordsKey))return;
    localStorage.setItem('rollflow_unified_accounts_v1',JSON.stringify({relief:{roles:['relief'],disabled:[],expires:'2026-12-01',faculty:'Mathematics',year:'8'}}));
    localStorage.setItem('rollflow_unified_seed_version','3');
    localStorage.setItem(recordsKey,JSON.stringify([{id:'s3',owner:'relief',date:'2026-12-01',module:'supervision',status:'Allocated',title:'Previous shift duty',time:'13:00'}]));
   });
   const login=async()=>{
    const identity=page.locator('[data-demo-fill=relief]');
    if(await identity.isVisible()){
     await identity.click();
     await page.locator('#demo-login-form button[type=submit]').click();
    }
   };
   await page.goto(url);
   await login();
   const main=page.locator('main');
   assert.match(await main.innerText(),/ENG071A/);
   assert.match(await main.innerText(),/Lunch duty[\s\S]*Courtyard/);
   assert.doesNotMatch(await main.innerText(),/Previous shift duty/);
   await main.getByRole('button',{name:'Open roll',exact:true}).click();
   assert(await main.getByRole('heading',{name:'Take Attendance',exact:true}).isVisible());
   assert(await main.locator('[data-rf-teaching-cycle]').count()>0);
   await page.reload();
   await login();
   assert.equal(await main.locator('[data-timetable-class]').count(),1);
   assert.equal(await main.locator('[data-rf-duty]').count(),1);
   const rows=await page.evaluate(()=>JSON.parse(localStorage.getItem('rollflow_unified_records_v1')));
   assert(rows.some(row=>row.id==='s3'&&row.title==='Previous shift duty'));
   assert.equal(rows.filter(row=>row.date==='2026-12-08'&&row.owner==='relief').length,2);
   await context.close();
   console.log('PASS: Taylor’s dated demo shift appears once for a previously initialized browser');
  }
  for(const id of users){
   const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   let stage='login';try{
   await page.clock.setFixedTime(new Date(schoolDay+'T11:20:00+10:00'));
   await context.addInitScript(({relief,today})=>{
    if(relief)return;
    if(localStorage.getItem('rollflow_calendar_v1')===null){
     localStorage.setItem('rollflow_calendar_v1',JSON.stringify([
      {id:'qa-operational',title:'QA pupil-free day',date:today,end:today,category:'Pupil-free day',impact:'non-teaching'},
      {id:'qa-general',title:'QA community celebration',date:today,category:'School event'}
     ]));
    }
   },{relief:id==='relief',today:schoolDay});
   if(id==='relief')await context.addInitScript(()=>localStorage.setItem('rollflow_sidebar_collapsed_v1_relief','true'));
   await page.goto(url);
   assert.match(await page.locator('.demo-auth-footer').innerText(),/Do not enter real school credentials or records/);
   await page.locator('#demo-username').fill(id);await page.locator('#demo-password').fill(id);await page.locator('#demo-login-form button[type="submit"]').click();
   await page.locator('.rf-compact-account summary').waitFor();
   assert.equal(await page.locator('.rf-training-notice').count(),0,'Persistent banner removed');
   assert.equal(await page.locator('.nav-primary button').count(),counts[id],id+' compact menu count');
   const moduleIds=await page.locator('.nav-primary button').evaluateAll(bs=>bs.map(b=>b.dataset.rfModule));
   assert.equal(new Set(moduleIds).size,moduleIds.length,id+' one destination per canonical workspace');
   assert(moduleIds.every(Boolean),id+' all destinations use the canonical registry');
   if(id==='office'){
    assert.deepEqual([...moduleIds].sort(),[
     'attendance','master-timetable','reports-analytics','student-management','student-movements','student-support'
    ]);
    const attendance=page.locator('.nav-primary [data-rf-module=attendance]');
    assert.equal(await attendance.getAttribute('aria-current'),'page');
    await page.locator('.nav-primary [data-rf-module=reports-analytics]').click();
    const reports=page.locator('[data-service-kind=reports]');
    await reports.getByRole('tab',{name:'Class attendance',exact:true}).waitFor();
    assert.equal(await reports.locator('[data-service-tab=workforce],[data-service-tab=support],[data-service-tab=activity]').count(),0);
    await page.locator('.brand-home').click();
    assert.equal(await attendance.getAttribute('aria-current'),'page');
   }
   if(id==='aide'){
    const navIcon=module=>page.locator('.nav-primary [data-rf-module="'+module+'"] .nav-icon svg');
    for(const module of ['student-management','student-support']){
     const person=navIcon(module).locator('circle[cx="9"][cy="7"]');
     assert.equal(await person.count(),1,module+' uses the shared people icon');
    }
    assert.equal(await navIcon('class-management').locator('path[d="M9 4.5V3h6v1.5M9 15l2 2 4-4"]').count(),1,'Class Finder uses the shared class icon');
   }
   if(['teacher','swilliams','learning','aide','relief'].includes(id))assert(!moduleIds.includes('master-timetable'),id+' has no Master Timetable');
   if(['teacher','swilliams','aide'].includes(id)){
    assert(!moduleIds.includes('dashboard'),id+' dashboard hidden');
    assert.equal(await page.locator('.nav-primary [data-rf-module=daily-schedule]').getAttribute('aria-current'),'page',id+' starts in Daily Schedule');
   }
   if(id==='admin'){
    for(const module of ['master-timetable','class-management','timetable-management','account-management','roles-permissions'])
     assert.equal(await page.locator('.nav-primary [data-rf-module="'+module+'"]').count(),1,'Independent '+module+' destination');
    assert.equal(await page.locator('.nav-primary [data-admin-page="classes"]').innerText(),'Class Finder');
   }
   if(['business','guidance','aide','relief'].includes(id))
    assert.equal(await page.locator('.nav-primary [data-rf-module="account-management"]').count(),0,id+' restricted administration hidden');

   const classroom=['principal','deputy','hod','ylc','teacher','swilliams','learning','aide'].includes(id);
   if(classroom) assert.equal(await page.locator('.nav-primary [data-nav="classroom-management"],.nav-primary [data-rfu-page="classroom-management"]').count(),1,id+' current classroom route');
   assert.equal(await page.locator('.nav-primary [data-nav="school-calendar"],.nav-primary [data-rfu-page="calendar"],.rf-compact-tabs [data-nav="school-calendar"],.rf-compact-tabs [data-rfu-page="calendar"]').count(),0,id+' calendar route removed');
   assert.equal(await page.locator('.nav-primary [data-rfu-page="supervision"],.rf-compact-tabs [data-rfu-page="supervision"]').count(),0,id+' supervision route removed');
   const teacher=['teacher','swilliams'].includes(id),attr=id==='admin'?'data-admin-page':teacher?'data-nav':'data-rfu-page';
   await capture(page,id+'-desktop-landing');
   for(const label of ['My Profile','My Preferences','Help & Support']){
    stage=label;
    await page.locator('.rf-compact-account summary').click();
    await page.locator('.rf-compact-account-panel').getByRole('button',{name:label,exact:true}).click();
    assert.equal(await page.locator('.page-bar h1').innerText(),label,id+' '+label);
    if(!teacher)assert(await page.locator('.rf-personal-main').isVisible(),id+' personal full page');
    await capture(page,id+'-desktop-'+label);
   }
   // Exercise handlers with canonical targets, including a forged restricted
   // destination. Rendering a hidden button must not confer account access.
   const canonicalAttr=teacher?'data-nav':id==='admin'?'data-admin-page':'data-rfu-page';
   const injectTarget=async target=>{
    await page.evaluate(({attr,target})=>{
     const button=document.createElement('button');button.setAttribute(attr,target);button.textContent='Route check';
     document.querySelector('#app').append(button);button.click();button.remove();
    },{attr:canonicalAttr,target});
   };
   if(id==='admin'||teacher){
    await injectTarget('student-management');
    assert.equal(await page.locator('.nav-primary [data-rf-module="student-management"]').getAttribute('aria-current'),'page',id+' canonical student route');
   }
   if(id==='relief'){
    stage='relief shift scope';
    const date=schoolDay,recordsKey='rollflow_unified_records_v1';
    const main=page.locator('.content-shell>main');
    const schedule=page.locator('.nav-primary [data-rfu-page="schedule"]');
    assert.deepEqual(await page.locator('.nav-primary button').allTextContents(),['Daily Schedule','Staff Updates']);
    await page.evaluate(({date,recordsKey})=>{
     const rows=JSON.parse(localStorage.getItem(recordsKey));
     const duty=(id,owner,day,status)=>({id,title:id,module:'supervision',owner,date:day,status,time:'10:30'});
     rows.push(duty('Another teacher duty','teacher',date,'Allocated'),duty('Previous shift duty','relief','2026-11-24','Allocated'),duty('Cancelled duty','relief',date,'Cancelled'));
     localStorage.setItem(recordsKey,JSON.stringify(rows));
     const message=(id,audience,start,end)=>({id,title:id,body:'Fictional test notice',start,end,audience,at:date+'T00:00:00Z',withdrawnAt:null,acknowledgements:[]});
     localStorage.setItem('rollflow_operations_notices_v1',JSON.stringify([
      message('Current relief notice',['relief'],date,date),
      message('Current school notice',[],date,date),
      message('Other staff notice',['teacher'],date,date),
      message('Expired relief notice',['relief'],'2026-11-24','2026-11-24')
     ]));
    },{date,recordsKey});
    await schedule.click();
    assert.equal(await page.locator('.page-bar h1').innerText(),'Daily Schedule');
    assert.equal(await main.locator('[data-rf-duty]').count(),1,'only the assigned active duty');
    assert.equal(await main.locator('[data-timetable-class]').count(),1,'only the assigned lesson');
    assert.equal(await main.locator('input[type=date],[data-daily-roll-picker],[data-rf-unified-view]').count(),0);
    const assignment=JSON.parse(await main.locator('[data-rf-teaching-roll]').getAttribute('data-rf-teaching-roll'));
    for(const route of ['dashboard','attendance','attendance-overview','student-management','class-management','classroom-management','master-timetable']){
     await injectTarget(route);
     assert.equal(await page.locator('.page-bar h1').innerText(),'Daily Schedule');
    }
    await page.evaluate(([code,date,period])=>{
     const room=(id,changeCode,changeDate,changePeriod)=>({id,code:changeCode,date:changeDate,period:changePeriod,previous:'B12',room:'C04',status:'Active',at:date+'T01:00:00Z',readBy:[],recipients:['relief']});
     localStorage.setItem('rollflow_room_changes_v1',JSON.stringify([
      room('shift-room',code,date,period),room('other-room','OTHER',date,period),room('past-room',code,'2026-11-24',period)
     ]));
    },assignment);
    await schedule.click();
    const updates=main.getByRole('complementary',{name:'Staff updates'});
    assert.match(await updates.innerText(),new RegExp(assignment[0]+' moved to C04'));
    assert.doesNotMatch(await updates.innerText(),/OTHER moved|Other staff notice|Expired relief notice/);
    await updates.getByRole('button',{name:'Mark '+assignment[0]+' moved to C04 as read',exact:true}).click();
    assert.doesNotMatch(await updates.innerText(),/moved to C04/);
    await updates.getByRole('button',{name:'Mark Current relief notice as read',exact:true}).click();
    assert.doesNotMatch(await updates.innerText(),/Current relief notice/);
    await page.locator('.nav-primary [data-rfu-page="alerts"]').click();
    assert.match(await main.innerText(),/Acknowledged[\s\S]*Current relief notice/);
    assert.match(await main.innerText(),/Current school notice/);
    assert.doesNotMatch(await main.innerText(),/Other staff notice|Expired relief notice/);
    await schedule.click();
    assert.equal(await page.locator('.page-bar h1').innerText(),'Daily Schedule');
    assert.equal(await main.locator('.rf-service-workspace').count(),0);
    const tryRoll=async args=>page.evaluate(value=>{
     const button=document.createElement('button');
     button.dataset.rfTeachingRoll=JSON.stringify(value);
     document.querySelector('main').append(button);button.click();button.remove();
    },args);
    for(const args of [[assignment[0],date,'1'],[assignment[0],'2026-11-24',assignment[2]],['OTHER',date,assignment[2]]]){
     await tryRoll(args);
     assert.equal(await main.locator('[data-schedule-photo-roll]').count(),0);
    }
    await main.locator('[data-rf-teaching-roll]').click();
    await main.getByRole('heading',{name:'Take Attendance',exact:true}).waitFor();
    for(const student of await main.locator('[data-rf-teaching-cycle]').all())await student.click();
    await main.locator('[name=certified]').check();
    await main.getByRole('button',{name:'Submit roll',exact:true}).click();
    await page.waitForFunction(args=>{
     const key=args[1]+'|'+args[0]+'|'+args[2];
     return JSON.parse(localStorage.getItem('rollflow_teaching_rolls_v1')||'{}').submitted?.[key]?.actor==='relief';
    },assignment);
    await page.getByText('Returning to Daily Schedule…',{exact:true}).waitFor();
    await main.getByRole('button',{name:'View submitted roll',exact:true}).click();
    assert.equal(await main.locator('[data-rf-edit-past-roll]').count(),0,'submitted relief rolls are read-only');
    assert.equal(await main.locator('[data-rf-teaching-cycle]:not(:disabled)').count(),0);
    await main.getByRole('button',{name:'Back to Daily Schedule',exact:true}).click();
    await page.evaluate(({recordsKey,date})=>{
     const rows=JSON.parse(localStorage.getItem(recordsKey));
     localStorage.setItem(recordsKey,JSON.stringify(rows.map(r=>r.date===date&&r.owner==='relief'?{...r,status:'Cancelled'}:r)));
    },{recordsKey,date});
    await schedule.click();
    assert.match(await main.innerText(),/No assigned lessons or duties for this shift/);
    await tryRoll(assignment);
    assert.equal(await main.locator('[data-schedule-photo-roll]').count(),0);
    assert.match(await main.innerText(),/No assigned lessons or duties for this shift/);
   }
   if(id==='business'){
    await injectTarget('relief-workforce');
    assert.equal(await page.locator('.nav-primary [data-rf-module="relief-workforce"]').getAttribute('aria-current'),'page');
    const before=await page.locator('.content-shell>main').innerText();
    await injectTarget('account-management');
    assert.equal(await page.locator('.content-shell>main').innerText(),before,'Restricted direct target rejected');
   }
   if(!teacher){
    const routes=await page.locator('.nav-primary button').evaluateAll((bs,a)=>bs.map(b=>b.getAttribute(a)).filter(Boolean),attr);
    for(const route of routes){
     stage='desktop '+route;
     const trigger=page.locator('.nav-primary ['+attr+'="'+route+'"]');
     await trigger.click();
     if(await trigger.getAttribute('aria-haspopup')==='dialog'){
      const dialog=page.getByRole('dialog',{name:'Classroom Management'});
      await dialog.getByRole('searchbox').waitFor();
      await capture(page,id+'-desktop-'+route);
      await dialog.getByRole('button',{name:'Close',exact:true}).click();
      continue;
     }
     assert((await page.locator('.content-shell>main').innerText()).trim().length>0,id+' '+route);
     await assertSearchFirstControls(page,id+' '+route);
     await capture(page,id+'-desktop-'+route);
     const tabs=await page.locator('.rf-compact-tabs button').evaluateAll((bs,a)=>bs.map(b=>b.getAttribute(a)).filter(Boolean),attr);
     for(const tab of tabs){
      await page.locator('.rf-compact-tabs ['+attr+'="'+tab+'"]').click();
      assert((await page.locator('.content-shell>main').innerText()).trim().length>0,id+' '+tab);
      await assertSearchFirstControls(page,id+' '+tab);
      await capture(page,id+'-desktop-'+tab);
     }
    }
   }

   if(id==='admin'||['principal','deputy','business'].includes(id)){
    const attr=id==='admin'?'data-admin-page':'data-rfu-page',route=id==='admin'?'timetable':'master';
    await page.locator('.nav-primary ['+attr+'="'+route+'"]').click();
    assert.equal(await page.locator('.rf-scheduling-manage:not(.rf-morning-cover):not(.rf-duty-management)').count(),1,id+' authorised exception manager');
    assert(!await page.locator('.content-shell>main').innerText().then(t=>t.includes('QA community celebration')),id+' general events hidden');
   }else if(!teacher&&id!=='relief'){
    const route=await page.locator('.nav-primary [data-rfu-page="schedule"]').count()?'schedule':await page.locator('.nav-primary [data-rfu-page="master"]').count()?'master':'dashboard';
    await page.locator('.nav-primary [data-rfu-page="'+route+'"]').click();
    assert.equal(await page.locator('.rf-scheduling-manage').count(),0,id+' read-only exception access');
    assert.match(await page.locator('.rf-scheduling-notices').innerText(),/QA pupil-free day/);
    assert(!await page.locator('.rf-scheduling-notices').innerText().then(t=>t.includes('QA community celebration')));
   }
   if(teacher){
    await page.locator('.nav-primary [data-nav="timetable"]').click();
    assert.equal(await page.locator('.rf-compact-tabs').count(),0,id+' daily schedule has no redundant tabs');
    if(id==='teacher'){
     await page.locator('[data-date]').fill('2026-11-25');
     assert.equal(await page.locator('[data-timetable-class]').count(),5,'Alex Wednesday has home group and four classes');
     assert(await page.locator('[data-rf-duty]').count()>0,'Alex Wednesday library duty');
     const heights=await page.locator('.day-lessons .rf-timetable-card').evaluateAll(xs=>xs.map(x=>x.getBoundingClientRect().height));
     assert(heights.every(h=>h<160),'Daily cards should not stretch: '+heights.join(','));
     await page.locator('[data-timetable-view="week"]').click();
     const order=await page.locator('.rf-week-grid .timetable-day').first().locator('.rf-week-slot').evaluateAll(xs=>xs.map(x=>x.dataset.rfPeriod));
     assert(order.indexOf('2')<order.indexOf('duty:11:25')&&order.indexOf('duty:11:25')<order.indexOf('3'),'Duty at 11:25 between Period 2 and 3');
     assert(order.indexOf('3')<order.indexOf('duty:12:45')&&order.indexOf('duty:12:45')<order.indexOf('4'),'Duty at 12:45 between Period 3 and 4');
     for(const width of [1440,1366,1100,1024,820,600,390]){
      await page.setViewportSize({width,height:900});
      await page.locator('.rf-week-grid').evaluate(el=>{el.closest('.rf-week-scroll').scrollTo(0,0)});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const geometry=await page.locator('.rf-week-grid').evaluate(grid=>{
       const box=x=>{const r=x.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
       const heads=[...grid.querySelectorAll('.day-panel-heading')],days=[...grid.querySelectorAll('.timetable-day')];
       const headerRects=heads.map(box),slots=days.map(d=>[...d.querySelectorAll('.rf-week-slot')].map(box));
       const luminance=color=>{
        const rgb=color.match(/[\d.]+/g)?.slice(0,3).map(Number);
        if(!rgb||rgb.length!==3)return NaN;
        const linear=rgb.map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4});
        return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];
       };
       const visibleNames=heads.map(h=>[...h.querySelectorAll('button strong')].filter(el=>getComputedStyle(el).display!=='none'));
       const workspace=grid.closest('.rf-timetable-workspace'),compact=parseFloat(getComputedStyle(workspace).width)<=999;
       const readable=heads.every((h,i)=>{
        const bg=getComputedStyle(h),name=visibleNames[i][0],date=h.querySelector('button small');
        if(visibleNames[i].length!==1)return false;
        return [name,date].every(el=>{
         const fg=getComputedStyle(el),r=box(el),l1=luminance(bg.backgroundColor),l2=luminance(fg.color);
         return fg.visibility==='visible'&&Number(fg.opacity)>0&&r.w>0&&r.h>0&&r.t>=box(h).t-1&&r.b<=box(h).b+1&&r.l>=box(h).l-1&&r.r<=box(h).r+1&&(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)>=4.5;
        });
       });
       const timeHead=box(grid.querySelector('.rf-week-label-head')),timeRects=[...grid.querySelectorAll('.rf-week-label')].map(box);
       const timeOverlap=headerRects.some(h=>h.l<timeHead.r-2)||slots.some(rows=>rows.some((r,j)=>r.l<timeRects[j].r-2||Math.abs(r.t-timeRects[j].t)>2||Math.abs(r.b-timeRects[j].b)>2));
       const cardOverflow=[...grid.querySelectorAll('.rf-week-slot .rf-timetable-card')].some(el=>{const r=box(el),parent=box(el.closest('.rf-week-slot'));return r.l<parent.l-2||r.r>parent.r+2||r.t<parent.t-2||r.b>parent.b+2});
       const overlap=slots.some((rows,i)=>rows.some((r,j)=>r.l<headerRects[i].l-2||r.r>headerRects[i].r+2||j>0&&r.t<rows[j-1].b-2));
       const scroll=grid.closest('.rf-week-scroll'),scrollBox=box(scroll);
       scroll.scrollLeft=scroll.scrollWidth;scroll.scrollTop=80;
       const last=box(heads.at(-1)),first=box(heads[0]);
       const stickyTime=box(grid.querySelector('.rf-week-label-head'));
       const timeTop=document.elementFromPoint(stickyTime.l+stickyTime.w/2,stickyTime.t+stickyTime.h/2);
       const stickyTimeVisible=!!timeTop?.closest('.rf-week-label-head');
       return {overlap,timeOverlap,cardOverflow,stickyTimeVisible,readable,compact,labels:visibleNames.map(names=>names[0]?.textContent),fullNames:heads.map(h=>h.querySelector('button').getAttribute('aria-label')),headerY:headerRects.map(r=>r.t),scrollWidth:scroll.scrollWidth,clientWidth:scroll.clientWidth,scrollBox,last,first};
      });
      assert.deepEqual(geometry.labels,geometry.compact?['Mon','Tue','Wed','Thu','Fri']:['Monday','Tuesday','Wednesday','Thursday','Friday']);
      assert(geometry.fullNames.every((label,i)=>label.includes(['Monday','Tuesday','Wednesday','Thursday','Friday'][i])),'Full accessible weekday names remain available '+width);
      if(width===1440)assert(!geometry.compact,'Desktop uses full weekday names');
      if(width<=820)assert(geometry.compact,'Narrow schedules use abbreviated weekdays');
      assert(geometry.readable,'Weekday names and dates must be visible with at least 4.5:1 contrast '+width);
      assert(geometry.headerY.every(y=>Math.abs(y-geometry.headerY[0])<2),'Weekday header alignment '+width);
      assert(!geometry.overlap,'Overlapping grid cells '+width);
      assert(!geometry.timeOverlap,'Time labels must occupy a separate aligned column '+width);
      assert(!geometry.cardOverflow,'Lesson cards must remain inside their own grid cells '+width);
      assert(geometry.stickyTimeVisible,'Time heading must stay visible during scrolling '+width);
      assert(geometry.last.r<=geometry.scrollBox.r+3,'Friday reachable by scrolling '+width);
      assert(geometry.last.t>=geometry.scrollBox.t-3,'Header stays visible when scrolling '+width);
      await capture(page,'teacher-semester2-week-'+width);
     }
     await page.setViewportSize({width:1440,height:1000});
     await page.locator('[data-timetable-view="day"]').click();
     for(const date of ['2026-07-13','2026-08-03','2026-09-14','2026-10-06','2026-11-25']){
      await page.locator('[data-date]').fill(date);
      assert(await page.locator('[data-timetable-class]').count()>=4,'Alex full school day '+date);
     }
     await page.locator('[data-date]').fill('2026-12-09');
     assert(await page.locator('[data-timetable-class="MAT072D"]').count()>0,'Year 7 continues in December');
     await page.locator('[data-date]').fill('2026-09-23');
     assert.equal(await page.locator('[data-timetable-class]').count(),0,'School holidays have no classes');
    }else{
     assert(await page.locator('[data-rf-duty]').count()>0,id+' allocated supervision in daily schedule');
    }
    await page.locator('.nav-primary [data-nav="finder"]').click();
    assert.equal(await page.locator('.rf-compact-tabs').count(),0,id+' standalone Class Finder');
    assert.equal(await page.locator('[data-nav="seating-plans"],[data-nav="class-lists"]').count(),0,id+' retired tabs absent');
    const code=id==='swilliams'?'ENG071A':'MAF102A';
    await page.locator('#finderQuery').fill(code);
    const card=page.locator('[data-rfw-class="'+code+'"][data-my-class="true"]');
    assert.equal(await card.count(),1,id+' assigned class ownership');
    assert.match(await card.locator('..').locator('..').innerText(),/My class/);
    await page.locator('#finderQuery').fill('');
    await page.locator('#finderQuery').fill(id==='swilliams'?'English':'Mathematics');
    assert(await page.locator('[data-rfw-class]').count()>0,id+' subject search');
   }
   // Representative full-page geometry and light/dark checks on each account.
   for(const size of [{width:1366,height:768},{width:1024,height:768},{width:820,height:1180},{width:390,height:844}]){
    stage='responsive '+size.width+'x'+size.height;
    await page.setViewportSize(size);
    const nav=page.getByRole('navigation',{name:'School workspace'});
    if(size.width>1100)assert(await page.locator('.rf-sidebar-toggle').isVisible(),id+' uses the shared desktop sidebar');
    if(size.width<=1100){
     assert.equal(await nav.isVisible(),false,id+' keeps workspace tabs out of the mobile header');
     assert.equal(await page.locator('.content-shell > .rf-compact-tabs').count(),0,id+' keeps workspace section links out of the mobile header');
     const controls=await page.locator('.permanent-sidebar .brand').boundingBox();
     assert(controls&&controls.width<size.width,id+' uses compact controls instead of a full-width bar');
     await page.locator('[data-rf-portal-menu]').click();
     const menu=page.locator('.rf-portal-menu-open');await menu.waitFor();
     const enabledTabs=nav.locator('.nav-primary button');
     assert.equal(await enabledTabs.count(),counts[id],id+' retains only its permitted tabs in the menu');
     assert(await enabledTabs.first().locator('.nav-text').isVisible());
     const bounds=await menu.evaluate(el=>({right:el.getBoundingClientRect().right,viewport:innerWidth}));
     assert(bounds.right<=bounds.viewport+3,id+' navigation fits '+size.width);
     await capture(page,id+'-'+size.width+'-navigation');
     await page.keyboard.press('Escape');
     assert.equal(await page.locator('.rf-portal-menu-open').count(),0,id+' keyboard closes navigation');
    }
    await page.locator('.rf-compact-account summary').click();
    await capture(page,id+'-'+size.width+'-account-menu');
    await page.locator('.rf-compact-account-panel').getByRole('button',{name:'My Preferences',exact:true}).click();
    const theme=page.locator(teacher?'[data-v2-setting="theme"]':'[data-rf-personal-setting="theme"]');
    for(const value of ['Dark','Light']){
     await theme.selectOption(value);
     assert.equal(await page.locator('body').getAttribute('data-theme'),value);
     const geometry=await page.locator('.content-shell>main').evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,rect:el.getBoundingClientRect().right,viewport:innerWidth}));
     assert(geometry.rect<=geometry.viewport+3,id+' '+size.width+' page outside viewport');
     assert(geometry.scroll-geometry.width<=3,id+' '+size.width+' horizontal overflow: '+JSON.stringify(geometry));
     await capture(page,id+'-'+size.width+'-preferences-'+value);
    }
   }
   if(!teacher&&['learning','aide'].includes(id)){
    await page.setViewportSize({width:1440,height:1000});
    await page.locator('.nav-primary [data-rfu-page="schedule"]').click();
    assert(await page.locator('[data-rf-duty]').count()>0,id+' allocated supervision in daily schedule');
    await page.locator('[data-rf-unified-view="week"]').click();
    const days=await page.locator('.rf-unified-schedule.week>.timetable-day').evaluateAll(nodes=>nodes.map(n=>({x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y})));
    assert.equal(days.length,5,id+' five weekdays');
    assert(days.every(n=>Math.abs(n.y-days[0].y)<2),id+' weekdays must stay in one row');
    await page.setViewportSize({width:390,height:844});
    const scroll=await page.locator('.rf-unified-week-scroll').evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth}));
    assert(scroll.scroll>scroll.client,id+' mobile week has internal horizontal scrolling');
   }
   stage='mobile sign out';
   await page.setViewportSize({width:390,height:844});
   if(id==='relief'){
    await page.setViewportSize({width:320,height:700});
    const tabs=page.locator('.nav-primary button');
    assert.equal(await tabs.count(),2);
    for(const label of ['Daily Schedule','Staff Updates']){
     assert.equal(await page.getByRole('button',{name:label,exact:true}).isVisible(),false);
     await page.getByRole('button',{name:'Open navigation menu',exact:true}).click();
     const tab=page.getByRole('navigation',{name:'School workspace'}).getByRole('button',{name:label,exact:true});
     const bounds=await tab.boundingBox();
     assert(bounds&&bounds.x>=0&&bounds.x+bounds.width<=320,'The '+label+' menu item fits at 320px');
     const route=await tab.getAttribute('data-rfu-page');
     await tab.click();
     assert.equal(await page.locator('.nav-primary [data-rfu-page="'+route+'"]').getAttribute('aria-current'),'page');
     assert.equal(await page.locator('.rf-portal-menu-open').count(),0);
    }
    await page.evaluate(()=>{
     const key='rollflow_unified_accounts_v1',accounts=JSON.parse(localStorage.getItem(key));
     accounts.relief.expires='2026-11-30';
     localStorage.setItem(key,JSON.stringify(accounts));
    });
    await page.getByText('Temporary access expired',{exact:true}).waitFor();
    assert.equal(await tabs.count(),0,'Expired access exposes no workspace destinations');
   }
   await page.locator('.rf-compact-account summary').click();
   await page.locator('.rf-compact-account-panel').getByRole('button',{name:'Sign out',exact:true}).click();
   await page.locator('#demo-login-form').waitFor();
   assert.deepEqual(errors,[],id+' uncaught browser errors');
   console.log('PASS: '+id+' account pages, compact navigation and workspace rendering');
   }catch(error){console.error('Failure on '+id+' at '+stage);await capture(page,id+'-failure').catch(()=>{});throw error}finally{await context.close();}
  }
  // A real allocation through the workforce form must follow the selected recipient,
  // never another user's account, and must not create a separate navigation route.
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
  try{
   async function login(id){await page.goto(url);await page.locator('#demo-username').fill(id);await page.locator('#demo-password').fill(id);await page.locator('#demo-login-form button[type="submit"]').click();await page.locator('.rf-compact-account summary').waitFor()}
   async function logout(){await page.locator('.rf-compact-account summary').click();await page.locator('.rf-compact-account-panel [data-demo-signout]').click();await page.locator('#demo-login-form').waitFor()}
   await page.clock.setFixedTime(new Date('2026-11-24T08:00:00+10:00'));
   await login('business');await page.locator('.nav-primary [data-rfu-page="workforce"]').click();
   await page.locator('.rf-duty-management summary').click();
   await smartChoose(page.locator('#rf-duty-form [name="owner"]'),'teacher');
   await page.locator('#rf-duty-form [name="title"]').fill('QA allocated playground duty');
   await page.locator('#rf-duty-form [name="time"]').fill('08:15');
   await page.locator('#rf-duty-form [name="detail"]').fill('Junior courtyard');
   await page.locator('#rf-duty-form button[type="submit"]').click();
   assert.match(await page.locator('.rf-duty-management').innerText(),/QA allocated playground duty/);
   await logout();await login('teacher');await page.locator('.nav-primary [data-nav="timetable"]').click();
   const originalSpares=await page.locator('.rf-planning-slot').evaluateAll(xs=>xs.map(x=>x.dataset.rfMotion.split('|').at(-1)));
   assert(originalSpares.length>0,'Fixed school date has a spare');
   assert.match(await page.locator('[data-rf-duty]').allInnerTexts().then(x=>x.join(' ')),/QA allocated playground duty/);
   await logout();await login('admin');await page.locator('.nav-primary [data-admin-page="timetable"]').click();
   await page.locator('.rf-morning-cover summary').click();
   const form=page.locator('#rf-morning-cover-form');
   await smartChoose(form.locator('[name="owner"]'),'teacher');
   const periods=await form.locator('[name="period"] option').evaluateAll(xs=>xs.map(x=>x.value).filter(Boolean));
   assert(periods.length>0,'Admin has eligible spare periods on fixed school date');
   assert(periods.every(p=>originalSpares.includes(p)),'Only available spares can be allocated');
   let assigned=null;
   for(const period of periods){
    await form.locator('[name="period"]').selectOption(period);
    const options=await form.locator('[name="classCode"] option').evaluateAll(xs=>xs.map(x=>x.value).filter(Boolean));
    if(options.length){assigned={code:options[0],period};break}
   }
   assert(assigned,'Fixed school date must offer a class requiring supervision');
   await smartChoose(form.locator('[name="classCode"]'),assigned.code);
   await form.locator('button[type="submit"]').click();
   assert.match(await page.locator('.rf-morning-cover').innerText(),new RegExp(assigned.code));
   await logout();await login('teacher');await page.locator('.nav-primary [data-nav="timetable"]').click();
   const card=page.locator('[data-timetable-class="'+assigned.code+'"][data-rf-period="'+assigned.period+'"]');
   assert.equal(await card.count(),1,'Supervision replaces spare in assigned period');
   assert.match(await card.innerText(),/SUPERVISION/);
   const spare=page.locator('.rf-planning-slot[data-rf-motion="2026-11-24|spare|'+assigned.period+'"]');
   assert.equal(await spare.count(),0,'Assigned period no longer displays a spare');
   await page.locator('[data-timetable-view="week"]').click();
   const weekCard=page.locator('.rf-week-slot[data-rf-period="'+assigned.period+'"] [data-timetable-class="'+assigned.code+'"][data-timetable-date="2026-11-24"] .rf-admin-supervision-badge');
   assert.equal(await weekCard.count(),1,'Supervision is in the correct teaching period and date in weekly view');
   await page.locator('[data-timetable-view="day"]').click();
   assert.match(await page.locator('[data-rf-duty]').allInnerTexts().then(x=>x.join(' ')),/QA allocated playground duty/);
   await logout();await login('swilliams');await page.locator('.nav-primary [data-nav="timetable"]').click();
   assert(!await page.locator('[data-rf-duty]').allInnerTexts().then(x=>x.join(' ').includes('QA allocated playground duty')));
   assert.equal(await page.locator('.rf-admin-supervision-badge').count(),0,'Another teacher does not receive the allocation');
   await logout();await login('admin');await page.locator('.nav-primary [data-admin-page="timetable"]').click();
   const morning=page.locator('.rf-morning-cover');
   if(!await morning.locator('summary').evaluate(el=>el.parentElement.open))await morning.locator('summary').click();
   page.once('dialog',dialog=>dialog.accept());
   await morning.locator('[data-rf-morning-cancel]').click();
   await logout();await login('teacher');await page.locator('.nav-primary [data-nav="timetable"]').click();
   assert.equal(await card.count(),0,'Cancelled allocation removed');
   assert.equal(await spare.count(),1,'Cancellation restores the spare');
   console.log('PASS: duty and admin supervision remain separate, only the recipient gets the allocation, and cancellation restores the spare');
  }finally{await context.close()}
 }finally{if(browser)await browser.close();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
