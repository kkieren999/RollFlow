const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs');
const school=require('../school-sandbox.js');
const configuration=require('../school-configuration.js');

const key='rollflow_fictional_school_sandbox_v1';
const now=new Date('2026-12-02T04:30:00Z');
const day='2026-12-01';
const profile={name:'Banksia Crossing State College',year:2026};
const source=configuration.example('combined',[{day:'Tue',date:'01/12/2026'},{day:'Wed',date:'02/12/2026'}],school.SAMPLE.timetable.split('\n')[0]);
const initial=school.build(source);
const plan=configuration.defaults(initial,'combined');
let published=school.activate(school.preparePublication(null,initial,profile,[plan]),initial.staff.map(staff=>staff.id));
published={...published,staff:published.staff.map(staff=>({...staff,changed:true}))};
const secondary=published.lessons.filter(lesson=>lesson.date===day&&lesson.code.startsWith('DEMO-8A'));
for(const lesson of secondary.filter(lesson=>['FORM','P2'].includes(lesson.period))){
 const marks=Object.fromEntries(school.roster(published,lesson.staff,lesson.key).map(student=>[student.id,'Present']));
 published=school.schoolSaveAttendance(published,lesson.staff,lesson.key,marks,'',now);
}
const changed=secondary.find(lesson=>lesson.period==='P2').key;
const retained=secondary.find(lesson=>lesson.period==='FORM').key;
const nextSource={
 students:source.students+'\n"Example, Fictional Robin",DEMO-S005,DEMO-4A,4',
 timetable:source.timetable.replace('P2,10:30,11:45,DEMO-T002','P2,10:30,11:50,DEMO-T002'),
 memberships:source.memberships+'\nDEMO-S005,DEMO-4A-AM\nDEMO-S005,DEMO-4A-LIT\nDEMO-S005,DEMO-4A-PM'
};

async function file(frame,name,value){
 await frame.locator('input[name="'+name+'"]').setInputFiles({name:name+'.csv',mimeType:'text/csv',buffer:Buffer.from(value)});
}
const model=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
async function intoReconciliation(frame){
 await frame.locator('#period-review [name="periods_confirm"]').check();
 await frame.getByRole('button',{name:'Continue to reconciliation',exact:true}).click();
 await frame.getByRole('heading',{name:'What will change',exact:true}).waitFor();
}

