const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs'),{fixture,KEY,DAY,NOW}=require('./admin-dashboard.cjs'),model=require('../school-sandbox.js');
const dir=process.env.RF_PHASE2_SCREENSHOTS;
(async()=>{
 const {server,url}=await startPublicServer();let browser,stage='launch';const errors=[];
 const monitor=p=>{p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message))};
 const capture=async(p,name)=>{if(dir){fs.mkdirSync(dir,{recursive:true});await p.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'})}};
 const fit=async(p,name)=>{const g=await p.evaluate(()=>({v:innerWidth,w:document.documentElement.scrollWidth}));assert(g.w<=g.v+2,name+' page overflow '+JSON.stringify(g))};
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const id of ['admin','principal','deputy','hod','ylc','business','office','teacher','swilliams','learning','aide','relief','guidance']){
  stage='legacy '+id;const c=await browser.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();monitor(p);await p.clock.setFixedTime(new Date(NOW));
  await p.goto(url);await p.locator('#demo-username').fill(id);await p.locator('#demo-password').fill(id);await p.locator('#demo-login-form button[type=submit]').click();
  const attr=id==='admin'?'data-admin-page':['teacher','swilliams'].includes(id)?'data-nav':'data-rfu-page',route=x=>p.locator('.nav-primary ['+attr+'="'+x+'"]');
  for(const [kind,key]of [['staff','staff'],['students',attr==='data-nav'?'search':'students'],['classes',attr==='data-nav'?'finder':'classes']]){
   if(!await route(key).count())continue;await route(key).click();
   if(kind==='classes'){
    assert.equal(await p.locator('[data-rfw-class]').count(),0,'Class finder starts search-first for '+id);
    const search=p.locator('[data-rfw-query]');
    if(id==='teacher'){
     const actions=p.getByRole('dialog',{name:'Class actions',exact:true});
     await search.fill('MAF102A');
     await p.locator('[data-rfw-class="MAF102A"]').click();
     await p.addInitScript(()=>{if(self!==top)window.print=()=>{document.documentElement.dataset.printInvoked='true'}});
     await actions.getByRole('button',{name:'Print roll',exact:true}).click();
     const printFrame=p.frameLocator('[data-rfw-print-frame]');
     await printFrame.locator('html[data-print-invoked=true]').waitFor({state:'attached'});
     assert.equal(await printFrame.getByRole('heading',{name:'Class List'}).count(),1);
     assert.equal(await printFrame.getByRole('columnheader').count(),15);
     assert.match(await printFrame.locator('.rf-print-total').textContent(),/Number of students: [1-9]/);
     await p.locator('[data-rfw-print-frame]').evaluate(el=>el.contentWindow.dispatchEvent(new Event('afterprint')));
     await p.locator('[data-rfw-print-frame]').waitFor({state:'detached'});
     await actions.getByRole('combobox',{name:'Lesson',exact:true}).selectOption({index:0});
     await actions.getByRole('button',{name:/^(Mark|View) roll$/}).click();
     const roll=p.getByRole('dialog',{name:'Take attendance',exact:true});
     assert.match(await roll.locator('.rf-ui-context').innerText(),/MAF102A/);
     await roll.locator('header [data-rf-teaching-close]').click();
     await search.fill('ENG071A');
     await p.locator('[data-rfw-class="ENG071A"]').click();
     const pin=actions.getByRole('button',{name:'Pin to Supervisions',exact:true});
     await pin.click();
     await actions.getByRole('button',{name:'Unpin from Supervisions',exact:true}).click();
     await actions.getByRole('button',{name:'Change room',exact:true}).click();
     const room=p.getByRole('dialog',{name:'Change room',exact:true});
     assert.match(await room.locator('.rf-ui-context').innerText(),/ENG071A/);
     assert.equal(JSON.parse(await room.locator('[name=lesson]').inputValue())[0],'ENG071A');
     await room.getByRole('button',{name:'Close',exact:true}).click();
    }
    for(const term of ['Mathematics','English','Care']){await search.fill(term);if(await p.locator('[data-rfw-class]').count())break}
    if(await p.locator('[data-rfw-class]').count()){await p.locator('[data-rfw-open-record]').first().click();await p.getByRole('tab',{name:'Timetable',exact:true}).click();await p.locator('#rfw-panel').waitFor();if(['admin','teacher','hod','aide'].includes(id))await capture(p,'legacy-'+id+'-class');await p.getByRole('button',{name:'Close class record'}).click();}
   }else{
    assert.equal(await p.locator('[data-rfsf-pick]').count(),0,kind+' finder starts search-first for '+id);
    if(kind==='staff')await p.locator('[data-rfsf-summary=active]').click();
    else await p.locator('.rf-student-finder [data-rfsf-filter=status]').selectOption('any');
    if(await p.locator('[data-rfsf-pick]').count()){
     await p.locator('[data-rfsf-pick]').first().click();
     const teachingTools=p.getByRole('dialog',{name:'Student teaching tools'});
     if(kind==='students'&&attr==='data-nav'&&await teachingTools.count()){
      await teachingTools.getByRole('button',{name:'Student timetable'}).click();
      await p.getByRole('dialog',{name:'Student timetable'}).waitFor();
      await p.keyboard.press('Escape');
      await teachingTools.getByRole('button',{name:'Close',exact:true}).click();
     }else{
      await p.getByRole('tab',{name:'Timetable',exact:true}).click();await p.getByRole('tab',{name:'Timetable',exact:true}).press('Home');
      assert.equal(await p.getByRole('tab',{name:'Overview',exact:true}).getAttribute('aria-selected'),'true');
      if(id!=='admin')assert.equal(await p.getByRole('tab',{name:'Account',exact:true}).count(),0,'Read-only directory cannot expose account management');
      if(kind==='students')await p.getByRole('button',{name:'Close student record'}).click();
     }
    }
   }
   await fit(p,id+' '+kind);
  }
  if(['teacher','swilliams','learning','aide','relief'].includes(id))assert.equal(await route('master').count(),0);
  else if(await route('master').count()){
   await route('master').click();
   assert.equal(await p.getByRole('button',{name:'Day / week timetable',exact:true}).count(),0);
   assert.equal(await p.getByRole('button',{name:'Full planning grid',exact:true}).count(),0);
   assert(await p.locator('.rf-master-year-grid').isVisible());
   await p.locator('.rf-master-tile').first().click();
   assert(await p.locator('.rf-master-year-results table').isVisible());
   await fit(p,id+' year-level tiles');
   if(['teacher','principal','admin','aide'].includes(id))for(const width of [1440,820,390]){await p.setViewportSize({width,height:1000});await fit(p,id+' '+width);await capture(p,'legacy-'+id+'-year-tiles-'+width)}
  }
  await c.close();
 }
 for(const role of ['teacher','principal','deputy','hod','ylc','business','office']){
  stage='imported '+role;let school=fixture();if(role!=='teacher')school=model.schoolSetLeadership(school,'DEMO-T001',role,role==='hod'?'English':role==='ylc'?'7':'',new Date(NOW));
  const c=await browser.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();monitor(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view=rehearsal');await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:model.encodeSchool(school)});await p.reload();await p.locator('#login select').selectOption('DEMO-T001');await p.locator('#login button:not([type=button])').click();
  const attr=role==='teacher'?'data-staff-page':'data-leader-page',route=x=>p.locator('['+attr+'="'+x+'"]');
  await route('classes').click();await p.locator('[data-rfw-query]').fill(role==='business'?'Mathematics':'English');await p.locator('[data-rfw-open-record]').first().click();await p.getByRole('tab',{name:'Timetable',exact:true}).click();assert(!await p.locator('#rfw-panel').innerText().then(t=>t.includes('confidential note')));
  if(['teacher','hod','business'].includes(role))await capture(p,'imported-'+role+'-class');
  if(role==='business')assert.equal(await p.getByRole('tab',{name:'Students',exact:true}).count(),0);
  await p.getByRole('button',{name:'Close class record'}).click();
  if(await route('students').count()){await route('students').click();await p.locator('.rf-student-finder [data-rfsf-filter=status]').selectOption('any');if(role==='hod'||role==='teacher')assert.equal(await p.locator('[data-rfsf-pick="DEMO-S003"]').count(),0);await p.locator('[data-rfsf-pick]').first().click();assert.equal(await p.getByRole('tab',{name:'Account',exact:true}).count(),0);await p.getByRole('button',{name:'Close student record'}).click()}
  if(await route('staff').count()){await route('staff').click();await p.locator('[data-rfsf-summary=active]').click();await p.locator('[data-rfsf-pick]').first().click();assert.equal(await p.locator('[data-rfsf-action=accounts]').count(),0)}
  if(role==='teacher')assert.equal(await route('master').count(),0);
  await route(role==='teacher'?'schedule':'timetable').click();await p.locator('[data-rfw-filter=date]').fill(DAY);await p.getByRole('button',{name:'Week',exact:true}).click();assert.equal(await p.locator('.rfw-day').count(),5);
  const before=await p.evaluate(key=>localStorage.getItem(key),KEY);
  for(const width of [1440,820,390]){await p.setViewportSize({width,height:1000});for(const dark of [false,true]){await p.evaluate(d=>document.documentElement.dataset.theme=d?'dark':'light',dark);await fit(p,role+' '+width);if(['teacher','hod','business'].includes(role))await capture(p,'imported-'+role+'-'+width+'-'+(dark?'dark':'light'))}}
  assert.equal(await p.evaluate(key=>localStorage.getItem(key),KEY),before,'Browsing never changes school records');
  if(role==='teacher'){await p.setViewportSize({width:1440,height:1000});await route('schedule').click();await p.locator('.rf-timetable-workspace-p2 [data-rfw-filter=date]').fill('2026-12-02');assert.match(await p.locator('.rf-timetable-workspace-p2').innerText(),/No scheduled lessons/);assert.equal(await p.locator('#roll').count(),0,'An empty day does not silently select another date');}
  await c.close();
 }
 stage='delegated isolation';{
 let school=model.schoolSetLeadership(fixture(),'DEMO-T001','hod','English',new Date(NOW));school=model.schoolSetDelegation(school,null,{staffId:'DEMO-T001',role:'business',scope:'',start:DAY,end:DAY,grants:[]},new Date(NOW));
 const c=await browser.newContext(),p=await c.newPage();monitor(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view=rehearsal');await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:model.encodeSchool(school)});await p.reload();await p.locator('#login select').selectOption('DEMO-T001');await p.locator('#login button:not([type=button])').click();await p.locator('[data-act=enter-delegated]').click();await p.locator('[data-school-p2-page=classes]').click();assert.equal(await p.locator('[data-school-p2-page=students]').count(),0);await p.locator('[data-rfw-query]').fill('Mathematics');await p.locator('[data-rfw-open-record]').first().click();assert.equal(await p.getByRole('tab',{name:'Students',exact:true}).count(),0);await c.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS Phase 2 browser review: 13 legacy identities, seven imported contexts, delegated isolation, scoped profiles/rosters, timetable week/filter/date controls, responsive themes and read-only snapshots.');
 }catch(e){console.error('Failed Phase 2 stage:',stage);throw e}finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
