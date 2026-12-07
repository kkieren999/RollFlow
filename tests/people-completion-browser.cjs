const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright-core');
const M=require('../school-sandbox.js'),{fixture,KEY,DAY,NOW}=require('./admin-dashboard.cjs'),{startPublicServer}=require('./public-server.cjs');
(async()=>{
 const {server,url}=await startPublicServer();let browser,activePage,stage='launch';const errors=[],dir=process.env.RF_PHASE2_SCREENSHOTS;
 const photo=async(p,name)=>{if(dir){fs.mkdirSync(dir,{recursive:true});await p.screenshot({path:path.join(dir,'people-'+name+'.png'),animations:'disabled'})}};
 const monitor=p=>{activePage=p;p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))};
 const fit=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'No document overflow');
 const reviewClass=async(p,label)=>{
  const search=p.locator('[data-rfw-query]');
  if(label==='teacher'||label==='imported-teacher'){
   const results=p.locator('[data-rfw-results]'),prompt=results.getByText('Find a class to get started',{exact:true});
   await prompt.waitFor();
   assert.equal(await results.locator('[data-rfw-class]').count(),0);
   await search.fill('   ');
   await prompt.waitFor();
   await search.fill('no-such-class');
   await results.getByText('No matching classes',{exact:true}).waitFor();
   await p.getByRole('button',{name:'Clear class search',exact:true}).click();
   await prompt.waitFor();
   assert(await search.evaluate(el=>document.activeElement===el),'Clearing class search restores focus');
  }
  for(const term of label.startsWith('imported-')?['DEMO-']:['Mathematics','English','Care']){
   await search.fill(term);
   if(await p.locator('[data-rfw-class]').count())break;
  }
  if(!await p.locator('[data-rfw-class]').count())return;
  const code=await p.locator('[data-rfw-class]').first().getAttribute('data-rfw-class');
  await p.locator('[data-rfw-query]').fill(code);await p.locator('[data-rfw-open-record]').first().click();
  if(label==='teacher'){await p.getByRole('tab',{name:'Attendance',exact:true}).click();await p.locator('[data-rfw-action=class-attendance]').click();assert.match(await p.locator('.page-bar h1').innerText(),/Attendance/);assert.equal(await p.locator('[data-rf-overview-class][aria-pressed=true]').getAttribute('data-rf-overview-class'),code);await p.locator('[data-people-return]').click()}
  if(await p.getByRole('tab',{name:'Enrolments',exact:true}).count()){await p.getByRole('tab',{name:'Enrolments',exact:true}).click();assert(!await p.locator('#rfw-panel').innerText().then(s=>s.includes('confidential note')))}
  if(await p.getByRole('tab',{name:'Classroom Management',exact:true}).count()){
   await p.getByRole('tab',{name:'Classroom Management',exact:true}).click();await p.locator('[data-rfw-action=classroom-records]').click();
   await p.locator('[data-service-kind=classroom]').waitFor();assert.equal(await p.locator('[data-service-filter=query]').inputValue(),code);
   await p.locator('[data-people-return]').click();assert.equal(await p.locator('[data-rfw-profile]').getAttribute('data-rfw-profile'),code);
  }
  if(await p.getByRole('tab',{name:'Seating Plan',exact:true}).count()){
   await p.getByRole('tab',{name:'Seating Plan',exact:true}).click();await p.locator('[data-rfw-action=class-seating]').click();await p.locator('[data-service-seat-class]').waitFor();assert.equal(await p.locator('[data-service-seat-class]').inputValue(),code);await p.locator('[data-people-return]').click();
  }
  if(await p.getByRole('tab',{name:'Students',exact:true}).count()){
   await p.getByRole('tab',{name:'Students',exact:true}).click();
   if(await p.locator('[data-rfw-download]').count()){
    const download=p.waitForEvent('download');await p.locator('[data-rfw-download]').click();const d=await download;const csv=fs.readFileSync(await d.path(),'utf8');assert(csv.includes(code));assert(!csv.includes('confidential note'));
   }
  }
  for(const theme of ['light','dark']){
   await p.setViewportSize({width:1440,height:1000});
   await p.getByRole('button',{name:'Close class record'}).click();
   if(label.startsWith('imported-')){if(await p.locator('html').getAttribute('data-theme')!==theme)await p.locator('#school-theme').click();assert.equal(await p.locator('html').getAttribute('data-theme'),theme)}
   else{await p.locator('.rf-compact-account summary').click();await p.locator('.rf-compact-account-panel').getByRole('button',{name:'My Preferences',exact:true}).click();await p.locator(label==='teacher'?'[data-v2-setting=theme]':'[data-rf-personal-setting=theme]').selectOption(theme==='dark'?'Dark':'Light');assert.equal(await p.locator('body').getAttribute('data-theme'),theme==='dark'?'Dark':'Light');await p.locator('.nav-primary [data-rf-module=class-management]').click();await p.locator('[data-rfw-class]').first().waitFor();await p.locator('[data-rfw-open-record]').first().click();assert.equal(await p.locator('[data-rfw-profile]').getAttribute('data-rfw-profile'),code);}
   if(label.startsWith('imported-'))await p.locator('[data-rfw-open-record="'+code+'"]').click();
   if(await p.getByRole('tab',{name:'Students',exact:true}).count())await p.getByRole('tab',{name:'Students',exact:true}).click();
   for(const width of [1440,820,390]){await p.setViewportSize({width,height:1000});await fit(p);if(['teacher','imported-teacher','imported-ylc'].includes(label))await photo(p,label+'-class-'+width+'-'+theme)}
  }
  await p.setViewportSize({width:1440,height:1000});await p.emulateMedia({media:'print'});assert.equal(await p.locator('[data-rfw-back]').evaluate(el=>getComputedStyle(el).display),'none');await p.emulateMedia({media:'screen'});await p.locator('[data-rfw-back]').click();assert.equal(await p.locator('[data-rfw-query]').inputValue(),code);
 };
 const reviewStudent=async(p,label)=>{
  await p.locator('.rf-student-finder [data-rfsf-filter=status]').selectOption('any');if(!await p.locator('[data-rfsf-pick]').count())return;
  const id=await p.locator('[data-rfsf-pick]').first().getAttribute('data-rfsf-pick');await p.locator('[data-rfsf-query]').fill(id);await p.locator('[data-rfsf-pick]').first().click();
  const teachingTools=p.getByRole('dialog',{name:'Student teaching tools'});
  if(label==='teacher'&&await teachingTools.count()){
   await teachingTools.getByRole('button',{name:'Student details'}).click();
   assert(!await p.locator('#review-dialog').innerText().then(t=>t.includes('confidential note')));
   await p.keyboard.press('Escape');
   await teachingTools.getByRole('button',{name:'Class Percentage of Attendance'}).click();
   assert.match(await p.locator('#review-dialog').innerText(),/Attendance breakdown/);
   await p.keyboard.press('Escape');
   await p.setViewportSize({width:390,height:844});await fit(p);
   assert(await teachingTools.locator('.drawer').evaluate(el=>{
    const box=el.getBoundingClientRect();
    return box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight;
   }),'Teaching tools fit a narrow screen');
   await p.keyboard.press('Escape');assert.equal(await p.locator('[data-rfsf-query]').inputValue(),id);
   await p.setViewportSize({width:1440,height:1000});
   return;
  }
  await p.getByRole('tab',{name:'Activity History',exact:true}).click();assert(!await p.locator('#rfsf-tabpanel').innerText().then(t=>t.includes('confidential note')));
  for(const [tab,action]of [['Attendance','student-attendance'],['Movements','student-movements'],['Support & Actions','student-support']])if(await p.getByRole('tab',{name:tab,exact:true}).count()){
   await p.getByRole('tab',{name:tab,exact:true}).click();const b=p.locator('[data-rfsf-action='+action+']');if(await b.count()){await b.click();const record=p.locator('.rf-absence-record');if(action==='student-attendance'&&label==='office'){await record.waitFor();assert.match(await record.innerText(),new RegExp(id));assert.equal(await record.getByRole('button',{name:'Record explanation'}).count(),1)}else{const search=p.locator(label==='teacher'&&action==='student-attendance'?'#rf-overview-query':'[data-service-filter=query]');await search.waitFor();assert.equal(await search.inputValue(),id);}if(label==='teacher'&&action==='student-attendance')assert.match(await p.locator('.page-bar h1').innerText(),/Attendance/);await p.locator('[data-people-return]').click();assert.equal(await p.locator('[data-rfsf-profile]').getAttribute('data-rfsf-profile'),id)}
  }
  await p.locator('[data-rfsf-back]').click();assert.equal(await p.locator('[data-rfsf-query]').inputValue(),id);await fit(p);
 };
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const id of ['teacher','hod','ylc','business','office','aide','learning','relief','guidance']){
   stage='training '+id;const c=await browser.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();monitor(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url);await p.locator('#demo-username').fill(id);await p.locator('#demo-password').fill(id);await p.locator('#demo-login-form button[type=submit]').click();
   const attr=id==='teacher'?'data-nav':'data-rfu-page',nav=route=>p.locator('.nav-primary ['+attr+'='+route+']');
   if(await nav(id==='teacher'?'search':'students').count()){await nav(id==='teacher'?'search':'students').click();await reviewStudent(p,id)}
   if(await nav('staff').count()){await nav('staff').click();await p.locator('[data-rfsf-summary=active]').click();if(await p.locator('[data-rfsf-pick]').count()){await p.locator('[data-rfsf-pick]').first().click();assert.equal(await p.getByRole('tab',{name:'Account',exact:true}).count(),0);if(await p.getByRole('tab',{name:'Workforce',exact:true}).count())await p.getByRole('tab',{name:'Workforce',exact:true}).click()}}
   const classes=nav(id==='teacher'?'finder':'classes');if(await classes.count()){await classes.click();await reviewClass(p,id)}await c.close();
  }
  for(const role of ['teacher','principal','deputy','hod','ylc','business','office']){
   stage='imported '+role;let school=fixture();if(role!=='teacher')school=M.schoolSetLeadership(school,'DEMO-T001',role,role==='hod'?'English':role==='ylc'?'7':'',new Date(NOW));const c=await browser.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();monitor(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view=rehearsal');await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:M.encodeSchool(school)});await p.reload();await p.locator('#login select').selectOption('DEMO-T001');await p.locator('#login button:not([type=button])').click();
   const raw=await p.evaluate(key=>localStorage.getItem(key),KEY),attr=role==='teacher'?'data-staff-page':'data-leader-page',nav=route=>p.locator('['+attr+'='+route+']');
   if(await nav('students').count()){await nav('students').click();await reviewStudent(p,'imported-'+role)}
   await nav('classes').click();await reviewClass(p,'imported-'+role);
   assert.equal(await p.evaluate(key=>localStorage.getItem(key),KEY),raw,'Profiles and exports preserve imported records');await c.close();
  }
  stage='admin imported deep link';{
   const c=await browser.newContext(),p=await c.newPage();monitor(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view=classes');await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:M.encodeSchool(fixture())});await p.goto(url+'school-sandbox.html?view=classes&query=DEMO-ENG7&record=DEMO-ENG7');await p.getByRole('tab',{name:'Seating Plan',exact:true}).click();await p.locator('[data-rfw-action=class-seating]').click();await p.locator('[data-service-seat-class]').waitFor();assert.equal(await p.locator('[data-service-seat-class]').inputValue(),'DEMO-ENG7');await p.getByRole('link',{name:'Back to class profile',exact:true}).click();assert.equal(await p.locator('[data-rfw-profile]').getAttribute('data-rfw-profile'),'DEMO-ENG7');await c.close();
  }
  stage='imported absence explanation';{
   const c=await browser.newContext({viewport:{width:390,height:844}}),p=await c.newPage();monitor(p);
   await p.clock.setFixedTime(new Date('2026-12-07T05:00:00Z'));
   const school=fixture(),lesson=school.lessons.find(l=>l.staff==='DEMO-T001');
   school.attendance[lesson.key]['DEMO-S002']='Absent';
   const recordUrl=url+'school-sandbox.html?view=attendance&back=students&query=DEMO-S002&tab=students';
   await p.goto(recordUrl);
   await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:M.encodeSchool(school)});
   await p.reload();
   const record=p.locator('.rf-absence-record'),editor=p.getByRole('dialog',{name:'Record absence explanation'});
   await record.getByRole('button',{name:'Record explanation'}).click();
   assert.equal(await editor.locator('[data-absence-count]').innerText(),'0 periods selected');
   await editor.getByRole('radio',{name:'Date range'}).check();
   await editor.getByLabel('End date').fill('2026-12-03');
   assert.equal(await editor.locator('[data-absence-count]').innerText(),'1 period selected');
   await editor.getByLabel('Reason').selectOption('Medical appointment');
   await editor.getByLabel('Note (optional)').fill('Family called.');
   await editor.getByRole('button',{name:'Save explanation'}).click();
   await editor.waitFor({state:'hidden'});
   assert.match(await record.innerText(),/Explanation saved for 1 period/);
   const row=record.getByRole('row').filter({hasText:'Explained · Medical appointment'});
   assert.match(await row.innerText(),/Absent/);
   await row.locator('summary').click();
   assert.match(await row.innerText(),/Recorded by Administrator/);
   assert.match(await row.innerText(),/Family called/);
   const stored=JSON.parse(await p.evaluate(key=>localStorage.getItem(key),KEY));
   assert.deepEqual(stored.attendance,school.attendance);
   await p.reload();
   assert.match(await record.innerText(),/Explained · Medical appointment/);
   await fit(p);await c.close();
  }
  assert.deepEqual(errors,[]);console.log('PASS people completion browser: scoped profiles, operational links/return, preserved filters, classroom/seating context, CSV, admin deep links and responsive layouts.');
 }catch(e){if(activePage&&!activePage.isClosed())await photo(activePage,'failure').catch(()=>{});console.error('People completion failed at',stage);throw e}finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
