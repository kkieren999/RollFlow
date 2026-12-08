const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs');
const {DEMO_PASSWORD,restoreSnapshot}=require('../school-sandbox.js');

const schoolKey='rollflow_fictional_school_sandbox_v1';
const schoolDay='2026-12-01', nonSchoolDay='2026-12-02';
const cases=[
 ['primary','Wattle Creek State School',['Morning roll','Afternoon roll'],['Morning roll','Afternoon roll']],
 ['secondary','Paperbark Ridge State High School',['Start-of-day roll','Lesson roll','Lesson roll','Lesson roll'],['Start-of-day roll','Lesson roll','Lesson roll','Lesson roll']],
 ['combined','Banksia Crossing State College',['Morning roll','Afternoon roll'],['Start-of-day roll','Lesson roll','Lesson roll','Lesson roll']],
 ['special','Ironbark Grove Special School',['Morning roll','Afternoon roll'],['Morning roll','Afternoon roll']],
 ['distance','Silver Finch School of Distance Education',['Evidence verification','Evidence verification'],['Evidence verification','Evidence verification']]
];
const dateNow=new Date('2026-12-01T07:00:00Z');
const snapshot=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),schoolKey);
async function openAdmin(page,url){
 await page.goto(url);
 await page.locator('#demo-username').fill('admin');
 await page.locator('#demo-password').fill('admin');
 await page.locator('#demo-login-form button[type=submit]').click();
 await page.locator('.nav-primary [data-admin-page="oneschool"]').click();
 await page.getByRole("button",{name:"Open School Setup Wizard",exact:true}).click();
 return page.frameLocator('iframe[title="Working School Setup Wizard"]');
}
async function openTeacher(context,url,index){
 const page=await context.newPage();
 await page.clock.setFixedTime(dateNow);
 await page.goto(url+'school-sandbox.html?view=rehearsal');
 await page.locator('#login select[name="staff_id"]').selectOption('DEMO-T00'+index);
 await page.locator('#login [name="password"]').fill(DEMO_PASSWORD);
 await page.getByRole('button',{name:'Open fictional staff dashboard'}).click();
 await page.locator('#change [name="first"]').fill('Fictional-Review-2026');
 await page.locator('#change [name="second"]').fill('Fictional-Review-2026');
 await page.getByRole('button',{name:'Complete simulated password change'}).click();
 await page.getByRole('heading',{name:'Daily Schedule',exact:true}).first().waitFor();
 return page;
}
function rollActions(page){
 return page.locator('[data-imported-daily-schedule] [data-rfw-action="roll"]');
}

