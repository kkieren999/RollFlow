const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs'),{fixture,KEY,DAY,NOW}=require('./admin-dashboard.cjs'),M=require('../school-sandbox.js');
(async()=>{
 const {server,url}=await startPublicServer();let browser,page,stage='launch';const errors=[],dir=process.env.RF_PHASE4_SCREENSHOTS;
 const watch=p=>{page=p;p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))},tab=(p,k,t)=>p.locator('[data-service-kind='+k+'] [data-service-tab='+t+']');
 const capture=async(p,name)=>{if(!dir)return;fs.mkdirSync(dir,{recursive:true});const panel=p.locator('[data-service-results]:visible').first();if(await panel.count())await panel.scrollIntoViewIfNeeded();await p.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'})};
 const fit=async(p,name)=>{const d=await p.evaluate(()=>({v:innerWidth,w:document.documentElement.scrollWidth}));assert(d.w<=d.v+2,name+' overflow '+JSON.stringify(d))};
 const start=async(m,view='rehearsal')=>{const c=await browser.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();watch(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view='+view);await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:M.encodeSchool(m)});await p.reload();return {c,p}};
 const login=async(p,id)=>{await p.locator('#login select').selectOption(id);await p.locator('#login button:not([type=button])').click();await p.locator('#school-account').waitFor()};
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 stage='imported notice publication';let m=fixture(),{c,p}=await start(m,'alerts');await tab(p,'alerts','workflows').click();await p.locator('#rf-operations-notice [name=title]').fill('Fictional recipient-only briefing');await p.locator('#rf-operations-notice [name=body]').fill('Fictional targeted notice body');await p.locator('#rf-operations-notice [name=audience]').selectOption(['DEMO-T001']);await p.locator('#rf-operations-notice button').click();assert.match(await p.locator('#notice').innerText(),/notice published/);await tab(p,'alerts','notices').click();assert.match(await p.locator('[data-service-results]').innerText(),/recipient-only/);m=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);await c.close();
 stage='imported teacher schedule and acknowledgement';({c,p}=await start(m));await login(p,'DEMO-T001');assert.equal(await p.locator('[data-staff-page=dashboard]').count(),0);assert(await p.locator('[data-rfw-kind=timetable]').count());assert.match(await p.getByRole('complementary',{name:'Staff updates'}).innerText(),/recipient-only/);await p.getByRole('button',{name:'View all updates'}).click();await tab(p,'alerts','notices').click();assert.match(await p.locator('[data-service-results]').innerText(),/recipient-only/);await p.locator('[data-staff-update]').first().click();await p.locator('[data-service-action=ack-notice]').click();assert.equal(await p.locator('[data-staff-update-dialog][open]').count(),0);assert.match(await p.locator('[data-service-results]').innerText(),/Acknowledged/);await p.reload();await login(p,'DEMO-T001');await p.locator('[data-staff-page=alerts]').click();await tab(p,'alerts','notices').click();assert.match(await p.locator('[data-service-results]').innerText(),/Acknowledged/);await p.locator('[data-staff-page=workforce]').click();assert.equal(await tab(p,'workforce','availability').count(),0);await tab(p,'workforce','allocations').click();await capture(p,'imported-own-allocations');await c.close();
 stage='imported nonrecipient';({c,p}=await start(m));await login(p,'DEMO-T002');assert.doesNotMatch(await p.getByRole('complementary',{name:'Staff updates'}).innerText(),/recipient-only/);await p.locator('[data-staff-page=alerts]').click();await tab(p,'alerts','notices').click();assert(!/recipient-only/.test(await p.locator('[data-service-results]').innerText()));await c.close();
 for(const [role,scope]of [['principal',''],['deputy',''],['hod','English'],['ylc','7'],['business',''],['office','']]){
  stage='imported '+role;let school=M.schoolSetLeadership(m,'DEMO-T003',role,scope,new Date(NOW));({c,p}=await start(school));await login(p,'DEMO-T003');await tab(p,'dashboard','queue').click();assert(!/Fictional confidential note/.test(await p.locator('#app').innerText()));
  const reports=p.locator('[data-leader-page=reports]');if(role==='office')assert.equal(await reports.count(),0);else{
   await reports.click();const view=role==='business'?'workforce':'attendance';await tab(p,'reports',view).click();const result=p.locator('[data-service-results]');assert(!/Fictional confidential note/.test(await result.innerText()));if(role==='business')assert.equal(await tab(p,'reports','students').count(),0);
   const download=p.waitForEvent('download');await p.locator('[data-service-download]').click();const file=await download;assert.equal(file.suggestedFilename(),'rollflow-scoped-report.csv');
   if(['ylc','business'].includes(role))for(const width of [1440,820,390])for(const dark of [false,true]){await p.setViewportSize({width,height:1000});await p.evaluate(d=>document.documentElement.dataset.theme=d?'dark':'light',dark);await fit(p,role+width);await capture(p,'imported-'+role+'-'+width+'-'+(dark?'dark':'light'))}
  }await c.close();
 }
 stage='delegated operations';let school=M.schoolSetDelegation(fixture(),null,{staffId:'DEMO-T003',role:'hod',scope:'English',start:DAY,end:DAY,grants:['workforce.cover']},new Date(NOW));({c,p}=await start(school));await login(p,'DEMO-T003');await p.locator('[data-act=enter-delegated]').click();await p.locator('[data-school-p2-page=reports]').click();await tab(p,'reports','attendance').click();assert(!/DEMO-MAT8/.test(await p.locator('[data-service-results]').innerText()));await p.locator('[data-school-p2-page=alerts]').click();await tab(p,'alerts','action').click();await p.locator('[data-staff-update]').first().click();const ack=p.locator('[data-service-action=ack-alert]');assert(await ack.count());await ack.first().click();assert.match(await p.locator('[data-service-results]').innerText(),/Acknowledged/);await p.locator('[data-school-p2-page=workforce]').click();await tab(p,'workforce','allocations').click();await c.close();
 for(const id of ['admin','principal','deputy','hod','ylc','business','office','teacher','swilliams','learning','aide','relief','guidance']){
  stage='training operations '+id;c=await browser.newContext({viewport:{width:1440,height:1000}});p=await c.newPage();watch(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url);await p.locator('#demo-username').fill(id);await p.locator('#demo-password').fill(id);await p.locator('#demo-login-form button[type=submit]').click();
  for(const [module,kind,view]of [['dashboard','dashboard','queue'],['alerts-notices','alerts','notices'],['relief-workforce','workforce','allocations'],['reports-analytics','reports',id==='business'?'workforce':'attendance']]){
   if(id==='guidance'&&kind==='dashboard'){
    await p.evaluate(({day,now})=>{
     const records=JSON.parse(localStorage.getItem('rollflow_unified_records_v1')||'[]');
     const record=records.find(row=>row.module==='referrals'&&row.owner==='guidance');
     if(!record?.studentId)throw Error('Missing seeded guidance referral');
     const request={student:record.studentId,type:'Guidance inbox request',typeId:'guidance',recipients:['guidance'],createdBy:'teacher',createdAt:now,status:'Received',due:day,note:'Shared request details',privateNote:'Existing team note',updates:[]};
     localStorage.setItem('rollflow_support_requests_v1',JSON.stringify({requests:[
      {...request,id:'guidance-dashboard-inbox'},
      {...request,id:'guidance-dashboard-other',type:'Another officer’s request',recipients:['learning']}
     ]}));
    },{day:DAY,now:new Date(NOW).toISOString()});
    await p.locator('.nav-primary [data-rf-module="dashboard"]').click();
    const dashboard=p.locator('.rf-guidance-dashboard'),filter=key=>dashboard.locator('[data-guidance-filter="'+key+'"]');
    const queue=dashboard.locator('[data-guidance-list]'),caseDialog=dashboard.getByRole('dialog');
    assert.equal(await filter('attention').getAttribute('aria-pressed'),'true');
    assert.doesNotMatch(await dashboard.innerText(),/Another officer’s request/);
    const inbox=queue.locator('[data-guidance-record="inbox:guidance-dashboard-inbox"]');
    await inbox.click();
    await caseDialog.getByRole('button',{name:'Start review'}).click();
    assert.equal(await inbox.count(),0,'Reviewed request clears the attention filter');
    await filter('referrals').click();
    assert.equal(await inbox.count(),1,'Reviewed request stays in open referrals');
    const savedRequest=await p.evaluate(()=>JSON.parse(localStorage.getItem('rollflow_support_requests_v1')).requests[0]);
    assert.equal(savedRequest.status,'In review');
    assert.equal(savedRequest.privateNote,'Existing team note');
    await filter('followups').click();
    const checkIn=queue.locator('[data-guidance-record^="followups:"]').first();
    const recordKey=await checkIn.getAttribute('data-guidance-record');
    await checkIn.click();
    await caseDialog.getByRole('button',{name:'Reschedule'}).click();
    const nextDay=new Date(Date.parse(DAY)+86400000).toISOString().slice(0,10);
    await caseDialog.getByLabel('New due date').fill(nextDay);
    await caseDialog.getByRole('button',{name:'Save date'}).click();
    const scheduled=dashboard.locator('[data-guidance-upcoming] [data-guidance-record="'+recordKey+'"]');
    await scheduled.click();
    await caseDialog.getByRole('button',{name:'Mark complete'}).click();
    assert.equal(await scheduled.count(),0);
    assert.equal(await queue.locator('[data-guidance-record="'+recordKey+'"]').count(),0);
    await p.setViewportSize({width:390,height:850});await fit(p,'guidance dashboard');
    await capture(p,'training-guidance-dashboard-390');
    continue;
   }
   await p.setViewportSize({width:1440,height:1000});const b=p.locator('.nav-primary [data-rf-module="'+module+'"]');if(!await b.count())continue;await b.first().click();await p.locator('[data-service-kind='+kind+']').waitFor();if(['teacher','swilliams'].includes(id)&&kind==='dashboard')assert.equal((await p.locator('.page-bar h1').innerText()).trim(),'Dashboard');const chosen=await tab(p,kind,view).count()?view:await p.locator('[data-service-kind='+kind+'] [data-service-tab]:not([data-service-tab=overview]):not([data-service-tab=workflows])').first().getAttribute('data-service-tab');await tab(p,kind,chosen).click();await tab(p,kind,chosen).press('Home');assert.equal(await tab(p,kind,kind==='alerts'?'all':'overview').getAttribute('aria-selected'),'true');await tab(p,kind,chosen).click();
   if(['admin','teacher','hod','business','aide'].includes(id))for(const width of [1440,390]){await p.setViewportSize({width,height:1000});await fit(p,id+kind);await capture(p,'training-'+id+'-'+kind+'-'+width)}
  }
  if(id==='teacher'){
   await p.setViewportSize({width:1440,height:1000});
   await p.evaluate(({day,now})=>localStorage.setItem('rollflow_room_changes_v1',JSON.stringify([
    {id:'feed-room',batchId:'feed-room',code:'MAT072D',date:day,period:'3',previous:'M02',room:'M07',status:'Active',reason:'Classroom maintenance',actor:'admin',recipients:['teacher'],readBy:[],at:new Date(now).toISOString()},
    {id:'feed-room-private',batchId:'feed-room-private',code:'Private class',date:day,period:'3',previous:'M02',room:'M08',status:'Active',reason:'Other staff only',actor:'admin',recipients:['swilliams'],readBy:[],at:new Date(now).toISOString()}
   ])),{day:DAY,now:NOW});
   await p.locator('.nav-primary [data-rf-module=alerts-notices]').click();await tab(p,'alerts','action').click();
   const room=p.locator('.rf-update-row').filter({hasText:'MAT072D moved to M07'});
   assert.equal(await room.count(),1);assert.doesNotMatch(await p.locator('[data-service-results]').innerText(),/Private class/);
   await room.locator('[data-staff-update]').click();await p.locator('[data-service-action=ack-room-update]').click();
   assert.equal(await room.count(),0);await tab(p,'alerts','all').click();
   assert.match(await room.innerText(),/Acknowledged/);
   assert.match(await room.locator('xpath=ancestor::section[1]/h3').innerText(),/Recent updates/);
  }
  if(id==='admin'){
   await p.setViewportSize({width:1440,height:1000});await p.locator('.nav-primary [data-rf-module=alerts-notices]').click();await tab(p,'alerts','workflows').click();await p.locator('#rf-operations-notice [name=title]').fill('Fictional training briefing');await p.locator('#rf-operations-notice [name=body]').fill('A fictional training notice');await p.locator('#rf-operations-notice button').click();await tab(p,'alerts','notices').click();assert.match(await p.locator('[data-service-results]').innerText(),/training briefing/);await p.locator('[data-staff-update]').first().click();await p.locator('[data-service-action=withdraw-notice]').click();await tab(p,'alerts','notices').click();assert.match(await p.locator('[data-service-results]').innerText(),/Withdrawn/);
  }await c.close();
 }
 assert.deepEqual(errors,[],'No application page errors');console.log('PASS Phase 4 browser: both workspaces, 13 identities, six primary roles, delegation, notices, persisted acknowledgements, scoped CSV, responsive themes and keyboard tabs.');
 }catch(e){if(page&&!page.isClosed())await capture(page,'failure-'+stage.replace(/\W/g,'-'));throw Error(stage+': '+e.stack)}finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
