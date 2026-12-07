const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const {startPublicServer}=require('./public-server.cjs');
const {checkPopupLayout}=require('./popup-layout-browser.cjs');
const {contrast}=require('../rollflow-brand.js');
(async()=>{
 const {server,url}=await startPublicServer();let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url+'design-system.html');
 assert.equal(await page.locator('#swatches .swatch').count(),7);
 assert.equal(await page.locator('#functional-swatches .swatch').count(),6);
 for(const route of ['design-system.html','school-sandbox.html','']){
  await page.goto(url+route);
  for(const theme of ['light','dark']){
   const tokens=await page.evaluate(theme=>{
    const host=location.pathname.endsWith('/school-sandbox.html')?document.documentElement:document.body;
    host.dataset.theme=theme;
    const style=getComputedStyle(document.body);
    const semantic=['text','muted','surface','action','action-text','focus','success-text','success-bg','info-text','info-bg','warning-text','warning-bg','danger-text','danger-bg','support-text','support-bg','neutral-text','neutral-bg'];
    return Object.fromEntries([...semantic,'brand-green','brand-navy','status-warning'].map(name=>[name,style.getPropertyValue('--rf-'+name).trim()]));
   },theme);
   assert.equal(tokens['brand-green'],'#168A38');
   assert.equal(tokens['brand-navy'],'#172C3D');
   assert.equal(tokens['status-warning'],'#B45309');
   assert.equal(tokens.surface,theme==='dark'?'#172C3D':'#FFFFFF');
   for(const [ink,background] of [['text','surface'],['muted','surface'],['action-text','action'],...['success','info','warning','danger','support','neutral'].map(name=>[name+'-text',name+'-bg'])]){
    assert(contrast(tokens[ink],tokens[background])>=4.5,route+' '+theme+' '+ink+' must meet text contrast');
   }
   assert(contrast(tokens.focus,tokens.surface)>=3,route+' '+theme+' focus must contrast with the surface');
  }
 }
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
 const pageHeading=page.locator('.content-shell > .rf-workspace-heading');
 const headingStyle=()=>pageHeading.locator('.rf-brand-hero').evaluate(hero=>{
  const container=getComputedStyle(hero),title=getComputedStyle(hero.querySelector('h1'));
  return [container.backgroundImage,container.padding,title.fontSize,title.fontWeight,title.color];
 });
 await page.locator('.nav-primary [data-rf-module=attendance]').click();
 assert.equal(await pageHeading.locator('h1').innerText(),'Attendance Overview');
 const attendanceHeader=await headingStyle();
 const searchStyle=locator=>locator.evaluate(input=>{
  const style=getComputedStyle(input);
  return [style.minHeight,style.borderRadius,style.fontSize,style.paddingInlineStart];
 });
 const attendanceSearch=page.locator('#rf-overview-query');
 const referenceSearchStyle=await searchStyle(attendanceSearch);
 assert.deepEqual(referenceSearchStyle,['48px','9px','15px','42px']);
 const clearAttendance=attendanceSearch.locator('..').getByRole('button',{name:'Clear student search'});
 assert.equal(await clearAttendance.isVisible(),false);
 await attendanceSearch.fill('Fictional');
 await clearAttendance.click();
 assert.equal(await attendanceSearch.inputValue(),'');
 assert(await attendanceSearch.evaluate(input=>input===document.activeElement));
 for(const [module,title] of [['daily-schedule','Daily Schedule'],['student-movements','↔ Student Movements'],['student-management','Student Management']]){
  await page.locator('.nav-primary [data-rf-module="'+module+'"]').click();
  assert.equal(await pageHeading.locator('h1').innerText(),title);
  assert.deepEqual(await headingStyle(),attendanceHeader,title+' matches the Attendance Overview masthead');
 }
 assert.deepEqual(await searchStyle(page.locator('#studentQuery')),referenceSearchStyle);
 const brand=page.getByRole('button',{name:'RollFlow home',exact:true});
 const word=brand.locator('.brand-word');
 assert.equal(await word.innerText(),'RollFlow');
 await brand.evaluate(el=>el.style.width='100px');
 assert.equal(await word.isVisible(),false,'A narrow brand shows only the logo');
 assert(await brand.locator('.brand-icon-new').isVisible());
 await brand.evaluate(el=>el.style.removeProperty('width'));
 assert(await word.isVisible(),'The full name returns when space is available');
 const toggle=page.locator('.rf-sidebar-toggle');
 const aligned=()=>toggle.evaluate(el=>{
  const box=el.getBoundingClientRect(),brand=el.parentElement.getBoundingClientRect();
  const logo=el.parentElement.querySelector('.brand-icon-new').getBoundingClientRect();
  const icon=el.querySelector('svg').getBoundingClientRect(),style=getComputedStyle(el);
  const centerX=r=>r.left+r.width/2,centerY=r=>r.top+r.height/2;
  const near=(a,b)=>Math.abs(a-b)<1;
  return near(box.width,40)&&near(box.height,40)&&near(centerX(box),centerX(icon))&&near(centerY(box),centerY(icon))&&
   near(centerY(box),centerY(logo))&&box.left>=logo.right&&box.right<=brand.right&&
   style.borderTopWidth==='0px'&&style.backgroundColor==='rgba(0, 0, 0, 0)';
 });
 const headerGeometry=()=>toggle.evaluate(el=>{
  const row=el.parentElement.getBoundingClientRect();
  const logo=el.parentElement.querySelector('.brand-icon-new').getBoundingClientRect();
  const button=el.getBoundingClientRect(),chevron=el.querySelector('svg').getBoundingClientRect();
  return {
   rowHeight:row.height,
   logo:[logo.left-row.left,logo.top-row.top,logo.width,logo.height],
   button:[button.top-row.top,button.width,button.height],
   chevron:[chevron.left-button.left,chevron.top-button.top,chevron.width,chevron.height]
  };
 });
 const menuGeometry=()=>page.locator('.nav-primary .nav-item').evaluateAll(items=>items.map(item=>{
  const row=item.getBoundingClientRect(),icon=item.querySelector('.nav-icon svg').getBoundingClientRect();
  return {row:[row.left,row.top,row.height],icon:[icon.left,icon.top,icon.width,icon.height]};
 }));
 for(const width of [1440,1101]){
  await page.setViewportSize({width,height:1000});
  assert(await aligned(),'Expanded toggle aligns with the logo at '+width);
  assert(await word.evaluate(el=>getComputedStyle(el).display==='none'||el.getBoundingClientRect().right<=el.parentElement.getBoundingClientRect().right+1),
   'The visible wordmark fits inside the brand button at '+width);
  if(dir)await page.screenshot({path:path.join(dir,'expanded-navigation-'+width+'.png'),animations:'disabled'});
  const expandedGeometry=await headerGeometry(),expandedMenu=await menuGeometry();
  await toggle.click();
  assert(await aligned(),'Collapsed toggle aligns with the logo at '+width);
  assert.deepEqual(await headerGeometry(),expandedGeometry,'Logo and toggle dimensions and alignment match at '+width);
  assert.deepEqual(await menuGeometry(),expandedMenu,'Menu rows and icons stay aligned at '+width);
  await toggle.click();
 }
 await page.setViewportSize({width:1440,height:1000});
 const before=await page.locator('.nav-primary button').evaluateAll(bs=>bs.map(b=>b.getAttribute('data-nav')||b.getAttribute('data-rfu-page')));
 assert.equal(await toggle.locator('path').getAttribute('d'),'m15 18-6-6 6-6');
 await page.getByRole('button',{name:'Collapse navigation',exact:true}).click();
 assert.equal(await page.locator('.permanent-sidebar').evaluate(el=>Math.round(el.getBoundingClientRect().width)),88);
 assert(await aligned(),'Collapsed chevron stays beside the logo');
 assert.equal(await toggle.locator('path').getAttribute('d'),'m9 18 6-6-6-6');
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 assert(await page.locator('.nav-primary .nav-text').evaluateAll(xs=>xs.every(x=>getComputedStyle(x).display==='none')),'Collapsed navigation hides text');
 assert.deepEqual(await page.locator('.nav-primary button').evaluateAll(bs=>bs.map(b=>b.getAttribute('data-nav')||b.getAttribute('data-rfu-page'))),before);
 assert(await page.locator('.nav-primary button').evaluateAll(bs=>bs.every(b=>b.getAttribute('aria-label')||b.title)));
 await page.reload();await page.getByRole('button',{name:'Expand navigation',exact:true}).waitFor();
 if(dir)await page.screenshot({path:path.join(dir,'collapsed-navigation.png'),animations:'disabled'});
 await page.getByRole('button',{name:'Expand navigation',exact:true}).press('Enter');
 assert(await page.locator('.permanent-sidebar').evaluate(el=>el.getBoundingClientRect().width>88));
 await page.setViewportSize({width:390,height:844});assert.equal(await page.locator('.rf-sidebar-toggle').isVisible(),false);await page.getByRole('button',{name:'Open navigation menu',exact:true}).click();
 assert(await page.locator('.nav-primary').isVisible());
 await checkPopupLayout(browser,url);
 assert.deepEqual(errors,[]);console.log('Shared component responsive themes, table focus, sidebar persistence and mobile navigation passed.');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
