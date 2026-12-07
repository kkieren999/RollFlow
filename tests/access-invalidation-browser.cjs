const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');const {startPublicServer}=require('./public-server.cjs');
const {fixture,KEY,NOW}=require('./admin-dashboard.cjs');const model=require('../school-sandbox.js');
async function run(){
 const {server,url}=await startPublicServer();let browser,context,page,other,stage='launch';const errors=[];
 const capture=async name=>{if(process.env.RF_ACCESS_SCREENSHOTS&&page){fs.mkdirSync(process.env.RF_ACCESS_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.RF_ACCESS_SCREENSHOTS,name+'.png'),animations:'disabled'})}};
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  context=await browser.newContext({viewport:{width:1440,height:1000}});page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date(NOW));
  let school=model.schoolSetDelegation(fixture(),null,{staffId:'DEMO-T001',role:'business',scope:'',start:'2026-12-01',end:'2026-12-01',grants:['workforce.absence']},new Date(NOW));const raw=model.encodeSchool(school);
  await page.goto(url+'school-sandbox.html?view=rehearsal');await page.evaluate(({KEY,raw})=>localStorage.setItem(KEY,raw),{KEY,raw});await page.reload();
  await page.locator('#login select').selectOption('DEMO-T001');await page.locator('#login button:not([type=button])').click();await page.locator('#school-account').waitFor();
  const submit=async ({id,attrs={},fields={}})=>page.evaluate(({id,attrs,fields})=>{const f=document.createElement('form');f.id=id;for(const [k,v]of Object.entries(attrs))f.setAttribute(k,v);for(const [k,v]of Object.entries(fields)){const input=document.createElement('input');input.name=k;input.value=v;f.append(input)}document.querySelector('#app').append(f);f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));f.remove()},{id,attrs,fields});
  stage='forged administrator forms';
  for(const id of ['activate','apply','imports','login']){
   await submit({id,fields:{staff:'DEMO-T004',staff_id:'DEMO-T002'}});
   assert.equal(await page.evaluate(KEY=>localStorage.getItem(KEY),KEY),raw,id+' cannot change snapshot');assert.match(await page.locator('#school-account').innerText(),/Taylor/);
  }
  stage='delegated context isolation';await page.locator('[data-act="enter-delegated"]').click();await page.locator('#delegation-context').waitFor();
  await submit({id:'support',fields:{student:'DEMO-S002',kind:'Follow-up',note:'Not permitted in workforce context'}});
  await page.evaluate(id=>{const b=document.createElement('button');b.type='submit';b.dataset.returnPass=id;document.querySelector('#app').append(b);b.click();b.remove()},school.movements[0].id);
  assert.equal(await page.evaluate(KEY=>localStorage.getItem(KEY),KEY),raw,'Delegated scope cannot tunnel into normal staff handlers');
  stage='delegation expiry without navigation';await page.clock.setFixedTime(new Date('2026-12-02T02:00:00Z'));await page.locator('[data-delegated-form="absence.record"]').waitFor({state:'detached'});assert.match(await page.locator('#app').innerText(),/No currently active additional role assignments/);
  stage='teaching page deactivation';await page.locator('[data-act="exit-delegated"]').click();await page.locator('[data-staff-page="students"]').click();await page.locator('.rf-student-finder [data-rfsf-filter=status]').selectOption('any');assert.match(await page.locator('#app').innerText(),/DEMO-S002/);
  other=await context.newPage();await other.goto(url+'school-sandbox.html?view=rehearsal');
  const revoked=model.encodeSchool({...school,staff:school.staff.map(s=>s.id==='DEMO-T001'?{...s,active:false}:s)});
  await other.evaluate(({KEY,raw})=>localStorage.setItem(KEY,raw),{KEY,raw:revoked});await page.locator('#login').waitFor();assert.equal(await page.locator('#school-account').count(),0);assert(!(await page.locator('#app').innerText()).includes('DEMO-S002'));await capture('imported-access-revoked');
  stage='legacy selected profile invalidation';await page.goto(url);await page.locator('#demo-username').fill('hod');await page.locator('#demo-password').fill('hod');await page.locator('#demo-login-form button[type=submit]').click();
  await page.locator('.nav-primary [data-rfu-page=students]').click();await page.locator('.rf-student-finder [data-rfsf-filter=status]').selectOption('any');await page.locator('[data-rfsf-pick]').first().click();await page.locator('[data-rfsf-profile]').waitFor();
  const accountKey='rollflow_unified_accounts_v1',cfg={roles:['hod'],disabled:['students'],expires:'',faculty:'Mathematics',year:'8'};
  await other.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key:accountKey,value:{hod:cfg}});
  await page.locator('[data-rfsf-profile]').waitFor({state:'detached'});assert.equal(await page.locator('.nav-primary [data-rfu-page=students]').count(),0);
  await page.evaluate(()=>{const b=document.createElement('button');b.dataset.rfuPage='student-management';document.querySelector('#app').append(b);b.click();b.remove()});assert.equal(await page.locator('[data-rfsf-profile]').count(),0);
  stage='legacy expiry and inactive grants';cfg.disabled=[];cfg.expires='2026-12-02';await other.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key:accountKey,value:{hod:cfg}});await page.locator('.nav-primary [data-rfu-page=students]').waitFor();
  await page.clock.setFixedTime(new Date('2026-12-03T02:00:00Z'));await page.locator('.nav-primary [data-rfu-page=students]').waitFor({state:'detached'});
  cfg.expires='';await other.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key:accountKey,value:{hod:cfg}});await page.locator('.nav-primary [data-rfu-page=students]').waitFor();
  await other.evaluate(()=>localStorage.setItem('rollflow_admin_staff_preview_v31',JSON.stringify({staff:[{id:'QA-HOD',username:'hod',first:'Fictional',last:'HOD',active:false,faculty:'Mathematics',role:'Other'}],audit:[]})));
  await page.locator('.nav-primary [data-rfu-page=students]').waitFor({state:'detached'});assert.equal(await page.locator('.nav-primary button').count(),0);assert.equal(await page.locator('.rf-room-notices').count(),0,'Inactive account cannot view room notices');await capture('legacy-access-revoked');
  assert.deepEqual(errors,[]);console.log('PASS forged routes/forms, selected-context isolation, open-view revocation, inactive grants and timed expiry');
 }catch(err){console.error('Access invalidation failed at '+stage);await capture('failure');throw err}
 finally{if(context)await context.close();if(browser)await browser.close();server.closeAllConnections?.();await new Promise(r=>server.close(r))}
}
run().catch(err=>{console.error(err);process.exitCode=1});
