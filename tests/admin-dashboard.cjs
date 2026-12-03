// Data-level regression coverage for the read-only Admin command centre.
const assert=require('node:assert/strict');
const model=require('../school-sandbox.js');
const ui=require('../admin-dashboard.js');
const KEY='rollflow_fictional_school_sandbox_v1';
const DAY='2026-12-01',NEXT='2026-12-03',NOW='2026-12-01T11:20:00+10:00';
const at=time=>new Date(DAY+'T'+time+':00+10:00');
function fixture(){
 const sources={...model.SAMPLE,timetable:model.SAMPLE.timetable+
  'DEMO-ENG7,English,7,Tue,01/12/2026,P2,10:15,11:25,DEMO-T003,,DEMO-T3,Nguyen,Fictional Avery,DEMO-R1,Demo room 1\n'+
  'DEMO-MAT8,Mathematics,8,Thu,03/12/2026,P1,09:00,10:10,DEMO-T004,,DEMO-T4,Inactive,Fictional Morgan,DEMO-R2,Demo room 2\n'};
 let school=model.preparePublication(null,model.build(sources),{name:'RollFlow Command Centre · fictional school',year:2026});
 school=model.activate(school,school.staff.filter(s=>s.id!=='DEMO-T004').map(s=>s.id));
 school={...school,staff:school.staff.map(s=>s.active?{...s,changed:true}:s)};
 const first=school.lessons.find(l=>l.date===DAY&&l.staff==='DEMO-T001');
 school=model.schoolRecordAbsence(school,'DEMO-T002',DAY,at('08:00'));
 school=model.schoolSaveAttendance(school,'DEMO-T001',first.key,{'DEMO-S001':'Present','DEMO-S002':'Late'},'',at('09:10'));
 school=model.schoolIssueMovement(school,'DEMO-T001',first.key,'DEMO-S001','Toilet',at('09:20'));
 school=model.schoolOpenReferral(school,'DEMO-T001','DEMO-S002','Fictional confidential note must not be exposed in dashboard markup','Urgent',DAY,at('09:25'));
 return school;
}
function run(){
 let school=fixture(),now=new Date(NOW);
 const projection=(m=school,day=DAY,t=now)=>model.schoolAdminDashboardProjection(m,day,t);
 const get=(vm,key)=>vm.metrics.find(r=>r.key===key);
 const before=JSON.stringify(school),vm=projection(),html=ui.render(vm);
 assert.equal(JSON.stringify(school),before,'Projection cannot modify source records');
 assert.equal(vm.mode,'imported');assert.equal(vm.today,DAY);assert.equal(vm.scheduledCount,3);
 assert.equal(get(vm,'rolls').value,'50%');assert.equal(get(vm,'rolls').detail,'1 of 2 due rolls');
 assert.equal(get(vm,'cover').value,1);assert.equal(get(vm,'movements').value,1);assert.match(get(vm,'movements').detail,/1 overdue/);
 assert.equal(get(vm,'referrals').value,1);assert.match(get(vm,'referrals').detail,/1 unassigned/);
 for(const key of ['workforce','case-urgent','attendance','movement','activation'])assert(vm.attention.find(r=>r.key===key),key);
 assert.equal(vm.attention[0].tone,'danger');assert(vm.activity.length>=3);
 assert(!html.includes('Fictional confidential note'));assert(!html.includes('Rivergum State High School'));
 assert(vm.directory.find(x=>x.label==='Fictional Taylor Example'&&x.detail.includes('DEMO-T1')));
 assert.equal(vm.directory.filter(x=>x.detail.startsWith('Room ·')).length,2);
 const empty=projection(school,'2026-12-02');assert.equal(empty.scheduledCount,0);assert.equal(empty.nextDay,NEXT);
 assert.equal(get(empty,'rolls').value,'—');assert.equal(get(empty,'cover').value,'—');assert.equal(get(empty,'referrals').value,1);assert.match(ui.render(empty),/No scheduled lessons/);
 const future=projection(school,NEXT);assert.equal(future.scheduledCount,1);assert.equal(get(future,'rolls').value,'—','Future rolls are not outstanding');
 const beforeDue=projection(school,DAY,at('09:05'));assert.equal(get(beforeDue,'rolls').value,'—','Grace period not elapsed');
 const second=school.lessons.find(l=>l.date===DAY&&l.staff==='DEMO-T002');
 assert(model.schoolAvailableRelief(school,second.key,undefined).some(s=>s.id==='DEMO-T003'));
 school=model.schoolAssignRelief(school,second.key,'DEMO-T003',at('09:30'));
 const covered=projection();assert.equal(get(covered,'cover').value,0);assert.equal(get(covered,'rolls').value,'33%');assert.equal(covered.staffing.find(r=>r.key==='assigned').value,1);
 school=model.schoolSaveAttendance(school,'DEMO-T003',second.key,{'DEMO-S003':'Present'},'',at('10:00'));
 assert.equal(get(projection(),'rolls').value,'67%');
 const alert=model.schoolOperationalAlerts(school,null,'admin',now).find(r=>r.type==='movement');
 school=model.schoolAcknowledgeAlert(school,null,'admin',alert.id,alert.signature,now);
 assert.match(projection().attention.find(r=>r.key==='movement').detail,/^0 not yet acknowledged/);
 school=model.schoolReturnMovement(school,null,school.movements[0].id,now);
 assert.equal(get(projection(),'movements').value,0);assert(!projection().attention.some(r=>r.key==='movement'));
 const adjusted=model.schoolSetAlertSettings(school,null,{...model.schoolAlertSettings(school),rollMinutes:180});
 assert.equal(get(projection(adjusted),'rolls').value,'—');
 assert.equal(model.schoolAttendanceSummary(school,model.schoolIndex(school),NEXT).rows.length,0);
 assert.equal(model.schoolAttendanceSummary(school,model.schoolIndex(school),DAY).rows.length,2);
 const invalid=projection(school,'2026-02-30');assert.equal(invalid.day,DAY);
 const initial=ui.normalLayout({order:['actions','actions','invalid'],hidden:['activity','invalid','attention']});
 assert.deepEqual(initial.order,['actions','staffing','readiness','activity']);assert.deepEqual(initial.hidden,['activity']);
 const changed=ui.changeLayout(initial,'down','actions');assert.equal(changed.order[1],'actions');assert.match(ui.render(vm,{layout:changed}),/data-rf-dash-panel="attention"/);assert(!ui.render(vm,{layout:changed}).includes('data-rf-dash-panel="activity"'));
 assert.deepEqual(ui.changeLayout(changed,'reset'),ui.normalLayout(null));
 console.log('PASS: command centre daily calculations, cover eligibility, alert thresholds and acknowledgement, case confidentiality, directory, empty/future dates, activity and layout.');
}
if(require.main===module)run();
module.exports={fixture,KEY,DAY,NEXT,NOW};
