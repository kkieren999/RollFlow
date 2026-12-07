const fs=require('node:fs'),path=require('node:path');const source=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const cut=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const logic=cut('function rfRollPeriod(','function rfAttendanceSources(')+cut('function rfTeachingMode(','function rfuGrants(')+cut('function rfTeachingRollStore(','function rfTeachingOpenRoll(');
const fixture=String.raw`
const RFU_IDENTITIES=[{id:'teacher',role:'teacher'},{id:'hod',role:'hod'},{id:'aide',role:'aide'},{id:'learning',role:'learning'},{id:'relief',role:'relief'},{id:'admin',role:'system'}],previewStaff=RFU_IDENTITIES.map(x=>({username:x.id,role:x.role==='teacher'?'Teacher':'Other',active:true})),rfuIdentity=id=>RFU_IDENTITIES.find(x=>x.id===id),cfg={};
const rfuConfig=id=>({roles:[rfuIdentity(id)?.role].filter(Boolean),disabled:[],expires:'',...cfg[id]}),brisbaneToday=()=> '2026-11-26';let rfuActor='hod',demoRole='teacher';
const planning={classes:[{code:'M8',year:8,active:true},{code:'E9',year:9,active:true},{code:'X10',year:10,active:true}],slots:[{classCode:'M8',teacher:'hod',day:4,period:'1',active:true},{classCode:'E9',teacher:'teacher',day:4,period:'2',active:true},{classCode:'X10',teacher:'hod',day:4,period:'3',active:true}],enrolments:[{classCode:'M8',studentId:'s1',start:'2026-01-01'},{classCode:'M8',studentId:'s2',start:'2026-01-01'},{classCode:'M8',studentId:'s3',start:'2026-01-01'},{classCode:'E9',studentId:'s1',start:'2026-01-01'}]};
const previewStudents=[{id:'s1',first:'A',last:'B',status:'active'},{id:'s2',first:'C',last:'D',status:'active'},{id:'s3',status:'inactive'}],planDays=['Monday','Tuesday','Wednesday','Thursday','Friday'],weekdayFor=()=> 'Thursday',osDateValid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d),alexSchoolStatus=d=>d==='2026-11-25'?'Closed':'',sarahSchoolStatus=alexSchoolStatus,SARAH_2026_YEAR10_FINISH='2026-11-27',rfRoomPeriod=p=>String(p??'');
const rows=[{owner:'relief',date:'2026-11-26',module:'relief',status:'Allocated',classCode:'E9',period:'2'},{owner:'hod',date:'2026-11-26',module:'supervision',kind:'class-supervision',status:'Allocated',classCode:'E9',period:'2'}],rfuRecords=()=>rows;
const rfPeriodReady=true,data={},state={date:'2026-11-26',marks:{},submitted:{}},rfuRead=(k,d)=>data[k]||d,rfuWrite=(k,v)=>{data[k]=v;return true},rfuStaffName=id=>id,rfuAudit=()=>{};
`;
const cases=String.raw`
const checks=[],check=(n,v)=>{if(!v)throw Error(n);checks.push(n)};
check('Existing teacher defaults to regular and relief',rfTeachingMode('teacher')==='both');
check('Learning support defaults to regular',rfTeachingMode('learning')==='regular');
check('Relief defaults to relief only',rfTeachingMode('relief')==='relief');
check('Aide and leadership do not automatically teach',rfTeachingMode('aide')==='none'&&rfTeachingMode('hod')==='none');
cfg.hod={teachingMode:'both'};check('Admin has no teaching by default',rfTeachingMode('admin')==='none');
cfg.admin={teachingMode:'both'};check('Admin can be delegated regular and relief',rfTeachingCan('admin')&&rfTeachingCan('admin','relief')&&rfTeachingDirectory().includes('admin'));
cfg.aide={roles:[],teachingMode:'regular'};check('Teaching permission needs no role template',rfTeachingCan('aide'));delete cfg.aide;
cfg.hod={roles:['teacher'],teachingMode:'none'};check('Role cannot override explicit denial',!rfTeachingCan('hod'));cfg.hod={teachingMode:'both'};
check('Leadership may be delegated both',rfTeachingCan('hod')&&rfTeachingCan('hod','relief'));
check('Regular teaching directory includes delegated leader',rfTeachingDirectory().includes('hod')&&!rfTeachingDirectory().includes('relief')&&!rfTeachingDirectory().includes('aide'));
check('Actual own slots plus allocated cover',rfTeachingSlots('hod','2026-11-26').map(x=>x.classCode).join(',')==='M8,X10,E9');
check('Relief only has assigned cover',rfTeachingSlots('relief','2026-11-26').map(x=>x.classCode).join(',')==='E9');
check('Non teaching aide has no teaching slots',rfTeachingSlots('aide','2026-11-26').length===0);
check('School closure suppresses teaching',rfTeachingSlots('hod','2026-11-25').length===0);
check('Expired delegation blocked',(cfg.hod.expires='2026-11-25',rfTeachingMode('hod')==='none'));delete cfg.hod.expires;
check('Attendance restriction blocks roll',(cfg.hod.disabled=['attendance'],!rfTeachingCanRoll('hod','M8','2026-11-26','1')));delete cfg.hod.disabled;
check('Wrong class or period cannot submit',!rfTeachingCanRoll('hod','M8','2026-11-26','2')&&!rfTeachingCanRoll('aide','M8','2026-11-26','1'));
check('Future date cannot submit',!rfTeachingCanRoll('hod','M8','2026-11-27','1'));
const day='2026-11-26',relief=rows[0],supervision=rows[1];
check('Conflicting allocations cannot authorise either cover teacher or the regular teacher',
 !['teacher','relief','hod'].some(id=>rfTeachingCanRoll(id,'E9',day,'2')));
supervision.status='Cancelled';
check('The allocated relief teacher takes over the roll',rfTeachingCanRoll('relief','E9',day,'2')&&!rfTeachingCanRoll('teacher','E9',day,'2'));
rfuActor='teacher';
check('Daily Schedule and the legacy roll entry point also block the regular teacher',
 !rfTeachingLegacyCanRoll('E9',day,'2')&&!rfLegacyOpenPeriod('E9','2')&&!rfLegacyOpenPeriod('E9'));
check('A stale regular teacher form cannot submit after cover is allocated',
 !!rfTeachingSaveRoll('teacher','E9',day,'2',{s1:'P'},true));
relief.status='Cancelled';supervision.status='Allocated';
check('A class supervision allocation transfers the roll',rfTeachingCanRoll('hod','E9',day,'2')&&!rfTeachingCanRoll('teacher','E9',day,'2'));
supervision.status='Cancelled';
check('Cancelling cover restores the regular teacher on an unsubmitted lesson',
 rfTeachingCanRoll('teacher','E9',day,'2')&&!rfTeachingCanRoll('hod','E9',day,'2'));
relief.status='Allocated';relief.period='invalid';
check('An invalid explicit cover period does not replace the regular teacher',rfTeachingCanRoll('teacher','E9',day,'2')&&!rfTeachingCanRoll('relief','E9',day,'2'));
relief.period='';relief.detail='Teaching cover · Period 2';
check('Existing relief records can identify the period in their detail',rfTeachingCanRoll('relief','E9',day,'2'));
relief.detail='';
check('A periodless allocation resolves when the class has exactly one lesson that date',
 rfTeachingCanRoll('relief','E9',day,'2')&&!rfTeachingCanRoll('teacher','E9',day,'2'));
planning.slots.push({classCode:'E9',teacher:'teacher',day:4,period:'4',active:true});
check('A periodless allocation cannot take over either of two lessons',
 rfTeachingCanRoll('teacher','E9',day,'2')&&rfTeachingCanRoll('teacher','E9',day,'4')&&!rfTeachingCanRoll('relief','E9',day,'2'));
relief.period='2';
check('An explicit cover period leaves the other lesson with the regular teacher',
 rfTeachingCanRoll('relief','E9',day,'2')&&!rfTeachingCanRoll('teacher','E9',day,'2')&&rfTeachingCanRoll('teacher','E9',day,'4'));
check('The cover teacher can certify and submit the allocated roll',rfTeachingSaveRoll('relief','E9',day,'2',{s1:'P'},true)==='');
relief.status='Cancelled';
check('Cancelling cover after submission leaves the receipt with the original marker',
 rfTeachingCanRoll('relief','E9',day,'2')&&!rfTeachingCanRoll('teacher','E9',day,'2')&&rfTeachingReceipt(day,'E9','2').receipt.actor==='relief');
check('The original marker cannot submit a second roll',!!rfTeachingSaveRoll('relief','E9',day,'2',{s1:'A'},true));
rfuActor='hod';
check('Roster excludes inactive students',rfTeachingRoster('M8','2026-11-26').length===2);
check('Partial and uncertified rolls rejected',!!rfTeachingSaveRoll('hod','M8','2026-11-26','1',{s1:'P'},true)&&!!rfTeachingSaveRoll('hod','M8','2026-11-26','1',{s1:'P',s2:'A'},false));
check('Valid complete roll saved',rfTeachingSaveRoll('hod','M8','2026-11-26','1',{s1:'P',s2:'A'},true)==='');
check('Receipt records actual actor',rfTeachingReceipt('2026-11-26','M8','1').receipt.actor==='hod');
check('Duplicate submission rejected',!!rfTeachingSaveRoll('hod','M8','2026-11-26','1',{s1:'L',s2:'A'},true));
check('Revoked delegation prevents teaching', (cfg.hod.teachingMode='none',rfTeachingSlots('hod','2026-11-26').length===0));
return checks;
`;
for(const name of new Function(fixture+logic+cases)())console.log('PASS '+name);
