const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs'),assets=require('./public-assets.json'),{fixture,KEY,NOW}=require('./admin-dashboard.cjs'),M=require('../school-sandbox.js');
const BASE='39f8c9e4a54787a7c324f695eb8dcb196420229a',out=process.env.RF_NAV_PERF_DIR||'navigation-performance';
const probe=`\nconst rfProbeStats={renders:[],calls:{}};window.__rfNavProbe={reset(){rfProbeStats.renders=[];rfProbeStats.calls={}},read(){return rfProbeStats}};
for(const [name,get,set]of [['assigned-students',()=>rfuAssignedStudents,f=>rfuAssignedStudents=f],['teaching-students',()=>rfTeachingStudentIds,f=>rfTeachingStudentIds=f],['attendance-sources',()=>rfAttendanceSources,f=>rfAttendanceSources=f],['service-projection',()=>rfP3Projection,f=>rfP3Projection=f]]){const original=get();set(function(...args){rfProbeStats.calls[name]=(rfProbeStats.calls[name]||0)+1;return original(...args)})}
const rfProbeRender=render;render=function(){const start=performance.now();try{return rfProbeRender()}finally{rfProbeStats.renders.push(performance.now()-start)}};\n`;
const importedProbe=`\nconst schoolProbeStats={renders:[],calls:{}};window.__rfNavProbe={reset(){schoolProbeStats.renders=[];schoolProbeStats.calls={}},read(){return schoolProbeStats}};
const schoolProbeRender=render;render=function(){const start=performance.now();try{return schoolProbeRender()}finally{schoolProbeStats.renders.push(performance.now()-start)}};\n`;
function rootFor(baseline){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rollflow-nav-'));
 const readBaseline=file=>execFileSync('git',['show',BASE+':'+file],{maxBuffer:10*1024*1024});
 const manifest=baseline?JSON.parse(readBaseline('tests/public-assets.json')):assets;
 for(const file of manifest){
  const dest=path.join(root,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  if(baseline)fs.writeFileSync(dest,readBaseline(file));
  else fs.copyFileSync(path.join(__dirname,'..',file),dest);
 }
 const index=path.join(root,'index.html'),html=fs.readFileSync(index,'utf8');assert(html.includes('var rfPeriodReady=true;'));fs.writeFileSync(index,html.replace('var rfPeriodReady=true;',probe+'var rfPeriodReady=true;'));
 const file=path.join(root,'school-sandbox.js'),js=fs.readFileSync(file,'utf8'),marker="window.RollFlowWorkspaceUI.connectNavigationFocus(window";assert(js.includes(marker));fs.writeFileSync(file,js.replace(marker,importedProbe+marker));return root}
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)]||0;
(async()=>{let browser,stage='setup';const servers=[],roots=[],results=[],errors=[];fs.mkdirSync(out,{recursive:true});
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const measure=async(p,label,selector,version)=>{await p.evaluate(()=>window.__rfNavProbe.reset());const start=performance.now();await p.locator(selector).click();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const stats=await p.evaluate(()=>window.__rfNavProbe.read());assert(stats.renders.length,label+' rendered');results.push({version,label,renderMilliseconds:+stats.renders.reduce((sum,n)=>sum+n,0).toFixed(2),interactionMilliseconds:+(performance.now()-start).toFixed(2),calls:stats.calls})};
 for(const version of ['before','after']){
  const root=rootFor(version==='before');roots.push(root);const {server,url}=await startPublicServer({root,prefix:'/RollFlow/'});servers.push(server);
  for(const role of ['teacher','hod','relief','admin']){
   stage=version+' training '+role;const c=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),p=await c.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(stage+': '+e.message));await p.clock.setFixedTime(new Date(NOW));await p.goto(url);await p.locator('#demo-username').fill(role);await p.locator('#demo-password').fill(role);await p.locator('#demo-login-form button[type=submit]').click();
   const modules=['dashboard','daily-schedule','master-timetable','class-management','student-management','attendance','staff-management','reports-analytics'].filter(Boolean);
   for(let round=0;round<2;round++)for(const module of modules){const selector='.nav-primary [data-rf-module="'+module+'"]';if(!await p.locator(selector).count())continue;stage=version+' '+role+' '+module;await measure(p,'training '+role+' '+module,selector,version)}
   if(version==='after')await p.screenshot({path:path.join(out,role+'.png'),animations:'disabled'});await c.close();
  }
  for(const role of ['teacher','principal']){
   stage=version+' imported '+role;let school=fixture();if(role==='principal')school=M.schoolSetLeadership(school,'DEMO-T001','principal','',new Date(NOW));const c=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),p=await c.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(stage+': '+e.message));await p.clock.setFixedTime(new Date(NOW));await p.goto(url+'school-sandbox.html?view=rehearsal');await p.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:KEY,raw:M.encodeSchool(school)});await p.reload();await p.locator('#login select').selectOption('DEMO-T001');await p.locator('#login button:not([type=button])').click();const raw=await p.evaluate(key=>localStorage.getItem(key),KEY),attr=role==='teacher'?'data-staff-page':'data-leader-page';
   for(let round=0;round<2;round++)for(const module of ['dashboard','schedule','master','timetable','classes','students','attendance']){const selector='['+attr+'="'+(role==='principal'&&module==='dashboard'?'overview':module)+'"]';if(await p.locator(selector).count())await measure(p,'imported '+role+' '+module,selector,version)}assert.equal(await p.evaluate(key=>localStorage.getItem(key),KEY),raw,'Navigation preserves the imported snapshot');await c.close();
  }
 }
 assert.deepEqual(errors,[]);const labels=[...new Set(results.map(r=>r.label))],summary=labels.map(label=>{const before=results.filter(r=>r.label===label&&r.version==='before'),after=results.filter(r=>r.label===label&&r.version==='after');return {label,beforeMedian:median(before.map(r=>r.renderMilliseconds)),afterMedian:median(after.map(r=>r.renderMilliseconds)),afterMax:Math.max(...after.map(r=>r.renderMilliseconds))}}),before=summary.reduce((n,r)=>n+r.beforeMedian,0),after=summary.reduce((n,r)=>n+r.afterMedian,0);
 fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify({baseline:BASE,renderBudgetMilliseconds:750,improvementPercent:+((1-after/before)*100).toFixed(1),summary,results},null,2));console.log(JSON.stringify({beforeMedianTotal:before,afterMedianTotal:after,improvementPercent:(1-after/before)*100,slowest:summary.sort((a,b)=>b.afterMax-a.afterMax).slice(0,6)}));
 assert(summary.every(r=>r.afterMax<750),'Every measured menu render stays below 750 ms');assert(after<before*.8,'Representative navigation render CPU improves by at least 20% on the same runner');console.log('PASS measured navigation performance, page errors and snapshot preservation.');
 }catch(e){console.error('Navigation performance failed at',stage);throw e}finally{fs.writeFileSync(path.join(out,'samples.json'),JSON.stringify({stage,results,errors},null,2));if(browser)await browser.close();for(const s of servers)await new Promise(r=>s.close(r));for(const root of roots)fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
