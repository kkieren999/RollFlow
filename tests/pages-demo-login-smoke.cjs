// Regression smoke for the PUBLIC fictional GitHub Pages demo; no real school data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {startPublicServer} = require('./public-server.cjs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require('playwright-core');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/);
assert(script, 'Expected inline RollFlow script');
new vm.Script(script[1], { filename: 'rollflow-pages-inline.js' });
const studentCalcStart=script[1].indexOf('function rfActiveStudentMemberships');
const studentCalcEnd=script[1].indexOf('function rfStudentAttendanceBody',studentCalcStart);
const attendanceFixture={classes:['OLD','NEW','EMPTY'].map(code=>({code,name:code,active:true})),slots:['OLD','NEW','EMPTY'].map(classCode=>({classCode,active:true})),enrolments:[{studentId:'S',classCode:'OLD',start:'2026-01-27',end:'2026-06-26'},{studentId:'S',classCode:'NEW',start:'2026-08-01',end:''},{studentId:'S',classCode:'EMPTY',start:'2026-07-13',end:''}]};
const fixtureMarks={'2026-03-09|OLD':{S:'P'},'2026-07-14|NEW':{S:'A'},'2026-08-03|NEW':{S:'P'},'2026-08-04|NEW':{S:'L'},'2026-08-05|NEW':{S:'A'},'2026-08-06|NEW':{S:'P'},'2026-08-07|NEW':{S:'?'}};
const fixtureSubmitted=Object.fromEntries(Object.keys(fixtureMarks).filter(k=>k!=='2026-08-06|NEW').map(k=>[k,{}]));
const calc=new Function('planning','previewStudents','SARAH_2026_YEAR10_FINISH','brisbaneToday','state','KEY','localStorage',script[1].slice(studentCalcStart,studentCalcEnd)+'return rfStudentAttendance;')(attendanceFixture,[{id:'S',status:'active'}],'2026-11-27',()=> '2026-11-24',{marks:{},submitted:{}},'',{});
const semesterResult=calc('S','2026-11-24',[{marks:fixtureMarks,submitted:fixtureSubmitted}]);
assert.deepEqual(semesterResult.rows.map(r=>r.code),['NEW','EMPTY']);
assert.equal(semesterResult.rows[0].total,3);
assert(Math.abs(semesterResult.rows[0].percent-200/3)<0.0001);
assert.equal(semesterResult.rows[1].percent,null);
console.log('PASS: semester and enrolment boundaries, late counted present, unsubmitted and unknown excluded.');

// P0.3: exercise the actual period-aware reader, writer and reporting functions
// from the inline application, using a deterministic fictional two-lesson day.
const helperStart=script[1].indexOf('function rfRollPeriod(');
const helperEnd=script[1].indexOf('function rfAttendanceSources(',helperStart);
const writerStart=script[1].indexOf('function rfTeachingRollStore(');
const writerEnd=script[1].indexOf('function rfTeachingOpenRoll(',writerStart);
assert(helperStart>=0&&helperEnd>helperStart&&writerStart>=0&&writerEnd>writerStart);
const engine=new Function('planning','state','rfuRead','rfuWrite','rfTeachingCanRoll','rfTeachingRoster','rfuStaffName','rfRoomPeriod','rfuAudit','rfPeriodReady','KEY',script[1].slice(helperStart,helperEnd)+script[1].slice(writerStart,writerEnd)+'return {rfRollKey,rfRollResolvedKey,rfRollSourceViews,rfTeachingReceipt,rfTeachingSaveRoll};');
const date='2026-08-03',code='NEW',dayKey=date+'|'+code;
const stores={rollflow_teaching_rolls_v1:{marks:{},submitted:{}}};
const rollState={marks:{},submitted:{}};
const plan={slots:[{active:true,day:1,classCode:code,period:'1'},{active:true,day:1,classCode:code,period:'3'}]};
const api=engine(plan,rollState,(k,fallback)=>stores[k]||fallback,(k,v)=>{stores[k]=v;return true},()=>true,()=>[{id:'S'}],()=> 'Fictional staff',p=>String(p),()=>{},true,'rollflow_teacher_2026_v1');
assert.equal(api.rfRollKey(date,code,'Period 1'),dayKey+'|1');
assert.equal(api.rfRollKey(date,code,'P3'),dayKey+'|3');
assert.equal(api.rfRollKey(date,code,'Care class'),dayKey+'|ROLL');
assert.equal(api.rfTeachingSaveRoll('teacher',code,date,'1',{S:'P'},true),'');
assert.equal(api.rfTeachingSaveRoll('teacher',code,date,'3',{S:'A'},true),'');
assert.match(api.rfTeachingSaveRoll('teacher',code,date,'1',{S:'L'},true),/already been submitted/);
assert.equal(api.rfTeachingReceipt(date,code,'1').marks.S,'P');
assert.equal(api.rfTeachingReceipt(date,code,'3').marks.S,'A');
assert.deepEqual(Object.keys(stores.rollflow_teaching_rolls_v1.submitted).sort(),[dayKey+'|1',dayKey+'|3']);
const twoLessonResult=calc('S','2026-11-24',[stores.rollflow_teaching_rolls_v1]);
assert.equal(twoLessonResult.rows[0].total,2);
assert.equal(twoLessonResult.rows[0].percent,50);
// Historical day keys with recorded periods match only that period.
stores.rollflow_teaching_rolls_v1={marks:{[dayKey]:{S:'L'}},submitted:{[dayKey]:{period:'1'}}};
assert.equal(api.rfTeachingReceipt(date,code,'1').marks.S,'L');
assert.equal(api.rfTeachingReceipt(date,code,'3'),null);
assert.equal(api.rfTeachingSaveRoll('teacher',code,date,'3',{S:'P'},true),'');
assert.equal(stores.rollflow_teaching_rolls_v1.marks[dayKey].S,'L','Historical key remains intact');
const legacyAndNew=calc('S','2026-11-24',[stores.rollflow_teaching_rolls_v1]);
assert.equal(legacyAndNew.rows[0].total,2);
assert.equal(legacyAndNew.rows[0].percent,100);
// Ambiguous older rolls are neither copied to both lessons nor silently deleted.
stores.rollflow_teaching_rolls_v1={marks:{[dayKey]:{S:'A'}},submitted:{[dayKey]:{by:'Legacy'}}};
assert.equal(api.rfTeachingReceipt(date,code,'1'),null);
assert.equal(api.rfTeachingReceipt(date,code,'3'),null);
assert.equal(api.rfRollResolvedKey(dayKey,{}),dayKey);
assert.equal(api.rfTeachingSaveRoll('teacher',code,date,'3',{S:'P'},true),'');
assert.equal(stores.rollflow_teaching_rolls_v1.marks[dayKey].S,'A');
assert.equal(api.rfRollSourceViews([stores.rollflow_teaching_rolls_v1]).length,1,'Ambiguous day receipt must not duplicate a known lesson in totals');
const historicalOnly=calc('S','2026-11-24',[{marks:{[dayKey]:{S:'A'}},submitted:{[dayKey]:{}}}]);
assert.equal(historicalOnly.rows[0].total,1);
// A single unambiguous scheduled period maps to the prior roll without data loss.
plan.slots.pop();
assert.equal(api.rfTeachingReceipt(date,code,'1').marks.S,'A');
console.log('PASS: distinct period submissions, duplicate protection, historical compatibility and nonduplicated attendance totals.');




async function logIn(page, username, password, destination = '.content-shell > main') {
  await page.locator('#demo-login-form').waitFor();
  await page.locator('#demo-username').fill(username);
  await page.locator('#demo-password').fill(password);
  await page.locator('#demo-login-form button[type="submit"]').click();
  await page.locator(destination).waitFor();
}


async function signOut(page){
 await page.locator('.rf-compact-account summary').click();
 await page.locator('.rf-compact-account-panel [data-demo-signout]').click();
 await page.locator('#demo-login-form').waitFor();
}
async function openRoute(page,attr,route){
 const teacher=attr==='data-nav';
 if(teacher&&['profile','preferences','help'].includes(route)){
  await page.locator('.rf-compact-account summary').click();
  await page.locator('.rf-compact-account-panel ['+attr+'="'+route+'"]').click();return;
 }
 if(teacher&&route==='alerts')assert.equal(await page.locator('.top-user [data-nav="alerts"]').count(),0);
 if(teacher&&route==='home')route='timetable';
 const parents=teacher?{'follow-ups':'student-support'}:{'student-actions':'student-actions','master':'timetable','classes':'timetable','roles':'accounts','audit':'security','data':'oneschool'};
 const primary=await page.locator('.nav-primary ['+attr+'="'+route+'"]').count()?route:parents[route]||route;
 const nav=page.locator('.nav-primary ['+attr+'="'+primary+'"]');
 if(!await nav.isVisible())await page.locator('[data-rf-portal-menu]').click();
 await nav.click();
 if(primary!==route)await page.locator('.rf-compact-tabs ['+attr+'="'+route+'"]').click();
}

