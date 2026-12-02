const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {SAMPLE,decodeSchool}=require('../school-sandbox.js');
const root=path.join(__dirname,'..'),key='rollflow_fictional_school_sandbox_v1';
const server=http.createServer((req,res)=>{const name=req.url.split('?')[0],allowed=['/school-sandbox.html','/school-sandbox.js','/sm110-reader.js','/styles/school-sandbox.css'];if(!allowed.includes(name)){res.writeHead(404);res.end();return}res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'text/javascript'});res.end(fs.readFileSync(root+name))});
const now=()=>Number(process.hrtime.bigint())/1e6;
const dates=[];for(let d=new Date('2026-01-01T12:00:00Z');d.getUTCFullYear()===2026;d.setUTCDate(d.getUTCDate()+1))if(d.getUTCDay()>0&&d.getUTCDay()<6)dates.push({date:`${String(d.getUTCDate()).padStart(2,'0')}/${String(d.getUTCMonth()+1).padStart(2,'0')}/2026`,day:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getUTCDay()]});
function reports(n){
 const students=Array.from({length:100},(_,i)=>`"Fictional, Student ${i}",QA-S${i},7A,7`).join('\n');
 const memberships=Array.from({length:100},(_,i)=>`QA-S${i},QA-${i}`).join('\n');
 const rows=Array.from({length:n},(_,i)=>{const c=i%100,p=Math.floor(i/100)%2,day=dates[Math.floor(i/200)];return `QA-${c},Subject ${c},7,${day.day},${day.date},P${p+1},${p?'10:20':'09:00'},${p?'11:20':'10:00'},QA-T${c},,QA-C${c},Fictional,Teacher ${c},QA-R${c},Fictional room ${c}`});
 return {students:`Student Name,EQ ID,Roll Class,Year\n${students}\n`,memberships:`EQID,Class_Name\n${memberships}\n`,timetable:SAMPLE.timetable.split('\n')[0]+'\n'+rows.join('\n')+'\n'};
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;const results=[];
 try{browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
  for(const n of [1000,5000,20000,50000]){
   const context=await browser.newContext(),page=await context.newPage();page.setDefaultTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port+'/school-sandbox.html');
   await page.getByRole('button',{name:'Load complete example school'}).click();
   await page.locator('#period-review [name=periods_confirm]').check();await page.getByRole('button',{name:'Continue to reconciliation'}).click();
   await page.locator('#apply [name=confirm]').check();await page.getByRole('button',{name:'Populate school and accounts'}).click();
   const baseline=await page.evaluate(k=>localStorage.getItem(k),key);
   await page.locator('[data-step="0"]').click();
   const data=reports(n),sourceBytes=Object.values(data).reduce((sum,x)=>sum+Buffer.byteLength(x),0);
   for(const [kind,text] of Object.entries(data))await page.locator(`input[name=${kind}]`).setInputFiles({name:kind+'.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
   await page.locator('[name=fictional]').check();
   const start=now();await page.getByRole('button',{name:'Validate and preview'}).click();await page.getByRole('heading',{name:'Review school periods and dates'}).waitFor();const validated=now();
   await page.locator('#period-review [name=periods_confirm]').check();await page.getByRole('button',{name:'Continue to reconciliation'}).click();
   await page.locator('#apply [name=confirm]').check();
   const publishStart=now();await page.getByRole('button',{name:'Populate school and accounts'}).click();const publishEnd=now();
   const notice=await page.locator('#notice').innerText(),stored=await page.evaluate(k=>localStorage.getItem(k),key),published=notice.includes('School populated.');
   if(published)assert.equal(decodeSchool(stored).lessons.length,n);
   else{assert.match(notice,/storage unavailable or full/);assert.equal(stored,baseline,'Quota failure must preserve prior school')}
   assert(published,`${n} representative rows should publish: ${notice}`);
   const responsiveStart=now();await page.locator('#school-theme').click();const responsiveMs=now()-responsiveStart;
   await page.reload();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),stored,'Snapshot must survive refresh');
   assert.match(await page.locator('#app').innerText(),/Staff Management|System readiness/);
   assert.deepEqual(errors,[]);
   results.push({rows:n,sourceUtf8Bytes:sourceBytes,validationMs:+(validated-start).toFixed(1),publicationMs:+(publishEnd-publishStart).toFixed(1),themeResponseMs:+responsiveMs.toFixed(1),published,snapshotUtf8Bytes:Buffer.byteLength(stored),snapshotUtf16Bytes:stored.length*2,jsHeapBytes:await page.evaluate(()=>performance.memory?.usedJSHeapSize||null),error:published?null:notice});
   await context.close();console.log(JSON.stringify(results.at(-1)));
  }
  const folder=path.join(root,'rc1-screenshots');fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(path.join(folder,'browser-capacity.json'),JSON.stringify(results,null,2));
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
