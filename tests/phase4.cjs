const assert=require('node:assert/strict'),M=require('../school-sandbox.js'),N=require('../operations-workspaces.js'),UI=require('../student-services.js');
const {fixture,DAY,NOW}=require('./admin-dashboard.cjs'),now=new Date(NOW),admin={actor:null,mode:'admin'},own={actor:'DEMO-T001',mode:'teacher'},project=(m,k,o=admin)=>M.schoolOperationsProjection(m,k,o,now,DAY);
let m=fixture();const before=JSON.stringify(m);for(const kind of ['dashboard','workforce','alerts','reports'])assert(project(m,kind));assert.equal(JSON.stringify(m),before);
assert(!JSON.stringify(project(m,'reports')).includes('Fictional confidential note'));
assert.equal(project(m,'reports',own),null);assert(project(m,'workforce',own));assert(!project(m,'workforce',own).views.availability);
for(const [role,scope]of [['principal',''],['deputy',''],['hod','English'],['ylc','7'],['business',''],['office','']]){
 const school=M.schoolSetLeadership(m,'DEMO-T003',role,scope,now),opts={actor:'DEMO-T003',mode:'leadership'};
 for(const kind of ['dashboard','alerts'])assert(project(school,kind,opts));
 const r=project(school,'reports',opts);assert.equal(!!r,role!=='office');if(r){assert(!JSON.stringify(r).includes('Fictional confidential note'));if(role==='business'){assert(!r.views.students);assert(!r.views.attendance);assert(!r.views.support)}if(role==='hod')assert(r.views.attendance.rows.every(r=>r.cells[1]==='DEMO-ENG7'))}
}
// A mixed-year class contributes only marks for the selected cohort.
let mixed={...m,students:[...m.students,{id:'OUTSIDE',first:'Outside',last:'Cohort',year:8,group:'8A'}],memberships:[...m.memberships,{id:'OUTSIDE',code:'DEMO-ENG7'}],attendance:Object.fromEntries(Object.entries(m.attendance).map(([k,v])=>[k,{...v,OUTSIDE:'Absent'}]))};
mixed=M.schoolSetLeadership(mixed,'DEMO-T003','ylc','7',now);const report=project(mixed,'reports',{actor:'DEMO-T003',mode:'leadership'});assert(!JSON.stringify(report).includes('OUTSIDE'));assert.equal(report.views.attendance.rows.find(r=>r.cells[1]==='DEMO-ENG7').cells[4],0);
// Notice mutation checks and recipient privacy; author identity does not grant publication.
const input={title:'Fictional staff briefing',body:'Fictional timetable reminder',start:DAY,end:DAY,audience:['DEMO-T001']};assert.throws(()=>M.schoolNoticeAction(m,own,'publish',input,now));
m=M.schoolNoticeAction(m,admin,'publish',input,now);const notice=m.notices[0];assert.equal(project(m,'alerts',own).views.notices.rows.length,1);assert.equal(project(m,'alerts',{actor:'DEMO-T002',mode:'teacher'}).views.notices.rows.length,0);
assert.throws(()=>M.schoolNoticeAction(m,{actor:'DEMO-T002',mode:'teacher'},'acknowledge',{id:notice.id},now));m=M.schoolNoticeAction(m,own,'acknowledge',{id:notice.id},now);assert(project(m,'alerts',own).views.acknowledged.rows.some(r=>r.id===notice.id));assert.throws(()=>M.schoolNoticeAction(m,own,'acknowledge',{id:notice.id},now));
assert(!JSON.stringify(project(m,'alerts',own)).includes('acknowledgements'));assert.throws(()=>M.schoolNoticeAction(m,own,'withdraw',{id:notice.id},now));
m=M.schoolNoticeAction(m,admin,'withdraw',{id:notice.id},now);assert.equal(project(m,'alerts',own).views.notices.rows.length,0);assert.equal(project(m,'alerts').views.notices.rows[0].status,'Withdrawn');
assert.throws(()=>M.schoolNoticeAction(m,admin,'publish',{...input,audience:['UNKNOWN']},now));assert.throws(()=>M.schoolNoticeAction(m,admin,'publish',{...input,start:'2026-02-30'},now));assert.throws(()=>M.schoolNoticeAction(m,admin,'publish',{...input,title:''},now));assert.throws(()=>M.schoolNoticeAction(m,admin,'publish',{...input,end:'2026-11-30'},now));
const scheduled=M.schoolNoticeAction(m,admin,'publish',{...input,start:'2026-12-03',end:'2026-12-03'},now);assert.equal(project(scheduled,'alerts',own).views.notices.rows.length,0);
// Delegations remain isolated and revocation removes the entire projection/action context.
let d=M.schoolSetDelegation(fixture(),null,{staffId:'DEMO-T003',role:'hod',scope:'English',start:DAY,end:DAY,grants:[]},now);const id=d.delegations.at(-1).id,opts={actor:'DEMO-T003',mode:'delegated',delegationId:id};assert(project(d,'reports',opts));assert(project(d,'workforce',opts));const alert=M.schoolOperationAlerts(d,opts,now).find(r=>!r.acknowledgedAt);assert(alert);d=M.schoolOperationAcknowledge(d,opts,alert.id,now);assert(M.schoolOperationAlerts(d,opts,now).find(r=>r.id===alert.id).acknowledgedAt);assert.equal(M.schoolOperationAlerts(d,{actor:'DEMO-T003',mode:'teacher'},now).find(r=>r.id===alert.id)?.acknowledgedAt,null);
d=M.schoolRevokeDelegation(d,null,id,now);assert.equal(project(d,'reports',opts),null);assert.throws(()=>M.schoolOperationAcknowledge(d,opts,alert.id,now));
const inactive={...m,staff:m.staff.map(p=>p.id==='DEMO-T001'?{...p,active:false}:p)};assert.equal(project(inactive,'dashboard',own),null);assert.throws(()=>M.schoolNoticeAction(inactive,own,'acknowledge',{id:notice.id},now));
// Snapshots reject malformed notice metadata. Same-school imports preserve compatible recipients.
assert.deepEqual(M.restoreSnapshot(JSON.stringify({profile:m.schoolProfile,school:m})).school.notices,m.notices);const bad=structuredClone(m);bad.notices[0].audience=['UNKNOWN'];assert.throws(()=>M.restoreSnapshot(JSON.stringify({profile:m.schoolProfile,school:bad})));
const replacement=M.preparePublication(m,M.build(M.SAMPLE),{...m.schoolProfile,name:'Another school'});assert.equal(replacement.notices.length,0);assert(replacement.archivedOperations.some(r=>r.kind==='notice'));
assert.equal(N.visible([{...notice,withdrawnAt:null,acknowledgements:[]}],'DEMO-T001','2026-12-02').length,0);assert.match(UI.csv(['Title'],[['=unsafe']]),/'=unsafe/);
console.log('PASS Phase 4 scoped dashboard/workforce/reports, mixed cohorts, notice privacy/validation, independent acknowledgements, revocation and snapshot checks.');
