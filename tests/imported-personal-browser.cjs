// Fictional imported account tools: identity isolation, preferences, contexts and sign-out.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const {fixture,KEY,NOW}=require('./admin-dashboard.cjs');
const model=require('../school-sandbox.js');
const {startPublicServer}=require('./public-server.cjs');
const screenshots=process.env.RF_PERSONAL_SCREENSHOTS;
async function run(){
 const {server,url}=await startPublicServer();let browser,context,page,stage='launch';const errors=[];
 const capture=async name=>{if(screenshots){fs.mkdirSync(screenshots,{recursive:true});await page.screenshot({path:path.join(screenshots,name+'.png'),fullPage:false,animations:'disabled'})}};
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  context=await browser.newContext({viewport:{width:1440,height:1000}});page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date(NOW));
  let school=model.schoolSetLeadership(fixture(),'DEMO-T001','principal','');
  school=model.schoolSetDelegation(school,null,{staffId:'DEMO-T001',role:'hod',scope:'English',start:'2026-12-01',end:'2026-12-04',grants:[]},new Date(NOW));
  const raw=model.encodeSchool(school);
  await page.goto(url+'school-sandbox.html?view=rehearsal');await page.evaluate(({KEY,raw})=>localStorage.setItem(KEY,raw),{KEY,raw});await page.reload();
  const login=async id=>{await page.locator('#login select').selectOption(id);await page.locator('#login button:not([type=button])').click();await page.locator('#school-account summary').waitFor()};
  const open=async id=>{await page.locator('#school-account summary').click();await page.locator('[data-school-personal="'+id+'"]').click()};
  stage='profile and leadership context';await login('DEMO-T001');await open('profile');
  assert.match(await page.locator('#app').innerText(),/My Profile.*DEMO-T001.*Principal/s);
  assert(!(await page.locator('#app').innerText()).includes('Fictional confidential note'));
  assert.equal(await page.locator('#app input,#app textarea').count(),0,'Imported profile has no unsupported editing controls');
  await page.locator('[data-school-personal="back"]').click();assert.equal(await page.locator('[data-leader-page="overview"]').getAttribute('aria-current'),'page');
  stage='personal preference persistence';await open('preferences');
  await page.locator('[data-school-preference="theme"]').selectOption('dark');
  await page.locator('[data-school-preference="density"]').selectOption('compact');
  await page.locator('[data-school-preference="motion"]').check();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');assert.equal(await page.locator('html').getAttribute('data-density'),'compact');assert.equal(await page.evaluate(KEY=>localStorage.getItem(KEY),KEY),raw,'Personal choices cannot change school snapshot');
  stage='responsive account menu';
  for(const width of [1440,820,390]){
   await page.setViewportSize({width,height:1000});
   for(const theme of ['light','dark']){
    await page.locator('[data-school-preference="theme"]').selectOption(theme);await page.locator('#school-account summary').click();
    assert(await page.getByRole('button',{name:'Sign out',exact:true}).isVisible());
    const bounds=await page.locator('.school-account-panel').evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth}});
    assert(bounds.left>=0&&bounds.right<=bounds.width+2,'Account menu fits '+width);
    await capture('personal-'+width+'-'+theme);await page.locator('#school-account summary').press('Escape');assert.equal(await page.locator('#school-account').getAttribute('open'),null);
   }
  }
  stage='help and delegation context';await open('help');assert.match(await page.locator('#app').innerText(),/Fictional demonstration.*No external support/s);
  await page.locator('[data-school-personal="back"]').click();await page.locator('[data-act="enter-delegated"]').click();
  const contextId=await page.locator('#delegation-context').inputValue();await open('profile');await page.locator('[data-school-personal="back"]').click();assert.equal(await page.locator('#delegation-context').inputValue(),contextId,'Personal tools retain selected responsibility');
  stage='account switching';await open('signout');assert.equal(await page.locator('#school-account').count(),0);assert.equal(await page.locator('html').getAttribute('data-density'),null);
  await login('DEMO-T002');assert.equal(await page.locator('html').getAttribute('data-theme'),'light','Another identity does not inherit theme');assert.equal(await page.locator('html').getAttribute('data-density'),'comfortable');
  await open('profile');assert.match(await page.locator('#app').innerText(),/DEMO-T002/);assert(!(await page.locator('#app').innerText()).includes('DEMO-T001'));await open('signout');
  await login('DEMO-T001');assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');assert.equal(await page.locator('html').getAttribute('data-density'),'compact');
  stage='storage revocation on personal page';await open('profile');
  const other=await context.newPage();await other.goto(url+'school-sandbox.html?view=rehearsal');
  const revoked=model.encodeSchool({...school,staff:school.staff.map(s=>s.id==='DEMO-T001'?{...s,active:false}:s)});
  await other.evaluate(({KEY,raw})=>localStorage.setItem(KEY,raw),{KEY,raw:revoked});await page.locator('#login').waitFor();assert.equal(await page.locator('#school-account').count(),0);assert(!(await page.locator('#app').innerText()).includes('My Profile'));await other.close();
  assert.deepEqual(errors,[]);console.log('PASS imported personal tools, context preservation, responsive light/dark, snapshot isolation and account revocation');
 }catch(err){console.error('Imported personal tools failed at '+stage);if(page)await capture('failure-'+stage.replace(/[^a-z0-9]+/gi,'-'));throw err}
 finally{if(context)await context.close();if(browser)await browser.close();server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve))}
}
run().catch(err=>{console.error(err);process.exitCode=1});