(async()=>{
 const {server,url}=await startPublicServer({prefix:'/RollFlow/'});
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:1440,height:1024}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  page.setDefaultTimeout(12000);
  await page.clock.setFixedTime(now);
  await page.addInitScript(({key,school})=>{if(!localStorage.getItem(key))localStorage.setItem(key,school);},{key,school:JSON.stringify(published)});
  await page.goto(url);
  await page.locator('#demo-username').fill('admin');
  await page.locator('#demo-password').fill('admin');
  await page.locator('#demo-login-form button[type=submit]').click();
  const centreNav=page.locator('.nav-primary [data-admin-page="oneschool"]');
  await centreNav.click();
  assert.equal(await page.locator('iframe').count(),0);
  await page.getByRole('heading',{name:'Current published data',exact:true}).waitFor();
  await page.getByRole('heading',{name:'Import history',exact:true}).waitFor();
  assert.match(await page.locator('.rf-import-centre-current').innerText(),/Version 1/);
  const hero=page.locator('.rf-import-centre-hero');
  assert.match(await hero.evaluate(element=>getComputedStyle(element).backgroundImage),/linear-gradient/);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await hero.evaluate(element=>element.getBoundingClientRect().right<=innerWidth),true);
  await page.setViewportSize({width:1440,height:1024});

  await page.getByText('School setup and training tools',{exact:true}).click();
  await page.getByRole('button',{name:'Open masked timetable importer',exact:true}).click();
  await page.locator('#os-live-import').waitFor();
  await page.getByRole('button',{name:'Back to OneSchool Import Centre',exact:true}).click();

  await page.getByRole('button',{name:'Start new import',exact:true}).click();
  const frame=page.frameLocator('iframe[title="School report import"]');
  await frame.getByRole('heading',{name:'School report import',exact:true}).waitFor();
  assert.equal(await frame.getByLabel('School type').count(),0);
  assert.equal(await frame.getByLabel('School name').count(),0);
  for(const [name,value] of Object.entries(nextSource))await file(frame,name,value);
  await file(frame,'memberships',nextSource.memberships+'\nDEMO-S005,DOES-NOT-EXIST');
  await frame.locator('#imports [name="fictional"]').check();
  await frame.getByRole('button',{name:'Validate and preview',exact:true}).click();
  await frame.getByRole('alert').filter({hasText:'membership refers to a missing class'}).waitFor();
  assert.equal(await frame.locator('input[name="memberships"]').getAttribute('aria-invalid'),'true');
  assert.equal(await frame.locator('input[name="students"]').evaluate(field=>field.files.length),1);
  assert.equal(await frame.locator('input[name="timetable"]').evaluate(field=>field.files.length),1);
  assert.deepEqual(await model(page),published);
  await file(frame,'memberships',nextSource.memberships);
  await frame.getByRole('button',{name:'Validate and preview',exact:true}).click();
  await intoReconciliation(frame);
  assert.equal(await frame.getByText('School Configuration',{exact:false}).count(),0);
  const impact=frame.locator('.rf-import-impact');
  assert.deepEqual(await impact.locator('dd').allTextContents(),['1','0','1','1']);
  await impact.getByText('Why rolls will be archived',{exact:true}).click();
  await impact.getByText(/DEMO-8A-MAT · Lesson changed or removed/).waitFor();
  assert.deepEqual(await model(page),published);
  await frame.locator('#apply [name="confirm"]').check();
  await frame.getByRole('button',{name:'Publish school data',exact:true}).click();
  await page.getByRole('status').filter({hasText:'School data published. This import is now in use.'}).waitFor();
  await page.getByRole('heading',{name:'Current published data',exact:true}).waitFor();
  assert.match(await page.locator('.rf-import-centre-current').innerText(),/Version 2/);
  const columns=await page.getByRole('row').allTextContents();
  assert(columns.some(text=>/1.*Superseded/.test(text)));
  const revised=await model(page);
  assert.deepEqual(revised.schoolConfigurations,[plan]);
  assert.equal(revised.students.length,5);
  assert.deepEqual(Object.keys(revised.attendance),[retained]);
  assert.equal(revised.archivedAttendance[0].key,changed);
  assert.deepEqual(revised.attendanceReceipts[retained],published.attendanceReceipts[retained]);

  await page.getByRole('button',{name:'Start new import',exact:true}).click();
  for(const [name,value] of Object.entries(nextSource))await file(frame,name,value);
  await frame.locator('#imports [name="fictional"]').check();
  await frame.getByRole('button',{name:'Validate and preview',exact:true}).click();
  await intoReconciliation(frame);
  await frame.locator('#apply [name="confirm"]').check();
  await page.evaluate(({key,snapshot})=>localStorage.setItem(key,JSON.stringify({...snapshot,destinations:['Updated in another workspace']})),{key,snapshot:revised});
  await frame.getByRole('button',{name:'Publish school data',exact:true}).click();
  await frame.getByRole('alert').filter({hasText:'changed in another tab or window'}).waitFor();
  const latest=await model(page);
  assert.deepEqual(latest.destinations,['Updated in another workspace']);
  assert.equal(latest.publicationHistory.length,2);
  await frame.getByRole('button',{name:'Back to OneSchool Import Centre',exact:true}).click();
  await page.getByRole('heading',{name:'Current published data',exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('Import Centre: current data and history, masked training, report replacement, exact attendance impact, publication, stale-write protection and cancellation passed.');
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error);process.exitCode=1});
