const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright-core'),{startPublicServer}=require('./public-server.cjs'),{fixture,KEY,DAY,NOW}=require('./admin-dashboard.cjs'),M=require('../school-sandbox.js');
(async()=>{
 const {server,url}=await startPublicServer();let browser,page,stage='launch';const errors=[],dir=process.env.RF_PHASE5_SCREENSHOTS;
 const watch=p=>{page=p;p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))},tab=(p,k,id)=>p.locator('[data-service-kind=system-'+k+'] [data-service-tab='+id+']');
 const capture=async(p,name)=>{if(!dir)return;fs.mkdirSync(dir,{recursive:true});const panel=p.locator('[data-service-results]:visible').first();if(await panel.count())await panel.scrollIntoViewIfNeeded();await p.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'})};
 const fit=async(p,name)=>{const d=await p.evaluate(()=>({v:innerWidth,w:document.documentElement.scrollWidth}));assert(d.w<=d.v+2,name+' overflow '+JSON.stringify(d))};
 const start=async(m,view='accounts')=>{const c=await browser.newContext({viewport:{width:1440,height:1000}}),p=await c.newPage();watch(p);await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view='+view);await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:M.encodeSchool(m)});await p.reload();return {c,p}};
 const importedLogin=async(p,id)=>{await p.locator('#login select').selectOption(id);await p.locator('#login button:not([type=button])').click();await p.locator('#school-account').waitFor()};
 const legacyLogin=async(p,id)=>{await p.goto(url);await p.locator('#demo-username').fill(id);await p.locator('#demo-password').fill(id);await p.locator('#demo-login-form button[type=submit]').click();await p.locator('.nav-primary').waitFor()};
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 stage='imported settings';let m=fixture(),{c,p}=await start(m,'settings');await p.setViewportSize({width:390,height:1000});await fit(p,'settings form');await capture(p,'imported-settings-form-390');await p.setViewportSize({width:1440,height:1000});await p.locator('#school-system-settings [name=rollMinutes]').fill('20');await p.locator('#school-system-settings [name=destinations]').fill('Office\nLearning hub');await p.locator('#school-system-settings button').click();assert.match(await p.locator('#notice').innerText(),/settings saved/);let stored=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);assert.equal(stored.alertSettings.rollMinutes,20);assert.deepEqual(stored.destinations,['Office','Learning hub']);await p.reload();assert.equal(await p.locator('#school-system-settings [name=rollMinutes]').inputValue(),'20');
 stage='imported snapshot recovery';const download=p.waitForEvent('download');await p.locator('[data-act=backup]').click();const file=await (await download).path();assert(file);const backup=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(backup.school.alertSettings.rollMinutes,20);await p.locator('#restore input[type=file]').setInputFiles({name:'rollflow-fictional-school.json',mimeType:'application/json',buffer:fs.readFileSync(file)});await p.locator('#restore [name=confirm]').check();await p.locator('#restore button').click();await p.locator('#notice').filter({hasText:'snapshot restored'}).waitFor();assert.match(await p.locator('#notice').innerText(),/snapshot restored/);stored=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);assert(stored.systemActivity.some(r=>r.action==='Restored fictional snapshot'));
 stage='imported account deactivation';await p.goto(url+'school-sandbox.html?view=accounts');await tab(p,'accounts','active').click();await p.locator('[data-service-action=review-account][data-service-target="DEMO-T003"]').click();assert.equal(await p.locator('#school-system-staff').inputValue(),'DEMO-T003');await p.setViewportSize({width:390,height:1000});await fit(p,'account status form');await capture(p,'imported-account-form-390');await p.setViewportSize({width:1440,height:1000});const staff=await c.newPage();watch(staff);await staff.clock.setFixedTime(new Date(NOW));await staff.goto(url+'school-sandbox.html?view=rehearsal');await importedLogin(staff,'DEMO-T003');watch(p);await p.locator('#school-system-account [name=reason]').fill('Fictional access review');await p.locator('#school-system-account button').click();assert.match(await p.locator('#notice').innerText(),/account status saved/);await staff.locator('#login').waitFor();assert.equal(await staff.locator('#school-account').count(),0);await staff.close();await tab(p,'accounts','inactive').click();assert.match(await p.locator('[data-service-results]').innerText(),/Fictional Avery/);await p.reload();await tab(p,'accounts','inactive').click();await p.locator('[data-service-action=review-account][data-service-target="DEMO-T003"]').click();await p.locator('#school-system-account [name=reason]').fill('Fictional reactivation');await p.locator('#school-system-account button').click();assert((await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY)).staff.find(s=>s.id==='DEMO-T003').active);
 stage='imported system review';for(const [view,kind,review]of [['accounts','accounts','accounts'],['permissions','roles','preview'],['leadership','leadership','primary'],['audit','audit','activity'],['timetable','timetable','allocations'],['wizard','imports','history'],['settings','settings','data']]){
  await p.goto(url+'school-sandbox.html?view='+view);await tab(p,kind,review).click();assert.equal(await p.locator('[data-service-kind=system-'+kind+']').count(),1);assert(!/Fictional confidential note/.test(await p.locator('[data-service-results]').innerText()));await tab(p,kind,review).press('Home');assert.equal(await tab(p,kind,'overview').getAttribute('aria-selected'),'true');await tab(p,kind,review).click();
  if(kind==='audit'){assert.match(await p.locator('[data-service-results]').innerText(),/Accounts deactivated/);const d=p.waitForEvent('download');await p.locator('[data-service-download]').click();assert.equal((await d).suggestedFilename(),'rollflow-system-review.csv')}
  for(const width of [1440,820,390])for(const dark of [false,true]){await p.setViewportSize({width,height:1000});await p.evaluate(d=>document.documentElement.dataset.theme=d?'dark':'light',dark);await fit(p,kind+width);await capture(p,'imported-'+kind+'-'+width+'-'+(dark?'dark':'light'))}await p.setViewportSize({width:1440,height:1000});
 }
 stage='imported staff deny system form';await p.goto(url+'school-sandbox.html?view=rehearsal');await importedLogin(p,'DEMO-T001');assert.equal(await p.locator('[data-service-kind^=system-]').count(),0);const prior=await p.evaluate(key=>localStorage.getItem(key),KEY);await p.evaluate(()=>{const f=document.createElement('form');f.id='school-system-account';f.innerHTML='<input name="staff" value="DEMO-T002"><input name="active" value="false"><input name="reason" value="Forged">';document.querySelector('#app').append(f);f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))});assert.equal(await p.evaluate(key=>localStorage.getItem(key),KEY),prior);await c.close();
 stage='imported root admin integration';({c,p}=await start(fixture(),'settings'));await legacyLogin(p,'admin');for(const [module,view,kind]of [['settings','settings','settings'],['audit-activity','audit','audit'],['timetable-management','timetable','timetable'],['account-management','accounts','accounts']]){await p.locator('.nav-primary [data-rf-module="'+module+'"]').click();const frame=p.frameLocator('iframe[title="Imported '+view+'"]');await frame.locator('[data-service-kind=system-'+kind+']').waitFor();assert.equal(await frame.getByText('Imported school — module not connected',{exact:true}).count(),0)}await c.close();
 stage='legacy administrator system workspaces';c=await browser.newContext({viewport:{width:1440,height:1000}});p=await c.newPage();watch(p);await p.clock.setFixedTime(new Date(NOW));await legacyLogin(p,'admin');for(const [module,kind,review]of [['account-management','accounts','accounts'],['roles-permissions','roles','preview'],['audit-activity','audit','activity'],['timetable-management','timetable','periods'],['oneschool-import-centre','imports','published'],['settings','settings','modules']]){
  await p.setViewportSize({width:1440,height:1000});await p.locator('.nav-primary [data-rf-module="'+module+'"]').click();await tab(p,kind,review).click();if(kind==='accounts'){await p.locator('[data-service-action=configure-account][data-service-target=teacher]').click();await p.locator('#rfu-account-form').waitFor();assert.equal(await p.locator('#rfu-account-form [name=teachingMode]').count(),1);await tab(p,kind,review).click()}
  for(const width of [1440,390]){await p.setViewportSize({width,height:1000});await fit(p,'legacy '+kind+width);await capture(p,'legacy-'+kind+'-'+width)}
 }await c.close();
 stage='legacy profile editing permission';
 c=await browser.newContext({viewport:{width:1440,height:1000}});
 const admin=await c.newPage();watch(admin);await legacyLogin(admin,'admin');
 const openProfile=async page=>{
  await page.locator('.rf-compact-account summary').click();
  await page.locator('.rf-compact-account-panel').getByRole('button',{name:'My Profile',exact:true}).click();
 };
 const editProfile=page=>page.getByRole('button',{name:'Edit profile',exact:true});
 await openProfile(admin);assert(await editProfile(admin).isVisible());
 const editor=admin.locator('#rfu-account-form');
 const configure=async (id,enabled)=>{
  await admin.locator('.nav-primary [data-rf-module=account-management]').click();
  await tab(admin,'accounts','accounts').click();
  await admin.locator('[data-service-action=configure-account][data-service-target="'+id+'"]').click();
  await editor.locator('[name=profileEdit]').setChecked(enabled);
  await editor.getByRole('button',{name:'Save access',exact:true}).click();
 };
 for(const [id,formId] of [['teacher','v2-profile'],['office','rf-personal-profile-form']]){
  const profile=await c.newPage();watch(profile);await legacyLogin(profile,id);await openProfile(profile);
  assert.equal(await editProfile(profile).count(),0,id+' profile is read-only by default');
  await configure(id,true);
  await profile.reload();await openProfile(profile);await editProfile(profile).click();
  const form=profile.locator('#'+formId);
  assert.deepEqual(await form.locator('input').evaluateAll(inputs=>inputs.map(input=>input.name)),['name','avatar']);
  await form.locator('[name=name]').fill('Fictional Profile '+id);
  await form.getByRole('button',{name:'Save changes',exact:true}).click();
  assert.equal(await profile.locator('.teacher-profile-title h2').innerText(),'Fictional Profile '+id);
  await editProfile(profile).click();
  await configure(id,false);
  await form.waitFor({state:'detached'});
  await profile.reload();await openProfile(profile);
  assert.equal(await editProfile(profile).count(),0,id+' profile becomes read-only after access is removed');
  await profile.close();
 }
 await c.close();
 for(const id of ['principal','deputy','hod','ylc','business','office','teacher','swilliams','learning','aide','relief','guidance']){
  stage='restricted training identity '+id;c=await browser.newContext({viewport:{width:1440,height:1000}});p=await c.newPage();watch(p);await p.clock.setFixedTime(new Date(NOW));await legacyLogin(p,id);assert.equal(await p.locator('[data-service-kind^=system-]').count(),0);assert.equal(await p.locator('.nav-primary [data-rf-module=account-management],.nav-primary [data-rf-module=roles-permissions],.nav-primary [data-rf-module=audit-activity]').count(),0);await c.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS Phase 5 browser: imported settings/recovery/lifecycle/cross-tab revocation, system routes and CSV, denied staff forms, connected administrator frames, legacy editors, 13 identities, responsive themes and keyboard tabs.');
 }catch(e){if(page&&!page.isClosed())await capture(page,'failure-'+stage.replace(/\W/g,'-'));throw Error(stage+': '+e.stack)}finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
