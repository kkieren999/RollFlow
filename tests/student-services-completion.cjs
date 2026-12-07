const assert=require('node:assert/strict'),M=require('../school-sandbox.js'),UI=require('../student-services.js'),{fixture,DAY,NOW}=require('./admin-dashboard.cjs');
const now=new Date(NOW),base=fixture(),raw=JSON.stringify(base),options={actor:'DEMO-T001',mode:'teacher'},project=(m,k,opts=options)=>M.schoolServiceProjection(m,k,opts,now),review=(m,s=UI.state(),opts=options)=>UI.attendanceReview(project(m,'attendance',opts),s);
let vm=review(base);assert.equal(vm.metrics.find(([k])=>k==='Attendance')[1],'100.0%');assert.equal(vm.metrics.find(([k])=>k==='Absent')[1],0);assert.equal(vm.views.below.rows.length,0);assert(vm.views.trends.rows.length);assert(vm.profileStudentIds.includes('DEMO-S001'));
const first=base.lessons.find(l=>l.staff==='DEMO-T001'),changed=M.schoolCorrectAttendance(base,{mode:'admin'},first.key,{'DEMO-S001':'Absent'},'Fictional review',now);vm=review(changed);assert.equal(vm.metrics.find(([k])=>k==='Attendance')[1],'50.0%');assert.equal(vm.views.below.rows.length,1);
let s={...UI.state(),student:'DEMO-S002'};vm=review(changed,s);assert.equal(vm.metrics[0][1],'100.0%');assert(vm.views.students.rows.every(r=>r.id==='DEMO-S002'));s={...UI.state(),from:'2026-12-02',to:'2026-12-03'};vm=review(changed,s);assert.equal(vm.metrics[0][1],'Not recorded');assert.equal(vm.metrics.find(([k])=>k==='Absent')[1],0,'Missing/future rolls are not absences');
let mixed={...changed,students:[...changed.students,{id:'OTHER-COHORT',first:'Other',last:'Cohort',year:8}],memberships:[...changed.memberships,{id:'OTHER-COHORT',code:'DEMO-ENG7'}],attendance:{...changed.attendance,[first.key]:{...changed.attendance[first.key],'OTHER-COHORT':'Present'}}};mixed=M.schoolSetLeadership(mixed,'DEMO-T003','ylc','7',now);const opts={actor:'DEMO-T003',mode:'leadership'};vm=review(mixed,UI.state(),opts);assert(!JSON.stringify(vm).includes('OTHER-COHORT'));assert.equal(vm.metrics[0][1],'50.0%');assert(!vm.views.drafts);assert(!JSON.stringify(project(mixed,'support',opts)).includes('confidential note'));
const all=project(base,'attendance',{mode:'admin'}),record=all.attendanceData.records.find(r=>r.id===first.key);assert.deepEqual(record.marks,{'DEMO-S001':'P','DEMO-S002':'L'});const daily=UI.attendanceReview(all,{...UI.state(),classFilter:'DEMO-ENG7',threshold:100});assert(daily.views.daily.rows.every(r=>r.cells[1]==='DEMO-ENG7'));assert(daily.views.classes.rows.some(r=>r.actions.some(a=>a.id==='review-class')));
assert.equal(UI.elapsed('2026-12-01T09:00:00+10:00',null,Date.parse('2026-12-01T09:16:00+10:00')),16);assert.equal(UI.elapsed('unknown',null,now.getTime()),null);assert.equal(UI.elapsed('2026-12-01T09:00:00+10:00','2026-12-01T09:05:00+10:00'),5);assert.equal(UI.elapsed('2026-12-01T09:10:00+10:00','2026-12-01T09:05:00+10:00'),null);
const movements=project(base,'movements');assert(movements.views.active.rows[0].meta.flagged);assert(movements.views.active.rows[0].meta.staffId==='DEMO-T001');assert(UI.matching(movements.views.history,{...UI.state(),destination:'Library'}).length===0);assert(movements.filterOptions.destination.some(([id])=>id==='Toilet'));assert.throws(()=>M.schoolReturnMovement(base,'DEMO-T003',base.movements[0].id,now));
const classroom=M.schoolClassroomRecord(base,'DEMO-T001',first.key,'DEMO-S001','Behaviour concern','Fictional private note',now),cv=project(classroom,'classroom');assert(cv.views.records.rows[0].actions.some(a=>a.id==='prepare-referral'));assert.equal(cv.views.behaviour.rows.length,1);assert(cv.views.classes.rows.some(r=>r.actions.some(a=>a.id==='class-profile')));assert(cv.views['class-lists'].rows.every(r=>r.meta.studentId));const leader=project(M.schoolSetLeadership(classroom,'DEMO-T003','ylc','7',now),'classroom',opts);assert(!JSON.stringify(leader).includes('Fictional private note'));assert(!leader.views.records.rows[0].actions.some(a=>a.id==='prepare-referral'));
const view={rows:[{id:'a',date:DAY,status:'Open',cells:['A'],meta:{classCode:'X',studentId:'s',ownerId:'owner',priority:'Urgent'}}]};assert.equal(UI.matching(view,{...UI.state(),classFilter:'X',student:'s',owner:'owner',priority:'Urgent'}).length,1);assert.equal(UI.matching(view,{...UI.state(),from:'2026-12-02'}).length,0);
assert.equal(JSON.stringify(base),raw,'Reviews never write or reshape the snapshot');assert(!UI.chrome({...all,contextLabel:'<script>'},UI.state()).includes('<script>'));assert(!UI.validDate('2026-02-30'));
console.log('PASS R4 service review: eligible denominators, threshold/range/cohort filters, trend drill-down, scoped drafts/notes/profiles, movement timing/authority, classroom transitions and immutable snapshots.');

