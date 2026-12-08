"use strict";
(function(){
const KEY="rollflow_fictional_school_sandbox_v1";
const schoolConfig=typeof module!=="undefined"&&module.exports?require("./school-configuration.js"):window.RollFlowSchoolConfiguration;
const DEMO_PASSWORD="RollFlow-Demo-2026!";
const IMPORT_LIMITS=Object.freeze({students:2500,timetable:50000,memberships:75000,fileBytes:12000000});
const PAGE_SIZE=100;
const HEADERS={
 students:["Student Name","EQ ID","Roll Class","Year"],
 timetable:["Class_Name","Subject_Name","Subject_Level_Code","Day","Date","Period","Start_Time","End_Time","Staff_Id","Staff_MISID","Staff_Code","Staff_Last_Name","Staff_First_Name","Facility_Code","Facility_Name"],
 memberships:["EQID","Class_Name"]
};
const SAMPLE={
 students:'Student Name,EQ ID,Roll Class,Year\n"Example, Fictional Alex",DEMO-S001,DEMO-7A,7\n"Example, Fictional Casey",DEMO-S002,DEMO-7A,7\n"Example, Fictional Riley",DEMO-S003,DEMO-8A,8\n',
 timetable:HEADERS.timetable.join(",")+"\nDEMO-ENG7,English,7,Tue,01/12/2026,P1,09:00,10:10,DEMO-T001,,DEMO-T1,Example,Fictional Taylor,DEMO-R1,Demo room 1\nDEMO-MAT8,Mathematics,8,Tue,01/12/2026,P1,09:00,10:10,DEMO-T002,,DEMO-T2,Example,Fictional Jordan,DEMO-R2,Demo room 2\n",
 memberships:"EQID,Class_Name\nDEMO-S001,DEMO-ENG7\nDEMO-S002,DEMO-ENG7\nDEMO-S003,DEMO-MAT8\n"
};
function fail(message){throw new Error(message)}
// Keep the original snapshot shape for ordinary schools; compact larger lesson
// lists losslessly in a single atomic localStorage value.
const lessonFields=['date','code','period','start','end','staff','room'];
function encodeSchool(model){
 const raw=JSON.stringify(model);if(raw.length<=4000000)return raw;
 const dictionaries=lessonFields.map(()=>[]),indices=lessonFields.map(()=>new Map());
 const rows=model.lessons.map(l=>lessonFields.map((field,i)=>{const v=l[field],map=indices[i];if(!map.has(v)){map.set(v,dictionaries[i].length);dictionaries[i].push(v)}return map.get(v)}));
 const {lessons,...rest}=model;
 return JSON.stringify({...rest,version:2,compactLessons:{dictionaries,rows}});
}
function decodeSchool(raw){
 if(!raw)return null;let x=JSON.parse(raw);
 if(x?.version===2){const {compactLessons,...rest}=x;const {dictionaries,rows}=compactLessons||{};
  if(!Array.isArray(dictionaries)||dictionaries.length!==lessonFields.length||!dictionaries.every(d=>Array.isArray(d)&&d.every(v=>typeof v==='string'))||!Array.isArray(rows)||rows.length>IMPORT_LIMITS.timetable)fail('Invalid compact school snapshot.');
  const lessons=rows.map(row=>{if(!Array.isArray(row)||row.length!==lessonFields.length||row.some((v,i)=>!Number.isInteger(v)||v<0||v>=dictionaries[i].length))fail('Invalid compact lesson record.');const values=row.map((v,i)=>dictionaries[i][v]);return {key:JSON.stringify(values),...Object.fromEntries(lessonFields.map((f,i)=>[f,values[i]]))}});
  x={...rest,version:1,lessons};
 }
 if(x?.schoolConfigurations!==undefined)schoolConfig.validateHistory(x.schoolConfigurations,x.schoolProfile?.year);
 return x&&x.version===1&&['students','staff','classes','lessons','memberships'].every(k=>Array.isArray(x[k]))&&x.attendance&&typeof x.attendance==='object'&&!Array.isArray(x.attendance)?x:null;
}
function csv(text,header,limit){
 if(typeof text!=="string"||text.length>IMPORT_LIMITS.fileBytes||text.includes("\0"))fail("Invalid or oversized CSV.");
 text=text.replace(/^\uFEFF/,"");let rows=[],row=[],field="",state=0;
 function pushField(){row.push(field.trim());field="";state=0}
 function pushRow(){pushField();if(row.some(Boolean))rows.push(row);row=[];if(rows.length>limit+1)fail("Too many rows (maximum "+limit.toLocaleString("en-AU")+" data records).")}
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(state===1){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else state=2}else field+=c;continue}
  if(c==="," ){pushField();continue}
  if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;pushRow();continue}
  if(state===2)fail("Unexpected character after closing quote.");
  if(c==='"'){if(field)fail("Unexpected quote in CSV.");state=1}else field+=c;
 }
 if(state===1)fail("Unclosed quote in CSV.");
 if(field||row.length||state===2)pushRow();
 if(JSON.stringify(rows.shift())!==JSON.stringify(header)||!rows.length)fail("Expected exact CSV headings: "+header.join(","));
 if(rows.some(r=>r.length!==header.length||r.some(v=>v.length>250)))fail("Invalid column count or field length.");
 return rows;
}
function identifier(v,max=40,column="identifier",optional=false){
 const text=v.trim();
 if(!text&&optional)return "";
 if(!text||text.length>max||/[\p{Cc}\p{Cf}]/u.test(text)||/^[=+@]/.test(text))
  fail(column+": expected nonempty text of up to "+max+" characters without control characters or spreadsheet formulas.");
 return text.toUpperCase();
}
function reportRows(raw,kind,max){
 const titles={students:"SM110 student list",timetable:"ExportTimetable",memberships:"ExportStudentClass"};
 let rows;
 try{rows=csv(raw,HEADERS[kind],max)}catch(err){fail(titles[kind]+": "+err.message)}
 return rows.map((fields,i)=>[fields,i+2,titles[kind]]);
}
function rowError(report,row,err){fail(report+" — data record "+row+" (including header): "+err.message)}
function clock(v,column){const m=/^(\d{1,2}):([0-5]\d)$/.exec(v);if(!m||Number(m[1])>23)fail(column+": expected hours and minutes.");return m[1].padStart(2,"0")+":"+m[2]}
function timetableYear(v){const y=String(v).trim();if(/^(prep|preparatory|foundation|reception|p|f|k|kindergarten)$/i.test(y))return 0;const m=/^(?:year\s*)?(\d{1,2})$/i.exec(y);if(!m||Number(m[1])>12)fail("Subject_Level_Code: invalid year level.");return Number(m[1])}

function name(v){if(!v||v.length>100||/[\u0000-\u001f]/.test(v))fail("Invalid fictional name.");return v}
function dateISO(v,day){
 const m=/^(\d{2})\/(\d{2})\/(20\d{2})$/.exec(v);if(!m)fail("Use DD/MM/YYYY timetable dates.");
 const iso=m[3]+"-"+m[2]+"-"+m[1],d=new Date(iso+"T12:00:00Z");
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==iso||["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getUTCDay()]!==day||["Sun","Sat"].includes(day))fail("Invalid timetable date or weekday.");
 return iso;
}
function build(sources){
 const students=[],staff=[],classes=[],lessons=[],memberships=[];
 const sm=new Map(),tm=new Map(),cm=new Map(),pairs=new Set(),slots=new Set(),codes=new Map(),staffCodes=new Map();
 const warnings={unassignedLessons:0,incompleteStaff:0,emptyClasses:0,excludedMemberships:0,absentStudents:0,staffOverlaps:0,roomOverlaps:0};
 const excluded=[],absent=new Set();
 for(const [fields,row,report] of reportRows(sources.students,"students",IMPORT_LIMITS.students)){
  try{
   let [full,id,group,year]=fields;
   id=identifier(id,40,"EQ ID");group=identifier(group,30,"Roll Class",true);if(sm.has(id))fail("EQ ID: duplicate student ID.");
   const comma=full.indexOf(",");if(comma<1)fail("Student Name: expected Surname, Given names.");
   let y;try{y=timetableYear(year)}catch{fail("Year: expected Prep or Years 1–12.")}
   const s={id,first:name(full.slice(comma+1).trim()),last:name(full.slice(0,comma).trim()),group,year:y};sm.set(id,s);students.push(s);
  }catch(err){rowError(report,row,err)}
 }
 for(const [fields,row,report] of reportRows(sources.timetable,"timetable",IMPORT_LIMITS.timetable)){
  try{
   let [code,subject,year,day,date,period,start,end,id,unusedMISID,staffCode,last,first,room]=fields;
   code=identifier(code,30,"Class_Name");id=identifier(id,40,"Staff_Id",true);
   staffCode=identifier(staffCode,40,"Staff_Code",true);room=identifier(room,100,"Facility_Code",true);
   // Staff_MISID is never retained or used for authentication.
   const y=timetableYear(year);start=clock(start,"Start_Time");end=clock(end,"End_Time");
   if(!period||!subject||start>=end)fail("Subject_Name, Period, Start_Time or End_Time: invalid lesson fields.");
   const d=dateISO(date,day);
   if(id){
    if(first)name(first);if(last)name(last);
    if(staffCode){
     if((codes.has(staffCode)&&codes.get(staffCode)!==id)||(staffCodes.has(id)&&staffCodes.get(id)!==staffCode))fail("Staff_Id / Staff_Code: conflicting identity mapping.");
     codes.set(staffCode,id);staffCodes.set(id,staffCode);
    }
    if(tm.has(id)){const t=tm.get(id);
     if((t.first&&first&&t.first!==first)||(t.last&&last&&t.last!==last))fail("Staff_First_Name / Staff_Last_Name: conflicting names for one ID.");
     if(first&&!t.first)t.first=first;if(last&&!t.last)t.last=last;
    }else{const t={id,username:"oneschool-"+id.toLowerCase(),first,last,active:false,changed:false};tm.set(id,t)}
   }
   if(cm.has(code)){const c=cm.get(code);if(c.subject!==subject||c.year!==y)fail("Class_Name: conflicting class definitions.")}
   else{const c={code,subject,year:y};cm.set(code,c);classes.push(c)}
   const key=JSON.stringify([d,code,period,start,end,id,room]);if(slots.has(key))continue;slots.add(key);
   lessons.push({key,date:d,code,period,start,end,staff:id,room});
  }catch(err){rowError(report,row,err)}
 }
 for(const t of tm.values()){if(t.first&&t.last)staff.push({...t,...(staffCodes.has(t.id)?{staffCode:staffCodes.get(t.id)}:{})});else warnings.incompleteStaff++}
 const staffIds=new Set(staff.map(t=>t.id));
 warnings.unassignedLessons=lessons.filter(l=>!staffIds.has(l.staff)).length;
 for(const [fields,row,report] of reportRows(sources.memberships,"memberships",IMPORT_LIMITS.memberships)){
  try{
   let [id,code]=fields;
   id=identifier(id,40,"EQID");code=identifier(code,30,"Class_Name");
   if(!cm.has(code))fail("Class_Name: membership refers to a missing class. Check that the timetable and membership reports cover the same school.");
   const key=JSON.stringify([id,code]);if(pairs.has(key))continue;pairs.add(key);
   if(!sm.has(id)){excluded.push({row,id,code});absent.add(id);continue}
   memberships.push({id,code});
  }catch(err){rowError(report,row,err)}
 }
 warnings.excludedMemberships=excluded.length;warnings.absentStudents=absent.size;
 if(!memberships.length)fail("ExportStudentClass: no memberships matched the supplied student directory and timetable.");
 const overlaps=new Map();
 for(const l of lessons)for(const k of [l.staff&&l.date+"|staff|"+l.staff,l.room&&l.date+"|room|"+l.room])if(k){if(!overlaps.has(k))overlaps.set(k,[]);overlaps.get(k).push(l)}
 for(const [key,group] of overlaps){let end="";for(const l of group.sort((a,b)=>a.start.localeCompare(b.start))){if(l.start<end)warnings[key.includes("|staff|")?"staffOverlaps":"roomOverlaps"]++;end=end>l.end?end:l.end}}
 const rosterCodes=new Set(memberships.map(m=>m.code));
 warnings.emptyClasses=classes.filter(c=>!rosterCodes.has(c.code)).length;
 lessons.sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start));
 return {version:1,students,staff,classes,lessons,memberships,attendance:{},warnings,excluded};
}
function validateAcademicYear(model,year){
 if(!Number.isInteger(year)||year<2000||year>2099)fail("Academic year must be between 2000 and 2099.");
 const mismatched=model.lessons.filter(l=>Number(l.date.slice(0,4))!==year);
 if(mismatched.length)fail("Academic year "+year+" does not match "+mismatched.length.toLocaleString("en-AU")+" timetable rows. Example date: "+mismatched[0].date+". Choose the matching year or correct the export.");
 return model;
}
function schoolPeriods(model,date){
 const rows=new Map();
 for(const l of model.lessons){if(l.date!==date)continue;const key=JSON.stringify([l.period,l.start,l.end]);if(!rows.has(key))rows.set(key,{key,period:l.period,start:l.start,end:l.end})}
 return [...rows.values()].sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end)||a.period.localeCompare(b.period));
}
function schoolMovementDay(model,date,studentId,staffId=null,index=schoolIndex(model)){
 const scope=staffId===null?null:schoolStaffScope(model,staffId,index);
 if(!index.students.has(studentId)||scope&&!scope.students.has(studentId))return null;
 const periods=schoolPeriods(model,date),groups=new Map(periods.map(p=>[p.key,{...p,records:[]}]));
 const outside=[];
 for(const r of model.movements||[]){
  if(r.date!==date||r.studentId!==studentId)continue;
  const l=index.lessons.get(r.lessonKey),key=l&&JSON.stringify([l.period,l.start,l.end]);
  if(key&&groups.has(key))groups.get(key).records.push(r);else outside.push(r);
 }
 return {periods:[...groups.values()],outside};
}
function pageSlice(rows,page=0,size=PAGE_SIZE){
 const pages=Math.max(1,Math.ceil(rows.length/size)),current=Math.max(0,Math.min(pages-1,Number.isInteger(page)?page:0));
 return {rows:rows.slice(current*size,(current+1)*size),page:current,pages,total:rows.length};
}
function activate(model,ids){
 const selected=new Set(ids);if(!selected.size||[...selected].some(id=>!model.staff.some(s=>s.id===id&&!s.active)))fail("Select inactive accounts from the current directory.");
 return {...model,staff:model.staff.map(s=>selected.has(s.id)?{...s,active:true,changed:false}:s)};
}
// All connected views derive their relationships from this one published snapshot.
function schoolIndex(model){
 const students=new Map(model.students.map(s=>[s.id,s])),staff=new Map(model.staff.map(s=>[s.id,s])),classes=new Map(model.classes.map(c=>[c.code,c])),lessons=new Map(model.lessons.map(l=>[l.key,l]));
 const byClass=new Map(),byStudent=new Map(),byStaff=new Map(),byDate=new Map(),classStaff=new Map();
 const add=(map,key,value)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(value)};
 for(const m of model.memberships){if(students.has(m.id)&&classes.has(m.code)){add(byClass,m.code,students.get(m.id));add(byStudent,m.id,classes.get(m.code))}}
 for(const l of model.lessons){add(byStaff,l.staff,l);add(byDate,l.date,l);if(!classStaff.has(l.code))classStaff.set(l.code,new Set());if(staff.has(l.staff))classStaff.get(l.code).add(l.staff)}
 const rollPlansByDate=new Map(),attendanceRosters=new Map();
 const rollPlan=date=>{
  if(!model.schoolConfigurations)return null;
  if(!rollPlansByDate.has(date))rollPlansByDate.set(date,schoolConfig.planFor(model.schoolConfigurations,date));
  return rollPlansByDate.get(date);
 };
 const attendanceRoster=l=>{
  if(!l)return [];
  const roster=byClass.get(l.code)||[],plan=rollPlan(l.date);
  if(!plan?.arrangements?.length)return roster;
  if(!attendanceRosters.has(l.key))attendanceRosters.set(l.key,roster.filter(person=>schoolConfig.studentExpected(plan,l,person.id)));
  return attendanceRosters.get(l.key);
 };
 const attendanceFor=l=>{
  if(!l)return null;
  const plan=rollPlan(l.date);
  if(!plan)return {kind:"legacy"};
  if(!attendanceRoster(l).length&&!model.attendance[l.key])return null;
  return schoolConfig.descriptor(plan,l,classes.get(l.code)?.year)||(model.attendance[l.key]?{kind:"legacy"}:null);
 };
 const absenceByDay=new Map((model.absences||[]).filter(a=>!a.cancelledAt).map(a=>[JSON.stringify([a.staffId,a.date]),a]));
 const coverByLesson=new Map((model.reliefAssignments||[]).filter(a=>!a.cancelledAt).map(a=>[a.lessonKey,a]));
 const receiptByStaff=new Map();for(const [key,r] of Object.entries(model.attendanceReceipts||{})){if(model.attendance[key]&&lessons.has(key))add(receiptByStaff,r.staffId,lessons.get(key))}
 return {students,staff,classes,lessons,byClass,byStudent,byStaff,byDate,classStaff,absenceByDay,coverByLesson,receiptByStaff,attendanceFor,attendanceRoster,rollPlan};
}
// Relief is an overlay on imported lesson identity; never rewrite the timetable key.
function schoolAbsence(model,id,date,index){return index?index.absenceByDay.get(JSON.stringify([id,date])):(model.absences||[]).find(a=>a.staffId===id&&a.date===date&&!a.cancelledAt)}
function schoolCover(model,key,index){return index?index.coverByLesson.get(key):(model.reliefAssignments||[]).find(a=>a.lessonKey===key&&!a.cancelledAt)}
function schoolLessonOwner(model,lesson,index=schoolIndex(model)){
 const receipt=model.attendance[lesson.key]&&model.attendanceReceipts?.[lesson.key];
 if(receipt&&!receipt.sharedCoverage)return index.staff.has(receipt.staffId)?receipt.staffId:"";
 const cover=schoolCover(model,lesson.key,index);
 if(cover)return index.staff.get(cover.reliefId)?.active?cover.reliefId:"";
 if(model.attendance[lesson.key]&&index.staff.has(lesson.staff))return lesson.staff;
 return index.staff.get(lesson.staff)?.active&&!schoolAbsence(model,lesson.staff,lesson.date,index)?lesson.staff:"";
}
function schoolNeedsCover(model,lesson,index=schoolIndex(model)){
 return !model.attendance[lesson.key]&&(!index.staff.get(lesson.staff)?.active||!!schoolAbsence(model,lesson.staff,lesson.date,index));
}
function schoolAvailableRelief(model,key,index=schoolIndex(model)){
 const lesson=index.lessons.get(key);
 if(!lesson||!schoolNeedsCover(model,lesson,index)||schoolCover(model,key,index))return [];
 const overlaps=l=>l.date===lesson.date&&l.start<lesson.end&&lesson.start<l.end;
 const day=index.byDate.get(lesson.date)||[],busy=new Set(day.filter(l=>l.key!==key&&overlaps(l)).map(l=>schoolLessonOwner(model,l,index)).filter(Boolean));
 return model.staff.filter(s=>s.active&&s.id!==lesson.staff&&!schoolAbsence(model,s.id,lesson.date,index)&&!busy.has(s.id));
}
function schoolWorkforceDate(model,date,now){
 if(!model.lessons.some(l=>l.date===date)||date<schoolToday(now))fail("Choose today or a future imported school day.");
}
function schoolRecordAbsence(model,id,date,now=new Date()){
 schoolWorkforceDate(model,date,now);
 if(!model.staff.some(s=>s.id===id&&s.active)||schoolAbsence(model,id,date))fail("Choose an active staff member without an existing absence.");
 if((model.reliefAssignments||[]).some(a=>a.reliefId===id&&a.date===date&&!a.cancelledAt))fail("Cancel this staff member's relief assignments before recording absence.");
 const at=now.toISOString(),rows=model.absences||[];
 return {...model,absences:[...rows,{id:JSON.stringify([id,date,at,rows.length]),staffId:id,date,at,cancelledAt:null}]};
}
function schoolCancelAbsence(model,id,now=new Date()){
 const a=(model.absences||[]).find(x=>x.id===id&&!x.cancelledAt);
 if(!a)fail("Absence is not active.");
 schoolWorkforceDate(model,a.date,now);
 const affected=new Set(model.lessons.filter(l=>l.staff===a.staffId&&l.date===a.date).map(l=>l.key));
 if((model.reliefAssignments||[]).some(x=>!x.cancelledAt&&affected.has(x.lessonKey)))fail("Cancel outstanding relief assignments before restoring this staff member.");
 return {...model,absences:model.absences.map(x=>x.id===id?{...x,cancelledAt:now.toISOString()}:x)};
}
function schoolAssignRelief(model,key,reliefId,now=new Date()){
 const index=schoolIndex(model),lesson=index.lessons.get(key);
 if(!lesson)fail("Choose an imported lesson.");
 schoolWorkforceDate(model,lesson.date,now);
 if(!schoolAvailableRelief(model,key,index).some(s=>s.id===reliefId))fail("Staff member is unavailable, already allocated, or the lesson no longer needs cover.");
 const rows=model.reliefAssignments||[],at=now.toISOString();
 return {...model,reliefAssignments:[...rows,{id:JSON.stringify([key,reliefId,at,rows.length]),lessonKey:key,date:lesson.date,originalStaffId:lesson.staff,reliefId,at,cancelledAt:null}]};
}
function schoolCancelRelief(model,id,now=new Date()){
 const a=(model.reliefAssignments||[]).find(x=>x.id===id&&!x.cancelledAt);
 if(!a)fail("Relief assignment is not active.");
 schoolWorkforceDate(model,a.date,now);
 if(model.attendance[a.lessonKey]||(model.movements||[]).some(m=>m.lessonKey===a.lessonKey&&m.staffId===a.reliefId))fail("Relief assignment has attendance or movement records and must remain in history.");
 return {...model,reliefAssignments:model.reliefAssignments.map(x=>x.id===id?{...x,cancelledAt:now.toISOString()}:x)};
}
function schoolStaffScope(model,id,index=schoolIndex(model)){
 const staff=index.staff.get(id);
 if(!staff?.active||!staff.changed)return {classes:new Set(),students:new Set(),lessons:[]};
 const covered=(model.reliefAssignments||[]).filter(a=>!a.cancelledAt&&a.reliefId===id).map(a=>index.lessons.get(a.lessonKey)).filter(Boolean);
 const lessons=[...new Map([...(index.byStaff.get(id)||[]),...covered,...(index.receiptByStaff.get(id)||[])].map(l=>[l.key,l])).values()].filter(l=>schoolLessonOwner(model,l,index)===id).sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)),classes=new Set(lessons.map(l=>l.code)),students=new Set([...classes].flatMap(code=>(index.byClass.get(code)||[]).map(s=>s.id)));
 return {classes,students,lessons};
}
// Leadership is an explicit, read-only simulated role, not inferred from staff names.
const LEADERSHIP_ROLES=Object.freeze({
 principal:{label:"Principal",scope:"school",sections:["attendance","students","support","movements","workforce","timetable"]},
 deputy:{label:"Deputy Principal",scope:"school",sections:["attendance","students","support","movements","workforce","timetable"]},
 hod:{label:"Head of Department",scope:"subject",sections:["attendance","students","workforce","timetable"]},
 ylc:{label:"Year Level Coordinator",scope:"year",sections:["attendance","students","support","movements","timetable"]},
 business:{label:"Business Manager",scope:"school",sections:["workforce","timetable"]},
 office:{label:"Administration Officer",scope:"school",sections:["attendance","students","movements","workforce","timetable"]},
 "attendance-officer":{label:"Attendance Officer",scope:"school",sections:["attendance","students","movements"]}
});
// Additional role assignments are independent contexts. Never union scopes and grants.
const DELEGATED_ACTIONS=Object.freeze({
 "attendance.correct":{label:"Correct submitted attendance",roles:["principal","deputy","hod","ylc","office"]},
 "attendance.explain":{label:"Record student absence explanations",roles:["principal","deputy","hod","ylc","office","attendance-officer"]},
 "workforce.cover":{label:"Assign or cancel lesson cover",roles:["principal","deputy","hod","business","office"]},
 "workforce.absence":{label:"Record or restore full-day absences",roles:["principal","deputy","business","office"]},
 "movement.return":{label:"Return an open student movement",roles:["principal","deputy","ylc","office"]},
 "support.assign":{label:"Allocate a referral to an eligible case owner",roles:["principal","deputy"]}
});
function schoolGrantDate(value){
 const v=String(value??"");if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+"T00:00:00Z"))||new Date(v+"T00:00:00Z").toISOString().slice(0,10)!==v)fail("Choose a valid assignment date.");
 return v;
}
function schoolDelegationValid(model,a,index=schoolIndex(model)){
 if(!a||!index.staff.get(a.staffId)?.active||!Object.hasOwn(LEADERSHIP_ROLES,a.role)||!Array.isArray(a.grants))return false;
 try{schoolGrantDate(a.start);if(a.end!==""){schoolGrantDate(a.end);if(a.end<a.start)return false}}catch{return false}
 const def=LEADERSHIP_ROLES[a.role];
 return (def.scope!=="subject"||model.classes.some(c=>c.subject===a.subject))&&(def.scope!=="year"||Number.isInteger(a.year)&&model.students.some(s=>s.year===a.year))&&a.grants.every(g=>Object.hasOwn(DELEGATED_ACTIONS,g)&&DELEGATED_ACTIONS[g].roles.includes(a.role));
}
function schoolDelegations(model,id,now=new Date(),index=schoolIndex(model)){
 const today=schoolToday(now);if(!index.staff.get(id)?.changed)return [];
 return (model.delegations||[]).filter(a=>a.staffId===id&&!a.revokedAt&&a.start<=today&&(!a.end||today<=a.end)&&schoolDelegationValid(model,a,index));
}
function schoolPermissionEvent(model,event,now){
 return {...model,permissionHistory:[...(model.permissionHistory||[]),{...event,at:now.toISOString(),schoolProfile:model.schoolProfile||null}]};
}
function schoolSetDelegation(model,actor,input,now=new Date()){
 if(actor!==null)fail("Only the fictional administrator may configure delegated permissions.");
 const index=schoolIndex(model),rows=model.delegations||[],prior=input.id?rows.find(a=>a.id===input.id&&!a.revokedAt):null;
 if(input.id&&!prior)fail("Choose an existing active assignment.");
 const staffId=input.staffId,role=input.role,def=Object.hasOwn(LEADERSHIP_ROLES,role)&&LEADERSHIP_ROLES[role];
 if(!index.staff.get(staffId)?.active||!def)fail("Choose active staff and a supported role.");
 if(prior&&prior.staffId!==staffId)fail("An assignment cannot be transferred to another staff member.");
 const start=schoolGrantDate(input.start),end=input.end?schoolGrantDate(input.end):"";
 if(end&&end<start)fail("Assignment expiry cannot precede its start.");
 if(end&&end<schoolToday(now))fail("Expiry must be today or later.");
 if(!Array.isArray(input.grants)||input.grants.some(g=>!Object.hasOwn(DELEGATED_ACTIONS,g)||!DELEGATED_ACTIONS[g].roles.includes(role)))fail("A requested permission is not available for this role.");
 const grants=[...new Set(input.grants)].sort(),a={id:prior?.id||JSON.stringify([staffId,now.toISOString(),rows.length]),staffId,role,start,end,grants,revokedAt:null};
 if(def.scope==="subject")a.subject=String(input.scope??"");
 if(def.scope==="year"){if(!/^(?:0|[1-9]|1[012])$/.test(String(input.scope)))fail("Choose a valid year scope.");a.year=Number(input.scope)}
 if(!schoolDelegationValid(model,a,index))fail("Choose a valid imported scope.");
 if(rows.some(r=>r.id!==a.id&&!r.revokedAt&&r.staffId===staffId&&r.role===role&&r.subject===a.subject&&r.year===a.year&&(!r.end||r.end>=start)&&(!end||end>=r.start)))fail("An overlapping assignment already exists for this role and scope.");
 if(prior&&JSON.stringify(prior)===JSON.stringify(a))fail("No permission assignment change.");
 return schoolPermissionEvent({...model,delegations:[...rows.filter(r=>r.id!==a.id),a]},{action:prior?"Updated assignment":"Granted assignment",actor,assignmentId:a.id,before:prior,after:a},now);
}
function schoolRevokeDelegation(model,actor,id,now=new Date()){
 if(actor!==null)fail("Only the fictional administrator may revoke delegated permissions.");
 const prior=(model.delegations||[]).find(a=>a.id===id&&!a.revokedAt);if(!prior)fail("Choose an unrevoked assignment.");
 const a={...prior,revokedAt:now.toISOString()};
 return schoolPermissionEvent({...model,delegations:model.delegations.map(r=>r.id===id?a:r)},{action:"Revoked assignment",actor,assignmentId:id,before:prior,after:a},now);
}
function schoolDelegatedContext(model,actor,id,now=new Date(),index=schoolIndex(model)){
 const a=schoolDelegations(model,actor,now,index).find(x=>x.id===id);if(!a)return null;
 // Read-only projection of exactly one role. Never persist this view.
 const roleView={...model,leadership:[...(model.leadership||[]).filter(r=>r.staffId!==actor),a]};
 const scope=schoolLeadershipScope(roleView,actor,index);return scope?{assignment:a,scope,roleView}:null;
}
function schoolCanDelegate(model,actor,id,action,target,now=new Date(),index=schoolIndex(model)){
 return schoolContextAllows(model,schoolDelegatedContext(model,actor,id,now,index),action,target,index);
}
function schoolContextAllows(model,ctx,action,target,index){
 if(!ctx||!ctx.assignment.grants.includes(action))return false;
 const scope=ctx.scope;
 if(action==="attendance.correct"||action==="workforce.cover")return scope.lessonKeys.has(target)&&index.lessons.has(target);
 if(action==="workforce.absence")return LEADERSHIP_ROLES[ctx.assignment.role].scope==="school"&&index.staff.has(target);
 if(action==="movement.return"){const r=(model.movements||[]).find(x=>x.id===target&&!x.returnedAt);return !!r&&scope.students.has(r.studentId)}
 if(action==="support.assign"){const r=(model.support||[]).find(x=>x.id===target);return !!r&&!!schoolCaseState(r)&&schoolCaseState(r)!=="Resolved"&&scope.students.has(r.studentId)}
 return false;
}
function schoolDelegatedAction(model,actor,id,action,fields={},now=new Date()){
 const index=schoolIndex(model),target=fields.target,permission=({"cover.assign":"workforce.cover","cover.cancel":"workforce.cover","absence.record":"workforce.absence","absence.restore":"workforce.absence"})[action]||action;
 const cover=action==="cover.cancel"?(model.reliefAssignments||[]).find(r=>r.id===target&&!r.cancelledAt):null;
 const absence=action==="absence.restore"?(model.absences||[]).find(r=>r.id===target&&!r.cancelledAt):null;
 const scopeTarget=action==="cover.cancel"?cover?.lessonKey:action==="absence.restore"?absence?.staffId:target;
 if(!schoolCanDelegate(model,actor,id,permission,scopeTarget,now,index))fail("This delegated action is not permitted in the selected role or scope.");
 let next;
 if(action==="attendance.correct"){
  const l=index.lessons.get(target),prior=model.attendance[target],ctx=schoolDelegatedContext(model,actor,id,now,index);
  if(!prior||!canMarkLesson(l,schoolToday(now)))fail("Only submitted rolls can be corrected.");
  const allowed=ctx.scope.rosters.get(l.code)||new Set(),patch=fields.marks;
  if(!patch||typeof patch!=="object"||!Object.keys(patch).length||Object.keys(patch).some(sid=>!allowed.has(sid)||!Object.hasOwn(prior,sid)||!["Present","Absent","Late"].includes(patch[sid])))fail("Correct only students within your selected scope.");
  const reason=caseText(fields.reason,"Correction reason"),marks={...prior,...patch};
  if(Object.keys(patch).every(sid=>prior[sid]===marks[sid]))fail("No attendance changes to correct.");
  next={...model,attendance:{...model.attendance,[target]:marks},attendanceCorrections:[...(model.attendanceCorrections||[]),{lessonKey:target,schoolProfile:model.schoolProfile||null,staffId:actor,delegationId:id,at:now.toISOString(),reason,before:{...prior},after:marks}]};
 }else if(action==="cover.assign")next=schoolAssignRelief(model,target,fields.reliefId,now);
 else if(action==="cover.cancel")next=schoolCancelRelief(model,target,now);
 else if(action==="absence.record")next=schoolRecordAbsence(model,target,fields.date,now);
 else if(action==="absence.restore")next=schoolCancelAbsence(model,target,now);
 else if(action==="movement.return")next=schoolReturnMovement(model,null,target,now);
 else if(action==="support.assign"){
  next=schoolUpdateCase(model,null,target,"Assign",{ownerId:fields.ownerId,due:fields.due},now,"admin");
  next={...next,support:next.support.map(r=>r.id===target?{...r,history:r.history.map((h,i)=>i===r.history.length-1?{...h,actor,delegationId:id}:h)}:r)};
 }else fail("Unsupported delegated action.");
 return schoolPermissionEvent(next,{action,actor,assignmentId:id,target},now);
}
function schoolLeadershipAssignment(model,id,index=schoolIndex(model)){
 const staff=index.staff.get(id),a=(model.leadership||[]).find(r=>r.staffId===id);
 if(!staff?.active||!a||!Object.hasOwn(LEADERSHIP_ROLES,a.role))return null;
 const def=LEADERSHIP_ROLES[a.role];
 if(def.scope==="subject"&&!model.classes.some(c=>c.subject===a.subject))return null;
 if(def.scope==="year"&&(!Number.isInteger(a.year)||!model.students.some(s=>s.year===a.year)))return null;
 return a;
}
function schoolSetLeadership(model,id,role,scope="",now=new Date()){
 const index=schoolIndex(model),staff=index.staff.get(id);
 if(!staff?.active)fail("Choose an active imported staff account.");
 if(role!=="teacher"&&!Object.hasOwn(LEADERSHIP_ROLES,role))fail("Choose a supported leadership role.");
 let assignment=null;
 if(role!=="teacher"){
  const def=LEADERSHIP_ROLES[role];assignment={staffId:id,role};
  if(def.scope==="subject"){if(!model.classes.some(c=>c.subject===scope))fail("Choose an imported subject for this department.");assignment.subject=scope}
  if(def.scope==="year"){const value=String(scope);const year=Number(value);if(!/^(?:0|[1-9]|1[012])$/.test(value)||!model.students.some(s=>s.year===year))fail("Choose an imported student year level.");assignment.year=year}
 }
 const prior=(model.leadership||[]).find(a=>a.staffId===id)||null;
 if(JSON.stringify(prior)===JSON.stringify(assignment))fail("No leadership assignment change.");
 const next={...model,leadership:[...(model.leadership||[]).filter(a=>a.staffId!==id),...(assignment?[assignment]:[])],leadershipHistory:[...(model.leadershipHistory||[]),{staffId:id,at:now.toISOString(),before:prior,after:assignment,schoolProfile:model.schoolProfile||null}]};
 // Revocation or a changed cohort must not leave an active case assigned to an ineligible leader.
 next.support=(model.support||[]).map(r=>r.ownerId===id&&schoolCaseState(r)&&schoolCaseState(r)!=="Resolved"&&!schoolCaseManager(next,id,r.studentId)?{...r,ownerId:null,caseStatus:schoolCaseState(r)==="Escalated"?"Escalated":"Referred",history:[...(r.history||[]),{action:"Owner released on role change",actor:null,previousOwnerId:id,at:now.toISOString()}]}:r);
 return next;
}
function schoolLeadershipScope(model,id,index=schoolIndex(model)){
 const staff=index.staff.get(id),assignment=schoolLeadershipAssignment(model,id,index);
 if(!staff?.changed||!assignment)return null;
 const def=LEADERSHIP_ROLES[assignment.role],sections=new Set(def.sections);
 const students=new Set(),classes=new Set(),staffIds=new Set(),lessonKeys=new Set(),rosters=new Map();
 if(def.scope==="subject"){
  for(const c of model.classes)if(c.subject===assignment.subject)classes.add(c.code);
  for(const code of classes)for(const p of index.byClass.get(code)||[])students.add(p.id);
 }else if(def.scope==="year"){
  for(const p of model.students)if(p.year===assignment.year)students.add(p.id);
  for(const id of students)for(const c of index.byStudent.get(id)||[])classes.add(c.code);
 }else{
  if(sections.has("students"))for(const p of model.students)students.add(p.id);
  for(const c of model.classes)classes.add(c.code);
 }
 for(const l of model.lessons)if(classes.has(l.code)){
  lessonKeys.add(l.key);
  if(index.staff.has(l.staff))staffIds.add(l.staff);
  const owner=schoolLessonOwner(model,l,index);if(index.staff.has(owner))staffIds.add(owner);
 }
 if(def.scope==="school")for(const p of model.staff)staffIds.add(p.id);
 for(const code of classes)rosters.set(code,new Set((index.byClass.get(code)||[]).filter(s=>students.has(s.id)).map(s=>s.id)));
 return {assignment,sections,students,classes,staffIds,lessonKeys,rosters};
}
function schoolLeadershipSnapshot(model,id,date=schoolToday(),index=schoolIndex(model),today=schoolToday()){
 const scope=schoolLeadershipScope(model,id,index);if(!scope)return null;
 const has=s=>scope.sections.has(s),day=(index.byDate.get(date)||[]).filter(l=>scope.lessonKeys.has(l.key));
 const students=has("students")?model.students.filter(p=>scope.students.has(p.id)).map(p=>({id:p.id,first:p.first,last:p.last,year:p.year,group:p.group})):[];
 const timetable=has("timetable")?day.map(l=>({key:l.key,code:l.code,period:l.period,start:l.start,end:l.end,room:l.room,staffId:schoolLessonOwner(model,l,index),originalStaffId:l.staff})):[];
 const attendance=[],studentTotals=new Map();
 if(has("attendance"))for(const l of day){
  if(!index.attendanceFor(l))continue;
  const roster=scope.rosters.get(l.code)||new Set(),marks=model.attendance[l.key],counts={Present:0,Absent:0,Late:0,total:0};
  if(marks)for(const [sid,mark] of Object.entries(marks)){
   if(!roster.has(sid)||!["Present","Absent","Late"].includes(mark))continue;
   counts[mark]++;counts.total++;
   if(!studentTotals.has(sid))studentTotals.set(sid,{Present:0,Absent:0,Late:0,total:0});
   const c=studentTotals.get(sid);c[mark]++;c.total++;
  }
  attendance.push({key:l.key,code:l.code,period:schoolRollLabel(index,l),status:marks?"Submitted":date>today?"Future":"Not submitted",...counts});
 }
 const support=has("support")?(model.support||[]).filter(r=>scope.students.has(r.studentId)).map(r=>({studentId:r.studentId,kind:r.kind,status:r.status,at:r.at,caseStatus:schoolCaseState(r),priority:r.priority||null,due:r.due||""})):[];
 const movements=has("movements")?(model.movements||[]).filter(r=>r.date===date&&scope.students.has(r.studentId)).map(r=>({studentId:r.studentId,destination:r.destination,departedAt:r.departedAt,returnedAt:r.returnedAt})):[];
 const workforce=has("workforce")?day.map(l=>({key:l.key,code:l.code,period:l.period,originalStaffId:l.staff,staffId:schoolLessonOwner(model,l,index),status:schoolCover(model,l.key,index)?"Covered":schoolNeedsCover(model,l,index)?"Cover required":"Allocated"})):[];
 const absences=has("workforce")?(model.absences||[]).filter(a=>a.date===date&&!a.cancelledAt&&scope.staffIds.has(a.staffId)).map(a=>({staffId:a.staffId,date:a.date})):[];
 return {role:scope.assignment.role,scope:scope.assignment,sections:[...scope.sections],date,students,timetable,attendance,studentTotals:[...studentTotals].map(([studentId,c])=>({studentId,...c})),support,movements,workforce,absences};
}
function schoolAttendanceSummary(model,index=schoolIndex(model),date=""){
 const rows=[],students=new Map(),classes=new Map(),rosterSets=new Map();
 const count=()=>({Present:0,Absent:0,Late:0,total:0});
 for(const [key,marks] of Object.entries(model.attendance||{})){
  const lesson=index.lessons.get(key);if(!lesson||date&&lesson.date!==date)continue;
  if(!rosterSets.has(lesson.code))rosterSets.set(lesson.code,new Set((index.byClass.get(lesson.code)||[]).map(s=>s.id)));
  const ids=rosterSets.get(lesson.code),counts=count();
  for(const [id,mark] of Object.entries(marks)){if(!ids.has(id)||!["Present","Absent","Late"].includes(mark))continue;
   if(!students.has(id))students.set(id,count());if(!classes.has(lesson.code))classes.set(lesson.code,count());
   for(const c of [counts,students.get(id),classes.get(lesson.code)]){c[mark]++;c.total++}
  }
  rows.push({lesson,...counts});
 }
 return {rows,students,classes};
}
const DEFAULT_DESTINATIONS=["Toilet","Student services","School office","Library"];
function schoolDestinations(model){return Array.isArray(model.destinations)&&model.destinations.length?model.destinations:DEFAULT_DESTINATIONS}
function schoolChangeDestination(model,action,value){
 const name=String(value||"").trim().replace(/\s+/g," "),current=schoolDestinations(model),match=current.find(d=>d.toLowerCase()===name.toLowerCase());
 if(action==="add"){if(name.length<2||name.length>50||/[<>\x00-\x1f]/.test(name)||match||current.length>=30)fail("Enter a unique destination of 2–50 characters (maximum 30).");return {...model,destinations:[...current,name]}}
 if(action==="remove"&&match&&current.length>1)return {...model,destinations:current.filter(d=>d!==match)};
 fail("At least one destination must remain.");
}
function schoolIssueMovement(model,staffId,key,studentId,destination,now=new Date()){
 const index=schoolIndex(model),scope=schoolStaffScope(model,staffId,index),lesson=index.lessons.get(key),date=schoolToday(now);
 if(!lesson||schoolLessonOwner(model,lesson,index)!==staffId||!scope.classes.has(lesson.code)||lesson.date!==date||!(index.byClass.get(lesson.code)||[]).some(s=>s.id===studentId))fail("Select a student from your allocated lesson today.");
 if(!schoolDestinations(model).includes(destination))fail("Choose an available destination.");
 const movements=model.movements||[];
 if(movements.some(m=>m.studentId===studentId&&!m.returnedAt))fail("This student already has an open pass.");
 const departedAt=now.toISOString();
 return {...model,movements:[...movements,{id:JSON.stringify([staffId,key,studentId,departedAt]),studentId,staffId,lessonKey:key,code:lesson.code,period:lesson.period,date,destination,departedAt,returnedAt:null}]};
}
function schoolReturnMovement(model,staffId,id,now=new Date()){
 const row=(model.movements||[]).find(m=>m.id===id);
 if(!row||row.returnedAt||staffId!==null&&(row.staffId!==staffId||!schoolStaffScope(model,staffId).students.has(row.studentId)))fail("This pass cannot be returned by this identity.");
 if(now.toISOString()<row.departedAt)fail("Return time cannot precede departure.");
 return {...model,movements:model.movements.map(m=>m.id===id?{...m,returnedAt:now.toISOString()}:m)};
}
// Cases extend the existing support records; legacy observations retain their original identity.
const CASE_PRIORITIES=["Routine","Priority","Urgent"];
function schoolCaseManager(model,id,studentId,index=schoolIndex(model)){
 if(id===null)return index.students.has(studentId);
 const scope=schoolLeadershipScope(model,id,index);
 return !!scope&&scope.sections.has("support")&&scope.students.has(studentId);
}
function schoolCaseCandidates(model,studentId,index=schoolIndex(model)){
 return model.staff.filter(s=>schoolCaseManager(model,s.id,studentId,index));
}
function caseText(value,label,max=500){
 const v=String(value??"").trim();if(!v||v.length>max)fail(label+" must contain 1–"+max+" characters.");return v;
}
function caseDeadline(value,now){
 const v=String(value??"");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+"T00:00:00Z"))||new Date(v+"T00:00:00Z").toISOString().slice(0,10)!==v||v<schoolToday(now))fail("Choose a valid follow-up date on or after today.");
 return v;
}
// Operational alerts are derived from current records, never a duplicate source of truth.
const ALERT_RULES=Object.freeze({rollMinutes:{label:"Attendance grace (minutes after lesson start)",min:0,max:180,default:15},coverMinutes:{label:"Uncovered lesson warning (minutes before start)",min:0,max:1440,default:60},movementMinutes:{label:"Open movement warning (minutes)",min:1,max:240,default:15},referralHours:{label:"Unassigned referral warning (hours)",min:0,max:168,default:24},lookbackDays:{label:"Attendance and cover lookback (calendar days)",min:0,max:30,default:7}});
function schoolAlertSettings(model){
 return Object.fromEntries(Object.entries(ALERT_RULES).map(([k,r])=>{const v=model.alertSettings?.[k];return [k,Number.isInteger(v)&&v>=r.min&&v<=r.max?v:r.default]}));
}
function schoolSetAlertSettings(model,actor,values){
 if(actor!==null)fail("Only the fictional administrator can configure alert thresholds.");
 const next={};
 for(const [k,r] of Object.entries(ALERT_RULES)){
  const v=values[k],n=Number(v);
  if(v===null||v===undefined||String(v).trim()===""||!Number.isInteger(n)||n<r.min||n>r.max)fail(r.label+" must be between "+r.min+" and "+r.max+".");
  next[k]=n;
 }
 return {...model,alertSettings:next};
}
function schoolOperationalAlerts(model,actor=null,mode=actor===null?"admin":"teacher",now=new Date(),index=schoolIndex(model)){
 const today=schoolToday(now),settings=schoolAlertSettings(model),stamp=now.getTime(),earliest=new Date(Date.parse(today+"T00:00:00Z")-settings.lookbackDays*86400000).toISOString().slice(0,10);
 const admin=actor===null&&mode==="admin",teacher=!admin&&mode==="teacher"&&actor!==null?schoolStaffScope(model,actor,index):null,leader=!admin&&mode==="leadership"&&actor!==null?schoolLeadershipScope(model,actor,index):null;
 if(!admin&&!teacher&&!leader)return [];
 const has=section=>admin||!!leader?.sections.has(section);
 const lessons=teacher?new Set(teacher.lessons.map(l=>l.key)):leader?.lessonKeys;
 const context=leader?leader.assignment:null;
 const lastCover=new Map((model.reliefAssignments||[]).map(r=>[r.lessonKey,r]));
 const rows=[],add=(type,sourceId,signature,severity,title,detail,section)=>rows.push({id:JSON.stringify([type,sourceId]),signature:JSON.stringify([context,...signature]),type,severity,title,detail,section});
 const name=id=>{const p=index.students.get(id);return p?p.first+" "+p.last:id};
 for(const [date,day] of index.byDate){
  if(date<earliest||date>schoolToday(new Date(stamp+settings.coverMinutes*60000)))continue;
  for(const l of day){
   if(!admin&&!lessons?.has(l.key))continue;
   const start=Date.parse(l.date+"T"+l.start+":00+10:00");
   if(!Number.isFinite(start))continue;
   const owner=schoolLessonOwner(model,l,index);
   const roll=index.attendanceFor(l);
   if(roll&&(has("attendance")||teacher)&&!model.attendance[l.key]&&(owner||admin&&roll.kind!=="legacy"&&index.byClass.get(l.code)?.length)&&stamp>=schoolRollDue(model,l,roll))
    add("attendance",l.key,[owner,roll.minutes??settings.rollMinutes, ...(roll.label?[roll.label]:[])],"Warning","Outstanding attendance roll",l.date+" · "+schoolRollLabel(index,l)+" · "+l.code,"attendance");
   if(has("workforce")&&schoolNeedsCover(model,l,index)&&!schoolCover(model,l.key,index)&&stamp>=start-settings.coverMinutes*60000)
    add("workforce",l.key,[l.staff,schoolAbsence(model,l.staff,l.date,index)?.id||null,lastCover.get(l.key)?.id||null,settings.coverMinutes],"Urgent","Lesson requires cover",l.date+" · "+l.period+" · "+l.code,"workforce");
  }
 }
 if(has("movements")||teacher)for(const m of model.movements||[]){
  if(m.returnedAt||!index.students.has(m.studentId)||!admin&&!(teacher?m.staffId===actor&&teacher.students.has(m.studentId):leader.students.has(m.studentId)))continue;
  const departed=Date.parse(m.departedAt);
  if(Number.isFinite(departed)&&stamp>=departed+settings.movementMinutes*60000)add("movement",m.id,[m.departedAt,settings.movementMinutes],"Warning","Student movement overdue",name(m.studentId)+" · "+m.destination+" · "+m.date,"movements");
 }
 if(has("support")||teacher){
  const caseById=new Map((model.support||[]).map(r=>[r.id,r]));
  for(const c of schoolCaseProjection(model,actor,mode,index)){
   if(!c.caseStatus||c.caseStatus==="Resolved")continue;
   const detail=name(c.studentId)+" · "+c.caseStatus;
   const raw=caseById.get(c.id),lastOwnerChange=(raw?.history||[]).filter(h=>h.action==="Assign"||h.action.startsWith("Owner released")).at(-1);
   if(c.priority==="Urgent"||c.caseStatus==="Escalated")add("case-urgent",c.id,[c.priority,c.caseStatus,c.ownerId],"Urgent","Urgent student support case",detail,"support");
   if(c.due&&c.due<today)add("case-overdue",c.id,[c.due,c.ownerId],"Warning","Overdue support follow-up",detail+" · Due "+c.due,"support");
   if(!c.ownerId&&Number.isFinite(Date.parse(c.at))&&stamp>=Date.parse(c.at)+settings.referralHours*3600000)add("case-unassigned",c.id,[c.at,lastOwnerChange?.at||null,lastOwnerChange?.action||null,settings.referralHours],"Warning","Unassigned referral",detail,"support");
  }
 }
 const acks=new Map((model.alertAcknowledgements||[]).filter(a=>a.actor===actor&&a.mode===mode).map(a=>[a.id,a]));
 return rows.map(r=>{const a=acks.get(r.id);return {...r,acknowledgedAt:a?.signature===r.signature?a.at:null}}).sort((a,b)=>(a.severity==="Urgent"?0:1)-(b.severity==="Urgent"?0:1)||Number(!!a.acknowledgedAt)-Number(!!b.acknowledgedAt)||a.id.localeCompare(b.id));
}
function schoolAcknowledgeAlert(model,actor,mode,id,signature,now=new Date()){
 const r=schoolOperationalAlerts(model,actor,mode,now).find(a=>a.id===id&&a.signature===signature);
 if(!r)fail("Alert is no longer active or is outside your workspace scope.");
 if(r.acknowledgedAt)fail("Alert is already acknowledged in this workspace.");
 const entry={actor,mode,id,signature,at:now.toISOString()};
 // Keep only the latest acknowledgement for each actor/workspace/condition.
 return {...model,alertAcknowledgements:[...(model.alertAcknowledgements||[]).filter(a=>!(a.actor===actor&&a.mode===mode&&a.id===id)),entry]};
}
function schoolCaseState(r){
 return r.kind==="Referral"?(r.caseStatus||(r.status==="Complete"?"Resolved":"Referred")):null;
}
function schoolCaseProjection(model,actor,mode=actor===null?"admin":"teacher",index=schoolIndex(model)){
 if((actor===null)!==(mode==="admin"))return [];
 const teacherScope=mode==="teacher"&&actor!==null?schoolStaffScope(model,actor,index):null;
 const leadership=mode==="leadership"&&actor!==null?schoolLeadershipScope(model,actor,index):null;
 return (model.support||[]).filter(r=>index.students.has(r.studentId)&&(actor===null||mode==="teacher"&&teacherScope?.students.has(r.studentId)&&r.staffId===actor||mode==="leadership"&&leadership?.sections.has("support")&&leadership.students.has(r.studentId))).map(r=>{
  const state=schoolCaseState(r),manager=actor===null||mode==="leadership"&&schoolCaseManager(model,actor,r.studentId,index),owner=manager&&r.ownerId===actor&&actor!==null;
  const mayRead=actor===null||mode==="teacher"||owner;
  const active=state&&state!=="Resolved",validOwner=r.ownerId&&schoolCaseManager(model,r.ownerId,r.studentId,index);
  const canWork=!!active&&!!validOwner&&(actor===null||owner);
  const canAssign=!!active&&(actor===null||manager&&["principal","deputy"].includes(leadership?.assignment.role));
  const summary={id:r.id,studentId:r.studentId,kind:r.kind,status:r.status,at:r.at,caseStatus:state,priority:state?r.priority||"Routine":null,ownerId:validOwner?r.ownerId:null,due:r.due||"",canAssign,canWork,canEscalate:!!active&&(canWork||mode==="teacher"&&r.staffId===actor),canComplete:!state&&r.status==="Open"&&(actor===null||mode==="teacher")};
  if(mayRead){summary.note=r.note;summary.history=actor===null||owner?(r.history||[]):[]}
  return summary;
 });
}
function schoolOpenReferral(model,staffId,studentId,note,priority,due,now=new Date()){
 if(!CASE_PRIORITIES.includes(priority))fail("Choose a referral priority.");
 const deadline=caseDeadline(due,now),next=schoolAddSupport(model,staffId,studentId,"Referral",note,now);
 const r=next.support.at(-1);
 return {...next,support:[...next.support.slice(0,-1),{...r,caseStatus:"Referred",priority,due:deadline,ownerId:null,history:[{action:"Referred",actor:staffId,at:now.toISOString()}]}]};
}
function schoolUpdateCase(model,actor,id,action,fields={},now=new Date(),mode=actor===null?"admin":"leadership"){
 const r=(model.support||[]).find(x=>x.id===id),state=r&&schoolCaseState(r);
 if(!r||!state||state==="Resolved")fail("Choose an unresolved referral.");
 const access=schoolCaseProjection(model,actor,mode).find(x=>x.id===id);
 if(!access)fail("This case is outside your support scope.");
 let change={},event={action,actor,at:now.toISOString()};
 if(action==="Assign"){
  if(!access.canAssign)fail("Case assignment is not permitted for this identity.");
  if(!fields.ownerId||!schoolCaseManager(model,fields.ownerId,r.studentId))fail("Choose an eligible scoped leadership owner.");
  change={ownerId:fields.ownerId,caseStatus:state==="Escalated"?"Escalated":"Assigned",due:caseDeadline(fields.due||r.due,now)};
  event={...event,ownerId:change.ownerId,due:change.due,previousOwnerId:r.ownerId||null};
 }else if(action==="Intervention"){
  if(!access.canWork||!r.ownerId)fail("Assign an owner before recording an intervention.");
  change={caseStatus:state==="Escalated"?"Escalated":"In progress"};event.note=caseText(fields.note,"Intervention");
 }else if(action==="Escalate"){
  if(!access.canEscalate)fail("Escalation is not permitted for this identity.");
  if(state==="Escalated")fail("This case is already escalated.");
  change={caseStatus:"Escalated",priority:"Urgent"};event.note=caseText(fields.note,"Escalation reason");
 }else if(action==="Resolve"){
  if(!access.canWork||!r.ownerId)fail("Only the assigned owner or administrator can resolve an owned case.");
  if(!(r.history||[]).some(h=>h.action==="Intervention"))fail("Record an intervention before resolving this case.");
  change={caseStatus:"Resolved",status:"Complete",resolvedAt:now.toISOString()};event.note=caseText(fields.note,"Resolution outcome");
 }else if(action==="Follow-up"){
  if(!access.canWork||!r.ownerId)fail("Assign an owner before scheduling a follow-up.");
  change={due:caseDeadline(fields.due,now)};event.due=change.due;event.note=caseText(fields.note,"Follow-up plan");
 }else fail("Unsupported case action.");
 return {...model,support:model.support.map(x=>x.id===id?{...x,...change,history:[...(x.history||[]),event]}:x)};
}
function schoolAddSupport(model,staffId,studentId,kind,note,now=new Date()){
 if(!schoolStaffScope(model,staffId).students.has(studentId))fail("Select an assigned fictional student.");
 note=String(note||"").trim();
 if(!["Observation","Follow-up","Referral"].includes(kind)||!note||note.length>500)fail("Choose a support type and enter a fictional note (1–500 characters).");
 const records=model.support||[],at=now.toISOString(),id=JSON.stringify([staffId,studentId,at,records.length]);
 return {...model,support:[...records,{id,studentId,staffId,kind,note,at,status:"Open"}]};
}
function schoolCompleteSupport(model,staffId,id){
 const record=(model.support||[]).find(r=>r.id===id);
 if(!record||record.kind==="Referral"||record.status!=="Open"||staffId!==null&&(record.staffId!==staffId||!schoolStaffScope(model,staffId).students.has(record.studentId)))fail("This record cannot be completed by this identity.");
 return {...model,support:model.support.map(r=>r.id===id?{...r,status:"Complete"}:r)};
}
function roster(model,staffId,key){
 const index=schoolIndex(model),l=index.lessons.get(key);
 if(!index.attendanceFor(l)||!index.staff.get(staffId)?.active||schoolLessonOwner(model,l,index)!==staffId)return null;
 return index.attendanceRoster(l);
}
// Attendance belongs to a dated lesson, not just a class. Never discard old rolls on reimport.
function schoolToday(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Brisbane",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const part=k=>parts.find(p=>p.type===k).value;
 return part("year")+"-"+part("month")+"-"+part("day");
}
function canMarkLesson(lesson,today=schoolToday()){return !!lesson&&lesson.date<=today}
function schoolRollDue(model,lesson,roll){
 return Date.parse(lesson.date+'T'+lesson.start+':00+10:00')+(roll.minutes??schoolAlertSettings(model).rollMinutes)*60000;
}
function schoolRollLabel(index,lesson){return index.attendanceFor(lesson)?.label||lesson.period}
function schoolRollAction(roll,status){
 if(status==='Draft')return 'Continue unfinished roll';
 if(status==='Submitted')return 'View submitted roll';
 return roll?.kind==='verification'?'Verify attendance evidence':'Take attendance';
}
function schoolSaveAttendance(model,staffId,key,marks,reason="",now=new Date(),{dailyCoverage=false}={}){
 const index=schoolIndex(model),lesson=index.lessons.get(key),scope=schoolStaffScope(model,staffId,index);
 const assigned=lesson&&schoolLessonOwner(model,lesson,index)===staffId&&scope.classes.has(lesson.code);
 const sharedCoverage=dailyCoverage&&index.attendanceFor(lesson)?.kind==="legacy"&&!assigned&&!model.attendance[key]&&index.staff.get(staffId)?.active&&index.staff.get(staffId)?.changed;
 if(!index.attendanceFor(lesson)||(!assigned&&!sharedCoverage)||!canMarkLesson(lesson,schoolToday(now)))fail("Attendance is unavailable for this lesson.");
 const students=index.attendanceRoster(lesson),ids=students.map(s=>s.id);
 if(!ids.length||Object.keys(marks).length!==ids.length||ids.some(id=>!["Present","Absent","Late"].includes(marks[id])))fail("Mark each fictional student before saving.");
 const prior=model.attendance[key],corrections=[...(model.attendanceCorrections||[])];
 if(prior){
  reason=String(reason||"").trim();
  if(!reason||reason.length>500)fail("Enter a correction reason (1–500 characters) for a submitted roll.");
  if(ids.every(id=>prior[id]===marks[id]))fail("No attendance changes to correct.");
  corrections.push({lessonKey:key,schoolProfile:model.schoolProfile||null,staffId,at:now.toISOString(),reason,before:{...prior},after:{...marks}});
 }
 return {...model,attendance:{...model.attendance,[key]:{...marks}},...(model.attendanceDrafts?{attendanceDrafts:model.attendanceDrafts.filter(r=>r.lessonKey!==key)}:{}),attendanceReceipts:prior?(model.attendanceReceipts||{}):{...model.attendanceReceipts,[key]:{staffId,at:now.toISOString(),relief:staffId!==lesson.staff&&!sharedCoverage,...(sharedCoverage?{sharedCoverage:true}:{})}},attendanceCorrections:corrections};
}
function preparePublication(previous,draft,profile,configuration){
 validateAcademicYear(draft,profile.year);
 const {excluded,...reviewed}=draft;
 const next={...reviewed,schoolProfile:{...profile},attendance:{},archivedAttendance:[...(previous?.archivedAttendance||[])],movements:[],support:[],destinations:[...DEFAULT_DESTINATIONS],archivedOperations:[...(previous?.archivedOperations||[])],attendanceCorrections:[...(previous?.attendanceCorrections||[])],attendanceReceipts:{},absences:[],reliefAssignments:[],leadership:[],leadershipHistory:[...(previous?.leadershipHistory||[])],alertSettings:schoolAlertSettings({}),alertAcknowledgements:[],delegations:[],permissionHistory:[...(previous?.permissionHistory||[])]};
 if(configuration!==undefined){
  schoolConfig.validateHistory(configuration,profile.year);
  configuration.forEach((plan,i)=>schoolConfig.validateSchedule(plan,next,configuration[i+1]?.startsOn));
  next.schoolConfigurations=configuration;
 }
 next.notices=[];
 if(!previous)return schoolRecordPublication(next,previous);
 const oldProfile=previous.schoolProfile;
 const sameSchool=!!oldProfile&&oldProfile.year===profile.year&&String(oldProfile.name).trim().toLowerCase()===String(profile.name).trim().toLowerCase();
 const oldLessons=new Map(previous.lessons.map(l=>[l.key,l])),newLessons=new Map(next.lessons.map(l=>[l.key,l]));
 for(const n of schoolServiceArray(previous,'notices')){const same= sameSchool&&[...n.audience,...n.acknowledgements.map(a=>a.actor)].every(id=>{const a=previous.staff.find(p=>p.id===id),b=next.staff.find(p=>p.id===id);return a&&b&&a.first===b.first&&a.last===b.last});if(same)next.notices.push(n);else next.archivedOperations.push({kind:'notice',schoolProfile:oldProfile||null,record:n})}
 const index=schoolIndex(next),oldIndex=schoolIndex(previous);
 const sameIdentity=(a,b)=>!!a&&!!b&&a.first===b.first&&a.last===b.last;
 const sameStudent=id=>sameIdentity(index.students.get(id),oldIndex.students.get(id));
 const sameStaff=id=>sameIdentity(index.staff.get(id),oldIndex.staff.get(id));
 if(sameSchool){
  if(configuration===undefined&&previous.schoolConfigurations)next.schoolConfigurations=previous.schoolConfigurations;
  const accent=schoolBrand.schoolAccent(previous.schoolAccent);if(accent)next.schoolAccent=accent;
  next.destinations=[...schoolDestinations(previous)];
  next.alertSettings=schoolAlertSettings(previous);
  next.staff=next.staff.map(s=>{const old=oldIndex.staff.get(s.id);return old&&old.first===s.first&&old.last===s.last?{...s,active:old.active,changed:old.changed}:s});
 }
 if(previous.supportInbox){
  const inbox=schoolServicesUI.supportData(previous.supportInbox);
  if(sameSchool)next.supportInbox={types:inbox.types.map(t=>({...t,recipients:t.recipients.filter(sameStaff)})),requests:[]};
  for(const record of inbox.requests){
   if(sameSchool&&sameStudent(record.student)&&sameStaff(record.createdBy))
    next.supportInbox.requests.push({...record,recipients:record.recipients.filter(sameStaff)});
   else next.archivedOperations.push({kind:'support-request',schoolProfile:oldProfile||null,record});
  }
 }
 // Preserve only compatible additional role assignments; retain history even when archived.
 const updatedIndex={...index,staff:new Map(next.staff.map(s=>[s.id,s]))};
 if(previous.attendanceMovements){
  next.attendanceMovements=[];
  for(const record of schoolServiceArray(previous,'attendanceMovements')){
   if(sameSchool&&sameStudent(record.student)&&sameStaff(record.actor)&&record.lessons.every(l=>newLessons.has(l.id)&&(index.byClass.get(newLessons.get(l.id).code)||[]).some(p=>p.id===record.student)))next.attendanceMovements.push(record);
   else next.archivedOperations.push({kind:'attendance-movement',schoolProfile:oldProfile||null,record});
  }
 }
 for(const a of previous.delegations||[]){if(sameSchool&&sameStaff(a.staffId)&&schoolDelegationValid(next,a,updatedIndex))next.delegations.push(a);else next.archivedOperations.push({kind:"delegation",schoolProfile:oldProfile||null,record:a})}
 // A publication can change the meaning of an alert even when IDs match. Archive old acknowledgements rather than hiding new conditions.
 for(const record of previous.alertAcknowledgements||[])next.archivedOperations.push({kind:"alert-acknowledgement",schoolProfile:oldProfile||null,record});
 // Carry leadership only for the same school, matching staff and a still-valid scope.
 for(const a of previous.leadership||[]){
  const proposed={...next,leadership:[a]};
  if(sameSchool&&sameStaff(a.staffId)&&schoolLeadershipAssignment(proposed,a.staffId,{...index,staff:new Map(next.staff.map(s=>[s.id,s]))}))next.leadership.push(a);
  else next.archivedOperations.push({kind:"leadership",schoolProfile:oldProfile||null,record:a});
 }
 // Preserve workforce overlays only when the entire affected school day and all involved staff identities are unchanged.
 // This prevents a retained cover from conflicting with a revised timetable.
 const dayCompatibility=new Map();
 const compatibleDay=date=>{
  if(!dayCompatibility.has(date)){
   const before=(oldIndex.byDate.get(date)||[]).map(l=>l.key).sort(),after=(index.byDate.get(date)||[]).map(l=>l.key).sort();
   const involved=new Set([...(oldIndex.byDate.get(date)||[]).map(l=>l.staff).filter(id=>oldIndex.staff.has(id)),...(previous.absences||[]).filter(a=>a.date===date).map(a=>a.staffId),...(previous.reliefAssignments||[]).filter(a=>a.date===date).map(a=>a.reliefId)]);
   dayCompatibility.set(date,sameSchool&&JSON.stringify(before)===JSON.stringify(after)&&[...involved].every(sameStaff));
  }
  return dayCompatibility.get(date);
 };
 for(const [kind,field] of [["absence","absences"],["relief","reliefAssignments"]]){
  for(const record of previous[field]||[]){
   if(compatibleDay(record.date))next[field].push(record);
   else next.archivedOperations.push({kind,schoolProfile:oldProfile||null,record});
  }
 }
 // Retain operations only for matching identities; archive incompatible records.
 for(const m of previous.movements||[]){
  if(sameSchool&&sameStudent(m.studentId)&&sameStaff(m.staffId)&&newLessons.has(m.lessonKey)&&(index.byClass.get(m.code)||[]).some(s=>s.id===m.studentId))next.movements.push(m);
  else next.archivedOperations.push({kind:"movement",schoolProfile:oldProfile||null,record:m});
 }
 for(const r of previous.support||[]){
  if(sameSchool&&sameStudent(r.studentId)&&sameStaff(r.staffId)){
   // Historical authors and events remain intact; an invalid current owner is explicitly released.
   const ownerValid=!r.ownerId||sameStaff(r.ownerId)&&schoolCaseManager(next,r.ownerId,r.studentId);
   next.support.push(ownerValid?r:{...r,ownerId:null,caseStatus:schoolCaseState(r)==="Resolved"?"Resolved":schoolCaseState(r)==="Escalated"?"Escalated":"Referred",history:[...(r.history||[]),{action:"Owner released on reimport",actor:null,previousOwnerId:r.ownerId,at:new Date().toISOString()}]});
  }
  else next.archivedOperations.push({kind:"support",schoolProfile:oldProfile||null,record:r});
 }
 for(const field of ['classroomRecords','seatingPlans','attendanceDrafts'])if(previous[field]){
  next[field]=[];
  for(const r of schoolServiceArray(previous,field)){
   const oldLesson=oldIndex.lessons.get(r.lessonKey),lesson=index.lessons.get(r.lessonKey),code=r.classCode||oldLesson?.code;
   const before=(oldIndex.byClass.get(code)||[]).map(p=>p.id).sort(),after=(index.byClass.get(code)||[]).map(p=>p.id).sort();
   const rosterSame=JSON.stringify(before)===JSON.stringify(after)&&before.every(sameStudent);
   const valid=sameSchool&&sameStaff(r.staffId)&&rosterSame&&(field==='seatingPlans'?schoolStaffScope(next,r.staffId).classes.has(code):!!lesson&&(field!=='classroomRecords'||sameStudent(r.studentId))&&(field!=='attendanceDrafts'||schoolLessonOwner(next,lesson)===r.staffId&&!next.attendance[r.lessonKey]));
   if(valid)next[field].push(r);else next.archivedOperations.push({kind:field,schoolProfile:oldProfile||null,record:r});
  }
 }
 const rosterIds=(source,lesson)=>source.attendanceRoster(lesson).map(person=>person.id).sort();
 for(const [key,marks] of Object.entries(previous.attendance||{})){
  const oldLesson=oldLessons.get(key),newLesson=newLessons.get(key);
  // Keep only exact matching lessons with unchanged rosters active. Archive all other records.
  const sameRoster=oldLesson&&newLesson&&JSON.stringify(rosterIds(oldIndex,oldLesson))===JSON.stringify(rosterIds(index,newLesson));
  if(sameSchool&&sameRoster&&(!previous.attendanceReceipts?.[key]||sameStaff(previous.attendanceReceipts[key].staffId))&&Object.keys(marks).every(sameStudent)&&Object.keys(marks).sort().join("\\0")===rosterIds(index,newLesson).join("\\0")){
   next.attendance[key]=marks;
   if(previous.attendanceReceipts?.[key])next.attendanceReceipts[key]=previous.attendanceReceipts[key];
  }else{
   next.archivedAttendance.push({key,lesson:oldLesson||null,marks,receipt:previous.attendanceReceipts?.[key]||null,schoolProfile:oldProfile||null,reason:!sameSchool?"School or academic year changed":!newLesson?"Lesson changed or removed":"Class roster changed"});
  }
 }
 for(const r of schoolServiceArray(previous,'activitySessions')){
  if(sameSchool&&sameStaff(r.createdBy)&&r.teachers.every(sameStaff)&&(!r.receipt||sameStaff(r.receipt.actor))&&r.students.every(sameStudent))(next.activitySessions??=[]).push(r);
  else next.archivedOperations.push({kind:'activity-session',schoolProfile:oldProfile||null,record:r});
 }
 for(const r of schoolServiceArray(previous,'absenceExplanations')){
  const keep=sameSchool&&sameStudent(r.studentId)&&(r.actor===null||sameStaff(r.actor))&&Object.hasOwn(next.attendance[r.lessonKey]||{},r.studentId);
  if(keep)(next.absenceExplanations??=[]).push(r);
  else next.archivedOperations.push({kind:'absence-explanation',schoolProfile:oldProfile||null,record:r});
 }
 if(previous.officeAttendance){
  const office=previous.officeAttendance,carryDate=new Map();
  const canCarry=date=>{
   if(!carryDate.has(date))carryDate.set(date,compatibleDay(date)&&JSON.stringify(index.rollPlan(date))===JSON.stringify(oldIndex.rollPlan(date))&&
    (oldIndex.byDate.get(date)||[]).every(lesson=>JSON.stringify(rosterIds(oldIndex,lesson))===JSON.stringify(rosterIds(index,newLessons.get(lesson.key)))&&
      rosterIds(oldIndex,lesson).every(sameStudent)&&(!previous.attendance[lesson.key]||!!next.attendance[lesson.key])));
   return carryDate.get(date);
  };
  const decisions=office.decisions.filter(record=>canCarry(record.date)&&sameStudent(record.studentId));
  const followups=(office.followups||[]).filter(record=>canCarry(record.date)&&sameStudent(record.studentId));
  const transfers=Object.fromEntries(Object.entries(office.transfers||{}).filter(([key])=>canCarry(key.split('|')[1])));
  if(sameSchool)next.officeAttendance={labels:office.labels,decisions,followups,transfers};
  const archived={decisions:office.decisions.filter(item=>!decisions.includes(item)),
   followups:(office.followups||[]).filter(item=>!followups.includes(item)),
   transfers:Object.fromEntries(Object.entries(office.transfers||{}).filter(([key])=>!Object.hasOwn(transfers,key)))};
  if(!sameSchool)archived.labels=office.labels;
  if(!sameSchool||archived.decisions.length||archived.followups.length||Object.keys(archived.transfers).length)
   next.archivedOperations.push({kind:'office-attendance',schoolProfile:oldProfile||null,record:archived});
 }
 return schoolRecordPublication(next,previous);
}
// A backup is a complete local snapshot. Reject malformed or truncated files before
// touching the current school; publication/reimport is a different operation.
function restoreSnapshot(raw){
 if(typeof raw!=="string"||raw.length>20000000)fail("Choose a fictional RollFlow snapshot under 20 MB.");
 let backup;try{backup=JSON.parse(raw)}catch{fail("Snapshot is not valid JSON.")}
 const m=backup?.school,p=backup?.profile;
 if(!m||!p||!m.schoolProfile||p.name!==m.schoolProfile.name||p.year!==m.schoolProfile.year||
   typeof p.name!=="string"||!p.name.trim()||p.name.length>120||!Number.isInteger(p.year)||p.year<2000||p.year>2099||
   m.version!==1||!["students","staff","classes","lessons","memberships"].every(k=>Array.isArray(m[k]))||
   !m.attendance||typeof m.attendance!=="object"||Array.isArray(m.attendance))fail("Snapshot is missing a valid school profile or school records.");
 if(m.students.length>IMPORT_LIMITS.students||m.lessons.length>IMPORT_LIMITS.timetable||m.memberships.length>IMPORT_LIMITS.memberships||m.staff.length>IMPORT_LIMITS.timetable||m.classes.length>IMPORT_LIMITS.timetable)fail("Snapshot exceeds the fictional school limits.");
 schoolConfig.validateHistory(m.schoolConfigurations,p.year);
 const ids=new Set(),staff=new Set(),staffCodes=new Set(),classes=new Set(),keys=new Set(),pairs=new Set();
 const unique=(set,value)=>{if(typeof value!=="string"||!value||set.has(value))fail("Snapshot contains missing or duplicate record identities.");set.add(value)};
 for(const s of m.students){if(!s||typeof s.first!=="string"||typeof s.last!=="string"||!Number.isInteger(s.year)||s.year<0||s.year>12)fail("Snapshot contains an invalid student.");unique(ids,s.id)}
 for(const s of m.staff){if(!s||typeof s.first!=="string"||typeof s.last!=="string"||typeof s.active!=="boolean"||typeof s.changed!=="boolean")fail("Snapshot contains an invalid staff account.");unique(staff,s.id);if(s.staffCode!==undefined){if(typeof s.staffCode!=="string"||identifier(s.staffCode,40,"Staff_Code")!==s.staffCode)fail("Snapshot contains an invalid staff code.");unique(staffCodes,s.staffCode)}}
 for(const c of m.classes){if(!c||typeof c.subject!=="string"||!Number.isInteger(c.year)||c.year<0||c.year>12)fail("Snapshot contains an invalid class.");unique(classes,c.code)}
 for(const l of m.lessons){if(!l||!classes.has(l.code)||typeof l.period!=="string"||!/^20\d{2}-\d{2}-\d{2}$/.test(l.date)||Number(l.date.slice(0,4))!==p.year||typeof l.start!=="string"||typeof l.end!=="string"||typeof l.staff!=="string"||typeof l.room!=="string"||l.key!==JSON.stringify([l.date,l.code,l.period,l.start,l.end,l.staff,l.room]))fail("Snapshot contains an invalid timetable lesson.");unique(keys,l.key)}
 for(const r of m.memberships){if(!r||!ids.has(r.id)||!classes.has(r.code))fail("Snapshot contains an unmatched class membership.");unique(pairs,JSON.stringify([r.id,r.code]))}
 const rosters=new Map();for(const r of m.memberships){if(!rosters.has(r.code))rosters.set(r.code,new Set());rosters.get(r.code).add(r.id)}
 const lessons=new Map(m.lessons.map(l=>[l.key,l])),attendanceIndex=schoolIndex(m);
 for(const [key,marks] of Object.entries(m.attendance)){const l=lessons.get(key),expected=l&&new Set(attendanceIndex.attendanceRoster(l).map(student=>student.id));if(!expected||!marks||typeof marks!=="object"||Array.isArray(marks)||Object.keys(marks).length!==expected.size||Object.entries(marks).some(([id,v])=>!expected.has(id)||!["Present","Absent","Late"].includes(v)))fail("Snapshot contains attendance that does not match its lesson roster.")}
 if(m.attendanceMovements!==undefined){
  if(!Array.isArray(m.attendanceMovements))fail('Snapshot contains invalid arrival and departure records.');
  const records=new Set();
  for(const r of m.attendanceMovements){
   if(!r||!ids.has(r.student)||!staff.has(r.actor)||!['arrival','departure'].includes(r.kind)||!schoolServicesUI.attendanceMovementTimeValid(r.time)||typeof r.reason!=='string'||!r.reason.trim()||r.reason.length>500||
      !Number.isFinite(Date.parse(r.createdAt))||r.date!==schoolToday(new Date(r.createdAt))||!Array.isArray(r.lessons)||
      r.lessons.some(item=>{const lesson=lessons.get(item?.id);return !lesson||lesson.date!==r.date||!rosters.get(lesson.code)?.has(r.student)||item.label!==lesson.period+' · '+lesson.code})){
    fail('Snapshot contains an invalid arrival or departure.');
   }
   unique(records,r.id);
  }
 }
 for(const field of ['classroomRecords','seatingPlans','attendanceDrafts']){
  const seen=new Set();for(const r of schoolServiceArray(m,field)){
   if(!r||typeof r.id!=='string'||!r.id||seen.has(r.id)||!staff.has(r.staffId))fail('Snapshot contains invalid service records.');seen.add(r.id);
   if(field==='seatingPlans'){
    const roster=rosters.get(r.classCode);if(r.id!==JSON.stringify([r.staffId,r.classCode])||!roster||!Array.isArray(r.order)||new Set(r.order).size!==r.order.length||r.order.length!==roster.size||r.order.some(id=>!roster.has(id))||!Number.isInteger(r.columns)||r.columns<2||r.columns>8||!Number.isFinite(Date.parse(r.updatedAt)))fail('Snapshot contains an invalid seating plan.');
   }else{
    const lesson=lessons.get(r.lessonKey),roster=lesson&&rosters.get(lesson.code);if(!lesson||!roster)fail('Snapshot contains an unmatched service lesson.');
    if(field==='classroomRecords'&&(!roster.has(r.studentId)||r.classCode!==lesson.code||r.date!==lesson.date||!SCHOOL_CLASSROOM_KINDS.includes(r.kind)||typeof r.note!=='string'||!r.note.trim()||r.note.length>500||!(r.kind==='Follow-up'?['Open','Complete']:['Recorded']).includes(r.status)||!Number.isFinite(Date.parse(r.at))))fail('Snapshot contains an invalid classroom record.');
    if(field==='attendanceDrafts'&&(r.id!==JSON.stringify([r.staffId,r.lessonKey])||m.attendance[r.lessonKey]||!r.marks||typeof r.marks!=='object'||Array.isArray(r.marks)||!Object.keys(r.marks).length||Object.entries(r.marks).some(([id,v])=>!roster.has(id)||!['Present','Absent','Late'].includes(v))||!Number.isFinite(Date.parse(r.updatedAt))))fail('Snapshot contains an invalid attendance draft.');
   }
  }
 }
 const explained=new Set();
 for(const r of schoolServiceArray(m,'absenceExplanations')){
  const identity=JSON.stringify([r?.studentId,r?.lessonKey]),lesson=lessons.get(r?.lessonKey);
  if(!r||!lesson||!rosters.get(lesson.code)?.has(r.studentId)||!Object.hasOwn(m.attendance[r.lessonKey]||{},r.studentId)||r.actor!==null&&!staff.has(r.actor)||!schoolServicesUI.absenceReasons.includes(r.reason)||typeof r.note!=='string'||r.note.length>500||!Number.isFinite(Date.parse(r.at))||explained.has(identity))fail('Snapshot contains an invalid attendance explanation.');
  explained.add(identity);
 }
 schoolP2Activity().validate(schoolServiceArray(m,'activitySessions'),ids,staff);
 schoolOps.validate(schoolServiceArray(m,'notices'),m.staff.map(p=>p.id));schoolSystemValidate(m);schoolOfficeShape(m.officeAttendance,ids);
 return {profile:{name:p.name,year:p.year},school:m};
}
// Read-only projection for the administrator command centre. Uses the same
// ownership, relief, case and alert rules as the existing administrative pages.
function validDashboardDate(day){
 return typeof day==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+"T12:00:00Z"))&&new Date(day+"T12:00:00Z").toISOString().slice(0,10)===day;
}
function schoolAdminDashboardProjection(model,selected,now=new Date(),index=schoolIndex(model)){
 const today=schoolToday(now),day=validDashboardDate(selected)?selected:today,dates=[...index.byDate.keys()].sort(),lessons=index.byDate.get(day)||[],stamp=now.getTime(),settings=schoolAlertSettings(model);
 const target=(page,extra={})=>({page,...extra}),metric=(key,label,value,detail,tone,icon,to,progress)=>({key,label,value,detail,tone,icon,target:to,progress}),line=(key,label,value,detail,to,tone)=>({key,label,value,detail,target:to,tone});
 const workforce=target("workforce",lessons.length?{date:day}:{}),attendance=target("attendance",{date:day}),movement=target("movements",{date:day}),support=target("student-actions"),staff=target("staff"),setup=target("oneschool"),master=target("master",lessons.length?{date:day}:{});
 const due=lessons.filter(l=>{const roll=index.attendanceFor(l);return roll&&(index.byClass.get(l.code)||[]).length&&
  (roll.kind!=="legacy"||model.attendance[l.key]||schoolLessonOwner(model,l,index))&&stamp>=schoolRollDue(model,l,roll)});
 const submitted=due.filter(l=>model.attendance[l.key]).length,completion=due.length?Math.round(100*submitted/due.length):null;
 const uncovered=lessons.filter(l=>schoolNeedsCover(model,l,index)&&!schoolCover(model,l.key,index)).length,assigned=lessons.filter(l=>schoolCover(model,l.key,index)).length;
 const open=(model.movements||[]).filter(m=>!m.returnedAt&&index.students.has(m.studentId)&&(m.date===day||day===today&&m.date<=today));
 const out=new Set(open.map(m=>m.studentId)).size,overdue=open.filter(m=>stamp>=Date.parse(m.departedAt)+settings.movementMinutes*60000).length;
 const cases=schoolCaseProjection(model,null,"admin",index).filter(c=>c.caseStatus&&c.caseStatus!=="Resolved"),unassigned=cases.filter(c=>!c.ownerId).length;
 const active=model.staff.filter(s=>s.active),inactive=model.staff.length-active.length,pending=active.filter(s=>!s.changed).length;
 const warningKeys=["unassignedLessons","incompleteStaff","emptyClasses","excludedMemberships","staffOverlaps","roomOverlaps"],warnings=warningKeys.filter(k=>Number(model.warnings?.[k])>0).length;
 const alerts=schoolOperationalAlerts(model,null,"admin",now,index),groups=new Map();
 for(const a of alerts){if(!groups.has(a.type))groups.set(a.type,[]);groups.get(a.type).push(a)}
 const alertTitles={attendance:"Outstanding attendance rolls",workforce:"Lessons requiring cover",movement:"Overdue student movements","case-urgent":"Urgent support cases","case-overdue":"Overdue support follow-ups","case-unassigned":"Unassigned referrals"};
 const attention=[...groups].map(([key,rows])=>({key,title:alertTitles[key]||rows[0].title,count:rows.length,detail:rows.filter(r=>!r.acknowledgedAt).length+" not yet acknowledged · "+(rows[0].severity==="Urgent"?"Urgent":"Review required"),tone:rows[0].severity==="Urgent"?"danger":"warning",target:target("alerts",{filter:rows[0].section})}));
 if(inactive)attention.push({key:"activation",title:"Inactive staff accounts",count:inactive,detail:"Review account readiness",tone:"warning",target:staff});
 if(warnings)attention.push({key:"import-warnings",title:"Import validation warnings",count:warnings,detail:"Warning categories in the published school",tone:"warning",target:setup});
 const activity=[],add=(label,at,detail="School record")=>{if(Number.isFinite(Date.parse(at))&&Date.parse(at)<=stamp)activity.push({label,at,detail})},sameProfile=r=>r.schoolProfile?.name===model.schoolProfile?.name&&r.schoolProfile?.year===model.schoolProfile?.year;
 for(const [key,r] of Object.entries(model.attendanceReceipts||{})){if(model.attendance[key]&&index.lessons.has(key))add("Attendance roll submitted",r.at,index.lessons.get(key).code)}
 for(const r of model.attendanceCorrections||[])if(sameProfile(r))add("Attendance corrected",r.at);
 for(const r of model.absences||[]){add("Staff absence recorded",r.at,r.date);add("Staff absence cancelled",r.cancelledAt,r.date)}
 for(const r of model.reliefAssignments||[]){add("Relief teacher allocated",r.at,r.date);add("Relief allocation cancelled",r.cancelledAt,r.date)}
 for(const r of model.leadershipHistory||[])if(sameProfile(r))add("Leadership assignment updated",r.at);
 for(const r of model.permissionHistory||[])if(sameProfile(r))add("Delegated permissions updated",r.at);
 for(const r of model.movements||[]){add("Student movement issued",r.departedAt);add("Student movement returned",r.returnedAt)}
 for(const r of model.support||[]){add(r.kind==="Referral"?"Referral recorded":"Support record added",r.at);for(const h of r.history||[])if(h.at!==r.at)add("Support case updated",h.at)}
 const directory=[],entry=(type,id,label,detail,search,to)=>directory.push({key:JSON.stringify([type,id]),label,detail,search:[type,id,...search].filter(Boolean).join(" "),target:to});
 for(const s of model.staff){const a=schoolLeadershipAssignment(model,s.id,index);entry("Staff",s.id,s.first+" "+s.last,["Staff",s.staffCode||s.id,a&&LEADERSHIP_ROLES[a.role].label,s.active?"Active":"Inactive"].filter(Boolean).join(" · "),[s.id,s.username,s.staffCode,s.first,s.last],target("staff",{query:s.id}))}
 for(const s of model.students)entry("Student",s.id,s.first+" "+s.last,["Student",s.id,s.year===0?"Prep":"Year "+s.year,s.group].filter(Boolean).join(" · "),[s.group,s.first,s.last],target("students",{query:s.id}));
 for(const c of model.classes)entry("Class",c.code,c.code,["Class",c.subject,c.year===0?"Prep":"Year "+c.year].join(" · "),[c.subject,c.year],target("classes",{query:c.code}));
 const rooms=new Map();
 for(const l of model.lessons)if(l.room&&(!rooms.has(l.room)||l.date===day||rooms.get(l.room)!==day&&l.date<rooms.get(l.room)))rooms.set(l.room,l.date);
 for(const [room,date] of rooms)entry("Room",room,room,"Room · Imported timetable",["facility"],target("master",{query:room,date}));
 const coverage=dates.length?dates[0]+" – "+dates.at(-1):"No imported dates";
 return {mode:"imported",school:model.schoolProfile?.name||"Fictional school",today,day,nextDay:dates.find(d=>d>day)||"",scheduledCount:lessons.length,
  statusLabel:"Imported school",statusTone:"success",context:"Published fictional school · Brisbane time. Daily cards use this date; open cases and alerts show current conditions.",
  metrics:[
   metric("rolls","Roll completion",completion===null?"—":completion+"%",due.length?submitted+" of "+due.length+" due rolls":lessons.length?"No eligible rolls due yet":"No scheduled lessons",completion===null?"neutral":completion===100?"success":"warning","clipboard",attendance,completion??undefined),
   metric("cover","Cover required",lessons.length?uncovered:"—",lessons.length?uncovered?"Unallocated lessons":"No uncovered lessons":"No scheduled lessons",uncovered?"danger":"neutral","users",workforce),
   metric("movements","Students out",out,overdue+" overdue · "+(day===today?"currently open":"open from selected day"),overdue?"warning":out?"info":"neutral","movement",movement),
   metric("referrals","Open referrals",cases.length,unassigned+" unassigned · current",unassigned?"warning":"neutral","support",support)],
  attention,attentionHint:"Current unresolved alerts using configured thresholds, plus school setup items. Acknowledgement does not resolve an issue.",activeAlertsTarget:target("alerts"),
  staffing:[
   line("absent","Absent staff",(model.absences||[]).filter(a=>a.date===day&&!a.cancelledAt).length,"Recorded full-day absences",workforce),
   line("assigned","Relief allocations",assigned,"Confirmed lesson cover",workforce),
   line("scheduled","Scheduled lessons",lessons.length,"Imported timetable",master),
   line("rooms","Rooms scheduled",new Set(lessons.map(l=>l.room).filter(Boolean)).size,"Distinct rooms in this day’s timetable",master)],
  readiness:[
   line("reports","School data","Published","Student directory, timetable and class memberships",setup,"success"),
   line("activation","Staff activation",active.length+" / "+model.staff.length,pending+" active accounts awaiting first sign-in",staff,inactive||pending?"warning":"success"),
   line("warnings","Import warnings",model.warnings?warnings:"—",model.warnings?"Flagged validation categories":"Warning metadata not recorded",setup,warnings?"warning":"neutral"),
   line("coverage","Timetable coverage",dates.length+" days",coverage,master,lessons.length?"success":"neutral")],
  activity:activity.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,6),
  actions:[{label:"Manage accounts",icon:"users",target:target("accounts")},{label:"Allocate relief",icon:"calendar",target:workforce},{label:"Import school data",icon:"upload",target:setup},{label:"Manage permissions",icon:"shield",target:target("roles")}],
  directory,inventory:[{label:"Students",value:model.students.length},{label:"Active staff",value:active.length},{label:"Classes",value:model.classes.length},{label:"Rooms",value:rooms.size}]};
}
// Project the imported directory and individual profiles without changing the school model.
function schoolStaffFinderProjection(model,now=new Date(),index=schoolIndex(model)){
 const today=schoolToday(now),unique=xs=>[...new Set(xs.filter(Boolean))],year=y=>y===0?"Prep":y===undefined?"":"Year "+y;
 const status=s=>!s.active?"inactive":s.changed?"active":"pending";
 const roleScope=a=>LEADERSHIP_ROLES[a.role]?.label+(LEADERSHIP_ROLES[a.role]?.scope==="school"?" · School-wide":a.subject?" · "+a.subject:a.year!==undefined&&a.year!==null?" · "+year(a.year):"");
 const acts=(action,label,icon,id)=>({action,label,icon,id}),account=id=>acts("accounts","Manage account","shield",id),leadership=id=>acts("leadership","Leadership assignments","users",id),permissions=id=>acts("permissions","Delegated permissions","shield",id),workforce=id=>acts("workforce","Relief & workforce","calendar",id);
 const entries=model.staff.map(s=>{
  const lead=schoolLeadershipAssignment(model,s.id,index),subjects=unique((index.byStaff.get(s.id)||[]).map(l=>index.classes.get(l.code)?.subject));
  return {id:s.id,name:s.first+" "+s.last,code:s.staffCode||s.id,username:s.username||"",teaching:(index.byStaff.get(s.id)||[]).length?"Allocated lessons":"No recorded allocations",groups:subjects,roles:unique([lead?LEADERSHIP_ROLES[lead.role].label:"",...(schoolDelegations(model,s.id,now,index).map(a=>LEADERSHIP_ROLES[a.role]?.label)),subjects.length?"Teacher":""]),status:status(s)};
 });
 function profile(id,selected,week){
  const s=index.staff.get(id),entry=entries.find(p=>p.id===id);if(!s||!entry)return null;
  const day=validDashboardDate(selected)?selected:today,start=new Date(day+"T12:00:00Z");if(week)start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
  const days=Array.from({length:week?7:1},(_,i)=>{const d=new Date(start);d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10)}),daySet=new Set(days);
  const originals=index.byStaff.get(id)||[],cover=(model.reliefAssignments||[]).filter(r=>r.reliefId===id&&!r.cancelledAt),all=[...new Map([...originals,...cover.map(r=>index.lessons.get(r.lessonKey)).filter(Boolean)].map(l=>[l.key,l])).values()];
  const codes=unique(all.map(l=>l.code)),classes=codes.map(c=>index.classes.get(c)).filter(Boolean).sort((a,b)=>a.code.localeCompare(b.code)),lead=schoolLeadershipAssignment(model,id,index),delegations=schoolDelegations(model,id,now,index);
  const selectedLessons=all.filter(l=>daySet.has(l.date)).sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)||a.code.localeCompare(b.code));
  const timetable=selectedLessons.map(l=>{const owner=schoolLessonOwner(model,l,index),relief=schoolCover(model,l.key,index),state=model.attendance[l.key]?"Submitted":l.staff!==id?"Relief":relief&&relief.reliefId!==id?"Cover assigned":!owner?"Cover required":"Allocated";return {title:l.code+" · "+l.period,detail:[l.date,l.start+"–"+l.end,l.room||"Room not assigned"].join(" · "),meta:state,tone:state==="Cover required"?"warning":state==="Submitted"?"success":"neutral"}});
  const absences=(model.absences||[]).filter(r=>r.staffId===id&&daySet.has(r.date)).map(r=>({title:"Full-day absence",detail:r.date,meta:r.cancelledAt?"Cancelled":"Recorded",tone:r.cancelledAt?"neutral":"warning"}));
  const relief=(model.reliefAssignments||[]).filter(r=>(r.reliefId===id||r.originalStaffId===id)&&daySet.has(r.date)).map(r=>({title:(r.reliefId===id?"Relief teaching":"Cover allocated")+" · "+(index.lessons.get(r.lessonKey)?.code||"Lesson"),detail:r.date+" · "+(index.lessons.get(r.lessonKey)?.period||""),meta:r.cancelledAt?"Cancelled":"Allocated"}));
  const sameProfile=r=>r.schoolProfile?.name===model.schoolProfile?.name&&r.schoolProfile?.year===model.schoolProfile?.year;
  const history=[...(model.leadershipHistory||[]).filter(r=>r.staffId===id&&sameProfile(r)).map(r=>({title:"Leadership assignment updated",detail:r.at})),...(model.permissionHistory||[]).filter(r=>sameProfile(r)&&(r.staffId===id||r.before?.staffId===id||r.after?.staffId===id)).map(r=>({title:"Delegated permissions updated",detail:r.at}))].sort((a,b)=>String(b.detail).localeCompare(String(a.detail))).slice(0,20);
  const accountStatus=status(s)==="active"?"Active · first sign-in completed":status(s)==="pending"?"Active · first sign-in required":"Inactive · activation required";
  return {headerActions:[account(id)],overview:{title:"Staff details",fields:[{label:"Staff code",value:s.staffCode||s.id},{label:"Staff ID",value:s.id},{label:"Username",value:s.username},{label:"Imported subjects",value:entry.groups.join(" · ")||"Not recorded"},{label:"Account status",value:accountStatus},{label:"Allocated classes",value:classes.length},{label:"Leadership",value:lead?roleScope(lead):"None assigned"}],sections:[{title:"Teaching allocations",rows:classes.slice(0,6).map(c=>({title:c.code,detail:[c.subject,year(c.year)].filter(Boolean).join(" · "),action:acts("class","View class","chevron",c.code)})),empty:"No imported teaching allocations."}],actions:[account(id),leadership(id),permissions(id),workforce(id)]},
   timetable:{description:"Imported lesson allocations and relief overlay. A selected day without records is not a scheduled school day for this staff member.",sections:[{title:week?"Weekly timetable":"Daily timetable",rows:timetable,empty:"No scheduled lessons in this selection."}]},
   classes:{sections:[{title:"Assigned classes",description:"Classes from original imported allocations or recorded relief cover.",rows:classes.map(c=>({title:c.code,detail:[c.subject,year(c.year),(index.byClass.get(c.code)||[]).length+" students"].filter(Boolean).join(" · "),action:acts("class","View class","chevron",c.code)})),empty:"No assigned classes."}]},
   responsibilities:{sections:[{title:"Primary leadership",rows:lead?[{title:roleScope(lead),detail:"Current primary assignment"}]:[],empty:"No primary leadership assignment.",action:leadership(id)},{title:"Effective delegated responsibilities",description:"Each context retains its existing scope and grants.",rows:delegations.map(a=>({title:roleScope(a),detail:a.grants.map(g=>DELEGATED_ACTIONS[g]?.label).filter(Boolean).join(" · "),meta:[a.start,a.end||"Ongoing"].join(" – ")})),empty:"No currently effective delegated contexts.",action:permissions(id)}]},
   workforce:{sections:[{title:"Recorded absences",rows:absences,empty:"No recorded absences for this selection."},{title:"Relief allocations",rows:relief,empty:"No recorded relief allocations for this selection.",action:workforce(id)}]},
   account:{fields:[{label:"Account status",value:accountStatus},{label:"Username",value:s.username},{label:"Staff ID",value:s.id},{label:"First sign-in",value:s.changed?"Completed":s.active?"Required":"Not activated"}],sections:[{title:"Activity history",description:"Recorded leadership and permission changes; no fabricated sign-in timestamps.",rows:history,empty:"No recorded changes for this staff member."}],actions:[account(id),permissions(id)]}};
 }
 return {mode:"imported",school:model.schoolProfile?.name||"Fictional school",today,entries,groupLabel:"Imported subject",groupPlural:"subjects",profile,actions:[acts("accounts","Manage accounts","shield"),acts("import","Import school data","plus")]};
}

function schoolStudentFinderProjection(model,now=new Date(),index=schoolIndex(model)){
 const today=schoolToday(now),act=(action,label,icon,id)=>({action,label,icon,id}),year=y=>y===0?"Prep":Number.isInteger(y)?"Year "+y:"";
 const entries=model.students.map(p=>({id:p.id,name:p.first+" "+p.last,code:p.id,preferred:p.preferred||"",groups:[year(p.year)].filter(Boolean),roles:[p.group].filter(Boolean),classes:(index.byStudent.get(p.id)||[]).map(c=>c.code),status:["active","inactive","left"].includes(p.status)?p.status:"unknown"}));
 const byId=new Map(entries.map(p=>[p.id,p]));
 function profile(id,selected,week){
  const p=index.students.get(id),entry=byId.get(id);if(!p||!entry)return null;
  const day=validDashboardDate(selected)?selected:today,start=new Date(day+"T12:00:00Z");if(week)start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
  const days=Array.from({length:week?7:1},(_,i)=>{const d=new Date(start);d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10)});
  const classes=index.byStudent.get(id)||[],codes=new Set(entry.classes);
  const timetable=dates=>dates.flatMap(date=>(index.byDate.get(date)||[]).filter(l=>codes.has(l.code)).slice().sort((a,b)=>a.start.localeCompare(b.start)||a.code.localeCompare(b.code)).map(l=>{const teacher=index.staff.get(schoolLessonOwner(model,l,index)||l.staff);return {title:l.code+" · "+l.period,detail:[date,l.start+"–"+l.end,teacher?teacher.first+" "+teacher.last:"Staff not assigned",l.room||"Room not assigned"].join(" · ")}}));
  const semStart=today.slice(0,4)+(today.slice(5,7)>="07"?"-07-01":"-01-01"),counts={Present:0,Absent:0,Late:0},byClass=new Map(),months=new Map();
  for(const [key,marks] of Object.entries(model.attendance||{})){const l=index.lessons.get(key),mark=marks[id];if(!l||!codes.has(l.code)||l.date<semStart||l.date>today||!Object.hasOwn(counts,mark))continue;counts[mark]++;for(const [map,k] of [[byClass,l.code],[months,l.date.slice(0,7)]]){if(!map.has(k))map.set(k,{Present:0,Absent:0,Late:0});map.get(k)[mark]++}}
  const total=c=>c.Present+c.Absent+c.Late,percent=c=>total(c)?((c.Present+c.Late)*100/total(c)).toFixed(1)+"%":"Not recorded",detail=c=>c.Present+" present · "+c.Late+" late · "+c.Absent+" absent";
  const attendanceRows=map=>[...map].sort(([a],[b])=>a.localeCompare(b)).map(([title,c])=>({title,detail:detail(c),meta:percent(c)}));
  const moves=(model.movements||[]).filter(m=>m.studentId===id).slice().sort((a,b)=>String(b.departedAt).localeCompare(String(a.departedAt)));
  const support=(model.support||[]).filter(r=>r.studentId===id).slice().sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  const open=moves.filter(m=>!m.returnedAt),referrals=support.filter(r=>r.kind==="Referral"&&schoolCaseState(r)!=="Resolved"&&r.status!=="Complete");
  const classRows=classes.map(c=>({title:c.code,detail:[c.subject,year(c.year)].filter(Boolean).join(" · "),action:act("class","View class","chevron",c.code)}));
  return {overview:{fields:[{label:"Student ID",value:id},{label:"Preferred name",value:p.preferred||"Not recorded"},{label:"Year level",value:year(p.year)||"Not recorded"},{label:index.rollPlan(day)?.term||"Home group",value:p.group||"Not recorded"},{label:"Semester attendance",value:percent(counts)},{label:"Imported classes",value:classes.length},{label:"Movement status",value:open.length?"Open pass":"No open pass"},{label:"Open referrals",value:referrals.length}],sections:[{title:"Today's timetable",rows:timetable([today]),empty:"No imported lessons today."}]},
  attendance:{description:"Submitted marks from the current semester and imported memberships; late counts as attendance. Missing rolls are not treated as absences.",fields:[{label:"Semester attendance",value:percent(counts)},{label:"Present",value:counts.Present},{label:"Absent",value:counts.Absent},{label:"Late",value:counts.Late}],sections:[{title:"Monthly attendance",rows:attendanceRows(months),empty:"No submitted attendance marks."},{title:"Attendance by class",rows:attendanceRows(byClass),empty:"No submitted attendance marks."}]},
  timetable:{sections:[{title:week?"Weekly timetable":"Daily timetable",rows:timetable(days),empty:"No imported lessons for this selection."}]},
  classes:{description:"Current imported class memberships; dated previous memberships are not provided by this snapshot.",sections:[{title:"Current class memberships",rows:classRows,empty:"No imported class memberships.",action:act("import","Review school import","plus")}]},
  movements:{sections:[{title:"Movement history",rows:moves.map(m=>({title:m.destination,detail:[m.date,m.code,m.period,m.departedAt,m.returnedAt].filter(Boolean).join(" · "),meta:m.returnedAt?"Returned":"Open pass"})),empty:"No movement records.",action:act("movements","Open movement management","chevron")}]},
  support:{description:"Record type and status only; confidential notes remain in the existing authorised support workflow.",sections:[{title:"Support records",rows:support.map(r=>({title:r.kind,detail:[r.at,r.priority,r.due].filter(Boolean).join(" · "),meta:schoolCaseState(r)||r.status})),empty:"No recorded support items.",action:act("support","Open support management","chevron")}]},
  history:{sections:[{title:"Student record history",rows:[],empty:"This imported snapshot does not provide a student directory change log."}]}};
 }
 return {mode:"imported",school:model.schoolProfile?.name||"Fictional school",today,entries,groupLabel:"Year level",groupPlural:"years",profile,actions:[act("import","Import student data","plus")]};
}

// Explicit read-only directory/timetable projection for one responsibility.
// Private support, account metadata, audit notes and unrelated cohorts never enter it.
function schoolWorkspaceProjection(model,{actor=null,mode="teacher",delegationId=""}={},now=new Date(),index=schoolIndex(model)){
 const today=schoolToday(now),admin=actor===null&&mode==="admin";
 let scope=null;
 if(!admin){
  const staff=index.staff.get(actor);if(!staff?.active||!staff.changed)return null;
  if(mode==="leadership")scope=schoolLeadershipScope(model,actor,index);
  else if(mode==="delegated")scope=schoolDelegatedContext(model,actor,delegationId,now,index)?.scope;
  else if(mode==="teacher"){const own=schoolStaffScope(model,actor,index);scope={classes:own.classes,students:own.students,staffIds:new Set([actor]),lessonKeys:new Set(own.lessons.map(l=>l.key)),sections:new Set(["students","classes","timetable","attendance"])};}
  if(!scope)return null;
 }
 const canStudents=admin||scope.sections.has("students"),canStaff=admin||scope.sections.has("workforce"),canAttendance=admin||scope.sections.has("attendance"),canClasses=admin||scope.sections.has("timetable"),allowedClasses=admin?model.classes:model.classes.filter(c=>scope.classes.has(c.code));
 const students=canStudents?model.students.filter(p=>admin||scope.students.has(p.id)).map(p=>({id:p.id,name:p.first+" "+p.last,first:p.first,last:p.last,year:p.year,homeGroup:p.group,preferred:p.preferred||"",code:p.id,groups:[p.year===0?"Prep":"Year "+p.year],roles:[p.group].filter(Boolean),status:["active","inactive","left"].includes(p.status)?p.status:"unknown"})):[];
 const staff=model.staff.filter(p=>admin||scope.staffIds.has(p.id)).map(p=>({id:p.id,name:p.first+" "+p.last,code:p.staffCode||p.id,groups:[...new Set((index.byStaff.get(p.id)||[]).filter(l=>admin||scope.lessonKeys.has(l.key)).map(l=>index.classes.get(l.code)?.subject).filter(Boolean))],roles:[LEADERSHIP_ROLES[schoolLeadershipAssignment(model,p.id,index)?.role]?.label].filter(Boolean),status:!p.active?"inactive":p.changed?"active":"pending"}));
 const studentIds=new Set(students.map(p=>p.id)),staffIds=new Set(staff.map(p=>p.id));
 const draftKeys=new Set(mode==='teacher'?schoolServiceArray(model,'attendanceDrafts').filter(r=>r.staffId===actor).map(r=>r.lessonKey):[]),visibleRosterCounts=new Map();for(const m of model.memberships)if(studentIds.has(m.id))visibleRosterCounts.set(m.code,(visibleRosterCounts.get(m.code)||0)+1);
 const lessons=model.lessons.filter(l=>admin||scope.lessonKeys.has(l.key)).map(l=>{const c=index.classes.get(l.code),owner=schoolLessonOwner(model,l,index),roll=index.attendanceFor(l);return {id:l.key,date:l.date,period:l.period,roll,start:l.start,end:l.end,code:l.code,year:c?.year,subject:c?.subject||"",room:l.room||"",originalRoom:l.room||"",relief:!!owner&&owner!==l.staff,studentCount:canStudents?(visibleRosterCounts.get(l.code)||0):undefined,outstanding:canAttendance&&!!roll&&!model.attendance[l.key]&&(l.date<today||l.date===today&&now.getTime()>=schoolRollDue(model,l,roll)),staffId:owner,originalStaffId:l.staff,status:model.attendance[l.key]?"Submitted":draftKeys.has(l.key)?"Draft":!owner?"Cover required":owner!==l.staff?"Relief":!roll?"Scheduled":l.date>today?"Future":"Not submitted"}});
 const classStaff=new Map();for(const l of lessons){if(!classStaff.has(l.code))classStaff.set(l.code,new Set());for(const id of [l.staffId,l.originalStaffId])if(staffIds.has(id))classStaff.get(l.code).add(id)}
 const classes=allowedClasses.map(c=>({code:c.code,name:c.subject,subject:c.subject,year:c.year,isOwn:actor!==null&&lessons.some(l=>l.code===c.code&&l.staffId===actor),studentIds:(index.byClass.get(c.code)||[]).filter(p=>studentIds.has(p.id)).map(p=>p.id),staffIds:[...(classStaff.get(c.code)||[])]}));
 const attendance=canAttendance?{students:{},classes:{}}:null;
 if(attendance)for(const l of lessons)for(const [id,mark] of Object.entries(model.attendance[l.id]||{})){
  if(!studentIds.has(id)||!["Present","Absent","Late"].includes(mark))continue;const key={Present:"P",Absent:"A",Late:"L"}[mark];
  for(const [collection,target] of [[attendance.students,id],[attendance.classes,l.code]]){collection[target]??={P:0,A:0,L:0};collection[target][key]++}
 }
 const options={actor,mode,delegationId},canMove=canStudents&&(admin||mode==='teacher'||scope.sections.has('movements')),canSupport=canStudents&&(admin||mode==='teacher'||scope.sections.has('support'));
 const ctx={now:now.getTime(),canAttendance,duties:[],dutiesMessage:"Duty rosters and school events are not supplied by the imported reports. Relief lessons appear under Lessons.",mode:"imported",school:model.schoolProfile?.name||"Fictional school",today,scopeLabel:admin?"School-wide imported timetable":mode==="teacher"?"Your allocated teaching and relief lessons":"Current responsibility only",canStudents,canStaff,canClasses,attendance,people:students,staff,classes,lessons,
 profileTabs:{staff:canStaff?['workforce']:[],students:[...(canMove?['movements']:[]),...(canSupport?['support']:[]),'history']}};
 ctx.profileExtras=(kind,id,day,week)=>{
  if(kind==='staff'){
   if(!canStaff||!staffIds.has(id))return {};
   const dates=new Set((typeof module!=='undefined'?require('./school-workspaces.js'):window.RollFlowSchoolWorkspaces).days(day||today,week));
   const absence=(model.absences||[]).filter(r=>r.staffId===id&&dates.has(r.date)).map(r=>({title:r.date,meta:r.cancelledAt?'Restored':'Absent'}));
   const cover=(model.reliefAssignments||[]).filter(r=>(r.reliefId===id||index.lessons.get(r.lessonKey)?.staff===id)&&lessons.some(l=>l.id===r.lessonKey)&&dates.has(r.date)).map(r=>({title:index.lessons.get(r.lessonKey)?.code||'Archived lesson',detail:r.date,meta:r.cancelledAt?'Cancelled':'Allocated'}));
   return {workforce:{description:'Recorded staffing within this responsibility and selected day/week. No employment or account credentials are included.',sections:[{title:'Staff absences',rows:absence,empty:'No recorded absences for this selection.'},{title:'Relief allocations',rows:cover,empty:'No recorded relief allocations for this selection.'}]}};
  }
  if(!canStudents||!studentIds.has(id))return {};
  const moves=canMove?(model.movements||[]).filter(r=>r.studentId===id):[];
  const cases=canSupport?(mode==='delegated'?(model.support||[]).filter(r=>r.studentId===id):schoolCaseProjection(model,actor,mode,index).filter(r=>r.studentId===id)):[];
  const moveRows=moves.map(r=>({title:r.destination,detail:[r.date,r.code,r.period,r.departedAt,r.returnedAt].filter(Boolean).join(' · '),meta:r.returnedAt?'Returned':'Open pass'}));
  const supportRows=cases.map(r=>({title:r.kind,detail:[r.at,r.due?'Due '+r.due:''].filter(Boolean).join(' · '),meta:schoolCaseState(r)||r.status}));
  const history=[...moves.map(r=>({title:'Movement '+(r.returnedAt?'returned':'issued'),detail:r.returnedAt||r.departedAt,meta:r.destination})),...cases.map(r=>({title:r.kind,detail:r.at,meta:schoolCaseState(r)||r.status}))];
  if(canAttendance)for(const l of lessons){const mark=model.attendance[l.id]?.[id];if(['Present','Absent','Late'].includes(mark))history.push({title:'Attendance · '+l.code+' · '+l.period,detail:l.date,meta:mark})}
  history.sort((a,b)=>String(b.detail).localeCompare(String(a.detail)));
  return {...(canMove?{movements:{sections:[{title:'Movement history',rows:moveRows,empty:'No recorded movements.',action:{action:'student-movements',id,label:'Open student movements'}}]}}:{}),...(canSupport?{support:{description:'Type, status and due date only. Confidential notes stay in authorised case workflows.',sections:[{title:'Support & actions',rows:supportRows,empty:'No authorised support records.',action:{action:'student-support',id,label:'Open student support'}}]}}:{}),history:{description:'Existing submitted marks and authorised movement/support metadata. This is not a student directory change log.',sections:[{title:'Recorded activity',rows:history,empty:'No authorised recorded activity.'}]}};
 };
 ctx.classListIds=code=>{const vm=schoolServiceProjection(model,'classroom',options,now,index);return vm?.views['class-lists'].rows.filter(r=>r.cells[0]===code).map(r=>r.cells[2])||null};
 ctx.classSections=c=>{
  if(!classes.some(x=>x.code===c.code))return {};
  const classroom=schoolServiceProjection(model,'classroom',options,now,index),seat=classroom?.seating?.classes.find(x=>x.code===c.code);
  return {...(classroom?{classroom:{label:'Classroom Management',headers:['Date','Student','Action','Status'],rows:classroom.views.records.rows.filter(r=>r.cells[2]===c.code).map(r=>[r.cells[0],r.cells[1],r.cells[3],r.cells[4]]),actions:[{id:'classroom-records',label:'Open class classroom records'}]}}:{}),...(seat?{seating:{label:'Seating Plan',description:seat.plan?'A saved plan is available in the existing classroom workspace.':'Open the existing seating workspace to review this complete roster.',actions:[{id:'class-seating',label:'Open seating plan'}]}}:{}),...(canStudents?{enrolments:{label:'Enrolments',description:'Current source-published memberships. Source changes use reviewed reimport; no dated enrolment history is supplied.',headers:['Student','ID'],rows:students.filter(p=>c.studentIds.includes(p.id)).map(p=>[p.name,p.id])}}:{})};
 };
 return ctx;
}
// Phase 3 operational records: no role name is treated as teaching authority.
const SCHOOL_CLASSROOM_KINDS=Object.freeze(['Positive feedback','Learning reminder','Behaviour concern','Follow-up']);
function schoolActivityAccess(model,actor,now=new Date(),index=schoolIndex(model)){
 const scope=schoolLeadershipScope(model,actor,index);
 if(!scope||!schoolP2Activity().roles.includes(scope.assignment?.role)||!index.staff.get(actor)?.changed)return null;
 const students=model.students.filter(p=>scope.students.has(p.id)).map(p=>{
  const classes=(index.byStudent.get(p.id)||[]).filter(c=>scope.classes.has(c.code));
  return {id:p.id,name:p.first+' '+p.last,preferred:p.preferred,year:p.year,group:p.group,classCodes:classes.map(c=>c.code),classes:[p.group,...classes.flatMap(c=>[c.code,c.subject,c.year+' '+c.subject])].filter(Boolean)};
 });
 const teachers=model.staff.filter(p=>p.active).map(p=>({id:p.id,name:p.first+' '+p.last,code:p.staffCode||p.id,classes:[p.id]}));
 const periodsOn=date=>!schoolConfig.teachingDay(index.rollPlan(date),date)?[]:schoolP2Activity().periods((index.byDate.get(date)||[]).filter(l=>!/\b(break|recess|lunch|interval)\b/i.test(l.period)).map(l=>({
  label:/^P?\d+$/i.test(l.period)?'Period '+l.period.replace(/^P/i,''):l.period,start:l.start,end:l.end
 })));
 return {actor,today:schoolToday(now),students,teachers,periodsOn,teacherName:id=>schoolActivityName(index.staff.get(id),id),available:(id,row)=>schoolActivityTeacherAvailable(model,id,row,index)};
}
function schoolWorkspaceModule(){return typeof module!=='undefined'&&module.exports?require('./school-workspaces.js'):window.RollFlowSchoolWorkspaces}
function schoolP2Activity(){return schoolWorkspaceModule().activity}
function schoolActivityName(p,id){return p?p.first+' '+p.last:id}
function schoolCreateActivity(model,actor,input,id,now=new Date()){
 const entries=schoolP2Activity().create(schoolServiceArray(model,'activitySessions'),schoolActivityAccess(model,actor,now),input,{id,now});
 return schoolSystemEvent({...model,activitySessions:entries},'Created activity schedule','Class Creator',input.schedule.length+' school days · '+input.teachers.length+' assigned teachers',now,'attendance',actor);
}
function schoolSubmitActivity(model,actor,id,marks,now=new Date(),{dailyCoverage=false}={}){
 const index=schoolIndex(model),user=index.staff.get(actor);
 if(!user?.active||!user.changed)fail('This teaching responsibility is unavailable.');
 const records=schoolServiceArray(model,'activitySessions'),row=records.find(r=>r.id===id);
 if(!row||!schoolActivityTeacherAvailable(model,actor,row,index))fail('This teaching responsibility is unavailable.');
 if(!schoolConfig.teachingDay(index.rollPlan(row.date),row.date))fail('Activity rolls are unavailable on non-school days.');
 const entries=schoolP2Activity().submit(records,{id,actor,today:schoolToday(now),marks,now,coverage:dailyCoverage});
 return schoolSystemEvent({...model,activitySessions:entries},'Submitted activity roll','Class Creator','Shared activity attendance',now,'attendance',actor);
}
function schoolActivityTeacherAvailable(model,id,row,index=schoolIndex(model)){
 const teacher=index.staff.get(id);
 return !!teacher?.active&&teacher.changed&&!schoolAbsence(model,id,row.date,index);
}
function schoolAssignActivity(model,actor,id,teachers,now=new Date()){
 const entries=schoolP2Activity().assign(schoolServiceArray(model,'activitySessions'),schoolActivityAccess(model,actor,now),id,teachers);
 return schoolSystemEvent({...model,activitySessions:entries},'Assigned activity roll teachers','Class Creator','Updated activity roll ownership',now,'attendance',actor);
}
function schoolCombinedKey(l){return JSON.stringify([l.date,l.period,l.start,l.end])}
function schoolCombinedGroups(model,actor,today=schoolToday(),index=schoolIndex(model)){
 const groups=new Map();
 for(const l of schoolStaffScope(model,actor,index).lessons){
  if(!index.attendanceFor(l)||!canMarkLesson(l,today)||model.attendance[l.key]||!index.byClass.get(l.code)?.length)continue;
  const key=schoolCombinedKey(l);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(l);
 }
 for(const [key,group] of groups){
  if(new Set(group.map(l=>l.code)).size<2)groups.delete(key);
  else group.sort((a,b)=>a.code.localeCompare(b.code)||a.key.localeCompare(b.key));
 }
 return groups;
}
function schoolCombinedRoster(model,actor,group,index=schoolIndex(model)){
 const drafts=new Map(schoolServiceArray(model,'attendanceDrafts').filter(r=>r.staffId===actor).map(r=>[r.lessonKey,r.marks]));
 const short={Present:'P',Absent:'A',Late:'L'};
 return group.map(l=>({id:l.key,code:l.code,students:index.attendanceRoster(l).map(p=>({id:p.id,name:p.first+' '+p.last})),draft:Object.fromEntries(Object.entries(drafts.get(l.key)||{}).map(([id,mark])=>[id,short[mark]]))}));
}
function schoolSaveCombined(model,actor,anchor,expected,marks,now=new Date()){
 const index=schoolIndex(model),l=index.lessons.get(anchor),group=l&&schoolCombinedGroups(model,actor,schoolToday(now),index).get(schoolCombinedKey(l));
 if(!group||JSON.stringify(group.map(x=>x.key))!==JSON.stringify(expected))fail('One or more original rolls changed. Reopen Mark together to review the latest rosters.');
 const batches=schoolWorkspaceModule().combinedRoll.marks(schoolCombinedRoster(model,actor,group,index),marks),labels={P:'Present',A:'Absent',L:'Late'};
 return batches.reduce((next,b)=>schoolSaveAttendance(next,actor,b.id,Object.fromEntries(Object.entries(b.marks).map(([id,mark])=>[id,labels[mark]])),'',now),model);
}
function schoolServiceArray(model,key){const rows=model[key];if(rows===undefined)return [];if(!Array.isArray(rows))fail('Invalid '+key+' records. Restore a valid fictional snapshot before saving.');return rows}
function schoolClassroomRecord(model,actor,lessonKey,studentId,kind,note,now=new Date()){
 const index=schoolIndex(model),scope=schoolStaffScope(model,actor,index),lesson=index.lessons.get(lessonKey);
 if(!lesson||schoolLessonOwner(model,lesson,index)!==actor||!scope.lessons.some(l=>l.key===lessonKey)||!canMarkLesson(lesson,schoolToday(now))||!(index.byClass.get(lesson.code)||[]).some(p=>p.id===studentId))fail('Choose a student from your allocated lesson on or before today.');
 if(!SCHOOL_CLASSROOM_KINDS.includes(kind))fail('Choose an available classroom action.');
 note=caseText(note,'Classroom note');const rows=schoolServiceArray(model,'classroomRecords'),at=now.toISOString();
 const record={id:JSON.stringify([actor,lessonKey,studentId,at,rows.length]),staffId:actor,lessonKey,classCode:lesson.code,studentId,kind,note,date:lesson.date,at,status:kind==='Follow-up'?'Open':'Recorded'};
 return {...model,classroomRecords:[...rows,record]};
}
function schoolCompleteClassroom(model,actor,id,now=new Date()){
 const rows=schoolServiceArray(model,'classroomRecords'),record=rows.find(r=>r.id===id),scope=actor===null?null:schoolStaffScope(model,actor);
 if(!record||record.kind!=='Follow-up'||record.status!=='Open'||actor!==null&&(record.staffId!==actor||!scope.classes.has(record.classCode)||!scope.students.has(record.studentId)))fail('This classroom follow-up is not available to this identity.');
 return {...model,classroomRecords:rows.map(r=>r.id===id?{...r,status:'Complete',completedAt:now.toISOString(),completedBy:actor}:r)};
}
function schoolSaveSeating(model,actor,code,order,columns,now=new Date()){
 const index=schoolIndex(model),scope=schoolStaffScope(model,actor,index),roster=(index.byClass.get(code)||[]).map(p=>p.id);
 if(!scope.classes.has(code)||!roster.length)fail('Choose a class within your current teaching allocations.');
 if(!Array.isArray(order)||order.length!==roster.length||new Set(order).size!==order.length||order.some(id=>!roster.includes(id))||!Number.isInteger(columns)||columns<2||columns>8)fail('Use each current class student exactly once and between two and eight columns.');
 const rows=schoolServiceArray(model,'seatingPlans'),id=JSON.stringify([actor,code]);
 return {...model,seatingPlans:[...rows.filter(r=>r.staffId!==actor||r.classCode!==code),{id,staffId:actor,classCode:code,order:order.slice(),columns,updatedAt:now.toISOString()}]};
}
function schoolSaveAttendanceDraft(model,actor,key,marks,now=new Date()){
 const index=schoolIndex(model),lesson=index.lessons.get(key),scope=schoolStaffScope(model,actor,index),ids=new Set(index.attendanceRoster(lesson).map(p=>p.id));
 if(!index.attendanceFor(lesson)||!scope.lessons.some(l=>l.key===key)||schoolLessonOwner(model,lesson,index)!==actor||!canMarkLesson(lesson,schoolToday(now))||model.attendance[key])fail('Only your unsubmitted allocated lessons on or before today can have drafts.');
 if(!marks||typeof marks!=='object'||Array.isArray(marks)||!Object.keys(marks).length||Object.entries(marks).some(([id,mark])=>!ids.has(id)||!['Present','Absent','Late'].includes(mark)))fail('Save at least one valid student mark within the allocated class.');
 const rows=schoolServiceArray(model,'attendanceDrafts'),id=JSON.stringify([actor,key]);
 return {...model,attendanceDrafts:[...rows.filter(r=>r.staffId!==actor||r.lessonKey!==key),{id,staffId:actor,lessonKey:key,marks:{...marks},updatedAt:now.toISOString()}]};
}
function schoolCorrectAttendance(model,{actor=null,mode='admin',delegationId=''}={},key,patch,reason,now=new Date()){
 if(mode==='delegated'&&actor!==null)return schoolDelegatedAction(model,actor,delegationId,'attendance.correct',{target:key,marks:patch,reason},now);
 if(mode!=='admin'||actor!==null)fail('Use your assigned roll or an explicitly delegated correction permission.');
 const index=schoolIndex(model),lesson=index.lessons.get(key),prior=model.attendance[key],roster=new Set((index.byClass.get(lesson?.code)||[]).map(p=>p.id));
 if(!lesson||!prior||!canMarkLesson(lesson,schoolToday(now))||!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length||Object.entries(patch).some(([id,mark])=>!roster.has(id)||!Object.hasOwn(prior,id)||!['Present','Absent','Late'].includes(mark)))fail('Correct only submitted students in a valid past or current lesson.');
 reason=caseText(reason,'Correction reason');if(Object.keys(patch).every(id=>prior[id]===patch[id]))fail('No attendance changes to correct.');
 const marks={...prior,...patch},event={lessonKey:key,schoolProfile:model.schoolProfile||null,staffId:null,mode:'admin',at:now.toISOString(),reason,before:{...prior},after:marks};
 return {...model,attendance:{...model.attendance,[key]:marks},attendanceCorrections:[...(model.attendanceCorrections||[]),event]};
}
function schoolCreateSupportTask(model,actor,studentId,note,due,now=new Date()){
 const deadline=caseDeadline(due,now),next=schoolAddSupport(model,actor,studentId,'Follow-up',note,now),r=next.support.at(-1);
 return {...next,support:[...next.support.slice(0,-1),{...r,due:deadline}]};
}
const schoolServicesUI=typeof module!=='undefined'&&module.exports?require('./student-services.js'):window.RollFlowStudentServices;
const schoolTransfer=typeof module!=='undefined'&&module.exports?require('./attendance-transfer.js'):window.RollFlowAttendanceTransfer;
function schoolOfficeData(model){return model.officeAttendance||schoolServicesUI.officeAttendanceDefaults()}
function schoolOfficeShape(data,studentIds){
 if(data===undefined)return;
 const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
 if(!object(data)||!Array.isArray(data.labels)||!Array.isArray(data.decisions)||data.followups!==undefined&&!Array.isArray(data.followups)||
  data.transfers!==undefined&&!object(data.transfers))fail('Snapshot contains invalid office attendance records.');
 for(const record of data.decisions)if(!record||!studentIds.has(record.studentId)||!schoolConfig.validDate(record.date)||
  !Array.isArray(record.revisions)||!record.revisions.length||record.revisions.some(item=>!item||!Object.hasOwn(schoolTransfer.types,item.type)||
   !Object.hasOwn(schoolTransfer.reasons,item.reason)||!Array.isArray(item.evidence)||item.evidence.some(entry=>!entry||typeof entry.key!=='string')))fail('Snapshot contains an invalid office absence decision.');
 for(const entry of data.followups||[])if(!entry||!schoolConfig.validDate(entry.date)||!studentIds.has(entry.studentId))fail('Snapshot contains an invalid office follow-up.');
 for(const [key,entry] of Object.entries(data.transfers||{}))if(!/^(day|practice)\|\d{4}-\d{2}-\d{2}$/.test(key)||
  !object(entry)||!Array.isArray(entry.batches)||!Array.isArray(entry.events)||!Array.isArray(entry.verified)||
  !object(entry.mappings)||!object(entry.destination)||!object(entry.reviewed)||entry.batches.some(batch=>!batch||!Array.isArray(batch.rows)))fail('Snapshot contains an invalid simulated transfer.');
}
function schoolOfficeProjection(vm,model,index){
 const data=schoolOfficeData(model),marks={Present:'P',Absent:'A',Late:'L'};
 const firstByLesson=new Map();
 for(const event of model.attendanceCorrections||[])if(event.before&&!firstByLesson.has(event.lessonKey))firstByLesson.set(event.lessonKey,event.before);
 vm.exceptionQueue.firstDay=[...index.byDate.keys()].sort()[0]||vm.today;
 vm.officialReviews=data.decisions.flatMap(record=>{
  const decision=record.revisions.at(-1);
  return decision.evidence.map(lesson=>({date:record.date,studentId:record.studentId,lessonKey:lesson.key,explained:decision.reason!=='U'}));
 });
 vm.officeAttendance={...data,writable:true,manageLabels:true,transfers:data.transfers||{},followups:data.followups||[],
  movements:schoolServiceArray(model,'attendanceMovements'),
  schoolDay:day=>schoolConfig.teachingDay(index.rollPlan(day),day)&&index.byDate.has(day),
  lesson(student,row){
   const receipt=model.attendanceReceipts?.[row.id];
   if(!receipt)return {};
   const staff=index.staff.get(receipt.staffId);
   return {originalMark:marks[firstByLesson.get(row.id)?.[student]]||row.mark,by:staff?staff.first+' '+staff.last:receipt.staffId,submittedAt:receipt.at};
  },
  activities:(day,student)=>schoolServiceArray(model,'activitySessions').filter(row=>row.date===day&&row.students.includes(student))
   .map(row=>({title:row.title,mark:row.receipt?.marks?.[student]}))
 };
}

function schoolAttendanceMovementAccess(model,actor,mode,now=new Date(),index=schoolIndex(model)){
 const account=index.staff.get(actor);
 if(mode!=='leadership'||!account?.changed||schoolLeadershipAssignment(model,actor,index)?.role!=='attendance-officer')return null;
 const today=schoolToday(now),students=model.students.map(p=>({id:p.id,name:p.first+' '+p.last}));
 return {actor,today,students,now:now.toISOString(),
  time:new Intl.DateTimeFormat('en-AU',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Australia/Brisbane'}).format(now),
  lessons:student=>{
   const classes=new Set((index.byStudent.get(student)||[]).map(c=>c.code));
   return (index.byDate.get(today)||[]).filter(l=>classes.has(l.code)).map(l=>({
    id:l.key,code:l.code,start:l.start,end:l.end,label:l.period+' · '+l.code
   }));
  },
  name:id=>{const p=index.students.get(id);return p?p.first+' '+p.last:id},
  records:schoolServiceArray(model,'attendanceMovements')};
}
function schoolRecordAttendanceMovement(model,actor,mode,fields,now=new Date(),id=globalThis.crypto.randomUUID()){
 const access=schoolAttendanceMovementAccess(model,actor,mode,now);
 if(!access)fail('Arrival and departure recording is available to attendance officers only.');
 const entry=schoolServicesUI.attendanceMovementRecord(access.records,fields,{...access,id});
 return {...model,attendanceMovements:[...access.records,entry]};
}

function schoolRecordAbsenceExplanation(model,options,student,fields,now=new Date()){
 const vm=schoolServiceProjection(model,'attendance',options,now);
 if(!vm)fail('This attendance workspace is unavailable.');
 const entries=schoolServicesUI.recordAbsenceExplanation(vm,student,fields,options.actor,now);
 const next={...model,absenceExplanations:[...schoolServiceArray(model,'absenceExplanations'),...entries]};
 return schoolSystemEvent(next,'Recorded absence explanation','Student attendance',entries.length+' attendance periods',now,'attendance',options.actor);
}
function schoolServiceProjection(model,kind,{actor=null,mode='admin',delegationId=''}={},now=new Date(),index=schoolIndex(model)){
 const admin=actor===null&&mode==='admin',today=schoolToday(now);let scope=null,roleModel=model;
 if(!admin){
  if(!index.staff.get(actor)?.active||!index.staff.get(actor)?.changed)return null;
  if(mode==='teacher'){const own=schoolStaffScope(model,actor,index);scope={classes:own.classes,students:own.students,lessonKeys:new Set(own.lessons.map(l=>l.key)),sections:new Set(['attendance','movements','support','classroom']),rosters:new Map([...own.classes].map(code=>[code,new Set((index.byClass.get(code)||[]).map(p=>p.id))]))}}
  else if(mode==='leadership')scope=schoolLeadershipScope(model,actor,index);
  else if(mode==='delegated'){const c=schoolDelegatedContext(model,actor,delegationId,now,index);scope=c?.scope;roleModel=c?.roleView}
  if(!scope)return null;
  const classroom=['principal','deputy','hod','ylc'].includes(scope.assignment?.role);
  if(kind==='classroom'?!scope.sections.has('classroom')&&!classroom:!scope.sections.has(kind))return null;
 }
 const ids=new Set(admin?model.students.map(p=>p.id):scope.students),codes=new Set(admin?model.classes.map(c=>c.code):scope.classes),keys=new Set(admin?model.lessons.map(l=>l.key):scope.lessonKeys),names=new Map(model.students.filter(p=>ids.has(p.id)).map(p=>[p.id,p.first+' '+p.last]));
 const name=id=>names.get(id)||id,staff=id=>{const p=index.staff.get(id);return p?p.first+' '+p.last:id===null?'Administrator':id||'Unassigned'},act=(id,target,label)=>({id,target,label});
 const vm={kind,contextLabel:admin?'Imported school · administrator':mode==='teacher'?'Imported school · teaching allocations':'Imported school · selected responsibility',views:{},metrics:[],today};
 const view=(label,headers,rows,actions=false)=>({label,headers,rows,actions});
 const row=(id,date,status,cells,actions=[])=>({id,date,status,cells,search:[...cells,id],actions});
 const lessons=model.lessons.filter(l=>keys.has(l.key)&&(kind!=='attendance'||index.attendanceFor(l))),allowedStudents=l=>index.attendanceRoster(l).filter(p=>ids.has(p.id));
 if(kind==='attendance'){
  const rolls=lessons.map(l=>{const marks=model.attendance[l.key],counts={Present:0,Absent:0,Late:0};if(marks)for(const p of allowedStudents(l))if(Object.hasOwn(counts,marks[p.id]))counts[marks[p.id]]++;const status=marks?'Submitted':l.date>today?'Future':l.date===today&&now.getTime()<schoolRollDue(model,l,index.attendanceFor(l))?'Pending':'Not submitted';const actions=[];
   if(mode==='teacher'&&schoolLessonOwner(model,l,index)===actor)actions.push(act('open-roll',l.key,index.attendanceFor(l).kind==='verification'?'Verify attendance evidence':'Open roll'));
   if(marks&&l.date<=today&&(admin||mode==='delegated'&&schoolCanDelegate(model,actor,delegationId,'attendance.correct',l.key,now,index)))actions.push(act('correct',l.key,'Correct submitted roll'));
   return row(l.key,l.date,status,[l.date,l.code,schoolRollLabel(index,l),status,counts.Present,counts.Late,counts.Absent],actions);
  });
  const aggregate=(group,label)=>{const map=new Map();for(const l of lessons.filter(l=>model.attendance[l.key]))for(const p of allowedStudents(l)){const mark=model.attendance[l.key]?.[p.id];if(!['Present','Absent','Late'].includes(mark))continue;const id=group==='student'?p.id:l.code;if(!map.has(id))map.set(id,{P:0,A:0,L:0});map.get(id)[{Present:'P',Absent:'A',Late:'L'}[mark]]++}return view(label,[group==='student'?'Student':'Class','Present','Late','Absent','Attendance'],[...map].map(([id,c])=>row(id,'','Submitted',[group==='student'?name(id)+' · '+id:id,c.P,c.L,c.A,((c.P+c.L)*100/(c.P+c.L+c.A)).toFixed(1)+'%'])))};
  const draft=schoolServiceArray(model,'attendanceDrafts').filter(r=>index.attendanceFor(index.lessons.get(r.lessonKey))&&keys.has(r.lessonKey)&&(admin||mode==='teacher'&&r.staffId===actor)&&!model.attendance[r.lessonKey]).map(r=>{const l=index.lessons.get(r.lessonKey);return row(r.id,l.date,'Draft',[l.date,l.code,l.period,staff(r.staffId),Object.keys(r.marks).filter(id=>ids.has(id)).length],mode==='teacher'?[act('open-roll',l.key,'Resume draft')]:[])});
  const corrections=[];for(const [i,r]of (model.attendanceCorrections||[]).entries()){if(!keys.has(r.lessonKey))continue;const l=index.lessons.get(r.lessonKey);for(const id of Object.keys(r.after||{})){if(!ids.has(id)||r.before?.[id]===r.after[id])continue;corrections.push(row(String(i)+id,l.date,'Corrected',[r.at,l.code,name(id),r.before[id],r.after[id],admin||r.staffId===actor?r.reason:'Reason restricted']))}}
  vm.views={daily:view('Class rolls',['Date','Class','Period','Status','Present','Late','Absent'],rolls,true),classes:aggregate('class','Class attendance'),students:aggregate('student','Student attendance'),missing:view('Missing rolls',['Date','Class','Period','Status','Present','Late','Absent'],rolls.filter(r=>r.status==='Not submitted'),true),drafts:view('Drafts',['Date','Class','Period','Saved by','Marked students'],draft,true),corrections:view('Correction history',['Recorded','Class','Student','Before','After','Reason'],corrections)};
  const eligibleRosters=new Map([...codes].map(code=>[code,(index.byClass.get(code)||[]).filter(p=>ids.has(p.id)).map(p=>p.id)])),rollMap=new Map(rolls.map(r=>[r.id,r]));
  vm.attendanceData={students:model.students.filter(p=>ids.has(p.id)).map(p=>({id:p.id,name:name(p.id),year:p.year})),classes:model.classes.filter(c=>codes.has(c.code)).map(c=>({code:c.code,subject:c.subject,year:c.year,studentIds:eligibleRosters.get(c.code)||[]})),records:lessons.map(l=>({id:l.key,date:l.date,code:l.code,period:l.period,rollLabel:schoolRollLabel(index,l),start:l.start,end:l.end,status:rollMap.get(l.key).status,actions:rollMap.get(l.key).actions,marks:model.attendance[l.key]?Object.fromEntries(allowedStudents(l).map(p=>p.id).filter(id=>['Present','Absent','Late'].includes(model.attendance[l.key]?.[id])).map(id=>[id,({Present:'P',Absent:'A',Late:'L'})[model.attendance[l.key][id]]])):{}}))};
  if(admin||['leadership','delegated'].includes(mode)&&['office','attendance-officer','principal','deputy','hod','ylc'].includes(scope.assignment?.role)){
   vm.exceptionQueue={periods:Object.fromEntries(lessons.map(l=>[l.period,{start:l.start}])),roster:lesson=>allowedStudents(index.lessons.get(lesson.id)).map(student=>student.id),movements:schoolServiceArray(model,'attendanceMovements')};
  }
  const writable=admin||mode==='leadership'&&scope.assignment?.role==='attendance-officer'||mode==='delegated'&&scope.assignment.grants.includes('attendance.explain');
  vm.absenceRecord={writable,canWrite:r=>writable&&keys.has(r.id),enrolled:(id,r)=>allowedStudents(index.lessons.get(r.id)).some(student=>student.id===id),explanations:schoolServiceArray(model,'absenceExplanations'),start:r=>index.lessons.get(r.id)?.start||'',name:staff};
  if(admin&&model.schoolConfigurations)schoolOfficeProjection(vm,model,index);
  for(const r of draft){const record=schoolServiceArray(model,'attendanceDrafts').find(d=>d.id===r.id),l=index.lessons.get(record?.lessonKey);r.meta={classCode:l?.code,studentIds:Object.keys(record?.marks||{}).filter(id=>ids.has(id))}}
  vm.metrics=[['Submitted rolls',rolls.filter(r=>r.status==='Submitted').length],['Missing rolls',rolls.filter(r=>r.status==='Not submitted').length],['Drafts',draft.length],['Corrections',corrections.length]];vm.workflowLabel='Mark & review';
  if(!admin&&mode!=='teacher'){delete vm.views.drafts;vm.metrics=vm.metrics.filter(([label])=>label!=='Drafts')}
 }else if(kind==='movements'){
  const schoolwide=mode==='teacher',overdueAfter=schoolAlertSettings(model).movementMinutes;
  const passes=(model.movements||[]).filter(p=>ids.has(p.studentId)||schoolwide&&!p.returnedAt&&index.students.has(p.studentId));
  const rows=passes.map(p=>{
   const status=p.returnedAt?'Returned':'Out',minutes=schoolServicesUI.elapsed(p.departedAt,p.returnedAt,now.getTime());
   const flagged=(status==='Out'&&p.date<today)||(minutes!==null&&minutes>overdueAfter);
   const departure=schoolServicesUI.movementTime(p.departedAt),elapsed=minutes===null?'Not recorded':minutes+' min';
   const ownPass=schoolwide&&p.staffId===actor,student=index.students.get(p.studentId);
   const canReturn=status==='Out'&&(admin||ownPass&&ids.has(p.studentId)||mode==='delegated'&&schoolCanDelegate(model,actor,delegationId,'movement.return',p.id,now,index));
   const r=row(p.id,p.date,status,[name(p.studentId)+' · '+p.studentId,p.date,p.period,p.destination,departure,p.returnedAt?schoolServicesUI.movementTime(p.returnedAt):'—',p.code||'Not recorded',staff(p.staffId),elapsed,flagged?'Overdue':'—',status],canReturn?[act('return-pass',p.id,'Mark returned')]:[]);
   r.meta={studentId:p.studentId,classCode:p.code,destination:p.destination,staffId:p.staffId,departedAt:p.departedAt,departure,elapsed,flagged,ownPass,schoolwideName:ids.has(p.studentId)?'':student.first+' '+student.last};
   return r;
  }).sort((a,b)=>b.date.localeCompare(a.date)||(Date.parse(b.meta.departedAt)||0)-(Date.parse(a.meta.departedAt)||0));
  const movementHeaders=['Student','Date','Period','Destination','Departure','Return','Class','Issued by','Time out','Exception','Status'];
  const history=rows.filter(r=>ids.has(r.meta.studentId));
  vm.movementWorkspace={canIssue:schoolwide&&lessons.some(l=>l.date===today),schoolwide,manageDestinations:admin};
  vm.views={
   active:view('Currently out',['Student','Destination','Left at','Time out'],schoolServicesUI.movementLiveRows(rows,today),true),
   history:view('Movement history',movementHeaders,history,true),
   ...(mode!=='teacher'?{destinations:view('Destinations',['Destination'],schoolDestinations(model).map(d=>row(d,'','Available',[d])))}:{}),
   exceptions:view('Exceptions',movementHeaders,history.filter(r=>r.status==='Out'&&r.meta.flagged),true)
  };
 }else if(kind==='classroom'){
  const records=schoolServiceArray(model,'classroomRecords').filter(r=>ids.has(r.studentId)&&codes.has(r.classCode));
  vm.views.records=view('Classroom records',['Date','Student','Class','Action','Status','Note'],records.map(r=>row(r.id,r.date,r.status,[r.date,name(r.studentId)+' · '+r.studentId,r.classCode,r.kind,r.status,admin||mode==='teacher'&&r.staffId===actor?r.note:'Note restricted'],r.kind==='Follow-up'&&r.status==='Open'&&(admin||mode==='teacher'&&r.staffId===actor)?[act('complete-classroom',r.id,'Complete follow-up')]:[])),true);
  const classroomById=new Map(records.map(r=>[r.id,r]));for(const r of vm.views.records.rows){const record=classroomById.get(r.id);r.meta={studentId:record.studentId,classCode:record.classCode};if(mode==='teacher'&&scope.students.has(record.studentId)){r.actions.push(act('prepare-referral',record.studentId,'Prepare referral'),act('prepare-followup',record.studentId,'Prepare support follow-up'))}}
  vm.views.behaviour=view('Behaviour Records',vm.views.records.headers,vm.views.records.rows.filter(r=>classroomById.get(r.id)?.kind==='Behaviour concern'),true);
  const classes=model.classes.filter(c=>codes.has(c.code));vm.views['class-lists']={...view('Class lists',['Class','Student','Student ID','Year'],classes.flatMap(c=>(index.byClass.get(c.code)||[]).filter(p=>ids.has(p.id)).map(p=>row(c.code+p.id,'','Current',[c.code,p.first+' '+p.last,p.id,p.year===0?'Prep':p.year])))),download:true};
  vm.views.classes=view(mode==='teacher'?'My Classes':'Accessible Classes',['Class','Subject','Authorised students'],classes.map(c=>row(c.code,'','Current',[c.code,c.subject||'Not recorded',(index.byClass.get(c.code)||[]).filter(p=>ids.has(p.id)).length],(admin||mode==='teacher'||scope.sections.has('timetable'))?[act('class-profile',c.code,'Class profile')]:[])),true);vm.workflowLabel='Classroom Actions';
  for(const r of vm.views['class-lists'].rows)r.meta={classCode:r.cells[0],studentId:r.cells[2],year:index.students.get(r.cells[2])?.year};
  const plans=schoolServiceArray(model,'seatingPlans');vm.seating={classes:classes.filter(c=>(index.byClass.get(c.code)||[]).length&&(index.byClass.get(c.code)||[]).every(p=>ids.has(p.id))).map(c=>{const own=mode==='teacher',plan=plans.filter(r=>r.classCode===c.code&&(!own||r.staffId===actor)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0];return {code:c.code,students:(index.byClass.get(c.code)||[]).map(p=>({id:p.id,name:p.first+' '+p.last})).sort((a,b)=>a.name.localeCompare(b.name)),plan:plan?{...plan,ownerName:staff(plan.staffId)}:null,canEdit:own&&scope.classes.has(c.code)}})};
  vm.metrics=[['Classes',classes.length],['Authorised students',ids.size],['Classroom records',records.length],['Open follow-ups',records.filter(r=>r.kind==='Follow-up'&&r.status==='Open').length]];vm.workflowLabel='Classroom Actions';
 }else if(kind==='support'){
  const cases=mode==='delegated'?(model.support||[]).filter(r=>ids.has(r.studentId)).map(r=>({id:r.id,studentId:r.studentId,kind:r.kind,status:r.status,at:r.at,caseStatus:schoolCaseState(r),priority:r.priority,due:r.due,ownerId:r.ownerId})):schoolCaseProjection(model,actor,mode,index);
  const rows=cases.map(r=>row(r.id,(r.at||'').slice(0,10),r.caseStatus||r.status,[name(r.studentId)+' · '+r.studentId,r.kind,r.caseStatus||r.status,r.priority||'—',r.due||'Not scheduled',r.note===undefined?'Note restricted':r.note],r.canComplete?[act('complete-support',r.id,'Complete')]:r.kind==='Referral'?[act('case-work',r.id,'Open case work')]:[]));
  const headers=['Student','Type','Status','Priority','Follow-up','Note'];const active=r=>!['Complete','Resolved'].includes(r.status),byId=id=>cases.find(r=>r.id===id);
  vm.views={caseload:view('My caseload',headers,rows.filter(r=>byId(r.id).ownerId===actor&&actor!==null),true),observations:view('Observations',headers,rows.filter(r=>byId(r.id).kind==='Observation'),true),referrals:view('Referrals',headers,rows.filter(r=>byId(r.id).kind==='Referral'),true),tasks:view('Support tasks',headers,rows.filter(r=>byId(r.id).kind==='Follow-up'),true),followups:view('Due follow-ups',headers,rows.filter(r=>active(r)&&byId(r.id).due&&byId(r.id).due<=today),true),resolved:view('Resolved records',headers,rows.filter(r=>!active(r)),true)};
  const caseMap=new Map(cases.map(r=>[r.id,r])),sourceCaseMap=new Map((model.support||[]).map(r=>[r.id,r]));for(const r of rows){const record=caseMap.get(r.id);r.meta={studentId:record.studentId,ownerId:record.ownerId||'',priority:record.priority||'',due:record.due||'',resolvedAt:sourceCaseMap.get(r.id)?.resolvedAt||''};r.cells.push(record.ownerId?staff(record.ownerId):'Unassigned');r.search=[...r.cells]}
  headers.push('Case owner');
  const assigned=rows.filter(r=>r.meta.ownerId&&active(r)),overdue=rows.filter(r=>active(r)&&r.meta.due&&r.meta.due<today);
  vm.views.assigned=view('Assigned records',headers,assigned,true);vm.views.overdue=view('Overdue work',headers,overdue,true);
  vm.views.open=view('Open referrals',headers,vm.views.referrals.rows.filter(active),true);vm.views.outstanding=view('Outstanding follow-ups',headers,rows.filter(r=>active(r)&&caseMap.get(r.id)?.kind==='Follow-up'),true);const recentFrom=new Date(now.getTime()-6*86400000);vm.views.recent=view('Recently resolved (7 calendar days)',headers,vm.views.resolved.rows.filter(r=>r.meta.resolvedAt&&r.meta.resolvedAt.slice(0,10)>=schoolToday(recentFrom)&&r.meta.resolvedAt.slice(0,10)<=today),true);

  vm.metrics=[['Open records',rows.filter(active).length],['Referrals',cases.filter(r=>r.kind==='Referral').length],['Due follow-ups',vm.views.followups.rows.length],['Resolved',vm.views.resolved.rows.length]];vm.workflowLabel='Case work';
 }else return null;
 const allRows=[...new Map((kind==='movements'?[vm.views.history]:Object.values(vm.views)).flatMap(v=>v.rows).map(r=>[r.id,r])).values()],options=(key,label)=>[...new Set(allRows.map(r=>r.meta?.[key]).filter(v=>v!==undefined&&v!==null&&v!==''))].map(v=>[String(v),label?label(v):String(v)]);
 const directoryIds=admin||mode==='teacher'||scope.sections.has('students')?ids:new Set();vm.profileStudentIds=[...directoryIds];vm.profileClassCodes=admin||mode==='teacher'||scope.sections.has('timetable')?[...codes]:[];
 if(kind!=='attendance')vm.filterOptions={...(kind==='support'?{owner:options('ownerId',staff),priority:options('priority')}:{classFilter:options('classCode')}),student:options('studentId',id=>name(id)+' · '+id),...(kind==='movements'?{destination:options('destination'),issuer:options('staffId',staff)}:{})};
 if(kind==='classroom')vm.views['class-lists'].actions=true;
 return vm;
}
const schoolOps=typeof module!=='undefined'&&module.exports?require('./operations-workspaces.js'):window.RollFlowOperations;
function schoolOperationContext(model,{actor=null,mode='admin',delegationId=''}={},now=new Date(),index=schoolIndex(model)){
 const admin=actor===null&&mode==='admin';if(admin)return {admin,actor,mode,index,roleModel:model,scope:null,sections:new Set(['attendance','students','support','movements','workforce','timetable']),role:'admin'};
 if(!index.staff.get(actor)?.active||!index.staff.get(actor)?.changed)return null;
 let scope,roleModel=model;
 if(mode==='teacher'){const own=schoolStaffScope(model,actor,index);scope={students:own.students,classes:own.classes,lessonKeys:new Set(own.lessons.map(l=>l.key)),staffIds:new Set([actor]),sections:new Set(['attendance','support','movements','timetable'])}}
 else if(mode==='leadership')scope=schoolLeadershipScope(model,actor,index);
 else if(mode==='delegated'){const c=schoolDelegatedContext(model,actor,delegationId,now,index);scope=c?.scope;roleModel=c?.roleView}
 if(!scope)return null;
 return {admin,actor,mode,index,roleModel,scope,sections:scope.sections,role:scope.assignment?.role||'teacher'};
}
function schoolOperationAlerts(model,options,now=new Date()){
 const c=schoolOperationContext(model,options,now);if(!c)return [];
 if(c.mode!=='delegated')return schoolOperationalAlerts(model,c.actor,c.mode,now,c.index);
 const mode='delegated:'+options.delegationId,roleModel={...c.roleModel,alertAcknowledgements:(model.alertAcknowledgements||[]).filter(a=>a.actor===c.actor&&a.mode===mode).map(a=>({...a,mode:'leadership'}))};
 return schoolOperationalAlerts(roleModel,c.actor,'leadership',now,c.index);
}
function schoolNotificationSummary(model,options,now=new Date(),index=schoolIndex(model)){
 const c=schoolOperationContext(model,options,now,index);if(!c)return null;
 const alerts=schoolOperationAlerts(model,options,now).filter(a=>!a.acknowledgedAt).length;
 const notices=schoolOps.visible(schoolServiceArray(model,'notices'),c.actor,schoolToday(now),c.admin).filter(n=>n.status==='Active'&&!n.acknowledgedAt).length;
 return {alerts,notices,total:alerts+notices};
}
function schoolNoticeAction(model,options,action,input,now=new Date()){
 const c=schoolOperationContext(model,options,now);if(!c)fail('The current responsibility is unavailable.');
 const rows=schoolServiceArray(model,'notices'),identities=model.staff.map(p=>p.id),today=schoolToday(now);schoolOps.validate(rows,identities);
 let notices;
 if(action==='publish'){if(!c.admin)fail('Only the fictional administrator may publish notices.');notices=schoolOps.create(rows,input,identities,today,now)}
 else if(action==='withdraw'){if(!c.admin)fail('Only the fictional administrator may withdraw notices.');notices=schoolOps.withdraw(rows,input.id,now)}
 else if(action==='acknowledge'){if(c.admin)fail('Use a staff identity to acknowledge a notice.');notices=schoolOps.acknowledge(rows,c.actor,today,input.id,now)}else fail('Unsupported notice action.');
 return {...model,notices};
}
function schoolOperationAcknowledge(model,options,id,now=new Date()){
 const c=schoolOperationContext(model,options,now),r=schoolOperationAlerts(model,options,now).find(r=>r.id===id&&!r.acknowledgedAt);if(!c||!r)fail('Alert is unavailable or already acknowledged.');
 if(c.mode!=='delegated')return schoolAcknowledgeAlert(model,c.actor,c.mode,r.id,r.signature,now);
 const mode='delegated:'+options.delegationId;
 return {...model,alertAcknowledgements:[...(model.alertAcknowledgements||[]).filter(a=>!(a.actor===c.actor&&a.mode===mode&&a.id===id)),{actor:c.actor,mode,id,signature:r.signature,at:now.toISOString()}]};
}
function schoolOperationsProjection(model,kind,options={},now=new Date(),selected='',index=schoolIndex(model)){
 const c=schoolOperationContext(model,options,now,index);if(!c)return null;
 const {admin,actor,mode,scope,sections,role}=c,today=schoolToday(now),day=validDashboardDate(selected)?selected:today,has=k=>admin||sections.has(k),keys=new Set(admin?model.lessons.map(l=>l.key):scope.lessonKeys),ids=new Set(admin?model.students.map(p=>p.id):scope.students),staffIds=new Set(admin?model.staff.map(p=>p.id):scope.staffIds),lessons=model.lessons.filter(l=>keys.has(l.key)),daily=lessons.filter(l=>l.date===day);
 const workforce=has('workforce'),reports=admin||mode!=='teacher'&&['principal','deputy','hod','ylc','business'].includes(role);
 if(kind==='workforce'&&!workforce&&mode!=='teacher'||kind==='reports'&&!reports||!['dashboard','workforce','alerts','reports'].includes(kind))return null;
 const name=id=>{const p=index.staff.get(id);return p?p.first+' '+p.last:id||'Unassigned'},student=id=>{const p=index.students.get(id);return p?p.first+' '+p.last:id},row=(id,date,status,cells,actions=[])=>({id,date,status,cells,search:[...cells],actions}),view=(label,headers,rows,actions=false)=>({label,headers,rows,actions}),go=target=>({id:'navigate',target,label:'Open workspace'});
 const titles={dashboard:role==='teacher'?'My dashboard':(LEADERSHIP_ROLES[role]?.label||'School')+' operational summary',workforce:'Relief & Workforce',alerts:'Staff updates',reports:'Reports & Analytics'};
 const vm={summaryInWorkflow:admin&&kind==='dashboard',kind,title:titles[kind],today,day,contextLabel:'Imported school · '+(admin?'administrator':mode==='delegated'?'selected delegated responsibility':mode==='teacher'?'own allocations':LEADERSHIP_ROLES[role].label)+' · '+day,workflowLabel:kind==='alerts'?'Notices & settings':kind==='reports'?'Report guide':'Current workflows',metrics:[],views:{}};
 const alerts=schoolOperationAlerts(model,options,now),notices=schoolOps.visible(schoolServiceArray(model,'notices'),actor,today,admin),openNotices=notices.filter(n=>n.status==='Active'&&!n.acknowledgedAt);
 const safeMarks=l=>Object.entries(model.attendance[l.key]||{}).filter(([id,m])=>ids.has(id)&&['Present','Absent','Late'].includes(m));
 const count=ls=>{const v={Present:0,Absent:0,Late:0,total:0};for(const l of ls)for(const [,m]of safeMarks(l)){v[m]++;v.total++}return v},rate=v=>v.total?((v.Present+v.Late)*100/v.total).toFixed(1)+'%':'Not recorded';
 const counts=count(daily),lessonGroups=new Map();for(const l of lessons){const k=l.date+'|'+l.code;if(!lessonGroups.has(k))lessonGroups.set(k,[]);lessonGroups.get(k).push(l)}
 if(kind==='dashboard'){
  if(has('timetable'))vm.metrics.push(['Lessons on selected day',daily.length]);if(has('attendance'))vm.metrics.push(['Submitted rolls',daily.filter(l=>model.attendance[l.key]).length],['Attendance on selected day',rate(counts)]);
  if(workforce)vm.metrics.push(['Cover required',daily.filter(l=>schoolNeedsCover(model,l,index)&&!schoolCover(model,l.key,index)).length]);vm.metrics.push(['Unacknowledged alerts',alerts.filter(a=>!a.acknowledgedAt).length],['Unread notices',openNotices.length]);
  vm.metricLinks=[...(has('timetable')?[{tab:'lessons'}]:[]),...(has('attendance')?[{action:'navigate',target:'attendance'},{action:'navigate',target:'attendance'}]:[]),...(workforce?[{action:'navigate',target:'workforce'}]:[]),{tab:'queue'},{action:'navigate',target:'alerts'}];
  vm.views.queue=view('Requires attention',['Area','Item','Detail'],[...alerts.filter(a=>!a.acknowledgedAt).map(a=>({...row(a.id,today,a.severity,[a.section,a.title,a.detail],[{id:'review-issue',target:a.id,label:'Review exact issue'}]),meta:{category:a.section,issueTarget:a.section}})),...openNotices.map(n=>({...row(n.id,n.start,'Notice',['Notice',n.title,n.body],[go('alerts')]),meta:{category:'Notice'}}))],true);
  vm.views.lessons=view('Today’s lessons',['Date','Period','Class','Time','Room','Roll'],daily.map(l=>row(l.key,l.date,model.attendance[l.key]?'Submitted':'Scheduled',[l.date,l.period,l.code,l.start+'–'+l.end,l.room,has('attendance')?(model.attendance[l.key]?'Submitted':!index.attendanceFor(l)?'No roll required':l.date>today?'Future':'Not submitted'):'Not available'])));
  const directory=[],entry=(type,id,label,detail,target)=>directory.push({key:JSON.stringify([type,id]),label,detail,target});
  for(const p of model.students)if(ids.has(p.id))entry('student',p.id,p.first+' '+p.last,'Student · '+p.id+(p.group?' · '+p.group:''),'students');
  if(has('timetable'))for(const c0 of model.classes)if(admin||scope.classes.has(c0.code))entry('class',c0.code,c0.code,'Class · '+c0.subject+' · '+(c0.year===0?'Prep':'Year '+c0.year),'classes');
  if(workforce)for(const id of staffIds){const p=index.staff.get(id);if(p)entry('staff',id,p.first+' '+p.last,'Staff · '+(p.staffCode||id),'staff')}
  if(has('timetable'))for(const room of [...new Set(lessons.map(l=>l.room).filter(Boolean))])entry('room',room,room,'Room · authorised timetable','timetable');
  vm.directory=directory;vm.quickActions=[...(has('timetable')?[{label:'Open Daily Schedule',target:'schedule'}]:[]),...(has('attendance')?[{label:'Review attendance',target:'attendance'}]:[]),...(workforce?[{label:'Review workforce',target:'workforce'}]:[]),{label:'Open staff updates',target:'alerts'}];
 }else if(kind==='workforce'){
  const visibleLessons=mode==='teacher'?lessons.filter(l=>schoolLessonOwner(model,l,index)===actor):lessons;
  const covers=(model.reliefAssignments||[]).filter(a=>keys.has(a.lessonKey)&&(workforce||a.reliefId===actor)),absences=(model.absences||[]).filter(a=>staffIds.has(a.staffId)&&(workforce||a.staffId===actor));
  vm.metrics=[['Lessons selected day',visibleLessons.filter(l=>l.date===day).length],['Active cover',covers.filter(a=>a.date===day&&!a.cancelledAt).length],['Active absences',absences.filter(a=>a.date===day&&!a.cancelledAt).length]];
  const rows=visibleLessons.map(l=>{const cover=schoolCover(model,l.key,index),status=cover?'Covered':schoolNeedsCover(model,l,index)?'Cover required':'Allocated';return row(l.key,l.date,status,[l.date,l.period,l.code,name(l.staff),name(schoolLessonOwner(model,l,index)),status])});
  vm.views.allocations=view('Lesson allocations',['Date','Period','Class','Original staff','Allocated staff','Status'],rows);
  if(workforce)vm.views.uncovered=view('Uncovered lessons',['Date','Period','Class','Original staff','Allocated staff','Status'],rows.filter(r=>r.status==='Cover required'));
  vm.views.absences=view('Staff absences',['Date','Staff','Status'],absences.map(a=>row(a.id,a.date,a.cancelledAt?'Restored':'Absent',[a.date,name(a.staffId),a.cancelledAt?'Restored':'Absent'])));
  if(workforce)vm.views.availability=view('Staff availability & workload',['Date','Staff','Status','Own lessons','Relief lessons','Total load'],model.staff.filter(p=>staffIds.has(p.id)).map(p=>{const own=daily.filter(l=>l.staff===p.id&&schoolLessonOwner(model,l,index)===p.id).length,relief=daily.filter(l=>l.staff!==p.id&&schoolLessonOwner(model,l,index)===p.id).length,total=own+relief;return {...row(p.id,day,!p.active?'Inactive':schoolAbsence(model,p.id,day,index)?'Absent':total>=5?'High load':'Available',[day,name(p.id),!p.active?'Inactive':schoolAbsence(model,p.id,day,index)?'Absent':total>=5?'Allocated · high load':'Active',own,relief,total]),meta:{staffId:p.id,workload:total}}}));
  vm.views.history=view('Allocation history',['Date','Class','Cover staff','Recorded','Cancelled'],covers.map(a=>row(a.id,a.date,a.cancelledAt?'Cancelled':'Allocated',[a.date,index.lessons.get(a.lessonKey)?.code||'Archived',name(a.reliefId),a.at,a.cancelledAt||'—'])));
  vm.metricLinks=[{tab:'allocations'},{tab:'allocations',status:'Covered'},{tab:'absences',status:'Absent'}];
 }else if(kind==='alerts'){
  vm.staffUpdates={manage:admin,refresh:mode!=='delegated'};
  const alertRows=alerts.map(a=>({...row(a.id,today,a.acknowledgedAt?'Acknowledged':a.severity,[a.severity,a.section,a.title,a.detail,a.acknowledgedAt||'Not acknowledged'],[...(a.acknowledgedAt?[]:[{id:'ack-alert',label:'Acknowledge'}]),{id:'review-issue',target:a.id,label:'Review issue'}]),meta:{category:a.section,issueTarget:a.section,update:schoolOps.alertUpdate(a)}}));
  vm.metrics=[['Active alerts',alerts.length],['Requires acknowledgement',alerts.filter(a=>!a.acknowledgedAt).length],['Active notices',notices.filter(n=>n.status==='Active').length]];
  vm.metricLinks=[{tab:'all'},{tab:'action'},{tab:'notices',status:'Active'}];vm.filterOptions={category:[...new Set(alertRows.map(r=>r.meta.category))].sort()};
  vm.views.all=view('All alerts',['Severity','Category','Alert','Detail','Acknowledged'],alertRows,true);vm.views.action=view('Requires action',['Severity','Category','Alert','Detail','Acknowledged'],alertRows.filter(r=>r.status!=='Acknowledged'),true);
  vm.views.notices=view('Notices',['Title','Message','From','Until','Status','Acknowledged'],notices.map(n=>({...row(n.id,n.start,n.status,[n.title,n.body,n.start,n.end,n.status,n.acknowledgedAt||'Not acknowledged'],admin&&n.status!=='Withdrawn'?[{id:'withdraw-notice',label:'Withdraw'}]:!admin&&n.status==='Active'&&!n.acknowledgedAt?[{id:'ack-notice',label:'Mark as read'}]:[]),meta:{update:schoolOps.noticeUpdate(n)}})),true);
  vm.views.acknowledged=view('Acknowledged',['Type','Item','Acknowledged'],[...alerts.filter(a=>a.acknowledgedAt).map(a=>row(a.id,today,'Acknowledged',['Alert',a.title,a.acknowledgedAt])),...notices.filter(n=>n.acknowledgedAt).map(n=>row(n.id,n.start,'Acknowledged',['Notice',n.title,n.acknowledgedAt]))]);
  const confirmed=(model.reliefAssignments||[]).filter(a=>{
   const l=index.lessons.get(a.lessonKey);
   return !a.cancelledAt&&l&&keys.has(l.key)&&(admin||mode==='teacher'&&(l.staff===actor||a.reliefId===actor)||mode!=='teacher'&&workforce);
  }).map(a=>{
   const l=index.lessons.get(a.lessonKey),title='Relief cover confirmed for '+l.code,summary=l.date+' · '+l.period+' · '+l.room;
   return {...row('cover:'+a.id,l.date,'Allocated',[title,summary]),meta:{update:{category:'Relief cover',title,summary,detail:name(a.reliefId)+' is covering this lesson.',at:a.at,status:'Allocated'}}};
  });
  vm.views.updates=view('Other updates',[],confirmed);
 }else if(kind==='reports'){
  const attendance=has('attendance')?schoolServiceProjection(model,'attendance',options,now,index)?.attendanceData:null;
  const events=[];
  if(workforce){
   for(const a of model.absences||[])if(staffIds.has(a.staffId))events.push({id:'absence:'+a.id,date:a.date,area:'workforce',type:'Staff absence',status:a.cancelledAt?'Cancelled':'Recorded',reference:a.id||a.staffId,meta:{}});
   for(const a of model.reliefAssignments||[]){const l=index.lessons.get(a.lessonKey);if(l&&keys.has(l.key))events.push({id:'cover:'+a.id,date:l.date,area:'workforce',type:'Relief allocation',status:a.cancelledAt?'Cancelled':'Allocated',reference:a.id||l.key,meta:{classCode:l.code,year:String(index.classes.get(l.code)?.year??''),subject:index.classes.get(l.code)?.subject||''}});}
  }
  if(workforce){for(const l of lessons)events.push({id:'lesson:'+l.key,date:l.date,area:'workforce',type:'Lesson allocation',status:schoolNeedsCover(model,l,index)&&!schoolCover(model,l.key,index)?'Uncovered':schoolCover(model,l.key,index)?'Covered':'Allocated',reference:l.code+' · '+l.period,meta:{classCode:l.code,year:String(index.classes.get(l.code)?.year??''),subject:index.classes.get(l.code)?.subject||''}});}
  if(has('support'))for(const r of model.support||[])if(ids.has(r.studentId))events.push({id:'support:'+r.id,date:r.at&&Number.isFinite(Date.parse(r.at))?schoolToday(new Date(r.at)):r.date||'',area:'support',type:r.kind,status:schoolCaseState(r)||r.status,reference:r.id,meta:{studentId:r.studentId,year:String(index.students.get(r.studentId)?.year??'')}});
  vm.reportData={attendance,events};
  vm.metrics=[['Report date',day],...(has('attendance')?[['Submitted marks',counts.total],['Attendance',rate(counts)]]:[]),['In-scope lessons',daily.length]];
  const download=v=>({...v,download:true,downloadLabel:'Download filtered report CSV',filename:'rollflow-scoped-report.csv'});
  if(has('attendance')){
   vm.views.attendance=download(view('Attendance report',['Date','Class','Submitted rolls','Present','Absent','Late','Attendance'],[...lessonGroups].map(([k,ls])=>{const [d,code]=k.split('|'),v=count(ls);return row(k,d,'Summary',[d,code,ls.filter(l=>model.attendance[l.key]).length,v.Present,v.Absent,v.Late,rate(v)])})));
   vm.views.students=download(view('Student attendance',['Date','Student','ID','Present','Absent','Late','Attendance'],[...ids].map(id=>{const v={Present:0,Absent:0,Late:0,total:0};for(const l of daily)for(const [sid,m]of safeMarks(l))if(id===sid){v[m]++;v.total++}return row(id,day,'Summary',[day,student(id),id,v.Present,v.Absent,v.Late,rate(v)])})));
  }
  if(workforce)vm.views.workforce=download(view('Workforce report',['Date','Lessons','Covered','Uncovered','Absences'],[...new Set(lessons.map(l=>l.date))].sort().map(d=>{const ls=lessons.filter(l=>l.date===d);return row(d,d,'Summary',[d,ls.length,ls.filter(l=>schoolCover(model,l.key,index)).length,ls.filter(l=>schoolNeedsCover(model,l,index)&&!schoolCover(model,l.key,index)).length,(model.absences||[]).filter(a=>a.date===d&&!a.cancelledAt&&staffIds.has(a.staffId)).length])})));
  if(has('support'))vm.views.support=download(view('Support summary',['Type','Status','Count'],Object.entries((model.support||[]).filter(r=>ids.has(r.studentId)).reduce((a,r)=>{const k=r.kind+'|'+(schoolCaseState(r)||r.status);a[k]=(a[k]||0)+1;return a},{})).map(([k,n])=>row(k,'','Summary',[...k.split('|'),n]))));
 }
 return vm;
}

const schoolBrand=typeof module!=='undefined'&&module.exports?require('./rollflow-brand.js'):window.RollFlowBrand;
const schoolSystem=typeof module!=='undefined'&&module.exports?require('./system-workspaces.js'):window.RollFlowSystemWorkspaces;
function schoolSystemAdmin(options){if(options?.actor!==null||options?.mode!=='admin')fail('Administrator context is required for this system workspace.')}
function schoolSystemEvent(model,action,subject,detail='',now=new Date(),category='operations',actor=null){
 const rows=schoolServiceArray(model,'systemActivity'),sequence=(model.systemSequence||0)+1;if((!Number.isSafeInteger(sequence)||sequence<1))fail('System activity sequence is invalid.');
 const at=now.toISOString(),record={id:'system:'+sequence,at,actor,action:String(action).slice(0,120),subject:String(subject).slice(0,300),detail:String(detail).slice(0,500),category,school:model.schoolProfile?{...model.schoolProfile}:null};
 return {...model,systemSequence:sequence,systemActivity:[...rows.slice(-4999),record]};
}
function schoolSystemValidate(model){
 const events=schoolServiceArray(model,'systemActivity'),publications=schoolServiceArray(model,'publicationHistory'),seen=new Set();
 if(events.length>5000||publications.length>200||model.systemSequence!==undefined&&(!Number.isSafeInteger(model.systemSequence)||model.systemSequence<0))fail('Invalid system history limits.');
 const text=(s,max)=>typeof s==='string'&&s.length<=max,profile=p=>p&&text(p.name,120)&&p.name.trim()&&Number.isInteger(p.year)&&p.year>=2000&&p.year<=2099;
 for(const r of events){if(!r||!text(r.id,80)||!/^system:[1-9]\d*$/.test(r.id)||Number(r.id.slice(7))>(model.systemSequence||0)||seen.has(r.id)||!Number.isFinite(Date.parse(r.at))||!text(r.action,120)||!r.action||!text(r.subject,300)||!text(r.detail,500)||r.actor!==null&&!text(r.actor,120)||!['accounts','permissions','attendance','imports','operations','settings'].includes(r.category)||!profile(r.school))fail('Snapshot contains invalid system activity.');seen.add(r.id)}
 seen.clear();for(const r of publications){if(!r||!text(r.id,80)||!/^system:[1-9]\d*$/.test(r.id)||Number(r.id.slice(7))>(model.systemSequence||0)||seen.has(r.id)||!Number.isFinite(Date.parse(r.at))||!profile(r.school)||r.revision!==undefined&&(!Number.isSafeInteger(r.revision)||r.revision<1)||!['students','staff','classes','lessons','memberships','retainedRolls','archivedRolls'].every(k=>Number.isInteger(r[k])&&r[k]>=0))fail('Snapshot contains invalid publication history.');seen.add(r.id)}
}
function schoolImportCentreProjection(model,now=new Date()){
 if(!model?.schoolProfile)return null;
 const profile=model.schoolProfile,history=Array.isArray(model.publicationHistory)?model.publicationHistory:[];
 const current=history.at(-1),offset=current?.revision?current.revision-history.length:0;
 let first='',last='';
 for(const {date} of model.lessons){if(!first||date<first)first=date;if(date>last)last=date}
 return {
  profile,first,last,type:schoolConfig.types[schoolConfig.planFor(model.schoolConfigurations,schoolToday(now))?.type]?.label||'',
  students:model.students.length,staff:model.staff.length,classes:model.classes.length,memberships:model.memberships.length,
  publications:history.map((record,i)=>({...record,revision:record.revision||offset+i+1})).reverse()
 };
}
function schoolRecordPublication(model,previous,now=new Date()){
 const next=schoolSystemEvent({...model,systemSequence:previous?.systemSequence||0,systemActivity:[...(previous?.systemActivity||[])]},'Published school reports',model.schoolProfile.name,'Three validated fictional source reports',now,'imports');
 const previousHistory=previous?.publicationHistory||[],revision=(previousHistory.at(-1)?.revision||previousHistory.length)+1;
 const r={id:next.systemActivity.at(-1).id,revision,at:now.toISOString(),school:{...model.schoolProfile},...Object.fromEntries(['students','staff','classes','lessons','memberships'].map(k=>[k,model[k].length])),retainedRolls:Object.keys(model.attendance).length,archivedRolls:model.archivedAttendance.length};
 return {...next,publicationHistory:[...previousHistory.slice(-199),r]};
}
function schoolSetAccountState(model,options,ids,active,reason,now=new Date()){
 schoolSystemAdmin(options);reason=String(reason||'').trim();
 if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||typeof active!=='boolean'||!reason||reason.length>300||ids.some(id=>!model.staff.some(p=>p.id===id&&p.active!==active)))fail('Select accounts whose status changes and enter a reason (1–300 characters).');
 const selected=new Set(ids),next={...model,staff:model.staff.map(p=>selected.has(p.id)?{...p,active}:p)};
 if(!active){
  next.support=(model.support||[]).map(r=>selected.has(r.ownerId)&&schoolCaseState(r)&&schoolCaseState(r)!=='Resolved'?{...r,ownerId:null,caseStatus:schoolCaseState(r)==='Escalated'?'Escalated':'Referred',history:[...(r.history||[]),{action:'Owner released on account deactivation',actor:null,previousOwnerId:r.ownerId,at:now.toISOString()}]}:r);
  next.reliefAssignments=(model.reliefAssignments||[]).map(a=>!a.cancelledAt&&selected.has(a.reliefId)&&a.date>=schoolToday(now)&&!model.attendance[a.lessonKey]&&!(model.movements||[]).some(r=>r.lessonKey===a.lessonKey&&r.staffId===a.reliefId)?{...a,cancelledAt:now.toISOString(),cancelReason:'Account deactivated'}:a);
 }
 return schoolSystemEvent(next,active?'Accounts activated':'Accounts deactivated',ids.join(', '),reason,now,'accounts');
}
function schoolSaveSystemSettings(model,options,input,now=new Date()){
 schoolSystemAdmin(options);if(!Array.isArray(input.destinations)||!input.destinations.length||input.destinations.length>30)fail('Provide 1–30 movement destinations.');
 let candidate=schoolSetAlertSettings(model,null,input.alerts),destinations=[];
 for(const raw of input.destinations){const name=String(raw).trim().replace(/\s+/g,' ');if(name.length<2||name.length>50||/[<>\x00-\x1f]/.test(name)||destinations.some(d=>d.toLowerCase()===name.toLowerCase()))fail('Movement destinations must be unique names of 2–50 characters.');destinations.push(name)}
 candidate={...candidate,destinations};
 if(Object.hasOwn(input,'schoolAccent')){
  const raw=String(input.schoolAccent??'').trim(),accent=schoolBrand.schoolAccent(raw);
  if(raw&&!accent)fail('Enter a six-digit hex accent with at least 3:1 contrast against RollFlow Midnight Navy (#172C3D), or leave it blank.');
  if(accent)candidate.schoolAccent=accent;
  else delete candidate.schoolAccent;
 }
 return schoolSystemEvent(candidate,'Updated school settings',model.schoolProfile?.name||'Fictional school','Alert thresholds, movement destinations and school accent',now,'settings');
}
function schoolTrackSystemChange(previous,next,now=new Date(),actor=null){
 if(next.systemActivity!==previous?.systemActivity&&next.systemActivity?.length)return next;
 const fields=['staff','leadership','delegations','permissionHistory','attendance','attendanceCorrections','attendanceMovements','movements','support','absences','reliefAssignments','notices','classroomRecords','seatingPlans','attendanceDrafts','alertSettings','destinations'];
 const changed=fields.filter(k=>next[k]!==previous?.[k]);if(!changed.length)return next;
 const category=changed.includes('staff')?'accounts':changed.some(k=>['leadership','delegations','permissionHistory'].includes(k))?'permissions':changed.some(k=>['alertSettings','destinations'].includes(k))?'settings':'operations';
 return schoolSystemEvent(next,'Saved '+category+' changes',next.schoolProfile?.name||'Fictional school',changed.join(', '),now,category,actor);
}
function schoolSystemProjection(model,kind,options,now=new Date(),index=schoolIndex(model)){
 try{schoolSystemAdmin(options)}catch{return null}if(!model||!schoolSystem.titles[kind])return null;
 const {row,view}=schoolSystem,today=schoolToday(now),name=id=>{const p=index.staff.get(id);return p?p.first+' '+p.last:id===null?'Administrator':id||'Unassigned'},action=(target,label='Review account')=>({id:'review-account',target,label}),status=p=>!p.active?'Inactive':p.changed?'Active':'First sign-in required';
 const currentSchool=r=>r.school?.name===model.schoolProfile?.name&&r.school?.year===model.schoolProfile?.year;
 const vm=schoolSystem.model(kind,'Imported school');
 if(kind==='accounts'){
  const rows=model.staff.map(p=>row(p.id,'',status(p),[p.first+' '+p.last,p.id,p.username||p.id,status(p),schoolLeadershipAssignment(model,p.id,index)?LEADERSHIP_ROLES[schoolLeadershipAssignment(model,p.id,index).role].label:'None',schoolDelegations(model,p.id,now,index).length],[action(p.id)]));
  vm.metrics=[['Accounts',rows.length],['Active',model.staff.filter(p=>p.active&&p.changed).length],['First sign-in required',model.staff.filter(p=>p.active&&!p.changed).length],['Inactive',model.staff.filter(p=>!p.active).length]];
  const make=(label,rs)=>view(label,['Staff','ID','Username','Status','Primary leadership','Active delegated contexts'],rs,true);
  vm.views={accounts:make('Accounts',rows),pending:make('First sign-in required',rows.filter(r=>r.status==='First sign-in required')),inactive:make('Inactive accounts',rows.filter(r=>r.status==='Inactive')),active:make('Active accounts',rows.filter(r=>r.status==='Active'))};
 }else if(kind==='roles'||kind==='leadership'){
  const primary=(model.leadership||[]).map(a=>row(a.staffId,'',schoolLeadershipAssignment(model,a.staffId,index)?'Active':'Inactive',[name(a.staffId),LEADERSHIP_ROLES[a.role]?.label||a.role,a.subject??(a.year===undefined?'School':'Year '+a.year),schoolLeadershipAssignment(model,a.staffId,index)?'Active':'Inactive']));
  const delegated=(model.delegations||[]).map(a=>{const status=a.revokedAt?'Revoked':!index.staff.get(a.staffId)?.active?'Inactive':a.start>today?'Scheduled':a.end&&a.end<today?'Expired':schoolDelegations(model,a.staffId,now,index).some(r=>r.id===a.id)?'Active':'Unavailable';return row(a.id,a.start,status,[name(a.staffId),LEADERSHIP_ROLES[a.role]?.label||a.role,a.subject??(a.year===undefined?'School':'Year '+a.year),a.start,a.end||'No expiry',status,(a.grants||[]).map(g=>DELEGATED_ACTIONS[g]?.label||g).join('; ')||'Read only'])});
  const templates=Object.entries(LEADERSHIP_ROLES).flatMap(([id,r])=>r.sections.map(section=>row(id+section,'','Template',[r.label,section,r.scope,'Read review; teaching separate'])));
  const preview=[];for(const p of model.staff){
   const contexts=[['Teaching',{actor:p.id,mode:'teacher'}],...(schoolLeadershipAssignment(model,p.id,index)?[['Primary '+LEADERSHIP_ROLES[schoolLeadershipAssignment(model,p.id,index).role].label,{actor:p.id,mode:'leadership'}]]:[]),...schoolDelegations(model,p.id,now,index).map(a=>['Delegated '+LEADERSHIP_ROLES[a.role].label,{actor:p.id,mode:'delegated',delegationId:a.id}])];
   for(const [label,opts]of contexts){const c=schoolOperationContext(model,opts,now,index);if(!c)continue;const grants=opts.mode==='delegated'?schoolDelegatedContext(model,p.id,opts.delegationId,now,index).assignment.grants.join(', ')||'Read only':opts.mode==='teacher'?'Allocated dated lessons; past/current roll checks':'Primary review; case-owner actions separately checked';preview.push(row(p.id+label,'','Effective',[name(p.id),label,c.scope.classes.size,c.scope.students.size,[...c.sections].join(', '),grants]))}
  }
  vm.metrics=[['Primary assignments',primary.filter(r=>r.status==='Active').length],['Active delegated contexts',delegated.filter(r=>r.status==='Active').length],['Expired/revoked',delegated.filter(r=>['Expired','Revoked'].includes(r.status)).length]];
  vm.views={templates:view('Role templates',['Role','Section','Scope','Authority'],templates),primary:view('Primary leadership',['Staff','Role','Scope','Status'],primary),delegated:view('Delegated permissions',['Staff','Role','Scope','From','Until','Status','Explicit grants'],delegated),temporary:view('Temporary & expired access',['Staff','Role','Scope','From','Until','Status','Explicit grants'],delegated.filter(r=>r.cells[4]!=='No expiry'||r.status!=='Active')),preview:view('Access preview',['Staff','Independent context','Classes','Students','Sections','Action limits'],preview)};
 }else if(kind==='audit'){
  const rows=schoolServiceArray(model,'systemActivity').filter(currentSchool).map(r=>({...row(r.id,r.at.slice(0,10),r.category,[r.at,name(r.actor),r.action,r.subject,r.detail]),category:r.category}));
  for(const [i,r]of (model.attendanceCorrections||[]).entries())if(!r.schoolProfile||r.schoolProfile.name===model.schoolProfile?.name&&r.schoolProfile.year===model.schoolProfile?.year)rows.push({...row('correction'+i,r.at.slice(0,10),'attendance',[r.at,name(r.staffId),'Attendance corrected',index.lessons.get(r.lessonKey)?.code||'Archived lesson','Before/after marks retained; reasons omitted from this review']),category:'attendance'});
  for(const [i,r]of (model.permissionHistory||[]).entries())if(!r.schoolProfile||r.schoolProfile.name===model.schoolProfile?.name&&r.schoolProfile.year===model.schoolProfile?.year)rows.push({...row('permission'+i,r.at.slice(0,10),'permissions',[r.at,name(r.actor),r.action,r.target||r.assignmentId||'Delegation','Selected delegated context']),category:'permissions'});
  for(const [i,r]of (model.leadershipHistory||[]).entries())if(!r.schoolProfile||r.schoolProfile.name===model.schoolProfile?.name&&r.schoolProfile.year===model.schoolProfile?.year)rows.push({...row('leadership'+i,r.at.slice(0,10),'permissions',[r.at,'Administrator','Primary leadership changed',name(r.staffId),r.after?LEADERSHIP_ROLES[r.after.role]?.label||r.after.role:'Removed']),category:'permissions'});
  rows.sort((a,b)=>b.cells[0].localeCompare(a.cells[0]));vm.metrics=[['Review entries',rows.length],['Recorded system events',model.systemActivity?.length||0],['Archived operations',model.archivedOperations?.length||0]];vm.views=schoolSystem.auditViews(rows);
 }else if(kind==='timetable'){
  const allocation=model.lessons.map(l=>row(l.key,l.date,schoolLessonOwner(model,l,index)?'Allocated':'Unassigned',[l.date,l.period,l.start+'–'+l.end,l.code,name(l.staff),name(schoolLessonOwner(model,l,index)),l.room||'Not recorded']));
  const periods=new Map(),rooms=new Map();for(const l of model.lessons){const k=JSON.stringify([l.period,l.start,l.end]);if(!periods.has(k))periods.set(k,{period:l.period,start:l.start,end:l.end,dates:new Set()});periods.get(k).dates.add(l.date);if(l.room){if(!rooms.has(l.room))rooms.set(l.room,{classes:new Set(),n:0});rooms.get(l.room).classes.add(l.code);rooms.get(l.room).n++}}
  const conflicts=schoolSystem.conflicts(model.lessons);vm.metrics=[['Imported lessons',model.lessons.length],['Rooms',rooms.size],['Distinct period times',periods.size],['Conflict pairs reviewed',conflicts.rows.length+(conflicts.limited?'+':'')]];
  vm.views={allocations:view('Lesson allocations',['Date','Period','Time','Class','Original staff','Current owner','Room'],allocation),periods:view('School periods',['Period','Start','End','Imported days'],[...periods].map(([k,p])=>row(k,'','Imported',[p.period,p.start,p.end,p.dates.size]))),rooms:view('Rooms',['Room','Classes','Lessons'],[...rooms].sort(([a],[b])=>a.localeCompare(b)).map(([k,r])=>row(k,'','Imported',[k,r.classes.size,r.n]))),conflicts:view('Conflicts (up to 2000 pairs)',['Date','Resource','ID','First lesson','Overlapping lesson','Overlap'],conflicts.rows)};
 }else if(kind==='imports'){
  const records=schoolServiceArray(model,'publicationHistory').filter(currentSchool);vm.metrics=[['Published lessons',model.lessons.length],['Students',model.students.length],['Retained rolls',Object.keys(model.attendance).length],['Recorded publications',records.length]];
  vm.views={published:view('Published data',['Dataset','Records'],['students','staff','classes','lessons','memberships'].map(k=>row(k,'','Published',[k,model[k].length]))),validation:view('Validation & warnings',['Check','Count'],Object.entries(model.warnings||{}).map(([k,n])=>row(k,'',n?'Review':'Clear',[k,n]))),history:view('Publication history',['Published','School','Year','Students','Staff','Classes','Lessons','Retained rolls','Archived rolls'],records.map(r=>row(r.id,r.at.slice(0,10),'Published',[r.at,r.school.name,r.school.year,r.students,r.staff,r.classes,r.lessons,r.retainedRolls,r.archivedRolls])))};
 }else if(kind==='settings'){
  const settings=schoolAlertSettings(model);vm.metrics=[['School',model.schoolProfile?.name||'Fictional school'],['Academic year',model.schoolProfile?.year||'Not recorded'],['Destinations',schoolDestinations(model).length]];
  vm.views={profile:view('School profile',['Setting','Value'],[['School',model.schoolProfile?.name],['Academic year',model.schoolProfile?.year],['Source','Three validated OneSchool-style reports'],['Storage','Fictional records in this browser only']].map(([k,v])=>row(k,'','Current',[k,v||'Not recorded']))),attendance:view('Attendance & alert settings',['Setting','Value'],Object.entries(settings).map(([k,v])=>row(k,'','Current',[ALERT_RULES[k].label,v]))),destinations:view('Movement destinations',['Destination'],schoolDestinations(model).map(d=>row(d,'','Available',[d]))),data:view('Data & history',['Dataset','Records'],[['System events',model.systemActivity?.length||0],['Publication history',model.publicationHistory?.length||0],['Archived rolls',model.archivedAttendance?.length||0],['Archived operations',model.archivedOperations?.length||0]].map(([k,v])=>row(k,'','Stored',[k,v])))};
 }
 if(['timetable','imports'].includes(kind))vm.views.versions=view('Published versions',['Published','School','Year','Lessons'],schoolServiceArray(model,'publicationHistory').filter(currentSchool).map(r=>row(r.id,r.at.slice(0,10),'Published',[r.at,r.school.name,r.school.year,r.lessons])));
 if(kind==='accounts')vm.views.capabilities=view('Account controls',['Control','Availability'],[['Activation / deactivation','Supported; use the account status form'],['Leadership / delegation','Supported in Leadership Assignments and Roles & Permissions'],['Teaching responsibility','Source timetable and authorised relief allocations'],['Module restrictions / general account expiry','Not supplied by the imported account model; delegated contexts have their own expiry'],['Authentication','Public fictional identity simulation; no real credential administration']].map(([k,v])=>row(k,'','Guide',[k,v])));
 if(kind==='leadership'){
  for(const r of vm.views.primary.rows)r.actions=r.status==='Active'?[{id:'review-leadership',target:r.id,label:'Review assignment'}]:[];vm.views.primary.actions=true;
  const group=(label,predicate)=>view(label,vm.views.primary.headers,vm.views.primary.rows.filter(r=>predicate((model.leadership||[]).find(a=>a.staffId===r.id))),true);
  vm.views.school=group('School leadership',a=>a&&!['hod','ylc'].includes(a.role));vm.views.departments=group('Departments (imported subject)',a=>a?.role==='hod');vm.views.years=group('Year levels',a=>a?.role==='ylc');
  vm.views.history=view('Assignment history',['Recorded','Staff','Previous role','New role'],(model.leadershipHistory||[]).filter(r=>r.schoolProfile?.name===model.schoolProfile?.name&&r.schoolProfile?.year===model.schoolProfile?.year).map((r,i)=>row('history'+i,schoolToday(new Date(r.at)),'Recorded',[r.at,name(r.staffId),LEADERSHIP_ROLES[r.before?.role]?.label||'None',LEADERSHIP_ROLES[r.after?.role]?.label||'None'])),false,true);
  const expected=[['principal','School'],['deputy','School'],...[...new Set(model.classes.map(c=>c.subject))].map(s=>['hod',s]),...[...new Set(model.students.map(p=>p.year))].map(y=>['ylc','Year '+y])],active=(model.leadership||[]).filter(a=>schoolLeadershipAssignment(model,a.staffId,index));
  vm.views.coverage=view('Assignment coverage',['Responsibility','Scope','Active assignments','Review'],expected.map(([role,scope])=>{const n=active.filter(a=>a.role===role&&(role==='hod'?a.subject===scope:role==='ylc'?'Year '+a.year===scope:true)).length;return row(role+scope,'',n===0?'No assignment':n>1?'Multiple assignments':'Recorded',[LEADERSHIP_ROLES[role].label,scope,n,n===0?'No assignment recorded':n>1?'Review shared responsibility':'Recorded'])}));
  vm.reviewNote='Coverage is a review of recorded primary responsibilities, not a required staffing rule. Multiple assignments may be intentional. Departments use the imported subject field. Leadership does not confer teaching authority.';
 }
 if(kind==='audit')for(const v of Object.values(vm.views)){v.actions=true;for(const r of v.rows){const related=model.staff.filter(p=>[r.cells[1],r.cells[3]].some(value=>value===p.id||value===p.first+' '+p.last||String(value).split(', ').includes(p.id)));r.search=[...r.cells,...related.map(p=>p.id)];r.actions=related.map(p=>({id:'system-account',target:p.id,label:'Review '+p.first+' '+p.last}));}}
 return schoolSystem.complete(vm);
}

if(typeof module!=="undefined")module.exports={schoolSystemProjection,schoolSetAccountState,schoolSaveSystemSettings,schoolSystemValidate,schoolTrackSystemChange,schoolOperationsProjection,schoolOperationContext,schoolOperationAlerts,schoolOperationAcknowledge,schoolNoticeAction,schoolServiceProjection,schoolActivityAccess,schoolCreateActivity,schoolSubmitActivity,schoolAssignActivity,schoolSaveCombined,schoolCombinedGroups,schoolRecordAbsenceExplanation,schoolClassroomRecord,schoolCompleteClassroom,schoolSaveSeating,schoolSaveAttendanceDraft,schoolCorrectAttendance,schoolCreateSupportTask,SCHOOL_CLASSROOM_KINDS,schoolWorkspaceProjection,schoolStudentFinderProjection,schoolStaffFinderProjection,schoolAdminDashboardProjection,encodeSchool,decodeSchool,csv,build,activate,roster,schoolToday,canMarkLesson,preparePublication,restoreSnapshot,schoolIndex,schoolStaffScope,schoolAttendanceSummary,schoolIssueMovement,schoolReturnMovement,schoolAddSupport,schoolCompleteSupport,schoolDestinations,schoolChangeDestination,schoolSaveAttendance,validateAcademicYear,schoolPeriods,schoolMovementDay,pageSlice,schoolAbsence,schoolCover,schoolLessonOwner,schoolNeedsCover,schoolAvailableRelief,schoolRecordAbsence,schoolCancelAbsence,schoolAssignRelief,schoolCancelRelief,LEADERSHIP_ROLES,schoolLeadershipAssignment,schoolSetLeadership,schoolLeadershipScope,schoolLeadershipSnapshot,schoolCaseState,schoolCaseManager,schoolCaseCandidates,schoolCaseProjection,schoolOpenReferral,schoolUpdateCase,CASE_PRIORITIES,ALERT_RULES,schoolAlertSettings,schoolSetAlertSettings,schoolOperationalAlerts,schoolAcknowledgeAlert,DELEGATED_ACTIONS,schoolDelegations,schoolSetDelegation,schoolRevokeDelegation,schoolDelegatedContext,schoolCanDelegate,schoolDelegatedAction,IMPORT_LIMITS,SAMPLE,DEMO_PASSWORD};
if(typeof module!=="undefined")module.exports.schoolNotificationSummary=schoolNotificationSummary;
if(typeof module!=="undefined")module.exports.schoolRecordAttendanceMovement=schoolRecordAttendanceMovement;
if(typeof document==="undefined")return;
// The parent admin shell needs only the pure read-only model, not another app.
if(document.currentScript?.hasAttribute("data-rollflow-model-only")){
 window.RollFlowSchoolDashboard=Object.freeze({decodeSchool,schoolAdminDashboardProjection,schoolStaffFinderProjection,schoolStudentFinderProjection,schoolWorkspaceProjection,schoolServiceProjection,schoolImportCentreProjection});
 return;
}
const app=document.getElementById("app");
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// Smart Select metadata is emitted alongside the existing eligible options.
// Staff_Code is optional in earlier snapshots. Never invent it or change Staff_Id.
const schoolYearLabel=y=>y===0?"Prep":Number.isInteger(y)?"Year "+y:"";
function schoolSmartOption(value,label,{primary=label,detail=[],search=[],display=label,selected=false}={}){
 const unique=xs=>[...new Set(xs.filter(Boolean))].join(" · ");
 return '<option value="'+esc(value)+'" '+(selected?'selected ':'')+'data-smart-label="'+esc(primary)+'" data-smart-detail="'+esc(unique(detail))+'" data-smart-search="'+esc(unique(search))+'" data-smart-display="'+esc(display)+'">'+esc(label)+'</option>';
}
function schoolSmartStaff(p,{selected=false,role="",extra="",label=""}={}){
 const full=p.first+" "+p.last,code=p.staffCode||p.id;
 return schoolSmartOption(p.id,label||full,{primary:full,detail:[code,role,extra,p.staffCode&&p.staffCode!==p.id?"ID "+p.id:""],search:[p.id,p.username,p.staffCode],display:full+" · "+code,selected});
}
function schoolSmartStudent(p,selected=false,label=""){
 const full=p.first+" "+p.last;
 return schoolSmartOption(p.id,label||full,{primary:full,detail:[p.id,schoolYearLabel(p.year)],display:full+" · "+p.id,selected});
}
function schoolSmartLesson(l,index,label,selected=false){
 const c=index.classes.get(l.code);
 return schoolSmartOption(l.key,label,{primary:l.code,detail:[c?.subject,schoolYearLabel(c?.year),l.period,l.start+"–"+l.end,l.room],selected});
}
function schoolSmartRole(m,index,staffId){
 const a=schoolLeadershipAssignment(m,staffId,index);
 return a?[LEADERSHIP_ROLES[a.role].label,a.subject,schoolYearLabel(a.year)].filter(Boolean).join(" · "):"Teacher only";
}
let model=null,draft=null,session=null,lessonKey="",notice="",bad=false,storedRaw=null,importBusy=false;
const params=new URLSearchParams(location.search);
let view=params.get("view")||"wizard";
const importFlow=view==='wizard'&&['repeat','setup'].includes(params.get('flow'))?params.get('flow'):'';
const repeatImport=importFlow==='repeat';
const staffFinderState=window.RollFlowStaffFinder.state();let staffFinderVM=null;
const studentFinderState=window.RollFlowStudentFinder.state();let studentFinderVM=null;
const routeDate=validDashboardDate(params.get("date"))?params.get("date"):"";
const routeQuery=["staff","accounts","students","classes","master","timetable","classroom-management","movements","support","audit","attendance"].includes(view)?String(params.get("query")||"").slice(0,150):"";
if(view==="staff"&&routeQuery)staffFinderState.selected=routeQuery;
if(view==="students"&&routeQuery){studentFinderState.selected=routeQuery;studentFinderState.query=routeQuery;}
let directoryExact=routeQuery,attendanceDate=view==="attendance"?routeDate:"",dashboardDay=routeDate,dashboardCustom=false,dashboardVM=null;

let staffPage="schedule",directoryQuery=routeQuery,correctingKey="",staffDate="",movementDate=view==="movements"?routeDate:"",movementStudent="",workforceDate=view==="workforce"?routeDate:"",workforceLesson="";
const directoryPages=new Map();
let leaderPage="overview",leaderDate="",leaderMode=true,roleChoice="principal",alertFilter=view==="alerts"&&["all","unacknowledged","urgent","attendance","workforce","movements","support"].includes(params.get("filter"))?params.get("filter"):"all";
let delegationMode=false,delegationId="",delegationDay="",delegationRoll="",delegationCover="",delegationCase="",permissionDraft=null;
if(params.get("embedded")==="1")document.body.classList.add("embedded");
let dark=params.get("theme")==="dark";
if(!params.has("theme"))try{dark=localStorage.getItem(KEY+"_theme")==="dark"}catch{}
function applyTheme(){
 document.documentElement.dataset.theme=dark?"dark":"light";
 const b=document.getElementById("school-theme");if(b){b.textContent=dark?"Light mode":"Dark mode";b.setAttribute("aria-pressed",String(dark))}
}
document.getElementById("school-theme")?.addEventListener("click",()=>{const next=!dark;if(session){if(!schoolSavePersonal({theme:next?"dark":"light"}))return;dark=next;applyTheme();if(schoolPersonalPage)render()}else{dark=next;schoolGuestDark=next;try{localStorage.setItem(KEY+"_theme",dark?"dark":"light")}catch{}applyTheme()}});
applyTheme();
const buildId=document.querySelector('meta[name="rollflow-build"]')?.content||"development";
const buildLabel="4.0 RC2 · "+(/^[0-9a-f]{40}$/i.test(buildId)?"Build "+buildId.slice(0,12):"Development build");
document.getElementById("school-build-label").textContent=buildLabel;
const profileKey=KEY+"_profile";
let profile={name:"Fictional school",year:Number(schoolToday().slice(0,4))},step=0,selectedDate=["master","timetable"].includes(view)?routeDate:"",periodReviewed=false;
try{const p=JSON.parse(localStorage.getItem(profileKey)||"null");if(p&&typeof p.name==="string"&&Number.isInteger(p.year))profile=p}catch{}
try{storedRaw=localStorage.getItem(KEY);model=decodeSchool(storedRaw)}catch{}
if(model){if(model.schoolProfile)profile={...model.schoolProfile};step=model.staff.some(s=>s.active)?4:3;}
if(view==='rehearsal'&&model)step=4;
if(importFlow)step=0;
let reviewImpact=null,repeatPublished=false;
let setupType=model?.schoolConfigurations?.at(-1)?.type||"",setupPlan=null,wizardEditing=false;
function checkCurrent(){if(localStorage.getItem(KEY)!==storedRaw)fail("This fictional school changed in another tab or window. Reload this page before saving to avoid overwriting newer records.")}
function persist(next){checkCurrent();next=schoolTrackSystemChange(model,next,new Date(),session);try{const raw=encodeSchool(next);localStorage.setItem(KEY,raw);storedRaw=raw;model=next}catch{fail("Browser storage unavailable or full; no change saved. Export your current fictional snapshot and try a smaller timetable date range. Do not clear storage unless you intend to delete local records.")}}
function schoolProfile(form){const d=new FormData(form),name=String(d.get("school_name")||"").trim(),year=Number(d.get("school_year"));if(!name||name.length>120||!Number.isInteger(year)||year<2000||year>2099)fail("Enter fictional school details.");return {name,year}}
function showNotice(){let node=app.querySelector("#notice");if(!node){node=document.createElement("p");node.id="notice";node.setAttribute("role","status");app.prepend(node)}node.className=bad?"error":"success";node.setAttribute("role",bad?"alert":"status");node.textContent=notice}
function message(s,error=false){notice=s;bad=error}
function table(headers,rows){return window.RollFlowWorkspaceUI.table({headers,rowsHtml:rows,wrapClass:"table-wrap"})}
function pagedTable(id,headers,rows){const p=pageSlice(rows,directoryPages.get(id));return table(headers,p.rows)+'<div class="actions page-controls"><small>Showing '+(p.total?p.page*PAGE_SIZE+1:0)+'–'+Math.min((p.page+1)*PAGE_SIZE,p.total)+' of '+p.total+'</small><button type="button" class="secondary" data-page-id="'+esc(id)+'" data-page-number="'+(p.page-1)+'" '+(!p.page?"disabled":"")+'>Previous</button><button type="button" class="secondary" data-page-id="'+esc(id)+'" data-page-number="'+(p.page+1)+'" '+(p.page+1>=p.pages?"disabled":"")+'>Next</button></div>'}
function metrics(m){return '<div class="grid">'+[["Students",m.students.length],["Staff",m.staff.length],["Classes",m.classes.length],["Lessons",m.lessons.length],["Class memberships",m.memberships.length]].map(([k,v])=>'<div class="metric"><span>'+k+'</span><strong>'+v+'</strong></div>').join("")+"</div>"}
function importWarnings(m){
 const w=m.warnings||{},parts=[];
 if(w.excludedMemberships)parts.push(w.excludedMemberships+" memberships excluded because "+w.absentStudents+" student IDs are absent from SM110");
 if(w.unassignedLessons)parts.push(w.unassignedLessons+" lessons without a complete staff account");
 if(w.incompleteStaff)parts.push(w.incompleteStaff+" incomplete staff identities (no accounts created)");
 if(w.emptyClasses)parts.push(w.emptyClasses+" classes without matched memberships");
 if(w.staffOverlaps)parts.push(w.staffOverlaps+" overlapping staff allocations");
 if(w.roomOverlaps)parts.push(w.roomOverlaps+" overlapping room allocations");
 return parts.length?'<p class="muted">Review: '+parts.map(esc).join("; ")+'. No missing students or staff are invented. Overlapping allocations are retained for fictional rehearsal.</p>':"";
}
function exclusionReview(m){
 if(!m.excluded?.length)return "";
 return '<details><summary>Review '+m.excluded.length+' excluded student-class memberships</summary>'+table(["Data record","Student ID absent from SM110","Class code"],m.excluded.map(x=>[esc(x.row),esc(x.id),esc(x.code)]))+'</details>';
}
function exclusionConfirmation(m){
 let html="";
 if(m.warnings?.excludedMemberships)html+='<label><input type="checkbox" required name="exclude_absent"> I reviewed the '+m.warnings.excludedMemberships+' unmatched memberships and confirm excluding only the students absent from SM110. No placeholder students will be created.</label>';
 if(m.warnings?.staffOverlaps||m.warnings?.roomOverlaps)html+='<label><input type="checkbox" required name="review_overlaps"> I reviewed the timetable overlap counts and accept retaining these allocations for fictional rehearsal only.</label>';
 return html;
}
function schoolImportRecordPreview(m){
 const counts=new Map();for(const r of m.memberships)counts.set(r.code,(counts.get(r.code)||0)+1);
 const preview=(id,title,headers,rows)=>'<details class="school-import-preview" data-preview-id="'+id+'"'+(directoryPages.has(id)?' open':'')+'><summary>'+esc(title)+' · '+rows.length+' records</summary>'+pagedTable(id,headers,rows)+'</details>';
 return '<h3>Preview validated source records</h3><p>Review the proposed students, classes and dated lessons below. These are draft records; publication still requires the existing confirmation.</p>'+preview('review-students','Preview students',['Student ID','Name','Year','Home group'],m.students.map(p=>[esc(p.id),esc(p.first+' '+p.last),esc(schoolYearLabel(p.year)),esc(p.group||'Not recorded')]))+preview('review-classes','Preview classes',['Class','Subject','Year','Memberships'],m.classes.map(c=>[esc(c.code),esc(c.subject),esc(schoolYearLabel(c.year)),counts.get(c.code)||0]))+preview('review-lessons','Preview dated lessons',['Date','Period','Class','Time','Staff ID','Room'],m.lessons.map(l=>[esc(l.date),esc(l.period),esc(l.code),esc(l.start+'–'+l.end),esc(l.staff||'Unassigned'),esc(l.room||'Not assigned')]));
}
// Source preview pagination must reopen its rebuilt section and retain a
// useful keyboard destination, without publishing or changing the draft.
document.addEventListener('click',e=>{const button=e.target.closest?.('.school-import-preview [data-page-id]');if(!button||session||!draft||step!==2||!['review-students','review-classes','review-lessons'].includes(button.dataset.pageId))return;const page=Number(button.dataset.pageNumber);if(button.disabled||!Number.isInteger(page)||page<0)return;e.preventDefault();e.stopImmediatePropagation();const id=button.dataset.pageId;directoryPages.set(id,page);render();app.querySelector('[data-preview-id="'+id+'"] summary')?.focus({preventScroll:true})},true);
function panel(body){return window.RollFlowWorkspaceUI.panel({bodyHtml:body,className:"panel"})}
function wizardNav(){
 if(repeatImport){
  const labels=['Reports','Review dates and periods','Review and publish'];
  return '<div class="wizard-progress"><h1>School report import</h1><p>'+esc(profile.name)+' · '+esc(profile.year)+
   '</p><nav class="wizard-nav" aria-label="Import steps">'+labels.map((label,i)=>'<button type="button" data-step="'+i+'" '+
    (step===i?'aria-current="step" ':'')+(i>0&&!draft||i===2&&!periodReviewed?'disabled ':'')+'>'+(i+1)+'. '+label+'</button>').join('')+'</nav></div>';
 }
 const labels=["School information & reports","Review dates and periods","Validate, reconcile & publish","Configure staff accounts","Staff rehearsal & readiness"];
 const done=[!!draft||!!model,periodReviewed||!!model&&!draft,!!model&&!draft,!!model&&!draft&&model.staff.length>0&&model.staff.every(s=>s.active),!!model&&!draft&&model.staff.some(s=>s.changed)&&Object.keys(model.attendance).length>0];
 return '<div class="wizard-progress"><h1>School Setup Wizard</h1><p>Three essential OneSchool reports · '+esc(profile.name)+' · '+esc(profile.year)+'</p><progress max="5" value="'+done.filter(Boolean).length+'" aria-label="Setup progress"></progress><p>'+done.filter(Boolean).length+' of 5 stages complete</p><nav class="wizard-nav" aria-label="School setup steps">'+labels.map((label,i)=>'<button type="button" data-step="'+i+'" '+(step===i?'aria-current="step" ':'')+((i===1&&!draft&&!model)||(i===2&&!periodReviewed&&(!model||draft))||(i>2&&(!model||draft))?'disabled ':'')+'>'+ (done[i]?'✓ ':String(i+1)+'. ')+esc(label)+'</button>').join("")+'</nav></div>';
}
function wizardTypePicker(){
 return '<label>School type<select name="school_type"><option value="">Existing timetable behaviour</option>'+
  Object.entries(schoolConfig.types).map(([type,item])=>'<option value="'+type+'" '+(setupType===type?'selected':'')+'>'+item.label+'</option>').join('')+'</select></label>';
}
function sameSetupSchool(){
 return model?.schoolProfile?.year===profile.year&&model.schoolProfile.name.trim().toLowerCase()===profile.name.trim().toLowerCase();
}
function savedSetupHistory(){return sameSetupSchool()?model.schoolConfigurations||[]:[]}
function schoolConfiguredCalendar(model,anchor,week){
 const dates=schoolWorkspaceModule().days(anchor,week);
 return dates.flatMap(date=>{
  const plan=schoolConfig.planFor(model.schoolConfigurations,date);
  if(schoolConfig.teachingDay(plan,date))return [];
  const reason=plan.exceptions.find(item=>item.date===date)?.kind;
  return [{date,title:reason?schoolConfig.exceptionTypes[reason]:'Non-operating day',category:'No rolls expected'}];
 });
}
function wizardConfiguration(m,editing){
 const c=setupPlan||schoolConfig.defaults(m,setupType,savedSetupHistory().at(-1));
 const choices=schoolConfig.periodChoices(m,c.type);
 const yearLevels=[...new Set(m.students.map(student=>student.year))].sort((a,b)=>a-b).map(schoolYearLabel);
 const groupFields=schoolConfig.types[c.type].groups.map(group=>{
  const mapping=c.mappings[group], definition=schoolConfig.groups[group];
  const band=c.type==='combined'?(group==='primary'?'Prep–Year 6 · ':'Years 7–12 · '):'';
  const heading=band+definition.label;
  if(!choices[group].length&&c.type==='combined')return '<fieldset><legend>'+heading+'</legend><p>No imported allocations for this group.</p></fieldset>';
  const select=(name,label,value)=>'<label>'+label+'<select name="'+name+'" required><option value="">Choose imported period</option>'+
   choices[group].map(period=>'<option value="'+esc(period)+'" '+(value===period?'selected':'')+'>'+esc(period)+'</option>').join('')+'</select></label>';
  const required=Object.entries(definition.required).map(([kind,label])=>select(group+':'+kind,label,mapping?.[kind])).join('');
  const extra=group==='secondary'?'<p class="muted">Every remaining lesson has a subject roll.</p>':
   '<details><summary>'+(group==='distance'?'Additional evidence periods':'Additional roll periods')+'</summary><div class="actions">'+choices[group].map(period=>
    '<label><input type="checkbox" name="'+group+':additional" value="'+esc(period)+'" '+(mapping?.additional.includes(period)?'checked':'')+'> '+esc(period)+'</label>').join('')+'</div></details>';
  return '<fieldset><legend>'+heading+'</legend><div class="grid">'+required+'</div>'+extra+'</fieldset>';
 }).join('');
 const dateField=editing||sameSetupSchool()?'<label>Effective date<input name="starts_on" type="date" value="'+esc(c.startsOn)+'" required></label>':'';
 const evidence=c.type==='distance'?'<label>Local evidence and verification instructions<textarea name="evidence" maxlength="400" required>'+esc(c.evidence)+'</textarea></label>':'';
 return '<fieldset><legend>School Configuration · '+schoolConfig.types[c.type].label+'</legend><p>Supported year levels from the reports: '+esc(yearLevels.join(', '))+
  '.</p><p>Map the required attendance sessions to periods in the fictional timetable. Use school-local Brisbane times.</p>'+
  '<div class="grid">'+dateField+'<label>School start<input type="time" name="operating_start" value="'+esc(c.start)+'" required></label>'+
  '<label>School finish<input type="time" name="operating_finish" value="'+esc(c.finish)+'" required></label>'+
  '<label>Roll deadline after start (minutes)<input type="number" name="roll_deadline" min="0" max="120" value="'+esc(c.deadline)+'" required></label>'+
  '<label>Roll class terminology<input name="roll_term" maxlength="40" value="'+esc(c.term)+'" required></label></div>'+
  '<fieldset><legend>Operating days</legend><div class="actions">'+[...schoolConfig.week.slice(1),schoolConfig.week[0]].map(day=>
   '<label><input type="checkbox" name="operating_day" value="'+day+'" '+(c.days.includes(day)?'checked':'')+'> '+day+'</label>').join('')+'</div></fieldset>'+
  groupFields+evidence+'<label>Non-school days <small>(optional)</small><textarea name="non_school_days" rows="2" aria-describedby="school-calendar-example">'+
  esc(c.exceptions.map(item=>item.date+' | '+schoolConfig.exceptionTypes[item.kind]).join('\n'))+'</textarea></label>'+
  '<p id="school-calendar-example" class="muted">Enter one date and day type per line, such as 2026-12-02 | Pupil-free day. Day types: Public holiday, Pupil-free day, School closure or Other non-school day.</p>'+
  '<details><summary>Individual attendance arrangements</summary><label>Approved arrangements <small>(optional)</small><textarea name="attendance_arrangements" rows="2" aria-describedby="attendance-arrangement-example">'+
  esc((c.arrangements||[]).map(item=>[item.student,item.from,item.to,item.periods.join(', '),item.reference].join(' | ')).join('\n'))+
  '</textarea></label><p id="attendance-arrangement-example" class="muted">List each approved arrangement as student ID | from date | to date | periods separated by commas | approval reference. The student is excluded from those rolls for those dates. Use only fictional identifiers and references.</p></details></fieldset>';
}
function readWizardConfiguration(form,m){
 const current=setupPlan||schoolConfig.defaults(m,setupType,savedSetupHistory().at(-1));
 const mappings=Object.fromEntries(Object.keys(current.mappings).map(group=>[group,current.mappings[group]===null?null:{
  ...Object.fromEntries(Object.keys(schoolConfig.groups[group].required).map(kind=>[kind,String(form.get(group+':'+kind)||'')])),
  additional:form.getAll(group+':additional')
 }]));
 const exceptions=String(form.get('non_school_days')||'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{
  const parts=line.split('|').map(value=>value.trim());
  if(parts.length!==2)fail('Enter a non-school date and day type separated by |.');
  return {date:parts[0],kind:parts[1].toLowerCase()};
 });
 const arrangements=String(form.get('attendance_arrangements')||'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{
  const parts=line.split('|').map(value=>value.trim());
  if(parts.length!==5)fail('Separate the student ID, date range, periods and approval reference with |.');
  const [student,from,to,periodList,reference]=parts;
  return {student:student.toUpperCase(),from,to,periods:periodList.split(',').map(period=>period.trim()),reference};
 });
 const plan={type:setupType,startsOn:String(form.get('starts_on')||m.lessons[0]?.date||''),start:String(form.get('operating_start')||''),
  finish:String(form.get('operating_finish')||''),deadline:Number(form.get('roll_deadline')),term:String(form.get('roll_term')||'').trim(),
  days:form.getAll('operating_day'),evidence:String(form.get('evidence')||'').trim(),exceptions,arrangements,mappings};
 if(form.get('roll_deadline')===null||form.get('roll_deadline')==='')fail('Enter a roll-marking deadline.');
 if(exceptions.some(item=>!item.date.startsWith(profile.year+'-')))fail('Use non-school dates within the academic year.');
 return schoolConfig.validateSchedule(plan,m);
}
function wizardConfigurationHistory(plan){
 const history=savedSetupHistory(),latest=history.at(-1);
 if(!plan){if(latest)fail('Select a configured school type to keep the published attendance rules.');return undefined}
 if(latest&&JSON.stringify(latest)===JSON.stringify(plan))return history;
 if((sameSetupSchool()||wizardEditing)&&(plan.startsOn<=schoolToday()||latest&&plan.startsOn<latest.startsOn))
  fail('Choose an effective date after today and on or after the latest scheduled configuration.');
 const next=latest?.startsOn===plan.startsOn?[...history.slice(0,-1),plan]:[...history,plan];
 schoolConfig.validateHistory(next,profile.year);
 return next;
}
function wizardUploadPanel(){
 const sample=repeatImport&&profile.year!==2026?'':'<button type="button" data-act="sample">'+(repeatImport?'Load example reports':'Load complete example school')+'</button>';
 const identity=repeatImport?'<p>Import a new set of reports for '+esc(profile.name)+' · '+esc(profile.year)+'. The published data stays in use during review.</p>':
  '<label>School name<input name="school_name" required maxlength="120" value="'+esc(profile.name)+'"></label>'+
  '<label>Academic year<input type="number" name="school_year" required min="2000" max="2099" value="'+esc(profile.year)+'"></label>'+
  wizardTypePicker()+(model?'<p><button type="button" class="secondary" data-act="edit-configuration">Configure the published school</button></p>':'');
 return panel('<h2>'+(repeatImport?'Import reports':'School information and three reports')+'</h2>'+
  '<form id="imports">'+identity+
  '<label>Student directory · SM110 <small>(Excel or CSV)</small><input type="file" name="students" accept=".xlsx,.csv" required></label>'+
  '<label>Dated timetable · ExportTimetable <small>(15-column CSV)</small><input type="file" name="timetable" accept=".csv" required></label>'+
  '<label>Class memberships · ExportStudentClass <small>(2-column CSV)</small><input type="file" name="memberships" accept=".csv" required></label>'+
  '<label><input type="checkbox" name="fictional" required> All three reports contain fictional records only.</label>'+
  '<div class="actions"><button>Validate and preview</button>'+sample+'</div></form>'+
  '<details><summary>Report formats, templates and limits</summary>'+
  '<p class="muted">Use the SM110 Active enrolment Data worksheet or the four-column CSV template. Keep the original report headings. Limits: 2,500 students, 50,000 timetable records, 75,000 memberships and 12 MB per report. Unassigned lessons are retained for review.</p>'+
  '<div class="actions"><button type="button" class="secondary" data-download="students">Student CSV template</button>'+
  '<button type="button" class="secondary" data-download="timetable">Timetable CSV template</button>'+
  '<button type="button" class="secondary" data-download="memberships">Class CSV template</button></div></details>');
}
function wizardPrepareImport(){
 const configuration=repeatImport?model.schoolConfigurations:wizardConfigurationHistory(setupPlan);
 return preparePublication(model,draft,profile,configuration);
}
function schoolPublicationImpact(previous,next){
 const same=previous?.schoolProfile?.year===next.schoolProfile.year&&previous.schoolProfile.name.trim().toLowerCase()===next.schoolProfile.name.trim().toLowerCase();
 const oldStudents=new Map((same?previous.students:[]).map(student=>[student.id,student]));
 const added=next.students.filter(student=>{
  const past=oldStudents.get(student.id);
  return !past||past.first!==student.first||past.last!==student.last;
 }).length;
 return {
  added,removed:(previous?.students.length||0)-(next.students.length-added),
  retained:Object.keys(next.attendance).length,
  archived:next.archivedAttendance.slice(previous?.archivedAttendance?.length||0)
 };
}
function wizardImpact(impact){
 if(!impact)return '';
 const fact=(label,value)=>'<div><dt>'+label+'</dt><dd>'+value.toLocaleString('en-AU')+'</dd></div>';
 const rows=impact.archived.slice(0,12).map(item=>'<li>'+esc([item.lesson?.date,item.lesson?.period,item.lesson?.code,item.reason].filter(Boolean).join(' · '))+'</li>').join('');
 const details=impact.archived.length?'<details><summary>Why rolls will be archived</summary><p>The original marks and certification are retained in the snapshot archive.</p>'+
  '<ul>'+rows+'</ul>'+(impact.archived.length>12?'<p>Showing 12 of '+impact.archived.length+' affected rolls.</p>':'')+'</details>':'';
 return '<section class="rf-import-impact" aria-labelledby="school-import-impact"><h3 id="school-import-impact">What will change</h3>'+
  '<dl class="rf-import-centre-facts">'+fact('New student records',impact.added)+fact('Student records removed from the current directory',impact.removed)+
  fact('Existing rolls retained',impact.retained)+fact('Rolls to archive',impact.archived.length)+'</dl>'+details+'</section>';
}
function wizardReviewPanel(){
 if(!draft||step!==2)return '';
 return panel('<h2>Validate, reconcile and publish</h2>'+wizardImpact(reviewImpact)+
  importWarnings(draft)+exclusionReview(draft)+
  '<details><summary>Preview proposed staff accounts</summary>'+pagedTable("review-staff",["Staff ID","Name","Proposed account"],draft.staff.map(s=>[esc(s.id),esc(s.first+" "+s.last),esc(s.username)]))+'</details>'+
  schoolImportRecordPreview(draft)+'<form id="apply"><label><input type="checkbox" required name="confirm"> '+
  'I reviewed the fictional identities and the attendance impact.</label>'+exclusionConfirmation(draft)+
  '<div class="actions"><button>'+(repeatImport?'Publish school data':'Populate school and accounts')+'</button>'+
  '<button type="button" class="secondary" data-act="discard">Discard preview</button></div></form>');
}
function wizardReturnToCentre(published=false){
 if(view!=='wizard'||session||importBusy||!importFlow)return false;
 if(params.get('embedded')==='1'&&window.parent!==window){
  window.parent.postMessage({type:'rollflow-school-import-return',published},location.origin);
  return true;
 }
 return false;
}
function wizardImportValidationNotice(error){
 const prefixes={students:/^(SM110|Student directory)/i,timetable:/^ExportTimetable/i,memberships:/^ExportStudentClass/i};
 const form=app.querySelector('#imports');
 if(!form)return;
 for(const [name,pattern] of Object.entries(prefixes)){
  const field=form.elements[name],invalid=pattern.test(error);
  if(invalid){field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby','notice');}
  else{field.removeAttribute('aria-invalid');field.removeAttribute('aria-describedby');}
 }
}
function wizardFinish(){
 if(view!=='wizard'||repeatImport||session||!model||draft||step<3)fail('Publish the school before opening the dashboard.');
 checkCurrent();
 if(params.get('embedded')==='1'&&window.parent!==window){
  window.parent.postMessage({type:'rollflow-school-setup-complete'},location.origin);
  return;
 }
 params.set('view','dashboard');
 history.replaceState(null,'',location.pathname+'?'+params.toString());
 view='dashboard';message('School setup complete.');render();
 app.querySelector('h1')?.setAttribute('tabindex','-1');app.querySelector('h1')?.focus();
}
function periodReview(m,editing=false){
 const days=[...new Set(m.lessons.map(l=>l.date))].sort(),periods=new Map();
 for(const l of m.lessons){const key=JSON.stringify([l.period,l.start,l.end]);if(!periods.has(key))periods.set(key,[l.period,l.start,l.end])}
 return panel('<h2>Review school periods and dates</h2><p>Coverage: '+esc(days[0]||"—")+' to '+esc(days.at(-1)||"—")+' · '+days.length+' school days.</p>'+table(["Period","Start","End"],[...periods.values()].sort((a,b)=>a[1].localeCompare(b[1])).map(r=>r.map(esc)))+'<form id="period-review">'+(!repeatImport&&setupType&&(draft||editing)?wizardConfiguration(m,editing):'')+
  '<label><input type="checkbox" name="periods_confirm" required> I reviewed the imported dates and bell times.</label><button>'+
  (editing?'Save school configuration':'Continue to reconciliation')+'</button></form>');
}
function searchDirectory(){return '<form id="directory-search" class="directory-search">'+window.RollFlowWorkspaceUI.finderSearch({id:'school-directory-query',label:'Search by name, ID or class',placeholder:'Search by name, ID or class…',query:directoryQuery,queryAttribute:'name="query"',submitOnClear:true,clearLabel:'Clear directory search'})+'<button>Search</button></form>'}
function matchDirectory(...values){return values.join(" ").toLowerCase().includes(directoryQuery.trim().toLowerCase())}
function movementDayPanel(m,staffId,index,scope){
 const ids=scope?[...scope.students]:m.students.map(s=>s.id),dates=[...new Set(m.lessons.map(l=>l.date))].sort();
 if(!dates.includes(movementDate))movementDate=dates.includes(schoolToday())?schoolToday():dates.at(-1)||"";
 if(!ids.includes(movementStudent))movementStudent="";
 const day=schoolMovementDay(m,movementDate,movementStudent,staffId,index);
 const records=rs=>rs.map(r=>esc(r.destination)+" · "+esc(r.departedAt)+" · "+(r.returnedAt?"Returned":"Currently out")).join("<br>");
 return panel('<h2>Student movement day review</h2><label>School day<select id="movement-day" data-smart-select="date" data-smart-min="11">'+dates.map(d=>'<option '+(d===movementDate?"selected":"")+'>'+esc(d)+'</option>').join("")+'</select></label><label>Student<select id="movement-student" data-smart-select="student"><option value="">Choose student</option>'+ids.map(id=>{const p=index.students.get(id);return schoolSmartStudent(p,id===movementStudent,p.first+" "+p.last+" · "+id)}).join("")+'</select></label>'+(day?table(["Imported session","Bell times","Recorded movements"],day.periods.map(p=>[esc(p.period),esc(p.start+"–"+p.end),records(p.records)]))+(day.outside.length?'<p>Other recorded sessions: '+records(day.outside)+'</p>':""):'<p>Select a student to review their recorded visits in the imported timetable periods.</p>'));
}
function movementPanel(m,staffId=null){
 const index=schoolIndex(m),scope=staffId===null?null:schoolStaffScope(m,staffId,index),rows=(m.movements||[]).filter(r=>!scope||scope.students.has(r.studentId));
 const names=id=>{const p=index.students.get(id);return p?p.first+" "+p.last:id};
 return panel('<h2>Student movement register</h2><p>'+rows.filter(r=>!r.returnedAt).length+' currently out · '+rows.filter(r=>r.returnedAt).length+' returned</p>'+table(["Student","Date / period","Destination","Departure","Return","Action"],rows.slice().reverse().map(r=>[esc(names(r.studentId)),esc(r.date+" · "+r.period),esc(r.destination),esc(r.departedAt),esc(r.returnedAt||"Currently out"),!r.returnedAt&&(staffId===null||r.staffId===staffId)?'<button class="secondary" data-return-pass="'+esc(r.id)+'">Mark returned</button>':"—"])))+'<div data-movement-day-editor>'+movementDayPanel(m,staffId,index,scope)+'</div>';
}
function casePanel(m,actor,mode,index=schoolIndex(m)){
 let rows=schoolCaseProjection(m,actor,mode,index).filter(r=>r.caseStatus);if(schoolR4Case)rows=rows.filter(r=>r.id===schoolR4Case);
 const name=id=>{const p=index.students.get(id)||index.staff.get(id);return p?p.first+" "+p.last:id||"Unassigned"};
 const day=schoolToday(),active=rows.filter(r=>r.caseStatus!=="Resolved");
 const metrics=[["Open cases",active.length],["Unassigned",active.filter(r=>!r.ownerId).length],["Overdue follow-ups",active.filter(r=>r.due&&r.due<day).length],["Escalated",active.filter(r=>r.caseStatus==="Escalated").length]];
 const forms=r=>{
  const hidden='<input type="hidden" name="case" value="'+esc(r.id)+'">';
  const note=label=>'<label>'+label+'<textarea name="note" required maxlength="500"></textarea></label>';
  const due='<label>Follow-up date<input type="date" name="due" min="'+day+'" value="'+esc(r.due>=day?r.due:day)+'" required></label>';
  const form=(action,body,label)=>'<form class="case-action" data-case-form="'+esc(action)+'">'+hidden+body+'<button>'+label+'</button></form>';
  const candidates=r.canAssign?schoolCaseCandidates(m,r.studentId,index):[];
  const assignment=r.canAssign?form("Assign",'<label>Case owner<select name="owner" data-smart-select="staff" required><option value="">Choose eligible leader</option>'+candidates.map(p=>schoolSmartStaff(p,{selected:r.ownerId===p.id,role:schoolSmartRole(m,index,p.id)})).join("")+'</select></label>'+due,"Assign case owner"):"";
  return assignment+(r.canWork?form("Intervention",note("Intervention strategy / result"),"Record intervention")+form("Follow-up",due+note("Follow-up plan"),"Schedule follow-up")+form("Resolve",note("Resolution outcome"),"Resolve case"):"")+(r.canEscalate&&r.caseStatus!=="Escalated"?form("Escalate",note("Escalation reason"),"Escalate case"):"");
 };
 return panel('<h2>Student support cases</h2>'+ (schoolR4Case?'<button type="button" class="secondary" data-school-case-all>Show all authorised cases</button>':'')+'<p class="muted">Fictional case records only. Escalation marks a case urgent; it does not send a notification or contact emergency services.</p><div class="grid workspace-metrics">'+metrics.map(([k,v])=>'<div class="metric"><span>'+esc(k)+'</span><strong>'+v+'</strong></div>').join("")+'</div>'+(!rows.length?'<p>No referrals in this workspace.</p>':rows.slice().reverse().map(r=>'<details class="case-detail" '+(schoolR4Case===r.id?'open':'')+'><summary>'+esc(name(r.studentId)+" · "+r.priority+" · "+r.caseStatus)+'</summary><p>Owner: '+esc(name(r.ownerId))+' · Follow-up: '+esc(r.due||"Not scheduled")+(r.due&&r.due<day&&r.caseStatus!=="Resolved"?' · Overdue':'')+'</p>'+(r.note!==undefined?'<p>'+esc(r.note)+'</p>':"")+(r.history?.length?table(["Action","Actor","Recorded","Detail"],r.history.map(h=>[esc(h.action),esc(name(h.actor)),esc(h.at),esc(h.note||[h.ownerId?"Assigned to "+name(h.ownerId):"",h.previousOwnerId?"Previous owner "+name(h.previousOwnerId):"",h.due?"Follow-up "+h.due:""].filter(Boolean).join(" · ")||"—")])):"")+forms(r)+'</details>').join("")));
}
function supportPanel(m,staffId=null){
 const index=schoolIndex(m),scope=staffId===null?null:schoolStaffScope(m,staffId,index),rows=(m.support||[]).filter(r=>!scope||r.staffId===staffId&&scope.students.has(r.studentId));
 const names=id=>{const p=index.students.get(id);return p?p.first+" "+p.last:id};
 const form=scope?'<form id="support"><label>Assigned student<select name="student" data-smart-select="student" required><option value="">Choose student</option>'+[...scope.students].map(id=>schoolSmartStudent(index.students.get(id))).join("")+'</select></label><label>Type<select name="kind"><option>Observation</option><option>Follow-up</option><option>Referral</option></select></label><div id="referral-fields" hidden><label>Referral priority<select name="priority"><option>Routine</option><option>Priority</option><option>Urgent</option></select></label><label>Follow-up date<input type="date" name="due" min="'+schoolToday()+'" value="'+schoolToday()+'"></label></div><label>Fictional note<textarea name="note" required maxlength="500"></textarea></label><button>Save support record</button></form>':"";
 return panel('<h2>Student support records</h2>'+form+table(["Student","Type","Note","Status","Action"],rows.filter(r=>r.kind!=="Referral").slice().reverse().map(r=>[esc(names(r.studentId)),esc(r.kind),esc(r.note),esc(r.status),r.status==="Open"?'<button class="secondary" data-complete-support="'+esc(r.id)+'">Complete</button>':"—"])))+casePanel(m,staffId,staffId===null?"admin":"teacher",index);
}
function workforcePanel(m,index){
 const dates=[...index.byDate.keys()].sort(),today=schoolToday();
 if(!dates.includes(workforceDate))workforceDate=dates.find(d=>d>=today)||dates.at(-1)||"";
 const day=index.byDate.get(workforceDate)||[],past=workforceDate<today,active=m.staff.filter(s=>s.active);
 const name=id=>{const p=index.staff.get(id);return p?p.first+" "+p.last:id||"Unassigned"};
 const absences=(m.absences||[]).filter(a=>a.date===workforceDate&&!a.cancelledAt);
 const workload=new Map();
 for(const l of day){const id=schoolLessonOwner(m,l,index);if(!id)continue;const counts=workload.get(id)||{regular:0,relief:0};counts[l.staff===id?"regular":"relief"]++;workload.set(id,counts)}
 const affected=day.filter(l=>schoolNeedsCover(m,l,index)||schoolCover(m,l.key,index));
 const uncovered=affected.filter(l=>!schoolCover(m,l.key,index)&&!m.attendance[l.key]),covered=affected.filter(l=>schoolCover(m,l.key,index));
 if(!uncovered.some(l=>l.key===workforceLesson))workforceLesson=uncovered[0]?.key||"";
 const candidates=schoolAvailableRelief(m,workforceLesson,index);
 const option=(value,label)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>';
 const absenceForm=past?"":'<form id="staff-absence"><label>Staff member<select name="staff" data-smart-select="staff" required><option value="">Choose staff member</option>'+active.filter(s=>!schoolAbsence(m,s.id,workforceDate,index)).map(s=>schoolSmartStaff(s)).join("")+'</select></label><button>Record full-day absence</button></form>';
 const assignForm=past||!uncovered.length?"":'<form id="relief-assign"><label>Lesson requiring cover<select name="lesson" id="workforce-lesson" data-smart-select="lesson">'+uncovered.map(l=>schoolSmartLesson(l,index,l.period+" · "+l.code+" · "+l.start+"–"+l.end,l.key===workforceLesson)).join("")+'</select></label><label>Available staff<select name="relief" data-smart-select="staff" required><option value="">Choose available staff</option>'+candidates.map(s=>schoolSmartStaff(s,{extra:s.changed?"Available for this lesson":"Available · First sign-in required",label:name(s.id)+(s.changed?"":" · First sign-in required")})).join("")+'</select></label><p class="muted">'+candidates.length+' available active staff; timetable and other cover overlaps checked. Confirm their duty and suitability manually.</p><button '+(!candidates.length?'disabled':'')+'>Assign relief teacher</button></form>';
 return panel('<h1>Relief &amp; Workforce Management</h1><p class="muted">Manage fictional full-day absences and lesson cover. Original timetable keys remain unchanged. Availability is based on imported teaching allocations, not external bookings or duty rosters.</p><label>School day<select id="workforce-day" data-smart-select="date" data-smart-min="11">'+dates.map(d=>'<option '+(d===workforceDate?'selected':'')+'>'+esc(d)+'</option>').join("")+'</select></label><div class="grid workspace-metrics">'+[["Absent staff",absences.length],["Uncovered lessons",uncovered.length],["Assigned cover",covered.length]].map(([k,v])=>'<div class="metric"><span>'+k+'</span><strong>'+v+'</strong></div>').join("")+'</div>'+(past?'<p>Historical school day · read only</p>':""))+
 panel('<h2>Daily workforce overview</h2>'+pagedTable("workforce-staff",["Staff","Availability","Own lessons","Relief lessons"],m.staff.map(s=>[esc(name(s.id)),!s.active?"Inactive":schoolAbsence(m,s.id,workforceDate,index)?"Absent":"Active · check timetable",workload.get(s.id)?.regular||0,workload.get(s.id)?.relief||0])))+
 panel('<h2>Staff absences</h2>'+absenceForm+table(["Staff","Date","Action"],absences.map(a=>[esc(name(a.staffId)),esc(a.date),past?"—":'<button type="button" class="secondary" data-cancel-absence="'+esc(a.id)+'">Restore availability</button>'])))+
 panel('<h2>Lessons requiring cover</h2>'+assignForm+pagedTable("cover-needed",["Period / time","Class","Room","Original staff"],uncovered.map(l=>[esc(l.period+" · "+l.start+"–"+l.end),esc(l.code),esc(l.room||"—"),esc(name(l.staff))]))+(uncovered.length?"":"<p>No uncovered pending lessons for this day.</p>"))+
 panel('<h2>Relief allocations</h2>'+pagedTable("cover-assigned",["Period","Class","Original staff","Relief teacher","Status","Action"],covered.map(l=>{const a=schoolCover(m,l.key,index),locked=!!m.attendance[l.key]||(m.movements||[]).some(r=>r.lessonKey===l.key&&r.staffId===a.reliefId);return [esc(l.period),esc(l.code),esc(name(l.staff)),esc(name(a.reliefId)),m.attendance[l.key]?"Roll submitted":"Assigned",past||locked?"Retained":'<button type="button" class="secondary" data-cancel-relief="'+esc(a.id)+'">Cancel allocation</button>']}))+'<p class="muted">Cancelled records are retained in the fictional snapshot history.</p>')+
 panel('<h2>Workforce change history</h2>'+pagedTable("workforce-history",["Record","Staff","Created","Cancelled"],[...(m.absences||[]).filter(a=>a.date===workforceDate).map(a=>["Full-day absence",esc(name(a.staffId)),esc(a.at),esc(a.cancelledAt||"—")]),...(m.reliefAssignments||[]).filter(a=>a.date===workforceDate).map(a=>[esc(index.lessons.get(a.lessonKey)?.code||"Relief allocation"),esc(name(a.reliefId)),esc(a.at),esc(a.cancelledAt||"—")])])+'<p class="muted">'+(m.archivedOperations||[]).filter(r=>r.kind==="absence"||r.kind==="relief").length+' archived workforce records in the exported snapshot.</p>');
}
function leadershipAdminPanel(m,index){
 const option=(value,label)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>';
 const choices=roleChoice==="hod"?'<label>Imported subject<select name="scope" data-smart-select="subject" data-smart-min="11" required><option value="">Choose subject</option>'+[...new Set(m.classes.map(c=>c.subject))].sort().map(x=>option(x,x)).join("")+'</select></label>':roleChoice==="ylc"?'<label>Year level<select name="scope" required><option value="">Choose year</option>'+[...new Set(m.students.map(s=>s.year))].sort((a,b)=>a-b).map(y=>option(y,y===0?"Prep":"Year "+y)).join("")+'</select></label>':"";
 const name=id=>{const p=index.staff.get(id);return p?p.first+" "+p.last:id};
 const label=a=>a?LEADERSHIP_ROLES[a.role]?.label||a.role:"Teacher only";
 const scope=a=>a?.subject??(a?.year!==undefined?"Year "+a.year:"Whole school");
 return panel('<h1>Leadership role assignments</h1><p>Assign one additional responsibility to an active imported staff identity. HOD scope is one imported subject, not an inferred faculty. Teachers retain their own teaching workspace.</p><form id="leadership-assignment"><label>Staff member<select name="staff" data-smart-select="staff" required><option value="">Choose active staff</option>'+m.staff.filter(p=>p.active).map(p=>schoolSmartStaff(p,{role:schoolSmartRole(m,index,p.id)})).join("")+'</select></label><label>Role<select name="role" id="leadership-role">'+[["teacher","Teacher only"],...Object.entries(LEADERSHIP_ROLES).map(([k,v])=>[k,v.label])].map(([k,v])=>'<option value="'+esc(k)+'" '+(roleChoice===k?"selected":"")+'>'+esc(v)+'</option>').join("")+'</select></label>'+choices+'<button>Save leadership assignment</button></form>')+
 panel('<h2>Current leadership assignments</h2>'+pagedTable("leadership-current",["Staff","Role","Scope"],(m.leadership||[]).filter(a=>schoolLeadershipAssignment(m,a.staffId,index)).map(a=>[esc(name(a.staffId)),esc(label(a)),esc(scope(a))])))+
 panel('<h2>Assignment history</h2>'+pagedTable("leadership-history",["Staff ID","Previous role","New role","Date"],(m.leadershipHistory||[]).filter(r=>r.schoolProfile?.name===m.schoolProfile?.name&&r.schoolProfile?.year===m.schoolProfile?.year).slice().reverse().map(r=>[esc(r.staffId),esc(label(r.before)),esc(label(r.after)),esc(r.at)])));
}
// Navigation receives only routes authorised by the existing imported scope.
function schoolWorkspaceNav(context,routes,attribute,active){
 return window.RollFlowWorkspaceNavigation.groupsForRoutes(context,routes).map(group=>
  group.routes.map(route=>'<button type="button" class="secondary" '+attribute+'="'+esc(route)+'" data-rf-module="'+esc(group.moduleId)+'" aria-pressed="'+(active===route)+'" '+(active===route?'aria-current="page"':'')+'>'+esc(group.label)+'</button>').join("")
 ).join("");
}
const schoolStaffPages=["workforce","schedule","classes","students","attendance","movements","classroom-management","support","alerts"];
function leadershipPanel(m,u,index){
 const assignment=schoolLeadershipAssignment(m,u.id,index);
 const dates=[...index.byDate.keys()].sort(),today=schoolToday();
 if(!dates.includes(leaderDate))leaderDate=dates.includes(today)?today:dates.find(d=>d>=today)||dates.at(-1)||today;
 const data=schoolLeadershipSnapshot(m,u.id,leaderDate,index,today);
 if(!data)return panel('<h1>Leadership workspace unavailable</h1><button data-act="signout">Sign out</button>');
 const def=LEADERSHIP_ROLES[data.role],scopeText=assignment.subject??(assignment.year!==undefined?(assignment.year===0?"Prep":"Year "+assignment.year):"Whole school");
 const labels={overview:"Overview",alerts:"Staff updates",attendance:"Attendance",students:"Student directory",support:"Student support",movements:"Movements",workforce:"Workforce",timetable:"Timetable"};
 const pages=["overview","alerts",...(schoolOperationsProjection(m,"reports",{actor:u.id,mode:"leadership"})?["reports"]:[]),...data.sections,...(data.sections.includes("timetable")?["classes"]:[]),...(data.sections.includes("workforce")?["staff"]:[]),...(schoolP2.activity.roles.includes(data.role)?["classroom-management","class-creator"]:[])];if(!pages.includes(leaderPage))leaderPage="overview";
 const studentNames=new Map(data.students.map(p=>[p.id,p.first+" "+p.last]));
 const staffName=id=>{const p=index.staff.get(id);return p?p.first+" "+p.last:id||"Unassigned"};
 const head=panel('<div class="workspace-heading"><div><span class="eyebrow">IMPORTED SCHOOL · LEADERSHIP WORKSPACE</span><h1>'+esc(def.label)+' dashboard</h1><p>'+esc(u.first+" "+u.last+' · '+scopeText)+'</p></div><div class="actions"><button class="secondary" data-act="teacher-mode">My teaching workspace</button>'+(schoolDelegations(m,u.id).length?'<button class="secondary" data-act="enter-delegated">Delegated workspaces</button>':"")+'<button class="secondary" data-act="signout">Sign out</button></div></div><p class="muted">Fictional responsibility workspace. Available actions depend on the assigned role.</p><nav class="workspace-nav" aria-label="Leadership sections">'+schoolWorkspaceNav("imported-leader",pages,"data-leader-page",leaderPage)+'</nav><label>School day<select id="leader-day" data-smart-select="date" data-smart-min="11">'+dates.map(d=>'<option '+(d===leaderDate?"selected":"")+'>'+esc(d)+'</option>').join("")+'</select></label>');
 const sections={};
 const submitted=data.attendance.filter(r=>r.status==="Submitted"),total=submitted.reduce((n,r)=>n+r.total,0),present=submitted.reduce((n,r)=>n+r.Present+r.Late,0);
 const metrics=[];
 if(data.sections.includes("students"))metrics.push(["Scoped students",data.students.length]);
 if(data.sections.includes("timetable"))metrics.push(["Scheduled lessons",data.timetable.length]);
 if(data.sections.includes("attendance"))metrics.push(["Submitted rolls",submitted.length],["Pending rolls",data.attendance.filter(r=>r.status==="Not submitted").length],["Attendance",total?(present*100/total).toFixed(1)+"%":"—"]);
 if(data.sections.includes("workforce"))metrics.push(["Absent staff",data.absences.length],["Cover required",data.workforce.filter(r=>r.status==="Cover required").length]);
 if(data.sections.includes("support"))metrics.push(["Open support records",data.support.filter(r=>r.status==="Open").length]);
 if(data.sections.includes("movements"))metrics.push(["Open movements",data.movements.filter(r=>!r.returnedAt).length]);
 sections.overview=panel('<h2>Operational summary</h2><p>'+esc(leaderDate)+' · '+esc(scopeText)+'</p><div class="grid workspace-metrics">'+metrics.map(([k,v])=>'<div class="metric"><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join("")+'</div><p class="muted">Attendance is based on submitted in-scope marks only; late counts as present. Support counts cover all published dates.</p>');
 sections.attendance=()=>panel('<h2>Scoped attendance</h2>'+pagedTable("leader-attendance",["Class","Period","Status","Present","Absent","Late"],data.attendance.map(r=>[esc(r.code),esc(r.period),esc(r.status),r.Present,r.Absent,r.Late]))+'<h3>Student attendance for selected day</h3>'+pagedTable("leader-attendance-students",["Student","Present","Absent","Late","Attendance"],data.studentTotals.map(r=>[esc(studentNames.get(r.studentId)||r.studentId),r.Present,r.Absent,r.Late,((r.Present+r.Late)*100/r.total).toFixed(1)+"%"])));
 sections.students=()=>schoolP2Directory("students");
 sections.classes=()=>schoolP2ClassContent();
 sections.staff=()=>schoolP2Directory("staff");
 sections["classroom-management"]=()=>schoolP3ClassroomContent();
 sections['class-creator']=()=>{
  const access=schoolActivityAccess(m,u.id);
  return access?schoolP2.activity.creator(access,schoolServiceArray(m,'activitySessions')):panel('<h2>Access unavailable</h2>');
 };

 sections.alerts=()=>operationalAlertPanel(m,u.id,"leadership",index);
 sections.support=()=>panel('<h2>Student support status</h2><p>Summary only for unowned records; assigned case owners may manage their cases below.</p>'+pagedTable("leader-support",["Student","Type","Status","Recorded"],data.support.map(r=>[esc(studentNames.get(r.studentId)||r.studentId),esc(r.kind),esc(r.caseStatus||r.status),esc(r.at)])))+casePanel(m,u.id,"leadership",index);
 sections.movements=()=>panel('<h2>Student movements</h2>'+pagedTable("leader-movements",["Student","Destination","Departure","Return"],data.movements.map(r=>[esc(studentNames.get(r.studentId)||r.studentId),esc(r.destination),esc(r.departedAt),esc(r.returnedAt||"Currently out")])));
 sections.workforce=()=>panel('<h2>Workforce overview</h2>'+pagedTable("leader-absence",["Absent staff","Date"],data.absences.map(r=>[esc(staffName(r.staffId)),esc(r.date)]))+pagedTable("leader-workforce",["Class","Period","Original staff","Assigned staff","Status"],data.workforce.map(r=>[esc(r.code),esc(r.period),esc(staffName(r.originalStaffId)),esc(staffName(r.staffId)),esc(r.status)])));
 sections.reports=()=>schoolP4Workflow("reports");
 sections.timetable=()=>schoolP2MasterContent();
 return head+(leaderPage==="overview"?sections.overview:sections[leaderPage]());
}
function schoolAlertThresholdPanel(m){
 const settings=schoolAlertSettings(m);
 return panel('<h2>Alert thresholds</h2><p>Settings apply to this fictional school. All times use Brisbane time.</p><form id="alert-settings">'+Object.entries(ALERT_RULES).map(([k,r])=>'<label>'+esc(r.label)+'<input type="number" name="'+esc(k)+'" min="'+r.min+'" max="'+r.max+'" step="1" required value="'+settings[k]+'"></label>').join("")+'<button>Save alert thresholds</button></form>');
}
function operationalAlertPanel(m,actor=null,mode="admin",index=schoolIndex(m)){
 const now=new Date(),rows=schoolOperationalAlerts(m,actor,mode,now,index),pending=rows.filter(r=>!r.acknowledgedAt),urgent=pending.filter(r=>r.severity==="Urgent");
 const settingsForm=actor===null&&mode==="admin"?schoolAlertThresholdPanel(m):"";
 return panel('<div class="workspace-heading"><div><h1>Operational alerts</h1><p class="muted">Current conditions · '+esc(schoolToday(now))+' · Brisbane time</p></div><button type="button" class="secondary" data-act="refresh-alerts">Refresh alerts</button></div><div class="grid workspace-metrics">'+[["Active alerts",rows.length],["Unacknowledged",pending.length],["Urgent unacknowledged",urgent.length],["Acknowledged",rows.length-pending.length]].map(([k,v])=>'<div class="metric"><span>'+esc(k)+'</span><strong>'+v+'</strong></div>').join("")+'</div><p class="muted">Acknowledging records that you have seen an alert; it does not fix the underlying issue or dismiss it for other users. Alerts disappear from the active list when their condition clears or falls outside the configured window. No external notifications are sent.</p><label>Show alerts<select id="alert-filter">'+[["all","All active alerts"],["unacknowledged","Unacknowledged"],["urgent","Urgent"],["attendance","Attendance"],["workforce","Workforce"],["movements","Movements"],["support","Student support"]].map(([k,v])=>'<option value="'+k+'" '+(alertFilter===k?"selected":"")+'>'+esc(v)+'</option>').join("")+'</select></label>'+pagedTable("operational-alerts",["Severity","Alert","Detail","Acknowledgement"],rows.filter(r=>alertFilter==="all"||alertFilter==="unacknowledged"&&!r.acknowledgedAt||alertFilter==="urgent"&&r.severity==="Urgent"||alertFilter===r.section).map(r=>[esc(r.severity),esc(r.title),esc(r.detail),r.acknowledgedAt?'Acknowledged · '+esc(r.acknowledgedAt):'<button type="button" class="secondary" data-ack-alert="'+esc(r.id)+'" data-alert-signature="'+esc(r.signature)+'">Acknowledge</button>']))+(!rows.length?'<p>No active alerts in this workspace.</p>':""))+settingsForm;
}
function delegationLabel(a){return LEADERSHIP_ROLES[a.role].label+" · "+(a.subject??(a.year!==undefined?(a.year===0?"Prep":"Year "+a.year):"Whole school"))}
function permissionsPanel(m,index){
 const today=schoolToday(),draft=permissionDraft||{staffId:"",role:"principal",start:today,end:"",grants:[]},role=draft.role;
 const opt=(v,label,selected)=>'<option value="'+esc(v)+'" '+(String(v)===String(selected)?"selected":"")+'>'+esc(label)+'</option>';
 const scope=role==="hod"?'<label>Subject<select name="scope" data-smart-select="subject" data-smart-min="11" required><option value="">Choose subject</option>'+[...new Set(m.classes.map(c=>c.subject))].sort().map(x=>opt(x,x,draft.subject)).join("")+'</select></label>':role==="ylc"?'<label>Year level<select name="scope" required><option value="">Choose year</option>'+[...new Set(m.students.map(p=>p.year))].sort((a,b)=>a-b).map(x=>opt(x,x===0?"Prep":"Year "+x,draft.year)).join("")+'</select></label>':"";
 const actions=Object.entries(DELEGATED_ACTIONS).filter(([,v])=>v.roles.includes(role));
 return panel('<h1>Delegated permissions</h1><p>Assign additional role contexts independently. Grants apply only within the selected role and scope. Existing primary leadership and teaching permissions are unchanged. All assignments are fictional.</p><form id="delegation-config"><input type="hidden" name="id" value="'+esc(draft.id||"")+'"><label>Staff<select name="staff" data-smart-select="staff" required><option value="">Choose active staff</option>'+m.staff.filter(p=>p.active).map(p=>schoolSmartStaff(p,{selected:String(p.id)===String(draft.staffId),role:schoolSmartRole(m,index,p.id)})).join("")+'</select></label><label>Additional role<select id="delegation-role" name="role">'+Object.entries(LEADERSHIP_ROLES).map(([k,v])=>opt(k,v.label,role)).join("")+'</select></label>'+scope+'<label>Starts (Brisbane date)<input type="date" name="start" required value="'+esc(draft.start)+'"></label><label>Expires (inclusive; optional)<input type="date" name="end" value="'+esc(draft.end||"")+'"></label><fieldset><legend>Management permissions — none selected means read-only</legend>'+actions.map(([k,v])=>'<label><input type="checkbox" name="grant" value="'+esc(k)+'" '+(draft.grants.includes(k)?"checked":"")+'> '+esc(v.label)+'</label>').join("")+'</fieldset><button>Save delegated assignment</button> '+(draft.id?'<button type="button" class="secondary" data-act="clear-delegation">Cancel edit</button>':"")+'</form>')+
 panel('<h2>Role and action matrix</h2>'+table(["Role",...Object.values(DELEGATED_ACTIONS).map(v=>v.label)],Object.entries(LEADERSHIP_ROLES).map(([k,v])=>[esc(v.label),...Object.values(DELEGATED_ACTIONS).map(a=>a.roles.includes(k)?"Available":"—")])))+
 panel('<h2>Additional role assignments</h2>'+pagedTable("delegations",["Staff","Role / scope","Start","Expiry","Grants","State","Actions"],(m.delegations||[]).map(a=>[esc(a.staffId),esc(delegationLabel(a)),esc(a.start),esc(a.end||"No expiry"),esc(a.grants.map(g=>DELEGATED_ACTIONS[g]?.label||g).join("; ")||"Read only"),a.revokedAt?"Revoked":a.end&&a.end<today?"Expired":a.start>today?"Scheduled":"Active",a.revokedAt?"—":'<button type="button" class="secondary" data-edit-delegation="'+esc(a.id)+'">Edit assignment</button> <button type="button" class="secondary" data-revoke-delegation="'+esc(a.id)+'">Revoke assignment</button>'])))+
 panel('<h2>Permission audit history</h2>'+pagedTable("permissions-history",["Event","Actor","Assignment","Time"],(m.permissionHistory||[]).filter(e=>e.schoolProfile?.name===m.schoolProfile?.name&&e.schoolProfile?.year===m.schoolProfile?.year).slice().reverse().map(e=>[esc(e.action),esc(e.actor||"Administrator"),esc(e.after?.staffId||e.assignmentId),esc(e.at)])));
}
function delegatedPanel(m,u,index){
 const now=new Date(),today=schoolToday(now),assignments=schoolDelegations(m,u.id,now,index);
 if(!assignments.some(a=>a.id===delegationId))delegationId=assignments[0]?.id||"";
 const ctx=schoolDelegatedContext(m,u.id,delegationId,now,index),opt=(v,label,selected)=>'<option value="'+esc(v)+'" '+(v===selected?"selected":"")+'>'+esc(label)+'</option>';
 const heading=panel('<div class="workspace-heading"><div><span class="eyebrow">IMPORTED SCHOOL · DELEGATED WORKSPACE</span><h1>Delegated management</h1><p>'+esc(u.first+" "+u.last)+'</p></div><div class="actions"><button type="button" class="secondary" data-act="exit-delegated">Return to normal workspace</button><button type="button" class="secondary" data-act="signout">Sign out</button></div></div>'+(!ctx?'<p>No currently active additional role assignments.</p>':'<label>Active role context<select id="delegation-context">'+assignments.map(a=>opt(a.id,delegationLabel(a),delegationId)).join("")+'</select></label><p>Expires: '+esc(ctx.assignment.end||"No expiry")+' · '+esc(ctx.assignment.grants.map(g=>DELEGATED_ACTIONS[g].label).join("; ")||"Read-only access")+'</p><p class="muted">Only the selected role is used. Grants do not combine across role scopes.</p>'));
 if(!ctx)return heading;
 const dates=[...index.byDate.keys()].sort();if(!dates.includes(delegationDay))delegationDay=dates.find(d=>d>=today)||dates.at(-1)||today;
 const data=schoolLeadershipSnapshot(ctx.roleView,u.id,delegationDay,index,today),can=(g,t)=>schoolContextAllows(m,ctx,g,t,index),scoped=(index.byDate.get(delegationDay)||[]).filter(l=>ctx.scope.lessonKeys.has(l.key)),name=id=>{const p=index.students.get(id)||index.staff.get(id);return p?p.first+" "+p.last:id||"Unassigned"};
 const form=(action,body,label)=>'<form data-delegated-form="'+action+'">'+body+'<button>'+label+'</button></form>';
 const select=(label,key,options,id="",kind="")=>'<label>'+label+'<select name="'+key+'" '+(id?'id="'+id+'"':"")+(kind?' data-smart-select="'+kind+'"':"")+' required>'+options+'</select></label>';
 const note=label=>'<label>'+label+'<textarea name="reason" required maxlength="500"></textarea></label>';
 const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
 let out=heading+panel('<h2>Scoped role overview</h2><label>School day<select id="delegation-day" data-smart-select="date" data-smart-min="11">'+dates.map(d=>opt(d,d,delegationDay)).join("")+'</select></label><div class="grid workspace-metrics">'+[["Scoped lessons",data.timetable.length],...(data.sections.includes("students")?[["Scoped students",data.students.length]]:[]),...(data.sections.includes("attendance")?[["Submitted rolls",data.attendance.filter(r=>r.status==="Submitted").length]]:[]),...(data.sections.includes("workforce")?[["Cover required",data.workforce.filter(r=>r.status==="Cover required").length]]:[]),...(data.sections.includes("support")?[["Open support records",data.support.filter(r=>r.status==="Open").length]]:[])].map(([k,v])=>'<div class="metric"><span>'+esc(k)+'</span><strong>'+v+'</strong></div>').join("")+'</div>');
 if(data.sections.includes("timetable"))out+=panel('<h2>Scoped timetable</h2>'+pagedTable("delegated-timetable",["Period","Class","Time","Assigned staff"],data.timetable.map(l=>[esc(l.period),esc(l.code),esc(l.start+"–"+l.end),esc(name(l.staffId))])));
 if(data.sections.includes("students"))out+=panel('<h2>Scoped students</h2>'+pagedTable("delegated-students",["Student","ID","Year"],data.students.map(p=>[esc(name(p.id)),esc(p.id),esc(p.year)])));
 if(data.sections.includes("attendance"))out+=panel('<h2>Scoped attendance</h2>'+pagedTable("delegated-attendance",["Period","Class","Status","Present","Absent","Late"],data.attendance.map(r=>[esc(r.period),esc(r.code),esc(r.status),r.Present,r.Absent,r.Late])));
 if(data.sections.includes("movements"))out+=panel('<h2>Scoped movements</h2>'+pagedTable("delegated-movements",["Student","Destination","Returned"],data.movements.map(r=>[esc(name(r.studentId)),esc(r.destination),esc(r.returnedAt||"Currently out")])));
 if(data.sections.includes("support"))out+=panel('<h2>Scoped support status</h2>'+pagedTable("delegated-support",["Student","Type","Status"],data.support.map(r=>[esc(name(r.studentId)),esc(r.kind),esc(r.caseStatus||r.status)])));
 if(data.sections.includes("workforce"))out+=panel('<h2>Scoped workforce</h2>'+pagedTable("delegated-workforce",["Class","Period","Assigned staff","Status"],data.workforce.map(r=>[esc(r.code),esc(r.period),esc(name(r.staffId)),esc(r.status)])));
 const rolls=scoped.filter(l=>m.attendance[l.key]&&can("attendance.correct",l.key));
 if(!rolls.some(l=>l.key===delegationRoll))delegationRoll=rolls[0]?.key||"";
 if(ctx.assignment.grants.includes("attendance.correct")){
  const l=index.lessons.get(delegationRoll),marks=m.attendance[delegationRoll],ids=l?[...(ctx.scope.rosters.get(l.code)||[])].filter(id=>Object.hasOwn(marks,id)):[];
  out+=panel('<h2>Delegated attendance correction</h2>'+(ids.length?form("attendance.correct",select("Submitted roll","target",rolls.map(l=>schoolSmartLesson(l,index,l.period+" · "+l.code,l.key===delegationRoll)).join(""),"delegation-roll","lesson")+ids.map(id=>select(esc(name(id)),"mark:"+id,["Present","Absent","Late"].map(v=>opt(v,v,marks[id])).join(""))).join("")+note("Correction reason"),"Save delegated correction"):'<p>No submitted rolls in this scope and date.</p>'));
 }
 if(ctx.assignment.grants.includes("workforce.cover")){
  const uncovered=scoped.filter(l=>can("workforce.cover",l.key)&&schoolNeedsCover(m,l,index)&&!schoolCover(m,l.key,index));
  if(!uncovered.some(l=>l.key===delegationCover))delegationCover=uncovered[0]?.key||"";
  const candidates=schoolAvailableRelief(m,delegationCover,index);
  const covered=scoped.map(l=>schoolCover(m,l.key,index)).filter(a=>a&&can("workforce.cover",a.lessonKey));
  out+=panel('<h2>Delegated relief allocation</h2>'+(uncovered.length?form("cover.assign",select("Uncovered lesson","target",uncovered.map(l=>schoolSmartLesson(l,index,l.period+" · "+l.code,l.key===delegationCover)).join(""),"delegation-cover","lesson")+select("Available relief staff","reliefId",'<option value="">Choose staff</option>'+candidates.map(p=>schoolSmartStaff(p,{extra:"Available for this lesson"})).join(""),"","staff"),"Assign delegated cover"):"<p>No uncovered lessons.</p>")+(covered.length?form("cover.cancel",select("Cover to cancel","target",covered.map(a=>{const l=index.lessons.get(a.lessonKey),p=index.staff.get(a.reliefId);return schoolSmartOption(a.id,l.code+" · "+name(a.reliefId),{primary:l.code,detail:[l.period,name(a.reliefId),p?.staffCode||p?.id]})}).join(""),"","record"),"Cancel delegated cover"):""));
 }
 if(ctx.assignment.grants.includes("workforce.absence")){
  const active=m.staff.filter(p=>p.active&&can("workforce.absence",p.id)),absences=(m.absences||[]).filter(a=>a.date===delegationDay&&!a.cancelledAt&&can("workforce.absence",a.staffId));
  out+=panel('<h2>Delegated full-day absences</h2>'+form("absence.record",hidden("date",delegationDay)+select("Staff","target",'<option value="">Choose staff</option>'+active.map(p=>schoolSmartStaff(p)).join(""),"","staff"),"Record delegated absence")+(absences.length?form("absence.restore",select("Absence","target",absences.map(a=>{const p=index.staff.get(a.staffId);return schoolSmartOption(a.id,name(a.staffId),{detail:[p?.staffCode||p?.id]})}).join(""),"","record"),"Restore delegated absence"):""));
 }
 if(ctx.assignment.grants.includes("movement.return")){
  const rows=(m.movements||[]).filter(r=>can("movement.return",r.id));
  out+=panel('<h2>Delegated student movement returns</h2>'+(rows.length?form("movement.return",select("Open movement","target",rows.map(r=>{const p=index.students.get(r.studentId);return schoolSmartOption(r.id,name(r.studentId)+" · "+r.destination,{primary:name(r.studentId),detail:[p?.id,schoolYearLabel(p?.year),r.destination]})}).join(""),"","record"),"Return delegated movement"):"<p>No open movements in scope.</p>"));
 }
 if(ctx.assignment.grants.includes("support.assign")){
  const cases=(m.support||[]).filter(r=>can("support.assign",r.id));
  if(!cases.some(r=>r.id===delegationCase))delegationCase=cases[0]?.id||"";
  const r=cases.find(x=>x.id===delegationCase),owners=r?schoolCaseCandidates(m,r.studentId,index):[];
  out+=panel('<h2>Delegated referral allocation</h2>'+(r?form("support.assign",select("Referral","target",cases.map(c=>{const p=index.students.get(c.studentId);return schoolSmartOption(c.id,name(c.studentId)+" · "+schoolCaseState(c),{primary:name(c.studentId),detail:[p?.id,schoolYearLabel(p?.year),schoolCaseState(c)],selected:c.id===delegationCase})}).join(""),"delegation-case","record")+select("Eligible primary leadership owner","ownerId",'<option value="">Choose owner</option>'+owners.map(p=>schoolSmartStaff(p,{selected:p.id===r.ownerId,role:schoolSmartRole(m,index,p.id)})).join(""),"","staff")+'<label>Follow-up date<input type="date" name="due" required min="'+today+'" value="'+esc(r.due>=today?r.due:today)+'"></label>',"Allocate delegated referral"):"<p>No active referrals in scope.</p>"));
 }
 return out;
}
function importedDirectory(m,kind){
 const index=schoolIndex(m);
 if(kind==="staff"){staffFinderVM=schoolStaffFinderProjection(m,new Date(),index);return window.RollFlowStaffFinder.render(staffFinderVM,staffFinderState)}
 if(kind==="dashboard"){
  dashboardVM=schoolAdminDashboardProjection(m,dashboardDay,new Date(),index);
  return window.RollFlowAdminDashboard.render(dashboardVM,{customizing:dashboardCustom});
 }
 if(kind==="students"){studentFinderVM=schoolStudentFinderProjection(m,new Date(),index);return window.RollFlowStudentFinder.render(studentFinderVM,studentFinderState)}
 if(kind==="classes")return schoolP2ClassContent();
 if(kind==="master")return schoolP2MasterContent();
 if(kind==="master"||kind==="timetable"){
  const dates=[...new Set(m.lessons.map(l=>l.date))].sort();const date=selectedDate&&dates.includes(selectedDate)?selectedDate:dates[0];
  return panel('<h1>'+ (kind==="master"?"Master Timetable":"Timetable Management")+'</h1><label>School day<select id="school-day" data-smart-select="date" data-smart-min="11">'+dates.map(d=>'<option '+(d===date?'selected':'')+'>'+esc(d)+'</option>').join("")+'</select></label>'+searchDirectory()+pagedTable("timetable",["Period","Time","Class","Original staff","Assigned staff","Room"],(index.byDate.get(date)||[]).filter(l=>directoryExact?l.room===directoryExact:matchDirectory(l.period,l.code,l.room,l.staff,index.staff.get(l.staff)?.first,index.staff.get(l.staff)?.last)).map(l=>[esc(l.period),esc(l.start+"–"+l.end),esc(l.code),esc(l.staff||"Unassigned"),esc(schoolLessonOwner(m,l,index)||"Cover required")+(schoolCover(m,l.key,index)?" · Relief":""),esc(l.room||"—")])));
 }
 if(kind==="classroom-management")return schoolP3ClassroomContent();
 if(kind==="permissions")return permissionsPanel(m,index);
 if(kind==="alerts")return operationalAlertPanel(m,null,"admin",index);
 if(kind==="leadership")return leadershipAdminPanel(m,index);
 if(kind==="workforce")return workforcePanel(m,index);
 if(kind==="movements")return panel("<h1>Student Movements</h1>")+movementPanel(m)+'<div data-movement-destination-editor>'+panel('<h2>Manage movement destinations</h2><form id="destination"><label>New destination<input name="name" required maxlength="50"></label><button>Add destination</button></form>'+table(["Destination","Action"],schoolDestinations(m).map(d=>[esc(d),'<button class="secondary" data-remove-destination="'+esc(d)+'" '+(schoolDestinations(m).length===1?'disabled':'')+'>Remove</button>'])))+'</div>';
 if(kind==="student-actions"||kind==="support")return panel("<h1>Student Support</h1>")+supportPanel(m);
 if(kind==="attendance"){
  const summary=schoolAttendanceSummary(m,index,attendanceDate),rows=summary.rows;
  return panel('<h1>Attendance Overview</h1><label>School day<input type="date" id="attendance-day" value="'+esc(attendanceDate)+'"></label><button type="button" class="secondary" data-act="all-attendance-days">All imported days</button><p>'+(attendanceDate?esc(attendanceDate)+" · ":"All imported days · ")+rows.length+' fictional class rolls saved · '+(m.archivedAttendance||[]).length+' archived rolls (available in the fictional school snapshot)</p>'+pagedTable("attendance-rolls",["Date","Period","Class","Recorded by","Present","Absent","Late"],rows.map(r=>[esc(r.lesson.date),esc(r.lesson.period),esc(r.lesson.code),esc(m.attendanceReceipts?.[r.lesson.key]?.staffId||r.lesson.staff)+(m.attendanceReceipts?.[r.lesson.key]?.relief?" · Relief":""),r.Present,r.Absent,r.Late]))+'<p>'+ (m.attendanceCorrections||[]).length+' recorded attendance corrections (included in the fictional school snapshot).</p><h2>Student attendance summary</h2>'+pagedTable("attendance-students",["Student","ID","Present","Absent","Late","Attendance"],m.students.map(s=>{const r=summary.students.get(s.id);return [esc(s.first+" "+s.last),esc(s.id),r?.Present||0,r?.Absent||0,r?.Late||0,r?.total?((r.Present+r.Late)*100/r.total).toFixed(1)+"%":"—"]})));
 }
 return panel('<h1>'+esc(profile.name)+' · School overview</h1>'+metrics(m)+importWarnings(m)+'<p>'+m.staff.filter(s=>s.active).length+' active staff · '+Object.keys(m.attendance).length+' submitted fictional rolls</p><p>Use the School Setup Wizard to review or replace this local school.</p>');
}
// Personal presentation settings never write the published school snapshot.
let schoolPersonalPage="",schoolPersonalIdentity="";
let schoolGuestDark=dark;
function schoolPersonalKey(u){return KEY+"_personal_v1_"+JSON.stringify([model.schoolProfile?.name||profile.name,model.schoolProfile?.year||profile.year,u.id,u.first,u.last])}
function schoolPersonalPreferences(u){
 let saved={};try{saved=JSON.parse(localStorage.getItem(schoolPersonalKey(u))||"{}")}catch{}
 return {theme:["light","dark"].includes(saved?.theme)?saved.theme:(schoolGuestDark?"dark":"light"),density:saved?.density==="compact"?"compact":"comfortable",motion:saved?.motion===true};
}
function schoolSavePersonal(values){
 const u=model?.staff.find(s=>s.id===session&&s.active&&s.changed);if(!u)return false;
 try{checkCurrent();localStorage.setItem(schoolPersonalKey(u),JSON.stringify({...schoolPersonalPreferences(u),...values}));return true}
 catch(err){message("Personal preferences could not be saved. "+err.message,true);showNotice();return false}
}
function schoolEndSession(text="Signed out of simulated staff identity.",error=false){
 document.querySelector('.rf-roll-success[open]')?.close();
 session=null;schoolPersonalPage="";schoolPersonalIdentity="";
 delegationMode=false;delegationId="";delegationDay="";delegationRoll="";delegationCover="";delegationCase="";permissionDraft=null;
 leaderMode=true;leaderPage="overview";leaderDate="";staffPage="schedule";staffDate="";lessonKey="";correctingKey="";
 movementStudent="";movementDate="";workforceDate="";workforceLesson="";directoryQuery="";directoryExact="";alertFilter="all";directoryPages.clear();
 Object.assign(staffFinderState,window.RollFlowStaffFinder.state());Object.assign(studentFinderState,window.RollFlowStudentFinder.state());staffFinderVM=null;studentFinderVM=null;
 dark=schoolGuestDark;applyTheme();message(text,error);
}
function schoolPersonalContent(u,index){
 const back='<button type="button" class="secondary" data-school-personal="back">Back to workspace</button>';
 if(schoolPersonalPage==="profile"){
  const primary=schoolLeadershipAssignment(model,u.id,index),assignments=schoolDelegations(model,u.id,new Date(),index),teaching=schoolStaffScope(model,u.id,index);
  const scope=a=>a.subject||(a.year!==undefined?schoolYearLabel(a.year):"Whole school");
  return panel('<h1>My Profile</h1>'+back+'<dl class="school-profile"><dt>Name</dt><dd>'+esc(u.first+" "+u.last)+'</dd><dt>Staff ID</dt><dd>'+esc(u.id)+'</dd>'+(u.staffCode?'<dt>Staff code</dt><dd>'+esc(u.staffCode)+'</dd>':'')+'<dt>School</dt><dd>'+esc(model.schoolProfile?.name||profile.name)+'</dd><dt>Leadership responsibility</dt><dd>'+esc(primary?LEADERSHIP_ROLES[primary.role].label+" · "+scope(primary):"No primary leadership assignment")+'</dd><dt>Teaching responsibilities</dt><dd>'+esc(teaching.lessons.length?"Allocated teaching or relief lessons are available through My teaching workspace.":"No current imported teaching allocations.")+'</dd></dl><p class="muted">Teaching and roll submission follow actual dated allocations and existing validation. Leadership and delegated roles do not grant teaching authority. Profile editing is not supported for imported staff.</p><h2>Active delegated responsibilities</h2>'+(assignments.length?'<ul>'+assignments.map(a=>'<li>'+esc(delegationLabel(a))+' · '+esc(a.start)+" to "+esc(a.end||"no expiry")+'</li>').join("")+'</ul>':'<p>No active additional assignments.</p>')+'<p class="muted">Delegated permissions apply only in the selected responsibility context. They never combine across assignments.</p>');
 }
 if(schoolPersonalPage==="preferences"){
  const prefs=schoolPersonalPreferences(u);
  return panel('<h1>My Preferences</h1>'+back+'<p>Personal display choices for this imported identity in this browser. School settings and records are not changed.</p><div class="school-personal-settings"><label>Colour theme<select data-school-preference="theme"><option value="light" '+(prefs.theme==="light"?'selected':'')+'>Light</option><option value="dark" '+(prefs.theme==="dark"?'selected':'')+'>Dark</option></select></label><label>Display density<select data-school-preference="density"><option value="comfortable" '+(prefs.density==="comfortable"?'selected':'')+'>Comfortable</option><option value="compact" '+(prefs.density==="compact"?'selected':'')+'>Compact</option></select></label><label><input type="checkbox" data-school-preference="motion" '+(prefs.motion?'checked':'')+'> Reduce animation</label></div>');
 }
 const routes=delegationMode?[]:leaderMode&&schoolLeadershipAssignment(model,u.id,index)?["overview","alerts",...LEADERSHIP_ROLES[schoolLeadershipAssignment(model,u.id,index).role].sections,"classes",...(LEADERSHIP_ROLES[schoolLeadershipAssignment(model,u.id,index).role].sections.includes("workforce")?["staff"]:[])]:schoolStaffPages;
 const context=leaderMode&&schoolLeadershipAssignment(model,u.id,index)?"imported-leader":"imported-teacher";
 return panel('<h1>Help &amp; Support</h1>'+back+'<p>Use the workspace buttons to review authorised information. My teaching workspace opens personal lesson allocations; leadership and delegated workspaces retain their own record scopes.</p><h2>Available in this workspace</h2>'+(delegationMode?'<p>Use the active role context selector to choose one current delegated responsibility. Only that context\'s permitted actions and records are available.</p>':'<ul>'+window.RollFlowWorkspaceNavigation.groupsForRoutes(context,routes).map(g=>'<li>'+esc(g.label)+'</li>').join("")+'</ul>')+'<h2>Common tasks</h2><ul><li>Choose a school day in Daily Schedule, open an allocated lesson and complete its roll. Future lessons cannot be submitted.</li><li>Search within authorised students; switching responsibility changes the visible scope.</li><li>Use the account menu for personal display preferences or Sign out.</li></ul><h2>Fictional demonstration</h2><p>Use fictional information only. Public demo credentials simulate identity; they are not production authentication. Records stay in this browser and do not synchronise across devices. Ask your workspace administrator about assignments and unavailable actions. No external support or ticketing service is connected.</p>');
}
function render(){
 const u=model?.staff.find(s=>s.id===session&&s.active&&s.changed);
 if(schoolPersonalIdentity&&(!u||schoolPersonalIdentity!==schoolPersonalKey(u)))schoolEndSession(!session&&notice?notice:"Workspace identity changed. Sign in again.",!session?bad:true);
 const active=model?.staff.find(s=>s.id===session&&s.active&&s.changed);
 document.getElementById("school-account")?.remove();
 if(active){
  schoolPersonalIdentity=schoolPersonalKey(active);const prefs=schoolPersonalPreferences(active);dark=prefs.theme==="dark";applyTheme();
  document.documentElement.dataset.density=prefs.density;document.documentElement.dataset.reduceMotion=String(prefs.motion);
  const menu=document.createElement("details");menu.id="school-account";menu.className="school-account";
  menu.innerHTML='<summary aria-label="Account menu">'+esc(active.first+" "+active.last)+'</summary><div class="school-account-panel">'+[["profile","My Profile"],["preferences","My Preferences"],["help","Help & Support"],["signout","Sign out"]].map(([id,label])=>'<button type="button" data-school-personal="'+id+'">'+esc(label)+'</button>').join("")+'</div>';
  document.querySelector(".school-header-actions").append(menu);
 }else{document.documentElement.removeAttribute("data-density");document.documentElement.removeAttribute("data-reduce-motion")}
 if(active&&schoolPersonalPage){document.getElementById("school-brand-name").textContent=model.schoolProfile?.name||profile.name;document.title="RollFlow · "+active.first+" "+active.last;app.innerHTML=(notice?'<p id="notice" role="'+(bad?'alert':'status')+'" class="'+(bad?'error':'success')+'">'+esc(notice)+'</p>':"")+schoolPersonalContent(active,schoolIndex(model));return}
 renderWorkspace();
 if(active)app.querySelectorAll('[data-act="signout"]').forEach(b=>b.remove());
}
document.addEventListener("click",e=>{
 const b=e.target.closest("[data-school-personal]");
 if(!b){if(!e.target.closest("#school-account"))document.getElementById("school-account")?.removeAttribute("open");return}
 e.preventDefault();e.stopImmediatePropagation();if(!session)return;
 if(b.dataset.schoolPersonal==="signout"){schoolEndSession();render();return}
 try{checkCurrent();const page=b.dataset.schoolPersonal;if(!["back","profile","preferences","help"].includes(page))return;schoolPersonalPage=page==="back"?"":page;message("");render();app.querySelector("h1")?.setAttribute("tabindex","-1");app.querySelector("h1")?.focus()}catch(err){message(err.message,true);showNotice()}
},true);
document.addEventListener("change",e=>{
 const input=e.target,key=input.dataset.schoolPreference;if(!key)return;
 e.stopImmediatePropagation();if(!session||schoolPersonalPage!=="preferences")return;
 const value=key==="motion"?input.checked:input.value;
 if(key==="theme"&&!["light","dark"].includes(value)||key==="density"&&!["compact","comfortable"].includes(value)||!["theme","density","motion"].includes(key))return;
 if(schoolSavePersonal({[key]:value})){message("Personal preferences saved.");render();document.querySelector('[data-school-preference="'+key+'"]').focus()}
},true);
document.addEventListener("keydown",e=>{const menu=document.getElementById("school-account");if(e.key==="Escape"&&menu?.open){menu.open=false;menu.querySelector("summary").focus()}});

let schoolScheduleCoverage=null;
function renderWorkspace(){
 const school=model?.schoolProfile?.name||profile.name;
 document.getElementById("school-brand-name").textContent=school;
 document.title="RollFlow · "+school;
 const alert=notice?'<p id="notice" role="'+(bad?"alert":"status")+'" class="'+(bad?'error':'success')+'">'+esc(notice)+'</p>':"";
 if(session){
  const u=model?.staff.find(x=>x.id===session&&x.active);if(!u){session=null;return render()}
  if(!u.changed){app.innerHTML=alert+panel('<h1>Choose a fictional password</h1><p>This is a simulation only. No actual password is stored. Do not enter your real password.</p><form id="change"><label>New fictional password<input type="password" name="first" minlength="12" required autocomplete="off"></label><label>Confirm fictional password<input type="password" name="second" minlength="12" required autocomplete="off"></label><button>Complete simulated password change</button></form><p><button class="secondary" data-act="signout">Sign out</button></p>');return}
  const index=schoolIndex(model),leadership=schoolLeadershipAssignment(model,u.id,index);
  if(delegationMode){app.innerHTML=alert+delegatedPanel(model,u,index);return}
  if(leadership&&leaderMode){app.innerHTML=alert+leadershipPanel(model,u,index);return}
  const scope=schoolStaffScope(model,u.id,index),scheduledCover=staffPage==='attendance'&&schoolScheduleCoverage?.actor===session&&lessonKey===schoolScheduleCoverage.key?index.lessons.get(lessonKey):null;
  const scopedLessons=scheduledCover&&!scope.lessons.includes(scheduledCover)?[...scope.lessons,scheduledCover]:scope.lessons;
  const lessons=staffPage==='attendance'?scopedLessons.filter(l=>index.attendanceFor(l)):scopedLessons;
  if(!lessons.some(l=>l.key===lessonKey))lessonKey=lessons[0]?.key||"";
  const dates=[...new Set(lessons.map(l=>l.date))].sort();if(!validDashboardDate(staffDate))staffDate=schoolToday();
  const daily=lessons.filter(l=>l.date===staffDate);if(!daily.some(l=>l.key===lessonKey))lessonKey=daily[0]?.key||"";
  const selected=daily.find(l=>l.key===lessonKey),students=index.attendanceRoster(selected),marks=model.attendance[lessonKey]||{};
  const movementNotes=schoolServicesUI.attendanceMovementNotes(schoolServiceArray(model,'attendanceMovements'),selected?.date,lessonKey);
  const activityNotes=schoolP2.activity.notes(schoolServiceArray(model,'activitySessions'),selected||{});
  const locked=!!model.attendance[lessonKey],canCorrect=selected&&schoolLessonOwner(model,selected,index)===u.id,correcting=locked&&canCorrect&&(selected?.date===schoolToday()||correctingKey===lessonKey);
  const head=panel('<div class="workspace-heading"><div><span class="eyebrow">IMPORTED SCHOOL · TEACHER WORKSPACE</span><h1>'+esc(u.first+" "+u.last)+'</h1><p>'+esc(model.schoolProfile?.name||profile.name)+' · '+esc(u.id)+'</p></div>'+(leadership?'<button class="secondary" data-act="leader-mode">Leadership dashboard</button>':"")+(schoolDelegations(model,u.id).length?'<button class="secondary" data-act="enter-delegated">Delegated workspaces</button>':"")+'<button class="secondary" data-act="signout">Sign out</button></div><nav class="workspace-nav" aria-label="Imported staff workspace">'+schoolWorkspaceNav("imported-teacher",schoolStaffPages,"data-staff-page",staffPage)+'</nav>');
  if(staffPage==="students"){app.innerHTML=alert+head+panel('<h2>Assigned students</h2>'+searchDirectory()+pagedTable("staff-students",["Student","ID","Classes"],[...scope.students].map(id=>index.students.get(id)).filter(s=>matchDirectory(s.first,s.last,s.id)).map(s=>[esc(s.first+" "+s.last),esc(s.id),esc((index.byStudent.get(s.id)||[]).filter(c=>scope.classes.has(c.code)).map(c=>c.code).join(", "))])));return}
  if(staffPage==="alerts"){app.innerHTML=alert+head+operationalAlertPanel(model,u.id,"teacher",index);return}
  if(staffPage==="support"){app.innerHTML=alert+head+supportPanel(model,u.id);return}
  if(staffPage==="movements"){const today=schoolToday(),available=lessons.filter(l=>l.date===today);app.innerHTML=alert+head+'<div data-movement-issue-editor>'+panel('<h2>Issue a student pass</h2>'+(available.length?'<form id="movement"><label>Today’s lesson<select name="lesson" id="movement-lesson" data-smart-select="lesson">'+available.map(l=>schoolSmartLesson(l,index,l.period+" · "+l.code,l.key===lessonKey)).join("")+'</select></label><label class="rf-record-picker">Student<select name="student" data-smart-select="student" required><option value="">Choose student</option>'+((index.byClass.get((available.find(l=>l.key===lessonKey)||available[0]).code))||[]).map(s=>schoolSmartStudent(s)).join("")+'</select></label><label>Destination<select name="destination" data-smart-select="destination" data-smart-min="11">'+schoolDestinations(model).map(d=>'<option>'+esc(d)+'</option>').join("")+'</select></label><button>Issue pass</button></form>':'<p>No allocated lessons today.</p>'))+movementPanel(model,u.id);return}
  const submitted=daily.filter(l=>model.attendance[l.key]).length,remaining=daily.filter(l=>index.attendanceFor(l)&&!model.attendance[l.key]&&canMarkLesson(l)).length;
  const overview=panel('<div class="heading"><div><span class="eyebrow">SELECTED SCHOOL DAY</span><h2>'+esc(staffDate||"No allocated dates")+'</h2></div></div><div class="grid workspace-metrics">'+[["Scheduled lessons",daily.length],["Submitted rolls",submitted],["Ready to mark",remaining],["Assigned students",scope.students.size]].map(([label,n])=>'<div class="metric"><span>'+label+'</span><strong>'+n+'</strong></div>').join("")+'</div>');
  app.innerHTML=alert+head+overview+panel('<h2>My timetable</h2><label>School day<select id="staff-day" data-smart-select="date" data-smart-min="11">'+dates.map(d=>'<option '+(d===staffDate?"selected":"")+'>'+esc(d)+'</option>').join("")+'</select></label>'+table(["Date","Period","Class","Time","Room","Status",""],daily.map(l=>[esc(l.date),esc(l.period),esc(l.code)+(l.staff!==u.id?' <span class="roll-state">Relief</span>':""),esc(l.start+"–"+l.end),esc(l.room),'<span class="roll-state '+(model.attendance[l.key]?"done":canMarkLesson(l)?"pending":"future")+'">'+(model.attendance[l.key]?"Submitted":canMarkLesson(l)?"Ready to mark":"Future")+'</span>','<button class="secondary" data-lesson="'+esc(l.key)+'" aria-pressed="'+(l.key===lessonKey)+'" '+(!canMarkLesson(l)?'disabled':'')+'>'+ (canMarkLesson(l)?'Open roll':'Future lesson')+'</button>'])))+
    (selected&&!canMarkLesson(selected)?panel('<h2>Future lesson</h2><p>Attendance can only be saved on or after the lesson date (Brisbane time).</p>'):selected?panel('<h2>Class roll · '+esc(selected.code)+'</h2><p class="muted">'+esc(selected.date+' · '+schoolRollLabel(index,selected)+' · '+selected.start+'–'+selected.end+' · '+(selected.room||'Room not assigned'))+'</p>'+(index.attendanceFor(selected)?.evidence?'<p>'+esc(index.attendanceFor(selected).evidence)+'</p>':'')+'<form id="roll">'+schoolP2.attendanceTable(students.map(s=>({id:s.id,name:s.first+" "+s.last})),marks,{locked:locked&&!correcting,codeValues:false,note:id=>schoolServicesUI.attendanceMovementBadge(movementNotes,id)+schoolP2.activity.badge(activityNotes,id)})+(locked?(correcting?'<button type="button" popovertarget="rf-imported-roll-reason">Save changes</button>'+window.RollFlowWorkspaceUI.rollCorrectionPrompt('rf-imported-roll-reason'):'<p>Roll submitted · Locked</p>'+(canCorrect?'<button type="button" class="secondary" data-act="correct-roll">Edit roll</button>':'')):'<button type="submit">Save fictional attendance</button>')+'</form>'):"");return
 }
 if(view==='wizard'&&repeatImport&&!model?.schoolProfile){
  app.innerHTML=alert+panel('<h2>Set up a school first</h2><p>Publish a fictional school in the Setup Wizard before starting a repeat import.</p><button type="button" data-act="return-to-import-centre">Back to OneSchool Import Centre</button>');
  return;
 }
 if(view==='wizard'&&repeatImport&&repeatPublished){
  app.innerHTML=alert+panel('<h2>School data published</h2><p>The reviewed reports are now in use.</p><a href="./">Back to RollFlow</a>');
  return;
 }
 const imports=view==='wizard'&&step===0?wizardUploadPanel():'';
 const review=view==='wizard'?wizardReviewPanel():'';
 const directoryIndex=model&&(view==="accounts"||view==="wizard"&&step===3)?schoolIndex(model):null;
 const directory=directoryIndex?panel('<div class="heading"><div><h2>'+(view==="accounts"?"Account Management":"Staff Management")+'</h2><p>'+model.staff.length+' fictional accounts</p></div><button data-act="activate-all" '+(!model.staff.some(s=>!s.active)?'disabled':'')+'>Bulk activate all</button></div>'+metrics(model)+importWarnings(model)+(view==="accounts"?searchDirectory():"")+'<form id="activate">'+table(["Select","Staff member","Username / ID","Status"],model.staff.filter(s=>view!=="accounts"||(directoryExact?s.id===directoryExact:matchDirectory(s.first,s.last,s.id,s.username,s.staffCode))).map(s=>[s.active?"—":'<input type="checkbox" name="staff" value="'+esc(s.id)+'" aria-label="Select '+esc(s.first)+'">',esc(s.first+" "+s.last),esc(s.username)+"<br>"+esc(s.id),s.active?(s.changed?"Active":"Password change required"):"Inactive"]))+'<button>Activate selected</button></form><p>Demo password: <strong>'+DEMO_PASSWORD+'</strong> (public fictional credential).</p>'+(view==="wizard"?'<h3>Students</h3>'+pagedTable("setup-students",["Student","ID","Year",schoolConfig.planFor(model.schoolConfigurations,schoolToday())?.term||"Roll class"],model.students.map(s=>[esc(s.first+" "+s.last),esc(s.id),esc(s.year),esc(s.group)]))+'<h3>Class memberships</h3>'+pagedTable("setup-classes",["Class","Subject","Students","Allocated staff"],model.classes.map(c=>[esc(c.code),esc(c.subject),(directoryIndex.byClass.get(c.code)||[]).length,esc([...(directoryIndex.classStaff.get(c.code)||[])].join(", "))])):"")):"";
 const loginIndex=model?schoolIndex(model):null;
 const login=model?panel('<h2>System readiness and staff rehearsal</h2><p>Choose an active fictional staff account. First sign-in requires the public demo password <strong>'+DEMO_PASSWORD+'</strong>; later sign-ins use a simulated identity chooser, not real authentication.</p><form id="login"><label>Staff<select name="staff_id" data-smart-select="staff" required><option value="">Choose staff</option>'+model.staff.filter(s=>s.active).map(s=>schoolSmartStaff(s,{role:schoolSmartRole(model,loginIndex,s.id),label:s.first+" "+s.last+" · "+(s.staffCode||s.id)})).join("")+'</select></label><label>Demo password (first sign-in only)<input type="password" name="password" autocomplete="off"></label><button>Open fictional staff dashboard</button></form>'+(view==="wizard"?'<p><button class="secondary" data-act="reset">Clear this sandbox</button></p>':'')):"";
 if(view!=="wizard"&&view!=="rehearsal"&&model){app.innerHTML=alert+(view==="accounts"?directory:importedDirectory(model,view));return}
 if(view!=="wizard"&&!model){app.innerHTML=alert+panel('<h2>No imported school</h2><p>Complete the School Setup Wizard first.</p><a href="./">Back to RollFlow</a>');return}
 if(view==="rehearsal"){app.innerHTML=alert+login;return}
 const footer=panel('<div class="actions">'+(model&&!draft&&step>=3?'<button type="button" data-act="finish-setup">Finish setup and open dashboard</button>':'')+'<button class="secondary" data-step="'+Math.max(0,step-1)+'" '+(!step?'disabled':'')+'>Previous step</button>'+(step===3&&model?'<button data-step="4" '+(!model.staff.some(s=>s.active)?'disabled':'')+'>Continue to staff rehearsal</button>':"")+'</div>');
 const recovery=!repeatImport&&(step===0||step===3||step===4)?panel('<h2>Restore fictional school snapshot</h2><p>Restoring replaces the current browser-local school and its history. Export the current snapshot first if you need to keep it.</p>'+(model?'<p><button type="button" class="secondary" data-act="backup">Export current fictional snapshot</button></p>':'')+'<form id="restore"><label>RollFlow JSON snapshot<input type="file" name="snapshot" accept=".json,application/json" required></label><label><input type="checkbox" name="confirm" required> I confirm this file contains only fictional data and replaces the current school.</label><button type="submit">Restore snapshot</button></form>'):"";
 const centreReturn=importFlow&&params.get('embedded')==='1'?
  '<div class="rf-import-centre-actions"><button type="button" class="secondary" data-act="return-to-import-centre">Back to OneSchool Import Centre</button></div>':'';
 app.innerHTML=alert+centreReturn+wizardNav()+([imports,draft?periodReview(draft):model?periodReview(model,wizardEditing):"",review||panel("<h2>School data published</h2>"+(model?metrics(model)+importWarnings(model):"")),directory,login][step]||"")+recovery+footer;
}
function download(k){const blob=new Blob([SAMPLE[k]],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="fictional-"+k+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function staffFinderAction(action,target,id){
 if(session||view!=="staff"||!staffFinderVM)return;
 const map={accounts:"accounts",leadership:"leadership",permissions:"permissions",workforce:"workforce",import:"wizard",class:"classes"};
 if(!Object.hasOwn(map,action))return;
 const next=new URLSearchParams({view:map[action],theme:dark?"dark":"light"});
 if(action==="class"&&model.classes.some(c=>c.code===target))next.set("query",target);
 else if(action==="accounts"&&target&&model.staff.some(s=>s.id===target))next.set("query",target);
 if(action==="workforce"&&validDashboardDate(staffFinderState.day))next.set("date",staffFinderState.day);
 if(params.get("embedded")==="1")next.set("embedded","1");location.assign("school-sandbox.html?"+next.toString());
}
window.RollFlowStaffFinder.connect(document,()=>!session&&view==="staff"&&staffFinderVM?{vm:staffFinderVM,state:staffFinderState,render,action:staffFinderAction}:null);
window.RollFlowStudentFinder.connect(document,()=>!session&&view==="students"&&studentFinderVM?{vm:studentFinderVM,state:studentFinderState,render,action:(action,target)=>{
 const map={class:"classes",import:"wizard",movements:"movements",support:"student-actions"};if(!Object.hasOwn(map,action))return;
 const next=new URLSearchParams({view:map[action],theme:dark?"dark":"light"});if(action==="class"&&model.classes.some(c=>c.code===target))next.set("query",target);if(params.get("embedded")==="1")next.set("embedded","1");location.assign("school-sandbox.html?"+next.toString());
}}:null);
function dashboardNavigate(target){
 if(!dashboardVM||session||view!=="dashboard"||!target)return;
 const allowed=[...dashboardVM.directory.map(x=>x.target),...dashboardVM.metrics.map(x=>x.target),...dashboardVM.attention.map(x=>x.target),...dashboardVM.staffing.map(x=>x.target),...dashboardVM.readiness.map(x=>x.target),...dashboardVM.actions.map(x=>x.target),dashboardVM.activeAlertsTarget];
 if(!allowed.some(v=>v&&JSON.stringify(v)===JSON.stringify(target)))return;
 const next=new URLSearchParams({view:({oneschool:"wizard",accounts:"accounts",roles:"permissions"})[target.page]||target.page});
 for(const key of ["query","date","filter"])if(target[key])next.set(key,target[key]);
 if(params.get("embedded")==="1")next.set("embedded","1");
 next.set("theme",dark?"dark":"light");
 location.assign("school-sandbox.html?"+next.toString());
}
function dashboardFocus(selector){requestAnimationFrame(()=>app.querySelector(selector)?.focus({preventScroll:true}))}
app.addEventListener("click",e=>{
 const btn=e.target.closest("button");if(!btn||importBusy)return;
 if(!session&&view==="attendance"&&btn.dataset.act==="all-attendance-days"){attendanceDate="";directoryPages.clear();render();return}
 if(!session&&view==="dashboard"&&dashboardVM){
  const ui=window.RollFlowAdminDashboard;
  if(btn.dataset.rfDashNav){try{dashboardNavigate(JSON.parse(btn.dataset.rfDashNav))}catch{}return}
  if(btn.dataset.rfDashDay&&ui.isDate(btn.dataset.rfDashDay)){dashboardDay=btn.dataset.rfDashDay;render();dashboardFocus("[data-rf-dash-date]");return}
  if(btn.hasAttribute("data-rf-dash-refresh")){try{storedRaw=localStorage.getItem(KEY);model=decodeSchool(storedRaw);if(model?.schoolProfile)profile={...model.schoolProfile};message("");render();dashboardFocus("[data-rf-dash-refresh]")}catch{message("Unable to refresh school data.",true);showNotice()}return}
  if(btn.hasAttribute("data-rf-dash-custom")){dashboardCustom=!dashboardCustom;render();dashboardFocus("[data-rf-dash-custom]");return}
  if(btn.dataset.rfDashLayout){ui.saveLayout("imported",ui.changeLayout(ui.loadLayout("imported"),btn.dataset.rfDashLayout,btn.dataset.rfDashSection));render();dashboardFocus("[data-rf-dash-custom]");return}
 }

 try{
  if(btn.dataset.act==="enter-delegated"&&session){checkCurrent();delegationMode=true;delegationId="";delegationDay="";directoryPages.clear();message("");render();return}
  if(btn.dataset.act==="exit-delegated"&&session){checkCurrent();delegationMode=false;directoryPages.clear();message("");render();return}
  if(delegationMode&&session){if(btn.dataset.pageId){directoryPages.set(btn.dataset.pageId,Number(btn.dataset.pageNumber));render()}return;}
  if(view==="permissions"&&!session&&btn.dataset.editDelegation){permissionDraft=(model.delegations||[]).find(a=>a.id===btn.dataset.editDelegation&&!a.revokedAt)||null;render();return}
  if(view==="permissions"&&!session&&btn.dataset.revokeDelegation){persist(schoolRevokeDelegation(model,null,btn.dataset.revokeDelegation));permissionDraft=null;message("Delegated assignment revoked.");render();return}
  if(view==="permissions"&&!session&&btn.dataset.act==="clear-delegation"){permissionDraft=null;render();return}
  if(btn.dataset.ackAlert){const mode=session?(leaderMode&&schoolLeadershipAssignment(model,session)?"leadership":"teacher"):"admin";if(!session&&view!=="alerts")fail("Alert acknowledgement is unavailable here.");persist(schoolAcknowledgeAlert(model,session,mode,btn.dataset.ackAlert,btn.dataset.alertSignature));message("Alert acknowledged.");render();return}
  if(btn.dataset.act==="refresh-alerts"){refreshAlertView();return}
  if(session&&leaderMode&&schoolLeadershipAssignment(model,session)&&!btn.dataset.leaderPage&&!btn.dataset.pageId&&!["teacher-mode","signout"].includes(btn.dataset.act)&&btn.type!=="submit")return;
  if(session&&["sample","discard","activate-all","backup","reset","edit-configuration","finish-setup","return-to-import-centre"].includes(btn.dataset.act))fail("Sign out before accessing administrator actions.");
  if(btn.dataset.step!==undefined){const n=Number(btn.dataset.step);if(Number.isInteger(n)&&n>=0&&n<=(repeatImport?2:4)&&(!repeatImport||n===0||draft)&&(!(n===1)||draft||model)&&(!(n===2)||periodReviewed||(model&&!draft))&&(n<3||model&&!draft)){step=n;if(n!==1)wizardEditing=false;directoryPages.clear();message("");render()}return}
  if(btn.dataset.download){download(btn.dataset.download);return}
  if(btn.dataset.lesson){correctingKey="";lessonKey=btn.dataset.lesson;message("");render();return}
  if(btn.dataset.pageId){directoryPages.set(btn.dataset.pageId,Number(btn.dataset.pageNumber));render();return}
  if(btn.dataset.leaderPage&&session&&leaderMode&&schoolLeadershipAssignment(model,session)){checkCurrent();const data=schoolLeadershipSnapshot(model,session,leaderDate,schoolIndex(model));const target=window.RollFlowWorkspaceNavigation.routeForTarget(btn.dataset.leaderPage,"imported-leader",data?["overview","alerts",...(schoolP4VM("reports")?["reports"]:[]),...data.sections,...(data.sections.includes("timetable")?["classes"]:[]),...(data.sections.includes("workforce")?["staff"]:[]),...(schoolP2.activity.roles.includes(data.role)?["classroom-management","class-creator"]:[])]:[]);if(!target)return;leaderPage=target;directoryPages.clear();directoryQuery="";message("");render();return}
  if(btn.dataset.staffPage&&session){checkCurrent();const target=window.RollFlowWorkspaceNavigation.routeForTarget(btn.dataset.staffPage,"imported-teacher",schoolStaffPages);if(!target)return;staffPage=target;directoryQuery="";directoryPages.clear();message("");render();return}
  if(view==="workforce"&&!session&&btn.dataset.cancelAbsence){persist(schoolCancelAbsence(model,btn.dataset.cancelAbsence));message("Staff availability restored.");render();return}
  if(view==="workforce"&&!session&&btn.dataset.cancelRelief){persist(schoolCancelRelief(model,btn.dataset.cancelRelief));message("Relief allocation cancelled.");render();return}
  if(btn.dataset.removeDestination&&view==="movements"&&!session){persist(schoolChangeDestination(model,"remove",btn.dataset.removeDestination));message("Destination removed; historical passes retained.");render();return}
  if(btn.dataset.returnPass){if(session||view==="movements"){persist(schoolReturnMovement(model,session,btn.dataset.returnPass));message("Pass returned.")}render();return}
  if(btn.dataset.completeSupport){if(session||["support","student-actions"].includes(view)){persist(schoolCompleteSupport(model,session,btn.dataset.completeSupport));message("Support record completed.")}render();return}
  switch(btn.dataset.act){
   case "sample":{
    if(view!=='wizard'||step!==0)fail('Open the School Setup Wizard first.');
    const form=app.querySelector("#imports"),nextProfile=repeatImport?model?.schoolProfile:schoolProfile(form);
    if(!nextProfile||repeatImport&&nextProfile.year!==2026)fail('The example reports use the 2026 academic year.');
    if(!repeatImport)setupType=schoolConfig.typeOf(new FormData(form).get('school_type'));
    const dates=[{day:'Tue',date:'01/12/2026'},{day:'Wed',date:'02/12/2026'}];
    const source=setupType?schoolConfig.example(setupType,dates,HEADERS.timetable.join(',')):SAMPLE;
    profile={...nextProfile,year:2026};draft=validateAcademicYear(build(source),profile.year);
    setupPlan=null;reviewImpact=null;wizardEditing=false;periodReviewed=false;step=1;
    message("Example reports use the 2026 fictional timetable. Review and populate.");break;
   }
   case "edit-configuration":{
    if(view!=='wizard'||repeatImport||!model||step!==0||draft)fail('Open the published school in the Setup Wizard.');
    setupType=schoolConfig.typeOf(new FormData(app.querySelector('#imports')).get('school_type'));
    if(!setupType)fail('Choose the school type first.');
    checkCurrent();profile={...model.schoolProfile};wizardEditing=true;step=1;
    setupPlan=schoolConfig.defaults(model,setupType,savedSetupHistory().at(-1));
    const tomorrow=new Date(Date.parse(schoolToday()+'T00:00:00Z')+86400000).toISOString().slice(0,10);
    setupPlan.startsOn=[tomorrow,savedSetupHistory().at(-1)?.startsOn||''].sort().at(-1);
    message("");break;
   }
   case "finish-setup":wizardFinish();return;
   case "return-to-import-centre":{
    const reports=app.querySelectorAll('#imports input[type=file]');
    if((draft||wizardEditing||[...reports].some(input=>input.files.length))&&!confirm('Leave this import and discard the unsaved changes?'))return;
    if(!wizardReturnToCentre())location.assign('./');
    return;
   }
   case "discard":draft=null;reviewImpact=null;if(model?.schoolProfile)profile={...model.schoolProfile};periodReviewed=false;setupPlan=null;wizardEditing=false;setupType=model?.schoolConfigurations?.at(-1)?.type||"";step=0;message("Preview discarded.");break;
   case "activate-all":if(!confirm("Activate all inactive fictional staff using the public demo password?"))return;persist(activate(model,model.staff.filter(s=>!s.active).map(s=>s.id)));message("Fictional accounts activated.");break;
   case "correct-roll":if(session&&model.attendance[lessonKey]){correctingKey=lessonKey;message("")}break;
   case "teacher-mode":if(session){checkCurrent();leaderMode=false;staffPage="schedule";directoryPages.clear();message("")}break;
   case "leader-mode":if(session&&schoolLeadershipAssignment(model,session)){checkCurrent();leaderMode=true;leaderPage="overview";directoryPages.clear();message("")}break;
   case "signout":schoolEndSession();break;
   case "backup":{const blob=new Blob([JSON.stringify({profile,school:model},null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="rollflow-fictional-school.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return}
   case "reset":if(!confirm("Clear only this fictional sandbox?"))return;checkCurrent();localStorage.removeItem(KEY);storedRaw=null;model=null;draft=null;reviewImpact=null;step=0;setupType="";setupPlan=null;wizardEditing=false;periodReviewed=false;message("Sandbox cleared.");break;
   default:return;
  }
 }catch(err){message(err.message,true)}render();
});
app.addEventListener("submit",async e=>{
 e.preventDefault();if(importBusy)return;const f=e.target,formId=f.getAttribute("id"),d=new FormData(f);
 try{
  if(session&&delegationMode&&!f.dataset.delegatedForm)fail("Use the selected delegated workspace or return to your normal workspace.");
  if(session&&["imports","restore","period-review","apply","activate","leadership-assignment","staff-absence","relief-assign","destination","login","alert-settings","delegation-config"].includes(formId))fail("Sign out before accessing administrator actions.");
  if(session&&leaderMode&&schoolLeadershipAssignment(model,session)&&!f.dataset.caseForm&&!f.dataset.delegatedForm&&!["change","directory-search"].includes(formId))fail("Leadership review is read-only. Switch to your teaching workspace.");
  if(session){
   checkCurrent();
   const staff=model?.staff.find(s=>s.id===session&&s.active),leadership=leaderMode&&schoolLeadershipAssignment(model,session);
   const allowed=staff&&!staff.changed?formId==="change":!schoolPersonalPage&&(
    delegationMode?!!f.dataset.delegatedForm:
    leadership?(!!f.dataset.caseForm||formId==="directory-search"):
    !!f.dataset.caseForm||["directory-search","movement","support","roll"].includes(formId)
   );
   if(!allowed)fail("This form is not available in the current workspace.");
  }
  if(formId==="delegation-config"&&view==="permissions"&&!session){persist(schoolSetDelegation(model,null,{id:d.get("id"),staffId:d.get("staff"),role:d.get("role"),scope:d.get("scope"),start:d.get("start"),end:d.get("end"),grants:d.getAll("grant")}));permissionDraft=null;message("Delegated assignment saved.")}
  else if(f.dataset.delegatedForm&&session&&delegationMode){const fields=Object.fromEntries(d);fields.marks=Object.fromEntries([...d].filter(([k])=>k.startsWith("mark:")).map(([k,v])=>[k.slice(5),v]));persist(schoolDelegatedAction(model,session,delegationId,f.dataset.delegatedForm,fields));message("Delegated action recorded.")}
  else if(formId==="alert-settings"&&view==="alerts"&&!session){persist(schoolSetAlertSettings(model,null,Object.fromEntries(d)));message("Alert thresholds saved.");}
  else if(f.dataset.caseForm){
   if(!session&&!["support","student-actions"].includes(view))fail("Case management is unavailable here.");
   const mode=session?(leaderMode&&schoolLeadershipAssignment(model,session)?"leadership":"teacher"):"admin";
   persist(schoolUpdateCase(model,session,d.get("case"),f.dataset.caseForm,{ownerId:d.get("owner"),due:d.get("due"),note:d.get("note")},new Date(),mode));message("Case updated: "+f.dataset.caseForm+".");
  }else if(formId==="restore"&&["wizard","settings"].includes(view)&&!session){
   if(d.get("confirm")!=="on")fail("Confirm that this fictional snapshot replaces the current school.");
   const file=d.get("snapshot");if(!file||!file.size||file.size>20000000||!/\.json$/i.test(file.name))fail("Choose a fictional RollFlow JSON snapshot under 20 MB.");
   const restored=restoreSnapshot(await file.text());persist(schoolSystemEvent(restored.school,'Restored fictional snapshot',restored.profile.name,'Validated snapshot restored',new Date(),'imports'));
   profile=restored.profile;draft=null;reviewImpact=null;setupType=model.schoolConfigurations?.at(-1)?.type||"";setupPlan=null;wizardEditing=false;periodReviewed=false;directoryPages.clear();step=model.staff.some(s=>s.active)?4:3;message("Fictional school snapshot restored. Its previous records and history are available in this browser.");
  }else if(formId==="imports"){
   if(view!=='wizard'||step!==0||repeatImport&&!model?.schoolProfile)fail('Open the school report import first.');
   importBusy=true;const submit=f.querySelector('button[type="submit"],button:not([type])');submit.disabled=true;
   if(d.get("fictional")!=="on")fail("Confirm that all reports contain only fictional data.");
   const nextProfile=repeatImport?model.schoolProfile:schoolProfile(f);const data={};for(const k of Object.keys(HEADERS)){const file=d.get(k);if(!file||file.size<1||file.size>IMPORT_LIMITS.fileBytes)fail("Choose all three reports (up to 12 MB each).");if(k==="students"&&/\.xlsx$/i.test(file.name))data[k]=await window.readFictionalSM110(file);else if(/\.csv$/i.test(file.name))data[k]=await file.text();else fail("Unsupported report type; choose SM110 XLSX and the two CSV exports.")}
   const next=validateAcademicYear(build(data),nextProfile.year);profile=nextProfile;draft=next;if(!repeatImport)setupType=schoolConfig.typeOf(d.get('school_type'));setupPlan=null;reviewImpact=null;wizardEditing=false;periodReviewed=false;step=1;message("All three reports validated. Review periods and dates.");
  }else if(formId==="period-review"){
   if(view!=='wizard'||step!==1||!draft&&!wizardEditing)fail('Open a timetable draft or edit the published school configuration first.');
   if(!wizardEditing){
    reviewImpact=null;periodReviewed=false;
    app.querySelector('.wizard-nav [data-step="2"]')?.setAttribute('disabled','');
   }
   if(d.get("periods_confirm")!=="on")fail("Confirm the date and period review.");
   const selected=!repeatImport&&setupType?readWizardConfiguration(d,draft||model):null;
   if(wizardEditing){
    const next={...model,schoolConfigurations:wizardConfigurationHistory(selected)};
    persist(schoolSystemEvent(next,'Updated school configuration',profile.name,schoolConfig.types[setupType].label+' effective '+selected.startsOn,new Date(),'settings'));
    setupPlan=null;wizardEditing=false;step=model.staff.some(s=>s.active)?4:3;
    message("School configuration saved. It applies from "+selected.startsOn+".");
   }else{
    checkCurrent();
    setupPlan=selected;
    try{reviewImpact=schoolPublicationImpact(model,wizardPrepareImport());}
    catch(error){
     if(repeatImport&&model.schoolConfigurations)fail(error.message+' Review the attendance mappings in the School Setup Wizard if the timetable structure has changed.');
     throw error;
    }
    periodReviewed=true;step=2;message("Dates and periods reviewed.");
   }
  }else if(formId==="apply"){
   if(view!=='wizard'||step!==2||!periodReviewed||!draft||!reviewImpact)fail("Validate the reports and review dates and periods first.");
   if(d.get("confirm")!=="on")fail("Confirm the import review.");
   if(draft.warnings.excludedMemberships&&d.get("exclude_absent")!=="on")fail("Review and confirm the absent-student exclusions.");
   if((draft.warnings.staffOverlaps||draft.warnings.roomOverlaps)&&d.get("review_overlaps")!=="on")fail("Review and confirm the timetable overlap warnings.");
   checkCurrent();
   persist(wizardPrepareImport());
   const {retained,archived}=reviewImpact;
   draft=null;setupPlan=null;reviewImpact=null;step=3;
   if(repeatImport){
    repeatPublished=true;
    if(wizardReturnToCentre(true))return;
    message("School data published. "+retained+" rolls retained and "+archived.length+" archived.");
   }else message("School populated. "+retained+" rolls retained and "+archived.length+" archived. Review staff accounts and activate any new accounts.");
  }
  else if(formId==="activate"){persist(activate(model,d.getAll("staff")));message("Selected fictional accounts activated.")}
  else if(formId==="login"){const s=model.staff.find(x=>x.id===d.get("staff_id")&&x.active);if(!s||(!s.changed&&d.get("password")!==DEMO_PASSWORD))fail("Choose an active account and enter the demo password for first sign-in.");session=s.id;delegationMode=false;delegationId="";leaderMode=true;leaderPage="overview";leaderDate="";staffPage="schedule";directoryQuery="";message("")}
  else if(formId==="change"){const a=d.get("first"),b=d.get("second");if(a!==b||a.length<12||a===DEMO_PASSWORD)fail("Choose a different fictional password of at least 12 characters; both entries must match.");persist({...model,staff:model.staff.map(s=>s.id===session?{...s,changed:true}:s)});message("Simulated password change complete. No password was saved.")}
  else if(formId==="directory-search"){directoryExact="";directoryQuery=String(d.get("query")||"").slice(0,150);directoryPages.clear();message("")}
  else if(formId==="leadership-assignment"&&view==="leadership"&&!session){persist(schoolSetLeadership(model,d.get("staff"),d.get("role"),d.get("scope")));message("Leadership assignment saved.")}
  else if(formId==="staff-absence"&&view==="workforce"&&!session){persist(schoolRecordAbsence(model,d.get("staff"),workforceDate));message("Full-day absence recorded.")}
  else if(formId==="relief-assign"&&view==="workforce"&&!session){persist(schoolAssignRelief(model,d.get("lesson"),d.get("relief")));message("Relief teacher assigned.")}
  else if(formId==="destination"&&view==="movements"&&!session){persist(schoolChangeDestination(model,"add",d.get("name")));message("Destination added.")}
  else if(formId==="movement"&&session){persist(schoolIssueMovement(model,session,d.get("lesson"),d.get("student"),d.get("destination")));schoolP3State("movements").movementIssueOpen=false;schoolP3State("movements").tab="active";message("Pass issued.")}
  else if(formId==="support"&&session){persist(d.get("kind")==="Referral"?schoolOpenReferral(model,session,d.get("student"),d.get("note"),d.get("priority"),d.get("due")):d.get("kind")==="Follow-up"?schoolCreateSupportTask(model,session,d.get("student"),d.get("note"),d.get("due")):schoolAddSupport(model,session,d.get("student"),d.get("kind"),d.get("note")));message("Support record saved.")}
  else if(formId==="roll"){const u=model.staff.find(s=>s.id===session&&s.active&&s.changed),dailyCoverage=!!u&&staffPage==='attendance'&&schoolScheduleCoverage?.actor===session&&lessonKey===schoolScheduleCoverage.key&&schoolP3Options().mode==='teacher',students=u&&(dailyCoverage?schoolIndex(model).attendanceRoster(schoolIndex(model).lessons.get(lessonKey)):roster(model,u.id,lessonKey));if(!students?.length)fail("No matched students in this class roll. Review the imported memberships.");const existing=!!model.attendance[lessonKey];if(existing&&correctingKey!==lessonKey&&schoolIndex(model).lessons.get(lessonKey)?.date!==schoolToday())fail("This roll is locked. Choose Edit roll.");if(existing&&!f.querySelector(".rf-roll-reason:popover-open"))return;const marks=Object.create(null);for(const s of students){const v=d.get(s.id);if(!["Present","Absent","Late"].includes(v))fail("Mark each fictional student before saving.");marks[s.id]=v}persist(schoolSaveAttendance(model,session,lessonKey,marks,d.get("reason"),new Date(),{dailyCoverage}));correctingKey="";
  if(existing)message("Attendance correction saved. Previous marks retained in history.");
  else {
   const actor=session,date=schoolR3Return?.page==='schedule'?schoolR3Return.date||staffDate:staffDate;
   message("");
   window.RollFlowWorkspaceUI.showRollSuccess(()=>{
    if(session!==actor||schoolP3Options().mode!=='teacher')return false;
    schoolR3Return=null;staffPage='schedule';staffDate=date;schoolP2Schedule.date=date;
    render();
    return true;
   });
   return;
  }}
 }catch(err){
  const correctionError=formId==="roll"&&f.querySelector(".rf-roll-reason:popover-open [data-rf-roll-reason-error]");
  if(correctionError){correctionError.textContent=err.message;return}
  const movementMessage=formId==="movement"&&f.closest("dialog[open]")?.querySelector("[data-movement-message]");
  if(movementMessage){movementMessage.textContent=err.message;return}
  message(err.message,true);if(formId==="imports")wizardImportValidationNotice(err.message);
  if(f.dataset.delegatedForm||f.dataset.caseForm||["delegation-config","alert-settings","imports","restore","period-review","apply","roll","movement","support","staff-absence","relief-assign","leadership-assignment"].includes(formId)){showNotice();return}}
 finally{if(formId==="imports"){importBusy=false;const button=f.querySelector('button[type="submit"],button:not([type])');if(button)button.disabled=false}}
 render();
 if(formId==="movement")app.querySelector("[data-movement-issue]")?.focus({preventScroll:true});
});
app.addEventListener("change",e=>{
 const el=e.target;
 if(!session&&view==='wizard'&&step===0&&el.matches('#imports input[type="file"]')){
  el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');
 }
 if(!session&&view==='wizard'&&step===0&&el.matches('#imports [name="school_type"]')){
  const name=el.form.elements.school_name,previous=schoolConfig.types[setupType]?.name;
  setupType=schoolConfig.typeOf(el.value);
  if(setupType&&!model&&(name.value===previous||name.value==='Fictional school'))name.value=schoolConfig.types[setupType].name;
  return;
 }
 if(!session&&view==="attendance"&&el.id==="attendance-day"){attendanceDate=validDashboardDate(el.value)?el.value:"";directoryPages.clear();render();return}
 if(!session&&view==="dashboard"&&dashboardVM){
  const ui=window.RollFlowAdminDashboard;
  if(el.matches("[data-rf-dash-search]")){if(el.value)dashboardNavigate(dashboardVM.directory.find(x=>x.key===el.value)?.target);return}
  if(el.matches("[data-rf-dash-date]")){if(ui.isDate(el.value)){dashboardDay=el.value;render();dashboardFocus("[data-rf-dash-date]")}return}
  if(el.dataset.rfDashLayout==="toggle"){const key=el.dataset.rfDashSection;ui.saveLayout("imported",ui.changeLayout(ui.loadLayout("imported"),"toggle",key));render();if(["staffing","readiness","activity","actions"].includes(key))dashboardFocus('[data-rf-dash-layout="toggle"][data-rf-dash-section="'+key+'"]');return}
 }
});
app.addEventListener("change",e=>{if(e.target.id==="delegation-role"&&view==="permissions"&&!session){const d=new FormData(e.target.form);permissionDraft={id:d.get("id"),staffId:d.get("staff"),role:d.get("role"),start:d.get("start"),end:d.get("end"),grants:d.getAll("grant")};render();return}if(session&&delegationMode){const k=e.target.id,v=e.target.value;if(k==="delegation-context"){delegationId=v;delegationRoll="";delegationCover="";delegationCase=""}else if(k==="delegation-day")delegationDay=v;else if(k==="delegation-roll")delegationRoll=v;else if(k==="delegation-cover")delegationCover=v;else if(k==="delegation-case")delegationCase=v;else return;directoryPages.clear();render();return}if(e.target.id==="alert-filter"){alertFilter=e.target.value;directoryPages.delete("operational-alerts");render();return}if(e.target.form?.id==="support"&&e.target.name==="kind"){const fields=app.querySelector("#referral-fields");if(fields)fields.hidden=e.target.value!=="Referral"}if(e.target.id==="leadership-role"&&view==="leadership"&&!session){const staff=e.target.form.elements.staff.value;roleChoice=e.target.value;render();app.querySelector("#leadership-assignment").elements.staff.value=staff}if(e.target.id==="leader-day"&&session){leaderDate=e.target.value;directoryPages.clear();render()}if(e.target.id==="workforce-day"){workforceDate=e.target.value;workforceLesson="";directoryPages.clear();render()}if(e.target.id==="workforce-lesson"){workforceLesson=e.target.value;render()}if(e.target.id==="school-day"){selectedDate=e.target.value;directoryPages.delete("timetable");render()}if(e.target.id==="staff-day"&&session){staffDate=e.target.value;lessonKey="";correctingKey="";render()}if(e.target.id==="movement-lesson"&&session){lessonKey=e.target.value;staffDate=model.lessons.find(l=>l.key===lessonKey)?.date||staffDate;render()}if(e.target.id==="movement-day"){movementDate=e.target.value;render()}if(e.target.id==="movement-student"){movementStudent=e.target.value;render()}});
// Refresh only the alerts view (no editable roll or case draft) on demand or on a storage event.
function inAlertView(){if(delegationMode)return false;return session?(leaderMode&&schoolLeadershipAssignment(model,session)?leaderPage==="alerts":staffPage==="alerts"):view==="alerts"}
function refreshAlertView(){if(!inAlertView())return;try{const old=model,oldStaff=old?.staff.find(s=>s.id===session);const raw=localStorage.getItem(KEY),next=decodeSchool(raw),staff=next?.staff.find(s=>s.id===session);if(session&&(!next||!staff?.active||!staff.changed||staff.first!==oldStaff?.first||staff.last!==oldStaff?.last||next.schoolProfile?.name!==old.schoolProfile?.name||next.schoolProfile?.year!==old.schoolProfile?.year||leaderMode&&schoolLeadershipAssignment(old,session)&&!schoolLeadershipAssignment(next,session))){session=null;message("Workspace access changed. Sign in again.",true)}else message("Alerts refreshed.");storedRaw=raw;model=next;if(model?.schoolProfile)profile={...model.schoolProfile};render()}catch{message("Unable to refresh alerts. Reload this page.",true);showNotice()}}
// Access changes invalidate selected records and editable forms. Ordinary
// operational writes retain the existing stale-snapshot protection.
let schoolAuthorityStamp="",schoolTimedAuthorityStamp="";
function schoolAuthoritySignature(m,id){
 if(!m||!id)return "";
 const index=schoolIndex(m),staff=index.staff.get(id),scope=schoolStaffScope(m,id,index);
 return JSON.stringify([m.schoolProfile,m.schoolConfigurations,staff&&[staff.id,staff.first,staff.last,staff.active,staff.changed],
  schoolLeadershipAssignment(m,id,index),schoolDelegations(m,id,new Date(),index),
  scope.lessons.map(l=>[l.key,l.staff,...(index.byClass.get(l.code)||[]).map(p=>p.id)])]);
}
function schoolClearAccessSelections(){
 schoolPersonalPage="";lessonKey="";correctingKey="";movementStudent="";directoryQuery="";directoryExact="";
 leaderPage="overview";delegationId="";delegationRoll="";delegationCover="";delegationCase="";directoryPages.clear();
 Object.assign(staffFinderState,window.RollFlowStaffFinder.state());Object.assign(studentFinderState,window.RollFlowStudentFinder.state());staffFinderVM=null;studentFinderVM=null;
 if(typeof schoolP2Reset==="function")schoolP2Reset();
 if(typeof schoolP3Reset==="function")schoolP3Reset();
}
const schoolRenderWithAuthority=render;
render=function(){schoolRenderWithAuthority();schoolAuthorityStamp=schoolAuthoritySignature(model,session);schoolTimedAuthorityStamp=JSON.stringify(session?schoolDelegations(model,session):[])};
window.addEventListener("storage",event=>{
 if(!session||event.key!==KEY&&event.key!==null)return;
 try{
  const raw=localStorage.getItem(KEY),next=decodeSchool(raw);
  if(schoolAuthoritySignature(next,session)===schoolAuthorityStamp)return;
  const prior=model,oldStaff=prior?.staff.find(s=>s.id===session),staff=next?.staff.find(s=>s.id===session);
  storedRaw=raw;model=next;schoolClearAccessSelections();
  if(!staff?.active||!staff.changed||staff.first!==oldStaff?.first||staff.last!==oldStaff?.last||next.schoolProfile?.name!==prior.schoolProfile?.name||next.schoolProfile?.year!==prior.schoolProfile?.year)
   schoolEndSession("Workspace access changed. Sign in again.",true);
  else if(schoolLeadershipAssignment(prior,session)&&!schoolLeadershipAssignment(next,session))schoolEndSession("Leadership access changed. Sign in again.",true);
  else message("Workspace permissions changed. Review the current authorised records.");
  render();event.stopImmediatePropagation();
 }catch{schoolEndSession("Workspace access changed. Reload before signing in.",true);model=null;render();event.stopImmediatePropagation()}
});
function schoolCheckTimedAccess(){
 if(!session||schoolTimedAuthorityStamp===JSON.stringify(schoolDelegations(model,session)))return;
 schoolClearAccessSelections();message("Temporary access changed. Review your current responsibilities.",true);render();
}
setInterval(schoolCheckTimedAccess,1000);
window.addEventListener("focus",schoolCheckTimedAccess);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)schoolCheckTimedAccess()});

// Refresh read-only connected views when another window publishes or writes a record.
window.addEventListener("storage",event=>{if(event.key!==KEY&&event.key!==null)return;try{if(schoolRefreshActivityOnly())return}catch{}if(session&&schoolPersonalPage){try{const identity=schoolPersonalIdentity;storedRaw=localStorage.getItem(KEY);model=decodeSchool(storedRaw);const staff=model?.staff.find(s=>s.id===session&&s.active&&s.changed);if(!staff||schoolPersonalKey(staff)!==identity)schoolEndSession("Workspace identity changed. Sign in again.");else{delegationRoll="";delegationCover="";delegationCase="";message("Workspace responsibilities refreshed.")}render()}catch{schoolEndSession("Reload the workspace before signing in.");model=null;render()}return}if(session&&delegationMode){try{const old=model,prior=old?.staff.find(s=>s.id===session),raw=localStorage.getItem(KEY),next=decodeSchool(raw),staff=next?.staff.find(s=>s.id===session);if(!staff?.active||!staff.changed||staff.first!==prior?.first||staff.last!==prior?.last||next.schoolProfile?.name!==old.schoolProfile?.name||next.schoolProfile?.year!==old.schoolProfile?.year){session=null;delegationMode=false}storedRaw=raw;model=next;message("Delegated permissions refreshed; review any unsaved inputs.");render()}catch{session=null;delegationMode=false;model=null;render()}return}if(inAlertView()){refreshAlertView();return}if(session&&leaderMode&&schoolLeadershipAssignment(model,session)){try{
 const old=model,oldStaff=old.staff.find(s=>s.id===session);storedRaw=localStorage.getItem(KEY);model=decodeSchool(storedRaw);const staff=model?.staff.find(s=>s.id===session);
 if(!model||!staff?.changed||staff.first!==oldStaff?.first||staff.last!==oldStaff?.last||model.schoolProfile?.name!==old.schoolProfile?.name||model.schoolProfile?.year!==old.schoolProfile?.year||!schoolLeadershipAssignment(model,session)){session=null;leaderPage="overview";leaderDate="";directoryQuery="";directoryPages.clear();message("Leadership access changed. Sign in again.",true)}else{message("Leadership dashboard refreshed.");}render()
 }catch{session=null;model=null;message("Reload the workspace.",true);render()}return}if(importBusy||draft||session||["wizard","rehearsal","accounts","movements","student-actions","support","workforce","leadership","permissions"].includes(view)){message("School data changed in another window. Reload before saving to avoid overwriting it.",true);showNotice();return}try{storedRaw=localStorage.getItem(KEY);model=decodeSchool(storedRaw);if(model?.schoolProfile)profile={...model.schoolProfile};message("");render()}catch{message("Unable to refresh school data. Reload this page.",true);showNotice()}});
/* Shared Phase 2 workspaces always re-project the currently selected context. */
const schoolP2=window.RollFlowSchoolWorkspaces;
let schoolP2Classes=schoolP2.restoreClassFilters(params.get('filters')),schoolP2Master=schoolP2.timetableState(routeDate||schoolToday()),schoolP2Schedule=schoolP2.timetableState(schoolToday()),schoolP2DelegatedPage='',schoolP2Stamp='';
if(!params.get('filters'))schoolP2Classes.query=routeQuery;if(view==='staff'&&routeQuery){staffFinderState.selected=routeQuery;staffFinderState.tab='overview'}
if(view==='classes'&&params.get('record')===routeQuery&&model?.classes.some(c=>c.code===routeQuery))schoolP2Classes.selected=routeQuery;schoolP2Master.query=routeQuery;
function schoolP2Context(){return model?schoolWorkspaceProjection(model,{actor:session||null,mode:!session?'admin':delegationMode?'delegated':leaderMode&&schoolLeadershipAssignment(model,session)?'leadership':'teacher',delegationId}):null}
function schoolP2Page(){return !session?view:delegationMode?schoolP2DelegatedPage:leaderMode&&schoolLeadershipAssignment(model,session)?leaderPage:staffPage}
function schoolP2Directory(kind){
 const ctx=schoolP2Context();if(!ctx||kind==='staff'&&!ctx.canStaff||kind==='students'&&!ctx.canStudents)return panel('<h2>Access unavailable</h2>');
 const vm=schoolP2.finderProjection(kind,{...ctx,people:kind==='staff'?ctx.staff:ctx.people});
 if(kind==='staff'){staffFinderVM=vm;return window.RollFlowStaffFinder.render(vm,staffFinderState)}
 vm.issuePass=id=>{
  const actor=session;
  const available=()=>{
   if(!actor||session!==actor||schoolP2Page()!=='students'||schoolP3Options().mode!=='teacher')return [];
   const index=schoolIndex(model);
   return schoolStaffScope(model,actor,index).lessons.filter(l=>l.date===schoolToday()&&schoolLessonOwner(model,l,index)===actor&&index.byClass.get(l.code)?.some(p=>p.id===id));
  };
  const lessons=available();if(!lessons.length)return null;
  return {destinations:schoolDestinations(model),lessons:lessons.map(l=>[l.key,l.period+' · '+l.code]),issue:(destination,key)=>{
   if(!available().some(l=>l.key===key))return 'Select one of your allocated lessons for this student today.';
   persist(schoolIssueMovement(model,actor,key,id,destination));
   return '';
  }};
 };
 studentFinderVM=vm;return window.RollFlowStudentFinder.render(vm,studentFinderState);
}
function schoolP2ClassContent(){const ctx=schoolP2Context();return ctx?.canClasses?schoolP2.classRender(ctx,schoolP2Classes):panel('<h2>Access unavailable</h2>')}
let schoolR3Return=null;
function schoolP2MasterContent(){const ctx=schoolP2Context();return ctx?.canClasses?schoolP2.timetableRender({...ctx,title:'Master Timetable',tableView:true},schoolP2Master).replace('data-rfw-filter="date"','id="school-day" data-rfw-filter="date"'):panel('<h2>Access unavailable</h2>')}
function schoolP2AdminNavigate(view,target){const q=new URLSearchParams({view,query:target,theme:dark?'dark':'light',...(view==='classes'?{record:target}:{})});if(params.get('embedded')==='1')q.set('embedded','1');if(typeof schoolR4Return!=='undefined'&&schoolR4Return){q.set('fromService',schoolR4Return.page);q.set('serviceState',schoolR4Return.state||'{}')}if(schoolR3Return){q.set('fromTimetable',schoolR3Return.page);q.set('scheduleState',JSON.stringify(schoolR3Return.page==='schedule'?schoolP2Schedule:schoolP2Master))}location.assign('school-sandbox.html?'+q.toString())}
function schoolP2Navigate(action,target,sourceButton){
 const ctx=schoolP2Context();if(!ctx)return;
 const source=schoolP2Page();
 if(action==='class-options'&&sourceButton&&source==='classes'&&ctx.canClasses){
  const klass=ctx.classes.find(c=>c.code===target);if(!klass)return;
  const actor=session,indexForClass=schoolIndex(model),lessons=ctx.lessons.filter(l=>l.code===target).map(l=>({...l,teacher:ctx.staff.find(p=>p.id===l.staffId)?.name||''}));
  const stamp=JSON.stringify([session,leaderMode,delegationMode,delegationId]);
  const getContext=()=>sourceButton.isConnected&&schoolP2Page()==='classes'&&localStorage.getItem(KEY)===storedRaw&&stamp===JSON.stringify([session,leaderMode,delegationMode,delegationId])?schoolP2Context():null;
  const printRoll=schoolP2.classRollData(ctx,target)?trigger=>schoolP2.printClassRoll(getContext,target,trigger):null;
  schoolP2.classActionDialog({source:sourceButton,container:app,klass,lessons,printRoll,now:ctx.now,
   availability(l){
    const inTeaching=actor&&session===actor&&schoolP3Options().mode==='teacher'&&schoolP2Page()==='classes';
    const roll=Boolean(inTeaching&&l.staffId===actor&&schoolStaffScope(model,actor).lessons.some(x=>x.key===l.id&&indexForClass.attendanceFor(x)&&canMarkLesson(x)));
    return {roll,submitted:roll&&Boolean(model.attendance[l.id]),note:roll?'Supervision pins and room changes are unavailable in the imported workspace.':'The allocated teacher can mark this roll. Supervision pins and room changes are unavailable in the imported workspace.'};
   },
   perform(action,l){if(action==='roll')schoolP2Navigate('roll',l.id)}
  });
  return;
 }
if(['class','staff'].includes(action)&&['master','timetable','schedule'].includes(source))schoolR3Return={page:source,stamp:JSON.stringify([session,leaderMode,delegationMode,delegationId])};
 if(action==='staff'&&ctx.canStaff&&ctx.staff.some(p=>p.id===target)){staffFinderState.selected=target;staffFinderState.tab='overview';if(!session){schoolP2AdminNavigate('staff',target);return}else if(delegationMode)schoolP2DelegatedPage='staff';else if(leaderMode&&schoolLeadershipAssignment(model,session))leaderPage='staff';else staffPage='staff'}
 else if(action==='class'&&ctx.canClasses&&ctx.classes.some(c=>c.code===target)){schoolP2Classes.selected=target;schoolP2Classes.tab='overview';if(!session){schoolP2AdminNavigate('classes',target);return}else if(delegationMode)schoolP2DelegatedPage='classes';else if(leaderMode&&schoolLeadershipAssignment(model,session))leaderPage='classes';else staffPage='classes';}
 else if(action==='student'&&ctx.canStudents&&ctx.people.some(p=>p.id===target)){studentFinderState.selected=target;studentFinderState.tab='overview';if(!session){schoolP2AdminNavigate('students',target);return}else if(delegationMode)schoolP2DelegatedPage='students';else if(leaderMode&&schoolLeadershipAssignment(model,session))leaderPage='students';else staffPage='students'}
 else if(action==='schedule-classroom'&&session&&!(leaderMode&&schoolLeadershipAssignment(model,session))&&!delegationMode){schoolR3Return={page:'schedule',stamp:JSON.stringify([session,leaderMode,delegationMode,delegationId])};const l=ctx.lessons.find(l=>l.id===target&&l.staffId===session);if(!l)return;schoolPeopleOpenService('classroom-records',l.code,ctx);return}
 else if(schoolPeopleOpenService(action,target,ctx))return;
 else if(action==='roll'&&session&&!(leaderMode&&schoolLeadershipAssignment(model,session))&&!delegationMode){const l=source==='schedule'?schoolIndex(model).lessons.get(target):schoolStaffScope(model,session).lessons.find(l=>l.key===target);const index=schoolIndex(model),roll=index.attendanceFor(l);if(!roll||!canMarkLesson(l)||roll.kind!=="legacy"&&schoolLessonOwner(model,l,index)!==session)return;schoolScheduleCoverage=source==='schedule'?{actor:session,key:l.key}:null;schoolR3Return={page:'schedule',date:schoolP2Schedule.date,stamp:JSON.stringify([session,leaderMode,delegationMode,delegationId])};lessonKey=l.key;staffDate=l.date;schoolP2Schedule.date=l.date;staffPage='attendance';schoolP3State('attendance').tab='workflows';correctingKey=''}else return;
 render();
}
window.RollFlowStaffFinder.connect(document,()=>session&&schoolP2Page()==='staff'&&schoolP2Context()?.canStaff&&staffFinderVM?{vm:staffFinderVM,state:staffFinderState,render,action:schoolP2Navigate}:null);
window.RollFlowStudentFinder.connect(document,()=>session&&schoolP2Page()==='students'&&schoolP2Context()?.canStudents&&studentFinderVM?{vm:studentFinderVM,state:studentFinderState,render,action:schoolP2Navigate}:null);
schoolP2.connect(document,kind=>{
 const ctx=schoolP2Context(),page=schoolP2Page();if(!ctx||schoolPersonalPage)return null;
 if(kind==='classes'&&page==='classes'&&ctx.canClasses)return {vm:ctx,state:schoolP2Classes,render,action:schoolP2Navigate};
 if(kind==='timetable'&&((['master','timetable'].includes(page)&&ctx.canClasses)||page==='schedule'&&session&&!(leaderMode&&schoolLeadershipAssignment(model,session))&&!delegationMode)){
  const own=page==='schedule',state=own?schoolP2Schedule:schoolP2Master;
  return {vm:own?{...ctx,schedule:true}:ctx,state,render:()=>{if(own)staffDate=state.date;render()},action:schoolP2Navigate};
 }
 return null;
});
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-school-p2-page]');if(!b||!session||!delegationMode)return;e.preventDefault();e.stopImmediatePropagation();
 const ctx=schoolP2Context(),page=b.dataset.schoolP2Page;
 if(['dashboard','workforce','alerts','reports'].includes(page)&&schoolP4VM(page)||['attendance','movements','support','classroom-management'].includes(page)&&schoolServiceProjection(model,page==='classroom-management'?'classroom':page,schoolP3Options())||page==='management'||page==='classes'&&ctx?.canClasses||page==='timetable'&&ctx?.canClasses||page==='students'&&ctx?.canStudents||page==='staff'&&ctx?.canStaff){schoolP2DelegatedPage=page==='management'?'':page;render()}
},true);
function schoolP2Reset(){schoolR3Return=null;schoolP2Classes=schoolP2.classState();schoolP2Master=schoolP2.timetableState(schoolToday());schoolP2Schedule=schoolP2.timetableState(schoolToday());schoolP2DelegatedPage=''}
const schoolP2OriginalWorkspace=renderWorkspace;
renderWorkspace=function(){
 const stamp=JSON.stringify([session,leaderMode,delegationMode,delegationId]);
 if(schoolP2Stamp&&stamp!==schoolP2Stamp){schoolP2Classes=schoolP2.classState();schoolP2Master=schoolP2.timetableState(schoolToday());schoolP2Schedule=schoolP2.timetableState(schoolToday());schoolP2DelegatedPage='';Object.assign(staffFinderState,window.RollFlowStaffFinder.state());Object.assign(studentFinderState,window.RollFlowStudentFinder.state())}
 schoolP2Stamp=stamp;schoolP2OriginalWorkspace();schoolP2Stamp=JSON.stringify([session,leaderMode,delegationMode,delegationId]);
 if(!session||!model?.staff.find(p=>p.id===session&&p.changed))return;
 const ctx=schoolP2Context();if(!ctx)return;
 if(delegationMode){
  const heading=app.querySelector('.workspace-heading')?.closest('.panel');if(!heading)return;
  const routes=[['management','Management'],...['dashboard','workforce','alerts','reports'].filter(k=>schoolP4VM(k)).map(k=>[k,({dashboard:'Dashboard',workforce:'Relief & Workforce',alerts:'Staff updates',reports:'Reports & Analytics'})[k]]),...(ctx.canClasses?[['classes','Class Finder'],['timetable','Master Timetable']]:[]),...(ctx.canStudents?[['students','Student Management']]:[]),...(ctx.canStaff?[['staff','Staff Management']]:[]),...['attendance','movements','support','classroom-management'].filter(k=>schoolServiceProjection(model,k==='classroom-management'?'classroom':k,schoolP3Options())).map(k=>[k,({attendance:'Attendance',movements:'Student Movements',support:'Student Support','classroom-management':'Classroom Management'})[k]])];
  heading.insertAdjacentHTML('beforeend','<nav class="workspace-nav" aria-label="Delegated directory sections">'+routes.map(([id,label])=>'<button type="button" class="secondary" data-school-p2-page="'+id+'" aria-current="'+(schoolP2DelegatedPage===id?'page':'false')+'">'+label+'</button>').join('')+'</nav>');
  const page=schoolP2DelegatedPage;if(page){app.innerHTML=(app.querySelector('#notice')?.outerHTML||'')+heading.outerHTML+(['dashboard','workforce','alerts','reports'].includes(page)?schoolP4Workflow(page):page==='classes'?schoolP2ClassContent():page==='timetable'?schoolP2MasterContent():['attendance','movements','support','classroom-management'].includes(page)?schoolP3Workflow(page==='classroom-management'?'classroom':page):schoolP2Directory(page))}return;
 }
 if(leaderMode&&schoolLeadershipAssignment(model,session)){if(['classes','staff','students','timetable','class-creator'].includes(leaderPage))app.querySelector('#leader-day')?.closest('label')?.remove();return}
 const head=app.querySelector('.workspace-heading')?.closest('.panel');if(!head)return;
 if(['students','classes'].includes(staffPage)){app.innerHTML=head.outerHTML+(staffPage==='students'?schoolP2Directory('students'):schoolP2ClassContent());return}
 if(staffPage==='schedule'){
  app.querySelector('#staff-day')?.closest('label')?.remove();
  schoolP2Schedule.date=staffDate||schoolToday();
  const scheduleClassroom=!!schoolServiceProjection(model,'classroom',schoolP3Options());
  const staffUpdates=[];
  if(!schoolP2Schedule.week){
   const now=new Date(),options=schoolP3Options();
   const alerts=schoolOperationAlerts(model,options,now).filter(a=>!a.acknowledgedAt);
   const notices=schoolOps.visible(schoolServiceArray(model,'notices'),session,schoolToday(now),false).filter(n=>n.status==='Active'&&!n.acknowledgedAt);
   staffUpdates.push(...alerts.slice(0,3).map(a=>({actionRequired:true,title:a.title,detail:a.detail})),
    ...notices.slice(0,3).map(n=>({title:n.title,detail:n.body})));
  }
  const configurationEvents=schoolConfiguredCalendar(model,schoolP2Schedule.date,schoolP2Schedule.week);
  const html=schoolP2.timetableRender({...ctx,events:configurationEvents,lessons:[...ctx.lessons,...schoolActivityScheduleRows()],activityStaffName:id=>schoolActivityName(schoolIndex(model).staff.get(id),id),combinedActions:schoolCombinedActions(),schedule:true,title:'Daily Schedule',staffUpdates,
   staffUpdatesFooter:'<button type="button" class="rfsf-button" data-school-day-updates>View all updates</button>', lessonActions:l=>l.date<=schoolToday()&&l.staffId===session?[...(l.roll?[{id:'roll',label:schoolRollAction(l.roll,l.status)}]:[]),...(scheduleClassroom?[{id:'schedule-classroom',label:'Open classroom management'}]:[])]:[]},schoolP2Schedule);
  head.insertAdjacentHTML('afterend','<section data-imported-daily-schedule>'+schoolDailyRollOptions(schoolP2Schedule.date)+html+'</section>');
 }
};

/* Service workspaces operate over exactly one imported responsibility. */
const schoolServices=window.RollFlowStudentServices;
let schoolP3States={},schoolP3Stamp='',schoolP3Correction='',schoolR4Case='',schoolR4Prepare=null,schoolR4Return=null;
function schoolP3Reset(){schoolP3States={};schoolP3Correction='';schoolR4Case='';schoolR4Prepare=null;schoolR4Return=null}
function schoolSupportAccess(){
 const {actor,mode}=schoolP3Options(),index=schoolIndex(model),today=schoolToday();
 const leadership=mode==='leadership'?schoolLeadershipScope(model,actor,index):null;
 const teaching=mode==='teacher'?schoolStaffScope(model,actor,index):null;
 const ids=teaching?.students??(leadership?.sections.has('support')?leadership.students:new Set());
 const lessonsOn=(date,selected)=>{
  if(!selected.length||selected.some(id=>!ids.has(id)))return [];
  const enrolments=selected.map(id=>new Set((index.byStudent.get(id)||[]).map(c=>c.code)));
  return (index.byDate.get(date)||[]).flatMap(lesson=>{
   if(!enrolments.every(codes=>codes.has(lesson.code)))return [];
   const period=lesson.period;
   return [{id:lesson.key,code:lesson.code,subject:index.classes.get(lesson.code)?.subject,
    period:/^P?\d+$/i.test(period)?'Period '+period.replace(/^P/i,''):period,start:lesson.start,end:lesson.end}];
  });
 };
 const subjectsFor=id=>ids.has(id)?(index.byStudent.get(id)||[]).map(c=>c.subject).filter(Boolean):[];
 return {actor,teacher:mode==='teacher',canSubmit:ids.size>0,scope:leadership?.students??null,lessonsOn,subjectsFor,
  students:model.students.filter(p=>ids.has(p.id)).map(p=>({id:p.id,name:p.first+' '+p.last})),
  manage:mode==='admin'||mode==='leadership'&&['principal','deputy'].includes(leadership?.assignment.role),today,
  staff:model.staff.filter(p=>p.active).map(p=>({id:p.id,name:p.first+' '+p.last})),
  studentName:id=>{const p=index.students.get(id);return p?p.first+' '+p.last:'Archived student'}
 };
}
function schoolMountSupport(root,settings=false){
 const stamp=JSON.stringify([session,schoolP3Options().mode,delegationId]);
 const getAccess=()=>model&&!schoolPersonalPage&&JSON.stringify([session,schoolP3Options().mode,delegationId])===stamp
  &&(settings?schoolP5Kind()==='settings':schoolP3Kind()==='support')&&schoolP3Options().mode!=='delegated'?schoolSupportAccess():null;
 const read=()=>schoolServices.supportData(model.supportInbox);
 const get=()=>{const access=getAccess();return access?schoolServices.supportWorkspace(read(),access):null};
 const save=(action,fields)=>{
  checkCurrent();
  const access=getAccess();if(!access)fail('Student Support is unavailable in this workspace.');
  const inbox=schoolServices.supportMutation(read(),{...access,id:crypto.randomUUID(),now:new Date().toISOString()},action,fields);
  persist({...model,supportInbox:inbox});
 };
 schoolServices.mountSupport(root,get,save,{settings});
}
function schoolP3Options(){return {actor:session||null,mode:!session?'admin':delegationMode?'delegated':leaderMode&&schoolLeadershipAssignment(model,session)?'leadership':'teacher',delegationId}}
function schoolP3Kind(){const page=schoolP2Page();return ({attendance:'attendance',movements:'movements',support:'support','student-actions':'support','classroom-management':'classroom'})[page]||''}
function schoolP3VM(kind=schoolP3Kind()){return model&&kind?schoolServiceProjection(model,kind,schoolP3Options()):null}
function schoolP3State(kind){if(!schoolP3States[kind]){const st=schoolServices.state();if(!session&&routeQuery){st.query=routeQuery;const tab=params.get('tab');if(['records','history','referrals','seating'].includes(tab))st.tab=tab;if(tab==='students'&&kind==='attendance'&&params.get('back')==='students'){st.tab='students';st.absenceStudent=routeQuery}else if(tab==='seating')st.classCode=routeQuery;else if(params.get('back')==='classes')st.recordFilter={column:2,value:routeQuery,label:routeQuery}}schoolP3States[kind]=st}return schoolP3States[kind]}
function schoolP3ClassroomContent(){
 const opts=schoolP3Options(),index=schoolIndex(model),scope=opts.mode==='teacher'?schoolStaffScope(model,session,index):null;
 const lessons=(scope?.lessons||[]).filter(l=>canMarkLesson(l)).sort((a,b)=>b.date.localeCompare(a.date)||a.start.localeCompare(b.start));
 return panel('<h2>Classroom actions</h2><p>Fictional classroom records only. Official behaviour reporting remains in OneSchool. Notes are restricted to the author and administrator.</p>'+(lessons.length?'<form data-school-classroom-form><label>Allocated lesson<select name="lesson" data-school-classroom-lesson data-smart-select="lesson">'+lessons.map(l=>schoolSmartLesson(l,index,l.date+' · '+l.period+' · '+l.code)).join('')+'</select></label><label class="rf-record-picker">Student<select name="student" data-smart-select="student" required><option value="">Choose student</option>'+(index.byClass.get(lessons[0].code)||[]).map(p=>schoolSmartStudent(p)).join('')+'</select></label><label>Classroom action<select name="kind">'+SCHOOL_CLASSROOM_KINDS.map(k=>'<option>'+esc(k)+'</option>').join('')+'</select></label><label>Fictional classroom note<textarea name="note" required maxlength="500"></textarea></label><button>Save classroom record</button></form>':'<p>No classroom recording actions are available in this responsibility. Use the records, class lists and seating plan views above.</p>'));
}
function schoolP3Workflow(kind){
 if(kind==='classroom')return schoolP3ClassroomContent();
 if(delegationMode){
  const u=model.staff.find(p=>p.id===session),html=delegatedPanel(model,u,schoolIndex(model)),doc=new DOMParser().parseFromString(html,'text/html'),prefix=kind==='attendance'?'attendance.':kind==='movements'?'movement.':'support.';
  const panels=[...doc.querySelectorAll('form[data-delegated-form]')].filter(f=>f.dataset.delegatedForm.startsWith(prefix)).map(f=>f.closest('.panel')?.outerHTML||f.outerHTML);
  return panels.join('')||panel('<h2>Read-only responsibility</h2><p>No management action is granted for this service. Use the review views above.</p>');
 }
 return '';
}
function schoolP3CorrectionForm(){
 if(!schoolP3Correction)return '';
 const vm=schoolP3VM('attendance'),eligible=vm?.views.daily.rows.find(r=>r.id===schoolP3Correction&&r.actions.some(a=>a.id==='correct'));
 if(!eligible){schoolP3Correction='';return ''}
 const index=schoolIndex(model),l=index.lessons.get(schoolP3Correction),opts=schoolP3Options(),scope=opts.mode==='delegated'?schoolDelegatedContext(model,session,delegationId)?.scope:null,marks=model.attendance[l.key];
 const students=index.attendanceRoster(l).filter(p=>!scope||scope.students.has(p.id));
 return panel('<h2>Correct submitted attendance</h2><p>'+esc(l.date+' · '+l.code+' · '+l.period)+'</p><form data-school-correction>'+table(['Student','Attendance'],students.map(p=>[esc(p.first+' '+p.last+' · '+p.id),'<select name="mark:'+esc(p.id)+'" aria-label="Attendance correction for '+esc(p.id)+'">'+['Present','Absent','Late'].map(mark=>'<option '+(marks[p.id]===mark?'selected':'')+'>'+mark+'</option>').join('')+'</select>']))+'<label>Correction reason<textarea name="reason" required maxlength="500"></textarea></label><button>Save scoped attendance correction</button></form>');
}
const schoolOfficeActions=new Set(['save-attendance-transfer','save-attendance-followup','save-office-decision','save-attendance-label']);
function schoolSaveOfficeAction(action,target,fields){
 checkCurrent();
 const kind=schoolP3Kind(),vm=schoolP3VM(kind),state=schoolP3State('attendance');
 if(session||schoolPersonalPage||kind!=='attendance'||!vm?.officeAttendance?.writable)fail('Open the school’s Attendance workspace as an administrator.');
 const data=schoolOfficeData(model),now=new Date(),stamp={id:crypto.randomUUID(),actor:null,at:now.toISOString()};
 let next,summary,focus;
 if(action==='save-attendance-transfer'){
  const mode=state.transferMode==='practice'?'practice':'day';
  if(state.tab!=='oneschool-transfer'||mode!==fields.mode||fields.day!==(state.transferDay||vm.today))fail('Reopen the school day in OneSchool transfer.');
  const input=schoolServices.attendanceTransferInput(vm,fields.day,mode),key=mode+'|'+fields.day;
  const result=schoolTransfer.mutate(input,data.transfers?.[key]||schoolTransfer.empty(),fields,stamp);
  next={...data,transfers:{...data.transfers,[key]:result}};
  summary=result.events.at(-1).text;focus='[data-service-tab=oneschool-transfer]';
 }else if(action==='save-attendance-followup'){
  if(state.tab!=='unexplained'||state.followupStudent!==target)fail('Open the student case in Attendance Review.');
  next=schoolServices.saveAttendanceFollowup(vm,data,target,fields,stamp);
  summary='Attendance follow-up saved.';focus='[data-followup-student][aria-pressed=true]';
 }else if(action==='save-attendance-label'){
  if(!vm.officeAttendance.manageLabels)fail('Attendance labels are managed by the school administrator.');
  next=schoolServices.saveAttendanceLabel(data,fields,stamp);summary='Attendance label saved.';focus='[data-office-labels]';
 }else{
  if(state.absenceStudent!==target)fail('Open the student attendance record first.');
  next=schoolServices.saveOfficeDecision(vm,data,target,fields,stamp);summary='Office decision saved.';focus='[data-office-decision=""]';
 }
 persist(schoolSystemEvent({...model,officeAttendance:next},summary,profile.name,fields.date||fields.day||'',now,'attendance'));
 if(action==='save-attendance-followup')Object.assign(state,{followupReply:false,followupStatus:''});
 if(action==='save-office-decision')Object.assign(state,{absenceNotice:summary,officeDay:fields.date});
 message(summary);render();app.querySelector(focus)?.focus();
}
function schoolP3Action(action,target,fields){
 if(schoolOfficeActions.has(action))return schoolSaveOfficeAction(action,target,fields);
 if(action==='save-absence-explanation'){
  checkCurrent();
  if(schoolP3Kind()!=='attendance'||schoolPersonalPage||schoolP3State('attendance').absenceStudent!==target)fail('Open the student attendance record first.');
  persist(schoolRecordAbsenceExplanation(model,schoolP3Options(),target,fields));
  Object.assign(schoolP3State('attendance'),{absenceSavedRange:[fields.from,fields.scope==='range'?fields.to:fields.from],absenceNotice:'Explanation saved for '+fields.periods.length+(fields.periods.length===1?' period.':' periods.')});
  render();return;
 }

 try{
  checkCurrent();const kind=schoolP3Kind(),vm=schoolP3VM(kind),opts=schoolP3Options();if(!vm)fail('This service is not available in the current responsibility.');
  if(action==='save-seats'){if(kind!=='classroom'||opts.mode!=='teacher')fail('Seating changes require your teaching responsibility.');persist(schoolSaveSeating(model,session,target,fields.order,Number(fields.columns)));message('Seating plan saved.');}
  else if(action==='open-roll'){
   if(kind!=='attendance'||opts.mode!=='teacher')fail('Use your teaching workspace to open this roll.');const l=schoolStaffScope(model,session).lessons.find(l=>l.key===target);if(!l||!schoolIndex(model).attendanceFor(l))fail('Roll unavailable.');lessonKey=l.key;staffDate=l.date;staffPage='attendance';correctingKey='';schoolP3State(kind).tab='workflows';
  }else if(action==='correct'){if(kind!=='attendance'||!vm.views.daily.rows.some(r=>r.id===target&&r.actions.some(a=>a.id==='correct')))fail('Correction unavailable.');schoolP3Correction=target;schoolP3State(kind).tab='workflows';}
  else if(action==='return-pass'){
   if(kind!=='movements'||!vm.views.history.rows.some(r=>r.id===target&&r.actions.some(a=>a.id===action)))fail('Return unavailable.');persist(opts.mode==='delegated'?schoolDelegatedAction(model,session,delegationId,'movement.return',{target}):schoolReturnMovement(model,opts.actor,target));message('Pass returned.');
  }else if(action==='complete-classroom'){if(kind!=='classroom'||!vm.views.records.rows.some(r=>r.id===target&&r.actions.some(a=>a.id===action)))fail('Follow-up unavailable.');persist(schoolCompleteClassroom(model,opts.actor,target));message('Classroom follow-up completed.');}
  else if(action==='complete-support'){if(kind!=='support'||!vm.views.tasks.rows.concat(vm.views.observations.rows).some(r=>r.id===target&&r.actions.some(a=>a.id===action)))fail('Support task unavailable.');persist(schoolCompleteSupport(model,opts.actor,target));message('Support task completed.');}
  else if(action==='case-work'){if(kind!=='support'||!Object.values(vm.views).some(v=>v.rows.some(r=>r.id===target)))return;if(opts.mode==='delegated')delegationCase=target;else schoolR4Case=target;schoolP3State(kind).tab='workflows';}
  else if(['prepare-referral','prepare-followup'].includes(action)){if(kind!=='classroom'||opts.mode!=='teacher'||!vm.views.records.rows.some(r=>r.meta?.studentId===target&&r.actions.some(a=>a.id===action)))fail('Support preparation unavailable.');schoolR4Prepare={studentId:target,kind:action==='prepare-referral'?'Referral':'Follow-up'};staffPage='support';schoolP3State('support').tab='workflows';}
  else if(['student-profile','class-profile'].includes(action)){if(!(action==='student-profile'?vm.profileStudentIds:vm.profileClassCodes)?.includes(target))return;schoolR4Return={page:schoolP2Page(),stamp:JSON.stringify([session,leaderMode,delegationMode,delegationId]),state:JSON.stringify(schoolP3State(kind))};schoolP2Navigate(action==='class-profile'?'class':'student',target);return;}else return;
  render();
 }catch(err){message(err.message,true);showNotice()}
}
schoolServices.connect(document,kind=>schoolP3Kind()===kind&&!schoolPersonalPage&&localStorage.getItem(KEY)===storedRaw&&schoolP3VM(kind)?{vm:schoolP3VM(kind),state:schoolP3State(kind),action:schoolP3Action}:null);
// Capture new forms before the older generic session form dispatcher.
document.addEventListener('submit',e=>{
 const f=e.target;if(!f.matches?.('[data-school-classroom-form],[data-school-correction]'))return;e.preventDefault();e.stopImmediatePropagation();
 try{
  checkCurrent();const opts=schoolP3Options(),kind=schoolP3Kind(),d=new FormData(f);
  if(f.hasAttribute('data-school-classroom-form')){if(kind!=='classroom'||opts.mode!=='teacher'||schoolPersonalPage)fail('Classroom recording is unavailable in this responsibility.');persist(schoolClassroomRecord(model,session,d.get('lesson'),d.get('student'),d.get('kind'),d.get('note')));message('Classroom record saved.');}
  else {if(kind!=='attendance'||schoolPersonalPage||!schoolP3Correction)fail('Attendance correction is unavailable here.');const patch=Object.fromEntries([...d].filter(([k])=>k.startsWith('mark:')).map(([k,v])=>[k.slice(5),v]));persist(schoolCorrectAttendance(model,opts,schoolP3Correction,patch,d.get('reason')));schoolP3Correction='';message('Attendance correction saved.');}
  render();
 }catch(err){message(err.message,true);showNotice()}
},true);
document.addEventListener('submit',e=>{
 if(!session)return;const f=e.target,opts=schoolP3Options(),page=schoolP2Page(),kind=schoolP3Kind();let wrong=false;
 if(f.id==='movement')wrong=opts.mode!=='teacher'||page!=='movements';
 if(f.id==='support')wrong=opts.mode!=='teacher'||page!=='support';
 if(f.id==='roll')wrong=opts.mode!=='teacher'||!['schedule','attendance'].includes(page);
 if(f.dataset?.caseForm)wrong=opts.mode==='delegated'||!['support','student-actions'].includes(page);
 if(f.dataset?.delegatedForm&&kind)wrong=!f.dataset.delegatedForm.startsWith(kind==='attendance'?'attendance.':kind==='movements'?'movement.':kind==='support'?'support.':'unavailable.');
 if(wrong){e.preventDefault();e.stopImmediatePropagation();message('This form is not available in the selected service responsibility.',true);showNotice()}
},true);
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.hasAttribute?.('data-school-classroom-lesson')){
  const opts=schoolP3Options(),l=opts.mode==='teacher'?schoolStaffScope(model,session).lessons.find(l=>l.key===el.value):null;if(!l)return;
  const select=el.closest('form').querySelector('[name=student]');select.innerHTML='<option value="">Choose student</option>'+(schoolIndex(model).byClass.get(l.code)||[]).map(p=>schoolSmartStudent(p)).join('');
 }
 if(el.closest?.('#support')&&el.name==='kind'){
  e.stopImmediatePropagation();const f=el.closest('form'),fields=f.querySelector('#referral-fields');if(fields)fields.hidden=!['Referral','Follow-up'].includes(el.value);f.querySelector('[name=priority]')?.closest('label')?.toggleAttribute('hidden',el.value!=='Referral');
 }
},true);
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-school-draft]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 try{checkCurrent();if(!session||schoolP3Options().mode!=='teacher'||!['schedule','attendance'].includes(staffPage)||schoolPersonalPage)fail('Draft saving is unavailable here.');const form=b.closest('form'),marks=Object.fromEntries([...new FormData(form)].filter(([id,v])=>id!=='reason'&&v));persist(schoolSaveAttendanceDraft(model,session,lessonKey,marks));message('Attendance draft saved. Official attendance is unchanged.');render()}catch(err){message(err.message,true);showNotice()}
},true);
const schoolP3OriginalWorkspace=renderWorkspace;
renderWorkspace=function(){
 const stamp=JSON.stringify([session,schoolP3Options().mode,delegationId,model?.schoolProfile]);if(stamp!==schoolP3Stamp){schoolP3Stamp=stamp;schoolP3Reset()}
 schoolP3OriginalWorkspace();
 if(schoolPersonalPage||!model)return;
 const kind=schoolP3Kind(),vm=schoolP3VM(kind);if(!kind||!vm)return;
 let root=app;
 if(session){
  const head=app.querySelector('.workspace-heading')?.closest('.panel');if(!head)return;
  const section=document.createElement('div');section.dataset.schoolServiceBody='';while(head.nextSibling)section.append(head.nextSibling);app.append(section);root=section;
  if(kind==='classroom')root.innerHTML=schoolP3ClassroomContent();
  else if(delegationMode)root.innerHTML=schoolP3Workflow(kind);
 }
 if(kind==='attendance'){const correction=schoolP3CorrectionForm();if(correction&&delegationMode)root.querySelector('[data-delegated-form="attendance.correct"]')?.closest('.panel')?.remove();root.insertAdjacentHTML('afterbegin',correction);}
 const roll=root.querySelector('#roll');
 if(roll&&session&&!model.attendance[lessonKey]){
  const draft=schoolServiceArray(model,'attendanceDrafts').find(r=>r.staffId===session&&r.lessonKey===lessonKey);
  if(draft)for(const select of roll.querySelectorAll('select'))if(!select.value&&draft.marks[select.name])select.value=draft.marks[select.name];
  roll.insertAdjacentHTML('beforeend','<button type="button" class="secondary" data-school-draft>Save attendance draft</button>'+(draft?'<p>Saved draft · official attendance has not been submitted.</p>':''));
 }
 const serviceState=schoolP3State(kind);
 schoolServices.enhance(root,vm,serviceState);
 if(kind==='movements'){
  const get=()=>!schoolPersonalPage&&schoolP3Kind()==='movements'?schoolAttendanceMovementAccess(model,session,schoolP3Options().mode):null;
  schoolServices.mountAttendanceMovements(root,get,fields=>{
   checkCurrent();
   if(!get())fail('Arrival and departure recording is available to attendance officers only.');
   persist(schoolRecordAttendanceMovement(model,session,schoolP3Options().mode,fields));
  });
 }
 if(kind==='support'&&!delegationMode)schoolMountSupport(root);

};

let schoolP4States={},schoolP4Stamp='';
function schoolP4Kind(){const p=schoolP2Page();return p==='overview'?'dashboard':['dashboard','workforce','alerts','reports'].includes(p)?p:''}
function schoolP4VM(kind=schoolP4Kind()){return model&&kind?schoolOperationsProjection(model,kind,schoolP3Options(),new Date(),delegationMode?delegationDay:leaderMode&&session?leaderDate:kind==='workforce'?workforceDate:''):null}
function schoolP4Workflow(kind){
 if(kind==='reports')return panel('<h2>Scoped report guide</h2><p>Choose a report tab and a date range. Compare with the immediately preceding period of the same length. Class, student, year and subject filters use your authorised records. Open underlying records from summary rows. CSV and print use the displayed selection. No records means no recorded data, not zero attendance. Support activity uses recorded creation dates and current statuses; private notes are excluded.</p>');
 if(kind==='alerts')return session?'':schoolOps.form(model.staff.map(p=>({id:p.id,name:p.first+' '+p.last})),esc,schoolToday())+schoolAlertThresholdPanel(model);
 if(kind==='workforce'&&delegationMode){const holder=document.createElement('div');holder.innerHTML=delegatedPanel(model,model.staff.find(p=>p.id===session),schoolIndex(model));holder.firstElementChild?.remove();return holder.innerHTML}
 return panel('<h2>'+esc(kind==='dashboard'?'Your operational workspace':'Allocation review')+'</h2><p>'+esc(kind==='dashboard'?'Use Requires attention and Today’s lessons to review your current responsibility. Teaching, primary leadership and delegated responsibilities stay separate.':'Review your authorised allocations. Use the existing administrator or delegated workflows to change absences and lesson cover. Imported availability reflects timetable allocations; external bookings and supervision duties are not imported.')+'</p>');
}
function schoolP4Action(action,target){
 try{checkCurrent();const vm=schoolP4VM(),opts=schoolP3Options(),row=vm&&Object.values(vm.views).flatMap(v=>v.rows).find(r=>(r.actions||[]).some(a=>a.id===action&&(a.target||r.id)===target)),direct=vm&&(action==='navigate'&&[...(vm.quickActions||[]),...(vm.metricLinks||[])].some(a=>(a.action||'navigate')===action&&(a.target||'')===target)||action==='dashboard-search'&&vm.directory?.some(a=>a.key===target));if(!vm||!row&&!direct)fail('Action is outside the current workspace.');
  if(action==='ack-alert')persist(schoolOperationAcknowledge(model,opts,target));
  else if(action==='ack-notice')persist(schoolNoticeAction(model,opts,'acknowledge',{id:target}));
  else if(action==='withdraw-notice')persist(schoolNoticeAction(model,opts,'withdraw',{id:target}));
  else if(action==='dashboard-search'){
   const item=vm.directory.find(x=>x.key===target),[type,id]=JSON.parse(item.key),route=item.target;directoryQuery=id;
   if(type==='class'){schoolP2Classes.query=id}else if(type==='room'){schoolP2Master.query=id}
   if(!session){schoolP2AdminNavigate(route,id);return}if(delegationMode)schoolP2DelegatedPage=route;else if(opts.mode==='leadership')leaderPage=route;else staffPage=route;
  }else if(action==='review-issue'){
   const alert=schoolOperationAlerts(model,opts).find(a=>a.id===target);if(!alert)fail('The issue is no longer active.');const [,sourceId]=JSON.parse(alert.id),source=alert.section;
   if(source==='attendance'){const l=schoolIndex(model).lessons.get(sourceId),s=schoolP3State('attendance');Object.assign(s,{tab:'daily',date:l?.date||'',classFilter:l?.code||'',query:''})}
   else if(source==='workforce'){const l=schoolIndex(model).lessons.get(sourceId),s=schoolP4States.workforce??=schoolServices.state();Object.assign(s,{tab:'uncovered',date:l?.date||'',query:l?.code||''})}
   else if(source==='movements'){const pass=(model.movements||[]).find(r=>r.id===sourceId),s=schoolP3State('movements');Object.assign(s,{tab:'active',query:pass?.studentId||''})}
   else if(source==='support'){const record=(model.support||[]).find(r=>r.id===sourceId),s=schoolP3State('support');Object.assign(s,{tab:alert.type==='case-overdue'?'overdue':alert.type==='case-unassigned'?'open':'assigned',student:record?.studentId||'',query:''})}
   const route=source==='support'&&!session?'student-actions':source;if(!session){schoolP2AdminNavigate(route,'');return}if(delegationMode)schoolP2DelegatedPage=route;else if(opts.mode==='leadership')leaderPage=route;else staffPage=route;
  }
  else if(action==='navigate'){
   const route=target==='support'&&!session?'student-actions':target;
   if(!session){schoolP2AdminNavigate(route,'');return}
   if(delegationMode){schoolP2DelegatedPage=route}
   else if(opts.mode==='leadership')leaderPage=route;else staffPage=route;
  }else return;
  message(['navigate','review-issue','dashboard-search'].includes(action)?'':'Acknowledgement or notice change saved.');render();
 }catch(err){message(err.message,true);showNotice()}
}
schoolServices.connect(document,kind=>schoolP4Kind()===kind&&!schoolPersonalPage&&localStorage.getItem(KEY)===storedRaw&&schoolP4VM(kind)?{vm:schoolP4VM(kind),state:schoolP4States[kind]??=schoolServices.state(),action:schoolP4Action}:null);
document.addEventListener('submit',e=>{
 if(e.target.id!=='rf-operations-notice')return;e.preventDefault();e.stopImmediatePropagation();
 try{checkCurrent();if(schoolP4Kind()!=='alerts'||schoolPersonalPage)fail('Notice publishing is unavailable here.');const d=new FormData(e.target);persist(schoolNoticeAction(model,schoolP3Options(),'publish',{title:d.get('title'),body:d.get('body'),start:d.get('start'),end:d.get('end'),audience:d.getAll('audience')}));message('Fictional notice published.');render()}catch(err){message(err.message,true);showNotice()}
},true);
document.addEventListener('change',e=>{if(!e.target.hasAttribute('data-school-report-day'))return;e.stopImmediatePropagation();if(!validDashboardDate(e.target.value))return;if(delegationMode)delegationDay=e.target.value;else leaderDate=e.target.value;render()},true);
const schoolP4OldWorkspace=renderWorkspace;
renderWorkspace=function(){
 schoolP4OldWorkspace();if(!model||schoolPersonalPage)return;
 const stamp=JSON.stringify([session,schoolP3Options().mode,delegationId,model.schoolProfile]);if(stamp!==schoolP4Stamp){schoolP4Stamp=stamp;schoolP4States={}}
 const kind=schoolP4Kind(),vm=schoolP4VM(kind);if(!vm)return;
 let root=app;
 if(session){const head=app.querySelector('.workspace-heading')?.closest('.panel');if(!head)return;root=document.createElement('div');while(head.nextSibling)root.append(head.nextSibling);app.append(root);if(kind!=='dashboard'&&kind!=='workforce'||schoolP3Options().mode==='teacher'||delegationMode)root.innerHTML=schoolP4Workflow(kind)}
 else if(kind==='reports'||kind==='alerts')root.innerHTML=(app.querySelector('#notice')?.outerHTML||'')+schoolP4Workflow(kind);
 if(!session&&kind==='dashboard')vm.summaryInWorkflow=true;
 if(!schoolP4States[kind]){
  schoolP4States[kind]=schoolServices.state();
  if(kind==='alerts'&&!session&&alertFilter!=='all')schoolP4States[kind].staffUpdateFilter=alertFilter;
 }
 schoolServices.enhance(root,vm,schoolP4States[kind]);
};

let schoolP5States={},schoolP5Account='',schoolP5Stamp='';
function schoolP5Kind(){return session||schoolPersonalPage?'':({accounts:'accounts',permissions:'roles',roles:'roles',leadership:'leadership',audit:'audit',security:'audit',timetable:'timetable',wizard:'imports',settings:'settings'})[view]||''}
function schoolP5State(kind){return schoolP5States[kind]??=schoolServices.state()}
function schoolP5VM(kind=schoolP5Kind()){const vm=kind&&model?schoolSystemProjection(model,kind,{actor:null,mode:'admin'}):null;if(vm)vm.title=({accounts:'Account review',roles:'Access review',leadership:'Leadership review',audit:'System history',timetable:'Timetable review',imports:'Import review',settings:'School settings review'})[kind];return vm}
function schoolP5AccountForm(){
 const p=model.staff.find(p=>p.id===schoolP5Account)||model.staff[0];if(!p)return '';
 return panel('<h2>Change fictional account status</h2><p>Deactivation preserves historical records and stops effective teaching, leadership and delegated access. Unused current/future relief cover is cancelled and unresolved case ownership is released. Activation retains the existing first-sign-in state; no password is created or reset.</p><form id="school-system-account" class="rf-operations-form"><label>Staff<select name="staff" id="school-system-staff">'+model.staff.map(p=>schoolSmartStaff(p,{selected:p.id===(schoolP5Account||model.staff[0].id)})).join('')+'</select></label><label>New status<select name="active"><option value="'+String(!p.active)+'">'+(p.active?'Deactivate':'Activate')+'</option></select></label><label>Reason<textarea name="reason" required maxlength="300"></textarea></label><button>Save account status</button></form>');
}
function schoolP5Settings(){
 const settings=schoolAlertSettings(model);
 return panel('<h2>Edit school settings</h2><p>School identity and attendance configuration are managed in the School Setup Wizard. Personal appearance preferences are in each staff account menu.</p><button type="button" class="secondary" data-system-open="wizard">Open School Setup Wizard</button><form id="school-system-settings" class="rf-operations-form"><fieldset><legend>School branding</legend><label>School accent (optional)<input type="text" name="schoolAccent" maxlength="7" placeholder="#168A38" aria-describedby="school-accent-help" value="'+esc(schoolBrand.schoolAccent(model.schoolAccent))+'"></label><p id="school-accent-help" class="rf-editor-help">Colours the divider under the RollFlow header. Use a six-digit hex code with at least 3:1 contrast against Midnight Navy (#172C3D). Clear the field to use RollFlow Green.</p></fieldset><fieldset><legend>Attendance and operational alerts</legend>'+Object.entries(ALERT_RULES).map(([k,r])=>'<label>'+esc(r.label)+'<input type="number" name="'+k+'" required min="'+r.min+'" max="'+r.max+'" step="1" value="'+settings[k]+'"></label>').join('')+'</fieldset><fieldset><legend>Movement destinations</legend><label>Destinations (one per line)<textarea name="destinations" required maxlength="1550">'+esc(schoolDestinations(model).join('\n'))+'</textarea></label><p class="rf-editor-help">Use unique destination names. Existing passes keep their recorded destination when this list changes.</p></fieldset><button type="submit">Save school settings</button></form>')+
 panel('<h2>Snapshot backup and recovery</h2><p>Export a backup before replacing this fictional school. A snapshot includes its recorded operational and system history; older snapshots do not acquire missing historical events.</p><button type="button" class="secondary" data-act="backup">Export current fictional snapshot</button><form id="restore"><fieldset><legend>Restore a fictional school</legend><label>RollFlow JSON snapshot<input type="file" name="snapshot" accept=".json,application/json" required></label><label><input type="checkbox" name="confirm" required> I confirm this file contains only fictional data and replaces the current school.</label></fieldset><button type="submit">Restore snapshot</button></form><p class="rf-editor-help">Recent system activity is limited to 5,000 events and publication history to 200 entries.</p>');
}
function schoolP5Guide(kind){return panel('<h2>'+esc(kind==='audit'?'System activity review':kind==='timetable'?'Source-managed timetable':'System workspace')+'</h2><p>'+esc(kind==='audit'?'Review recorded changes by category. Correction reasons, case notes and passwords are excluded from this review. This browser-local history is not tamper-resistant. Events start from this release; older records appear only where existing histories are available. Recent system events are limited to 5,000.':kind==='timetable'?'Imported lessons, rooms and period times come from validated source reports. Use the setup wizard to review and republish source changes; relief allocations stay in Relief & Workforce. Overlap review shows up to 2,000 staff/room pairs. Publishing preserves compatible operational records and archives incompatible ones.':'Each role context remains independent; teaching authority is checked separately from leadership and delegated grants.')+'</p>'+(kind==='timetable'?'<button type="button" data-system-open="wizard">Review and publish source reports</button>':''));}
function schoolP5Action(action,target){
 try{checkCurrent();const kind=schoolP5Kind(),vm=schoolP5VM(kind);if(!vm)return;
  const allowed=Object.values(vm.views).some(v=>v.rows.some(r=>r.actions?.some(a=>a.id===action&&a.target===target)));if(!allowed)return;
  if(action==='system-activity'&&kind==='accounts'){schoolP2AdminNavigate('audit',target);return}
  if(action==='system-account'&&kind==='audit'){schoolP2AdminNavigate('accounts',target);return}
  if(action==='review-leadership'&&kind==='leadership'){const a=model.leadership.find(a=>a.staffId===target);if(!a||!model.staff.some(p=>p.id===target&&p.active))return;roleChoice=a.role;schoolP5State(kind).tab='workflows';render();const f=document.getElementById('leadership-assignment');if(f){f.elements.staff.value=target;if(f.elements.scope)f.elements.scope.value=a.subject??String(a.year??'')}return}
  if(action!=='review-account'||kind!=='accounts'||!vm.views.accounts.rows.some(r=>r.id===target))return;schoolP5Account=target;schoolP5State(kind).tab='workflows';render()
 }catch(err){message(err.message,true);showNotice()}
}
schoolServices.connect(document,kind=>kind==='system-'+schoolP5Kind()&&localStorage.getItem(KEY)===storedRaw&&schoolP5VM()?{vm:schoolP5VM(),state:schoolP5State(schoolP5Kind()),action:schoolP5Action}:null);
document.addEventListener('click',e=>{const b=e.target.closest('[data-system-open]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();try{checkCurrent();if(session||schoolPersonalPage||!schoolP5Kind()||b.dataset.systemOpen!=='wizard')fail('Administrator navigation is unavailable.');schoolP2AdminNavigate('wizard','')}catch(err){message(err.message,true);showNotice()}},true);
document.addEventListener('submit',e=>{
 const id=e.target.id;if(!['school-system-account','school-system-settings'].includes(id))return;e.preventDefault();e.stopImmediatePropagation();
 try{checkCurrent();const d=new FormData(e.target);if(session||schoolPersonalPage||schoolP5Kind()!==(id==='school-system-account'?'accounts':'settings'))fail('This administrator form is unavailable in the current workspace.');
  const options={actor:null,mode:'admin'};
  if(id==='school-system-account'){if(!['true','false'].includes(d.get('active')))fail('Choose a valid status.');persist(schoolSetAccountState(model,options,[d.get('staff')],d.get('active')==='true',d.get('reason')));message('Fictional account status saved.');}
  else {persist(schoolSaveSystemSettings(model,options,{schoolAccent:d.get('schoolAccent'),alerts:Object.fromEntries(Object.keys(ALERT_RULES).map(k=>[k,d.get(k)])),destinations:String(d.get('destinations')||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)}));message('School settings saved.');}render();
 }catch(err){message(err.message,true);showNotice()}
},true);
document.addEventListener('change',e=>{if(e.target.id!=='school-system-staff'||schoolP5Kind()!=='accounts')return;e.stopImmediatePropagation();schoolP5Account=e.target.value;render()},true);
const schoolP5OldWorkspace=renderWorkspace;
renderWorkspace=function(){
 schoolP5OldWorkspace();if(!model){if(!session&&view==='wizard'&&!schoolPersonalPage)window.RollFlowWorkspaceUI.enhanceEditor(app,{kind:'system-imports'});return}if(app.hasAttribute('data-rf-editor')){app.removeAttribute('data-rf-editor');app.classList.remove('rf-system-editor')}
 const stamp=JSON.stringify([session,model.schoolProfile]);if(stamp!==schoolP5Stamp){schoolP5Stamp=stamp;schoolP5States={};schoolP5Account='';if(!session&&view==='audit'&&routeQuery)Object.assign(schoolP5State('audit'),{tab:'activity',query:routeQuery});if(!session&&view==='accounts'&&model.staff.some(p=>p.id===routeQuery)){schoolP5Account=routeQuery;schoolP5State('accounts').tab='workflows'}}
 const kind=schoolP5Kind(),vm=schoolP5VM(kind);if(!vm)return;
 if(kind==='accounts')app.insertAdjacentHTML('beforeend',schoolP5AccountForm());
 else if(kind==='settings'||kind==='audit')app.innerHTML=(app.querySelector('#notice')?.outerHTML||'')+(kind==='settings'?schoolP5Settings():schoolP5Guide(kind));
 else if(['timetable','roles','leadership'].includes(kind))app.insertAdjacentHTML('beforeend',schoolP5Guide(kind));
 schoolServices.enhance(app,vm,schoolP5State(kind));
 if(kind==='settings')schoolMountSupport(app,true);
};

let schoolPeopleReturn=null;
function schoolPeopleOpenService(action,target,ctx){
 const student=['student-movements','student-support','student-attendance'].includes(action),kind=action==='student-attendance'?'attendance':action==='class-attendance'?'attendance':action==='student-movements'?'movements':action==='student-support'?'support':['classroom-records','class-seating'].includes(action)?'classroom':'';
 if(!kind||student&&!ctx.people.some(p=>p.id===target)||!student&&!ctx.classes.some(c=>c.code===target))return false;
 const vm=schoolServiceProjection(model,kind,schoolP3Options());if(!vm||action==='class-seating'&&!vm.seating?.classes.some(c=>c.code===target))return false;
 const page=kind==='classroom'?'classroom-management':kind;
 if(!session){const q=new URLSearchParams({view:page,query:target,tab:action==='class-seating'?'seating':student?kind==='attendance'?'students':kind==='movements'?'history':'referrals':kind==='attendance'?'daily':'records',back:student?'students':'classes',record:target,...(!student?{filters:JSON.stringify(schoolP2Classes)}:{})});if(params.get('embedded')==='1')q.set('embedded','1');if(typeof schoolR4Return!=='undefined'&&schoolR4Return){q.set('fromService',schoolR4Return.page);q.set('serviceState',schoolR4Return.state||'{}')}if(schoolR3Return){q.set('fromTimetable',schoolR3Return.page);q.set('scheduleState',JSON.stringify(schoolR3Return.page==='schedule'?schoolP2Schedule:schoolP2Master))}location.assign('school-sandbox.html?'+q);return true}
 schoolPeopleReturn=schoolP2Page()==='schedule'?null:{stamp:JSON.stringify([session,leaderMode,delegationMode,delegationId]),page:schoolP2Page(),student};
 const st=schoolP3State(kind);st.tab=action==='class-seating'?'seating':student?kind==='attendance'?'students':kind==='movements'?'history':'referrals':kind==='attendance'?'daily':'records';st.query=target;st.date='';st.status='';st.recordFilter=action==='class-seating'?null:{column:student?0:kind==='attendance'?1:2,value:student?ctx.people.find(p=>p.id===target).name+' · '+target:target,label:target,metaKey:student?'studentId':'classCode',metaValue:target};if(action==='class-seating')st.classCode=target;if(kind==='attendance')Object.assign(st,{absenceStudent:student&&vm.absenceRecord?.writable&&vm.attendanceData.students.some(p=>p.id===target)?target:'',absenceSavedRange:null,absenceNotice:''});
 if(delegationMode)schoolP2DelegatedPage=page;else if(leaderMode&&schoolLeadershipAssignment(model,session))leaderPage=page;else staffPage=page;render();return true;
}
const schoolPeopleOldWorkspace=renderWorkspace;
renderWorkspace=function(){schoolPeopleOldWorkspace();const stamp=JSON.stringify([session,leaderMode,delegationMode,delegationId]);if(schoolPeopleReturn?.stamp!==stamp)schoolPeopleReturn=null;if(!session&&schoolP3Kind()&&['students','classes'].includes(params.get('back'))&&routeQuery)app.querySelector('.rf-service-workspace')?.insertAdjacentHTML('afterbegin','<a class="rfsf-button" href="school-sandbox.html?'+esc(new URLSearchParams({view:params.get('back'),query:routeQuery,record:routeQuery,...(params.get('filters')?{filters:params.get('filters')}:{}),...(params.get('embedded')==='1'?{embedded:'1'}:{})}).toString())+'">Back to '+(params.get('back')==='students'?'student':'class')+' profile</a>');if(schoolPeopleReturn&&schoolP3Kind())app.querySelector('.rf-service-workspace')?.insertAdjacentHTML('afterbegin','<button type="button" class="rfsf-button" data-people-return>Back to '+(schoolPeopleReturn.student?'student':'class')+' profile</button>')};
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-people-return]');if(!b||!schoolPeopleReturn)return;e.preventDefault();e.stopImmediatePropagation();const back=schoolPeopleReturn;schoolPeopleReturn=null;if(back.stamp!==JSON.stringify([session,leaderMode,delegationMode,delegationId]))return;if(delegationMode)schoolP2DelegatedPage=back.page;else if(leaderMode&&schoolLeadershipAssignment(model,session))leaderPage=back.page;else staffPage=back.page;render()},true);
// Share indexes/projections during one render; never between events or writes.
function schoolR3Restore(raw,state){try{const x=JSON.parse(raw||'{}');for(const key of ['date','query','year','subject','staff','room','period','code','view','density','scheduleView'])if(typeof x[key]==='string'&&x[key].length<=150&&(key!=='date'||schoolP2.validDate(x[key])))state[key]=x[key];if(typeof x.week==='boolean')state.week=x.week}catch{}}
if(params.get('scheduleState')){schoolR3Restore(params.get('scheduleState'),schoolP2Master);if(params.get('fromTimetable'))schoolR3Return={page:params.get('fromTimetable'),stamp:JSON.stringify([session,leaderMode,delegationMode,delegationId])}}
const schoolR3Render=render;
render=function(){
 schoolR3Render();
 const back=schoolR3Return,stamp=JSON.stringify([session,leaderMode,delegationMode,delegationId]);
 if(!back)return;
 if(back.stamp!==stamp){schoolR3Return=null;return}
 const page=schoolP2Page();
 if(!['classes','staff','classroom-management','attendance'].includes(page))return;
 const heading=back.page==='schedule'&&page==='attendance'?app.querySelector('#roll')?.closest('.panel')?.querySelector('h2'):null;
 if(heading){
  const header=document.createElement('header');
  header.className='rf-attendance-rail-header rf-imported-roll-header';
  header.innerHTML=schoolP2.attendanceBackRail('data-school-r3-return data-school-r3-source="schedule"');
  const copy=document.createElement('div');
  copy.className='rf-attendance-rail-copy';
  const context=heading.nextElementSibling;
  heading.before(header);
  header.append(copy);
  copy.append(heading);
  if(context?.matches('p.muted'))copy.append(context);
  return;
 }
 const dialog=app.querySelector('[data-rfw-dialog]'),target=dialog||app.querySelector('.rf-class-workspace,.rf-staff-finder,.rf-service-workspace');
 target?.insertAdjacentHTML(dialog?'beforeend':'beforebegin','<div class="rfw-return"><button type="button" class="rfsf-button" data-school-r3-return data-school-r3-source="'+esc(back.page)+'">Back to '+(back.page==='classes'?'Class Finder':back.page==='schedule'?'Daily Schedule':'Master Timetable')+'</button></div>');
};
document.addEventListener('click',e=>{
 if(!e.target.closest?.('[data-school-r3-return]'))return;
 e.preventDefault();e.stopImmediatePropagation();
 const back=schoolR3Return,ctx=schoolP2Context();
 if(!back||back.stamp!==JSON.stringify([session,leaderMode,delegationMode,delegationId])||!ctx?.canClasses)return;
 if(!session){schoolP2AdminNavigate('master','');return}
 if(delegationMode)schoolP2DelegatedPage=back.page;
 else if(leaderMode&&schoolLeadershipAssignment(model,session))leaderPage=back.page;
 else {
  staffPage=back.page;
  if(back.page==='schedule'&&back.date){staffDate=back.date;schoolP2Schedule.date=back.date}
 }
 schoolR3Return=null;
 render();
},true);
function schoolR4Restore(raw,st){try{const x=JSON.parse(raw||'{}');for(const k of ['tab','query','date','status','from','to','year','subject','classFilter','student','destination','issuer','owner','priority'])if(typeof x[k]==='string'&&x[k].length<=150&&(!['date','from','to'].includes(k)||!x[k]||schoolServices.validDate(x[k])))st[k]=x[k];if(Number.isInteger(x.threshold)&&x.threshold>=1&&x.threshold<=100)st.threshold=x.threshold}catch{}}
if(params.get('serviceState')){schoolP3Stamp=JSON.stringify([session,schoolP3Options().mode,delegationId,model?.schoolProfile]);const source=params.get('fromService')||view,kind=({'attendance':'attendance','movements':'movements','support':'support','classroom-management':'classroom'})[source];if(kind){schoolR4Restore(params.get('serviceState'),schoolP3State(kind));if(params.get('fromService'))schoolR4Return={page:source,stamp:JSON.stringify([session,leaderMode,delegationMode,delegationId]),state:JSON.stringify(schoolP3State(kind))}}}
const schoolR4Render=render;render=function(){schoolR4Render();if(schoolR4Prepare){const f=app.querySelector('#support'),ctx=schoolP2Context();if(f&&schoolP3Options().mode==='teacher'&&ctx?.people.some(p=>p.id===schoolR4Prepare.studentId)){f.elements.student.value=schoolR4Prepare.studentId;f.elements.kind.value=schoolR4Prepare.kind;f.querySelector('#referral-fields').hidden=false;f.querySelector('[name=priority]')?.closest('label')?.toggleAttribute('hidden',schoolR4Prepare.kind!=='Referral');f.elements.note.value='';schoolR4Prepare=null}}
 if(schoolR4Return&&schoolR4Return.stamp!==JSON.stringify([session,leaderMode,delegationMode,delegationId]))schoolR4Return=null;
 if(schoolR4Return&&['students','classes'].includes(schoolP2Page())){
  const dialog=app.querySelector('[data-rfw-dialog],[data-rfstu-modal]'),returnControl='<div class="rfw-return"><button type="button" class="rfsf-button" data-school-service-return>Back to student service review</button></div>';
  if(dialog)dialog.insertAdjacentHTML('beforeend',returnControl);
  else app.querySelector('.rf-student-finder,.rf-class-workspace')?.insertAdjacentHTML('beforebegin',returnControl);
 }
};
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-school-service-return],[data-school-case-all]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(b.hasAttribute('data-school-case-all')){schoolR4Case='';render();return}const back=schoolR4Return;if(!back||back.stamp!==JSON.stringify([session,leaderMode,delegationMode,delegationId]))return;schoolR4Return=null;if(!session){const q=new URLSearchParams({view:back.page,serviceState:back.state||'{}',theme:dark?'dark':'light'});if(params.get('embedded')==='1')q.set('embedded','1');location.assign('school-sandbox.html?'+q);return}if(delegationMode)schoolP2DelegatedPage=back.page;else if(leaderMode&&schoolLeadershipAssignment(model,session))leaderPage=back.page;else staffPage=back.page;
 const kind=schoolP3Kind();
 if(kind&&back.state)schoolR4Restore(back.state,schoolP3State(kind));
 b.closest('[data-rfstu-modal]')?.close();
 render();
},true);
const schoolRenderReads=window.RollFlowRenderReads.create({context:()=>[model,session,leaderMode,delegationMode,delegationId]});
schoolIndex=schoolRenderReads.memo(schoolIndex);schoolP2Context=schoolRenderReads.memo(schoolP2Context);schoolP3VM=schoolRenderReads.memo(schoolP3VM);schoolP4VM=schoolRenderReads.memo(schoolP4VM);schoolP5VM=schoolRenderReads.memo(schoolP5VM);
function schoolRenderNotificationBadge(){
 const button=app.querySelector('.workspace-nav :is([data-staff-page="alerts"],[data-leader-page="alerts"],[data-school-p2-page="alerts"])');
 if(!button||!model||!session)return;
 const counts=schoolNotificationSummary(model,schoolP3Options());if(!counts)return;
 const badge=document.createElement('span');badge.className='school-update-count';badge.setAttribute('aria-hidden','true');badge.textContent=counts.total;
 button.setAttribute('aria-label','Staff updates: '+counts.total+' unacknowledged items in current responsibility');
 button.append(' ',badge);
}
document.addEventListener('click',e=>{if(!e.target.closest?.('[data-school-day-updates]'))return;e.preventDefault();e.stopImmediatePropagation();try{checkCurrent();if(!session&&view==='rehearsal')fail('Sign in to review your alerts.');const counts=schoolNotificationSummary(model,schoolP3Options());if(!counts)fail('The current responsibility is unavailable.');schoolPersonalPage='';schoolP4States.alerts={...schoolServices.state(),tab:'all'};if(!session){schoolP2AdminNavigate('alerts','');return}if(delegationMode)schoolP2DelegatedPage='alerts';else if(leaderMode&&schoolLeadershipAssignment(model,session))leaderPage='alerts';else staffPage='alerts';render();const heading=app.querySelector('.rf-service-heading h2')||app.querySelector('h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}}catch(err){message(err.message,true);showNotice()}},true);
const schoolPageTitles={
 accounts:'Account Management',alerts:'Staff updates',attendance:'Attendance Overview',audit:'Audit & Activity',
 'class-creator':'Class Creator',classes:'Class Finder','classroom-management':'Classroom Management',dashboard:'Dashboard',leadership:'Leadership Management',
 management:'Delegated Management',master:'Master Timetable',movements:'↔ Student Movements',overview:'Dashboard',
 permissions:'Roles & Permissions',rehearsal:'Staff Rehearsal',reports:'Reports & Analytics',roles:'Roles & Permissions',
 schedule:'Daily Schedule',security:'Audit & Activity',settings:'Settings',staff:'Staff Management',
 'student-actions':'Student Support',students:'Student Management',support:'Student Support',
 timetable:'Timetable Management',wizard:'School Setup Wizard',workforce:'Relief & Workforce'
};
function schoolRenderPageHeading(){
 if(document.body.classList.contains('embedded')||app.querySelector(':scope > .rf-workspace-heading'))return;
 const identityHeading=app.querySelector('.workspace-heading > div > h1');
 const firstHeading=app.querySelector('h1');
 const route=schoolP2Page();
 const title=repeatImport&&route==='wizard'?'School report import':schoolPersonalPage||app.querySelector('#change')?firstHeading?.textContent.trim():
  session&&route==='overview'?identityHeading?.textContent.trim()||schoolPageTitles.overview:
  schoolPageTitles[route]||firstHeading?.textContent.trim()||schoolPageTitles.management;
 if(!title)return;
 const schoolName=model?.schoolProfile?.name||profile.name;
 const identity=identityHeading?.parentElement.querySelector('p')?.textContent.trim();
 const context=identity||schoolName;
 if(identityHeading){
  const group=identityHeading.parentElement.parentElement;
  identityHeading.parentElement.remove();
  if(!group.children.length&&!group.parentElement.querySelector('.workspace-nav'))group.parentElement.remove();
 }
 const match=value=>value.replace(/^↔\s*/,'').trim().toLowerCase();
 const duplicate=[...app.querySelectorAll('h1,h2')].find(heading=>!heading.closest('dialog,[hidden]')&&match(heading.textContent)===match(title));
 if(duplicate){
  const panel=duplicate.parentElement;
  if(panel.matches('.panel')&&panel.children.length===1)panel.remove();
  else duplicate.remove();
 }
 app.insertAdjacentHTML('afterbegin',window.RollFlowWorkspaceUI.pageHeading({title,context}));
}
function schoolActivityScheduleRows(){
 const index=schoolIndex(model);
 return schoolServiceArray(model,'activitySessions').filter(r=>r.teachers.includes(session)&&(r.receipt||schoolConfig.teachingDay(index.rollPlan(r.date),r.date))).map(r=>({
  id:r.id,date:r.date,start:r.start,end:r.end,name:r.title,code:'',period:'Activity session',subject:'',room:r.room,
  staffId:session,status:r.receipt?'Submitted':'Pending',activity:r
 }));
}
function schoolMountActivityCreator(){
 if(!session||schoolP3Options().mode!=='leadership'||schoolP2Page()!=='class-creator'||schoolPersonalPage)return;
 const access=schoolActivityAccess(model,session);
 if(!access)return;
 const host=app.querySelector('[data-activity-creator]');
 schoolP2.activity.mount(host,access,input=>{
  checkCurrent();
  if(access.actor!==session||schoolP3Options().mode!=='leadership'||schoolP2Page()!=='class-creator')fail('Class Creator is no longer available.');
  persist(schoolCreateActivity(model,session,input,crypto.randomUUID()));
  message(input.teachers.length?'Activity added to the assigned teachers’ schedules.':'Activity saved. Needs a teacher.');
  render();
 },{rows:schoolServiceArray(model,'activitySessions'),assign:(id,teachers)=>{
  checkCurrent();
  if(access.actor!==session||schoolP3Options().mode!=='leadership'||schoolP2Page()!=='class-creator')fail('Class Creator is no longer available.');
  persist(schoolAssignActivity(model,session,id,teachers));
  message('Activity teachers updated.');
  render();
 }});
}
function schoolDailyRollOptions(date){
 if(date>schoolToday())return '';
 const index=schoolIndex(model),regular=(index.byDate.get(date)||[]).filter(l=>{
  const roll=index.attendanceFor(l);return roll&&(roll.kind==='legacy'||schoolLessonOwner(model,l,index)===session);
 }).map(l=>({value:JSON.stringify(['class',l.key]),label:l.code+' · '+schoolRollLabel(index,l)+' · '+schoolActivityName(index.staff.get(l.staff),l.staff)}));
 const activities=schoolServiceArray(model,'activitySessions').filter(r=>r.date===date&&(r.receipt||schoolConfig.teachingDay(index.rollPlan(date),date))).map(r=>({value:JSON.stringify(['activity',r.id]),label:r.title+' · Activity session'}));
 return schoolP2.dailyRollPicker([...regular,...activities]);
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-open-activity],[data-open-daily-roll]');
 if(!b||!session||schoolP2Page()!=='schedule'||schoolP3Options().mode!=='teacher'||schoolPersonalPage)return;
 const actor=session,index=schoolIndex(model);
 let id=b.dataset.openActivity;
 if(b.hasAttribute('data-open-daily-roll')){
  const value=b.closest('details').querySelector('[data-daily-roll-picker]').value;if(!value)return;
  const [kind,key]=JSON.parse(value);
  if(kind==='class'){schoolP2Navigate('roll',key);return}
  id=key;
 }
 const row=schoolServiceArray(model,'activitySessions').find(r=>r.id===id),host=app.querySelector('[data-imported-daily-schedule]');
 if(!row||!host)return;
 schoolP2.activity.open(host,{row,today:schoolToday(),studentName:id=>schoolActivityName(index.students.get(id),id),staffName:id=>schoolActivityName(index.staff.get(id),id),
  save:marks=>{
   checkCurrent();
   if(actor!==session||schoolP2Page()!=='schedule'||schoolP3Options().mode!=='teacher'||schoolPersonalPage)fail('This teaching responsibility is no longer available.');
   persist(schoolSubmitActivity(model,actor,id,marks,new Date(),{dailyCoverage:true}));
  },
  returned:()=>{if(actor!==session||schoolP2Page()!=='schedule'||schoolP3Options().mode!=='teacher')return false;render();return true}
 });
},true);
function schoolCombinedActions(){
 const buttons=new Map();
 for(const rows of schoolCombinedGroups(model,session).values())buttons.set(rows[0].key,'<button type="button" class="rf-ui-button rf-combined-action" data-open-combined="'+esc(rows[0].key)+'">Mark together</button>');
 return lesson=>buttons.get(lesson.id)||'';
}
document.addEventListener('click',e=>{
 const button=e.target.closest?.('[data-open-combined]');
 if(!button||!session||schoolP2Page()!=='schedule'||schoolP3Options().mode!=='teacher'||schoolPersonalPage)return;
 const actor=session,index=schoolIndex(model),anchor=button.dataset.openCombined,l=index.lessons.get(anchor),group=l&&schoolCombinedGroups(model,actor,schoolToday(),index).get(schoolCombinedKey(l));
 if(!group)return;
 schoolP2.combinedRoll.open(app,{lessons:schoolCombinedRoster(model,actor,group,index),context:l.date+' · '+l.period,notes:schoolP2.activity.notes(schoolServiceArray(model,'activitySessions'),l),
  save:marks=>{
   checkCurrent();
   if(actor!==session||schoolP2Page()!=='schedule'||schoolP3Options().mode!=='teacher'||schoolPersonalPage)fail('This teaching responsibility is no longer available.');
   persist(schoolSaveCombined(model,actor,anchor,group.map(x=>x.key),marks));
  },
  returned:()=>{if(actor!==session||schoolP2Page()!=='schedule'||schoolP3Options().mode!=='teacher')return false;render();return true}
 });
 if(app.querySelector('.rf-combined-roll'))app.querySelector('.rf-combined-roll').dataset.activityLesson=anchor;
},true);
function schoolRefreshActivityOnly(){
 if(!session||!model||schoolP3Options().mode!=='teacher'||schoolPersonalPage)return false;
 const raw=localStorage.getItem(KEY),next=decodeSchool(raw);
 if(!next||JSON.stringify(next.activitySessions)===JSON.stringify(model.activitySessions))return false;
 const sameData=({activitySessions,systemActivity,systemSequence,...rest})=>JSON.stringify(rest);
 if(sameData(model)!==sameData(next))return false;
 model=next;storedRaw=raw;
 const combined=app.querySelector('.rf-combined-roll'),roll=app.querySelector('#roll'),lesson=schoolIndex(model).lessons.get(combined?.dataset.activityLesson||lessonKey);
 if(combined||roll&&schoolP2Page()==='attendance'){
  if(lesson)schoolP2.activity.refreshBadges(combined||roll,schoolP2.activity.notes(schoolServiceArray(model,'activitySessions'),lesson));
 }else if(!app.querySelector('[data-activity-roll]'))render();
 return true;
}
const schoolUncachedRender=render;render=function(){return schoolRenderReads.run(()=>{
 schoolBrand.applySchoolAccent(document.documentElement,model?.schoolAccent);
 const result=schoolUncachedRender();
 schoolRenderPageHeading();
 schoolRenderNotificationBadge();
 schoolMountActivityCreator();
 return result;
})};
window.RollFlowWorkspaceUI.connectNavigationFocus(window,'.workspace-nav button,[data-act=teacher-mode],[data-act=leader-mode],[data-act=enter-delegated],[data-act=exit-delegated]');
render();
})();
