const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{performance}=require('node:perf_hooks'),{chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs'),{fixture,KEY,DAY,NOW}=require('./admin-dashboard.cjs'),M=require('../school-sandbox.js'),{capacitySchool}=require('./phase6-fixture.cjs'),{auditDocument}=require('./phase6-audit.cjs');
(async()=>{
 const {server,url}=await startPublicServer();let browser,page,stage='launch';const errors=[],checks=[],timings=[],folder=process.env.RF_PHASE6_DIR;
 const output=(file,data)=>{if(folder){fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(path.join(folder,file),JSON.stringify(data,null,2))}},watch=p=>{page=p;p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))};
 const audit=async(p,label)=>{const r=await p.evaluate(auditDocument);checks.push({label,...r});assert(r.documentWidth<=r.viewport+2,label+' document overflow');assert.equal(await p.getByText(/(?:System|Operational|Service) (?:review|summary) unavailable\./).count(),0,label+' review must render');for(const f of p.frames().filter(f=>f.parentFrame())){await f.waitForLoadState('domcontentloaded');const report=await f.evaluate(auditDocument);checks.push({label:label+' frame',...report});}};
 const screenshot=async(p,name)=>{if(folder){fs.mkdirSync(path.join(folder,'screenshots'),{recursive:true});await p.screenshot({path:path.join(folder,'screenshots',name+'.png'),animations:'disabled'})}};
 const keyboardRoute=async(p,selector)=>{
  // Native dialogs can finish restoring focus after they are removed from the DOM.
  await p.waitForFunction(sel=>{
   const button=document.querySelector(sel);
   if(!button)return false;
   if(document.activeElement===button)return true;
   button.focus();
   return false;
  },selector);
  await p.keyboard.press('Enter');
  await p.waitForFunction(()=>document.activeElement?.matches('.page-bar h1,#app .rf-support-inbox-head h1,#app .rf-service-heading h2,#app .rf-staff-finder h2,#app h1'));
 };
 const legacyLogin=async(p,id)=>{await p.goto(url);await p.locator('#demo-username').fill(id);await p.locator('#demo-password').fill(id);await p.locator('#demo-login-form button[type=submit]').click();await p.locator('.nav-primary').waitFor()};
 const legacyTheme=async(p,id,theme)=>{await p.locator('.rf-compact-account summary').click();await p.locator('.rf-compact-account-panel').getByRole('button',{name:'My Preferences',exact:true}).click();await p.locator(['teacher','swilliams'].includes(id)?'[data-v2-setting=theme]':'[data-rf-personal-setting=theme]').selectOption(theme);assert.equal(await p.locator('body').getAttribute('data-theme'),theme)};
 const imported=async(model,view='rehearsal')=>{const c=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),p=await c.newPage();watch(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view='+view);await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:M.encodeSchool(model)});await p.reload();return {c,p}};
 const importedTheme=async(p,dark)=>{if(await p.locator('#school-theme').getAttribute('aria-pressed')!==String(dark))await p.locator('#school-theme').click();assert.equal(await p.locator('html').getAttribute('data-theme'),dark?'dark':'light')};
 const staffLogin=async(p,id)=>{await p.locator('#login select').selectOption(id);await p.locator('#login button:not([type=button])').click();await p.locator('#school-account').waitFor()};
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const id of ['admin','principal','deputy','hod','ylc','business','office','teacher','swilliams','learning','aide','relief','guidance']){
  stage='training '+id;const c=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),p=await c.newPage();watch(p);await p.clock.setFixedTime(new Date(NOW));await legacyLogin(p,id);if(['teacher','swilliams','aide'].includes(id)){await p.locator('.nav-primary [data-rf-module=daily-schedule][aria-current=page]').waitFor();assert.equal(await p.locator('.nav-primary [data-rf-module=dashboard]').count(),0);await p.locator('.brand-home').press('Enter');await p.locator('.nav-primary [data-rf-module=daily-schedule][aria-current=page]').waitFor();assert.equal(await p.locator('[data-rf-r3-view]').count(),0);}
  const modules=await p.locator('.nav-primary button[data-rf-module]').evaluateAll(bs=>bs.map(b=>b.dataset.rfModule));
  assert.equal(new Set(modules).size,modules.length);
  for(const module of modules){
   stage='training '+id+' '+module;
   const start=performance.now(),selector='.nav-primary [data-rf-module="'+module+'"]',trigger=p.locator(selector);
   if(await trigger.getAttribute('aria-haspopup')==='dialog'){
    await trigger.press('Enter');
    const dialog=p.getByRole('dialog',{name:'Classroom Management'}),search=dialog.getByRole('searchbox');
    assert.equal(await search.evaluate(el=>el===document.activeElement),true);
    timings.push({label:id+' '+module,milliseconds:+(performance.now()-start).toFixed(1)});
    await audit(p,id+' '+module);
    await p.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
    await p.waitForFunction(sel=>document.activeElement?.matches(sel),selector);
    continue;
   }
   await keyboardRoute(p,selector);
   if(await p.locator('iframe').count())await p.frameLocator('iframe').locator('#app').waitFor();
   timings.push({label:id+' '+module,milliseconds:+(performance.now()-start).toFixed(1)});
   await audit(p,id+' '+module);
  }
  if(['teacher','swilliams','aide'].includes(id)){assert.equal(await p.locator('.nav-primary [data-rf-module=dashboard]').count(),0);await keyboardRoute(p,'.nav-primary [data-rf-module=daily-schedule]');if(id!=='aide')assert(await p.locator('.page-bar [data-date]').count(),'Schedule keeps its date input')}
  const representative=['teacher','swilliams','aide','relief'].includes(id)?'daily-schedule':modules.includes('student-support')?'student-support':modules.includes('reports-analytics')?'reports-analytics':'dashboard';
  for(const theme of ['Light','Dark']){await p.setViewportSize({width:1440,height:1000});await legacyTheme(p,id,theme);await keyboardRoute(p,'.nav-primary [data-rf-module="'+representative+'"]');for(const width of [1440,820,390]){await p.setViewportSize({width,height:1000});await audit(p,id+' '+width+' '+theme);if(['admin','teacher','aide','business','guidance'].includes(id))await screenshot(p,'training-'+id+'-'+width+'-'+theme)}}
  await p.setViewportSize({width:390,height:1000});
  assert.equal(await p.locator('.side-nav').isVisible(),false);
  await p.getByRole('button',{name:'Open navigation menu',exact:true}).click();
  await keyboardRoute(p,'.nav-primary [data-rf-module="'+representative+'"]');
  await p.getByRole('button',{name:'Open navigation menu',exact:true}).click();
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.rf-portal-menu-open').count(),0);
  await c.close();
 }
 for(const [role,scope]of [['teacher',''],['principal',''],['deputy',''],['hod','English'],['ylc','7'],['business',''],['office',''],['delegated-hod','English'],['delegated-ylc','7']]){
  stage='imported '+role;let model=fixture(),actor=role==='teacher'?'DEMO-T001':'DEMO-T003';if(role.startsWith('delegated-'))model=M.schoolSetDelegation(model,null,{staffId:actor,role:role.slice(10),scope,start:DAY,end:DAY,grants:[]},new Date(NOW));else if(role!=='teacher')model=M.schoolSetLeadership(model,actor,role,scope,new Date(NOW));const {c,p}=await imported(model);const raw=await p.evaluate(key=>localStorage.getItem(key),KEY);await staffLogin(p,actor);if(role.startsWith('delegated-'))await p.locator('[data-act=enter-delegated]').click();if(role==='teacher'){assert.equal(await p.locator('[data-staff-page=dashboard]').count(),0);assert(await p.locator('[data-rfw-kind=timetable]').count());assert.equal(await p.locator('[data-rfw-view]').count(),0)}const attr=role.startsWith('delegated-')?'data-school-p2-page':role==='teacher'?'data-staff-page':'data-leader-page',routes=await p.locator('['+attr+']').evaluateAll(bs=>bs.map(b=>b.getAttribute(bs[0].hasAttribute('data-staff-page')?'data-staff-page':bs[0].hasAttribute('data-leader-page')?'data-leader-page':'data-school-p2-page')));
  for(const route of routes){stage='imported '+role+' '+route;await keyboardRoute(p,'['+attr+'="'+route+'"]');await audit(p,role+' '+route);if(role!=='teacher')assert(!(await p.locator('#app').innerText()).includes('Fictional confidential note'))}
  for(const dark of [false,true]){await importedTheme(p,dark);for(const width of [1440,820,390]){await p.setViewportSize({width,height:1000});await audit(p,role+' '+width+' '+dark);if(['teacher','hod','business','delegated-ylc'].includes(role))await screenshot(p,'imported-'+role+'-'+width+'-'+(dark?'dark':'light'))}}
  assert.equal(await p.evaluate(key=>localStorage.getItem(key),KEY),raw,'Read-only route/theme review must not write school records');await c.close();
 }
 stage='imported administrator';let {c,p}=await imported(fixture(),'settings');const raw=await p.evaluate(key=>localStorage.getItem(key),KEY);for(const view of ['dashboard','staff','students','classes','master','timetable','attendance','movements','student-actions','classroom-management','workforce','alerts','reports','accounts','permissions','leadership','audit','settings','wizard']){await p.goto(url+'school-sandbox.html?view='+view);await audit(p,'imported admin '+view)}
 for(const dark of [false,true]){await importedTheme(p,dark);for(const width of [1440,820,390]){await p.setViewportSize({width,height:1000});await audit(p,'imported admin '+width+' '+dark);await screenshot(p,'imported-admin-'+width+'-'+(dark?'dark':'light'))}}assert.equal(await p.evaluate(key=>localStorage.getItem(key),KEY),raw);await c.close();
 stage='large school browser review';const large=capacitySchool();({c,p}=await imported(large,'timetable'));const before=await p.evaluate(key=>localStorage.getItem(key),KEY);for(const [view,kind,tab]of [['timetable','system-timetable','allocations'],['reports','reports','attendance'],['accounts','system-accounts','accounts']]){const start=performance.now();await p.goto(url+'school-sandbox.html?view='+view);await p.locator('[data-service-kind='+kind+'] [data-service-tab='+tab+']').click();const elapsed=performance.now()-start;assert(elapsed<8000,view+' large-school page must become interactive within 8s');const filter=p.locator('[data-service-filter=query]');const t=performance.now();await filter.fill('P6');assert(performance.now()-t<5000,view+' large-school filter within 5s');assert(await p.locator('[data-service-results] tbody tr').count()<=100,'Only the current review page is rendered');timings.push({label:'large '+view,milliseconds:+elapsed.toFixed(1)});await audit(p,'large '+view)}assert.equal(await p.evaluate(key=>localStorage.getItem(key),KEY),before);await c.close();
 assert.deepEqual(checks.filter(c=>c.issues.length).map(c=>({label:c.label,issues:c.issues})),[],'Account/context semantic and sampled contrast findings');assert.deepEqual(errors,[],'No application errors across account/context review');console.log('PASS Phase 6 complete account navigation, DOM semantics, sampled contrast, keyboard focus, responsive themes, independent contexts and large-school browser review.');
 }catch(e){if(page&&!page.isClosed())await screenshot(page,'failure-'+stage.replace(/\W/g,'-'));throw Error(stage+': '+e.stack)}finally{output('accessibility.json',{build:process.env.GITHUB_SHA||'development',scope:'Targeted DOM and sampled text contrast contracts; not full accessibility conformance',checks});output('coverage.json',{build:process.env.GITHUB_SHA||'development',stage,errors,timings});if(browser)await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