let resolved=M.schoolSetLeadership(base,'DEMO-T003','principal','',now),caseId=resolved.support.find(r=>r.kind==='Referral').id;resolved=M.schoolUpdateCase(resolved,null,caseId,'Assign',{ownerId:'DEMO-T003',due:DAY},now);resolved=M.schoolUpdateCase(resolved,null,caseId,'Intervention',{note:'Fictional work'},now);resolved=M.schoolUpdateCase(resolved,null,caseId,'Resolve',{note:'Fictional result'},now);const support=project(resolved,'support',{mode:'admin'});assert(support.views.recent.rows.some(r=>r.id===caseId));assert(!support.views.open.rows.some(r=>r.id===caseId));assert.equal(UI.serviceReview(support,UI.state()).metrics.find(([k])=>k==='Recently resolved')[1],1);assert.equal((UI.chrome(all,{...UI.state(),tab:'daily'}).match(/data-service-filter="date"/g)||[]).length,1,'The day control remains visible once across attendance tabs');

assert.match(UI.movementTime('2026-11-30T23:20:00Z'),/1 Dec 2026.*09:20/,'Movement times are displayed in Brisbane time');

assert.equal(project(base,'support').views.referrals.rows[0].cells.at(-1),'Unassigned','An unallocated case must not be labelled as owned by the administrator');

const teacherMovementState={...UI.state(),tab:'destinations'};
assert.doesNotMatch(UI.chrome(movements,teacherMovementState),/data-service-tab="destinations"/);
assert.equal(teacherMovementState.tab,'active','Teacher entry to a hidden tab falls back to Live');
assert(project(base,'movements',{mode:'admin'}).views.destinations.rows.some(row=>row.id==='Library'));

const officeDay='2026-12-07',firstMark=officeDay+'|MATH|1',secondMark=officeDay+'|ENGLISH|2';
const officeVm={
 today:officeDay,officeAttendance:{writable:true,movements:[]},
 absenceRecord:{start:()=> '09:00',canWrite:()=>true,explanations:[]},
 attendanceData:{students:[{id:'student'}],classes:['MATH','ENGLISH'].map(code=>({code,studentIds:['student']})),
  records:[{id:firstMark,code:'MATH',period:'1',date:officeDay,marks:{student:'A'},status:'Submitted'},
   {id:secondMark,code:'ENGLISH',period:'2',date:officeDay,marks:{student:'L'},status:'Submitted'}]}
};
const stamp={id:'decision',actor:'office',at:now.toISOString()},types={date:officeDay,type:'L',reason:'I',labelId:'dentist',labelVersion:1,
 movementKind:'arrival',time:'09:23',evidence:[firstMark,secondMark]};