async function test() {
  const { server, url } = await startPublicServer();
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome',
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage']
    });
    const page = await browser.newPage();
    const pageErrors=[];
    page.on('pageerror', error => { pageErrors.push(String(error)); console.error('Browser error:', error); });
    await page.goto(url, { waitUntil: 'load' });
    await page.locator('#demo-login-form').waitFor();
    assert.match(await page.locator('.demo-auth-footer').innerText(), /Training workspace.*Do not enter real school credentials or records/);

    // Public training access rejects invented credentials.
    await page.locator('#demo-username').fill('swilliams');
    await page.locator('#demo-password').fill('wrong');
    await page.locator('#demo-login-form button[type="submit"]').click();
    assert.match(await page.locator('#demo-login-error').innerText(), /Incorrect training access details/);

    await logIn(page, 'swilliams', 'swilliams');
    assert.equal((await page.locator('.top-user > span').textContent()).trim(), 'Sarah Williams');
    assert.equal(await page.locator('.rf-training-notice').count(), 0, 'Persistent training banner was removed; disclosure remains on sign-in');
    assert.equal(await page.locator('.permanent-sidebar [data-nav="classes"]').count(), 0, 'My Classes must not appear in the menu');
    assert.equal(await page.locator('.permanent-sidebar [data-nav="roll"]').count(), 0, 'Mark Attendance must not appear in the menu');
    await openRoute(page,'data-nav','finder');
    assert.equal(await page.locator('[data-teacher-scope]').count(), 0, 'Class Finder must not show the scope selector');
    assert.equal(await page.locator('.page-right .tag').count(),0,'Class count badge removed');
    const englishOwned=[];
    for(const code of ['ENG071A','ENG091B','ENG101B','10BH','ENG081C','ENG101C','MAF102A']){
      await page.locator('#finderQuery').fill(code);
      if(await page.locator('[data-rfw-class="'+code+'"][data-my-class="true"]').count())englishOwned.push(code);
    }
    const englishClasses=englishOwned.join(' ');
    for (const code of ['ENG071A', 'ENG091B', 'ENG101B', '10BH']) {
      assert(englishClasses.includes(code), 'Missing assigned English class ' + code);
    }
    assert(!englishClasses.includes('MAF102A'), 'Sarah was shown Alex Morgan class');
    for (const code of ['ENG081C', 'ENG101C']) {
      assert(englishClasses.includes(code), 'New 2026 fictional English group missing: ' + code);
    }

    // Student timetable uses the selected weekday, including recurring Sarah classes.
    await openRoute(page,'data-nav','search');
    await page.locator('#studentQuery').fill('S7001');
    await page.locator('[data-rfsf-pick="S7001"]').first().click();
    await page.getByRole('dialog',{name:'Student teaching tools'}).waitFor();
    const toolsCard=page.getByRole('dialog',{name:'Student teaching tools'});
    assert.equal(await page.locator('[data-rfstu-modal]').count(),0,'Teacher opens teaching tools directly');
    assert(await toolsCard.evaluate(el=>{
      const box=el.querySelector('.drawer').getBoundingClientRect();
      return el.matches(':modal')&&Math.abs(box.left+box.width/2-innerWidth/2)<2&&Math.abs(box.top+box.height/2-innerHeight/2)<2;
    }),'Teaching tools card is centred in the modal');
    await page.locator('[data-action="showTimetable"]').click();
    assert.equal(await page.locator('[data-rf-student-day]').count(),5);
    for(const day of ['Monday','Tuesday','Wednesday','Thursday','Friday']){
      await page.locator('[data-rf-student-day="'+day+'"]').click();
      assert.equal(await page.locator('[data-rf-student-day][aria-pressed="true"]').getAttribute('data-rf-student-day'),day);
      assert.equal(await page.locator('#rf-student-day-lessons').getAttribute('aria-label'),day+' lessons');
    }
    await page.keyboard.press('Escape');
    await page.locator('#modal').waitFor({state:'detached'});
    assert(await toolsCard.isVisible(),'Escape closes the timetable before the teaching tools card');
    await page.keyboard.press('Escape');
    await toolsCard.waitFor({state:'detached'});
    assert.equal(await page.locator('#studentQuery').inputValue(),'S7001');
    assert(await page.locator('[data-rfsf-pick="S7001"]').first().evaluate(el=>el===document.activeElement),'Closing the card restores focus to the result');

    // Student action controls and cross-role local referral flow.
    await openRoute(page,'data-nav','search');
    await page.locator('#studentQuery').fill('S7001');
    await page.locator('[data-rfsf-pick="S7001"]').first().click();
    await page.getByRole('dialog',{name:'Student teaching tools'}).waitFor();
    await page.locator('[data-rf-student-action="details"]').click();
    assert.equal(await page.locator('.rf-student-profile-grid dt').count(),28);
    assert.match(await page.locator('.rf-student-profile-grid').innerText(),/PIN #\s+Restricted/);
    await page.keyboard.press('Escape');
    await page.locator('#review-dialog').waitFor({state:'detached'});
    await page.locator('[data-rf-student-action="attendance"]').click();
    assert.match(await page.locator('#review-dialog').innerText(),/Last 8 months/);
    assert.match(await page.locator('#review-dialog').innerText(),/Attendance breakdown/);
    assert(await page.locator('#review-dialog .rf-student-attendance-row').count()>0,'Student attendance should show class breakdowns');
    await page.locator('#review-dialog [data-review-close]').first().click();
    await page.locator('[data-rf-classroom-picker]').click();
    await page.locator('#review-dialog [data-rf-student-action="late"]').click();
    assert(await page.locator('#rf-student-incident-form [name="time"]').isVisible());
    assert.equal(await page.locator('#rf-student-incident-form [name="type"],#rf-student-incident-form [name="response"]').count(),0,'Quick late arrival uses scheduled class and arrival time');
    await page.locator('#review-dialog [data-review-close]').first().click();
    await page.locator('#overlay [data-action="createPass"]').click();
    const toolsPassDialog=page.getByRole('dialog',{name:'Issue movement pass'});
    assert(await toolsPassDialog.locator('select option').count()>0,'The pass form lists available destinations');
    await toolsPassDialog.getByRole('button',{name:'Cancel',exact:true}).click();
    await toolsPassDialog.waitFor({state:'detached'});
    await page.locator('#overlay [data-action="closeDrawer"]').click();
    await openRoute(page,'data-nav','student-support');
    await page.getByText('Existing records & tools',{exact:true}).click();
    await page.locator('#rf-support-search').fill('S7001');
    await page.locator('[data-rf-support-select="S7001"]').click();
    await page.locator('[data-rf-support-action="support"][data-rf-support-type="Behaviour support"]').click();
    assert.equal(await page.locator('#rf-student-incident-form [name="type"]').inputValue(),'Behaviour support');
    await page.locator('#rf-student-incident-form [name="response"]').selectOption('Request admin follow-up');
    await page.locator('#rf-student-incident-form button[type="submit"]').click();
    assert.match(await page.locator('.rf-module-root').innerText(),/Awaiting support/);
    await signOut(page);
    await logIn(page,'admin','admin','.v31-admin');
    await openRoute(page,'data-admin-page','student-actions');
    assert.match(await page.locator('.v31-content main').innerText(),/Awaiting support/);
    await page.locator('[data-rf-resolve-referral]').first().click();
    assert.match(await page.locator('.v31-content main').innerText(),/Resolved/);
    await page.locator('[data-rf-action-config="new"]').click();
    await page.locator('#rf-action-config-form [name="name"]').fill('Classroom follow-up');
    await page.locator('#rf-action-config-form [name="types"]').fill('Learning concern\nEquipment concern');
    await page.locator('#rf-action-config-form [name="responses"]').fill('Discussed\nRecord only');
    await page.locator('#rf-action-config-form button[type="submit"]').click();
    await page.locator('[data-rf-action-config="toggle"][data-rf-config-id="uniform"]').click();
    await signOut(page);
    await logIn(page,'swilliams','swilliams');
    await openRoute(page,'data-nav','search');
    await page.locator('#studentQuery').fill('S7001');
    await page.locator('[data-rfsf-pick="S7001"]').first().click();
    await page.getByRole('dialog',{name:'Student teaching tools'}).waitFor();
    await page.locator('[data-rf-classroom-picker]').click();
    assert.equal(await page.locator('#review-dialog [data-rf-student-action="uniform"]').count(),0);
    await page.getByRole('button',{name:'Classroom follow-up',exact:false}).click();
    assert.deepEqual(await page.locator('#rf-student-incident-form [name="type"] option').allTextContents(),['Select type','Learning concern','Equipment concern']);
    await page.locator('#review-dialog [data-review-close]').first().click();
    await page.locator('#overlay [data-action="closeDrawer"]').first().click();
    console.log('PASS: student profiles, semester attendance action, incidents, admin referrals and configurable choices.');

    // Newly approved classroom modules and local teacher tools.
    for(const route of ['attendance-overview','student-support','follow-ups']){
      await openRoute(page,'data-nav',''+route+'');
      assert(await page.locator(route==='student-support'?'[data-rf-support-inbox]':'.rf-module-root').isVisible(),'Module failed to render: '+route);
    }
    await openRoute(page,'data-nav','classroom-management');
    const classroomDialog=page.getByRole('dialog',{name:'Classroom Management'});
    await classroomDialog.getByRole('searchbox',{name:'Search for a student'}).waitFor();
    await classroomDialog.getByRole('button',{name:'Cancel',exact:true}).click();
    await openRoute(page,'data-nav','follow-ups');
    await page.locator('#rf-followup-form [name="title"]').fill('Fictional follow-up');
    await page.locator('#rf-followup-form button:not([type=button])').first().click();
    const createdFollowup = page.locator('.rf-module-task').filter({
      has: page.getByText('Fictional follow-up', { exact: true })
    });
    await createdFollowup.waitFor({state:'visible'});
    assert.equal(await createdFollowup.count(),1,'Expected exactly one newly created follow-up');
    assert(await createdFollowup.getByRole('button',{name:'Complete',exact:true}).isVisible());
    await createdFollowup.getByRole('button',{name:'Complete',exact:true}).click();
    assert(await createdFollowup.getByRole('button',{name:'Reopen',exact:true}).isVisible(),
      'The newly created follow-up should be completed');
    assert.equal(await createdFollowup.evaluate(task=>task.classList.contains('complete')),true);
    await openRoute(page,'data-nav','finder');
    assert.equal(await page.locator('.rf-compact-tabs').count(),0,'Class Finder remains a standalone page');
    assert.equal(await page.locator('[data-nav="seating-plans"],[data-nav="class-lists"]').count(),0,'Retired navigation stays absent');
    await signOut(page);
    await logIn(page,'admin','admin','.v31-admin');
    await openRoute(page,'data-admin-page','teacher-modules');
    await page.locator('[data-rf-module-toggle="attendance-overview"]').click();
    await openRoute(page,'data-admin-page','timetable');
    const exceptionPanel=page.locator('.rf-exception-management');
    await exceptionPanel.locator(':scope > summary').click();
    assert(await exceptionPanel.locator('#rf-exception-form').isVisible(),'Scheduling exception form opens independently of supervision');
    await page.locator('#rf-exception-form [name="title"]').fill('Fictional assembly');
    await page.locator('#rf-exception-form [name="category"]').selectOption('Assembly');
    await page.locator('#rf-exception-form [name="date"]').fill('2026-01-01');
    await page.locator('#rf-exception-form [name="end"]').fill('2027-12-31');
    await page.locator('#rf-exception-form button[type="submit"]').click();
    assert.match(await exceptionPanel.innerText(),/Fictional assembly/);
    assert(await exceptionPanel.locator('#rf-exception-form').isVisible(),'Exception form remains open after saving');
    await signOut(page);
    await logIn(page,'swilliams','swilliams');
    assert.equal(await page.locator('[data-nav="attendance-overview"]').count(),0,'Administrator-hidden module stays absent');
    await openRoute(page,'data-nav','timetable');
    assert.match(await page.locator('.rf-scheduling-notices').innerText(),/Fictional assembly/);
    console.log('PASS: teacher modules, follow-up completion, standalone Class Finder, admin visibility and contextual scheduling exceptions.');
    await signOut(page);
    await logIn(page,'admin','admin','.v31-admin');
    await openRoute(page,'data-admin-page','teacher-modules');
    await page.locator('[data-rf-module-toggle="attendance-overview"]').click();
    await signOut(page);
    await logIn(page,'swilliams','swilliams');

    // A real browser renders the full Monday-Friday timetable for any 2026 term week.
    await openRoute(page,'data-nav','timetable');
    await page.locator('[data-timetable-view="week"]').first().click();
    const scheduleDate = page.locator('input[data-date]').first();
    await scheduleDate.fill('2026-03-09');
    await scheduleDate.dispatchEvent('change');
    const days = page.locator('.timetable-day');
    assert.equal(await days.count(), 5, 'Week view should show all weekdays');
    const requiredPeriodPattern = /^(Home group|Period [1-5])$/;
    for (let day = 0; day < 5; day++) {
      const panel = days.nth(day);
      assert.equal(await panel.locator('.day-lesson').count(), 6,
        'Each weekday should have one home group, four English classes and one preparation period');
      const periodNames = await panel.locator('.lesson-time span').allInnerTexts();
      assert(periodNames.every(x => requiredPeriodPattern.test(x)), 'Unexpected timetable period');
      assert.equal(new Set(periodNames).size, 6, 'Teacher has overlapping periods');
      assert.equal(await panel.locator('.rf-planning-slot').count(), 1,
        'Each full timetable weekday needs one preparation period');
    }

    // The actual lesson card travels from the day geometry to its matching week slot.
    await page.setViewportSize({width:1920,height:1200});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator('[data-timetable-view="day"]').click();
    await page.emulateMedia({reducedMotion:'no-preference'});
    const morphResult = await page.evaluate(() => {
      const card = document.querySelector('.rf-timetable-workspace .rf-timetable-card[data-timetable-class="ENG071A"]');
      const key = card.dataset.rfMotion;
      const rect = el => { const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}; };
      const source = rect(card);
      document.querySelector('[data-timetable-view="week"]').click();
      const flight = [...document.querySelectorAll('.rf-morph-card[data-rf-motion]')].find(el=>el.dataset.rfMotion===key);
      const target = [...document.querySelectorAll('.rf-timetable-workspace .rf-timetable-card')].find(el=>el.dataset.rfMotion===key);
      if(!flight||!target)return {missing:true};
      const animation=flight.getAnimations()[0];animation.pause();
      animation.currentTime=0;const first=rect(flight);
      animation.currentTime=115;const middle=rect(flight);
      animation.currentTime=760;const last=rect(flight);
      return {source,first,middle,last,destination:rect(target),hidden:target.style.visibility,key};
    });
    assert(!morphResult.missing, 'Expected travelling card outside timetable grid');
    const near = (a,b) => ['x','y','w','h'].every(k=>Math.abs(a[k]-b[k])<2);
    assert(near(morphResult.source,morphResult.first), 'Morph starts at exact day card geometry');
    assert(morphResult.middle.w < morphResult.first.w && morphResult.middle.w > morphResult.destination.w, 'Card physically shrinks in flight');
    assert(near(morphResult.last,morphResult.destination), 'Morph ends in exact weekly slot');
    assert.equal(morphResult.hidden,'hidden','Destination stays hidden until the card lands');
    await page.evaluate(async()=>{const layer=document.querySelector('.rf-morph-layer');if(layer){const animations=layer.getAnimations({subtree:true});for(const a of animations)a.finish();await Promise.allSettled(animations.map(a=>a.finished));}});
    await page.locator('.rf-morph-layer').waitFor({state:'detached'});
    const reverse = await page.evaluate(key => {
      const source = [...document.querySelectorAll('.rf-timetable-workspace .rf-timetable-card')].find(el=>el.dataset.rfMotion===key);
      const width=source.getBoundingClientRect().width;
      document.querySelector('[data-timetable-view="day"]').click();
      const flight=[...document.querySelectorAll('.rf-morph-card[data-rf-motion]')].find(el=>el.dataset.rfMotion===key);
      if(!flight)return {missing:true};
      const a=flight.getAnimations()[0];a.pause();a.currentTime=115;const middle=flight.getBoundingClientRect().width;
      a.currentTime=760;const end=flight.getBoundingClientRect().width;
      return {width,middle,end};
    },morphResult.key);
    assert(!reverse.missing && reverse.middle>reverse.width && reverse.end>reverse.middle,'Week card expands into Day view');
    await page.evaluate(async()=>{const layer=document.querySelector('.rf-morph-layer');if(layer){const animations=layer.getAnimations({subtree:true});for(const a of animations)a.finish();await Promise.allSettled(animations.map(a=>a.finished));}});
    await page.locator('.rf-morph-layer').waitFor({state:'detached'});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator('[data-timetable-view="week"]').click();
    assert.equal(await page.locator('.rf-morph-layer').count(),0,'Reduced motion bypasses travelling cards');

    // Keep the full schedule accessible at all tested viewport sizes; the stable grid intentionally scrolls rather than compressing lesson cards.
    // Turn motion off for geometry measurements so transient transforms do not affect overflow.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const size of [{ width: 1920, height: 1200 }, { width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1180, height: 820 }, { width: 1024, height: 768 }, { width: 820, height: 1180 }, { width: 768, height: 1024 }]) {
      await page.setViewportSize(size);
      for (const mode of ['week', 'day']) {
        await page.locator('[data-timetable-view="' + mode + '"]').click();
        const geometry = await page.locator('.rf-timetable-workspace').evaluate(workspace => {
          const main = workspace.closest('main');
          const scroll = workspace.querySelector('.rf-week-scroll');
          const bounds = main.getBoundingClientRect();
          const cards = [...workspace.querySelectorAll('.rf-timetable-card')];
          const grid=scroll?.querySelector('.rf-week-grid');
          const scrollRect=scroll?.getBoundingClientRect();
          return {
            cardCount: cards.length,
            mainHorizontalOverflow: main.scrollWidth-main.clientWidth,
            mainScroll: getComputedStyle(main).overflowY,
            scrollWidth:scroll?.clientWidth||0,
            scrollHeight:scroll?.clientHeight||0,
            weekOverflowX:scroll?getComputedStyle(scroll).overflowX:'',
            weekOverflowY:scroll?getComputedStyle(scroll).overflowY:'',
            contained:!scrollRect||scrollRect.left>=bounds.left-3&&scrollRect.right<=bounds.right+3,
            gridContainsCards:!grid||cards.every(c=>{const a=c.getBoundingClientRect(),b=grid.getBoundingClientRect();return a.left>=b.left-3&&a.right<=b.right+3&&a.top>=b.top-3&&a.bottom<=b.bottom+3}),
            visibleCards:cards.every(c=>c.getBoundingClientRect().width>0&&c.getBoundingClientRect().height>0)
          };
        });
        assert.equal(geometry.cardCount, mode === 'week' ? 30 : 6);
        assert(geometry.mainHorizontalOverflow<=3&&geometry.contained&&geometry.visibleCards,
          mode+' must remain within the page with nonzero card sizes at '+JSON.stringify(size)+': '+JSON.stringify(geometry));
        if(mode==='week')assert(geometry.scrollWidth>0&&geometry.scrollHeight>0&&['auto','scroll'].includes(geometry.weekOverflowX)&&['auto','scroll'].includes(geometry.weekOverflowY)&&geometry.gridContainsCards,
          'Weekly cards must remain inside a reachable scroll grid at '+JSON.stringify(size)+': '+JSON.stringify(geometry));
        else assert(['auto','scroll'].includes(geometry.mainScroll),'Daily schedule must remain scrollable when it cannot fit');
      }
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Term starts in January and historical dates remain navigable.
    await page.locator('[data-timetable-view="day"]').first().click();
    async function viewDate(iso) {
      const field = page.locator('input[data-date]').first();
      await field.fill(iso);
      await field.dispatchEvent('change');
    }
    await viewDate('2026-01-27');
    assert((await page.locator('main').innerText()).includes('ENG071A'),
      'First day of school should show the assigned Year 7 English lesson');
    await viewDate('2026-05-04');
    assert.equal(await page.locator('.timetable-day .day-lesson').count(), 0,
      'Labour Day public holiday must not show any lessons');
    assert((await page.locator('main').innerText()).includes('Labour Day'));
    await viewDate('2026-08-12');
    assert.equal(await page.locator('.timetable-day .day-lesson').count(), 0,
      'Brisbane Show holiday must not show student lessons');
    await viewDate('2026-09-04');
    assert((await page.locator('main').innerText()).includes('Student-free'));
    await viewDate('2026-06-29');
    assert.equal(await page.locator('.timetable-day .day-lesson').count(), 0,
      'School holidays must not show any student lessons');
    await viewDate('2026-11-27');
    assert((await page.locator('main').innerText()).includes('10BH'),
      'Year 10 home group should operate on the finishing day');
    await viewDate('2026-11-30');
    const afterTen = await page.locator('main').innerText();
    assert(!afterTen.includes('10BH') && !afterTen.includes('ENG101B') && !afterTen.includes('ENG101C'),
      'Year 10 lessons should stop after 27 November');
    await viewDate('2026-12-11');
    assert((await page.locator('main').innerText()).includes('ENG071A'),
      'Year 7 should continue through the final school day');

    // The timetable uses "Spare" rather than "Prep", and every attendance
    // page has a clear title, class hierarchy and date-preserving back action.
    await openRoute(page,'data-nav','timetable');
    await viewDate('2026-03-09');
    const spareTitles = await page.locator('.rf-planning-slot h3').allInnerTexts();
    assert.deepEqual(spareTitles, ['Spare'], 'Monday Period 5 should be a Spare');
    assert(!(await page.locator('main').innerText()).includes('Planning & preparation'),
      'Outdated planning/preparation label is still visible');
    assert(!(await page.locator('main').innerText()).includes('10+ minutes after start'),
      'The overdue message should only say Roll overdue');
    const monEnglish = page.locator('[data-timetable-class="ENG081C"]');
    await monEnglish.locator('[data-open-report]').click();
    const hero = page.locator('.rf-example1-hero');
    assert(await hero.isVisible(), 'Example 1 green title bar should be visible');
    assert.equal((await hero.locator('h1').innerText()).trim(),
      'Take Attendance', 'Shared hero must carry the primary page heading');
    const heroGradient = await hero.evaluate(el => getComputedStyle(el).backgroundImage);
    assert(heroGradient.includes('linear-gradient'),
      'Example 1 requires a prominent green title background');
    assert(await page.locator('.page-bar').isHidden(),
      'The shared page heading must not duplicate the attendance title');
    assert.match(await page.locator('#attendance-class-title').innerText(), /ENG081C.*English/,
      'Class identity should be on its own clear strip below the hero');
    assert(await page.locator('.rf-example1-class-row').isVisible(),
      'Separate class heading strip should render');
    const heroText = await hero.innerText();
    assert.match(heroText, /Monday 9 March 2026/);
    assert.match(heroText, /PERIOD 2/);
    assert.match(heroText, /10:15/);
    assert.match(heroText, /Room B17/);
    assert.equal(await page.locator('input[type="date"]').count(), 0,
      'Take Attendance must not offer date changes; use Daily Schedule instead');
    assert.equal(await page.locator('.rf-example1-date-picker').count(), 0,
      'The attendance hero must not show Change date');
    assert.match(heroText, /Monday 9 March 2026/,
      'The chosen attendance date must remain visible');
    assert.equal(await page.locator('[data-class-select]').count(), 0,
      'Take Attendance should not have a Switch class control');
    assert.match(await page.locator('.photo-roll-caption').innerText(), /27 students/,
      'Student count should remain above the attendance grid');
    assert(await page.locator('.student-grid .photo-mark').count() > 20,
      'The attendance photo grid must remain available');
    assert.equal((await page.locator('#attendance-class-title').innerText()).trim(),
      'ENG081C — English', 'The class identity must stay visible after removing the switcher');
    const backButton = page.getByRole('button', { name: 'Back to Daily Schedule' });
    assert(await backButton.isVisible(), 'Back to Daily Schedule must be obvious');
    const backCss = await backButton.evaluate(el => ({
      height: el.offsetHeight,
      width: el.offsetWidth,
      headerHeight: el.parentElement.clientHeight,
      borderWidth: getComputedStyle(el).borderInlineEndWidth,
      leftInset: el.getBoundingClientRect().left - el.parentElement.getBoundingClientRect().left
    }));
    assert(backCss.height >= 44 && backCss.width >= 44 && backCss.borderWidth !== '0px',
      'The back rail provides a large, separated tap target');
    assert.equal(backCss.height,backCss.headerHeight,'The back rail spans the header height');
    assert(Math.abs(backCss.leftInset)<1,'The overdue roll rail sits flush with the left edge of the header');
    assert(await backButton.evaluate(el => el.closest('.rf-example1-hero') !== null),
      'Back to Daily Schedule must sit inside the green header');
    await backButton.click();
    assert.equal((await page.locator('.page-bar h1').innerText()).trim(), 'Daily Schedule');
    assert.match(await page.locator('#dayScheduleTitle').innerText(), /^(?:Lessons|Schedule) for selected date$/,
      'Historical daily schedule heading should not say Today');
    assert.equal(await page.locator('input[data-date]').first().inputValue(), '2026-03-09',
      'Back navigation must preserve the selected historical date');
    assert(await page.locator('input[data-date]').first().isVisible(),
      'Daily Schedule must keep the date picker for changing attendance dates');

    // Class Finder details should show multiple lessons, not the stale
    // single-day seed for the 2026 fictional weekly timetable.
    await openRoute(page,'data-nav','finder');
    const finderSearch = page.locator('[data-rfw-results]');
    assert(await finderSearch.count(), 'Shared Class Finder should render');
    assert.equal(await page.locator('.page-bar h1').innerText(),'Class Finder');
    const searchByClass=page.getByRole('searchbox',{name:'Search classes by code, name, subject or teacher'});
    const classDirectory=page.locator('.rf-class-workspace');
    assert.equal(await classDirectory.locator('select,[data-rfw-browse],[data-rfw-mode]').count(),0,'Class Finder uses search and list results only');
    await searchByClass.fill('MAT072D');
    const classResult=page.locator('[data-rfw-class="MAT072D"]');
    await classResult.press('Enter');
    const actions=page.getByRole('dialog',{name:'Class actions',exact:true});
    assert.deepEqual(await actions.locator('button:not([data-master-lesson=close])').allTextContents(),['Pin to Supervisions','Change room','Mark roll']);
    await page.keyboard.press('Escape');
    await actions.waitFor({state:'detached'});
    assert(await classResult.evaluate(el=>el===document.activeElement),'Class results keep keyboard focus when the actions close');
    assert.equal(await searchByClass.inputValue(),'MAT072D');
    await page.getByRole('button',{name:'Open class record for MAT072D'}).click();
    const classRecord=page.getByRole('dialog',{name:/^MAT072D/});
    await classRecord.getByRole('tab',{name:'Timetable',exact:true}).click();
    assert(await classRecord.locator('#rfw-panel tbody tr').count()>1,'Class profile must show multiple dated weekly lessons');
    await page.keyboard.press('Escape');
    await classRecord.waitFor({state:'detached'});
    assert.equal(await searchByClass.inputValue(),'MAT072D');

    // Printing is available for Sarah’s authorised rosters.
    await searchByClass.fill('ENG071A');
    await page.locator('[data-rfw-class="ENG071A"]').press('Enter');
    await actions.getByRole('button',{name:'Print roll',exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await actions.waitFor({state:'detached'});

    await openRoute(page,'data-nav','movements');
    const movementTab = id => page.locator('[data-service-kind=movements] [data-service-tab="'+id+'"]');
    const movementRows = () => page.locator('[data-service-kind=movements] [data-service-results] tbody');
    const openIssue = async () => {
      const button = page.locator('[data-movement-issue]');
      if (await button.getAttribute('aria-expanded') === 'false') await button.click();
    };
    const historyDate = async date => {
      await movementTab('history').click();
      for (const key of ['from','to']) await page.locator('[data-service-filter="'+key+'"]').fill(date);
    };
    assert.equal(await page.locator('.rf-workspace-heading h1').innerText(),'↔ Student Movements');
    assert.equal(await page.getByRole('heading',{name:/Student Movements/}).count(),1);
    assert.deepEqual(await page.locator('[data-service-kind=movements] [role=tab]').allTextContents(),['Live','History']);
    assert.equal(await movementTab('active').getAttribute('aria-selected'),'true');
    assert.match(await page.locator('[data-service-results]').innerText(),/No students currently out/);
    assert(!(await page.locator('#movementStudentSearch').isVisible()));
    assert.equal(await page.locator('.rf-movement-stat').count(),0);
    const passDialog = page.getByRole('dialog',{name:'Issue a pass'});
    await openIssue();
    assert(await passDialog.isVisible());
    assert(await page.locator('.rf-movement-results').isVisible());
    assert(await page.locator('#movementStudentSearch').evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Escape');
    await passDialog.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.hasAttribute('data-movement-issue'));
    await openIssue();
    await passDialog.getByRole('button',{name:'Cancel',exact:true}).click();
    await passDialog.waitFor({state:'hidden'});


    const dateParts = Object.fromEntries(new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Brisbane', year: 'numeric', month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date()).map(part => [part.type, part.value]));
    const today = dateParts.year + '-' + dateParts.month + '-' + dateParts.day;
    const samples = await page.evaluate(() => {
      const key = Object.keys(localStorage).find(x => x.startsWith('rollflow_workspace_swilliams_'));
      const stored = JSON.parse(localStorage.getItem(key) || '{}');
      return stored.sampleMovementHistory || [];
    });
    assert(samples.length >= 50 && samples.length < 150,
      'Sample movement history should be varied, not generated for every student');
    assert(samples.every(m => m.sample && m.returnedAt && m.minutes > 0 &&
      m.id.startsWith('rf-fictional-2026-')), 'Samples must all be visibly completed fictional visits');
    const countsByStudent = Object.values(samples.reduce((acc, m) => {
      acc[m.studentId] = (acc[m.studentId] || 0) + 1; return acc;
    }, {}));
    assert(Math.max(...countsByStudent) >= 12, 'At least one fictional student should use services frequently');
    assert(Math.min(...countsByStudent) === 1, 'Some fictional students should only have one visit');
    assert(new Set(samples.map(m => m.destination)).size === 4,
      'Include a variety of destinations');
    const newestSampleDate = samples.map(m => m.date).sort().at(-1);
    await historyDate(newestSampleDate);
    assert.match(await movementRows().innerText(), /Training record/);
    assert.equal(await page.locator('[data-service-action=return-pass]').count(),0);

    async function choosePass(destination) {
      await openIssue();
      const change=page.locator('[data-rf-move-clear]');if(await change.count())await change.click();
      assert(await passDialog.getByRole('heading',{name:'Find a student'}).isVisible());
      await page.locator('#movementStudentSearch').fill('S7001');
      await page.locator('[data-movement-choice="S7001"]').click();
      await page.locator('[data-rf-move-dest="'+destination+'"]').click();
      assert.equal(await page.locator('#movementDestination').inputValue(),destination);
    }
    await choosePass('Library');
    assert(await passDialog.getByRole('heading',{name:'Confirm movement pass'}).isVisible());
    assert.equal(await movementTab('history').getAttribute('aria-selected'),'true');
    assert(await page.locator('#movementIssueButton').isEnabled());
    await page.locator('#movementIssueButton').click();
    await passDialog.waitFor({state:'hidden'});
    assert.equal(await movementTab('active').getAttribute('aria-selected'),'true');
    assert.match(await page.locator('.rf-movement-toolbar').innerText(),/1 student currently out/);
    assert.match(await movementRows().innerText(),/Library/);
    assert.equal(await page.locator('[data-service-action=return-pass]').count(),1);
    const livePass = await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('rollflow_teacher_swilliams_2026_v1') || '{}');
      return stored.movements?.at(-1);
    });
    assert(livePass?.departedISO && !Number.isNaN(Date.parse(livePass.departedISO)),
      'New service passes need a real departure timestamp for duration');
    assert.equal(typeof livePass.session, 'string',
      'Store the actual Care/Period session on newly issued services');
    assert(livePass?.time, 'The service visit must record a readable departure time');
    await historyDate(today);
    const issuedRow = movementRows().locator('tr').filter({hasText:'S7001'}).first();
    await issuedRow.locator('[data-rf-view-day="S7001"]').click();
    assert.match(await page.locator('.rf-day-selected-student').innerText(), /S7001/);
    assert.match(await page.locator('#rf-day-period-result').innerText(), /Library/);
    assert.match(await page.locator('#rf-day-period-result').innerText(), /Currently out/);
    assert.equal(await page.locator('#rf-movements-date').inputValue(), today);
    await page.locator('[data-movement-filters] summary').click();
    await page.locator('[data-service-filter=status]').selectOption('Returned');
    assert.equal(await page.locator('[data-service-action=return-pass]').count(),0);
    await page.locator('[data-service-filter=status]').selectOption('Out');
    assert.equal(await page.locator('[data-service-action=return-pass]').count(),1);
    await page.locator('[data-service-filter=status]').selectOption('');
    await page.locator('[data-service-action=return-pass]').click();
    assert.match(await page.locator('#rf-day-period-result').innerText(), /Returned/);
    await movementTab('active').click();
    assert.match(await page.locator('[data-service-results]').innerText(),/No students currently out/);
    await movementTab('history').click();
    const studentDaySection = page.locator('.rf-day-review');
    assert(await studentDaySection.isVisible());
    await page.locator('[data-rf-day-clear]').click();
    assert.deepEqual(await page.locator('.rf-day-period-table tbody th strong').allInnerTexts(),
      ['Care class','Period 1','Period 2','Period 3','Period 4']);
    assert.equal(await page.locator('.rf-day-period-cell').count(), 5);
    assert((await page.locator('.rf-day-period-cell').allInnerTexts()).every(text => text.trim() === ''),
      'No student selected: all template cells must be visually blank');

    await page.locator('#rf-day-student-search').fill('S18030');
    assert.equal(await page.locator('[data-rf-day-student="S18030"]').count(), 1,
      'The new search should offer matching student IDs');
    await page.locator('#rf-day-student-search').press('Enter');
    assert.match(await page.locator('.rf-day-selected-student').innerText(), /Daniel Murphy/);
    assert((await page.locator('.rf-day-period-cell').allInnerTexts()).every(text => text.trim() === ''),
      'A student with no movements must have five blank sessions');

    const sampleInPeriodOne = samples.find(m => m.studentId === 'S7001' &&
      m.date !== today && /^9:\d{2} am$/.test(m.time));
    assert(sampleInPeriodOne, 'Expected a fictional Year 7 visit in Period 1');
    await page.locator('#rf-movements-date').fill(sampleInPeriodOne.date);
    await page.locator('#rf-movements-date').dispatchEvent('change');
    assert.match(await page.locator('.rf-day-selected-student').innerText(), /Daniel Murphy/,
      'Selecting another date should preserve the selected student');
    assert((await page.locator('.rf-day-period-cell').allInnerTexts()).every(text => text.trim() === ''),
      'The period view must filter on the selected date');
    assert(await page.locator('.rf-day-quick-picks').isVisible(),
      'Students with service movements on this date must be directly selectable');
    assert(await page.locator('.rf-day-quick-pick[data-rf-day-quick-student="S7001"]').isVisible());
    await historyDate(sampleInPeriodOne.date);
    const logVisitRow = movementRows().locator('tr').filter({hasText:'S7001'}).first();
    assert(await logVisitRow.locator('[data-rf-view-day="S7001"]').isVisible(),
      'A recorded service visit should offer View in template from the Movement log');
    await logVisitRow.locator('[data-rf-view-day="S7001"]').click();
    assert.match(await page.locator('.rf-day-selected-student').innerText(), /S7001/);
    assert.match(await page.locator('.rf-day-visit-count').innerText(), /1 recorded service visit/);
    const p1 = page.locator('[data-rf-day-period="p1"] .rf-day-period-cell');
    assert.match(await p1.innerText(), new RegExp(sampleInPeriodOne.destination));
    assert.match(await p1.innerText(), /Training record/);
    for (const periodId of ['care','p2','p3','p4']) {
      assert.equal((await page.locator('[data-rf-day-period="' + periodId + '"] .rf-day-period-cell')
        .innerText()).trim(), '', periodId + ' should remain blank without a visit');
    }
    await page.locator('#rf-movements-date').fill('2026-12-24');
    await page.locator('#rf-movements-date').dispatchEvent('change');
    assert.match(await page.locator('.rf-day-selected-student').innerText(), /S7001/);
    assert((await page.locator('.rf-day-period-cell').allInnerTexts()).every(text => text.trim() === ''),
      'The template must show no visits on a date without records');

    // Simulate multiple completed visits on one school day in browser-only
    // fictional attendance storage. This must never invent "present" marks.
    await page.evaluate(() => {
      const key = 'rollflow_teacher_swilliams_2026_v1';
      const stored = JSON.parse(localStorage.getItem(key) || '{}');
      const stamp = '2026-03-09';
      const example = [
        ['care', '8:40 am', 'Library', '8:46 am'],
        ['p1-a', '9:15 am', 'Toilet', '9:21 am'],
        ['p1-b', '9:42 am', 'Student services', '9:54 am'],
        ['p4', '1:31 pm', 'School office', '1:44 pm'],
        ['other', '3:05 pm', 'Library', '3:12 pm']
      ].map(([id,time,destination,returnedAt]) => ({
        id:'period-template-test-' + id,studentId:'S18030',
        date:stamp,time,destination,returnedAt
      }));
      stored.movements=[...(stored.movements||[]),...example];
      localStorage.setItem(key,JSON.stringify(stored));
    });
    await page.reload();
    await openRoute(page,'data-nav','movements');
    await historyDate('2026-03-09');
    const loggedRow = movementRows().locator('tr').filter({hasText:'S18030'}).first();
    await loggedRow.locator('[data-rf-view-day="S18030"]').click();
    assert.match(await page.locator('.rf-day-visit-count').innerText(), /5 recorded service visits/);
    assert.equal(await page.locator('[data-rf-day-period="care"] .rf-day-movement-entry').count(),1);
    assert.equal(await page.locator('[data-rf-day-period="p1"] .rf-day-movement-entry').count(),2,
      'Show multiple movements within the same period, not just the first');
    assert.equal(await page.locator('[data-rf-day-period="p2"] .rf-day-movement-entry').count(),0);
    assert.equal(await page.locator('[data-rf-day-period="p3"] .rf-day-movement-entry').count(),0);
    assert.equal(await page.locator('[data-rf-day-period="p4"] .rf-day-movement-entry').count(),1);
    assert.match(await page.locator('.rf-day-outside-periods').innerText(), /3:05 pm/,
      'Keep movements outside Care–Period 4 visible without misclassifying them');
    assert.match(await page.locator('[data-rf-day-period="p1"]').innerText(), /9:15 am.*Toilet|Toilet.*9:15 am/s);
    await page.locator('#rf-movements-date').fill('2026-03-10');
    await page.locator('#rf-movements-date').dispatchEvent('change');
    assert((await page.locator('.rf-day-period-cell').allInnerTexts()).every(text => text.trim() === ''),
      'Movements from a different date must not appear in this day template');
    await page.locator('[data-rf-day-clear]').click();
    assert.equal(await page.locator('#rf-day-student-search').inputValue(),'');
    assert((await page.locator('.rf-day-period-cell').allInnerTexts()).every(text => text.trim() === ''),
      'Clearing the selected student must return to an empty day template');

    // The app must use distinct attendance and workspace stores.
    const keys = await page.evaluate(() => Object.keys(localStorage));
    assert(keys.some(key => key.startsWith('rollflow_workspace_swilliams_')),
      'Sarah-specific workspace did not initialise');
    await signOut(page);
    await page.locator('#demo-login-form').waitFor();

    await logIn(page, 'teacher', 'teacher');
    assert.equal((await page.locator('.top-user > span').textContent()).trim(), 'Alex Morgan');
    assert.equal(await page.locator('.permanent-sidebar [data-nav="classes"]').count(), 0, 'My Classes must not appear in the menu');
    assert.equal(await page.locator('.permanent-sidebar [data-nav="roll"]').count(), 0, 'Mark Attendance must not appear in the menu');
    await openRoute(page,'data-nav','finder');
    assert.equal(await page.locator('[data-teacher-scope]').count(), 0, 'Class Finder must not show the scope selector');
    assert.equal(await page.locator('.page-right .tag').count(),0,'Class count badge removed');
    const mathsOwned=[];
    for(const code of ['MAF102A','ENG071A']){
      await page.locator('#finderQuery').fill(code);
      if(await page.locator('[data-rfw-class="'+code+'"][data-my-class="true"]').count())mathsOwned.push(code);
    }
    const mathsClasses=mathsOwned.join(' ');
    assert(mathsClasses.includes('MAF102A'), 'Default teacher class missing');
    assert(!mathsClasses.includes('ENG071A'), 'Default teacher inherited Sarah class');

    await signOut(page);
    await page.locator('#demo-login-form').waitFor();
    await logIn(page, 'admin', 'admin', '.v31-admin');
    assert(await page.locator('.v31-admin').count(), 'Admin demo login broke');

    // Admin-managed destinations must persist in this browser, be shared
    // between demo roles, and never mutate historical movement records.
    assert.equal(await page.locator('.rf-training-notice').count(),0,'Persistent workspace banner remains removed');
    for (const id of ['relief', 'notices']) {
      assert.equal(await page.locator('.nav-primary [data-admin-page="' + id + '"]').count(), 0, 'Unimplemented menu item must not be offered: ' + id);
    }
    await openRoute(page,'data-admin-page','staff');
    assert.equal(await page.locator('[data-admin-reset]').count(), 0, 'No simulated password reset control');
    // Search-first: no directory records until a specific filter/search is chosen.
    const staffFinder=page.locator('.rf-staff-finder');
    assert.equal(await staffFinder.locator('[data-rfsf-pick]').count(),0);
    await staffFinder.locator('[data-rfsf-summary=active]').click();
    for (const mode of ['list','table']) {
      await staffFinder.locator('[data-rfsf-mode="'+mode+'"]').click();
      for (const id of ['STF001','STF002','STF003']) {
        await staffFinder.locator('[data-rfsf-pick="'+id+'"]').click();
        await staffFinder.locator('[data-rfsf-tab=account]').click();
        assert.equal(await staffFinder.getByText('Built-in training access',{exact:true}).count(),1);
        assert.equal(await staffFinder.locator('[data-admin-toggle="'+id+'"]').count(),0,'Built-in staff must not be deactivatable: '+id);
        await staffFinder.locator('.rfsf-profile-actions [data-admin-edit="'+id+'"]').click();
        assert(await page.locator('#v31-preview-staff [name="username"]').evaluate(el=>el.readOnly),'Built-in username must be protected: '+id);
        assert(await page.locator('#v31-preview-staff [name="role"]').isDisabled(),'Built-in role must be protected: '+id);
        assert(await page.locator('#v31-preview-staff [name="active"]').isDisabled(),'Built-in active status must be protected: '+id);
        await page.locator('#v31-preview-staff [data-admin-cancel]').click();
        await staffFinder.locator('[data-rfsf-back]').click();
      }
      await staffFinder.locator('[data-rfsf-pick=STF004]').click();
      await staffFinder.locator('[data-rfsf-tab=account]').click();
      assert.equal(await staffFinder.locator('[data-admin-toggle=STF004]').count(),1,'Ordinary activation control remains available');
      await staffFinder.locator('[data-rfsf-back]').click();
    }
    await openRoute(page,'data-admin-page','movements');
    await movementTab('destinations').click();
    assert.equal((await page.locator('#rf-admin-destinations-title').innerText()).trim(),
      'Manage movement destinations');
    assert.equal(await page.locator('.rf-admin-destination-item').count(), 4,
      'The four defaults should be available initially');
    await page.locator('#rf-new-movement-destination').fill('Wellbeing Centre');
    await page.locator('#rf-add-movement-destination button[type="submit"]').click();
    assert.equal(await page.locator('.rf-admin-destination-item').count(), 5);
    assert(await page.getByRole('button', {name:'Remove Wellbeing Centre'}).isVisible());
    assert((await page.evaluate(() =>
      JSON.parse(localStorage.getItem('rollflow_demo_movement_destinations_v1'))
    )).includes('Wellbeing Centre'), 'New destination was not saved');
    await page.reload();
    await openRoute(page,'data-admin-page','movements');
    await movementTab('destinations').click();
    assert(await page.getByRole('button', {name:'Remove Wellbeing Centre'}).isVisible(),
      'Admin destination changes should survive a reload');

    await page.locator('#rf-new-movement-destination').fill('wellbeing centre');
    await page.locator('#rf-add-movement-destination button[type="submit"]').click();
    assert.equal(await page.locator('.rf-admin-destination-item').count(), 5,
      'Duplicate destination should be rejected case-insensitively');
    assert.match(await page.locator('.v31-message').innerText(), /already exists/i);

    await page.locator('#rf-new-movement-destination').fill('Bad <tag>');
    await page.locator('#rf-add-movement-destination button[type="submit"]').click();
    assert.equal(await page.locator('.rf-admin-destination-item').count(), 5,
      'HTML-like destination names must be rejected');

    await signOut(page);
    await page.locator('#demo-login-form').waitFor();
    await logIn(page, 'swilliams', 'swilliams');
    await openRoute(page,'data-nav','movements');
    await choosePass('Wellbeing Centre');
    assert.equal(await page.locator('#movementDestination').inputValue(),'Wellbeing Centre',
      'Teacher should see the new administrator destination');
    assert.equal(await page.locator('[data-rf-remove-movement-destination]').count(), 0,
      'Teacher page must not expose admin removal controls');

    await page.locator('#movementIssueButton').click();
    assert.equal(await page.locator('[data-service-action=return-pass]').count(), 1,
      'New destination needs to work with the existing live pass action');
    await page.locator('[data-service-action=return-pass]').click();
    await historyDate(today);
    assert.match(await movementRows().innerText(), /Wellbeing Centre/);

    await signOut(page);
    await page.locator('#demo-login-form').waitFor();
    await logIn(page, 'admin', 'admin', '.v31-admin');
    await openRoute(page,'data-admin-page','movements');
    await movementTab('destinations').click();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', {name:'Remove Wellbeing Centre'}).click();
    assert.equal(await page.locator('.rf-admin-destination-item').count(), 4);
    assert.equal(await page.getByRole('button', {name:'Remove Wellbeing Centre'}).count(), 0);
    assert(!(await page.evaluate(() =>
      JSON.parse(localStorage.getItem('rollflow_demo_movement_destinations_v1'))
    )).includes('Wellbeing Centre'));

    await signOut(page);
    await page.locator('#demo-login-form').waitFor();
    await logIn(page, 'swilliams', 'swilliams');
    await openRoute(page,'data-nav','movements');
    await historyDate(today);
    assert.match(await movementRows().innerText(), /Wellbeing Centre/,'Returned passes keep their destination after deletion');
    await openIssue();
    await page.locator('#movementStudentSearch').fill('S7001');
    await page.locator('[data-movement-choice="S7001"]').click();
    assert.equal(await page.locator('[data-rf-move-dest="Wellbeing Centre"]').count(), 0,
      'Removed destination must not be selectable for new passes');

    await page.locator('[data-rf-move-dest="Library"]').click();
    await page.evaluate(() => {
      document.getElementById('movementDestination').value = 'Wellbeing Centre';
    });
    const savedPasses = () => page.evaluate(() => JSON.parse(localStorage.getItem('rollflow_teacher_swilliams_2026_v1')).movements.length);
    const beforeInvalid = await savedPasses();
    await page.locator('#movementIssueButton').click();
    assert.equal(await savedPasses(), beforeInvalid,
      'A stale/forged removed destination should not create a pass');
    assert.match(await passDialog.getByRole('alert').innerText(),/available destination/);
    await passDialog.getByRole('button',{name:'Cancel',exact:true}).click();
    await passDialog.waitFor({state:'hidden'});

    // Exercise visible teacher/admin navigation across representative desktop and iPad sizes.
    async function assertWorkspaceFits(label, selector) {
      const result = await page.locator(selector).first().evaluate(main => {
        const r = main.getBoundingClientRect();
        return { left:r.left, right:r.right, bottom:r.bottom, width:innerWidth, height:innerHeight,
          xOverflow:main.scrollWidth-main.clientWidth };
      });
      assert(result.left >= -3 && result.right <= result.width+3 && result.bottom <= result.height+3,
        label+' workspace exceeds viewport: '+JSON.stringify(result));
      assert(result.xOverflow <= 3, label+' page has horizontal overflow: '+JSON.stringify(result));
    }
    const deviceSizes = [{width:1920,height:1200},{width:1024,height:768},{width:768,height:1024},{width:820,height:1180}];
    for (const size of deviceSizes) {
      await page.setViewportSize(size);
      for (const route of ['home','timetable','finder','search','movements','alerts','profile','preferences','help','attendance-overview','classroom-management','student-support','follow-ups']) {
        await openRoute(page,'data-nav',route);
        if(route==='classroom-management'){
          const bounds=await classroomDialog.boundingBox();
          assert(bounds&&bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=size.width&&bounds.y+bounds.height<=size.height,'Classroom popup exceeds viewport');
          await classroomDialog.getByRole('button',{name:'Close',exact:true}).click();
        }
        await assertWorkspaceFits('Teacher '+route+' '+JSON.stringify(size), '.content-shell>.main');
      }
    }
    await signOut(page);
    await logIn(page, 'admin', 'admin', '.v31-admin');
    for (const size of deviceSizes) {
      await page.setViewportSize(size);
      for (const route of ['dashboard','staff','students','classes','timetable','master','movements','student-actions','teacher-modules','roles','data','oneschool','audit']) {
        await openRoute(page,'data-admin-page',route);
        await assertWorkspaceFits('Admin '+route+' '+JSON.stringify(size), '.v31-content>main');
      }
    }

    // A previous submission is corrected in place, keeping the date, receipt and audit.
    const past = await browser.newPage({viewport:{width:1440,height:900}});
    await past.clock.setFixedTime(new Date('2026-12-07T01:30:00Z'));
    await past.addInitScript(()=>{
      const key='rollflow_teacher_2026_v1',roll='2026-11-25|MAT092M|2';
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
        marks:{[roll]:{S9001:'P',S9002:'A'}},
        submitted:{[roll]:{by:'Alex Morgan',at:'2026-11-25T01:00:00Z',period:'2'}}
      }));
    });
    await past.goto(url);
    await logIn(past,'teacher','teacher');
    await past.locator('[data-timetable-class="MAT082M"]').waitFor();
    await past.locator('input[data-date]').first().fill('2026-11-25');
    const lesson=past.locator('[data-timetable-class="MAT092M"][data-timetable-date="2026-11-25"]');
    await lesson.getByRole('button',{name:/View roll/}).click();
    const mark=past.locator('[data-photo-mark="S9001"]');
    assert(await mark.isDisabled(),'Older rolls open locked');
    await past.getByRole('button',{name:'Edit roll',exact:true}).click();
    assert.match(await mark.getAttribute('aria-label'),/Present/);
    await mark.click();
    await mark.click();
    assert.match(await mark.getAttribute('aria-label'),/Late/);
    assert.equal(await past.getByRole('dialog',{name:'Edit submitted roll'}).count(),0);
    await past.getByRole('button',{name:'Save changes',exact:true}).click();
    const prompt=past.locator('.rf-roll-reason:popover-open');
    await prompt.getByRole('button',{name:'Student arrived late'}).click();
    const reason=prompt.getByLabel('Correction reason');
    assert.equal(await reason.inputValue(),'Student arrived late');
    await reason.fill('Late arrival confirmed.');
    await prompt.getByRole('button',{name:'Save correction'}).click();
    await prompt.waitFor({state:'hidden'});
    const updated=await past.evaluate(()=>JSON.parse(localStorage.getItem('rollflow_teacher_2026_v1')));
    const key='2026-11-25|MAT092M|2';
    assert.deepEqual(updated.marks[key],{S9001:'L',S9002:'A'});
    assert.equal(updated.submitted[key].at,'2026-11-25T01:00:00Z');
    assert.equal(updated.submitted[key].corrections[0].reason,'Late arrival confirmed.');
    await past.getByRole('button',{name:'Back to Daily Schedule'}).click();
    assert.equal(await past.locator('input[data-date]').first().inputValue(),'2026-11-25');
    await past.reload();
    await past.locator('input[data-date]').first().fill('2026-11-25');
    await lesson.getByRole('button',{name:/View roll/}).click();
    assert.match(await mark.getAttribute('aria-label'),/Late/);
    assert(await mark.isDisabled());
    await past.clock.setFixedTime(new Date('2026-11-25T03:00:00Z'));
    await past.getByRole('button',{name:'Back to Daily Schedule'}).click();
    await lesson.getByRole('button',{name:/View roll/}).click();
    assert(await mark.isEnabled(),'Today’s submitted roll is immediately editable');
    await mark.click();
    await past.getByRole('button',{name:'Save changes',exact:true}).click();
    await prompt.getByLabel('Correction reason').fill('Confirmed present.');
    await prompt.getByRole('button',{name:'Save correction'}).click();
    await prompt.waitFor({state:'hidden'});
    assert.match(await mark.getAttribute('aria-label'),/Present/);
    await past.clock.setFixedTime(new Date('2026-12-07T01:30:00Z'));
    await past.getByRole('button',{name:'Back to Daily Schedule'}).click();
    await past.locator('input[data-date]').first().fill('2026-12-07');
    await past.locator('[data-timetable-class="MAT082M"]').locator('[data-open-report]').first().click();
    const students=await past.locator('.attendance-sheet [data-mark]').evaluateAll(rows=>rows.map(row=>row.dataset.mark));
    assert(students.length>0);
    for(const id of students)await past.locator('[data-mark="'+id+'"] .photo-mark').evaluate(button=>button.click());
    await past.locator('.attendance-sheet [data-action=save]').click();
    const confirmation=past.getByRole('dialog',{name:'Roll marked successfully'});
    await confirmation.waitFor();
    assert.match(await confirmation.innerText(),/Returning to Daily Schedule/);
    assert.equal(await confirmation.getByRole('button').count(),0);
    await confirmation.waitFor({state:'detached'});
    assert.equal(await past.locator('.page-bar h1').innerText(),'Daily Schedule');
    assert.equal(await past.locator('input[data-date]').first().inputValue(),'2026-12-07');
    assert.equal(await past.locator('[data-timetable-class="MAT082M"]').getAttribute('data-rf-roll-status'),'submitted');
    await past.close();

    const officeMovement = await browser.newPage({viewport:{width:1440,height:900}});
    await officeMovement.clock.setFixedTime(new Date('2026-11-25T04:30:00Z'));
    await officeMovement.goto(url);
    const movementNav=officeMovement.locator('.nav-primary [data-rf-module=student-movements]');
    await logIn(officeMovement,'office','office','.v31-admin');
    await movementNav.click();
    for(const [title,mark,time] of [['Late arrival','arrival','12:00'],['Early departure','departure','12:18']]){
      await officeMovement.getByRole('button',{name:title,exact:true}).click();
      const movement=officeMovement.getByRole('dialog',{name:title});
      const student=movement.locator('[name=student]');
      await student.evaluate(el=>{el.value='S7001';el.dispatchEvent(new Event('change',{bubbles:true}))});
      await movement.locator('[name=time]').fill(time);
      await movement.getByLabel('Reason').fill('Confidential fictional office reason');
      assert.match(await movement.locator('[data-attendance-movement-preview]').innerText(),/Period 3 · MAT072D/);
      await movement.getByRole('button',{name:'Save '+mark,exact:true}).click();
      await movement.waitFor({state:'hidden'});
    }
    const register=officeMovement.getByRole('region',{name:'Arrivals and departures'});
    assert.equal(await register.locator('tbody tr').count(),2);
    assert.match(await register.innerText(),/Period 3 · MAT072D/);
    await officeMovement.getByRole('tab',{name:'History',exact:true}).click();
    assert(await officeMovement.getByRole('button',{name:'Late arrival',exact:true}).isVisible());
    await signOut(officeMovement);
    await logIn(officeMovement,'admin','admin','.v31-admin');
    await movementNav.click();
    assert.equal(await officeMovement.locator('[data-attendance-movement]').count(),0,'Administrator does not inherit attendance officer actions');
    await signOut(officeMovement);
    await logIn(officeMovement,'teacher','teacher');
    await movementNav.click();
    assert.equal(await officeMovement.locator('[data-attendance-movement]').count(),0,'Teachers cannot record office attendance movements');
    await openRoute(officeMovement,'data-nav','timetable');
    await officeMovement.locator('[data-timetable-class="MAT072D"]').getByRole('button',{name:/Open roll/}).click();
    const notice=officeMovement.locator('[data-mark="S7001"] .rf-roll-movement-note');
    assert.equal(await notice.innerText(),'Arrived at 12:00 pm · Left at 12:18 pm');
    assert.doesNotMatch(await officeMovement.locator('.attendance-sheet').innerText(),/Confidential fictional office reason/);
    assert.match(await officeMovement.locator('[data-photo-mark="S7001"]').getAttribute('aria-label'),/Unmarked/);
    await officeMovement.close();

    assert.deepEqual(pageErrors, [], 'Public demo uncaught browser errors');
    console.log('PASS: swilliams login, separate class ownership, teacher switch and admin login.');
  }
  finally {
    if (browser) await browser.close();
    server.close();
  }
}

test().catch(error => { console.error(error); process.exitCode = 1; });
