// Drive real Smart Select controls in the allowlisted Pages bundle (including
// its /RollFlow/ project subpath). All data and sessions here are fictional/local.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright-core');
const {startPublicServer} = require('./public-server.cjs');
const {SAMPLE, build, activate, preparePublication, schoolSetLeadership, schoolAvailableRelief} = require('../school-sandbox.js');
const key = 'rollflow_fictional_school_sandbox_v1';
const screenshotDir = process.env.RF_SMART_SCREENSHOTS;
const fixtureTime = new Date('2026-12-01T09:30:00+10:00');
const mainTime = new Date('2026-11-25T08:00:00+10:00');
const fixture = () => {
  const sources = {...SAMPLE,timetable:SAMPLE.timetable +
    'DEMO-ENG7,English,7,Tue,01/12/2026,P2,10:15,11:25,DEMO-T003,,DEMO-T3,Nguyen,Fictional Avery,DEMO-R1,Demo room 1\n' +
    'DEMO-MAT8,Mathematics,8,Tue,01/12/2026,P2,10:15,11:25,DEMO-T004,,DEMO-T4,Inactive,Fictional Riley,DEMO-R2,Demo room 2\n' +
    'DEMO-MAT8,Mathematics,8,Tue,01/12/2026,P1,09:00,10:10,DEMO-T005,,DEMO-T5,Patel,Fictional Morgan,DEMO-R3,Demo room 3\n'};
  const draft=build(sources);
  let school=preparePublication(null,draft,{name:'RollFlow Smart Select · fictional school',year:2026});
  school=activate(school,school.staff.filter(s=>s.id!=='DEMO-T004').map(s=>s.id));
  school={...school,staff:school.staff.map(s=>s.active?{...s,changed:true}:s)};
  return schoolSetLeadership(school,'DEMO-T002','deputy','',fixtureTime);
};
const wrapper = native => native.locator('..');
const input = native => wrapper(native).getByRole('combobox');
const rows = native => wrapper(native).getByRole('option');
// Check the search-first composition itself, not just its native backing value.
async function assertSearchFirst(native, expanded) {
  const state=await wrapper(native).evaluate(w=>{
    const i=w.querySelector('.rf-smart-input'),search=w.querySelector('.rf-smart-search-icon'),
      clear=w.querySelector('.rf-smart-clear'),toggle=w.querySelector('.rf-smart-toggle'),chevron=toggle?.querySelector('svg');
    const icons=[search,clear?.querySelector('svg'),chevron];
    if(!i||!clear||!toggle||icons.some(el=>!el))return {missing:true};
    const r=i.getBoundingClientRect(),s=search.getBoundingClientRect(),t=toggle.getBoundingClientRect(),c=clear.getBoundingClientRect(),style=getComputedStyle(i);
    const last=clear.hidden?t:c;
    return {vectors:icons.every(el=>el.namespaceURI==='http://www.w3.org/2000/svg'&&el.getAttribute('aria-hidden')==='true'&&el.getAttribute('focusable')==='false'&&el.getAttribute('stroke')==='currentColor'),
      magnifier:!!search.querySelector('circle')&&getComputedStyle(search).pointerEvents==='none',
      glyphless:toggle.textContent.trim()===''&&clear.textContent.trim()==='',
      leadingSpace:s.left>=r.left&&s.right<=r.left+parseFloat(style.paddingLeft)-2,
      trailingSpace:last.left>=r.right-parseFloat(style.paddingRight)-1&&t.right<=r.right,
      buttonsSeparate:clear.hidden||c.right<=t.left+1, hitTarget:t.width>=30&&t.height>=30,
      inputExpanded:i.getAttribute('aria-expanded'),toggleExpanded:toggle.getAttribute('aria-expanded'),
      linked:toggle.getAttribute('aria-controls')===i.getAttribute('aria-controls')};
  });
  assert(!state.missing&&state.vectors&&state.magnifier&&state.glyphless&&state.leadingSpace&&state.trailingSpace&&state.buttonsSeparate&&state.hitTarget&&state.linked,'Search-first icon geometry and semantics: '+JSON.stringify(state));
  assert.equal(state.inputExpanded,String(expanded));assert.equal(state.toggleExpanded,String(expanded));
}
async function search(native, query) {
  await input(native).waitFor({state:'visible'});
  if(await input(native).getAttribute('aria-expanded')!=='true')await input(native).click();
  await input(native).fill(query);
  await wrapper(native).locator('.rf-smart-popup').waitFor({state:'visible'});
  assert.equal(await input(native).getAttribute('aria-expanded'),'true');
  await assertSearchFirst(native,true);
}
async function pick(native, query, expected, keyboard=false) {
  await search(native,query);
  assert.equal(await rows(native).count(),1,`Search ${query} must uniquely identify a result`);
  if(keyboard) await input(native).press('Enter'); else await rows(native).click();
  assert.equal(await native.inputValue(),expected,`Native form value for ${query}`);
}
async function snapshot(page){return page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)}
async function capture(page,name) {
  if(!screenshotDir)return;
  fs.mkdirSync(screenshotDir,{recursive:true});
  await page.screenshot({path:path.join(screenshotDir,name+'.png'),animations:'disabled'});
}
async function geometry(native) {
  const dims=await wrapper(native).evaluate(w=>{
    const input=w.querySelector('.rf-smart-input'),popup=w.querySelector('.rf-smart-popup'),rect=popup.getBoundingClientRect();
    const color=el=>getComputedStyle(el).color,background=el=>getComputedStyle(el).backgroundColor;
    const lum=c=>{const rgb=c.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]};
    const contrast=(fg,bg)=>{const a=lum(fg),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
    const detail=popup.querySelector('.rf-smart-detail'),row=detail?.closest('.rf-smart-option');
    return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,width:innerWidth,height:innerHeight,
      inputContrast:contrast(color(input),background(input)), detailContrast:detail?contrast(color(detail),row.classList.contains('rf-smart-highlight')?background(row):background(popup)):null};
  });
  assert(dims.left>=0&&dims.right<=dims.width+1&&dims.top>=0&&dims.bottom<=dims.height+1,'Popup within viewport: '+JSON.stringify(dims));
  assert(dims.inputContrast>=4.5 && (dims.detailContrast===null||dims.detailContrast>=4.5),'Readable text contrast: '+JSON.stringify(dims));
}
async function login(page,url,id){
  await page.goto(url);await page.locator('#demo-username').fill(id);await page.locator('#demo-password').fill(id);await page.locator('#demo-login-form button[type=submit]').click();await page.locator('.rf-compact-account summary').waitFor();
}
async function signOut(page){await page.locator('.rf-compact-account summary').click();await page.locator('.rf-compact-account-panel [data-demo-signout]').click();await page.locator('#demo-login-form').waitFor()}
async function contract(page,url){
  await page.goto(url);
  assert(await page.evaluate(()=>typeof window.RollFlowSmartSelect?.refresh==='function'),'Shared component JS must actually execute');
  // Real component, isolated form: test disabled/hidden options, a disabled
  // optgroup, required/native form submission, dynamic changes, reset and labels.
  await page.evaluate(()=>{
    const form=document.createElement('form');form.id='qa-smart-form';form.style.cssText='position:fixed;top:20px;left:20px;width:min(330px,85vw);background:white;z-index:100000';
    form.innerHTML='<label for="qa-entity">Staff member</label><select id="qa-entity" name="entity" data-smart-select="staff" required><option value="">Choose staff</option><option value="A" data-smart-detail="A-01">Zoë Adams</option><option value="B" data-smart-detail="B-02">Ben Baker</option><option value="disabled" disabled>Disabled staff</option><option value="hidden" hidden>Hidden staff</option><optgroup label="Disabled group" disabled><option value="group">Group staff</option></optgroup></select><label>Year<select name="year"><option>7</option><option>8</option></select></label><button type="submit">QA submit</button>';
    form.addEventListener('submit',e=>{e.preventDefault();form.dataset.submitted=new FormData(form).get('entity')});
    form.addEventListener('change',e=>{if(e.target.name==='entity')form.dataset.changed=e.target.value});document.body.append(form);
  });
  const native=page.locator('#qa-entity'),form=page.locator('#qa-smart-form');
  await input(native).waitFor();
  await assertSearchFirst(native,false);
  // Toggle is a real hit target; it has a rotation in normal motion and
  // no animation when the user requests reduced motion.
  await page.emulateMedia({reducedMotion:'no-preference'});
  const chevron=wrapper(native).locator('.rf-smart-toggle svg');
  assert.equal(await chevron.evaluate(el=>getComputedStyle(el).transitionDuration),'0.14s');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await chevron.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  await wrapper(native).getByRole('button',{name:'Show staff member options'}).click();
  await assertSearchFirst(native,true);
  assert.equal(await chevron.evaluate(el=>getComputedStyle(el).transform),'matrix(-1, 0, 0, -1, 0, 0)');
  await wrapper(native).getByRole('button',{name:'Hide staff member options'}).click();
  await assertSearchFirst(native,false);
  assert.equal(await chevron.evaluate(el=>getComputedStyle(el).transform),'none');
  assert.equal(await page.getByLabel('Staff member',{exact:true}).count(),1,'Visible labelled control; native select excluded from accessible tree');
  assert.equal(await form.locator('select[name=year]').getAttribute('aria-hidden'),null);
  await search(native,'');
  assert.deepEqual(await rows(native).locator('.rf-smart-name').allTextContents(),['Ben Baker','Zoë Adams']);
  await search(native,'disabled');assert.equal(await rows(native).count(),0);assert.match(await wrapper(native).locator('.rf-smart-status').innerText(),/No matching results/);
  await input(native).press('Escape');assert.equal(await native.inputValue(),'');
  await search(native,'zoe adams');assert.equal(await rows(native).count(),1);await input(native).press('Enter');
  assert.equal(await native.inputValue(),'A');assert.equal(await form.getAttribute('data-changed'),'A');await assertSearchFirst(native,false);
  await form.getByRole('button',{name:'QA submit'}).click();assert.equal(await form.getAttribute('data-submitted'),'A');
  await wrapper(native).getByRole('button',{name:'Clear staff member'}).click();assert.equal(await native.inputValue(),'');
  await input(native).fill('not a valid record');await input(native).press('Tab');await form.getByRole('button',{name:'QA submit'}).click();
  assert.equal(await input(native).getAttribute('aria-invalid'),'true');assert.equal(await native.inputValue(),'');assert.equal(await form.getAttribute('data-submitted'),'A');
  await search(native,'');await input(native).press('ArrowDown');assert(await input(native).getAttribute('aria-activedescendant'));await input(native).press('Enter');assert.equal(await native.inputValue(),'A');
  await search(native,'B-02');await input(native).press('Escape');assert.match(await input(native).inputValue(),/Zoë Adams/);
  await native.evaluate(el=>{el.options[1].disabled=true;el.append(new Option('New staff','C'))});await search(native,'');
  assert.deepEqual(await rows(native).locator('.rf-smart-name').allTextContents(),['Ben Baker','New staff']);
  await pick(native,'B-02','B');await form.evaluate(f=>f.reset());await page.waitForFunction(()=>document.querySelector('#qa-entity').parentElement.querySelector('.rf-smart-input').value==='');
  await native.evaluate(el=>{el.disabled=true});assert(await input(native).isDisabled());
  await form.evaluate(f=>f.remove());
  console.log('PASS: Smart Select keyboard, diacritics, accessibility labels, disabled/hidden options, no-match, clear, invalid submit, native value/events, reset and dynamic refresh.');
}
async function gallery(page,url){
  await page.goto(url+'design-system.html');
  const staff=page.locator('#example-staff');await input(staff).waitFor();
  await assertSearchFirst(staff,false);
  assert.equal(await page.locator('.gallery-grid select:not([data-smart-select])').count(),1,'Short example list stays native');
  await page.locator('#theme').click();assert.equal(await page.locator('body').getAttribute('data-theme'),'Dark');
  await search(staff,'Taylor');await geometry(staff);assert.match(await rows(staff).innerText(),/Fictional Taylor Example/);
  await capture(page,'11-design-system-dark');await rows(staff).click();assert.equal(await staff.inputValue(),'QA-T03');
  await page.locator('#open').click();const room=page.locator('#room');await pick(room,'B08','B08');
  await page.locator('#confirm').click();assert.match(await page.locator('#feedback').innerText(),/Example only/);
  await page.locator('#cancel').click();
  console.log('PASS: search-first icons, accessible toggle, reduced motion, native short example, design system room and staff preview.');
}
async function imported(browser,url,watch){
  const ctx=await browser.newContext({viewport:{width:1440,height:1000},hasTouch:true});
  const page=await ctx.newPage();watch(page);
  try{
    await page.clock.setFixedTime(fixtureTime);
    await page.goto(url);await page.evaluate(({k,school})=>localStorage.setItem(k,JSON.stringify(school)),{k:key,school:fixture()});
    await login(page,url,'admin');await page.locator('.nav-primary [data-admin-page="leadership"]').click();
    const frame=page.frameLocator('iframe[title="Imported leadership"]');
    const form=frame.locator('#leadership-assignment'),staff=form.locator('select[name=staff]'),role=form.locator('select[name=role]');
    await input(staff).waitFor();assert.equal(await input(staff).getAttribute('placeholder'),'Search name or staff code…');
    await assertSearchFirst(staff,false);await capture(page,'00-leadership-search-first-closed');
    assert.equal(await role.getAttribute('data-smart-select'),null,'Leadership role stays native');
    await search(staff,'');
    assert.deepEqual(await rows(staff).locator('.rf-smart-name').allTextContents(),['Fictional Avery Nguyen','Fictional Jordan Example','Fictional Morgan Patel','Fictional Taylor Example']);
    assert.match(await rows(staff).filter({hasText:'Fictional Jordan Example'}).innerText(),/DEMO-T2.*Deputy Principal/);
    await geometry(staff);await capture(page,'01-leadership-desktop-light');
    for(const q of ['Taylor','Example Taylor','Fictional Taylor Example','DEMO-T1','DEMO-T001']){
      await search(staff,q);assert.equal(await rows(staff).count(),1,'Staff lookup '+q);assert.match(await rows(staff).innerText(),/Fictional Taylor Example/);
    }
    await search(staff,'Inactive');assert.equal(await rows(staff).count(),0);assert.match(await wrapper(staff).locator('.rf-smart-status').innerText(),/No matching results/);
    await pick(staff,'DEMO-T1','DEMO-T001',true);await wrapper(staff).getByRole('button',{name:'Clear staff member'}).click();
    assert.equal(await staff.inputValue(),'');await input(staff).press('Escape');await form.getByRole('button',{name:'Save leadership assignment'}).click();assert.equal(await input(staff).getAttribute('aria-invalid'),'true');assert.equal((await snapshot(page)).leadership.length,1);
    await pick(staff,'Nguyen','DEMO-T003');await pick(staff,'DEMO-T1','DEMO-T001');
    await role.selectOption('hod');await input(staff).waitFor();assert.equal(await staff.inputValue(),'DEMO-T001');assert.match(await input(staff).inputValue(),/Fictional Taylor Example/);
    await form.locator('[name=scope]').selectOption('English');assert.equal(await staff.inputValue(),'DEMO-T001');
    await role.selectOption('ylc');await form.locator('[name=scope]').selectOption('7');assert.equal(await staff.inputValue(),'DEMO-T001');
    assert.match(await input(staff).inputValue(),/DEMO-T1/);
    await capture(page,'10-leadership-selected-year-scope');
    await form.getByRole('button',{name:'Save leadership assignment'}).click();assert.match(await frame.locator('#notice').innerText(),/Leadership assignment saved/);
    assert((await snapshot(page)).leadership.some(a=>a.staffId==='DEMO-T001'&&a.role==='ylc'&&a.year===7));
    assert((await snapshot(page)).leadershipHistory.some(a=>a.staffId==='DEMO-T001'&&a.after.role==='ylc'));
    assert(await frame.getByRole('heading',{name:'Current leadership assignments'}).isVisible());assert(await frame.getByRole('heading',{name:'Assignment history'}).isVisible());
    // Actual imported standalone view is used on iPad/mobile; tap a suggestion.
    await page.setViewportSize({width:820,height:1180});await page.goto(url+'school-sandbox.html?view=leadership&theme=light');
    const tablet=page.locator('#leadership-assignment select[name=staff]');await search(tablet,'example');await geometry(tablet);await capture(page,'02-leadership-tablet-light');
    await page.setViewportSize({width:390,height:844});await page.goto(url+'school-sandbox.html?view=leadership&theme=dark');
    const phone=page.locator('#leadership-assignment select[name=staff]');await search(phone,'example');await geometry(phone);await capture(page,'03-leadership-mobile-dark');
    await rows(phone).filter({hasText:'Fictional Taylor Example'}).tap();assert.equal(await phone.inputValue(),'DEMO-T001');
    await wrapper(phone).getByRole('button',{name:'Clear staff member'}).tap();assert.equal(await phone.inputValue(),'');
    await page.setViewportSize({width:1440,height:1000});await page.goto(url+'school-sandbox.html?view=permissions&theme=light');
    const delegate=page.locator('#delegation-config select[name=staff]');await pick(delegate,'DEMO-T3','DEMO-T003');
    await page.locator('#delegation-role').selectOption('hod');assert.equal(await delegate.inputValue(),'DEMO-T003');
    await page.locator('#delegation-config [name=scope]').selectOption('English');await page.getByRole('button',{name:'Save delegated assignment'}).click();
    assert.match(await page.locator('#notice').innerText(),/Delegated assignment saved/);
    await page.goto(url+'school-sandbox.html?view=workforce');
    const absence=page.locator('#staff-absence select[name=staff]');await pick(absence,'DEMO-T1','DEMO-T001');
    await page.getByRole('button',{name:'Record full-day absence'}).click();assert.match(await page.locator('#notice').innerText(),/absence recorded/);
    const relief=page.locator('#relief-assign select[name=relief]'),lesson=page.locator('#workforce-lesson');
    const absentLesson=(await snapshot(page)).lessons.find(l=>l.staff==='DEMO-T001');
    await pick(lesson,'DEMO-ENG7',absentLesson.key);
    const lessonKey=await lesson.inputValue(),expected=schoolAvailableRelief(await snapshot(page),lessonKey).map(s=>s.id).sort();
    assert(expected.includes('DEMO-T003')&&!expected.includes('DEMO-T001')&&!expected.includes('DEMO-T002')&&!expected.includes('DEMO-T004'),'Available staff must exclude absent, busy, inactive');
    assert.deepEqual((await relief.locator('option').evaluateAll(xs=>xs.map(x=>x.value).filter(Boolean))).sort(),expected);
    await search(relief,'');assert.equal(await rows(relief).count(),expected.length);assert.match(await rows(relief).first().innerText(),/Available for this lesson/);
    await capture(page,'04-relief-eligibility');await pick(relief,'DEMO-T3','DEMO-T003');await page.getByRole('button',{name:'Assign relief teacher'}).click();
    assert((await snapshot(page)).reliefAssignments.some(a=>a.reliefId==='DEMO-T003'&&a.lessonKey===lessonKey));
    // Sign-in as a staff member and search only students accessible to that teacher.
    await page.goto(url+'school-sandbox.html?view=rehearsal');const sign=page.locator('#login select[name=staff_id]');await pick(sign,'DEMO-T3','DEMO-T003');
    await page.getByRole('button',{name:'Open fictional staff dashboard'}).click();
    await page.locator('[data-staff-page="support"]').click();
    await page.locator('.rf-support-existing > summary').click();
    const student=page.locator('#support select[name=student]');await search(student,'');
    assert((await rows(student).allTextContents()).every(t=>!t.includes('DEMO-S003')),'Other class student not exposed');
    await search(student,'DEMO-S003');assert.equal(await rows(student).count(),0);
    await search(student,'Casey');assert.match(await rows(student).innerText(),/DEMO-S002.*Year 7/);await capture(page,'05-scoped-student-search');
    await pick(student,'DEMO-S002','DEMO-S002');await page.locator('#support [name=kind]').selectOption('Referral');
    assert.equal(await page.locator('#support [name=priority]').getAttribute('data-smart-select'),null);
    await page.locator('#support [name=note]').fill('Fictional Smart Select referral');await page.getByRole('button',{name:'Save support record'}).click();
    assert((await snapshot(page)).support.some(r=>r.studentId==='DEMO-S002'&&r.staffId==='DEMO-T003'));
    await page.locator('[data-staff-page="movements"]').click();
    await page.locator('[data-movement-issue]').click();
    const movement=page.locator('#movement select[name=student]');await pick(movement,'DEMO-S001','DEMO-S001');
    await page.locator('#movement select[name=destination]').selectOption('Library');
    await page.getByRole('dialog',{name:'Issue a pass'}).getByRole('button',{name:'Issue pass',exact:true}).click();assert((await snapshot(page)).movements.some(r=>r.studentId==='DEMO-S001'&&r.staffId==='DEMO-T003'));
    await page.goto(url+'school-sandbox.html?view=student-actions');await page.getByText('Existing records & tools',{exact:true}).click();await page.locator('.case-detail summary').first().click();
    const owner=page.locator('select[data-smart-select=staff][name=owner]').first();await search(owner,'DEMO-T2');assert.equal(await rows(owner).count(),1);await rows(owner).click();
    assert.equal(await owner.inputValue(),'DEMO-T002');await page.getByRole('button',{name:'Assign case owner'}).click();
    assert((await snapshot(page)).support.some(r=>r.ownerId==='DEMO-T002'));
    console.log('PASS: imported leadership selection & save, role/scope retention, active/sorted staff, mobile touch, tablet/dark contrast, delegated permissions, absence/relief availability, staff sign-in, scoped student movement & referral and eligible case owner.');
  }finally{await ctx.close()}
}
async function demo(browser,url,watch){
  const ctx=await browser.newContext({viewport:{width:1440,height:1000}});const page=await ctx.newPage();watch(page);
  try{
    await page.clock.setFixedTime(mainTime);await login(page,url,'admin');
    await page.locator('.nav-primary [data-admin-page=timetable]').click();await page.locator('[data-plan-action=slot]').first().click();
    const form=page.locator('#v33-plan-editor');
    const classSelect=form.locator('[name=classCode]'),teacher=form.locator('[name=teacher]'),room=form.locator('[name=room]');
    await search(classSelect,'MAF102A');assert.match(await rows(classSelect).innerText(),/Mathematics.*Year 10/);await capture(page,'06-timetable-class-search');
    await pick(classSelect,'MAF102A','MAF102A');await search(teacher,'STF003');assert.match(await rows(teacher).innerText(),/Sarah Williams[\s\S]*STF003/);await capture(page,'07-timetable-staff-search');await rows(teacher).click();assert.equal(await teacher.inputValue(),'swilliams');
    await pick(room,'M02','M02');assert.equal(await form.locator('[name=day]').getAttribute('data-smart-select'),null);assert.equal(await form.locator('[name=period]').getAttribute('data-smart-select'),null);
    await form.getByRole('button',{name:'Cancel'}).first().click();
    await page.locator('.nav-primary [data-admin-page=classes]').click();await page.getByRole('button',{name:'+ Add class'}).click();
    const editor=page.locator('#v33-plan-editor');await editor.locator('[name=code]').fill('QA-SS7');await editor.locator('[name=name]').fill('Fictional Smart Select');await editor.locator('[name=subject]').fill('English');await editor.locator('[name=year]').selectOption('7');await pick(editor.locator('[name=teacher]'),'STF003','swilliams');await editor.getByRole('button',{name:'Save',exact:true}).click();
    await page.locator('[data-rfw-query]').fill('QA-SS7');await page.locator('[data-rfw-open-record="QA-SS7"]').click();await page.getByRole('tab',{name:'Class actions',exact:true}).click();await page.getByRole('button',{name:'Manage class and enrolments',exact:true}).click();
    const enrol=page.locator('#v33-enrol select[name=student]');await search(enrol,'');const first=await enrol.locator('option').first().getAttribute('value');assert(first,'Eligible enrolment list');await search(enrol,first);assert.match(await rows(enrol).innerText(),/Year 7/);await capture(page,'08-student-enrolment');await rows(enrol).click();assert.equal(await enrol.inputValue(),first);
    await page.getByRole('button',{name:'Enrol student'}).click();assert.equal(await enrol.locator('option').evaluateAll((xs,v)=>xs.some(x=>x.value===v),first),false,'Student already enrolled no longer offered');
    await signOut(page);await login(page,url,'teacher');await page.locator('.nav-primary [data-nav=timetable]').click();
    await page.locator('[data-rf-room-open]').first().click();const dialog=page.locator('#rf-room-dialog');const newRoom=dialog.locator('select[name=room]');await search(newRoom,'');assert(await rows(newRoom).count()>0);assert.match(await rows(newRoom).first().innerText(),/Available for this lesson/);await geometry(newRoom);await capture(page,'09-available-room-relocation');
    const chosen=await newRoom.locator('option').nth(1).getAttribute('value');await pick(newRoom,chosen,chosen);assert.match(await dialog.locator('[data-rf-room-available]').innerText(),/Available for this lesson/);await dialog.locator('[data-rf-room-close]').first().click();
    // Teaching notes is an existing Alt+N shortcut; the class list remains the same.
    await page.keyboard.press('Alt+n');const noteClass=page.locator('#v2-note select[name=classId]');await pick(noteClass,'MAF102A','MAF102A');
    console.log('PASS: demo timetable class/staff/room search, class management and student enrolment, available room relocation in a modal, teaching notes; native weekday/period/year preserved.');
  }finally{await ctx.close()}
}
(async()=>{
  const external=process.env.RF_PUBLIC_URL;const local=external?null:await startPublicServer({prefix:'/RollFlow/'});const url=external||local.url;
  let browser;const errors=[],watch=page=>{
    page.on('pageerror',error=>errors.push(String(error)));
    page.on('console',msg=>{if(msg.type()==='error')errors.push('console: '+msg.text())});
    page.on('response',res=>{if(res.url().startsWith(url)&&/\.(js|css)(?:\?|$)/.test(res.url())){
      if(!res.ok())errors.push('asset '+res.status()+' '+res.url());
      const type=res.headers()['content-type']||'';if(/\.js(?:\?|$)/.test(res.url())&&!/(java|ecma)script/.test(type)||/\.css(?:\?|$)/.test(res.url())&&!type.includes('text/css'))errors.push('wrong asset MIME: '+res.url()+' '+type);
    }});
  };
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    const page=await browser.newPage();watch(page);await page.goto(url);
    for(const [asset,mime] of [['smart-select.js',/javascript/],['styles/smart-select.css',/text\/css/],['styles/rollflow-design.css',/text\/css/],['school-sandbox.js',/javascript/]]){
      const response=await page.request.get(url+asset);assert.equal(response.status(),200,asset);assert.match(response.headers()['content-type'],mime);assert(!(await response.text()).trim().startsWith('<'),`HTML served for ${asset}`);
    }
    for(const file of ['', 'school-sandbox.html','design-system.html']){
      await page.goto(url+file);
      const assetRefs=await page.locator('script[src*="smart-select.js"],link[href*="smart-select.css"]').evaluateAll(xs=>xs.map(x=>x.getAttribute('src')||x.getAttribute('href')));
      assert.deepEqual(assetRefs,['styles/smart-select.css?v=brand-5-1','smart-select.js?v=record-search-1'],file+' revisioned assets');
    }
    if(process.env.RF_EXPECT_SHA)for(const file of ['', 'school-sandbox.html']){await page.goto(url+file);assert.equal(await page.locator('meta[name=rollflow-build]').getAttribute('content'),process.env.RF_EXPECT_SHA)}
    await contract(page,url);await gallery(page,url);await page.close();await imported(browser,url,watch);await demo(browser,url,watch);
    assert.deepEqual(errors,[],'Unexpected browser errors or invalid assets');console.log('PASS: all Smart Select browser scenarios and project-subpath assets; zero browser errors.');
  }finally{await browser?.close();local?.server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
