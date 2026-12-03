const assert=require('node:assert/strict');
const model=require('../school-sandbox.js'),ui=require('../school-workspaces.js');
const {fixture,DAY,NOW}=require('./admin-dashboard.cjs');
const at=new Date(NOW),base=fixture(),original=JSON.stringify(base);
const project=(m,options)=>model.schoolWorkspaceProjection(m,options,at);
assert.equal(project(base,{actor:'unknown',mode:'teacher'}),null);
assert.equal(project(base,{actor:'DEMO-T004',mode:'teacher'}),null);
assert.equal(project({...base,staff:base.staff.map(s=>s.id==='DEMO-T001'?{...s,changed:false}:s)},{actor:'DEMO-T001',mode:'teacher'}),null);
const teacher=project(base,{actor:'DEMO-T001',mode:'teacher'});
assert(teacher.classes.length);assert(!teacher.classes.some(c=>c.code==='DEMO-MAT8'));assert(!teacher.people.some(p=>p.id==='DEMO-S003'));
assert(!JSON.stringify(teacher).includes('confidential note'));assert(!JSON.stringify(teacher).includes('password'));
for(const [role,scope] of [['principal',''],['deputy',''],['hod','English'],['ylc','7'],['business',''],['office','']]){
 const m=model.schoolSetLeadership(base,'DEMO-T001',role,scope,at),ctx=project(m,{actor:'DEMO-T001',mode:'leadership'}),s=model.schoolLeadershipScope(m,'DEMO-T001');
 assert(ctx);assert(ctx.classes.every(c=>s.classes.has(c.code)));assert(ctx.people.every(p=>s.students.has(p.id)));assert(ctx.lessons.every(l=>s.lessonKeys.has(l.id)));
 if(role==='business'){assert.equal(ctx.canStudents,false);assert.equal(ctx.people.length,0);assert.equal(ctx.attendance,null)}
 if(role==='hod'){assert(ctx.classes.every(c=>c.subject==='English'));assert(!JSON.stringify(ctx).includes('DEMO-S003'))}
 const staff=ui.finderProjection('staff',{...ctx,people:ctx.staff});assert(!staff.actions.length);assert(!staff.tabs.includes('account'));assert(!JSON.stringify(staff.profile(ctx.staff[0]?.id,DAY,false)).includes('confidential note'));
}
let mixed={...base,students:[...base.students,{id:'QA-Y8',first:'Fictional',last:'Other cohort',year:8,group:'8A'}],memberships:[...base.memberships,{id:'QA-Y8',code:'DEMO-ENG7'}]};
mixed=model.schoolSetLeadership(mixed,'DEMO-T001','ylc','7',at);const cohort=project(mixed,{actor:'DEMO-T001',mode:'leadership'});assert(cohort.classes.some(c=>c.code==='DEMO-ENG7'));assert(!JSON.stringify(cohort).includes('QA-Y8'),'Mixed-year class does not widen the year coordinator roster');
const m=model.schoolSetLeadership(base,'DEMO-T001','hod','English',at);
let d=model.schoolSetDelegation(m,null,{staffId:'DEMO-T001',role:'business',scope:'',start:DAY,end:DAY,grants:[]},at),id=d.delegations[0].id;
const delegated=project(d,{actor:'DEMO-T001',mode:'delegated',delegationId:id});assert.equal(delegated.people.length,0,'Delegated business never inherits primary HOD student access');assert(delegated.classes.some(c=>c.subject==='Mathematics'));
d=model.schoolRevokeDelegation(d,null,id,at);assert.equal(project(d,{actor:'DEMO-T001',mode:'delegated',delegationId:id}),null);
const expired=model.schoolWorkspaceProjection(m,{actor:'DEMO-T001',mode:'delegated',delegationId:id},new Date('2026-12-03T02:00:00Z'));assert.equal(expired,null);
const second=base.lessons.find(l=>l.staff==='DEMO-T002'),covered=model.schoolAssignRelief(base,second.key,'DEMO-T003',at);
const relief=project(covered,{actor:'DEMO-T003',mode:'teacher'});assert(relief.lessons.some(l=>l.id===second.key&&l.status==='Relief'));assert(!project(covered,{actor:'DEMO-T002',mode:'teacher'}).lessons.some(l=>l.id===second.key));
assert.equal(JSON.stringify(base),original,'All read projections preserve the snapshot');
assert.deepEqual(ui.days('2026-12-06',true),['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04']);assert(!ui.validDate('2026-02-30'));
const admin=project(base,{mode:'admin',actor:null}),state=ui.classState();assert(!ui.classRender(admin,state).includes('data-rfw-class='));state.subject='English';assert(ui.classMatches(admin,state).every(c=>c.subject==='English'));state.query='English';state.selected='DEMO-ENG7';state.tab='students';assert(!ui.classRender(admin,state).includes('confidential note'));
const t=ui.timetableState(DAY);t.room='DEMO-R1';assert(ui.timetableMatches(admin,t).every(l=>l.room==='DEMO-R1'));t.date='2026-12-02';assert.equal(ui.timetableMatches(admin,t).length,0);assert.match(ui.timetableRender(admin,t),/No scheduled lessons/);
const x={...admin,school:'<script>unsafe</script>'};assert(!ui.classRender(x,ui.classState()).includes('<script>'));assert(!ui.timetableRender(x,ui.timetableState(DAY)).includes('<script>'));
console.log('PASS Phase 2 read-only projections: six leadership roles, teacher/relief ownership, independent delegation, expiry/revocation, private-field exclusion, search/filter/date and escaping contracts.');

const labels={...admin,staff:[],staffNames:[{id:'QA-ALLOCATED',name:'Fictional Allocated Teacher'}],classes:[{code:'QA-CLASS',name:'Fictional class',subject:'English',year:7,staffIds:['QA-ALLOCATED'],studentIds:[]}]};
const labelState={...ui.classState(),selected:'QA-CLASS'};assert.match(ui.classRender(labels,labelState),/Fictional Allocated Teacher/);
assert.equal(ui.finderProjection('staff',{...labels,people:labels.staff}).entries.length,0,'Allocated class labels cannot grant a staff directory');