const initialOffice=UI.officeAttendanceDefaults(),decided=UI.saveOfficeDecision(officeVm,initialOffice,'student',types,stamp);
assert.deepEqual(decided.decisions[0].revisions[0].evidence.map(row=>row.mark),['A','L']);
assert.deepEqual(UI.officeRollNotes(decided.decisions,officeDay,firstMark).get('student'),['Arrived at 9:23 am']);
assert.deepEqual(officeVm.attendanceData.records[0].marks,{student:'A'});
assert.throws(()=>UI.saveOfficeDecision(officeVm,decided,'student',{...types,type:'M'},stamp),/already covers/);
assert.throws(()=>UI.saveOfficeDecision({...officeVm,officeAttendance:{writable:false}},decided,'student',types,stamp),/assigned access/);
const renamed=UI.saveAttendanceLabel(decided,{id:'dentist',version:1,name:'Orthodontist',visibility:'office',reason:'I',active:'false'},stamp);
assert.equal(renamed.decisions[0].revisions[0].label.name,'Dental appointment');
assert.throws(()=>UI.saveOfficeDecision(officeVm,renamed,'student',{...types,id:'decision',version:0},stamp),/changed/);
const revised=UI.saveOfficeDecision(officeVm,renamed,'student',{...types,id:'decision',version:1,note:'Reconciled with the office register'},stamp);
assert.deepEqual(revised.decisions[0].revisions[0],decided.decisions[0].revisions[0]);
assert.equal(revised.decisions[0].revisions[1].label.name,'Dental appointment');
console.log('PASS office attendance: multi-lesson evidence, separate codes, access, revision conflicts, privacy and historical label snapshots.');

const followupStudent='student';
const followupVm={...officeVm,officeAttendance:{...officeVm.officeAttendance,decisions:[],followups:[]},
 exceptionQueue:{firstDay:officeDay,periods:{1:{label:'Period 1',start:'08:45',end:'09:55'},2:{label:'Period 2',start:'10:00',end:'11:00'}},
  roster:()=>[followupStudent],movements:[]}};
function withFollowupData(data){
 return {...followupVm,officeAttendance:{...followupVm.officeAttendance,decisions:data.decisions,followups:data.followups||[]},
  officialReviews:data.decisions.flatMap(record=>record.revisions.at(-1).evidence.map(row=>({
   studentId:record.studentId,date:record.date,lessonKey:row.key,explained:record.revisions.at(-1).reason!=='U'})))};
}
function followupAction(data,action,fields={}){
 const vm=withFollowupData(data),item=UI.followupCases(vm,{})[0];
 return UI.saveAttendanceFollowup(vm,data,followupStudent,{date:officeDay,version:item.version,decisionId:item.record?.id,
  decisionVersion:item.record?.revisions.at(-1).version||0,action,...fields},{...stamp,id:action});
}
const initialFollowup=UI.officeAttendanceDefaults();
assert.equal(UI.followupCases(withFollowupData(initialFollowup),{})[0].status,'check');
assert.deepEqual(UI.followupCases({...followupVm,officeAttendance:{writable:false}},{}),[]);
assert.throws(()=>followupAction(initialFollowup,'sent'),/no longer available/);
assert.throws(()=>followupAction(initialFollowup,'confirm',{type:'A',note:'Reviewed',evidence:[firstMark]}),/affected portion/);
const approvedFollowup=followupAction(initialFollowup,'confirm',{type:'M',note:'Reviewed',evidence:[firstMark]});
assert.equal(approvedFollowup.decisions[0].revisions[0].reason,'U');
assert.equal(UI.followupCases(withFollowupData(approvedFollowup),{})[0].status,'ready');
const sentFollowup=followupAction(approvedFollowup,'sent');
assert.throws(()=>followupAction(sentFollowup,'sent',{version:'confirm'}),/case changed/i);
assert.equal(UI.followupCases(withFollowupData(sentFollowup),{})[0].status,'waiting');
const failedFollowup=followupAction(sentFollowup,'failed');
assert.equal(UI.followupCases(withFollowupData(failedFollowup),{})[0].status,'issue');
const closedFollowup=followupAction(failedFollowup,'reply',{reason:'I',note:'Family confirmed illness'});
assert.equal(UI.followupCases(withFollowupData(closedFollowup),{})[0].status,'resolved');
assert.deepEqual(closedFollowup.decisions[0].revisions.map(revision=>revision.reason),['U','I']);
assert.deepEqual(closedFollowup.followups.map(event=>event.kind),['confirm','sent','failed','reply']);
assert.equal(officeVm.attendanceData.records[0].marks.student,'A');
console.log('PASS same-day follow-up: evidence, school-day scope, readiness checks, stale updates, delivery failures and office revision history.');

