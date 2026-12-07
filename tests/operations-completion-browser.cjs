const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs');
const M=require('../school-sandbox.js');
const {fixture,KEY,NOW}=require('./admin-dashboard.cjs');

(async()=>{
 const {server,url}=await startPublicServer();let browser,stage='launch';const errors=[],out=process.env.RF_OPERATIONS_REVIEW||'operations-completion-review';fs.mkdirSync(out,{recursive:true});
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const imported=async school=>{const c=await browser.newContext({viewport:{width:1280,height:900}}),p=await c.newPage();p.on('pageerror',e=>errors.push(stage+': '+e.message));await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view=rehearsal');await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:M.encodeSchool(school)});await p.reload();await p.locator('#login select').selectOption('DEMO-T003');await p.locator('#login button:not([type=button])').click();return {c,p}};
  let school=M.schoolSetLeadership(fixture(),'DEMO-T003','principal','',new Date(NOW));
  stage='imported dashboard search';let {c,p}=await imported(school);await p.locator('[data-service-kind=dashboard]').waitFor();const directory=p.locator('[data-service-directory]');assert(await directory.count());const first=await directory.locator('option').evaluateAll(xs=>xs.find(x=>x.value)?.value);assert(first);await directory.selectOption(first);assert.equal(await p.locator('[data-service-kind=dashboard]').count(),0,'Search opens the selected authorised workspace');
  stage='imported clickable metrics';await p.locator('[data-leader-page=overview]').click();await p.locator('[data-service-kind=dashboard]').waitFor();const metric=p.locator('[data-service-metric]').first();assert(await metric.count());await metric.click();assert(await p.locator('[data-service-tab=lessons],[data-service-kind=attendance],[data-service-kind=workforce],[data-service-tab=queue]').count());
  stage='imported workload';await p.locator('[data-leader-page=workforce]').click();await p.locator('[data-service-tab=availability]').click();assert.match(await p.locator('[data-service-results]').innerText(),/Total load/);assert.match(await p.locator('[data-service-results]').innerText(),/Own lessons/);
  await p.screenshot({path:path.join(out,'imported-workload.png'),animations:'disabled'});
  stage='imported exact issue';await p.locator('[data-leader-page=alerts]').click();await p.locator('[data-service-tab=action]').click();await p.locator('[data-staff-update]').first().click();const review=p.locator('[data-service-action=review-issue]').first();assert(await review.count());await review.click();assert(await p.locator('[data-service-kind=attendance],[data-service-kind=workforce],[data-service-kind=movements],[data-service-kind=support]').count(),'Exact issue link opens its underlying operational workspace');await c.close();

  stage='training role dashboard';c=await browser.newContext({viewport:{width:1280,height:850}});p=await c.newPage();p.on('pageerror',e=>errors.push(stage+': '+e.message));await p.clock.setFixedTime(new Date(NOW));await p.goto(url);await p.locator('#demo-username').fill('principal');await p.locator('#demo-password').fill('principal');await p.locator('#demo-login-form button[type=submit]').click();await p.locator('.nav-primary [data-rf-module=dashboard]').click();await p.locator('[data-service-kind=dashboard]').waitFor();assert(await p.locator('[data-service-directory]').count());assert(await p.locator('[data-service-metric]').count());await p.setViewportSize({width:390,height:850});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Mobile dashboard must not overflow the viewport');await p.screenshot({path:path.join(out,'training-principal-mobile.png'),animations:'disabled'});await c.close();
  assert.deepEqual(errors,[]);console.log('PASS R5 browser: imported and training dashboards, authorised search, metric links, workload indicators, exact issue links and mobile layout.');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error('R5 browser failed at '+e.stack);process.exitCode=1});
