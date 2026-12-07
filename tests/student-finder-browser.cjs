const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright-core'),{startPublicServer}=require('./public-server.cjs');
const {fixture,KEY,DAY,NOW}=require('./admin-dashboard.cjs'),model=require('../school-sandbox.js');
const root=p=>p.locator('.rf-student-finder'),query=p=>root(p).locator('[data-rfsf-query]'),pick=(p,id)=>root(p).locator('[data-rfsf-pick="'+id+'"]'),tab=(p,k)=>root(p).locator('[data-rfsf-tab="'+k+'"]'),panel=p=>root(p).locator('#rfsf-tabpanel');
async function capture(p,name){const dir=process.env.RF_STUDENT_SCREENSHOTS;if(dir){fs.mkdirSync(dir,{recursive:true});await p.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'})}}
async function login(p,url){await p.goto(url);await p.locator('#demo-username').fill('admin');await p.locator('#demo-password').fill('admin');await p.locator('#demo-login-form button[type=submit]').click();await p.locator('.rf-compact-account summary').waitFor()}
async function go(p){await p.locator('.nav-primary [data-admin-page=students]').click();await query(p).waitFor();assert.equal(await root(p).locator('[data-rfsf-pick]').count(),0)}
async function back(p){await root(p).locator('[data-rfsf-back]').click();await query(p).waitFor()}
async function geo(p){const d=await root(p).evaluate(el=>({w:el.clientWidth,s:el.scrollWidth,r:el.getBoundingClientRect().right,v:innerWidth,doc:document.documentElement.scrollWidth}));assert(d.s<=d.w+3&&d.r<=d.v+3&&d.doc<=d.v+3,JSON.stringify(d))}
async function run(){
 const local=process.env.RF_PUBLIC_URL?null:await startPublicServer({prefix:'/RollFlow/'}),url=process.env.RF_PUBLIC_URL||local.url;let browser,stage='launch';const errors=[];
 function monitor(p){p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!m.location().url.endsWith('/favicon.ico'))errors.push(m.text())})}
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  stage='demo finder';const demo=await browser.newPage({viewport:{width:1440,height:1000},hasTouch:true});monitor(demo);await demo.clock.setFixedTime(new Date(NOW));await login(demo,url);await go(demo);await geo(demo);await capture(demo,'01-demo-empty');
  stage='add student';await root(demo).getByRole('button',{name:'Add student',exact:true}).click();
  const editor=demo.locator('#v32-student-editor');await editor.locator('[name=id]').fill('STUDENT-TEST');await editor.locator('[name=first]').fill('Fictional Alex');await editor.locator('[name=last]').fill('Student Test');await editor.locator('[name=preferred]').fill('Lex');await editor.locator('[name=group]').fill('7TEST');await editor.getByRole('button',{name:'Save student'}).click();
  await demo.locator('.rf-student-finder[data-rfsf-profile="STUDENT-TEST"]').waitFor();assert.equal(await root(demo).getAttribute('data-rfsf-profile'),'STUDENT-TEST');await capture(demo,'02-demo-profile');
  stage='edit student';await root(demo).locator('.rfsf-profile-actions [data-rfsf-action=edit]').click();await editor.locator('[name=preferred]').fill('Alex T');await editor.getByRole('button',{name:'Save student'}).click();assert.match(await root(demo).innerText(),/Alex T/);
  stage='demo profile tabs';for(const k of ['attendance','timetable','classes','movements','support','history']){await tab(demo,k).click();await panel(demo).waitFor();assert.equal(await tab(demo,k).getAttribute('aria-selected'),'true')}
  assert.match(await panel(demo).innerText(),/Student updated/);await back(demo);await query(demo).fill('Alex T');assert.equal(await pick(demo,'STUDENT-TEST').count(),1);await root(demo).locator('[data-rfsf-mode=table]').click();await pick(demo,'STUDENT-TEST').click();await back(demo);assert.equal(await query(demo).inputValue(),'Alex T');
  assert.equal(await root(demo).locator('[data-rfsf-summary]').count(),0,'Student summary tiles are absent');await root(demo).locator('[data-rfsf-filter=status]').selectOption('missing');await query(demo).fill('STUDENT-TEST');assert.equal(await pick(demo,'STUDENT-TEST').count(),1);
  await demo.context().close();
  stage='imported finder';const p=await browser.newPage({viewport:{width:1440,height:1000},hasTouch:true});monitor(p);await p.clock.setFixedTime(new Date(NOW));const raw=model.encodeSchool(fixture());await p.addInitScript(({key,raw})=>{if(!localStorage.getItem(key))localStorage.setItem(key,raw)},{key:KEY,raw});await login(p,url);await go(p);assert.equal(await root(p).getAttribute('data-rfsf-mode'),'imported');await capture(p,'03-imported-empty');
  await root(p).locator('[data-rfsf-filter=classCode]').selectOption('DEMO-ENG7');assert.equal(await root(p).locator('[data-rfsf-pick]').count(),2);await root(p).locator('[data-rfsf-filter=classCode]').selectOption('');await query(p).fill('Casey');await capture(p,'04-imported-results');await query(p).press('Enter');assert.equal(await root(p).getAttribute('data-rfsf-profile'),'DEMO-S002');
  assert.equal(await query(p).inputValue(),'Casey','Desktop retains the active search beside the profile');
  assert(await query(p).isVisible());
  assert.equal(await pick(p,'DEMO-S002').getAttribute('aria-pressed'),'true');
  const directory=await root(p).locator('.rfstu-directory').boundingBox(),record=await root(p).locator('.rfstu-record').boundingBox();
  assert(directory.x+directory.width<=record.x,'Desktop directory and student record sit alongside each other');
  const nav=root(p).getByRole('tablist',{name:'Student profile sections'});
  assert.equal(await nav.getAttribute('aria-orientation'),'vertical');
  assert.equal(await nav.getByRole('group',{name:'School day'}).getByRole('tab').count(),4);
  assert.equal(await nav.getByRole('group',{name:'Support and history'}).getByRole('tab').count(),3);
  const sidebarBox=await nav.boundingBox(),panelBox=await panel(p).boundingBox();
  assert(sidebarBox.x+sidebarBox.width<=panelBox.x,'Record sidebar sits beside the desktop record');
  await tab(p,'overview').press('ArrowDown');
  assert.equal(await tab(p,'attendance').getAttribute('aria-selected'),'true','Arrow Down selects the next section');
  await tab(p,'attendance').press('ArrowUp');
  assert.equal(await tab(p,'overview').getAttribute('aria-selected'),'true','Arrow Up selects the previous section');
  await capture(p,'05-imported-profile');
  stage='imported attendance and timetable';await tab(p,'attendance').click();assert.match(await panel(p).innerText(),/100.0%/);assert(await panel(p).locator('meter').count());await capture(p,'06-attendance');await tab(p,'timetable').click();assert.match(await panel(p).innerText(),/DEMO-ENG7/);await root(p).locator('[data-rfsf-range=week]').click();assert.match(await panel(p).innerText(),/Weekly timetable/);await root(p).locator('[data-rfsf-range=day]').click();await root(p).locator('[data-rfsf-day]').fill('2026-12-02');assert.match(await panel(p).innerText(),/No imported lessons/);
  stage='support and movements';await tab(p,'support').click();assert.match(await panel(p).innerText(),/Referral/);assert(!await panel(p).innerText().then(s=>s.includes('Fictional confidential note')));await back(p);assert.equal(await query(p).inputValue(),'Casey');await query(p).fill('DEMO-S001');await query(p).press('Enter');await tab(p,'movements').click();assert.match(await panel(p).innerText(),/Open pass/);
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),KEY),raw);
  stage='standalone mobile';await p.goto(url+'school-sandbox.html?view=students&query=DEMO-S002&theme=dark');await root(p).waitFor();assert.equal(await root(p).getAttribute('data-rfsf-profile'),'DEMO-S002');await p.setViewportSize({width:390,height:844});await geo(p);
  assert.equal(await query(p).isVisible(),false,'Mobile shows the record on its own');
  const mobileNav=await root(p).getByRole('tablist',{name:'Student profile sections'}).boundingBox();
  const mobilePanel=await panel(p).boundingBox();
  assert(mobileNav.y+mobileNav.height<=mobilePanel.y,'The groups move above the record on mobile');
  await capture(p,'07-standalone-mobile-dark');await tab(p,'attendance').tap();await geo(p);await back(p);await geo(p);assert.equal(await query(p).inputValue(),'DEMO-S002');
  assert.deepEqual(errors,[]);console.log('PASS: student finder actual browser navigation, editing, filters, tabs, read-only imported snapshot, responsive layout and dark mode.');
 }catch(e){console.error('Failed stage:',stage,errors);throw e}finally{try{if(browser)await browser.close()}finally{if(local)await new Promise((resolve,reject)=>local.server.close(err=>err?reject(err):resolve()))}}
}
run().catch(e=>{console.error(e);process.exitCode=1});
