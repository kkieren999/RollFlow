const assert=require('node:assert/strict'),model=require('../school-sandbox.js'),UI=require('../student-services.js');
const {fixture,DAY,NOW}=require('./admin-dashboard.cjs'),now=new Date(NOW);
const project=(m,k,options)=>model.schoolServiceProjection(m,k,options,now);
let school=fixture(),lesson=school.lessons.find(l=>l.staff==='DEMO-T001'),own={actor:'DEMO-T001',mode:'teacher'};
const original=JSON.stringify(school),roster=model.roster(school,'DEMO-T001',lesson.key).map(p=>p.id);
for(const kind of ['attendance','movements','support','classroom'])assert(project(school,kind,own));assert.equal(JSON.stringify(school),original);
assert.throws(()=>model.schoolClassroomRecord(school,'DEMO-T002',lesson.key,roster[0],'Behaviour concern','No authority',now));
assert.throws(()=>model.schoolClassroomRecord(school,'DEMO-T001',lesson.key,'DEMO-S003','Behaviour concern','Wrong student',now));
assert.throws(()=>model.schoolClassroomRecord(school,'DEMO-T001',lesson.key,roster[0],'Referral','Wrong action',now));
const future={...school,lessons:school.lessons.map(l=>l.key===lesson.key?{...l,date:'2026-12-03',key:'future-key'}:l)};
assert.throws(()=>model.schoolClassroomRecord(future,'DEMO-T001','future-key',roster[0],'Behaviour concern','Future',now));
school=model.schoolClassroomRecord(school,'DEMO-T001',lesson.key,roster[0],'Follow-up','Fictional private classroom note',now);assert.equal(school.classroomRecords.length,1);
assert.throws(()=>model.schoolCompleteClassroom(school,'DEMO-T003',school.classroomRecords[0].id,now));
school=model.schoolCompleteClassroom(school,'DEMO-T001',school.classroomRecords[0].id,now);assert.equal(school.classroomRecords[0].status,'Complete');
assert.throws(()=>model.schoolSaveSeating(school,'DEMO-T002','DEMO-ENG7',roster,4,now));
assert.throws(()=>model.schoolSaveSeating(school,'DEMO-T001','DEMO-ENG7',[roster[0],roster[0]],4,now));
assert.throws(()=>model.schoolSaveSeating(school,'DEMO-T001','DEMO-ENG7',roster,9,now));
school=model.schoolSaveSeating(school,'DEMO-T001','DEMO-ENG7',roster.slice().reverse(),4,now);
assert.deepEqual(school.seatingPlans[0].order,roster.slice().reverse());
let draftSchool={...school,attendance:{},attendanceReceipts:{}};
assert.throws(()=>model.schoolSaveAttendanceDraft(draftSchool,'DEMO-T002',lesson.key,{[roster[0]]:'Present'},now));
assert.throws(()=>model.schoolSaveAttendanceDraft(draftSchool,'DEMO-T001',lesson.key,{'DEMO-S003':'Present'},now));
assert.throws(()=>model.schoolSaveAttendanceDraft(school,'DEMO-T001',lesson.key,{[roster[0]]:'Present'},now));
draftSchool=model.schoolSaveAttendanceDraft(draftSchool,'DEMO-T001',lesson.key,{[roster[0]]:'Present'},now);assert.equal(Object.keys(draftSchool.attendance).length,0,'Drafts are never official attendance');
assert.equal(project(draftSchool,'attendance',{actor:'DEMO-T003',mode:'teacher'}).views.drafts.rows.length,0,'A colleague sharing the class cannot read another teacher draft');
const allMarks=Object.fromEntries(roster.map(id=>[id,'Present']));draftSchool=model.schoolSaveAttendance(draftSchool,'DEMO-T001',lesson.key,allMarks,'',now);assert.equal(draftSchool.attendanceDrafts.length,0);
const marksBefore=JSON.stringify(school.attendance);assert.throws(()=>model.schoolCorrectAttendance(school,{actor:'DEMO-T003',mode:'teacher'},lesson.key,{[roster[0]]:'Absent'},'Wrong authority',now));assert.equal(JSON.stringify(school.attendance),marksBefore);
assert.throws(()=>model.schoolCorrectAttendance(school,{mode:'admin'},lesson.key,{'DEMO-S003':'Late'},'Wrong student',now));assert.throws(()=>model.schoolCorrectAttendance(school,{mode:'admin'},lesson.key,{[roster[0]]:'Absent'},'',now));
school=model.schoolCorrectAttendance(school,{mode:'admin'},lesson.key,{[roster[0]]:'Absent'},'Fictional checked correction',now);assert.equal(school.attendance[lesson.key][roster[1]],'Late');assert.equal(school.attendanceCorrections.at(-1).before[roster[0]],'Present');
school=model.schoolCreateSupportTask(school,'DEMO-T001',roster[0],'Fictional support task',DAY,now);assert.equal(school.support.at(-1).due,DAY);assert(project(school,'support',own).views.followups.rows.some(r=>r.cells.includes('Fictional support task')));
for(const [role,scope]of [['principal',''],['deputy',''],['hod','English'],['ylc','7'],['business',''],['office','']]){
 const m=model.schoolSetLeadership(school,'DEMO-T003',role,scope,now),opts={actor:'DEMO-T003',mode:'leadership'};
 const vm=project(m,'classroom',opts);if(['business','office'].includes(role)){assert.equal(vm,null);continue}
 assert(vm);assert(!JSON.stringify(vm).includes('Fictional private classroom note'));assert(vm.seating.classes.every(c=>!c.canEdit));
 const support=project(m,'support',opts);if(support)assert(!JSON.stringify(support).includes('Fictional confidential note'));
 assert(!project(m,'attendance',opts).views.daily.rows.some(r=>r.actions.some(a=>a.id==='correct')),'A primary title does not grant attendance correction');
}
let mixed={...school,students:[...school.students,{id:'QA-MIXED',first:'Fictional',last:'Outside year',year:8,group:'8A'}],memberships:[...school.memberships,{id:'QA-MIXED',code:'DEMO-ENG7'}]};mixed=model.schoolSetLeadership(mixed,'DEMO-T003','ylc','7',now);const mixedVM=project(mixed,'classroom',{actor:'DEMO-T003',mode:'leadership'});assert(!JSON.stringify(mixedVM).includes('QA-MIXED'));assert(!mixedVM.seating.classes.some(c=>c.code==='DEMO-ENG7'),'Partial cohort does not expose a whole-class seating plan');
let delegated=model.schoolSetDelegation(school,null,{staffId:'DEMO-T003',role:'ylc',scope:'7',start:DAY,end:DAY,grants:['attendance.correct']},now),delegationId=delegated.delegations.at(-1).id;
const opts={actor:'DEMO-T003',mode:'delegated',delegationId};assert(project(delegated,'attendance',opts).views.daily.rows.some(r=>r.actions.some(a=>a.id==='correct')));
assert(!JSON.stringify(project(delegated,'support',opts)).includes('Fictional confidential note'));
delegated=model.schoolRevokeDelegation(delegated,null,delegationId,now);assert.equal(project(delegated,'attendance',opts),null);assert.throws(()=>model.schoolCorrectAttendance(delegated,opts,lesson.key,{[roster[1]]:'Absent'},'Revoked',now));
const backup=JSON.stringify({profile:school.schoolProfile,school});assert.deepEqual(model.restoreSnapshot(backup).school.seatingPlans,school.seatingPlans);
const malformed=JSON.parse(backup);malformed.school.seatingPlans[0].order=[roster[0],roster[0]];assert.throws(()=>model.restoreSnapshot(JSON.stringify(malformed)));
const repeat=model.preparePublication(school,model.build({...model.SAMPLE,timetable:model.SAMPLE.timetable+'DEMO-ENG7,English,7,Tue,01/12/2026,P2,10:15,11:25,DEMO-T003,,DEMO-T3,Nguyen,Fictional Avery,DEMO-R1,Demo room 1\nDEMO-MAT8,Mathematics,8,Thu,03/12/2026,P1,09:00,10:10,DEMO-T004,,DEMO-T4,Inactive,Fictional Morgan,DEMO-R2,Demo room 2\n'}),school.schoolProfile);
assert.equal(repeat.classroomRecords.length,school.classroomRecords.length);assert.equal(repeat.seatingPlans.length,1);
const replacement=model.preparePublication(school,model.build(model.SAMPLE),{...school.schoolProfile,name:'Different fictional school'});assert.equal(replacement.classroomRecords.length,0);assert(replacement.archivedOperations.some(r=>r.kind==='classroomRecords'));assert(replacement.archivedOperations.some(r=>r.kind==='seatingPlans'));
assert.match(UI.csv(['Name'],[['=FORMULA()']]),/'=FORMULA/);assert.equal(UI.matching({rows:[{cells:['Ávery','Late'],date:DAY,status:'Late'}]},{query:'avery',date:DAY,status:'Late'}).length,1);
// A roll can have both an absence exception and a missing mark for a different student.
const queueSchool=fixture(),second=queueSchool.lessons.find(l=>l.date===DAY&&l.code===lesson.code&&l.period!==lesson.period);
queueSchool.attendance[second.key]={[roster[0]]:'Absent'};
const queueVM=project(queueSchool,'attendance',{}),queue=UI.attendanceExceptions(queueVM,{});
assert.deepEqual(queue.studentsToCheck.map(entries=>entries.map(e=>e.mark)),[['P','A']]);
assert.deepEqual(queue.rollsToCheck.map(r=>r.lesson.id),[second.key]);
assert.deepEqual(queue.rolls.get(second.key).entries.filter(e=>e.mark==='missing').map(e=>e.student.id),[roster[1]]);
assert(!project(queueSchool,'attendance',own).exceptionQueue,'Teachers do not have the Exceptions tab');
const officeSchool=model.schoolSetLeadership(queueSchool,'DEMO-T003','office','',now);
assert(project(officeSchool,'attendance',{actor:'DEMO-T003',mode:'leadership'}).exceptionQueue);
const scopedSchool={...mixed,attendance:queueSchool.attendance};
const scoped=UI.attendanceExceptions(project(scopedSchool,'attendance',{actor:'DEMO-T003',mode:'leadership'}),{});
assert(!scoped.rolls.get(second.key).entries.some(e=>e.student.id==='QA-MIXED'));
const record=queueVM.attendanceData.records.find(r=>r.id===second.key);
queueVM.absenceRecord.explanations=[{studentId:roster[0],lessonKey:second.key}];
assert.equal(UI.attendanceExceptions(queueVM,{}).studentsToCheck.length,0,'Explained absence does not flag a student');
record.conflicts=[roster[1]];
assert.equal(UI.attendanceExceptions(queueVM,{}).rollsToCheck.length,0,'A conflicting mark is not an empty mark');
assert.equal(UI.attendanceExceptions(queueVM,{exceptionDay:'2026-11-30'}).rolls.size,0);
console.log('PASS Phase 3 model/privacy/draft/correction/seating/task, independent role, mixed-cohort, restore/reimport, CSV and filtering checks.');

const early=model.schoolServiceProjection({...fixture(),attendance:{},attendanceReceipts:{}},'attendance',own,new Date(DAY+'T07:00:00+10:00'));assert.equal(early.views.missing.rows.length,0,'Lessons before the attendance grace window are pending, not missing');

const primaryDrafts=project(model.schoolSetLeadership(draftSchool,'DEMO-T003','principal','',now),'attendance',{actor:'DEMO-T003',mode:'leadership'});assert.equal(primaryDrafts.views.drafts,undefined,'A primary attendance-read responsibility cannot browse private drafts');

const inactive={...fixture(),staff:fixture().staff.map(p=>p.id==='DEMO-T001'?{...p,active:false}:p)};assert.throws(()=>model.schoolClassroomRecord(inactive,'DEMO-T001',lesson.key,roster[0],'Behaviour concern','Inactive identity',now));assert.throws(()=>model.schoolSaveSeating(inactive,'DEMO-T001','DEMO-ENG7',roster,4,now));
