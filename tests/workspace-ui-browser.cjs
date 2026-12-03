const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs');
(async()=>{
 const {server,url}=await startPublicServer();let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url+'design-system.html');
 assert.equal(await page.locator('#workspace-components th[scope="col"]').count(),4);
 await page.locator('#workspace-components [role="region"]').first().focus();assert(await page.locator('#workspace-components [role="region"]').first().evaluate(el=>el===document.activeElement));
 const dir=process.env.RF_COMPONENT_SCREENSHOTS;if(dir)fs.mkdirSync(dir,{recursive:true});
 for(const width of [1440,820,390]){
  await page.setViewportSize({width,height:1000});
  for(const dark of [false,true]){
   await page.evaluate(d=>document.body.dataset.theme=d?'Dark':'Light',dark);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Gallery must fit '+width);
   await page.locator('#workspace-components').scrollIntoViewIfNeeded();
   if(dir)await page.screenshot({path:path.join(dir,'components-'+width+'-'+(dark?'dark':'light')+'.png'),animations:'disabled'});
  }
 }
 await page.setViewportSize({width:1440,height:1000});
 await page.goto(url);await page.locator('#demo-username').fill('teacher');await page.locator('#demo-password').fill('teacher');await page.locator('#demo-login-form button[type="submit"]').click();
 const before=await page.locator('.nav-primary button').evaluateAll(bs=>bs.map(b=>b.getAttribute('data-nav')||b.getAttribute('data-rfu-page')));
 await page.getByRole('button',{name:'Collapse navigation',exact:true}).click();
 assert.equal(await page.locator('.permanent-sidebar').evaluate(el=>Math.round(el.getBoundingClientRect().width)),72);
 assert(await page.locator('.nav-primary .nav-text').evaluateAll(xs=>xs.every(x=>getComputedStyle(x).display==='none')),'Collapsed navigation hides text');
 assert.deepEqual(await page.locator('.nav-primary button').evaluateAll(bs=>bs.map(b=>b.getAttribute('data-nav')||b.getAttribute('data-rfu-page'))),before);
 assert(await page.locator('.nav-primary button').evaluateAll(bs=>bs.every(b=>b.getAttribute('aria-label')||b.title)));
 await page.reload();await page.getByRole('button',{name:'Expand navigation',exact:true}).waitFor();
 if(dir)await page.screenshot({path:path.join(dir,'collapsed-navigation.png'),animations:'disabled'});
 await page.getByRole('button',{name:'Expand navigation',exact:true}).click();
 assert(await page.locator('.permanent-sidebar').evaluate(el=>el.getBoundingClientRect().width>72));
 await page.setViewportSize({width:390,height:844});assert.equal(await page.locator('.rf-sidebar-toggle').isVisible(),false);await page.getByRole('button',{name:'Open navigation menu',exact:true}).click();
 assert(await page.locator('.nav-primary').isVisible());
 assert.deepEqual(errors,[]);console.log('Shared component responsive themes, table focus, sidebar persistence and mobile navigation passed.');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
