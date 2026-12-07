// Exercise the actual allowlisted Pages project URL and both Admin data modes.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs');
const {fixture,KEY,DAY,NEXT,NOW}=require('./admin-dashboard.cjs');
const {encodeSchool}=require('../school-sandbox.js');
const root='.rf-admin-dashboard';
const screenshotDir=process.env.RF_DASH_SCREENSHOTS;
const heading='School Administration Command Centre';
const dashboard=page=>page.locator(root);
const metric=(page,key)=>dashboard(page).locator('[data-rf-dash-metric="'+key+'"]');
const value=(page,key)=>metric(page,key).locator('.rf-dash-metric-value').innerText();
const search=page=>dashboard(page).getByRole('combobox',{name:'School-wide search'});
async function ready(page,mode){
 await dashboard(page).waitFor();
 assert.equal(await dashboard(page).getAttribute('data-rf-dashboard-mode'),mode);
 assert.equal(await dashboard(page).getByRole('heading',{name:heading}).count(),1);
 assert.equal(await page.locator('iframe[title="Imported dashboard"]').count(),0,'Dashboard is native to the admin shell');
 await search(page).waitFor();
 assert.equal(await search(page).getAttribute('placeholder'),'Find a student, staff member, class or room…');
 assert.equal(await dashboard(page).locator('.rf-smart-search-icon circle').count(),1);
 assert.equal(await dashboard(page).locator('.rf-dash-metric').count(),4);
}
async function login(page,url,id='admin'){
 await page.goto(url);
 await page.locator('#demo-username').fill(id);await page.locator('#demo-password').fill(id);
 await page.locator('#demo-login-form button[type=submit]').click();
 await page.locator('.rf-compact-account summary').waitFor();
}
async function goDashboard(page,mode='imported'){
 await page.locator('.nav-primary [data-admin-page=dashboard]').click();
 await ready(page,mode);
}
async function pick(page,q,label,method='keyboard'){
 await search(page).fill(q);
 const result=dashboard(page).getByRole('option').filter({hasText:label});
 await result.waitFor();
 assert.equal(await result.count(),1);
 if(method==='keyboard'){assert.equal(await dashboard(page).getByRole('option').count(),1);await search(page).press('Enter')}
 else if(method==='touch')await result.tap();
 else await result.click();
}
async function capture(page,name,full=false){
 if(!screenshotDir)return;
 fs.mkdirSync(screenshotDir,{recursive:true});
 await page.screenshot({path:path.join(screenshotDir,name+'.png'),animations:'disabled'});
 if(full){
  // The application has an internal scrolling workspace. Capture the lower
  // sections in their real viewport instead of a clipped oversized element.
  await dashboard(page).locator('.rf-dash-foot').scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(screenshotDir,name+'-details.png'),animations:'disabled'});
  await dashboard(page).locator('.rf-dash-header').scrollIntoViewIfNeeded();
 }
}
async function geometry(page,label){
 const dims=await dashboard(page).evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,doc:document.documentElement.scrollWidth,viewport:innerWidth}));
 assert(dims.scroll<=dims.width+3&&dims.doc<=dims.viewport+3&&dims.right<=dims.viewport+3&&dims.left>=-3,label+' dashboard geometry '+JSON.stringify(dims));
 const icons=await dashboard(page).locator('.rf-dash-panel-icon,.rf-dash-metric-icon').evaluateAll(nodes=>{
  const lum=c=>{const parts=c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*parts[0]+.7152*parts[1]+.0722*parts[2]};
  return nodes.map(n=>{const s=getComputedStyle(n),a=lum(s.color),b=lum(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)});
 });
 assert(icons.every(c=>c>=3),label+' icon contrast '+JSON.stringify(icons));
}
async function theme(page,value){
 await page.locator('.rf-compact-account summary').click();
 await page.locator('.rf-compact-account-panel').getByRole('button',{name:'My Preferences',exact:true}).click();
 await page.locator('[data-rf-personal-setting=theme]').selectOption(value);
 assert.equal(await page.locator('body').getAttribute('data-theme'),value);
}
async function run(){
 const local=process.env.RF_PUBLIC_URL?null:await startPublicServer({prefix:'/RollFlow/'}),url=process.env.RF_PUBLIC_URL||local.url;
 let browser,stage='launch';
 const errors=[];
 const monitor=page=>{
  page.on('pageerror',e=>errors.push('script: '+e.message));
  page.on('console',m=>{if(m.type()==='error'&&!m.location().url.endsWith('/favicon.ico'))errors.push('console: '+m.text()+' '+m.location().url)});
  page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push('HTTP '+r.status()+' '+r.url())});
 };
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const demoCtx=await browser.newContext({viewport:{width:1440,height:1050},locale:'en-AU',hasTouch:true}),demo=await demoCtx.newPage();monitor(demo);
  await demo.clock.setFixedTime(new Date(NOW));
  stage='allowlisted assets';
  for(const [name,type] of [['admin-dashboard.js',/javascript/],['styles/admin-dashboard.css',/text\/css/],['school-sandbox.js',/javascript/],['smart-select.js',/javascript/]]){
   const r=await demo.request.get(url+name+'?v=command-centre-1');assert.equal(r.status(),200,name);assert.match(r.headers()['content-type'],type,name+' mime');assert(!(await r.text()).startsWith('<!DOCTYPE'),name+' not an HTML error page');
  }
  stage='demo dashboard';
  await login(demo,url);await ready(demo,'demo');
  if(process.env.RF_EXPECT_SHA)assert.equal(await demo.locator('meta[name=rollflow-build]').getAttribute('content'),process.env.RF_EXPECT_SHA);
  assert.equal(await value(demo,'cover'),'—');assert.match(await metric(demo,'cover').innerText(),/requires an imported school/);
  assert.match(await dashboard(demo).innerText(),/Training demo/);assert.equal(await demo.locator('.rf-room-notices').count(),0);
  await geometry(demo,'demo desktop');await capture(demo,'01-admin-demo-desktop-light',true);
  stage='demo search and navigation';
  await search(demo).fill('not-a-rollflow-record');assert.equal(await dashboard(demo).getByRole('option').count(),0);assert.match(await dashboard(demo).locator('.rf-smart-status').innerText(),/No matching/);
  assert.deepEqual(await search(demo).evaluate(input=>{
   const style=getComputedStyle(input);return [style.minHeight,style.borderRadius,style.fontSize,style.paddingInlineStart];
  }),['48px','9px','15px','42px']);
  await dashboard(demo).getByRole('button',{name:'Clear school-wide search'}).click();
  assert.equal(await search(demo).inputValue(),'');
  assert.equal(await dashboard(demo).locator('[data-rf-dash-search]').inputValue(),'');
  await search(demo).press('Escape');
  await pick(demo,'STF003','Sarah Williams');assert.match(await demo.locator('main.main').innerText(),/Sarah Williams/);
  await goDashboard(demo,'demo');await pick(demo,'S18001','Olivia Bennett','click');assert.match(await demo.locator('main.main').innerText(),/Olivia Bennett/);await demo.getByRole('button',{name:'Close student record'}).click();
  await goDashboard(demo,'demo');await pick(demo,'ENG071A','ENG071A');assert.match(await demo.locator('main.main').innerText(),/ENG071A/);
  await goDashboard(demo,'demo');await metric(demo,'rolls').click();assert.equal(await demo.locator('#rfa-attendance-filter input[name=day]').inputValue(),DAY);
  await goDashboard(demo,'demo');await dashboard(demo).locator('[data-rf-dash-date]').fill('2026-12-12');assert.match(await dashboard(demo).locator('.rf-dash-day-note').innerText(),/No scheduled lessons/);
  await dashboard(demo).getByRole('button',{name:'Today',exact:true}).click();
  stage='demo layout and role isolation';
  await dashboard(demo).getByRole('button',{name:'Customize'}).click();await dashboard(demo).locator('[data-rf-dash-section=activity][data-rf-dash-layout=toggle]').uncheck();
  assert.equal(await dashboard(demo).locator('[data-rf-dash-panel=activity]').count(),0);
  await dashboard(demo).getByRole('button',{name:'Refresh'}).click();assert.equal(await dashboard(demo).locator('[data-rf-dash-panel=activity]').count(),0);
  await dashboard(demo).getByRole('button',{name:'Restore default layout'}).click();assert.equal(await dashboard(demo).locator('[data-rf-dash-panel=activity]').count(),1);
  await dashboard(demo).getByRole('button',{name:'Customize'}).click();
  await demo.locator('.rf-compact-account summary').click();await demo.locator('.rf-compact-account-panel [data-demo-signout]').click();
  await login(demo,url,'teacher');assert.equal(await dashboard(demo).count(),0,'Teacher must not see the school-wide admin directory');await demoCtx.close();

  stage='imported dashboard';
  const ctx=await browser.newContext({viewport:{width:1440,height:1050},locale:'en-AU',hasTouch:true}),page=await ctx.newPage();monitor(page);
  await page.clock.setFixedTime(new Date(NOW));
  const raw=encodeSchool(fixture());await page.addInitScript(({key,raw})=>{if(!localStorage.getItem(key))localStorage.setItem(key,raw)},{key:KEY,raw});
  await login(page,url);await ready(page,'imported');
  assert.equal(await value(page,'rolls'),'50%');assert.equal(await value(page,'cover'),'1');assert.equal(await value(page,'movements'),'1');assert.equal(await value(page,'referrals'),'1');
  assert.match(await metric(page,'rolls').innerText(),/1 of 2 due rolls/);assert.match(await metric(page,'movements').innerText(),/1 overdue/);
  assert.match(await dashboard(page).locator('[data-rf-dash-panel=attention]').innerText(),/Urgent support cases/);assert.match(await dashboard(page).locator('[data-rf-dash-panel=activity]').innerText(),/Attendance roll submitted/);
  assert(!await dashboard(page).innerText().then(s=>s.includes('Fictional confidential note')));assert(!await dashboard(page).innerText().then(s=>s.includes('Olivia Bennett')),'Legacy data must not appear in imported dashboard');
  await geometry(page,'imported desktop');await capture(page,'02-admin-imported-desktop-light',true);
  stage='date picker and drill-downs';
  await dashboard(page).locator('[data-rf-dash-date]').fill('2026-12-02');assert.equal(await value(page,'rolls'),'—');assert.match(await dashboard(page).locator('.rf-dash-day-note').innerText(),/next scheduled school day/);
  await dashboard(page).getByRole('button',{name:'View next day'}).click();assert.equal(await dashboard(page).locator('[data-rf-dash-date]').inputValue(),NEXT);assert.equal(await value(page,'rolls'),'—');
  await dashboard(page).getByRole('button',{name:'Today',exact:true}).click();
  await metric(page,'rolls').click();let frame=page.frameLocator('iframe[title="Imported attendance"]');await frame.getByRole('heading',{name:'Attendance Overview'}).waitFor();assert.equal(await frame.locator('#attendance-day').inputValue(),DAY);assert.match(await frame.locator('#app').innerText(),/1 fictional class rolls saved/);
  await goDashboard(page);await metric(page,'cover').click();frame=page.frameLocator('iframe[title="Imported workforce"]');await frame.getByRole('heading',{name:'Relief & Workforce Management'}).waitFor();assert.equal(await frame.locator('#workforce-day').inputValue(),DAY);assert.match(await frame.locator('#app').innerText(),/Fictional Avery Nguyen/);assert.equal(await frame.locator('#relief-assign select[name=relief] option[value=DEMO-T003]').count(),1);assert.equal(await frame.locator('#relief-assign select[name=relief] option[value=DEMO-T004]').count(),0);
  await goDashboard(page);await dashboard(page).locator('[data-rf-dash-attention=case-urgent]').click();frame=page.frameLocator('iframe[title="Imported alerts"]');await frame.getByRole('heading',{name:'Staff updates',exact:true}).waitFor();assert(await frame.getByRole('button',{name:'Clear Student support filter'}).isVisible());assert.doesNotMatch(await frame.locator('[data-service-results]').innerText(),/Outstanding attendance roll/);
  await goDashboard(page);await metric(page,'referrals').click();await page.frameLocator('iframe[title="Imported student-actions"]').locator('.rf-support-existing > summary').click();await page.frameLocator('iframe[title="Imported student-actions"]').getByRole('heading',{name:'Student support cases'}).waitFor();
  stage='imported Smart Select search';
  await goDashboard(page);await search(page).fill('taylor');assert.match(await dashboard(page).getByRole('option').innerText(),/DEMO-T1/);await search(page).fill('nguyen');assert.match(await dashboard(page).getByRole('option').innerText(),/DEMO-T3/);await search(page).fill('Fictional Taylor Example');
  assert.equal(await dashboard(page).getByRole('option').count(),1);await capture(page,'03-school-search-desktop-light');await search(page).press('Escape');
  await pick(page,'DEMO-T1','Fictional Taylor Example');const staffProfile=page.locator('.rf-staff-finder[data-rfsf-profile=DEMO-T001]');await staffProfile.getByRole('heading',{name:'Fictional Taylor Example'}).waitFor();assert.equal(await page.locator('iframe[title="Imported staff"]').count(),0);await staffProfile.locator('.rfsf-profile-actions [data-rfsf-action=accounts]').click();frame=page.frameLocator('iframe[title="Imported accounts"]');await frame.getByRole('heading',{name:'Account Management'}).waitFor();assert.equal(await frame.locator('#directory-search input').inputValue(),'DEMO-T001');assert.equal(await frame.locator('#activate tbody tr').count(),1);assert.match(await frame.locator('#activate tbody').innerText(),/Fictional Taylor Example/);
  await goDashboard(page);await pick(page,'DEMO-S002','Fictional Casey Example','click');const studentProfile=page.locator('.rf-student-finder[data-rfsf-profile=DEMO-S002]');await studentProfile.getByRole('heading',{name:'Fictional Casey Example'}).waitFor();assert.equal(await page.locator('iframe[title="Imported students"]').count(),0);assert.match(await studentProfile.innerText(),/DEMO-S002/);await studentProfile.getByRole('button',{name:'Close student record'}).click();
  await goDashboard(page);await pick(page,'DEMO-MAT8','DEMO-MAT8');frame=page.frameLocator('iframe[title="Imported classes"]');await page.getByRole('heading',{name:'Class Finder',exact:true,level:1}).waitFor();await frame.locator('[data-rfw-query]').waitFor();assert.equal(await frame.getByRole('heading',{name:'Class Finder',exact:true}).count(),0);assert.equal(await frame.locator('[data-rfw-class="DEMO-MAT8"]').count(),1);await frame.locator('[data-rfw-open-record="DEMO-MAT8"]').click();await frame.getByRole('heading',{name:'Class record',exact:true}).waitFor();assert.match(await frame.locator('[data-rfw-profile]').getAttribute('data-rfw-profile'),/DEMO-MAT8/);
  await goDashboard(page);await pick(page,'DEMO-R2','DEMO-R2','click');frame=page.frameLocator('iframe[title="Imported master"]');await frame.getByRole('heading',{name:'Master Timetable'}).waitFor();assert.equal(await frame.locator('#school-day').inputValue(),DAY);assert.equal(await frame.locator('tbody tr').count(),1);assert.match(await frame.locator('tbody').innerText(),/DEMO-R2/);
  stage='responsive layout, dark and touch';
  await goDashboard(page);await theme(page,'Dark');await goDashboard(page);await capture(page,'04-admin-imported-desktop-dark',true);
  await page.setViewportSize({width:820,height:1180});await geometry(page,'imported tablet dark');await capture(page,'05-admin-tablet-dark',true);
  await page.setViewportSize({width:390,height:844});await geometry(page,'imported mobile dark');await capture(page,'06-admin-phone-dark',true);
  await search(page).fill('DEMO-S003');await capture(page,'07-school-search-phone-dark');
  await dashboard(page).getByRole('option').tap();await page.locator('.rf-student-finder[data-rfsf-profile=DEMO-S003]').getByRole('heading',{name:'Fictional Riley Example'}).waitFor();
  // Standalone imported view uses the exact same read-only projection and works
  // independently of the admin shell, including on a phone with restrictive CSP.
  stage='standalone dashboard and stored preferences';
  await page.goto(url+'school-sandbox.html?view=dashboard&theme=light');await dashboard(page).waitFor();assert.equal(await value(page,'rolls'),'50%');await geometry(page,'standalone mobile light');await capture(page,'08-standalone-phone-light',true);
  await dashboard(page).getByRole('button',{name:'Customize'}).click();await dashboard(page).locator('[data-rf-dash-layout=up][data-rf-dash-section=readiness]').click();
  assert.equal(await dashboard(page).locator('.rf-dash-panels .rf-dash-panel').nth(1).getAttribute('data-rf-dash-panel'),'readiness');
  await dashboard(page).locator('[data-rf-dash-section=activity][data-rf-dash-layout=toggle]').uncheck();await page.reload();await dashboard(page).waitFor();
  assert.equal(await dashboard(page).locator('[data-rf-dash-panel=activity]').count(),0);assert.equal(await dashboard(page).locator('.rf-dash-panels .rf-dash-panel').nth(1).getAttribute('data-rf-dash-panel'),'readiness');
  await dashboard(page).getByRole('button',{name:'Customize'}).click();await dashboard(page).getByRole('button',{name:'Restore default layout'}).click();assert.equal(await dashboard(page).locator('[data-rf-dash-panel=activity]').count(),1);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),KEY),raw,'The dashboard and its filters must not mutate school data');
  if(process.env.RF_EXPECT_SHA)assert.equal(await page.locator('meta[name=rollflow-build]').getAttribute('content'),process.env.RF_EXPECT_SHA);
  await ctx.close();
  assert.deepEqual(errors,[],'No JavaScript, asset or CSP errors');
  console.log('PASS: actual Admin command centre in demo and imported modes, read-only data, date switching, drill-downs, directory search and keyboard/touch selection, permissions, separate saved layout, responsive light/dark views, MIME and console checks.');
 }catch(e){console.error('Failed stage:',stage);if(errors.length)console.error(errors);throw e}
 finally{if(browser)await browser.close();if(local)await new Promise(resolve=>local.server.close(resolve))}
}
run().catch(e=>{console.error(e);process.exitCode=1});
