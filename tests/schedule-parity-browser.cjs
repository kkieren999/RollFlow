const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright-core'),{startPublicServer}=require('./public-server.cjs'),M=require('../school-sandbox.js'),{fixture,KEY,DAY,NOW}=require('./admin-dashboard.cjs');
const out=process.env.RF_SCHEDULE_REVIEW||'schedule-parity-review';
(async()=>{const {server,url}=await startPublicServer();let browser,lastPage,stage='launch';const errors=[];fs.mkdirSync(out,{recursive:true});const monitor=p=>{lastPage=p;p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(stage+': '+e.message))};
const fit=async(p,label)=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),label+' overflow');
const openDetails=async p=>{const card=p.locator('[data-rfw-lesson-card]').first();await card.locator('summary').click();return card};
try{browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
for(const role of ['teacher','hod','aide','admin']){
 stage='training '+role;const c=await browser.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();monitor(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url);await p.locator('#demo-username').fill(role);await p.locator('#demo-password').fill(role);await p.locator('#demo-login-form button[type=submit]').click();
 const attr=role==='teacher'?'data-nav':role==='admin'?'data-admin-page':'data-rfu-page',nav=id=>p.locator('.nav-primary ['+attr+'="'+id+'"]');
 if(await nav('master').count()){
 await nav('master').click();
 assert.equal(await p.locator('[data-rf-p2-master], [data-rfa-action=master-mode], .rf-room-notices').count(),0);
 const period=p.getByRole('combobox',{name:'Change teaching period'}),search=p.getByRole('searchbox',{name:'Search timetable'});
 assert(await period.isVisible());
 const actions=p.getByRole('dialog',{name:'Class actions'});
 const close=actions.getByRole('button',{name:'Close',exact:true});
 const findLesson=async action=>{
  for(const value of await period.locator('option').evaluateAll(options=>options.map(option=>option.value))){
   await period.selectOption(value);
   const all=p.getByRole('button',{name:'Select all',exact:true});
   if(!await all.count())continue;
   await all.click();
   for(const trigger of await p.getByRole('button',{name:/Class actions for /}).all()){
    const code=(await trigger.getAttribute('aria-label')).replace('Class actions for ','');
    await trigger.focus();
    await p.keyboard.press('Enter');
    assert(await actions.isVisible());
    if(await actions.getByRole('button',{name:action,exact:true}).isEnabled())return {code,period:value,trigger};
    await close.click();
   }
  }
  assert.fail('No scheduled lesson has '+action);
 };
 const sample=await findLesson(role==='teacher'?'Mark roll':'Change room');
 assert((await actions.innerText()).includes(sample.code));
 assert.equal(await actions.getByRole('button').count(),4,'Three actions and the close control');
 const rollAction=actions.getByRole('button',{name:'Mark roll',exact:true});
 const changeRoom=actions.getByRole('button',{name:'Change room',exact:true});
 if(role==='teacher'){
  assert(await rollAction.isEnabled());
  await rollAction.click();
  const roll=p.getByRole('dialog',{name:'Take attendance'});
  assert(await roll.isVisible());
  assert((await roll.innerText()).includes(sample.code));
  await roll.press('Escape');
 }else{
  assert(await rollAction.isDisabled(),'Timetable access alone cannot grant attendance authority');
  await changeRoom.click();
  const room=p.getByRole('dialog',{name:'Change room'});
  assert(await room.isVisible());
  assert((await room.innerText()).includes(sample.code));
  await room.getByRole('button',{name:'Cancel',exact:true}).click();
 }
 if(role==='teacher'){
  const candidate=await findLesson('Pin to Supervisions');
  const pinTrigger=candidate.trigger;
  const pin=actions.getByRole('button',{name:'Pin to Supervisions',exact:true});
  await pin.click();
  assert(await actions.getByRole('button',{name:'Unpin from Supervisions',exact:true}).isVisible());
  await actions.getByRole('button',{name:'Close',exact:true}).click();
  assert(await pinTrigger.evaluate(el=>el===document.activeElement));
  await nav('timetable').click();
  const schedulePeriod=candidate.period==='ROLL'?'0':candidate.period;
  const pinned=p.locator('[data-timetable-class="'+candidate.code+'"][data-timetable-date="'+DAY+'"][data-rf-period="'+schedulePeriod+'"]');
  assert(await pinned.getByText('PINNED CLASS',{exact:true}).isVisible());
  assert.equal(await pinned.locator('[data-open-report]').count(),0,'A pin alone cannot create a roll action');
  await nav('master').click();
  await period.selectOption(candidate.period);
  await search.fill(candidate.code);
  await p.getByRole('button',{name:'Class actions for '+candidate.code,exact:true}).click();
  await actions.getByRole('button',{name:'Unpin from Supervisions',exact:true}).click();
  assert(await pin.isVisible());
  await actions.press('Escape');
 }
 for(const width of [1440,820,390]){
  await p.setViewportSize({width,height:1000});
  await fit(p,stage);
  await p.screenshot({path:path.join(out,'training-'+role+'-'+width+'.png'),animations:'disabled'});
 }
 }
 await p.setViewportSize({width:1440,height:1000});const schedule=role==='teacher'?'timetable':'schedule';if(await nav(schedule).count()){await nav(schedule).click();assert.equal(await p.locator('[data-rf-r3-view]').count(),0,'Daily Schedule has no secondary view buttons');if(role==='aide')assert.equal(await p.locator('[data-rf-teaching-roll]').count(),0,'Schedule access cannot create teaching authority');if(role==='teacher'){
 assert.equal(await p.locator('.rfw-schedule-detail').count(),0,'Day hides expandable lesson details');
 assert.equal(await p.locator('.day-schedule .day-panel-heading p').count(),0,'Day omits the lesson and spare count');
 assert.equal(await p.getByText('No roll required',{exact:true}).count(),0);
 const updates=p.getByRole('complementary',{name:'Staff updates'});
 assert(await updates.isVisible());
 assert.equal(await updates.getByRole('tab').count(),0,'Staff updates uses a single list');
 for(const width of [1440,390]){
  await p.setViewportSize({width,height:1000});await fit(p,'Training day '+width);
  await p.screenshot({path:path.join(out,'training-day-'+width+'.png'),animations:'disabled'});
 }
 await p.setViewportSize({width:1440,height:1000});
 await p.getByRole('button',{name:'Week',exact:true}).click();
 assert.equal(await p.getByRole('complementary',{name:'Staff updates'}).count(),0);
 assert.equal(await p.locator('.rfw-schedule-detail').count(),0,'Week hides expandable lesson details');
 assert.equal(await p.locator('.rf-planning-slot button,.rf-assigned-supervision button').count(),0,'Spare and duty cards have no roll action');
 const selectedWeekDate='2026-12-02';
 await p.locator('input[data-date]').first().fill(selectedWeekDate);
 const roll=p.locator('.rf-week-roll').first();
 assert(!String(await roll.getAttribute('data-open-report')).startsWith(selectedWeekDate));
 const label=await roll.getAttribute('aria-label');
 assert.match(label,/^Open roll for /);
 assert.equal((await roll.innerText()).trim(),'','Week shows no standalone Open button label');
 await roll.hover();
 assert.equal(await roll.evaluate(el=>getComputedStyle(el).cursor),'pointer');
 assert.equal(await roll.evaluate(el=>getComputedStyle(el,'::after').opacity),'1');
 await roll.focus();
 assert.deepEqual(await roll.evaluate(el=>{
  return [el.offsetWidth===el.parentElement.clientWidth,el.offsetHeight===el.parentElement.clientHeight];
 }),[true,true],'The roll target covers the lesson card');
 await roll.press('Tab');
 await p.keyboard.press('Shift+Tab');
 assert(await roll.evaluate(el=>el.matches(':focus-visible')),'Weekly roll can receive keyboard focus');
 await p.keyboard.press('Enter');
 assert.equal(await p.locator('.rf-example1-hero h1').innerText(),'Take Attendance');
 const back=p.getByRole('button',{name:'Back to Daily Schedule'});
 assert(await back.locator('..').evaluate(el=>el.classList.contains('rf-attendance-rail-header')));
 await back.press('Enter');
 assert.equal(await p.locator('input[data-date]').first().inputValue(),selectedWeekDate);
 assert.equal(await p.getByRole('button',{name:'Week',exact:true}).getAttribute('aria-pressed'),'true');}}
 await c.close();
}
for(const role of ['teacher','principal','hod','business','admin']){
 stage='imported '+role;let m=fixture();if(['principal','hod','business'].includes(role))m=M.schoolSetLeadership(m,'DEMO-T001',role,role==='hod'?'English':'',new Date(NOW));const c=await browser.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();monitor(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view='+(role==='admin'?'master':'rehearsal'));await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:M.encodeSchool(m)});await p.reload();if(role!=='admin'){await p.locator('#login select').selectOption('DEMO-T001');await p.locator('#login button:not([type=button])').click();await p.locator('['+(role==='teacher'?'data-staff-page=master':'data-leader-page=timetable')+']').click()}
 const raw=await p.evaluate(key=>localStorage.getItem(key),KEY);await p.locator('[data-rfw-filter=date]').fill(DAY);await p.locator('[data-rfw-filter=code]').selectOption('DEMO-ENG7');await p.locator('[data-rfw-view=classes]').click();await p.locator('[data-rfw-density=compact]').click();let card=await openDetails(p);if(role==='business')assert(!await card.innerText().then(t=>t.includes('Authorised students')));await card.locator('[data-rfw-action=class]').click();await p.locator('[data-school-r3-return]').click();assert.equal(await p.locator('[data-rfw-filter=code]').inputValue(),'DEMO-ENG7');assert.equal(await p.locator('[data-rfw-density=compact]').getAttribute('aria-pressed'),'true');
 if(role==='principal'||role==='admin'){card=await openDetails(p);await card.locator('[data-rfw-action=staff]').click();await p.locator('[data-school-r3-return]').waitFor();assert(await p.locator('[data-school-r3-return]').count());console.log('STAFF_RETURN_SOURCE',role,await p.locator('[data-school-r3-return]').getAttribute('data-school-r3-source'));await p.locator('[data-school-r3-return]').click();console.log('STAFF_RETURN_RESULT',role,await p.locator('[data-rfw-filter=code]').count())}
 await p.getByRole('button',{name:'Week',exact:true}).click();for(const width of [1440,820,390]){await p.setViewportSize({width,height:1000});for(const dark of [false,true]){await p.evaluate(d=>document.documentElement.dataset.theme=d?'dark':'light',dark);await fit(p,stage);if(['teacher','hod','admin'].includes(role))await p.screenshot({path:path.join(out,'imported-'+role+'-'+width+'-'+dark+'.png'),animations:'disabled'})}}
 if(role==='teacher'){await p.setViewportSize({width:1440,height:1000});await p.locator('[data-staff-page=schedule]').click();assert.equal(await p.locator('[data-rfw-kind=timetable] [data-rfw-view]').count(),0);assert(await p.getByRole('complementary',{name:'Staff updates'}).isVisible());
 assert.equal(await p.locator('[data-rfw-lesson-card] details').count(),0);
 card=p.locator('[data-rfw-lesson-card]').first();await card.locator('[data-rfw-action=roll]').click();assert(await p.locator('#roll').count(),'Existing roll remains available');await p.locator('[data-school-r3-return]').click();
 await p.getByRole('button',{name:'Week',exact:true}).click();
 assert.equal(await p.getByRole('complementary',{name:'Staff updates'}).count(),0);
 assert.equal(await p.locator('[data-rfw-lesson-card] details').count(),0,'Imported personal Week has no lesson detail disclosures');
 const selectedWeekDate='2026-12-02';
 await p.locator('[data-rfw-filter=date]').fill(selectedWeekDate);
 const weeklyRoll=p.locator('[data-rfw-lesson-card] .rf-week-roll').first();
 assert(!String(await weeklyRoll.getAttribute('data-rfw-lesson')).startsWith(selectedWeekDate));
 assert.equal((await weeklyRoll.innerText()).trim(),'');
 await weeklyRoll.click();
 assert(await p.locator('#roll').count(),'Clicking an imported Week card opens its roll');
 const back=p.locator('.rf-imported-roll-header').getByRole('button',{name:'Back to Daily Schedule'});
 assert(await back.evaluate(el=>Math.abs(el.getBoundingClientRect().left-el.parentElement.getBoundingClientRect().left)<1),
  'Imported roll rail sits flush with the left edge of the header');
 await back.click();
 assert.equal(await p.locator('[data-rfw-filter=date]').inputValue(),selectedWeekDate);
 assert.equal(await p.getByRole('button',{name:'Week',exact:true}).getAttribute('aria-pressed'),'true','Return keeps the selected Week view');}
 if(role==='principal'){await p.locator('[data-act=teacher-mode]').click();assert(await p.locator('[data-rfw-kind=timetable]').count(),'Leadership keeps an independent personal teaching schedule')}if(await p.locator('[data-rfw-lesson-card]').count()){await p.locator('[data-rfw-lesson-card]').first().scrollIntoViewIfNeeded();await p.screenshot({path:path.join(out,'lessons-'+role+'.png'),animations:'disabled'})}assert.equal(await p.evaluate(key=>localStorage.getItem(key),KEY),raw,'Read navigation preserves imported records');await c.close();
}
stage='imported relief draft';{
 let m=fixture(),l=m.lessons.find(l=>l.staff==='DEMO-T002');m=M.schoolAssignRelief(m,l.key,'DEMO-T003',new Date(NOW));m=M.schoolSaveAttendanceDraft(m,'DEMO-T003',l.key,{'DEMO-S003':'Present'},new Date(NOW));
 const c=await browser.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();monitor(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view=rehearsal');await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:M.encodeSchool(m)});await p.reload();await p.locator('#login select').selectOption('DEMO-T003');await p.locator('#login button:not([type=button])').click();
 const raw=await p.evaluate(key=>localStorage.getItem(key),KEY),card=p.locator('[data-rfw-lesson-card]').filter({hasText:l.code}).first();assert.match(await card.innerText(),/Cover class/);await card.getByRole('button',{name:'Continue unfinished roll',exact:true}).click();assert.equal(await p.locator('#roll select[name="DEMO-S003"]').inputValue(),'Present','Schedule continuation restores saved draft marks');await p.locator('[data-school-r3-return]').click();assert.equal(await p.locator('[data-staff-page=schedule]').getAttribute('aria-current'),'page','Returning from the draft reopens Daily Schedule');assert(await card.isVisible(),'The relief lesson remains visible on return');assert.equal(await p.evaluate(key=>localStorage.getItem(key),KEY),raw,'Opening a draft does not submit or rewrite it');await c.close();
}
assert.deepEqual(errors,[]);console.log('PASS schedule/timetable browser: training and imported role scopes, resource views, density, profiles and return filters, original roll actions, independent authority, viewport themes and snapshot preservation.');
}catch(e){console.error('Schedule stage:',stage);if(lastPage&&!lastPage.isClosed()){await lastPage.screenshot({path:path.join(out,'failure.png'),animations:'disabled'});fs.writeFileSync(path.join(out,'failure.txt'),await lastPage.locator('body').innerText())}throw e}finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e.stack);process.exitCode=1});