(async()=>{
 const {server,url}=await startPublicServer({prefix:'/RollFlow/'});
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const [type,name,first,second] of cases){
   const context=await browser.newContext({viewport:{width:1440,height:1024}});
   try{
    const errors=[];
    context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('dialog',dialog=>dialog.accept());
    await page.clock.setFixedTime(dateNow);
    const wizard=await openAdmin(page,url);
    await wizard.getByLabel('School type').selectOption(type);
    assert.equal(await wizard.getByLabel('School name').inputValue(),name);
    await wizard.getByRole('button',{name:'Load complete example school'}).click();
    const review=wizard.locator('#period-review');
    assert.match(await review.innerText(),/School Configuration/);
    await review.locator('[name="non_school_days"]').fill(nonSchoolDay+' | Pupil-free day');
    if(type==='special'){
     await review.getByText('Individual attendance arrangements',{exact:true}).click();
     await review.locator('[name="attendance_arrangements"]').fill('DEMO-S001 | '+schoolDay+' | '+schoolDay+' | AM | Fictional approval 01');
    }
    if(type==='distance')await review.locator('[name="evidence"]').fill('Check the local participation and assigned-work record.');
    await review.locator('[name="periods_confirm"]').check();
    if(type==='primary'){
     await review.locator('[name="primary:afternoon"]').selectOption('AM');
     await review.getByRole('button',{name:'Continue to reconciliation'}).click();
     await wizard.getByRole('alert').filter({hasText:'Select a distinct imported period'}).waitFor();
     assert.equal(await snapshot(page),null);
     assert.match(await review.locator('[name="non_school_days"]').inputValue(),/Pupil-free day/);
     await review.locator('[name="primary:afternoon"]').selectOption('PM');
    }
    await review.getByRole('button',{name:'Continue to reconciliation'}).click();
    await wizard.locator('#apply [name="confirm"]').check();
    await wizard.getByRole('button',{name:'Populate school and accounts'}).click();
    await wizard.getByRole('button',{name:'Bulk activate all'}).click();
    await wizard.getByRole('button',{name:'Finish setup and open dashboard'}).click();
    await page.locator('.nav-primary [data-admin-page="dashboard"][aria-current="page"]').waitFor();
    await page.getByRole('heading',{name:'Dashboard',exact:true}).first().waitFor();
    assert.equal(await page.locator('iframe[title="Working School Setup Wizard"]').count(),0);
    assert.equal(await page.getByLabel('School type').count(),0);
    const state=await snapshot(page);
    assert.equal(state.schoolConfigurations[0].type,type);
    assert.equal(state.schoolConfigurations[0].startsOn,schoolDay);
    assert.deepEqual(state.schoolConfigurations[0].exceptions,[{date:nonSchoolDay,kind:'pupil-free day'}]);
    const adminAttendance=page.locator('.nav-primary [data-admin-page="attendance"]');
    await adminAttendance.click();
    const office=page.frameLocator('iframe[title="Imported attendance"]');
    await office.getByRole('tab',{name:'OneSchool transfer',exact:true}).click();
    await office.locator('.rf-transfer summary').filter({hasText:(first.length+second.length)+' items need review'}).waitFor();
    const projection=await page.evaluate(({key,day,nonSchoolDay})=>{
     const modelAPI=window.RollFlowSchoolDashboard;
     const model=modelAPI.decodeSchool(localStorage.getItem(key));
     const now=new Date('2026-12-02T07:00:00Z');
     const attendance=modelAPI.schoolServiceProjection(model,'attendance',{mode:'admin'},now);
     const reports=(date)=>modelAPI.schoolAdminDashboardProjection(model,date,now);
     const pick=date=>attendance.attendanceData.records.filter(row=>row.date===date).map(row=>row.rollLabel);
     const due=reports(day).metrics.find(item=>item.key==='rolls').detail;
     return {scheduled:pick(day),nonSchool:pick(nonSchoolDay),due};
    },{key:schoolKey,day:schoolDay,nonSchoolDay});
    assert.deepEqual(projection.scheduled.sort(),[...first,...second].sort());
    assert.deepEqual(projection.nonSchool,[]);
    assert.equal(projection.due,'0 of '+(first.length+second.length)+' due rolls');
    const teacher=await openTeacher(context,url,1);
    assert.equal(await teacher.getByLabel('School type').count(),0);
    const actions=rollActions(teacher);
    assert.equal(await actions.count(),first.length);
    if(type==='distance'){
     assert.deepEqual(await actions.allTextContents(),['Verify attendance evidence','Verify attendance evidence']);
    }else{
     assert.deepEqual(await actions.allTextContents(),first.map(()=> 'Take attendance'));
    }
    if(['primary','special','distance','combined'].includes(type)){
     const period=type==='distance'?'STUDY':'P1';
     const classCard=teacher.locator('[data-rfw-lesson-card]').filter({has:teacher.locator('.rf-imported-day-time small',{hasText:new RegExp('^'+period+'$')})});
     assert.equal(await classCard.count(),1);
     assert.equal(await classCard.locator('[data-rfw-action=roll]').count(),0,'Non-roll timetable allocations must not offer attendance');
    }
    await actions.first().click();
    const form=teacher.locator('#roll');
    await form.waitFor();
    if(type==='distance')await teacher.getByText('Check the local participation and assigned-work record.',{exact:true}).waitFor();
    for(const select of await form.locator('select').all())await select.selectOption('Present');
    await form.getByRole('button',{name:'Save fictional attendance'}).click();
    const stored=await snapshot(page);
    const [key]=Object.keys(stored.attendance);
    assert.equal(Object.keys(stored.attendance).length,1);
    assert.equal(stored.attendanceReceipts[key].staffId,'DEMO-T001');
    assert.equal(Object.keys(stored.attendance[key]).length,type==='special'?1:2);
    if(type==='special'){
     assert.equal(Object.hasOwn(stored.attendance[key],'DEMO-S001'),false);
     const restored=restoreSnapshot(JSON.stringify({profile:stored.schoolProfile,school:stored}));
     assert.deepEqual(restored.school.attendance[key],stored.attendance[key]);
    }
    if(type==='primary'){
     // Rehearse the failure-capable transfer engine using the existing practice mode.
     await office.locator('[data-transfer-mode="practice"]').click();
     await office.getByRole('button',{name:'Prepare transfer batch',exact:true}).click();
     await office.getByRole('button',{name:'Simulate OneSchool upload',exact:true}).click();
     await office.getByRole('button',{name:'Check simulated import result',exact:true}).click();
     await office.getByRole('button',{name:'Open rejected record',exact:true}).click();
     await office.getByLabel('Verified student match').selectOption('DEMO-7183');
     await office.getByRole('button',{name:'Save verified match',exact:true}).click();
     await office.getByRole('button',{name:'Prepare retry batch',exact:true}).click();
     await office.getByRole('button',{name:'Simulate OneSchool upload',exact:true}).click();
     await office.getByRole('button',{name:'Check simulated import result',exact:true}).click();
     const transferred=await snapshot(page);
     const practice=transferred.officeAttendance.transfers['practice|'+schoolDay];
     assert.equal(practice.batches.length,2);
     assert.deepEqual(practice.batches[1].rows.map(row=>row.id),['DEMO-7183']);
     assert.equal(practice.batches[1].rows[0].result,'accepted');
    }
    if(type==='combined'){
     const secondary=await openTeacher(context,url,2);
     assert.equal(await rollActions(secondary).count(),second.length);
     await secondary.close();
    }
    if(type==='primary'){
     // Use the standalone wizard to schedule a change without importing anything again.
     const setup=await context.newPage();
     await setup.clock.setFixedTime(dateNow);
     await setup.goto(url+'school-sandbox.html?view=wizard');
     await setup.locator('.wizard-nav [data-step="0"]').click();
     await setup.getByRole('button',{name:'Configure the published school'}).click();
     assert.equal(await setup.getByLabel('Effective date').inputValue(),nonSchoolDay);
     await setup.getByLabel('Roll deadline after start (minutes)').fill('17');
     await setup.locator('#period-review [name="periods_confirm"]').check();
     await setup.getByRole('button',{name:'Save school configuration'}).click();
     await setup.getByRole('button',{name:'Finish setup and open dashboard'}).click();
     await setup.waitForURL('**/school-sandbox.html?view=dashboard');
     const updated=await snapshot(page);
     assert.equal(updated.schoolConfigurations.length,2);
     assert.equal(updated.schoolConfigurations[0].deadline,10);
     assert.equal(updated.schoolConfigurations[1].deadline,17);
     assert.deepEqual(updated.attendance[key],stored.attendance[key]);
     await setup.close();
    }
    assert.deepEqual(errors,[]);
    console.log(name+' · wizard, dashboard, attendance, calendar, roll receipt and transfer review passed');
   }finally{await context.close()}
  }
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error);process.exitCode=1});
