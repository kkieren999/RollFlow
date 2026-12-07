const assert=require('node:assert/strict'),M=require('../school-sandbox.js'),UI=require('../school-workspaces.js'),{fixture,DAY,NOW}=require('./admin-dashboard.cjs');
const now=new Date(NOW),base=fixture(),raw=JSON.stringify(base),project=(m,opts)=>M.schoolWorkspaceProjection(m,opts,now);
for(const role of ['teacher','principal','deputy','hod','ylc','business','office']){
 const m=role==='teacher'?base:M.schoolSetLeadership(base,'DEMO-T001',role,role==='hod'?'English':role==='ylc'?'7':'',now),opts={actor:'DEMO-T001',mode:role==='teacher'?'teacher':'leadership'},ctx=project(m,opts);
 for(const p of ctx.people){const vm=UI.finderProjection('students',ctx),profile=vm.profile(p.id,DAY,false),text=JSON.stringify(profile);assert(!text.includes('confidential note'));assert(!text.includes('Password'));assert(profile.history);assert(!vm.tabs.includes('account'));if(ctx.profileTabs.students.includes('movements'))assert(profile.movements);if(ctx.profileTabs.students.includes('support'))assert(profile.support)}
 if(ctx.canStaff){const staff=UI.finderProjection('staff',{...ctx,people:ctx.staff});assert(staff.tabs.includes('workforce'));assert(!staff.tabs.includes('account'));assert(!JSON.stringify(staff.profile(ctx.staff[0].id,DAY,false)).includes('confidential note'))}
 assert.deepEqual(ctx.profileExtras('students','foreign',DAY,false),{});
 const state=UI.classState();assert.equal(UI.classMatches(ctx,state).length,ctx.classes.length);state.query='no-such-class';assert.equal(UI.classMatches(ctx,state).length,0);
 for(const c of ctx.classes){const sections=ctx.classSections(c);assert(!JSON.stringify(sections).includes('confidential note'));state.selected=c.code;state.tab='enrolments';const html=UI.classRender(ctx,state);assert(!html.includes('confidential note'));if(role==='business'){assert(!sections.enrolments);assert.equal(UI.classListCsv(ctx,c.code),null)}}
}
let mixed={...base,students:[...base.students,{id:'OUTSIDE-YEAR',first:'Private',last:'Outside',year:8,group:'8A'}],memberships:[...base.memberships,{id:'OUTSIDE-YEAR',code:'DEMO-ENG7'}]};mixed=M.schoolSetLeadership(mixed,'DEMO-T001','ylc','7',now);const cohort=project(mixed,{actor:'DEMO-T001',mode:'leadership'}),cls=cohort.classes.find(c=>c.code==='DEMO-ENG7');assert(!JSON.stringify(cohort.classSections(cls)).includes('OUTSIDE-YEAR'));assert(!cohort.classSections(cls).seating,'Partial roster cannot open full seating');assert(!UI.classListCsv(cohort,cls.code).includes('OUTSIDE-YEAR'));
const teacher=project(base,{actor:'DEMO-T001',mode:'teacher'}),c=teacher.classes[0];assert(teacher.classSections(c).seating);assert(UI.classListCsv(teacher,c.code).includes('DEMO-S001'));assert.equal(UI.classListCsv(teacher,'foreign'),null);
const printRoll=UI.classRollData(teacher,c.code);
assert.equal(printRoll.students.length,c.studentIds.length);
const print=UI.classRollDocument(printRoll,'styles/school-workspaces.css',now);
assert.equal((print.match(/aria-label="Marking column /g)||[]).length,12);
assert.match(print,/Number of students: 2/);
assert.equal(UI.classRollData(teacher,'foreign'),null);
assert(!JSON.stringify(UI.classRollData(cohort,cls.code)).includes('Private'));
assert.equal(UI.classRollData({...teacher,canStudents:false},c.code),null);
assert.deepEqual(UI.classRollData({...teacher,classListIds:()=>null},c.code),printRoll);
const hostile={...teacher,people:teacher.people.map(p=>({...p,name:'=HYPERLINK("bad")'}))};assert(UI.classListCsv(hostile,c.code).includes("'=HYPERLINK"));
const admin=project(base,{actor:null,mode:'admin'}),searchState=UI.classState();
const teacherId=admin.classes.find(x=>x.code===c.code).staffIds[0];
for(const query of [c.code,c.subject,admin.staff.find(p=>p.id===teacherId).name]){
 searchState.query=query;assert(UI.classMatches(admin,searchState).some(row=>row.code===c.code));
}
const preferred={...teacher,people:teacher.people.map(p=>({...p,preferred:'Fictional Preferred'}))};assert(UI.finderProjection('students',preferred).entries.every(p=>p.preferred==='Fictional Preferred'));
assert.equal(JSON.stringify(base),raw,'People review must not change source records');
console.log('PASS people completion: role-scoped profile sections, missing IDs, private-note exclusion, mixed cohorts, seating, export authority, CSV safety and resource filters.');

const services=require('../student-services.js'),staffUI=require('../staff-finder.js');
assert.deepEqual(services.matching({rows:[{cells:['Name · ID1']},{cells:['Name · ID12']}]},{query:'ID1',recordFilter:{column:0,value:'Name · ID1'}}).map(r=>r.cells[0]),['Name · ID1'],'Linked profile filtering is exact, including prefix IDs');
const staffVM=M.schoolStaffFinderProjection(base,now);assert(staffUI.matches(staffVM,{...staffUI.state(),teaching:'Allocated lessons'}).every(p=>p.teaching==='Allocated lessons'));
assert.equal(UI.restoreClassFilters('{"query":"saved","date":"invalid","selected":"foreign"}').query,'saved');assert.equal(UI.restoreClassFilters('{"room":"old"}').query,'');assert.equal(UI.restoreClassFilters('{"selected":"foreign"}').selected,'');
