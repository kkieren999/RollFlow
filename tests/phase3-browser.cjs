const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs'),{fixture,KEY,DAY,NEXT,NOW}=require('./admin-dashboard.cjs'),model=require('../school-sandbox.js');
(async()=>{
 const {server,url}=await startPublicServer();let browser,currentPage,stage='launch';const errors=[],dir=process.env.RF_PHASE3_SCREENSHOTS;
 const monitor=p=>{currentPage=p;p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))},capture=async(p,name)=>{if(dir){fs.mkdirSync(dir,{recursive:true});const panel=p.locator('[data-service-results]:visible').first();if(await panel.count())await panel.scrollIntoViewIfNeeded();await p.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'})}};
 const tab=(p,kind,id)=>p.locator('[data-service-kind='+kind+'] [data-service-tab='+id+']');
 const fit=async(p,name)=>{const d=await p.evaluate(()=>({v:innerWidth,w:document.documentElement.scrollWidth}));assert(d.w<=d.v+2,name+' viewport overflow '+JSON.stringify(d))};
 const start=async(school,view='rehearsal')=>{const c=await browser.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();monitor(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view='+view);await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:model.encodeSchool(school)});await p.reload();return {c,p}};
 const login=async(p,id)=>{await p.locator('#login select').selectOption(id);await p.locator('#login button:not([type=button])').click();await p.locator('#school-account').waitFor()};
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 stage='imported teacher classroom';let school=fixture(),own=school.lessons.find(l=>l.staff==='DEMO-T001');let {c,p}=await start(school);await login(p,'DEMO-T001');
 await p.locator('[data-staff-page=classroom-management]').click();await p.locator('[data-school-classroom-form] [name=student]').selectOption('DEMO-S001');await p.locator('[data-school-classroom-form] [name=kind]').selectOption('Follow-up');await p.locator('[data-school-classroom-form] [name=note]').fill('Fictional classroom check');await p.locator('[data-school-classroom-form] button:not([type=button])').click();assert.match(await p.locator('#notice').innerText(),/Classroom record saved/);
 await tab(p,'classroom','records').click();assert.match(await p.locator('[data-service-results]').innerText(),/Fictional classroom check/);await p.locator('[data-service-action=complete-classroom]').click();assert.match(await p.locator('#notice').innerText(),/completed/);
 await tab(p,'classroom','seating').click();await p.waitForFunction(()=>document.activeElement?.getAttribute('data-service-tab')==='seating');await p.getByRole('region',{name:'Seating plan; scroll horizontally to review all seats',exact:true}).focus();assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('role')),'region');const seats=p.locator('[data-service-seat]'),before=await seats.evaluateAll(xs=>xs.map(x=>x.dataset.serviceSeat));await seats.nth(0).click();await seats.nth(1).click();await p.locator('[data-service-columns]').selectOption('4');await p.locator('[data-service-seat-save]').click();const saved=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);assert.deepEqual(saved.seatingPlans[0].order,[before[1],before[0]]);assert.equal(saved.seatingPlans[0].columns,4);
 for(const width of [1440,820,390]){await p.setViewportSize({width,height:1000});await fit(p,'seating '+width);await capture(p,'imported-seating-'+width)}
 await p.setViewportSize({width:1440,height:1000});await tab(p,'classroom','class-lists').click();assert.match(await p.locator('[data-service-results]').innerText(),/DEMO-S001/);assert(!await p.locator('[data-service-results]').innerText().then(t=>t.includes('DEMO-S003')));
 stage='imported teacher task';await p.locator('[data-staff-page=support]').click();await p.locator('#support [name=student]').selectOption('DEMO-S001');await p.locator('#support [name=kind]').selectOption('Follow-up');await p.locator('#support [name=due]').fill(DAY);await p.locator('#support [name=note]').fill('Fictional task due today');await p.locator('#support button:not([type=button])').click();await tab(p,'support','tasks').click();assert.match(await p.locator('[data-service-results]').innerText(),/Fictional task due today/);await p.locator('[data-service-results] [data-service-action=complete-support]').click();assert.match(await p.locator('#notice').innerText(),/completed/);
 stage='imported teacher movements';await p.locator('[data-staff-page=movements]').click();await tab(p,'movements','active').click();assert.match(await p.locator('[data-service-results]').innerText(),/Toilet/);await p.locator('[data-service-action=return-pass]').click();assert.match(await p.locator('#notice').innerText(),/Pass returned/);
 await c.close();
 stage='activity session creation and shared roll';
 {
  const sample=model.schoolSetLeadership(fixture(),'DEMO-T002','principal','',new Date(NOW));
  const english=sample.lessons.find(l=>l.staff==='DEMO-T001'&&l.date===DAY);
  const math={...english,code:'DEMO-MAT8',room:'DEMO-R2'};
  math.key=JSON.stringify([math.date,math.code,math.period,math.start,math.end,math.staff,math.room]);
  const thirdPeriod={...english,period:'P3',start:'11:30',end:'12:40'};
  thirdPeriod.key=JSON.stringify([thirdPeriod.date,thirdPeriod.code,thirdPeriod.period,thirdPeriod.start,thirdPeriod.end,thirdPeriod.staff,thirdPeriod.room]);
  sample.lessons.push(math,thirdPeriod);
  sample.memberships.push({id:'DEMO-S001',code:math.code});
  delete sample.attendance[english.key];
  delete sample.attendanceReceipts[english.key];
  sample.students.find(p=>p.id==='DEMO-S003').preferred='Rye';
  const {c:activityContext,p:creator}=await start(sample);
  await login(creator,'DEMO-T002');
  await creator.getByRole('button',{name:'Class Creator',exact:true}).click();
  const form=creator.locator('.rf-activity-form');
  const search=form.getByRole('searchbox',{name:'Student name, ID or class'});
  const studentResults=form.locator('[data-activity-results=students]');
  const startingPrompt='Find a student to get started';
  await studentResults.getByText(startingPrompt,{exact:true}).waitFor();
  assert.equal(await studentResults.locator('input').count(),0);
  assert.equal(await form.locator('[data-activity-bulk]').isVisible(),false);
  const filter=form.locator('[data-activity-class-filter]');
  const setClass=value=>filter.evaluate((el,code)=>{el.value=code;el.dispatchEvent(new Event('change',{bubbles:true}))},value);
  await setClass('DEMO-ENG7');
  assert.equal(await studentResults.locator('.rfsf-results-list .rfsf-result').count(),2);
  await form.getByLabel('Select all matching students').check();
  await setClass('');
  await studentResults.getByText(startingPrompt,{exact:true}).waitFor();
  assert.equal(await form.locator('[data-activity-count=students]').innerText(),'2 selected');
  await search.fill('Rye');
  await studentResults.getByText(/DEMO-S003.*Rye/).waitFor();
  await studentResults.getByRole('checkbox').check();
  await form.getByRole('button',{name:'Clear student name, id or class search',exact:false}).click();
  await studentResults.getByText(startingPrompt,{exact:true}).waitFor();
  assert.equal(await form.locator('[data-activity-count=students]').innerText(),'3 selected');
  await search.fill('DEMO-ENG7');
  assert.equal(await studentResults.locator('input:checked').count(),2);
  await form.getByLabel('Class name').fill('Science excursion');
  const days=form.locator('[data-activity-day]');
  await days.first().getByRole('checkbox',{name:/Period 1/}).check();
  await days.first().getByRole('checkbox',{name:/Period 3/}).check();
  await form.getByRole('button',{name:'Add day'}).click();
  await days.nth(1).getByLabel('Date').fill(NEXT);
  await days.nth(1).getByRole('checkbox',{name:'All day'}).check();
  assert.equal(await days.nth(1).getByRole('checkbox',{name:/Period 1/}).isDisabled(),true);
  await form.getByText('2 activity rolls · one per day',{exact:true}).waitFor();
  await form.getByRole('button',{name:'Create activity session'}).click();
  const queue=creator.getByRole('region',{name:'Scheduled activity sessions'});
  const todaySession=queue.getByRole('row').filter({hasText:DAY});
  await todaySession.getByText('Needs a teacher',{exact:true}).waitFor();
  assert.match(await todaySession.innerText(),/Period 1, Period 3/);
  assert.match(await queue.getByRole('row').filter({hasText:NEXT}).innerText(),/All day/);
  const scheduled=model.decodeSchool(await creator.evaluate(key=>localStorage.getItem(key),KEY)).activitySessions;
  assert.equal(scheduled.length,2);
  assert.equal(model.schoolIndex(sample).byDate.get(DAY).some(l=>l.period==='P2'),true);
  const gap={date:DAY,start:'10:15',end:'11:25'};
  assert.equal(require('../school-workspaces.js').activity.notes(scheduled,gap).size,0);
  await todaySession.getByRole('button',{name:'Assign teacher',exact:true}).click();
  const assign=creator.getByRole('dialog',{name:'Assign teacher'});
  await assign.getByRole('searchbox',{name:'Find a teacher'}).fill('Taylor');
  await assign.locator('input[type=checkbox]').check();
  await assign.getByRole('searchbox',{name:'Find a teacher'}).fill('DEMO-T003');
  await assign.locator('input[type=checkbox]').check();
  await assign.getByRole('button',{name:'Save assignment'}).click();
  await queue.getByText('Pending',{exact:true}).waitFor();
  const teacher=await activityContext.newPage();monitor(teacher);await teacher.clock.setFixedTime(new Date(NOW));
  await teacher.goto(url+'school-sandbox.html?view=rehearsal');await login(teacher,'DEMO-T001');
  assert.equal(await teacher.getByRole('button',{name:'Class Creator',exact:true}).count(),0);
  const card=teacher.locator('[data-activity-session]');
  assert.match(await card.innerText(),/Activity session[\s\S]*Science excursion/);
  assert.match(await card.innerText(),/Also assigned: Fictional Avery Nguyen/);
  await teacher.locator('[data-rfw-lesson-card]').filter({hasText:'DEMO-ENG7'}).first().locator('[data-rfw-action=roll]').click();
  const normal=teacher.locator('#roll');
  assert.equal(await normal.getByText('Scheduled for Science excursion',{exact:true}).count(),2);
  const other=await activityContext.newPage();monitor(other);await other.clock.setFixedTime(new Date(NOW));
  await other.goto(url+'school-sandbox.html?view=rehearsal');await login(other,'DEMO-T003');
  await other.locator('[data-activity-session]').getByRole('button',{name:'Open roll'}).click();
  const roll=other.locator('[data-activity-roll]');
  await roll.getByRole('heading',{name:'Take Attendance'}).waitFor();
  await roll.locator('[name=DEMO-S002]').selectOption('A');
  for(const id of ['DEMO-S001','DEMO-S003'])await roll.locator('[name='+id+']').selectOption('P');
  await roll.getByRole('button',{name:'Save fictional attendance'}).click();
  await normal.getByText('Present at Science excursion',{exact:true}).waitFor();
  await normal.getByText('Absent from Science excursion',{exact:true}).waitFor();
  assert.deepEqual(await normal.locator('select').evaluateAll(xs=>xs.map(x=>x.value)),['','']);
  await teacher.getByRole('button',{name:'Back to Daily Schedule'}).click();
  assert.match(await card.innerText(),/Submitted/);
  await teacher.getByRole('button',{name:'Mark together',exact:true}).click();
  const combined=teacher.getByRole('dialog',{name:'Mark combined classes'});
  const duplicate=combined.locator('.rf-activity-mark').filter({hasText:'Fictional Alex Example'});
  assert.match(await duplicate.innerText(),/DEMO-ENG7 · DEMO-MAT8/);
  assert.equal(await combined.getByRole('button',{name:'Present',exact:true}).count(),3);
  await combined.locator('[data-combined-student=DEMO-S002][data-combined-mark=A]').click();
  for(const id of ['DEMO-S001','DEMO-S003'])await combined.locator('[data-combined-student='+id+'][data-combined-mark=P]').click();
  await combined.getByRole('button',{name:'Submit 2 rolls'}).click();
  const stored=await teacher.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
  assert.deepEqual(stored.attendance[english.key],{'DEMO-S001':'Present','DEMO-S002':'Absent'});
  assert.deepEqual(stored.attendance[math.key],{'DEMO-S001':'Present','DEMO-S003':'Present'});
  assert.equal(stored.activitySessions[0].receipt.actor,'DEMO-T003');
  await activityContext.close();
 }
 stage='imported attendance officer arrivals';
 {
  const officeId='DEMO-T003',schoolWithOfficer=model.schoolSetLeadership(fixture(),officeId,'attendance-officer','',new Date(NOW));
  const {c:officeContext,p:officePage}=await start(schoolWithOfficer);
  await login(officePage,officeId);
  await officePage.locator('[data-leader-page=movements]').click();
  await officePage.getByRole('button',{name:'Late arrival',exact:true}).click();
  const entry=officePage.getByRole('dialog',{name:'Late arrival'});
  await entry.locator('[name=student]').evaluate(select=>{select.value='DEMO-S001';select.dispatchEvent(new Event('change',{bubbles:true}))});
  await entry.getByLabel('Arrival time').fill('10:14');
  await entry.getByLabel('Reason').fill('Fictional office check');
  await entry.getByRole('button',{name:'Save arrival',exact:true}).click();
  const officeRegister=officePage.getByRole('region',{name:'Arrivals and departures'});
  assert.match(await officeRegister.innerText(),/DEMO-ENG7/);
  const teacherPage=await officeContext.newPage();monitor(teacherPage);
  await teacherPage.clock.setFixedTime(new Date(NOW));
  await teacherPage.goto(url+'school-sandbox.html?view=rehearsal');
  await login(teacherPage,'DEMO-T001');
  await teacherPage.locator('[data-staff-page=movements]').click();
  assert.equal(await teacherPage.locator('[data-attendance-movement]').count(),0);
  await teacherPage.locator('[data-staff-page=attendance]').click();
  assert.match(await teacherPage.locator('#roll .rf-roll-movement-note').innerText(),/Arrived at 10:14 am/);
  assert.doesNotMatch(await teacherPage.locator('#roll').innerText(),/Fictional office check/);
  await officeContext.close();
 }
 stage='attendance draft resume and submit';school={...fixture(),attendance:{},attendanceReceipts:{}};({c,p}=await start(school));await login(p,'DEMO-T001');await p.locator('[data-staff-page=attendance]').click();await p.locator('#roll select').first().selectOption('Present');await p.locator('[data-school-draft]').click();assert.match(await p.locator('#notice').innerText(),/draft saved/);assert.equal(await p.evaluate(key=>Object.keys(JSON.parse(localStorage.getItem(key)).attendance).length,KEY),0);
 await tab(p,'attendance','drafts').click();await p.locator('[data-service-action=open-roll]').click();assert.equal(await p.locator('#roll select').first().inputValue(),'Present');await p.locator('#roll select').last().selectOption('Late');await p.locator('#roll button:not([type=button])').click();const success=p.getByRole('dialog',{name:'Roll marked successfully'});await success.waitFor();assert.equal(await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).attendanceDrafts.length,KEY),0);await success.waitFor({state:'detached'});assert.equal(await p.locator('[data-staff-page=schedule]').getAttribute('aria-current'),'page');await c.close();
 stage='attendance exceptions and scoped roll review';
 {
  const sample=fixture(),second=sample.lessons.find(l=>l.date===DAY&&l.code===own.code&&l.period!==own.period);
  sample.attendance[second.key]={'DEMO-S001':'Absent'};
  ({c,p}=await start(sample,'attendance'));
  await tab(p,'attendance','exceptions').click();
  const results=p.locator('[data-service-results]');
  const timeline=results.getByRole('list',{name:'Attendance by period'});await timeline.waitFor();
  assert.equal(await timeline.locator(':scope > li').count(),1);
  assert.deepEqual(await timeline.locator('.rf-exception-period').allTextContents(),['P1','P2']);
  assert.equal(await results.getByRole('table').count(),0);
  const absentRoll=timeline.getByRole('button',{name:/Open roll.*P2/});
  await absentRoll.click();
  const dialog=p.getByRole('dialog',{name:/DEMO-ENG7.*P2/});
  await dialog.waitFor();assert.equal(await dialog.getByRole('list',{name:'Submitted roll marks'}).getByRole('listitem').count(),2);assert.match(await dialog.innerText(),/DEMO-S001[\s\S]*Unexplained absent/);assert.match(await dialog.innerText(),/DEMO-S002[\s\S]*Missing mark/);
  assert.equal(await dialog.locator('select,input').count(),0);
  await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
  assert.equal(await absentRoll.evaluate(el=>el===document.activeElement),true);
  await results.getByRole('list',{name:'Submitted rolls with missing marks'}).getByRole('button',{name:/Open roll.*P2/}).click();
  await dialog.waitFor();await dialog.getByRole('button',{name:'Close roll'}).click();
  await p.setViewportSize({width:390,height:900});await fit(p,'exceptions mobile');
  await p.getByLabel('School day',{exact:true}).filter({visible:true}).fill('2026-11-30');
  await results.getByText('No students flagged for this school day.').waitFor();
  await c.close();
 }
 stage='administrator correction and history';({c,p}=await start(fixture(),'attendance'));await tab(p,'attendance','daily').click();await p.locator('[data-service-action=correct]').first().click();await p.locator('[data-school-correction] [name="mark:DEMO-S001"]').selectOption('Absent');await p.locator('[data-school-correction] [name=reason]').fill('Fictional administrator review');await p.locator('[data-school-correction] button:not([type=button])').click();assert.match(await p.locator('#notice').innerText(),/correction saved/);await tab(p,'attendance','corrections').click();assert.match(await p.locator('[data-service-results]').innerText(),/Fictional administrator review/);await c.close();
 stage='primary leadership privacy';school=model.schoolSetLeadership(saved,'DEMO-T003','ylc','7',new Date(NOW));({c,p}=await start(school));await login(p,'DEMO-T003');await p.locator('[data-leader-page=classroom-management]').click();await tab(p,'classroom','records').click();assert(!await p.locator('[data-service-results]').innerText().then(t=>t.includes('Fictional classroom check')));assert.match(await p.locator('[data-service-results]').innerText(),/Note restricted/);assert.equal(await p.locator('[data-school-classroom-form]').count(),0);
 await p.locator('[data-leader-page=attendance]').click();await tab(p,'attendance','daily').click();assert.equal(await p.locator('[data-service-action=correct]').count(),0,'Primary title does not grant correction');
 for(const width of [1440,820,390]){await p.setViewportSize({width,height:1000});for(const dark of [false,true]){await p.evaluate(d=>document.documentElement.dataset.theme=d?'dark':'light',dark);await fit(p,'leadership '+width);await capture(p,'imported-leadership-'+width+'-'+(dark?'dark':'light'))}}await c.close();
 stage='delegated correction isolation';school=model.schoolSetDelegation(fixture(),null,{staffId:'DEMO-T003',role:'ylc',scope:'7',start:DAY,end:DAY,grants:['attendance.correct']},new Date(NOW));({c,p}=await start(school));await login(p,'DEMO-T003');await p.locator('[data-act=enter-delegated]').click();await p.locator('[data-school-p2-page=attendance]').click();await tab(p,'attendance','daily').click();await p.locator('[data-service-action=correct]').first().click();await p.locator('[data-school-correction] [name="mark:DEMO-S002"]').selectOption('Absent');await p.locator('[data-school-correction] [name=reason]').fill('Fictional scoped review');await p.locator('[data-school-correction] button:not([type=button])').click();assert.match(await p.locator('#notice').innerText(),/correction saved/);const after=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);assert.equal(after.attendance[own.key]['DEMO-S001'],'Present');assert.equal(after.attendance[own.key]['DEMO-S002'],'Absent');await c.close();
 stage='imported support request configuration';
 {
  const sample=fixture(),date='2026-12-02';
  const addClass=(code,subject,members,staff)=>{
   sample.classes.push({code,subject,year:7});
   for(const id of members)sample.memberships.push({id,code});
   const period='P2',start='10:15',end='11:25',room='DEMO-R1';
   sample.lessons.push({key:JSON.stringify([date,code,period,start,end,staff,room]),date,code,period,start,end,staff,room});
  };
  addClass('DEMO-SCI7','Science',['DEMO-S001','DEMO-S002'],'DEMO-T001');
  addClass('DEMO-ART7','Visual Art',['DEMO-S001'],'DEMO-T001');
  addClass('DEMO-HIS7','History',['DEMO-S001','DEMO-S002'],'DEMO-T002');
  sample.supportInbox=require('../student-services.js').supportData();
  sample.supportInbox.types.find(t=>t.id==='assessment').recipients=['DEMO-T002'];
  ({c,p}=await start(sample,'settings'));
  const editor=p.locator('[data-rf-support-inbox]');
  await editor.getByRole('button',{name:'Manage request types'}).click();
  const dialog=p.locator('.rf-support-request-dialog');
  await dialog.locator('[name=name]').fill('Careers and pathways');
  await dialog.locator('[name=team]').fill('Careers team');
  await dialog.locator('[name=recipients]').selectOption('DEMO-T002');
  await dialog.locator('[name=requireContext]').check();
  await dialog.getByRole('button',{name:'Save request type'}).click();
  assert.equal(await dialog.locator('[data-support-form]:visible').count(),0);
  const type=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).supportInbox.types.find(t=>t.name==='Careers and pathways'),KEY);
  assert.equal(type.team,'Careers team');
  assert.deepEqual(type.recipients,['DEMO-T002']);
  await p.goto(url+'school-sandbox.html?view=rehearsal');
  await login(p,'DEMO-T001');await p.locator('[data-staff-page=support]').click();
  await p.clock.setFixedTime(new Date(DAY+'T09:40:00+10:00'));
  assert(await p.locator('.rf-support-inbox-navigation [data-support-new]').isVisible());
  assert.equal(await p.locator('.rf-support-inbox-head [data-support-new]').count(),0);
  await p.locator('[data-support-new]').click();
  await dialog.locator('[name=type]').selectOption('assessment');
  assert(await dialog.locator('[name=subject]').evaluate(el=>el.required));
  const picker=dialog.locator('[data-support-links]'),due=dialog.getByLabel('Assessment date');
  await picker.waitFor({state:'hidden'});
  const search=dialog.getByRole('searchbox',{name:'Search by student name'});
  await dialog.getByText('Find a student to get started',{exact:true}).waitFor();
  assert.equal(await dialog.getByRole('searchbox').count(),1);
  assert.equal(await dialog.locator('[data-support-add]').count(),0);
  for(const query of ['English','DEMO-ENG7','DEMO-S001']){
   await search.fill(query);
   await dialog.getByText('No matching students.',{exact:true}).waitFor();
   assert.equal(await dialog.locator('[data-support-matches] button').count(),0);
  }
  await dialog.getByRole('button',{name:'Clear student search'}).click();
  const enrolled=sample.students.filter(student=>['DEMO-S001','DEMO-S002'].includes(student.id));
  const addStudent=async({id,first,last})=>{
   await search.fill(first+' '+last);
   await dialog.locator('.rfsf-results-list .rfsf-result[data-support-add="'+id+'"]').click();
  };
  await addStudent(enrolled[0]);
  await picker.getByText('Choose an assessment date to see classes.',{exact:true}).waitFor();
  assert(await due.evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('[data-support-links]'))&Node.DOCUMENT_POSITION_FOLLOWING)));
  await due.fill(date);
  await picker.getByRole('button',{name:/DEMO-ART7/}).click();
  assert.equal(await picker.getByRole('button',{name:/DEMO-ART7/}).getAttribute('aria-pressed'),'true');
  assert.equal(await picker.getByRole('button',{name:/DEMO-ENG7/}).count(),0);
  await addStudent(enrolled[1]);
  assert.equal(await picker.getByRole('button',{name:/DEMO-ART7/}).count(),0);
  assert.equal(await picker.getByRole('button',{name:/^No class/}).getAttribute('aria-pressed'),'true');
  assert.equal(await dialog.locator('[name=students]').count(),2);
  await picker.getByRole('button',{name:/DEMO-HIS7/}).click();
  await due.fill(DAY);
  assert.equal(await picker.getByRole('button',{name:/DEMO-HIS7/}).count(),0);
  assert.equal(await picker.getByRole('button',{name:/DEMO-ENG7/}).count(),2);
  assert.equal(await picker.getByRole('button',{name:/^No class/}).getAttribute('aria-pressed'),'true');
  await due.fill(date);
  await picker.getByRole('button',{name:/DEMO-SCI7/}).click();
  await dialog.locator('[name=subject]').fill('Senior subject selection');
  await dialog.locator('[name=note]').fill('Please check course options.');
  await dialog.getByRole('button',{name:'Submit 2 requests'}).click();
  const readRequests=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)).supportInbox.requests,KEY);
  const requests=await readRequests();
  assert.equal(new Set(requests.map(r=>r.id)).size,2);
  assert.deepEqual(requests.map(r=>r.student),['DEMO-S001','DEMO-S002']);
  assert(requests.every(r=>r.lesson.code==='DEMO-SCI7'&&r.lesson.date===date&&r.lesson.period==='Period 2'));
  await p.locator('[data-support-new]').click();
  await dialog.locator('[name=type]').selectOption(type.id);
  await addStudent(enrolled[0]);
  const subjects=picker.locator('[name=courseSubject]');
  await subjects.selectOption('Visual Art');
  await addStudent(enrolled[1]);
  assert.deepEqual(await subjects.locator('option').allTextContents(),['No subject','English','History','Science']);
  assert.equal(await subjects.inputValue(),'');
  await subjects.selectOption('History');
  await dialog.locator('[name=subject]').fill('Subject pathway');
  await dialog.locator('[name=note]').fill('General request for the two students.');
  await dialog.getByRole('button',{name:'Submit 2 requests'}).click();
  const general=(await readRequests()).slice(0,2);
  assert(general.every(r=>r.courseSubject==='History'&&!r.lesson&&!r.due));
  assert.match(await p.locator('[data-support-rows]').innerText(),/Senior subject selection/);
  await p.reload();await login(p,'DEMO-T001');await p.locator('[data-staff-page=support]').click();
  assert.match(await p.locator('[data-support-rows]').innerText(),/Senior subject selection/);
  await c.close();
 }
 stage='training support request handoff';
 {
  const context=await browser.newContext({viewport:{width:1440,height:950}}),page=await context.newPage();monitor(page);
  await page.clock.setFixedTime(new Date(NOW));await page.goto(url);
  const signIn=async who=>{await page.locator('#demo-username').fill(who);await page.locator('#demo-password').fill(who);await page.locator('#demo-login-form button[type=submit]').click();};
  const signOut=async()=>{await page.locator('.rf-compact-account summary').click();await page.getByRole('button',{name:'Sign out',exact:true}).click()};
  const openSupport=()=>page.locator('.nav-primary [data-rf-module=student-support]').first().click();
  await signIn('teacher');await openSupport();
  const supportNav=page.getByRole('navigation',{name:'Student Support sections'});
  const heading=page.locator('.content-shell > .rf-workspace-heading');
  assert.equal(await supportNav.count(),0);
  assert.equal(await page.getByText('Existing records & tools',{exact:true}).count(),0);
  assert.equal(await heading.getByRole('heading',{level:1}).innerText(),'Student Support');
  const requestButton=page.locator('.rf-support-inbox-navigation').getByRole('button',{name:'New request',exact:true});
  assert(await requestButton.isVisible());
  assert.equal(await heading.getByRole('button',{name:'New request',exact:true}).count(),0);
  assert(await heading.evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('[data-support-new]'))&Node.DOCUMENT_POSITION_FOLLOWING)));

  assert.equal(await page.locator('[data-support-configure]').count(),0);
  await page.locator('[data-support-new]').click();
  const dialog=page.locator('.rf-support-request-dialog');
  const search=dialog.getByRole('searchbox',{name:'Search by student name'});
  assert.equal(await dialog.locator('[data-support-add]').count(),0);
  await search.fill('Olivia Bennett');
  const student=dialog.getByRole('button',{name:'Add Olivia Bennett',exact:true});
  assert.doesNotMatch(await student.innerText(),/<span|\+/);
  await student.click();
  await dialog.locator('[name=type]').selectOption('assessment');
  await dialog.locator('[name=subject]').fill('Year 9 Mathematics exam');
  await dialog.locator('[name=due]').fill('2026-12-04');
  await dialog.getByRole('button',{name:/^No class/}).click();
  await dialog.locator('[name=note]').fill('Review a quieter assessment room.');
  await dialog.getByRole('button',{name:'Submit request'}).click();
  assert.match(await page.locator('[data-support-rows]').innerText(),/Received/);
  await signOut();await signIn('guidance');await openSupport();
  assert.equal(await page.locator('[data-support-case]').count(),0,'Another support team cannot see the request');
  await signOut();await signIn('learning');await openSupport();
  assert.equal(await page.locator('[data-support-list=team]').getAttribute('aria-pressed'),'true');
  for(const status of ['In review','Approved','Arrangements ready']){
   await page.locator('[data-support-case]').click();
   await dialog.locator('[name=status]').selectOption(status);
   await dialog.locator('[name=shared]').fill(status==='Arrangements ready'?'Room B14 has been booked.':'We are reviewing the arrangements.');
   await dialog.locator('[name=privateNote]').fill('Private coordination notes.');
   await dialog.getByRole('button',{name:'Save update'}).click();
  }
  await signOut();await signIn('teacher');await openSupport();
  await page.locator('[data-support-case]').click();
  assert.match(await dialog.innerText(),/Room B14 has been booked/);
  assert.doesNotMatch(await dialog.innerText(),/Private coordination notes/);
  await page.setViewportSize({width:390,height:950});await fit(page,'support dialog mobile');
  await context.close();
 }
 stage='training Class Creator timetable periods';
 {
  const shared=await browser.newContext({viewport:{width:1440,height:1000}});
  const enter=async id=>{
   const page=await shared.newPage();monitor(page);await page.clock.setFixedTime(new Date(NOW));await page.goto(url);
   await page.locator('#demo-username').fill(id);await page.locator('#demo-password').fill(id);await page.locator('#demo-login-form button[type=submit]').click();
   return page;
  };
  const leader=await enter('principal');
  await leader.getByRole('button',{name:'Class Creator',exact:true}).click();
  const form=leader.locator('.rf-activity-form'),days=form.locator('[data-activity-day]');
  const firstPeriod=days.first().getByRole('checkbox',{name:/Period 1/});
  const allDay=days.first().getByRole('checkbox',{name:'All day'});
  const fieldPositions=()=>form.evaluate(el=>{
   const origin=el.getBoundingClientRect();
   return ['[data-activity-staff]','[name=room]','.rf-ui-footer'].map(selector=>{
    const rect=el.querySelector(selector).getBoundingClientRect();
    return [rect.x-origin.x,rect.y-origin.y,rect.width];
   });
  });
  for(const width of [1440,390]){
   await leader.setViewportSize({width,height:950});
   await fit(leader,'Class Creator periods at width '+width);
   const before=await fieldPositions();
   await firstPeriod.check();
   assert.deepEqual(await fieldPositions(),before,'Selecting the first period must not shift the fields below the picker');
   await allDay.check();
   assert.deepEqual(await fieldPositions(),before,'Choosing All day must keep the form aligned');
   await allDay.uncheck();
   await firstPeriod.uncheck();
   assert.deepEqual(await fieldPositions(),before,'Clearing periods must keep the form aligned');
  }
  await form.getByRole('searchbox',{name:'Student name, ID or class'}).fill('S7001');
  await form.locator('[data-activity-results=students]').getByRole('checkbox').check();
  await form.getByLabel('Class name').fill('Maths enrichment');
  await firstPeriod.check();
  await days.first().getByRole('checkbox',{name:/Period 3/}).check();
  await form.getByRole('button',{name:'Add day'}).click();
  await days.nth(1).getByLabel('Date').fill(NEXT);
  await days.nth(1).getByRole('checkbox',{name:'All day'}).check();
  await form.getByRole('searchbox',{name:'Assigned teachers'}).fill('Alex Morgan');
  await form.locator('[data-activity-results=teachers]').getByRole('checkbox').check();
  await form.getByRole('button',{name:'Create activity session'}).click();
  const history=leader.getByRole('region',{name:'Scheduled activity sessions'});
  await history.getByText(DAY+' · Period 1, Period 3',{exact:true}).waitFor();
  await history.getByText(NEXT+' · All day',{exact:true}).waitFor();
  const teacher=await enter('teacher');
  await teacher.locator('.nav-primary [data-rf-module=daily-schedule]').click();
  const session=teacher.locator('[data-activity-session]').filter({hasText:'Maths enrichment'});
  await session.getByText('Period 1, Period 3',{exact:true}).waitFor();
  await session.getByRole('button',{name:'Open roll'}).click();
  const activity=teacher.locator('[data-activity-roll]');
  await activity.getByRole('heading',{name:'Maths enrichment'}).waitFor();
  await activity.getByRole('heading',{name:'Take Attendance'}).waitFor();
  await activity.locator('.student-grid [data-activity-student=S7001]').click();
  assert.equal(await activity.locator('[data-activity-count-mark=P]').innerText(),'1');
  assert(await activity.getByRole('button',{name:'Save',exact:true}).isEnabled());
  await activity.getByRole('button',{name:'Back to Daily Schedule'}).click();
  const lookup=teacher.locator('.rf-daily-roll-picker');
  await lookup.locator('summary').click();
  const another=lookup.locator('select option').filter({hasText:'Sarah Williams'}).first();
  const value=await another.getAttribute('value');
  const [,code,date,period]=JSON.parse(value);
  await teacher.evaluate(pin=>localStorage.setItem('rollflow_supervision_pins_v1_teacher',JSON.stringify([pin])),{code,date,period});
  await teacher.reload();
  await teacher.locator('.nav-primary [data-rf-module=daily-schedule]').click();
  const pinned=teacher.locator('.rf-pinned-lesson[data-timetable-class="'+code+'"]').first();
  assert.notEqual(await pinned.evaluate(el=>getComputedStyle(el).boxShadow),'none');
  await pinned.getByRole('button',{name:/Open roll/}).click();
  await teacher.getByRole('heading',{name:'Take Attendance'}).first().waitFor();
  const firstPhoto=teacher.locator('[data-photo-mark]').first();
  await firstPhoto.click();
  assert.match(await firstPhoto.getAttribute('aria-label'),/Present/);
  await teacher.evaluate(({date})=>{
   const key='rollflow_training_activity_sessions_v1',rows=JSON.parse(localStorage.getItem(key));
   const {room,start,end,createdBy,createdAt}=rows[0];
   rows.push({id:'seaworld-grid',title:'SeaWorld',date,room,start,end,createdBy,createdAt,allDay:true,teachers:['teacher','swilliams'],students:['S7001','S7002','S7003','DEMO-NO-PHOTO']});
   localStorage.setItem(key,JSON.stringify(rows));
  },{date:DAY});
  const secondTeacher=await enter('swilliams');
  await secondTeacher.locator('.nav-primary [data-rf-module=daily-schedule]').click();
  await secondTeacher.locator('[data-activity-session=seaworld-grid]').getByRole('button',{name:'Open roll'}).click();
  const excursion=secondTeacher.locator('[data-activity-roll] .student-grid');
  assert.equal(await excursion.locator('.minimal-photo-card').count(),4);
  assert.equal(await excursion.locator('.rf-roll-portrait-fallback').count(),1);
  await secondTeacher.waitForFunction(()=>[...document.querySelectorAll('[data-activity-roll] .student-grid img')].every(img=>img.complete&&img.naturalWidth>0));
  for(const width of [1440,390]){
   await secondTeacher.setViewportSize({width,height:900});
   const frames=await excursion.locator('.photo-frame').evaluateAll(nodes=>nodes.map(el=>{const box=el.getBoundingClientRect();return [box.width,box.height]}));
   assert(frames.every(([w,h])=>w>=40&&w<=128&&h>=55&&h<=170),'Small activity rosters use readable, classroom-sized portrait tiles');
   await fit(secondTeacher,'activity portrait grid at width '+width);
  }
  await shared.close();
 }
 for(const id of ['admin','principal','deputy','hod','ylc','business','office','teacher','swilliams','learning','aide','relief','guidance']){
  stage='training services '+id;const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();monitor(page);await page.clock.setFixedTime(new Date(NOW));await page.goto(url);await page.locator('#demo-username').fill(id);await page.locator('#demo-password').fill(id);await page.locator('#demo-login-form button[type=submit]').click();
  if(id==='relief'){
   assert.equal(await page.locator('.nav-primary [data-rf-module="attendance"]').count(),0);
   await page.locator('[data-rf-teaching-roll]').first().click();
   await page.getByRole('heading',{name:'Take Attendance',exact:true}).waitFor();
   assert.equal(await page.locator('[data-service-kind=attendance],[data-daily-roll-picker]').count(),0);
   await page.getByRole('button',{name:'Back to Daily Schedule',exact:true}).click();
  }
  const attr=id==='admin'?'data-admin-page':['teacher','swilliams'].includes(id)?'data-nav':'data-rfu-page';
  const routes=attr==='data-nav'?[['attendance-overview','attendance'],['movements','movements'],['classroom-management','classroom'],['student-support','support']]:attr==='data-admin-page'?[['attendance','attendance'],['movements','movements'],['student-actions','classroom'],['student-support','support']]:[['attendance','attendance'],['movements','movements'],['classroom-management','classroom'],['referrals','support']];
  for(const [route,kind]of routes){const moduleId=({attendance:'attendance',movements:'student-movements',classroom:'classroom-management',support:'student-support'})[kind],b=page.locator('.nav-primary [data-rf-module="'+moduleId+'"]');if(!await b.count())continue;await b.first().click();
   if(kind==='attendance'){
    const exceptions=tab(page,kind,'exceptions');
    if(['admin','principal','deputy','hod','ylc','office'].includes(id)){
     await exceptions.click();
     await page.getByRole('heading',{name:/Submitted rolls with missing marks/}).waitFor();
    }else assert.equal(await exceptions.count(),0);
   }
   if(kind==='classroom'&&attr!=='data-admin-page'){
    const dialog=page.getByRole('dialog',{name:'Classroom Management'});
    const search=dialog.getByRole('searchbox',{name:'Search for a student'});
    await search.waitFor();
    assert.equal(await search.evaluate(el=>el===document.activeElement),true);
    await dialog.getByText('Find a student to get started',{exact:true}).waitFor();
    assert.equal(await dialog.getByRole('searchbox').count(),1);
    assert.equal(await dialog.locator('[data-rf-classroom-select]').count(),0);
    assert.equal(await page.locator('[data-service-kind=classroom]').count(),0,'Classroom launch leaves the current workspace in place');
    if(['teacher','aide'].includes(id)){
     await search.fill('S');
     const result=dialog.locator('.rfsf-results-list [data-rf-classroom-select]').first();
     const studentId=await result.getAttribute('data-rf-classroom-select');
     await result.click();
     await dialog.getByRole('button',{name:'Change student'}).click();
     await dialog.getByText('Find a student to get started',{exact:true}).waitFor();
     assert.equal(await search.inputValue(),'');
     await search.fill(studentId);
     await result.click();
     await dialog.getByRole('heading',{name:'Choose an action'}).waitFor();
     await dialog.getByRole('button',{name:'Uniform violation'}).click();
     await dialog.getByRole('button',{name:'Change action'}).click();
     await dialog.getByRole('heading',{name:'Choose an action'}).waitFor();
     await dialog.getByRole('button',{name:'Uniform violation'}).click();
     const item=dialog.getByLabel('Uniform item');
     const save=dialog.getByRole('button',{name:'Record uniform violation'});
     await item.selectOption('Incorrect shirt');
     if(id==='teacher'){
      await page.evaluate(()=>{
       const setItem=Storage.prototype.setItem;
       Storage.prototype.setItem=function(key,value){
        if(key==='rollflow_student_incidents_v1'){
         Storage.prototype.setItem=setItem;
         throw new DOMException('Simulated full storage','QuotaExceededError');
        }
        return setItem.call(this,key,value);
       };
      });
      await save.click();
      await dialog.getByText('Unable to save in this browser. Retry before closing.',{exact:true}).waitFor();
      assert.equal(await item.inputValue(),'Incorrect shirt');
     }
     await save.click();
     await dialog.waitFor({state:'detached'});
     await page.locator('.toast').filter({hasText:/^Classroom action saved$/}).waitFor();
     const record=await page.evaluate(()=>JSON.parse(localStorage.getItem('rollflow_student_incidents_v1')).at(-1));
     assert.deepEqual([record.studentId,record.recordedBy,record.type],[studentId,id,'Incorrect shirt']);
    }else await page.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
    assert.equal(await b.first().evaluate(el=>el===document.activeElement),true);
    continue;
   }
   if(kind==='attendance'&&attr==='data-nav'){
    const overview=page.locator('[data-rf-teacher-attendance]');
    assert(await overview.isVisible());
    assert.equal(await page.locator('[data-service-kind=attendance]').count(),0);
    assert(await overview.locator('[data-rf-overview-class][aria-pressed=true]').isVisible());
    assert(await overview.locator('.rf-overview-table').isVisible());
    assert.equal(await overview.locator('.rf-attendance-charts').count(),0,'Class overview shows the student register without charts');
    await overview.locator('[data-rf-overview-student]').first().click();
    const studentDetails=page.getByRole('dialog',{name:'Class Percentage of Attendance'});
    await studentDetails.getByRole('heading',{name:'Attendance breakdown',exact:true}).waitFor();
    assert(await studentDetails.getByRole('heading',{name:'Attendance over time',exact:true}).isVisible());
    await studentDetails.getByLabel('Close',{exact:true}).click();
    continue;
   }
   if(kind==='support'&&attr==='data-nav'){
    await page.locator('[data-rf-support-inbox]').waitFor();
    assert.equal(await page.locator('[data-service-kind=support],#rf-support-search,#rf-module-filter').count(),0);
    await fit(page,id+' support inbox');continue;
   }
   const root=page.locator('[data-service-kind='+kind+']');await root.waitFor();let view=kind==='attendance'?'missing':kind==='movements'?'active':kind==='classroom'?'class-lists':'referrals';if(!await tab(page,kind,view).count())view=await root.locator('[data-service-tab]:not([data-service-tab=overview]):not([data-service-tab=workflows])').first().getAttribute('data-service-tab');if(id==='aide'&&kind==='support')assert.equal(await tab(page,kind,'referrals').count(),0,'Unassigned referral view stays hidden');await tab(page,kind,view).click();await root.locator('[data-service-results]').waitFor();await tab(page,kind,view).press('Home');assert.equal(await tab(page,kind,kind==='movements'?'active':'overview').getAttribute('aria-selected'),'true');
   if(['teacher','hod','admin','guidance'].includes(id)){await tab(page,kind,view).click();for(const width of [1440,390]){await page.setViewportSize({width,height:1000});await fit(page,id+' '+kind);await capture(page,'training-'+id+'-'+kind+'-'+width)}await page.setViewportSize({width:1440,height:1000})}
  }
  await context.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS Phase 3: classroom records/completion, seating persistence, scoped class lists, support tasks, pass return, attendance drafts/submission/admin and delegated correction, primary privacy, thirteen training accounts and responsive views.');
 }catch(err){console.error('Failed Phase 3 stage:',stage);if(currentPage&&!currentPage.isClosed())await capture(currentPage,'failed-'+stage.replace(/[^a-zA-Z0-9]/g,'-'));throw err}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(err=>{console.error(err);process.exitCode=1});
