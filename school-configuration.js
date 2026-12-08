/* Attendance expectations for the fictional, imported school. Timetable keys stay unchanged. */
(function (root) {
 'use strict';

 const types=Object.freeze({
  primary:{label:'Primary school',groups:['primary'],name:'Wattle Creek State School',years:[1,5]},
  secondary:{label:'Secondary school',groups:['secondary'],name:'Paperbark Ridge State High School',years:[7,10]},
  combined:{label:'P–12 school',groups:['primary','secondary'],name:'Banksia Crossing State College',years:[4,8]},
  special:{label:'Special school',groups:['primary'],name:'Ironbark Grove Special School',years:[3,9]},
  distance:{label:'School of distance education',groups:['distance'],name:'Silver Finch School of Distance Education',years:[5,9]}
 });
 const groups=Object.freeze({
  primary:{label:'Morning and afternoon',required:{morning:'Morning roll',afternoon:'Afternoon roll'}},
  secondary:{label:'Start of day and every lesson',required:{start:'Start-of-day roll'}},
  distance:{label:'Local participation and evidence',required:{verification:'Evidence verification'}}
 });
 const exceptionTypes=Object.freeze({'public holiday':'Public holiday','pupil-free day':'Pupil-free day','school closure':'School closure','other non-school day':'Other non-school day'});
 const week=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
 const weekdays=week.slice(1,6);
 const validTime=value=>typeof value==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
 const validDate=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
 const text=(value,limit)=>typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=limit&&!/[\u0000-\u001f\u007f]/.test(value);
 const weekday=date=>week[new Date(date+'T00:00:00Z').getUTCDay()];
 const typeOf=value=>Object.hasOwn(types,value)?value:'';
 function groupOf(type,year){
  return type==='combined'?(year<=6?'primary':'secondary'):types[type].groups[0];
 }
 function teachingDay(plan,date){
  return !plan||plan.days.includes(weekday(date))&&!plan.exceptions.some(item=>item.date===date);
 }
 function planFor(history,date){
  if(!history)return null;
  for(let i=history.length-1;i>=0;i--)if(history[i].startsOn<=date)return history[i];
  return null;
 }
 function periodChoices(model,type){
  const classes=new Map(model.classes.map(c=>[c.code,c]));
  const choices=Object.fromEntries(types[type].groups.map(group=>[group,new Set()]));
  for(const lesson of model.lessons)choices[groupOf(type,classes.get(lesson.code).year)].add(lesson.period);
  return Object.fromEntries(Object.entries(choices).map(([group,periods])=>[group,[...periods].sort((a,b)=>a.localeCompare(b,'en-AU',{numeric:true}))]));
 }
 const preferred={morning:/^(AM|MORNING(?: ROLL)?)$/i,afternoon:/^(PM|AFTERNOON(?: ROLL)?)$/i,start:/^(FORM|HOME ?GROUP|START OF DAY|AM)$/i,verification:/^(LIVE|EVIDENCE|CHECK[- ]?IN)$/i};
 function defaults(model,type,prior){
  const choices=periodChoices(model,type);
  const mappings=Object.fromEntries(types[type].groups.map(group=>[group,!choices[group].length?null:prior?.type===type&&prior.mappings[group]?structuredClone(prior.mappings[group]):{
   ...Object.fromEntries(Object.keys(groups[group].required).map(kind=>[kind,choices[group].find(period=>preferred[kind].test(period))||''])),
   additional:group==='distance'?choices[group].filter(period=>/^WORK$/i.test(period)):[]
  }]));
  if(prior?.type===type)return {...structuredClone(prior),mappings};
  const starts=model.lessons.map(lesson=>lesson.start).sort();
  const finishes=model.lessons.map(lesson=>lesson.end).sort();
  return {type,startsOn:model.lessons[0]?.date||'',start:starts[0]||'08:45',finish:finishes.at(-1)||'15:00',
   days:[...weekdays],deadline:10,term:type==='distance'?'Learning group':'Roll class',
   evidence:type==='distance'?'Verify each student against the school’s local participation and assigned-work expectations.':'',
   exceptions:[],arrangements:[],mappings};
 }
 const arrangementsByPlan=new WeakMap();
 function studentExpected(plan,lesson,student){
  if(!plan?.arrangements?.length)return true;
  if(!arrangementsByPlan.has(plan)){
   const byStudent=new Map();
   for(const entry of plan.arrangements){
    if(!byStudent.has(entry.student))byStudent.set(entry.student,[]);
    byStudent.get(entry.student).push(entry);
   }
   arrangementsByPlan.set(plan,byStudent);
  }
  return !arrangementsByPlan.get(plan).get(student)?.some(entry=>entry.from<=lesson.date&&entry.to>=lesson.date&&entry.periods.includes(lesson.period));
 }
 function descriptor(plan,lesson,year){
  if(!plan)return {kind:'legacy'};
  if(!teachingDay(plan,lesson.date))return null;
  const group=groupOf(plan.type,year),mapping=plan.mappings[group];
  if(!mapping)return null;
  const required=Object.keys(groups[group].required).find(kind=>mapping[kind]===lesson.period);
  if(required)return {kind:required,label:groups[group].required[required],minutes:plan.deadline,...(required==='verification'?{evidence:plan.evidence}:{})};
  if(group==='secondary')return {kind:'lesson',label:'Lesson roll',minutes:plan.deadline};
  if(mapping.additional.includes(lesson.period))return group==='distance'
   ?{kind:'verification',label:'Evidence verification',minutes:plan.deadline,evidence:plan.evidence}
   :{kind:'additional',label:'Additional roll',minutes:plan.deadline};
  return null;
 }
 function validatePlan(plan){
  if(!plan||!typeOf(plan.type)||!validDate(plan.startsOn)||!validTime(plan.start)||!validTime(plan.finish)||plan.start>=plan.finish||
   !Array.isArray(plan.days)||!plan.days.length||new Set(plan.days).size!==plan.days.length||plan.days.some(day=>!week.includes(day))||
   !Number.isInteger(plan.deadline)||plan.deadline<0||plan.deadline>120||!text(plan.term,40)||
   (plan.type==='distance'?!text(plan.evidence,400):plan.evidence!=='')||!Array.isArray(plan.exceptions)||plan.exceptions.length>366||
   plan.exceptions.some(entry=>!entry||!validDate(entry.date)||!Object.hasOwn(exceptionTypes,entry.kind))||
   new Set(plan.exceptions.map(entry=>entry.date)).size!==plan.exceptions.length||
   !plan.mappings||typeof plan.mappings!=='object'||Object.keys(plan.mappings).length!==types[plan.type].groups.length)throw Error('Invalid school configuration. Check the school day, calendar and attendance settings.');
  if(plan.arrangements!==undefined&&(!Array.isArray(plan.arrangements)||plan.arrangements.length>250||
   plan.arrangements.some(item=>!item||!text(item.student,40)||!validDate(item.from)||!validDate(item.to)||item.from>item.to||
    !text(item.reference,120)||!Array.isArray(item.periods)||!item.periods.length||new Set(item.periods).size!==item.periods.length||
    item.periods.some(period=>!text(period,250)))))throw Error('Check the student ID, dates, periods and approval reference for each individual arrangement.');
  for(const group of types[plan.type].groups){
   const map=plan.mappings[group],keys=Object.keys(groups[group].required);
   if(map===null&&plan.type==='combined')continue;
   if(!map||typeof map!=='object'||Object.keys(map).length!==keys.length+1||!Array.isArray(map.additional)||
    (group==='secondary'&&map.additional.length))throw Error('Invalid attendance period mapping.');
   const periods=[...keys.map(key=>map[key]),...map.additional];
   if(periods.some(period=>!text(period,250))||new Set(periods).size!==periods.length)throw Error('Select a distinct imported period for each attendance session.');
  }
  return plan;
 }
 function validateHistory(history,year){
  if(history===undefined)return;
  if(!Array.isArray(history)||!history.length||history.length>366)throw Error('Invalid saved school configuration history.');
  for(let i=0;i<history.length;i++){
   const plan=validatePlan(history[i]);
   if(Number(plan.startsOn.slice(0,4))!==year||plan.arrangements?.some(item=>[item.from,item.to].some(date=>Number(date.slice(0,4))!==year))||i&&history[i-1].startsOn>=plan.startsOn)throw Error('Invalid school configuration effective dates.');
  }
 }
 function validateSchedule(plan,model,before){
  validatePlan(plan);
  const choices=periodChoices(model,plan.type);
  for(const [group,map] of Object.entries(plan.mappings)){
   if(!choices[group].length&&plan.type==='combined'&&map===null)continue;
   if(!map)throw Error('Map the imported attendance periods for '+groups[group].label.toLowerCase()+'.');
   const expected=[...Object.keys(groups[group].required).map(kind=>map[kind]),...map.additional];
   if(expected.some(period=>!choices[group].includes(period)))throw Error('Choose attendance sessions from the imported timetable for '+groups[group].label.toLowerCase()+'.');
  }
  const mismatched=plan.type==='primary'?model.students.some(s=>s.year>6):plan.type==='secondary'?model.students.some(s=>s.year<7):false;
  if(mismatched)throw Error('The imported year levels do not match the selected school type. Review the reports or choose the appropriate school type.');
  const students=new Map(model.students.map(s=>[s.id,s])), classes=new Map(model.classes.map(c=>[c.code,c])),rosters=new Map();
  for(const {id,code} of model.memberships){
   if(!rosters.has(code))rosters.set(code,[]);
   rosters.get(code).push(students.get(id));
  }
  const coverage=new Map();
  const arranged=new Map();
  for(const item of plan.arrangements||[]){
   if(!students.has(item.student))throw Error('An individual arrangement refers to a student outside the imported school.');
   if(!arranged.has(item.student))arranged.set(item.student,new Set());
  }
  for(const lesson of model.lessons){
   const inSchedule=lesson.date>=plan.startsOn&&(!before||lesson.date<before)&&teachingDay(plan,lesson.date);
   if(!inSchedule&&!arranged.size)continue;
   const group=groupOf(plan.type,classes.get(lesson.code).year),roll=descriptor(plan,lesson,classes.get(lesson.code).year);
   if(inSchedule&&roll&&(lesson.start<plan.start||lesson.end>plan.finish))throw Error('Attendance sessions must fall within operating hours. Check '+lesson.period+' on '+lesson.date+'.');
   for(const student of rosters.get(lesson.code)||[]){
    if(roll&&arranged.has(student.id))arranged.get(student.id).add(lesson.period);
    if(!inSchedule||group==='distance')continue;
    if(group!==groupOf(plan.type,student.year))throw Error('Class '+lesson.code+' mixes the primary and secondary attendance groups. Map the cohorts to separate class rows in the reports.');
    const key=lesson.date+'|'+student.id;
    if(!coverage.has(key))coverage.set(key,{date:lesson.date,group,kinds:new Map()});
    const {kinds}=coverage.get(key);
    if(roll&&Object.hasOwn(groups[group].required,roll.kind)){
     if(kinds.has(roll.kind))throw Error('More than one '+roll.label.toLowerCase()+' is assigned to a student on '+lesson.date+'. Review the timetable mapping.');
     kinds.set(roll.kind,lesson.start);
    }
   }
  }
  for(const item of plan.arrangements||[]){
   if(item.to<plan.startsOn||before&&item.from>=before)continue;
   if(item.periods.some(period=>!arranged.get(item.student).has(period)))throw Error('Each individual arrangement period needs a roll allocation for that student in the effective timetable.');
  }
  for(const {date,group,kinds} of coverage.values()){
   for(const [kind,label] of Object.entries(groups[group].required))if(!kinds.has(kind))
    throw Error('A scheduled student is missing a '+label.toLowerCase()+' on '+date+'. Map the required period or update the fictional timetable and memberships.');
   if(group==='primary'&&kinds.get('morning')>=kinds.get('afternoon'))throw Error('The morning roll must precede the afternoon roll on '+date+'.');
  }
  return plan;
 }
 function example(type,dates,header){
  const school=types[type];
  const students=['Student Name,EQ ID,Roll Class,Year'], memberships=['EQID,Class_Name'], timetable=[header];
  for(const [i,year] of school.years.entries()){
   const group=groupOf(type,year),roll='DEMO-'+year+'A',staff='DEMO-T00'+(i+1);
   const slots=group==='primary'?
    [['AM','Morning class roll','08:45','08:55','AM'],['P1','Literacy','09:00','10:15','LIT'],['PM','Afternoon class roll','13:15','13:25','PM']]:
    group==='secondary'?
    [['FORM','Form class','08:45','08:55','FORM'],['P1','English','09:00','10:15','ENG'],['P2','Mathematics','10:30','11:45','MAT'],['P3','Science','13:20','14:35','SCI']]:
    [['LIVE','Scheduled online participation','09:00','09:50','LIVE'],['STUDY','Independent study','10:15','11:15','STUDY'],['WORK','Assigned work verification','14:00','14:45','WORK']];
   const roster=['Ari','Casey','Jordan','Taylor'].slice(i*2,i*2+2).map((name,j)=>{
    const id='DEMO-S00'+(i*2+j+1);students.push('"Example, Fictional '+name+'",'+id+','+roll+','+year);return id;
   });
   for(const [period,subject,start,end,suffix] of slots){
    const code=roll+'-'+suffix;
    for(const id of roster)memberships.push(id+','+code);
    for(const {day,date} of dates)timetable.push([code,subject,year,day,date,period,start,end,staff,'','DEMO-T'+(i+1),'Example',i?'Fictional Morgan':'Fictional Quinn','DEMO-R'+(i+1),'Demo room '+(i+1)].join(','));
   }
  }
  return {students:students.join('\n'),timetable:timetable.join('\n'),memberships:memberships.join('\n')};
 }
 const api=Object.freeze({types,groups,exceptionTypes,week,validDate,typeOf,groupOf,teachingDay,planFor,periodChoices,defaults,studentExpected,descriptor,validateHistory,validateSchedule,example});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.RollFlowSchoolConfiguration=api;
})(typeof window==='undefined'?globalThis:window);