const transfer=require('../attendance-transfer.js'),practice=transfer.practice(officeDay);
let handover=transfer.empty();
const transferStep=(operation,extra={},input=practice)=>{
 const token=transfer.view(input,handover).token;
 const next=transfer.mutate(input,handover,{operation,token,...extra},{...stamp,id:'transfer-'+handover.version});
 handover=next;return transfer.view(input,handover);
};
assert.equal(transfer.view(practice,handover).holds.length,1);
assert.throws(()=>transferStep('close'),/verify/i);
transferStep('review',{record:'DEMO-7299'});
transferStep('prepare');
assert.equal(handover.batches[0].rows.length,4);
transferStep('upload');
assert.equal(transfer.view(practice,handover).rows.filter(row=>row.status==='pending').length,4);
transferStep('result');
assert.deepEqual(transfer.view(practice,handover).rows.filter(row=>row.status==='failed').map(row=>row.name),['Noah Wilson']);
assert.throws(()=>transferStep('fix',{record:'DEMO-7183',match:'DEMO-7299'}),/verified student match/);
assert.throws(()=>transferStep('verify'),/before verifying/);
transferStep('fix',{record:'DEMO-7183',match:'DEMO-7183'});
transferStep('retry');
assert.deepEqual(handover.batches[1].rows.map(row=>row.name),['Noah Wilson']);
assert.equal(handover.batches[0].rows.find(row=>row.name==='Noah Wilson').eq,'DEMO-7138');
transferStep('upload');transferStep('result');transferStep('verify');
assert(transfer.view(practice,handover).rows.every(row=>row.status==='verified'));
assert.equal(transferStep('close').closed,true);
const amended={...practice,rows:practice.rows.map(row=>row.name==='Mia Chen'?{...row,revision:2,reason:'G'}:row)};
assert.equal(transfer.view(amended,handover).closed,false);
assert.throws(()=>transferStep('close',{},amended),/verify/i);
transferStep('prepare',{},amended);
const newer={...amended,rows:amended.rows.map(row=>row.name==='Mia Chen'?{...row,revision:3}:row)};
assert.throws(()=>transferStep('upload',{},newer),/decision changed/);
assert.equal(transferStep('discard',{},newer).active,null);
assert.deepEqual(transferStep('prepare',{},newer).active.rows.map(row=>[row.name,row.revision]),[['Mia Chen',3]]);
const realInput=UI.attendanceTransferInput({...withFollowupData(closedFollowup),officeAttendance:{...withFollowupData(closedFollowup).officeAttendance,transfers:{}}},officeDay,'day');
assert.equal(realInput.rows[0].reason,'I');
assert.throws(()=>UI.attendanceTransferInput({...followupVm,officeAttendance:{writable:false}},officeDay,'day'),/workspace/);
console.log('PASS OneSchool transfer: held records, separate simulated receipt, one-record retry, closure and later decision revisions.');
