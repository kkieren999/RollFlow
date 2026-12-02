// Exercise the actual loopback training host and its same-origin iframe policy.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright-core');
(async()=>{
 const child=spawn('python',['-m','deployment.training','--port','0','--no-browser'],{stdio:['ignore','pipe','pipe']});
 let browser;
 try{
  const url=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error('Training server start timeout')),10000);
   let out='';child.stdout.on('data',b=>{out+=b;const m=out.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m){clearTimeout(timer);resolve(m[0]);}});
   child.on('error',e=>{clearTimeout(timer);reject(e);});child.on('exit',c=>{clearTimeout(timer);reject(new Error('Training server exit '+c));});
  });
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
  const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  assert.equal(await page.locator('meta[name="rollflow-version"]').getAttribute('content'),'4.0.0-rc.2');
  await page.evaluate(()=>{const f=document.createElement('iframe');f.id='rc2-test';f.src='/school-sandbox.html';document.body.append(f);});
  await page.frameLocator('#rc2-test').locator('input[name="fictional"]').waitFor({state:'attached'});
  const frame=page.frameLocator('#rc2-test');
  await frame.locator('input[name="fictional"]').check();
  assert.equal(await frame.locator('input[name="fictional"]').isChecked(),true);
  assert.deepEqual(errors,[]);
  for(const path of ['accounts/models.py','SOURCE_COMMIT.txt','tests/school-sandbox.cjs']) assert.equal((await page.request.get(url+path)).status(),404);
  console.log('Loopback RC2 iframe, assets and isolation passed.');
 }finally{if(browser)await browser.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
