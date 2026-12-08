/* Shared service review UI. Adapters supply authorised rows and keep every
   operational mutation behind their existing context and record checks. */
(function(root){
'use strict';
const UI=typeof module!=='undefined'&&module.exports?require('./workspace-ui.js'):root.RollFlowWorkspaceUI,esc=UI.escape;
const transferUI=typeof module!=='undefined'&&module.exports?require('./attendance-transfer.js'):root.RollFlowAttendanceTransfer;
const labels={attendance:'Attendance',movements:'Student Movements',classroom:'Classroom Management',support:'Student Support'};
const state=()=>({tab:'overview',query:'',date:'',status:'',limit:100,classCode:'',seatOrder:[],columns:5,seatSelected:'',seatStamp:'',from:'',to:'',year:'',subject:'',classFilter:'',student:'',destination:'',issuer:'',owner:'',priority:'',category:'',threshold:90});
const norm=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
const filterKeys=['year','subject','classFilter','student','destination','issuer','owner','priority','category','role','actor','eventAction','recordType'];
const metaKey={classFilter:'classCode',student:'studentId',issuer:'staffId',owner:'ownerId'};
const shiftDay=(day,n)=>new Date(Date.parse(day+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
function reportPeriod(vm,s){
 const end=validDate(s.to)?s.to:vm.today, start=validDate(s.from)?s.from:shiftDay(end,-29);
 const days=Math.round((Date.parse(end)-Date.parse(start))/86400000)+1;
 return {start,end,previousEnd:shiftDay(start,-1),previousStart:shiftDay(start,-Math.max(1,days)),valid:days>0};
}
function reportReview(vm,s){
 if(!vm.reportData||vm.reviewResolved)return vm;
 const p=reportPeriod(vm,s),data=vm.reportData,views={},local=(id,date,cells,actions=[],meta={})=>({id,date,status:'Recorded',cells,search:cells,actions,meta,reviewResolved:true});
 const view=(label,headers,rows,actions=false)=>({label,headers,rows,actions,download:true,downloadLabel:'Download filtered report CSV',filename:'rollflow-scoped-report.csv'});
 const action=(dimension,value)=>({id:'report-drill',target:JSON.stringify([dimension,value]),label:'View underlying records'});
 const selection={...s,date:'',status:'',query:'',recordFilter:null,from:p.start,to:p.end};
 let current,prior,rate='Not recorded',priorRate='Not recorded';
 if(data.attendance){
  const base={kind:'attendance',attendanceData:data.attendance,views:{}},review=st=>attendanceReview(base,st);
  current=review(selection);prior=review({...selection,from:p.previousStart,to:p.previousEnd});
  rate=current.metrics[0][1];priorRate=prior.metrics[0][1];
  for(const [id,label,dimension]of [['classes','Class attendance','classFilter'],['students','Student attendance','student'],['trends','Attendance trends','day']]){
   const v=current.views[id];views[id==='classes'?'attendance':id]=view(label,v.headers,v.rows.map(r=>({...r,actions:[action(dimension,r.id)]})),true);
  }
  views.rolls=view('Underlying rolls',current.views.daily.headers,current.views.daily.rows.map(r=>({...r,actions:[]})));
 }
 const events=(data.events||[]).filter(r=>!s.year||r.meta?.year===s.year).filter(r=>!s.subject||r.meta?.subject===s.subject).filter(r=>!s.classFilter||r.meta?.classCode===s.classFilter).filter(r=>!s.student||r.meta?.studentId===s.student);
 const eventRange=(start,end)=>events.filter(r=>validDate(r.date)&&r.date>=start&&r.date<=end);
 const selected=p.valid?eventRange(p.start,p.end):[],previous=p.valid?eventRange(p.previousStart,p.previousEnd):[];
 const areas=[...new Set(events.map(r=>r.area))];
 for(const area of areas){
  const rows=selected.filter(r=>r.area===area),groups=new Map();for(const r of rows){const key=JSON.stringify([r.type,r.status]);groups.set(key,(groups.get(key)||0)+1)}
  views[area]=view(area==='workforce'?'Workforce activity':'Student support activity',['Area','Recorded status','Records'],[...groups].map(([key,n])=>{const [type,status]=JSON.parse(key);return local(key,'',[type,status,n],[action('event',JSON.stringify([area,type,status]))])}),true);
 }
 if(areas.length){
  views.activity=view('Underlying activity',['Date','Area','Type','Recorded status','Reference'],selected.map(r=>local(r.id,r.date,[r.date,r.area,r.type,r.status,r.reference],[],r.meta)));
  const days=[...new Set(selected.map(r=>r.date))].sort();views.activityTrends=view('Activity trends',['Date',...areas.map(a=>a==='workforce'?'Workforce records':'Support records')],days.map(day=>local(day,day,[day,...areas.map(area=>selected.filter(r=>r.date===day&&r.area===area).length)],[action('event-day',day)])),true);
 }
 const comparisons=[];
 if(current){comparisons.push(local('attendance','',['Attendance',rate,priorRate,rate==='Not recorded'||priorRate==='Not recorded'?'Not recorded':(parseFloat(rate)-parseFloat(priorRate)).toFixed(1)+' percentage points']));comparisons.push(local('marks','',['Eligible attendance marks',current.metrics[1][1]+current.metrics[2][1]+current.metrics[3][1],prior.metrics[1][1]+prior.metrics[2][1]+prior.metrics[3][1],'Recorded marks']));}
 for(const area of areas){const n=selected.filter(r=>r.area===area).length,old=previous.filter(r=>r.area===area).length;comparisons.push(local(area,'',[area==='workforce'?'Workforce records':'Support records',n,old,n-old]));}
 views.comparison=view('Period comparison',['Measure',p.start+' to '+p.end,p.previousStart+' to '+p.previousEnd,'Change'],comparisons);
 const drill=s.reportDrill;
 if(drill){const [dimension,value]=drill;
  if(['classFilter','student','day'].includes(dimension)&&data.attendance){const key=dimension==='day'?'date':dimension,st={...selection,[key]:value};const detail=attendanceReview({kind:'attendance',attendanceData:data.attendance,views:{}},st),conflict=selection[key]&&selection[key]!==value;views.detail=view('Selected attendance records',detail.views.daily.headers,conflict?[]:detail.views.daily.rows.map(r=>({...r,actions:[]})));}
  else {let rows=selected;if(dimension==='event'){try{const [area,type,status]=JSON.parse(value);rows=rows.filter(r=>r.area===area&&r.type===type&&r.status===status)}catch{rows=[]}}else if(dimension==='event-day')rows=rows.filter(r=>r.date===value);else rows=[];views.detail=view('Selected activity records',['Date','Area','Type','Recorded status','Reference'],rows.map(r=>local(r.id,r.date,[r.date,r.area,r.type,r.status,r.reference])));}
 }
 if(!p.valid)for(const v of Object.values(views))v.rows=[];
 return {...vm,views,reviewResolved:true,trendRows:current?.trendRows,reportPeriod:p,metrics:[...(current?[['Attendance',rate]]:[]),['Recorded activity',selected.length],['Period',p.start+' to '+p.end]],reviewNote:'Current period: '+p.start+' to '+p.end+'. Comparison: '+p.previousStart+' to '+p.previousEnd+'. Attendance uses eligible recorded Present/Late/Absent marks; Late counts as present. Missing data is not an absence. Activity counts use recorded dates and current statuses, not reconstructed historical statuses. Undated activity excluded: '+events.filter(r=>!validDate(r.date)).length+'.'+(!p.valid?' From must be on or before To.':'')};
}
function rowMatches(r,s){
 const m=r.meta||{},record=!s.recordFilter||r.reviewResolved||(s.recordFilter.metaKey&&m[s.recordFilter.metaKey]!==undefined?m[s.recordFilter.metaKey]===s.recordFilter.metaValue:r.cells?.[s.recordFilter.column]===s.recordFilter.value);
 return record&&(r.reviewResolved||(!s.date||r.date===s.date)&&(!s.from||!r.date||r.date>=s.from)&&(!s.to||!r.date||r.date<=s.to)&&filterKeys.every(k=>!s[k]||String(m[metaKey[k]||k]??'')===s[k]))&&(!s.status||r.status===s.status)&&norm(s.query).trim().split(/\s+/).filter(Boolean).every(w=>norm((r.search||r.cells||[]).join(' ')).includes(w));
}
const movementClock=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function movementTime(value){const stamp=Date.parse(value);return Number.isFinite(stamp)?movementClock.format(new Date(stamp)):value||'Not recorded'}
const movementHour=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',hour:'numeric',minute:'2-digit'});
function movementLiveRows(rows,today){
 return rows.filter(r=>r.status==='Out').sort((a,b)=>
  Number(Boolean(b.meta.ownPass))-Number(Boolean(a.meta.ownPass))||
  a.date.localeCompare(b.date)||(Date.parse(a.meta.departedAt)||0)-(Date.parse(b.meta.departedAt)||0)).map(r=>{
  const {departedAt,departure,destination,elapsed,flagged,ownPass,schoolwideName}=r.meta;
  const stamp=Date.parse(departedAt),time=Number.isFinite(stamp)&&r.date===today?movementHour.format(stamp):departure;
  const cells=[schoolwideName||r.cells[0],destination,time,elapsed+(flagged?' · Overdue':'')];
  if(!schoolwideName)return {...r,ownPass,cells};
  return {id:r.id,date:r.date,status:r.status,ownPass,cells,search:cells,actions:[]};
 });
}
function elapsed(departedAt,returnedAt,now=Date.now()){
 const start=Date.parse(departedAt),end=returnedAt?Date.parse(returnedAt):now;
 return Number.isFinite(start)&&Number.isFinite(end)&&end>=start?Math.floor((end-start)/60000):null;
}
const exceptionMarks={P:'Present',L:'Late',A:'Unexplained absent',explained:'Explained absent',conflict:'Conflicting marks',missing:'Missing mark',pending:'Roll not submitted'};
function exceptionDay(vm,s){return validDate(s.exceptionDay)&&s.exceptionDay<=vm.today&&s.exceptionDay>=(vm.exceptionQueue.firstDay||'')?s.exceptionDay:vm.today}
function attendanceExceptions(vm,s){
 const {records,students}=vm.attendanceData,config=vm.exceptionQueue;
 const day=exceptionDay(vm,s);
 const people=new Map(students.map(p=>[p.id,p])),timeline=new Map(),rolls=new Map(),movements=new Map();
 for(const movement of config.movements||[]){
  if(movement?.date!==day||!['arrival','departure'].includes(movement.kind)||!people.has(movement.student)||!Array.isArray(movement.lessons)||!attendanceMovementTimeValid(movement.time))continue;
  if(!movements.has(movement.student))movements.set(movement.student,[]);
  movements.get(movement.student).push(movement);
 }
 const lessons=records.filter(r=>r.date===day&&r.period),lessonIds=new Set(lessons.map(r=>r.id)),explanations=new Map();
 for(const x of vm.absenceRecord?.explanations||[]){
  if(!x||!lessonIds.has(x.lessonKey)||!people.has(x.studentId))continue;
  if(!explanations.has(x.lessonKey))explanations.set(x.lessonKey,new Set());
  explanations.get(x.lessonKey).add(x.studentId);
 }
 const officeDecisions=new Map();
 for(const item of vm.officialReviews||[]){
  if(item.date===day&&people.has(item.studentId)&&lessonIds.has(item.lessonKey))
   officeDecisions.set(JSON.stringify([item.lessonKey,item.studentId]),item.explained);
 }
 const periods=[...new Set(lessons.map(r=>r.period))].sort((a,b)=>(config.periods[a]?.start||'').localeCompare(config.periods[b]?.start||'')||a.localeCompare(b,'en-AU',{numeric:true}));
 for(const lesson of lessons){
  const roster=[...new Set(config.roster(lesson))].filter(id=>people.has(id));
  const submitted=lesson.status==='Submitted',explained=explanations.get(lesson.id),conflicts=new Set(lesson.conflicts||[]);
  const entries=roster.map(id=>{
   const events=movements.get(id)||[],slot=lesson.start?lesson:config.periods[lesson.period];
   const relevant=events.filter(r=>r.lessons.some(l=>l.id===lesson.id));
   const event=relevant[0],outsideLesson=events.length===1&&event&&(
    event.kind==='arrival'&&slot?.end&&event.time>=slot.end||event.kind==='departure'&&slot?.start&&event.time<=slot.start);
   const decision=officeDecisions.get(JSON.stringify([lesson.id,id]));
   const raw=lesson.marks[id],mark=!submitted?'pending':conflicts.has(id)?'conflict':raw==='A'&&(decision??(explained?.has(id)||outsideLesson))?'explained':['P','L','A'].includes(raw)?raw:'missing';
   const notes=relevant.map(r=>(r.kind==='arrival'?'Arrived at ':'Left at ')+attendanceMovementTime(r.time));
   const unexplained=submitted&&!conflicts.has(id)&&raw==='A'&&!(decision??explained?.has(id));
   const entry={student:people.get(id),mark,lesson,notes,unexplained};
   if(!timeline.has(id))timeline.set(id,[]);
   timeline.get(id).push(entry);
   return entry;
  });
  if(submitted)rolls.set(lesson.id,{lesson,entries});
 }
 const byName=(a,b)=>a.student.name.localeCompare(b.student.name)||a.student.id.localeCompare(b.student.id);
 for(const roll of rolls.values())roll.entries.sort(byName);
 const studentsToCheck=[...timeline.values()].filter(entries=>entries.some(p=>p.mark==='A'&&entries.some(q=>q.mark==='P'&&q.lesson.period!==p.lesson.period))).sort((a,b)=>byName(a[0],b[0]));
 const rollsToCheck=[...rolls.values()].filter(r=>r.entries.some(e=>e.mark==='missing')).sort((a,b)=>periods.indexOf(a.lesson.period)-periods.indexOf(b.lesson.period)||a.lesson.code.localeCompare(b.lesson.code));
 return {day,periods,studentsToCheck,rollsToCheck,rolls,timeline};
}
function exceptionPeriod(vm,period){return vm.exceptionQueue.periods[period]?.label||(/^\d+$/.test(period)?'Period '+period:period)}
function exceptionRollButton(vm,lesson,label,student){
 return '<button type="button" data-exception-roll="'+esc(lesson.id)+'"'+(student?' data-exception-student="'+esc(student.id)+'"':'')+' aria-label="'+esc(label+' · '+lesson.code+' · '+exceptionPeriod(vm,lesson.period)+(student?' · '+student.name:''))+'">'+esc(label)+'</button>';
}
function exceptionControls(vm,s){
 const day=exceptionDay(vm,s);
 return '<div class="rf-service-controls"><label>School day<input type="date" data-service-filter="exceptionDay" max="'+esc(vm.today)+'" value="'+esc(day)+'"></label></div>';
}
function exceptionResult(vm,s){
 const {periods,studentsToCheck,rollsToCheck}=attendanceExceptions(vm,s);
 const studentItems=studentsToCheck.map(entries=>{
  const student=entries[0].student;
  const timeline=periods.flatMap(period=>entries.filter(e=>e.lesson.period===period)).map(({mark,lesson,notes})=>
   '<li class="rf-exception-mark" data-mark="'+mark+'"><span class="rf-exception-period">'+esc(exceptionPeriod(vm,lesson.period))+'</span>'+
   '<strong class="rf-exception-status" data-mark="'+mark+'">'+esc(exceptionMarks[mark])+'</strong><small>'+esc(lesson.code)+'</small>'+
   notes.map(note=>'<small>'+esc(note)+'</small>').join('')+(mark==='A'?exceptionRollButton(vm,lesson,'Open roll',student):'')+'</li>').join('');
  return '<li class="rf-exception-student"><div class="rf-exception-name"><strong>'+esc(student.name)+'</strong><small>'+esc(student.id)+'</small></div>'+
   '<ul class="rf-exception-periods" role="list" aria-label="Periods">'+timeline+'</ul></li>';
 });
 const rollItems=rollsToCheck.map(({lesson,entries})=>{
  const missing=entries.filter(e=>e.mark==='missing').length;
  return '<li class="rf-exception-row"><div><strong>'+esc(lesson.code)+'</strong><small>'+esc(exceptionPeriod(vm,lesson.period))+'</small></div>'+
   '<span class="rf-exception-status" data-mark="missing">'+esc(missing+' of '+entries.length+' marks missing')+'</span>'+exceptionRollButton(vm,lesson,'Open roll')+'</li>';
 });
 return '<div class="rf-exception-queue"><p>Check the roll and confirm what happened before recording an outcome.</p>'+
  '<section aria-label="Attendance to check"><h2>Present and absent on the same day <span>'+studentItems.length+'</span></h2>'+
  (studentItems.length?'<ul class="rf-exception-list" role="list" aria-label="Attendance by period">'+studentItems.join('')+'</ul>':'<p>No students flagged for this school day.</p>')+'</section>'+
  '<section aria-label="Rolls with missing marks"><h2>Submitted rolls with missing marks <span>'+rollItems.length+'</span></h2>'+
  (rollItems.length?'<ul class="rf-exception-list" role="list" aria-label="Submitted rolls with missing marks">'+rollItems.join('')+'</ul>':'<p>No submitted rolls with missing marks for this school day.</p>')+'</section></div>';
}
function openExceptionRoll(trigger,vm,roll,studentId){
 const {lesson,entries}=roll,doc=trigger.ownerDocument,dialog=doc.createElement('dialog');
 dialog.className='rf-ui-dialog rf-exception-dialog';
 dialog.setAttribute('aria-labelledby','rf-exception-roll-title');
 dialog.innerHTML='<header class="rf-ui-header"><div class="rf-ui-header-copy"><h2 id="rf-exception-roll-title">'+esc(lesson.code)+' · '+esc(exceptionPeriod(vm,lesson.period))+'</h2><p>'+esc(lesson.date)+' · Submitted roll</p></div><button type="button" class="rf-ui-close" aria-label="Close roll">×</button></header>'+
  '<ul class="rf-exception-list rf-exception-roll-list" role="list" aria-label="Submitted roll marks" tabindex="0">'+entries.map(({student,mark,notes})=>
   '<li class="rf-exception-row"'+(student.id===studentId?' data-exception-highlight':'')+'><div><strong>'+esc(student.name)+'</strong><small>'+esc(student.id)+'</small></div>'+
   '<div><span class="rf-exception-status" data-mark="'+mark+'">'+esc(exceptionMarks[mark])+'</span>'+notes.map(note=>'<small>'+esc(note)+'</small>').join('')+'</div></li>').join('')+'</ul>';
 trigger.closest('.rf-service-workspace').append(dialog);
 dialog.querySelector('button').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{dialog.remove();if(trigger.isConnected)trigger.focus({preventScroll:true})},{once:true});
 dialog.showModal();
 dialog.querySelector('[data-exception-highlight]')?.scrollIntoView({block:'nearest'});
}
const absenceReasons=Object.freeze(['Medical appointment','Illness','Family reasons','Other']);
const absenceDateLabel=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',weekday:'short',day:'numeric',month:'short',year:'numeric'});
function absenceRows(vm,student,day){
 const config=vm.absenceRecord,data=vm.attendanceData;
 if(!config||!data?.students.some(p=>p.id===student))return [];
 const classes=new Map(data.classes.filter(c=>c.studentIds.includes(student)).map(c=>[c.code,c]));
 const explanations=new Map(config.explanations.filter(r=>r.studentId===student).map(r=>[r.lessonKey,r]));
 const rows=[];
 for(const roll of data.records){
  const klass=classes.get(roll.code);
  if(!klass||day&&roll.date!==day||roll.date>vm.today||config.enrolled&&!config.enrolled(student,roll))continue;
  const mark=Object.hasOwn(roll.marks,student)?roll.marks[student]:'';
  const exact=Boolean(roll.period&&roll.period!=='Historical roll'&&config.start(roll));
  if(!exact&&!mark)continue;
  const explanation=mark==='A'?explanations.get(roll.id):null;
  rows.push({...roll,mark,subject:klass.subject,afternoon:exact&&config.start(roll)>='12:00',explanation,
   eligible:exact&&roll.status==='Submitted'&&mark==='A'&&!explanation&&config.canWrite(roll)});
 }
 return rows.sort((a,b)=>b.date.localeCompare(a.date)||String(config.start(a)||'').localeCompare(config.start(b)||'')||a.code.localeCompare(b.code));
}
function absencePeriod(rows,fields,today){
 const {scope,from}=fields,to=scope==='range'?fields.to:from;
 if(!['pm','day','range'].includes(scope)||!validDate(from)||!validDate(to)||from>to||to>today)throw Error('Choose school dates on or before today, with the end date on or after the start date.');
 return rows.filter(r=>r.date>=from&&r.date<=to&&(scope!=='pm'||r.afternoon));
}
function recordAbsenceExplanation(vm,student,fields,actor,now=new Date()){
 if(!vm.absenceRecord?.writable)throw Error('Your current responsibility cannot record absence explanations.');
 const rows=absencePeriod(absenceRows(vm,student),fields,vm.today);
 const eligible=new Set(rows.filter(r=>r.eligible).map(r=>r.id));
 const ids=fields.periods,note=String(fields.note||'').trim();
 if(!absenceReasons.includes(fields.reason)||note.length>500)throw Error('Choose a reason and keep the note to 500 characters or fewer.');
 if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!eligible.has(id)))throw Error('The selected absences have changed. Close the panel and open a fresh preview.');
 return ids.map(lessonKey=>({studentId:student,lessonKey,reason:fields.reason,note,actor,at:now.toISOString()}));
}
function absenceMark(row){
 return ({A:'Absent',P:'Present',L:'Late'})[row.mark]||(row.status==='Submitted'?'Mark missing':'Roll pending');
}
function hasAbsenceRecord(vm,s){
 return Boolean(vm.absenceRecord&&vm.attendanceData?.students.some(p=>p.id===s.absenceStudent));
}
function absenceHistory(vm,s){
 const student=vm.attendanceData?.students.find(p=>p.id===s.absenceStudent);
 if(!student||!vm.absenceRecord)return '';
 const all=absenceRows(vm,student.id),rows=s.absenceSavedRange?all.filter(r=>r.date>=s.absenceSavedRange[0]&&r.date<=s.absenceSavedRange[1]):all;
 const date=newest=>absenceDateLabel.format(new Date(newest+'T12:00:00+10:00'));
 const explanation=r=>{
  if(!r.explanation)return '—';
  if(!vm.absenceRecord.canWrite(r))return 'Explained';
  const x=r.explanation;
  return '<details><summary>Explained · '+esc(x.reason)+'</summary>'+(x.note?'<p>'+esc(x.note)+'</p>':'')+'<p>Recorded by '+esc(vm.absenceRecord.name(x.actor))+' · '+esc(movementTime(x.at))+'</p></details>';
 };
 return '<section class="rf-absence-record"><header><div><h2>'+esc(student.name)+'</h2><p>Student attendance · '+esc(student.id)+'</p></div><div class="rf-absence-actions"><button type="button" data-absence-back>Back to students</button>'+(vm.officeAttendance?.writable?'<button type="button" class="rf-absence-primary" data-office-decision="">Record office decision</button>':'')+(vm.absenceRecord.writable?'<button type="button" data-absence-open>Record explanation</button>':'')+'</div></header>'+(s.absenceNotice?'<p class="rf-absence-notice" role="status">'+esc(s.absenceNotice)+'</p>':'')+officeAttendanceHistory(vm,student.id)+(rows.length?UI.table({headers:['Date','Period','Class','Roll mark','Explanation'],label:'Student attendance record',rowsHtml:rows.slice(0,s.limit).map(r=>[esc(date(r.date)),esc(r.period||'Historical roll'),esc(r.code),esc(absenceMark(r)),explanation(r)])}):'<p>No attendance periods in this view.</p>')+(rows.length>s.limit?'<button type="button" data-service-more>Show more records</button>':'')+(s.absenceSavedRange?'<button type="button" data-absence-all>Show all recorded dates</button>':'')+'</section>';
}
// OneSchool assigns separate codes for duration and reason. Local labels are optional.
const officialAbsenceTypes=transferUI.types,officialAbsenceReasons=transferUI.reasons;
const officeAttendanceDefaults=()=>({decisions:[],labels:[
 {id:'dentist',name:'Dental appointment',visibility:'office',reason:'I',active:true,version:1},
 {id:'camp',name:'School camp',visibility:'roll',reason:'C',active:true,version:1},
 {id:'workshop',name:'School workshop',visibility:'roll',reason:'A',active:true,version:1}
]});
const currentDecision=record=>record.revisions.at(-1);
function saveAttendanceLabel(data,fields,{id,actor,at}){
 const old=data.labels.find(label=>label.id===fields.id),name=String(fields.name||'').trim();
 if(fields.id&&(!old||old.version!==Number(fields.version)))throw Error('This label changed. Reopen Attendance labels.');
 if(!name||name.length>80||!['office','roll'].includes(fields.visibility)||
  fields.reason&&!Object.hasOwn(officialAbsenceReasons,fields.reason))throw Error('Enter a label name and choose valid settings.');
 const active=fields.active==='true';
 if(active&&data.labels.some(label=>label.active&&label.id!==old?.id&&norm(label.name)===norm(name)))throw Error('An active label already uses this name.');
 const label={id:old?.id||id,name,visibility:fields.visibility,reason:fields.reason||'',active,version:(old?.version||0)+1,actor,at};
 return {...data,labels:old?data.labels.map(item=>item.id===old.id?label:item):[...data.labels,label]};
}
function attendanceEvidence(vm,student,day){
 return absenceRows(vm,student,day).filter(row=>row.status==='Submitted'&&row.mark)
  .map(row=>({key:row.id,code:row.code,period:row.period,mark:row.mark,
   ...(vm.officeAttendance.lesson?.(student,row)||{})}));
}
function saveOfficeDecision(vm,data,student,fields,{id,actor,at}){
 if(!vm.officeAttendance?.writable||!vm.attendanceData.students.some(person=>person.id===student))throw Error('This attendance record is outside your assigned access.');
 const old=data.decisions.find(record=>record.id===fields.id),previous=old&&currentDecision(old);
 if(fields.id&&(!old||old.studentId!==student||previous.version!==Number(fields.version)))throw Error('This decision changed. Reopen it to see the latest revision.');
 const day=old?.date||fields.date,type=fields.type,reason=fields.reason;
 const note=String(fields.note||'').trim(),time=fields.time||'',movementKind=fields.movementKind||'';
 if(!validDate(day)||day>vm.today||vm.officeAttendance.schoolDay&&!vm.officeAttendance.schoolDay(day)||!Object.hasOwn(officialAbsenceTypes,type)||!Object.hasOwn(officialAbsenceReasons,reason)||note.length>500)throw Error('Choose a school date, an official absence type and a reason.');
 if(Boolean(time)!==Boolean(movementKind)||time&&(!attendanceMovementTimeValid(time)||!Object.hasOwn(attendanceMovementTypes,movementKind))||
  (type==='L'&&movementKind!=='arrival')||(type==='E'&&movementKind!=='departure')||
  (type==='A'&&time)||(type==='M'&&movementKind==='departure')||(type==='P'&&movementKind==='arrival'))
  throw Error('Choose an arrival or departure time consistent with the official absence type.');
 const movement=fields.movementId?(vm.officeAttendance.movements||[]).find(item=>item.id===fields.movementId&&item.student===student&&item.date===day&&item.kind===movementKind&&item.time===time):null;
 if(fields.movementId&&!movement)throw Error('The selected sign-in or sign-out record changed. Select it again.');
 // Full days overlap both portions of the day. A late sign-in and early sign-out may coexist.
 const session={A:'day',M:'am',P:'pm',L:'am',E:'pm'};
 if(data.decisions.some(record=>record.id!==old?.id&&record.studentId===student&&record.date===day&&
  (type==='A'||currentDecision(record).type==='A'||session[currentDecision(record).type]===session[type])))
  throw Error('A decision already covers this part of the day. Open it to make a revision.');
 const labelId=fields.labelId||'';
 const label=labelId===previous?.label?.id?previous.label:data.labels.find(item=>item.id===labelId&&item.active);
 if(labelId&&!label)throw Error('The selected label is no longer available.');
 if(label&&label!==previous?.label&&label.version!==Number(fields.labelVersion))throw Error('The selected label changed. Reopen the decision to review it.');
 const keys=fields.evidence||[],evidence=new Map(attendanceEvidence(vm,student,day).map(item=>[item.key,item]));
 if(!Array.isArray(keys)||new Set(keys).size!==keys.length||keys.some(key=>!evidence.has(key)))throw Error('The selected lesson records have changed. Reopen the decision to review them.');
 const revision={version:(previous?.version||0)+1,actor,at,type,reason,note,movementKind,time,movementId:movement?.id||'',
  label:label?{id:label.id,name:label.name,visibility:label.visibility,version:label.version}:null,
  evidence:keys.map(key=>evidence.get(key))};
 const record={id:old?.id||id,studentId:student,date:day,revisions:[...(old?.revisions||[]),revision]};
 return {...data,decisions:old?data.decisions.map(item=>item.id===old.id?record:item):[...data.decisions,record]};
}
const followupStatuses=Object.freeze({
 check:'To check',ready:'Ready to notify',waiting:'Awaiting reply',issue:'Needs follow-up',resolved:'Resolved'
});
function followupCases(vm,s){
 if(!vm.officeAttendance?.writable||!vm.exceptionQueue)return [];
 const {day,timeline,periods}=attendanceExceptions(vm,s);
 const cases=new Map(),get=studentId=>{
  if(!cases.has(studentId))cases.set(studentId,{studentId,day,entries:[],events:[],records:[],candidates:[]});
  return cases.get(studentId);
 };
 for(const [id,entries] of timeline){
  // A sign-in confirms location from that time. It does not explain the earlier absence.
  if(entries.some(entry=>entry.unexplained))get(id).entries=entries;
 }
 for(const record of vm.officeAttendance.decisions)if(record.date===day)get(record.studentId).records.push(record);
 for(const event of vm.officeAttendance.followups||[])if(event.date===day)get(event.studentId).events.push(event);
 const students=new Map(vm.attendanceData.students.map(student=>[student.id,student]));
 const result=[];
 for(const item of cases.values()){
  const student=students.get(item.studentId);
  if(!student)continue;
  const entries=item.entries.length?item.entries:timeline.get(item.studentId)||[];
  item.entries=[...entries].sort((a,b)=>periods.indexOf(a.lesson.period)-periods.indexOf(b.lesson.period));
  const linked=new Set(item.records.flatMap(record=>currentDecision(record).evidence.map(row=>row.key)));
  const checked=new Set(item.events.filter(event=>event.kind==='located').flatMap(event=>event.evidence));
  item.candidates=item.entries.filter(row=>row.unexplained&&!linked.has(row.lesson.id)&&!checked.has(row.lesson.id));
  const unresolved=item.records.filter(record=>currentDecision(record).reason==='U').sort((a,b)=>{
   const events=id=>item.events.some(event=>event.decisionId===id&&['sent','call','failed'].includes(event.kind));
   return Number(events(a.id))-Number(events(b.id));
  });
  item.record=unresolved[0];
  const contact=item.events.filter(event=>event.decisionId===item.record?.id&&['sent','failed','call','unanswered'].includes(event.kind)).at(-1);
  item.status=item.record?(contact?(['failed','unanswered'].includes(contact.kind)?'issue':'waiting'):'ready'):item.candidates.length?'check':'resolved';
  item.contact=contact;
  item.student=student;
  item.version=item.events.at(-1)?.id||'';
  result.push(item);
 }
 const order=Object.keys(followupStatuses);
 return result.sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status)||a.student.name.localeCompare(b.student.name)||a.studentId.localeCompare(b.studentId));
}
function saveAttendanceFollowup(vm,data,student,fields,stamp){
 const item=followupCases(vm,{exceptionDay:fields.date}).find(row=>row.studentId===student);
 if(!item||item.day!==fields.date)throw Error('Open an available student case for that school day.');
 const {action}=fields,record=item.record,revision=record&&currentDecision(record);
 if(item.version!==fields.version||(record?.id||'')!==(fields.decisionId||'')||
  (revision?.version||0)!==Number(fields.decisionVersion))throw Error('This case changed. Reopen it to review the latest information.');
 const note=String(fields.note||'').trim();
 let event={...stamp,date:item.day,studentId:student,decisionId:record?.id||'',kind:action};
 let next=data;
 if(['confirm','located','early-reply'].includes(action)){
  if(item.status!=='check')throw Error('This student already has a decision to follow up.');
  const allowed=new Set(item.candidates.map(row=>row.lesson.id)),selected=fields.evidence||[];
  if(!Array.isArray(selected)||!selected.length||new Set(selected).size!==selected.length||selected.some(key=>!allowed.has(key)))throw Error('Select the outstanding lesson marks you checked.');
  if(!note||note.length>500)throw Error('Enter what you confirmed in 500 characters or fewer.');
  if(action==='located'){
   event={...event,note,evidence:selected};
  }else{
   const movement=vm.officeAttendance.movements.find(entry=>entry.id===fields.movementId&&entry.student===student&&entry.date===item.day);
   const schoolMovements=vm.officeAttendance.movements.some(entry=>entry.student===student&&entry.date===item.day);
   if(fields.type==='A'&&(schoolMovements||item.entries.some(row=>['P','L'].includes(row.mark))))
    throw Error('Attendance was recorded during the day. Choose the affected portion of the day.');
   for(const entry of item.candidates.filter(row=>selected.includes(row.lesson.id))){
    const slot=entry.lesson.start?entry.lesson:vm.exceptionQueue.periods[entry.lesson.period];
    if((fields.type==='M'&&slot?.start>='12:00')||(fields.type==='P'&&slot?.end<='12:00')||
     (fields.type==='L'&&movement&&slot?.start>=movement.time)||(fields.type==='E'&&movement&&slot?.end<=movement.time))
     throw Error('Select lesson marks within the absence period you are recording.');
   }
   if(action==='early-reply'&&(!Object.hasOwn(officialAbsenceReasons,fields.reason)||fields.reason==='U'))
    throw Error('Choose an official reason for the explanation.');
   next=saveOfficeDecision(vm,data,student,{date:item.day,type:fields.type,reason:action==='confirm'?'U':fields.reason,
    note,evidence:selected,movementId:fields.movementId,movementKind:movement?.kind,time:movement?.time},stamp);
   event={...event,decisionId:stamp.id,note};
  }
 }else if(action==='reply'){
  if(!record||!note||note.length>500||!Object.hasOwn(officialAbsenceReasons,fields.reason)||fields.reason==='U')throw Error('Enter the explanation and choose an official reason.');
  const stillAvailable=new Set(attendanceEvidence(vm,student,item.day).map(row=>row.key));
  next=saveOfficeDecision(vm,data,student,{id:record.id,version:revision.version,type:revision.type,reason:fields.reason,note,
   time:revision.time,movementKind:revision.movementKind,movementId:revision.movementId,labelId:revision.label?.id,
   evidence:revision.evidence.filter(row=>stillAvailable.has(row.key)).map(row=>row.key)},stamp);
  event={...event,note};
 }else{
  const canNotify=['ready','issue'].includes(item.status),canCall=item.status==='waiting'&&item.contact?.kind==='sent';
  if(action==='failed'?(item.status!=='waiting'||item.contact?.kind!=='sent'):
   !(['sent','call','unanswered'].includes(action)&&canNotify||['call','unanswered'].includes(action)&&canCall))
   throw Error('That contact action is no longer available for this case.');
  if(action!=='failed'&&revision.evidence.length&&!revision.evidence.some(row=>item.entries.some(entry=>entry.lesson.id===row.key&&entry.lesson.marks[student]==='A')))
   throw Error('The linked lesson marks changed. Review the office decision before contacting the family.');
  event={...event,recipient:'Authorised training contact',channel:action==='sent'||action==='failed'?'SMS':'Phone'};
 }
 return {...next,followups:[...(data.followups||[]),event]};
}
function followupResult(vm,s){
 const cases=followupCases(vm,s),q=norm(s.query||'');
 const rows=cases.filter(item=>(!s.followupStatus||item.status===s.followupStatus)&&norm(item.student.name+' '+item.studentId).includes(q));
 const selected=cases.find(item=>item.studentId===s.followupStudent);
 const buttons=Object.entries({all:'All',...followupStatuses}).map(([id,label])=>'<button type="button" data-followup-status="'+id+'" aria-pressed="'+((s.followupStatus||'all')===id)+'">'+label+' <strong>'+cases.filter(item=>id==='all'||item.status===id).length+'</strong></button>').join('');
 const sample='2026-12-07',day=exceptionDay(vm,s);
 const sampleAction=!cases.length&&day!==sample&&vm.today>=sample&&(vm.exceptionQueue.firstDay||'')<=sample?
  '<button type="button" data-followup-sample="'+sample+'">Open 7 December training cases</button>':'';
 return '<div class="rf-followup"><div class="rf-followup-filters" aria-label="Case status">'+buttons+'</div>'+sampleAction+'<div class="rf-followup-grid">'+
  '<section aria-label="Absence queue"><p role="status">'+rows.length+' '+(rows.length===1?'student':'students')+'</p><div class="rf-followup-list">'+
  (rows.length?rows.slice(0,s.limit).map(item=>'<button type="button" data-followup-student="'+esc(item.studentId)+'" aria-pressed="'+(selected===item)+'"><strong>'+esc(item.student.name)+'</strong><small>'+esc(item.studentId+(item.student.year?' · Year '+item.student.year:''))+'</small><span data-followup-tone="'+item.status+'">'+followupStatuses[item.status]+'</span></button>').join(''):'<p>No cases match this view.</p>')+'</div>'+
  (rows.length>s.limit?'<button type="button" data-service-more>Show more students</button>':'')+'</section>'+
  (selected?followupDetail(vm,s,selected):'<section class="rf-followup-detail"><p>Select a student to review their attendance.</p></section>')+'</div></div>';
}
function followupDetail(vm,s,item){
 const movementRecords=vm.officeAttendance.movements.filter(movement=>movement.student===item.studentId&&movement.date===item.day);
 const option=(entries,placeholder)=>officeOptions(entries,'',placeholder);
 const submit=(id,label,primary=false)=>'<button name="operation" value="'+id+'" type="submit" '+(primary?'class="rf-absence-primary"':'')+'>'+label+'</button>';
 const reason='<label class="rf-ui-field">Official reason<select name="reason">'+option(Object.entries(officialAbsenceReasons).filter(([key])=>key!=='U').map(([key,label])=>[key,key+' · '+label]),'Choose a reason')+'</select></label>';
 const note='<label class="rf-ui-field">'+(s.followupReply?'Parent or carer’s explanation':'Office check note')+'<textarea name="note" maxlength="500" rows="2" required></textarea></label>';
 const revision=item.record&&currentDecision(item.record);
 const activityRows=vm.officeAttendance.activities?.(item.day,item.studentId)||[];
 const marks=item.entries.map(entry=>'<li><strong>'+esc(exceptionPeriod(vm,entry.lesson.period)+' · '+entry.lesson.code)+'</strong><span>'+esc(entry.mark==='explained'&&entry.unexplained?'Absent · movement recorded':exceptionMarks[entry.mark])+'</span></li>').join('');
 const movementNotes=movementRecords.filter(movement=>attendanceMovementTimeValid(movement.time)).map(movement=>'<li><strong>'+esc(attendanceMovementTypes[movement.kind])+'</strong><span>'+esc(attendanceMovementTime(movement.time))+'</span></li>').join('');
 const activities=activityRows.map(activity=>'<li><strong>'+esc(activity.title)+'</strong><span>'+esc(activity.mark==='P'?'Present at activity':activity.mark==='A'?'Absent from activity':activity.mark==='L'?'Late to activity':'Scheduled · attendance unconfirmed')+'</span></li>').join('');
 const choices=item.candidates.map(entry=>'<label><input name="evidence" type="checkbox" value="'+esc(entry.lesson.id)+'" checked> '+esc(exceptionPeriod(vm,entry.lesson.period)+' · '+entry.lesson.code)+'</label>').join('');
 const timing='<label class="rf-ui-field">Link arrival or departure<select name="movementId">'+option(movementRecords.map(event=>[event.id,attendanceMovementTypes[event.kind]+' · '+attendanceMovementTime(event.time)]),'No timing record')+'</select></label>';
 const period='<label class="rf-ui-field">Official absence type<select name="type">'+option(Object.entries(officialAbsenceTypes).map(([key,label])=>[key,key+' · '+label]),'Choose affected period')+'</select></label>';
 const form=(content,actions)=>'<form data-followup-form data-version="'+esc(item.version)+'" data-decision="'+esc(item.record?.id||'')+'" data-revision="'+(revision?.version||0)+'">'+content+'<p data-followup-error role="alert" hidden></p><div class="rf-absence-actions">'+actions+'</div></form>';
 const replyButton='<button type="button" data-followup-reply>Record reply</button>';
 let controls='';
 if(item.status==='check'){
  controls=form('<fieldset><legend>Submitted absences checked</legend>'+choices+'</fieldset>'+
   (s.followupReply?period+timing+reason+note:period+timing+note),s.followupReply?submit('early-reply','Save reply',true)+'<button type="button" data-followup-reply>Cancel</button>':
    submit('confirm','Confirm unexplained',true)+submit('located','Confirm present elsewhere')+replyButton);
 }else if(item.status!=='resolved'){
  if(s.followupReply)controls=form(reason+note,submit('reply','Save reply',true)+'<button type="button" data-followup-reply>Cancel</button>');
  else{
   const sms='Rivergum State High School has recorded an unexplained absence for '+item.student.name+' on '+absenceDateLabel.format(new Date(item.day+'T12:00:00+10:00'))+' ('+officialAbsenceTypes[revision.type].toLowerCase()+'). Please contact the school to provide an explanation.';
   const waiting=item.status==='waiting',smsSent=waiting&&item.contact?.kind==='sent';
   const check=smsSent?'<p>Check delivery and replies by '+esc(movementTime(new Date(Date.parse(item.contact.at)+3600000).toISOString()))+'.</p>':'';
   controls='<p>Authorised training contact · simulated contact only</p>'+check+
    (!waiting?'<div class="rf-followup-message" data-followup-message>'+esc(sms)+'</div>':'')+
    form('',(!waiting?'<button type="button" data-followup-copy>Copy SMS</button>'+submit('sent','Simulate SMS sent',true):'')+(smsSent?submit('failed','Simulate delivery failure'):'')+
     (!waiting||smsSent?submit('call','Log answered call')+submit('unanswered','Log no answer'):'')+replyButton);
  }
 }
 const eventNames={confirm:'Confirmed unexplained',located:'Confirmed present elsewhere',sent:'Simulated SMS sent',failed:'Simulated SMS delivery failed',call:'Phone contact recorded',unanswered:'Call unanswered',reply:'Parent or carer reply recorded','early-reply':'Explanation recorded before notification'};
 return '<section class="rf-followup-detail" aria-label="Student case"><div class="rf-followup-heading"><h2>'+esc(item.student.name)+'</h2><strong data-followup-tone="'+item.status+'">'+followupStatuses[item.status]+'</strong></div>'+
  '<section><h3>Attendance evidence</h3>'+(marks||movementNotes||activities?'<ul class="rf-followup-evidence">'+marks+movementNotes+activities+'</ul>':'<p>No lesson or movement evidence on this date.</p>')+'</section>'+
  '<section><h3>Office decision and contact</h3><p data-followup-notice role="status" hidden></p>'+(revision?'<p>'+esc(revision.type+' · '+officialAbsenceTypes[revision.type]+' / '+revision.reason+' · '+officialAbsenceReasons[revision.reason])+'</p>':'')+
  (item.status==='resolved'&&item.records.length?'<ul>'+item.records.map(record=>{const saved=currentDecision(record);return '<li>'+esc(saved.reason+' · '+officialAbsenceReasons[saved.reason]+(saved.note?' · '+saved.note:''))+'</li>'}).join('')+'</ul>':'')+controls+'</section>'+
  '<section><h3>Contact and review history</h3>'+(item.events.length?'<ul class="rf-followup-evidence">'+[...item.events].reverse().map(event=>'<li><strong>'+esc(eventNames[event.kind])+'</strong><span>'+esc([movementTime(event.at),vm.absenceRecord.name(event.actor),event.recipient,event.note].filter(Boolean).join(' · '))+'</span></li>').join('')+'</ul>':'<p>No office actions logged for this case.</p>')+'</section></section>';
}

function transferDay(vm,s){
 const first=vm.exceptionQueue.firstDay||vm.today;
 return validDate(s.transferDay)&&s.transferDay>=first&&s.transferDay<=vm.today?s.transferDay:vm.today;
}
function attendanceTransferInput(vm,day,mode){
 if(!vm.officeAttendance?.writable||!vm.exceptionQueue||!validDate(day)||day>vm.today||
  vm.exceptionQueue.firstDay&&day<vm.exceptionQueue.firstDay)throw Error('Choose a school day in your attendance workspace.');
 if(mode==='practice')return transferUI.practice(day);
 if(mode!=='day')throw Error('Choose a transfer workspace.');
 if(vm.officeAttendance.schoolDay&&!vm.officeAttendance.schoolDay(day))return {day,mode,rows:[],holds:[],schoolDay:false};
 const {attendanceData}=vm,lessons=attendanceData.records.filter(record=>record.date===day&&record.period);
 const students=new Map(attendanceData.students.map(student=>[student.id,student]));
 const decisions=vm.officeAttendance.decisions.filter(record=>record.date===day&&students.has(record.studentId));
 const holds=[];
 for(const lesson of lessons){
  const roster=vm.exceptionQueue.roster(lesson);
  if(!roster.length)continue;
  const pending=lesson.status!=='Submitted';
  const conflicts=new Set(lesson.conflicts||[]);
  const incomplete=roster.some(id=>!['P','L','A'].includes(lesson.marks[id])||conflicts.has(id));
  if(pending||incomplete)holds.push({id:lesson.id,label:lesson.code+(lesson.period?' · '+(lesson.rollLabel||exceptionPeriod(vm,lesson.period)):''),
   detail:pending?'Roll has not been submitted':'Missing or conflicting attendance marks',route:pending?'missing':'exceptions'});
 }
 for(const item of followupCases(vm,{exceptionDay:day}))if(item.candidates.length)holds.push({
  id:'absence:'+item.studentId,label:item.student.name,detail:'An absence still needs an office decision',studentId:item.studentId,route:'unexplained'
 });
 const rows=decisions.map(record=>{
  const student=students.get(record.studentId),current=currentDecision(record);
  return {id:record.id,studentId:record.studentId,name:student.name,day,revision:current.version,eq:record.studentId,
   expectedEq:record.studentId,type:current.type,reason:current.reason,time:current.time,movementKind:current.movementKind,
   evidence:current.evidence.map(item=>item.code+(item.period?' · '+exceptionPeriod(vm,item.period):'')).join(', ')};
 });
 return {day,mode,rows,holds,schoolDay:lessons.length>0||rows.length>0};
}
function attendanceTransferView(vm,s){
 const day=transferDay(vm,s),mode=s.transferMode==='practice'?'practice':'day';
 const state=vm.officeAttendance.transfers[mode+'|'+day]||transferUI.empty(),input=attendanceTransferInput(vm,day,mode);
 return {...transferUI.view(input,state),state,day,mode,schoolDay:input.schoolDay};
}
function transferControls(vm,s){
 return '<div class="rf-service-controls" aria-label="Transfer day"><label>School day<input type="date" data-transfer-day value="'+esc(transferDay(vm,s))+'" min="'+esc(vm.exceptionQueue.firstDay||vm.today)+'" max="'+esc(vm.today)+'"></label>'+
  '<button type="button" data-transfer-mode="'+(s.transferMode==='practice'?'day':'practice')+'">'+(s.transferMode==='practice'?'Back to daily attendance':'Open practice batch')+'</button></div>';
}
function transferResult(vm,s){
 const vmDay=attendanceTransferView(vm,s),{day,mode,rows,active,holds,closed,state,token,schoolDay}=vmDay;
 const selected=rows.find(row=>row.id===s.transferRecord);
 const counts=status=>rows.filter(row=>row.status===status).length;
 const verified=state.verification?.signature===vmDay.signature&&rows.every(row=>row.status==='verified');
 const readyToCompare=schoolDay&&!active&&!holds.length&&rows.every(row=>['accepted','verified'].includes(row.status));
 const {statuses,types,reasons}=transferUI;
 const form=(content,actions)=>'<form data-transfer-form data-transfer-token="'+esc(token)+'">'+content+'<p role="alert" data-transfer-error hidden></p><div class="rf-absence-actions">'+actions+'</div></form>';
 const button=(id,label,primary=false)=>'<button type="submit" name="operation" value="'+id+'" '+(primary?'class="rf-absence-primary"':'')+'>'+label+'</button>';
 const tag=status=>'<span data-transfer-status="'+status+'">'+statuses[status]+'</span>';
 const formatDay=value=>absenceDateLabel.format(new Date(value+'T12:00:00+10:00'));
 const fields=row=>[row.day,row.eq,row.type+' · '+types[row.type],row.reason+' · '+reasons[row.reason],row.time].filter(Boolean).join(' / ');
 const comparison=s.transferCompare&&readyToCompare&&!closed?'<section class="rf-transfer-surface"><h3>Compare with simulated OneSchool</h3>'+
  (rows.length?UI.table({headers:['Student','Office record','Simulated destination'],label:'Compare attendance records',rowsHtml:rows.map(row=>[
   esc(row.name),esc(fields(row)),row.destination?esc(fields(row.destination)):'No destination record'
  ])}):'<p>No absence records expected for this school day.</p>')+
  (verified?'<p>Comparison verified.</p>':form('',button('verify','Verify matches',true)))+'</section>':'';
 let batchActions='';
 if(closed){
  batchActions='<h3>Day closed</h3><p>'+esc(vm.absenceRecord.name(state.closure.actor)+' · '+movementTime(state.closure.at))+'</p>';
 }else if(active){
  batchActions='<h3>Batch '+active.number+(active.stage==='prepared'?' · Prepared':' · Awaiting result')+'</h3>'+
   '<p>'+active.rows.length+' '+(active.rows.length===1?'record':'records')+' in this batch.</p><ul class="rf-transfer-list">'+active.rows.map(row=>'<li>'+esc(row.name+' · '+fields(row))+'</li>').join('')+'</ul>'+
   form('',active.stage==='prepared'?button('upload','Simulate OneSchool upload',true)+button('discard','Discard prepared batch'):button('result','Check simulated import result',true));
 }else{
  const available=(counts('retry')?button('retry','Prepare retry batch',true):'')+(counts('ready')?button('prepare','Prepare transfer batch',!counts('retry')):'');
  batchActions='<h3>'+ (verified&&readyToCompare?'Verification complete':'Next action')+'</h3>'+
   (available?form('',available):'')+
   (counts('failed')?'<p>Review rejected records before retrying.</p><button type="button" data-transfer-open-failed>Open rejected record</button>':'')+
   (readyToCompare?(!s.transferCompare?'<button type="button" data-transfer-compare>Compare with OneSchool</button>':'')+(verified?form('',button('close','Close school day',true)):''):'')+
   (!schoolDay?'<p>No attendance rolls or office decisions found for this date.</p>':'');
 }
 const issues=holds.length?'<details class="rf-transfer-surface"'+(!rows.length||mode==='practice'?' open':'')+'><summary>'+holds.length+' '+(holds.length===1?'item needs review':'items need review')+'</summary><ul class="rf-transfer-list">'+
  holds.map(item=>'<li><strong>'+esc(item.label)+'</strong> · '+esc(item.detail)+(item.route?'<button type="button" data-transfer-route="'+item.route+'" data-transfer-student="'+esc(item.studentId||'')+'">'+(item.route==='unexplained'?'Open absence review':item.route==='missing'?'Open missing rolls':'Open exceptions')+'</button>':'')+'</li>').join('')+'</ul></details>':'';
 const rowDetails=selected?'<h3>'+esc(selected.name)+'</h3><dl><dt>Student ID</dt><dd>'+esc(selected.eq)+'</dd><dt>Absence type</dt><dd>'+esc(selected.type+' · '+types[selected.type])+'</dd><dt>Reason</dt><dd>'+esc(selected.reason+' · '+reasons[selected.reason])+'</dd>'+
  (selected.time?'<dt>Time</dt><dd>'+esc(attendanceMovementTime(selected.time))+'</dd>':'')+'</dl>'+(selected.evidence?'<p>'+esc(selected.evidence)+'</p>':'')+
  (selected.status==='held'&&mode==='practice'?form('',button('review','Review submitted roll',true)):'')+
  (selected.status==='failed'?'<p role="status">The simulated import rejected the student ID because it did not match the destination register.</p>'+
   form('<label class="rf-ui-field">Verified student match<select name="match"><option value="">Choose the matching student</option><option value="'+esc(selected.expectedEq)+'">'+esc(selected.name+' · '+selected.expectedEq)+'</option></select></label>',button('fix','Save verified match',true)):''):
  '<p>Select a record to see its details.</p>';
 const history=state.batches.length||state.events.length?'<details class="rf-transfer-surface"><summary>Batch history</summary>'+
  state.batches.map(batch=>'<details><summary>Batch '+batch.number+' · '+esc(batch.stage==='checked'?'Result checked':batch.stage==='uploaded'?'Uploaded':batch.stage==='discarded'?'Discarded':'Prepared')+'</summary><ul>'+
   batch.rows.map(row=>'<li>'+esc(row.name+' · '+fields(row)+(row.result?' · '+(row.result==='failed'?'Rejected: student ID mismatch':'Accepted') : ''))+'</li>').join('')+'</ul></details>').join('')+
  '<ul class="rf-transfer-list">'+[...state.events].reverse().map(event=>'<li>'+esc(movementTime(event.at)+' · '+vm.absenceRecord.name(event.actor)+' · '+event.text)+'</li>').join('')+'</ul></details>':'';
 return '<section class="rf-transfer"><header class="rf-transfer-heading"><div><h2>OneSchool transfer</h2><p>'+esc(formatDay(day))+' · '+(mode==='practice'?'Practice batch':'Daily attendance')+'</p></div><span>Simulation</span></header>'+
  (mode==='practice'?'<p>Practice records are separate from daily attendance.</p>':'')+
  '<div class="rf-transfer-grid"><section class="rf-transfer-surface" aria-label="Transfer records"><h3>Office absence records</h3>'+
  (rows.length?'<div class="rf-transfer-records">'+rows.map(row=>'<button type="button" data-transfer-record="'+esc(row.id)+'" aria-pressed="'+(selected===row)+'"><strong>'+esc(row.name)+'</strong>'+tag(row.status)+'<small>'+esc(types[row.type]+' · '+reasons[row.reason])+'</small></button>').join('')+'</div>':'<p>No office absence decisions for this date.</p>')+'</section>'+
  '<section class="rf-transfer-surface" aria-label="Selected transfer record">'+rowDetails+'</section></div>'+issues+
  '<section class="rf-transfer-surface" aria-label="Batch actions">'+batchActions+'</section>'+comparison+history+'</section>';
}

function officeRollNotes(records,date,key,notes=new Map()){
 for(const record of records){
  if(record.date!==date)continue;
  const item=currentDecision(record);
  if(!item.evidence.some(lesson=>lesson.key===key))continue;
  const messages=notes.get(record.studentId)||[];
  const timing=item.time?(item.movementKind==='arrival'?'Arrived at ':'Left at ')+attendanceMovementTime(item.time):'';
  const label=item.label?.visibility==='roll'?item.label.name:'';
  const context=[timing,label].filter(Boolean);
  notes.set(record.studentId,[...new Set([...messages,...(context.length?context:['Absence recorded'])])]);
 }
 return notes;
}
function officeAttendanceHistory(vm,student){
 if(!vm.officeAttendance?.writable)return '';
 const {decisions}=vm.officeAttendance;
 const records=decisions.filter(record=>record.studentId===student).sort((a,b)=>b.date.localeCompare(a.date));
 const markNames={P:'Present',L:'Late to class',A:'Absent'};
 const version=item=>{
  const summary=item.type+' · '+officialAbsenceTypes[item.type]+' / '+item.reason+' · '+officialAbsenceReasons[item.reason];
  const timing=item.time?(item.movementKind==='arrival'?'Arrived at ':'Left at ')+attendanceMovementTime(item.time):'';
  return '<li><strong>'+esc(summary)+'</strong><p>'+esc([item.label?.name,timing,item.note].filter(Boolean).join(' · '))+'</p>'+
   '<p>'+esc(vm.absenceRecord.name(item.actor)+' · '+movementTime(item.at))+'</p>'+
   (item.evidence.length?'<ul>'+item.evidence.map(lesson=>'<li>'+esc([lesson.code,lesson.period==='ROLL'?'Home group':lesson.period?'Period '+lesson.period:'',
    markNames[lesson.originalMark||lesson.mark]+(lesson.originalMark&&lesson.originalMark!==lesson.mark?' (original), '+markNames[lesson.mark]+' at review':''),
    lesson.by,lesson.submittedAt?movementTime(lesson.submittedAt):''].filter(Boolean).join(' · '))+'</li>').join('')+'</ul>':'')+'</li>';
 };
 return '<section class="rf-office-history"><h3>Office absence decisions</h3>'+(records.length?records.map(record=>{
  const item=currentDecision(record);
  return '<article><div class="rf-absence-actions"><strong>'+esc(record.date+' · '+officialAbsenceTypes[item.type])+'</strong>'+
   '<button type="button" data-office-decision="'+esc(record.id)+'">Revise decision</button></div>'+
   '<ol>'+version(item)+'</ol>'+(record.revisions.length>1?'<details><summary>Previous revisions</summary><ol>'+record.revisions.slice(0,-1).reverse().map(version).join('')+'</ol></details>':'')+'</article>';
 }).join(''):'<p>No office decisions recorded.</p>')+'</section>';
}
function officeOptions(items,selected,placeholder){
 return (placeholder?'<option value="">'+esc(placeholder)+'</option>':'')+items.map(([value,label,version])=>
  '<option value="'+esc(value)+'"'+(value===selected?' selected':'')+(version?' data-version="'+esc(version)+'"':'')+'>'+esc(label)+'</option>').join('');
}
function officeDialog(c,trigger,title,body,submit,setup){
 const dialog=c.host.ownerDocument.createElement('dialog');
 dialog.className='rf-ui-dialog rf-office-attendance-dialog';
 dialog.setAttribute('aria-labelledby','rf-office-attendance-title');
 dialog.innerHTML='<form class="rf-ui-stack"><header class="rf-ui-header"><div class="rf-ui-header-copy"><h2 id="rf-office-attendance-title">'+esc(title)+'</h2></div>'+
  '<button type="button" class="rf-ui-close" data-office-close aria-label="Close">×</button></header>'+body+
  '<p role="alert" data-office-error hidden></p><footer class="rf-absence-actions"><button type="button" data-office-close>Cancel</button><button class="rf-absence-primary" type="submit">'+esc(submit)+'</button></footer></form>';
 const form=dialog.querySelector('form');
 dialog.addEventListener('click',event=>{if(event.target.closest('[data-office-close]'))dialog.close()});
 dialog.addEventListener('close',()=>{dialog.remove();if(trigger.isConnected)trigger.focus({preventScroll:true})},{once:true});
 setup(form,dialog);
 c.host.append(dialog);
 dialog.showModal();
}
function officeSaveForm(form,save){
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button=form.querySelector('[type=submit]'),error=form.querySelector('[data-office-error]');
  button.disabled=true;
  try{await save(new FormData(form))}
  catch(err){error.hidden=false;error.textContent=err.message}
  finally{button.disabled=false}
 });
}
function openOfficeDecision(c,trigger){
 const {vm,state:s}=c,config=vm.officeAttendance,student=vm.attendanceData.students.find(item=>item.id===s.absenceStudent);
 if(!config.writable||!student)return;
 const id=trigger.dataset.officeDecision,record=config.decisions.find(item=>item.id===id&&item.studentId===student.id);
 if(id&&!record)return;
 const item=record?currentDecision(record):{},label=item.label;
 const labels=config.labels.filter(entry=>entry.active&&entry.id!==label?.id).map(entry=>[entry.id,entry.name,entry.version]);
 if(label)labels.unshift([label.id,label.name+' (saved label)',label.version]);
 const codeOptions=entries=>Object.entries(entries).map(([code,name])=>[code,code+' · '+name]);
 const day=record?.date||s.officeDay||vm.today;
 officeDialog(c,trigger,record?'Revise office decision':'Record office decision',
  '<p>'+esc(student.name)+'</p><div class="rf-absence-fields">'+
  '<label class="rf-ui-field">School day<input name="date" type="date" value="'+esc(day)+'" max="'+esc(vm.today)+'" '+(record?'readonly':'required')+'></label>'+
  '<label class="rf-ui-field">School label<select name="labelId">'+officeOptions(labels,label?.id,'No school label')+'</select></label></div>'+
  '<div class="rf-absence-fields"><label class="rf-ui-field">Official absence type<select name="type" required>'+officeOptions(codeOptions(officialAbsenceTypes),item.type,'Choose absence type')+'</select></label>'+
  '<label class="rf-ui-field">Official absence reason<select name="reason" required>'+officeOptions(codeOptions(officialAbsenceReasons),item.reason,'Choose absence reason')+'</select></label></div>'+
  '<label class="rf-ui-field" data-office-sign-in>Link an arrival or departure<select name="movementId"></select></label>'+
  '<div class="rf-absence-fields"><label class="rf-ui-field">Timing<select name="movementKind">'+officeOptions([['arrival','Arrival'],['departure','Departure']],item.movementKind,'No time recorded')+'</select></label>'+
  '<label class="rf-ui-field">School arrival or departure time<input type="time" name="time" value="'+esc(item.time||'')+'"></label></div>'+
  '<section class="rf-absence-preview"><strong>Submitted lesson marks</strong><div data-office-evidence></div></section>'+
  '<label class="rf-ui-field">Office note (optional)<textarea name="note" maxlength="500" rows="2">'+esc(item.note||'')+'</textarea></label>',
  record?'Save revision':'Save decision',(form,dialog)=>{
   const f=form.elements,movements=config.movements.filter(entry=>entry.student===student.id);
   const refresh=(chosen=[],movementId='')=>{
    const day=f.date.value,preview=form.querySelector('[data-office-evidence]');
    const available=movements.filter(entry=>entry.date===day);
    f.movementId.innerHTML=officeOptions(available.map(entry=>[entry.id,(entry.kind==='arrival'?'Arrival at ':'Departure at ')+attendanceMovementTime(entry.time)]),movementId,'Enter timing manually');
    form.querySelector('[data-office-sign-in]').hidden=!available.length;
    const evidence=attendanceEvidence(vm,student.id,day);
    preview.innerHTML=evidence.length?evidence.map(lesson=>'<label><input type="checkbox" name="evidence" value="'+esc(lesson.key)+'" '+(chosen.includes(lesson.key)?'checked':'')+
     '<span>'+esc(lesson.code+(lesson.period?' · '+(lesson.period==='ROLL'?'Home group':'Period '+lesson.period):''))+'</span><span>'+esc(absenceMark(lesson))+'</span></label>').join(''):'<p>No submitted lesson marks for this date.</p>';
   };
   refresh(item.evidence?.map(lesson=>lesson.key),item.movementId);
   f.date.addEventListener('change',()=>{f.movementKind.value='';f.time.value='';refresh()});
   f.labelId.addEventListener('change',()=>{
    const selected=config.labels.find(entry=>entry.id===f.labelId.value);
    if(selected?.reason)f.reason.value=selected.reason;
   });
   f.movementId.addEventListener('change',()=>{
    const selected=movements.find(entry=>entry.id===f.movementId.value);
    if(selected){f.movementKind.value=selected.kind;f.time.value=selected.time}
   });
   for(const input of [f.movementKind,f.time])input.addEventListener('change',()=>{f.movementId.value=''});
   officeSaveForm(form,async fields=>{
    await c.action('save-office-decision',student.id,{...Object.fromEntries(fields),id,version:item.version,
     labelVersion:f.labelId.selectedOptions[0]?.dataset.version,evidence:fields.getAll('evidence')});
    if(dialog.open)dialog.close();
   });
  });
}
function openAttendanceLabels(c,trigger){
 const config=c.vm.officeAttendance;
 if(!config.manageLabels)return;
 officeDialog(c,trigger,'Attendance labels',
  '<label class="rf-ui-field">Label<select name="id">'+officeOptions(config.labels.map(label=>[label.id,label.name+(label.active?'':' (retired)')]),'','Create a label')+'</select></label>'+
  '<label class="rf-ui-field">Display name<input name="name" maxlength="80" required></label>'+
  '<label class="rf-ui-field">Visibility<select name="visibility">'+officeOptions([['office','Office only'],['roll','Show on linked rolls']],'office')+'</select></label>'+
  '<label class="rf-ui-field">Suggested official reason<select name="reason">'+officeOptions(Object.entries(officialAbsenceReasons).map(([code,name])=>[code,code+' · '+name]),'','No suggestion')+'</select></label>'+
  '<label class="rf-ui-field">Status<select name="active">'+officeOptions([['true','Active'],['false','Retired']],'true')+'</select></label>','Save label',(form,dialog)=>{
   const f=form.elements,find=()=>config.labels.find(item=>item.id===f.id.value);
   f.id.addEventListener('change',()=>{
    const label=find();
    f.name.value=label?.name||'';f.visibility.value=label?.visibility||'office';
    f.reason.value=label?.reason||'';f.active.value=label?.active===false?'false':'true';
   });
   officeSaveForm(form,async fields=>{
    await c.action('save-attendance-label','',{...Object.fromEntries(fields),version:find()?.version});
    if(dialog.open)dialog.close();
   });
  });
}

function openAbsenceEditor(c){
 const {vm,state:s,host}=c,student=vm.attendanceData?.students.find(p=>p.id===s.absenceStudent);
 if(!student||!vm.absenceRecord?.writable)return;
 const rows=absenceRows(vm,student.id),day=s.absenceSavedRange?.[0]||rows.find(r=>r.eligible)?.date||vm.today;
 const dialog=host.ownerDocument.createElement('dialog');
 dialog.className='rf-ui-dialog rf-absence-dialog';
 dialog.setAttribute('aria-labelledby','rf-absence-dialog-title');
 dialog.innerHTML='<form class="rf-ui-stack"><header class="rf-ui-header"><div class="rf-ui-header-copy"><h2 id="rf-absence-dialog-title">Record absence explanation</h2><p>'+esc(student.name+' · '+student.id)+'</p></div><button type="button" class="rf-ui-close" data-absence-close aria-label="Close">×</button></header><fieldset><legend>Apply to</legend><div class="rf-absence-options">'+[['pm','Afternoon'],['day','Full day'],['range','Date range']].map(([id,label])=>'<label><input type="radio" name="scope" value="'+id+'" '+(id==='pm'?'checked':'')+'>'+label+'</label>').join('')+'</div></fieldset><div class="rf-absence-fields"><label class="rf-ui-field"><span data-absence-start>Date</span><input type="date" name="from" required max="'+esc(vm.today)+'" value="'+esc(day)+'"></label><label class="rf-ui-field" data-absence-end hidden>End date<input type="date" name="to" required disabled max="'+esc(vm.today)+'" value="'+esc(s.absenceSavedRange?.[1]||day)+'"></label><label class="rf-ui-field">Reason<select name="reason" required><option value="">Select a reason</option>'+absenceReasons.map(reason=>'<option>'+esc(reason)+'</option>').join('')+'</select></label></div><label class="rf-ui-field">Note (optional)<textarea name="note" maxlength="500" rows="2"></textarea></label><section class="rf-absence-preview"><header><strong>Period preview</strong><span role="status" data-absence-count></span></header><div data-absence-periods></div><p data-absence-excluded></p></section><p data-absence-error role="alert" hidden></p><footer class="rf-absence-actions"><button type="button" data-absence-close>Cancel</button><button type="submit" class="rf-absence-primary" disabled>Save explanation</button></footer></form>';
 const form=dialog.querySelector('form'),fields=form.elements,periods=form.querySelector('[data-absence-periods]'),error=form.querySelector('[data-absence-error]');
 const getScope=()=>({scope:fields.scope.value,from:fields.from.value,to:fields.to.value});
 const displayError=message=>{error.hidden=!message;error.textContent=message};
 const count=()=>{
  const n=periods.querySelectorAll('input:checked').length;
  form.querySelector('[data-absence-count]').textContent=n+' period'+(n===1?'':'s')+' selected';
  form.querySelector('[type=submit]').disabled=!n||!fields.reason.value;
 };
 const preview=()=>{
  const range=fields.scope.value==='range';
  fields.to.disabled=!range;
  form.querySelector('[data-absence-end]').hidden=!range;
  form.querySelector('[data-absence-start]').textContent=range?'Start date':'Date';
  displayError('');
  let selected=[];
  try{selected=absencePeriod(rows,getScope(),vm.today)}catch(err){displayError(err.message)}
  const eligible=selected.filter(r=>r.eligible);
  periods.innerHTML=eligible.length?eligible.map(r=>'<label><input type="checkbox" name="period" value="'+esc(r.id)+'" checked><span>'+esc(absenceDateLabel.format(new Date(r.date+'T12:00:00+10:00'))+' · '+r.period+' · '+(r.subject||r.code))+'</span><span>Unexplained absence</span></label>').join(''):'<p>No eligible unexplained absences in this selection.</p>';
  const excluded=selected.filter(r=>!r.eligible).length;
  const note=form.querySelector('[data-absence-excluded]');
  note.textContent=[fields.scope.value==='pm'?'Afternoon includes periods starting at noon or later.':'',excluded?excluded+' period'+(excluded===1?'':'s')+' excluded.':''].filter(Boolean).join(' ');
  note.hidden=!note.textContent;
  count();
 };
 form.addEventListener('change',event=>['scope','from','to'].includes(event.target.name)?preview():count());
 dialog.addEventListener('click',event=>{if(event.target.closest('[data-absence-close]'))dialog.close()});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 host.append(dialog);
 preview();
 dialog.showModal();
}

function attendanceReview(vm,s){
 if(!vm.attendanceData||vm.reviewResolved)return vm;
 const {records,students,classes}=vm.attendanceData,studentMap=new Map(students.map(p=>[p.id,p])),classMap=new Map(classes.map(c=>[c.code,c])),byStudent=new Map(),byClass=new Map(),byDay=new Map(),rolls=[],threshold=Number(s.threshold)>=1&&Number(s.threshold)<=100?Number(s.threshold):90;
 let profileClass='',profileStudent='';if(s.recordFilter){profileClass=classes.find(c=>c.code===s.recordFilter.metaValue||c.code===s.recordFilter.value)?.code||'';profileStudent=students.find(p=>p.id===s.recordFilter.metaValue||p.name+' · '+p.id===s.recordFilter.value)?.id||''}
 const cohort=p=>(!s.student||p.id===s.student)&&(!profileStudent||p.id===profileStudent)&&(!s.year||String(p.year)===s.year),eligible=new Set(students.filter(cohort).map(p=>p.id)),selectedClass=c=>(!s.classFilter||c.code===s.classFilter)&&(!profileClass||c.code===profileClass)&&(!s.subject||c.subject===s.subject),classSet=new Set(classes.filter(c=>selectedClass(c)&&(!(s.year||s.student||profileStudent)||(c.studentIds||[]).some(id=>eligible.has(id)))).map(c=>c.code));
 const empty=()=>({P:0,L:0,A:0}),add=(map,key,mark)=>{if(!map.has(key))map.set(key,empty());map.get(key)[mark]++},total=c=>c.P+c.L+c.A,pct=c=>total(c)?((c.P+c.L)*100/total(c)).toFixed(1)+'%':'Not recorded',local=(id,date,status,cells,actions=[],meta={})=>({id,date,status,cells,actions,meta,search:[...cells],reviewResolved:true});
 for(const r of records){if(!classSet.has(r.code)||s.date&&r.date!==s.date||s.from&&r.date<s.from||s.to&&r.date>s.to)continue;
  const counts=empty();for(const [id,mark]of Object.entries(r.marks||{})){if(!eligible.has(id)||!Object.hasOwn(counts,mark))continue;counts[mark]++;add(byStudent,id,mark);add(byClass,r.code,mark);add(byDay,r.date,mark)}
  rolls.push(local(r.id,r.date,r.status,[r.date,r.code,r.period||'Historical roll',r.status,counts.P,counts.L,counts.A],r.actions||[],{classCode:r.code}));
 }
 if(vm.officeAttendance?.writable&&s.tab==='students'&&!s.classFilter&&!s.subject)for(const id of eligible)if(!byStudent.has(id))byStudent.set(id,empty());
 const view=(label,headers,rows,actions=false)=>({label,headers,rows,actions}),drill=(id,target,label)=>({id,target,label}),aggregate=(map,student)=>[...map].map(([id,c])=>local(id,'','Submitted',[student?(studentMap.get(id)?.name||id)+' · '+id:id,c.P,c.L,c.A,pct(c)],[...(student&&vm.absenceRecord?[drill('absence-record',id,'Attendance record')]:[]),drill(student?'review-student':'review-class',id,'View underlying rolls')],student?{studentId:id}:{classCode:id})),studentRows=aggregate(byStudent,true),classRows=aggregate(byClass,false),below=studentRows.filter(r=>(byStudent.get(r.id).P+byStudent.get(r.id).L)*100/total(byStudent.get(r.id))<threshold),trend=[...byDay].sort(([a],[b])=>a.localeCompare(b)).map(([day,c])=>local(day,day,'Submitted',[day,c.P,c.L,c.A,pct(c)],[drill('review-day',day,'View daily rolls')])),counts=[...byDay.values()].reduce((a,c)=>({P:a.P+c.P,L:a.L+c.L,A:a.A+c.A}),empty()),drafts=(vm.views.drafts?.rows||[]).filter(r=>(!s.date||r.date===s.date)&&(!s.from||!r.date||r.date>=s.from)&&(!s.to||!r.date||r.date<=s.to)&&(!r.meta?.classCode?!(s.classFilter||s.subject||s.student||s.year):classSet.has(r.meta.classCode))&&(!r.meta?.studentIds||!(s.student||s.year)||r.meta.studentIds.some(id=>eligible.has(id))));
 const headers=['Class','Present','Late','Absent','Attendance'],views={...vm.views,daily:view('Daily Attendance',['Date','Class','Period','Status','Present','Late','Absent'],rolls,true),classes:view('Class Attendance',headers,classRows,true),students:view('Student Attendance',['Student',...headers.slice(1)],studentRows,true),missing:view('Missing Rolls',['Date','Class','Period','Status','Present','Late','Absent'],rolls.filter(r=>r.status==='Not submitted'),true),trends:view('Trends',['School day','Present','Late','Absent','Attendance'],trend,true),below:view('Below '+threshold+'%',['Student',...headers.slice(1)],below,true)};
 if(vm.views.drafts)views.drafts={...vm.views.drafts,rows:drafts};
 const metricLinks=[{tab:'students'},{tab:'daily'},{tab:'daily'},{tab:'daily'},{tab:'daily',status:'Submitted'},{tab:'missing'},{tab:'below'}];
 return {...vm,reviewResolved:true,views,metrics:[['Attendance',pct(counts)],['Present',counts.P],['Absent',counts.A],['Late',counts.L],['Rolls submitted',rolls.filter(r=>r.status==='Submitted').length],['Rolls outstanding',views.missing.rows.length],['Below '+threshold+'%',below.length],...(vm.views.drafts?[[vm.views.drafts.label,drafts.length]]:[])],metricLinks:[...metricLinks,...(vm.views.drafts?[{tab:'drafts'}]:[])],trendRows:trend,reviewNote:'Rates use recorded eligible Present, Late and Absent marks only; Late counts as present. Missing, pending, conflicting and unrecorded marks are excluded. The threshold is a review filter, not a change to school alert settings.'};
}
function serviceReview(vm,s){
 if(vm.reportData)return reportReview(vm,s);
 if(vm.attendanceData)return attendanceReview(vm,s);if(!vm.filterOptions||vm.reviewResolved)return vm;
 const count=key=>matching(vm.views[key]||{rows:[]},s).length;
 if(vm.kind==='movements')return {...vm,reviewResolved:true,metrics:[['Currently out',count('active')],['Returned',matching(vm.views.history,{...s,status:'Returned'}).length],['Passes',count('history')],['Exceptions',count('exceptions')]],metricLinks:[{tab:'active'},{tab:'history',status:'Returned'},{tab:'history'},{tab:'exceptions'}]};
 if(vm.kind==='support')return {...vm,reviewResolved:true,reviewNote:'Recently resolved uses recorded resolution timestamps over seven Brisbane calendar days. Undated completed records remain in Resolved records.',metrics:[['Open referrals',count('open')],['Assigned records',count('assigned')],['Outstanding follow-ups',count('outstanding')],['Overdue work',count('overdue')],['Recently resolved',count('recent')]],metricLinks:[{tab:'open'},{tab:'assigned'},{tab:'outstanding'},{tab:'overdue'},{tab:'recent'}]};return vm;
}
function reviewControls(vm,s){
 if(['seating','destinations'].includes(s.tab)||!vm.attendanceData&&!vm.filterOptions&&!vm.reportData)return '';
 const select=(key,label,options)=>'<label>'+esc(label)+'<select '+(['student','issuer','owner','classFilter'].includes(key)?'data-smart-select="'+(key==='student'?'student':key==='classFilter'?'class':'staff')+'" ':'')+'data-service-filter="'+key+'"><option value="">All authorised '+esc(label.toLowerCase())+'</option>'+options.map(x=>{const [value,text]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(value)+'" '+(String(s[key])===String(value)?'selected':'')+'>'+esc(text)+'</option>'}).join('')+'</select></label>';
 const values=xs=>[...new Set(xs.filter(x=>x!==undefined&&x!==null&&x!==''))].sort((a,b)=>String(a).localeCompare(String(b),'en-AU',{numeric:true}));
 let options=vm.filterOptions||{};
 if(vm.attendanceData||vm.reportData?.attendance){const d=vm.attendanceData||vm.reportData.attendance;options={year:values(d.students.map(p=>p.year)).map(y=>[String(y),Number(y)===0?'Prep':'Year '+y]),subject:values(d.classes.map(c=>c.subject)),classFilter:values(d.classes.map(c=>c.code)),student:d.students.map(p=>[p.id,p.name+' · '+p.id])}}
 const hasRange=!!vm.reportData||!!vm.attendanceData||Object.values(vm.views||{}).some(v=>v.rows.some(r=>validDate(r.date)));
 return (vm.reportData?'<div class="rf-service-controls" aria-label="Report period shortcuts"><button type="button" data-report-period="7">Last 7 days</button><button type="button" data-report-period="30">Last 30 days</button><button type="button" data-report-period="all">All recorded dates</button></div>':'')+'<div class="rf-service-controls rf-service-review-filters" aria-label="Service review filters">'+(vm.attendanceData?'<label>School day<input type="date" data-service-filter="date" value="'+esc(s.date)+'"></label>':'')+(hasRange?'<label>From<input type="date" data-service-filter="from" value="'+esc(s.from||(vm.reportData?reportPeriod(vm,s).start:''))+'"></label><label>To<input type="date" data-service-filter="to" value="'+esc(s.to||(vm.reportData?reportPeriod(vm,s).end:''))+'"></label>':'')+Object.entries(options).map(([key,opts])=>select(key,({year:'Year',subject:'Subject',classFilter:'Class',student:'Student',destination:'Destination',issuer:'Issuing staff',owner:'Owner',priority:'Priority',category:'Category',role:'Assigned role',actor:'User',eventAction:'Action',recordType:'Record type'})[key]||key,opts)).join('')+(vm.attendanceData?'<label>Attendance threshold (%)<input type="number" min="1" max="100" step="1" data-service-filter="threshold" value="'+esc(s.threshold||90)+'"></label>':'')+'<button type="button" data-service-clear>Clear review filters</button></div>'+(s.from&&s.to&&s.from>s.to?'<p role="alert">From must be on or before To.</p>':'');
}
function trendChart(rows){
 if(!rows?.length)return '<p>No eligible submitted marks in this selection.</p>';
 const data=rows.slice(-30),width=600,step=width/data.length;
 return '<figure class="rf-service-trend"><figcaption>Recorded daily attendance · latest '+data.length+' recorded days · 0–100%</figcaption><svg viewBox="0 0 600 125" role="img" aria-label="Daily attendance percentages; exact values and daily drill-down are in the Trends table">'+data.map((r,i)=>{const rate=Number.parseFloat(r.cells[4])||0;return '<rect x="'+(i*step+1)+'" y="'+(105-rate)+'" width="'+Math.max(1,step-2)+'" height="'+rate+'"><title>'+esc(r.date+' · '+r.cells[4])+'</title></rect>'}).join('')+'<path d="M0 105H600" fill="none" stroke="currentColor"/></svg></figure>';
}
function comparisonChart(rows){
 const pairs=rows.filter(r=>r.id!=='marks'&&Number.isFinite(parseFloat(r.cells[1]))&&Number.isFinite(parseFloat(r.cells[2])));
 if(!pairs.length)return '<p>No comparable recorded values for this selection.</p>';
 return '<figure class="rf-service-trend"><figcaption>Current and previous periods. Each measure has its own scale; exact values and units are in the comparison table.</figcaption>'+pairs.map(r=>{const a=Math.max(0,parseFloat(r.cells[1])),b=Math.max(0,parseFloat(r.cells[2])),max=r.id==='attendance'?100:Math.max(a,b,1);return '<div class="rf-comparison-pair"><strong>'+esc(r.cells[0])+'</strong><svg viewBox="0 0 600 65" role="img" aria-label="'+esc(r.cells[0]+': current '+r.cells[1]+', previous '+r.cells[2])+'"><text x="0" y="19">Current</text><rect x="90" y="4" width="'+(a/max*500)+'" height="20"/><text x="0" y="49">Previous</text><rect class="rf-comparison-previous" x="90" y="34" width="'+(b/max*500)+'" height="20"/></svg></div>'}).join('')+'</figure>';
}
function matching(view,s){return (view.rows||[]).filter(r=>rowMatches(r,s))}
const csvCell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
function csv(headers,rows){return '\uFEFF'+[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'}
function tabs(vm){return [['overview','Overview'],...(vm.officeAttendance?.writable&&vm.exceptionQueue?[['unexplained','Unexplained absences'],['oneschool-transfer','OneSchool transfer']]:[]),...(vm.exceptionQueue?[['exceptions','Exceptions']]:[]),['workflows',vm.workflowLabel||'Current workflows'],...Object.entries(vm.views||{}).map(([id,v])=>[id,v.label]),...(vm.seating?[['seating','Seating plans']]:[])]}
const movementTabs=[['active','Live'],['history','History'],['destinations','Destinations']];
function serviceTabs(vm){
 if(vm.movementWorkspace)return movementTabs.filter(([id])=>vm.views[id]);
 if(vm.staffUpdates)return [['all','All updates'],['action','Needs attention'],['notices','Notices'],...(vm.staffUpdates.manage?[['workflows','Manage updates']]:[])];
 return tabs(vm);
}
const staffUpdateFilters={attendance:'Attendance',workforce:'Workforce',movements:'Student movements',support:'Student support',urgent:'Urgent',unacknowledged:'Unacknowledged'};
function staffUpdateRows(vm,filter=''){
 return ['all','notices','updates'].flatMap(key=>vm.views[key]?.rows||[])
  .filter(row=>{
   const detail=row.meta.update;
   if(!staffUpdateFilters[filter])return true;
   if(filter==='urgent')return detail.status==='Urgent';
   if(filter==='unacknowledged')return detail.task&&!detail.acknowledged;
   return detail.categoryKey===filter;
  })
  .sort((a,b)=>b.date.localeCompare(a.date)||String(b.meta.update.at||'').localeCompare(String(a.meta.update.at||'')));
}
const staffUpdateDay=new Intl.DateTimeFormat('en-AU',{weekday:'long',day:'numeric',month:'long',timeZone:'Australia/Brisbane'});
function staffUpdateDate(date){return validDate(date)?staffUpdateDay.format(new Date(date+'T12:00:00Z')):''}
const needsStaffAttention=row=>row.meta.update.task||row.meta.update.roomChange&&!row.meta.update.acknowledged;
function staffUpdateFeed(vm,s){
 if(s.tab==='workflows')return '';
 const feed=staffUpdateRows(vm,s.staffUpdateFilter),more='<button type="button" data-service-more>Show more updates</button>';
 const section=(label,rows)=>rows.length?'<section class="rf-update-group"><h3>'+label+'</h3><div class="rf-update-list">'+rows.map(row=>{
  const update=row.meta.update,status=update.status||(update.acknowledged?'Acknowledged':update.roomChange?'Please acknowledge':'');
  const label=update.task?'Review issue':update.roomChange?'View change':update.notice?'Read notice':'View update';
  return '<article class="rf-update-row'+(needsStaffAttention(row)?' rf-update-priority':'')+'"><div><small>'+esc(update.category)+(status?' · '+esc(status):'')+'</small><h4>'+esc(update.title)+'</h4><p>'+esc(update.summary||staffUpdateDate(row.date))+'</p></div><button type="button" data-staff-update="'+esc(row.id)+'" aria-label="'+esc(label+' — '+update.title)+'">'+label+'</button></article>';
 }).join('')+'</div></section>':'';
 const priority=feed.filter(needsStaffAttention);
 if(s.tab==='action')return (section('Needs attention',priority.slice(0,s.limit))||UI.state({title:'Nothing needs attention'}))+(priority.length>s.limit?more:'');
 if(s.tab==='notices'){
  const notices=feed.filter(row=>row.meta.update.notice);
  return (section('Notices',notices.slice(0,s.limit))||UI.state({title:'No staff notices'}))+(notices.length>s.limit?more:'');
 }
 const recent=feed.filter(row=>!needsStaffAttention(row));
 return (section('Needs attention',priority.slice(0,s.limit))+section('Recent updates',recent.slice(0,s.limit))||UI.state({title:'No staff updates'}))+
  (priority.length>s.limit||recent.length>s.limit?more:'');
}
function staffUpdateChrome(vm,s,hasPageHeading){
 const list=serviceTabs(vm);
 if(!list.some(([id])=>id===s.tab))s.tab='all';
 const count=staffUpdateRows(vm,s.staffUpdateFilter).filter(needsStaffAttention).length,filter=staffUpdateFilters[s.staffUpdateFilter];
 return '<section class="rf-service-bar rf-staff-updates-bar"><div class="rf-service-heading">'+(hasPageHeading?'':'<h2>Staff updates</h2>')+'<span>'+esc(staffUpdateDate(vm.today))+'</span>'+
  (filter?'<button type="button" class="rf-staff-updates-refresh" data-staff-update-clear aria-label="Clear '+esc(filter)+' filter">'+esc(filter)+' ×</button>':'')+(vm.staffUpdates.refresh?'<button type="button" class="rf-staff-updates-refresh" data-act="refresh-alerts">Refresh updates</button>':'')+'</div>'+
  '<div class="rf-service-tabs" role="tablist" aria-label="Staff updates sections">'+list.map(([id,label])=>'<button type="button" role="tab" data-service-tab="'+id+'" id="rf-service-tab-'+id+'" aria-controls="'+(id==='workflows'?'rf-service-workflow-panel':'rf-service-panel')+'" aria-selected="'+(s.tab===id)+'" tabindex="'+(s.tab===id?0:-1)+'">'+label+(id==='action'&&count?' <span class="rf-update-count">'+count+'</span>':'')+'</button>').join('')+'</div></section>'+
  '<section id="rf-service-panel" role="tabpanel" aria-labelledby="rf-service-tab-'+s.tab+'" class="rf-service-results rf-staff-updates-feed" data-service-results '+(s.tab==='workflows'?'hidden':'')+'>'+staffUpdateFeed(vm,s)+'</section>';
}
function openStaffUpdate(host,row){
 const dialog=host.querySelector('[data-staff-update-dialog]');
 const detail=row.meta.update;
 dialog.innerHTML='<div class="rf-update-dialog-head"><div><small>'+esc(detail.category)+'</small><h2 id="rf-update-dialog-title">'+esc(detail.title)+'</h2></div><button type="button" data-staff-update-close aria-label="Close update">×</button></div>'+
  '<p class="rf-update-meta">'+esc([staffUpdateDate(row.date),detail.status,detail.acknowledged?'Acknowledged':''].filter(Boolean).join(' · '))+'</p>'+
  '<p class="rf-update-detail">'+esc(detail.detail||detail.summary||'')+'</p>'+
  '<footer class="rf-update-dialog-footer"><button type="button" data-staff-update-close>Close</button>'+row.actions.map(a=>'<button type="button" data-service-action="'+esc(a.id)+'" data-service-target="'+esc(a.target||row.id)+'">'+esc(a.id==='review-issue'?'Open workspace':a.label)+'</button>').join('')+'</footer>';
 dialog.setAttribute('aria-labelledby','rf-update-dialog-title');
 dialog.dataset.updateId=row.id;
 dialog.showModal();
}
function movementTabMarkup(tabs,s){
 return '<div class="rf-service-tabs rf-movement-tabs" role="tablist" aria-label="Student Movements sections">'+tabs.map(([id,label])=>'<button type="button" role="tab" data-service-tab="'+id+'" id="rf-service-tab-'+id+'" aria-controls="rf-service-panel" aria-selected="'+(id===s.tab)+'" tabindex="'+(id===s.tab?0:-1)+'">'+label+'</button>').join('')+'</div>';
}
function movementControls(vm,s){
 const search=label=>UI.finderSearch({id:'rf-movement-query',label,placeholder:label+'…',query:s.query,queryAttribute:'data-service-filter="query"'});
 const date=(key,label)=>'<label>'+label+'<input type="date" data-service-filter="'+key+'" value="'+esc(s[key])+'"></label>';
 const select=(key,label,options)=>'<label>'+label+'<select '+({student:'data-smart-select="student" ',classFilter:'data-smart-select="class" ',issuer:'data-smart-select="staff" '}[key]||'')+'data-service-filter="'+key+'"><option value="">All</option>'+options.map(([value,text])=>'<option value="'+esc(value)+'"'+(s[key]===value?' selected':'')+'>'+esc(text)+'</option>').join('')+'</select></label>';
 if(s.tab==='active'){
  const n=vm.views.active.rows.length,exceptions=vm.views.exceptions.rows.length;
  return '<div class="rf-movement-toolbar rf-service-controls">'+(n?'<h2>'+n+' student'+(n===1?'':'s')+' currently out</h2>':'')+(vm.movementWorkspace.schoolwide?'<span class="rf-movement-scope">School-wide</span>':'')+(n?search('Search students'):'')+(exceptions?'<button type="button" class="rf-movement-exception" data-movement-exceptions>Exceptions ('+exceptions+')</button>':'')+'</div>';
 }
 if(s.tab==='destinations')return vm.movementWorkspace.manageDestinations?'':'<div class="rf-movement-toolbar rf-service-controls">'+search('Search destinations')+'</div>';
 const options=vm.filterOptions||{},keys=[['student','Student'],['classFilter','Class'],['destination','Destination'],['issuer','Issuing staff']];
 const filterCount=keys.filter(([key])=>s[key]).length+Number(Boolean(s.status))+Number(Boolean(s.movementExceptions));
 return '<div class="rf-movement-toolbar rf-service-controls">'+search('Search history')+date('from','From')+date('to','To')+'<button type="button" data-service-clear>Clear filters</button></div>'+
  '<details class="rf-movement-history-filters" data-movement-filters'+((s.movementFiltersOpen??Boolean(filterCount))?' open':'')+'><summary>More filters'+(filterCount?' ('+filterCount+')':'')+'</summary><div class="rf-service-controls">'+
  keys.map(([key,label])=>select(key,label,options[key]||[])).join('')+select('status','Status',[['Out','Currently out'],['Returned','Returned']])+
  '<label class="rf-movement-checkbox"><input type="checkbox" data-movement-exception-filter'+(s.movementExceptions?' checked':'')+'> Exceptions only</label></div></details>'+
  (s.from&&s.to&&s.from>s.to?'<p role="alert">From must be on or before To.</p>':'');
}
function movementResult(vm,s){
 const v=vm.views[s.tab];
 if(!v||s.tab==='destinations'&&vm.movementWorkspace.manageDestinations)return '';
 const filters=s.tab==='active'||s.tab==='destinations'?{query:s.query}:{...s};
 const rows=matching(v,filters).filter(r=>s.tab!=='history'||!s.movementExceptions||r.meta.flagged);
 if(s.tab==='active'&&!rows.length)return UI.state({title:v.rows.length?'No students match your search':'No students currently out'});
 const showActions=s.tab==='history'||v.rows.some(r=>r.actions.length);
 const actions=r=>{
  const buttons=r.actions.map(a=>'<button type="button" data-service-action="'+esc(a.id)+'" data-service-target="'+esc(a.target||r.id)+'">'+esc(a.label)+'</button>');
  if(s.tab==='history'){
   if(vm.profileStudentIds?.includes(r.meta.studentId))buttons.push('<button type="button" data-service-profile="'+esc(r.meta.studentId)+'">Student profile</button>');
   if(vm.movementWorkspace.legacyDay)buttons.push('<button type="button" data-rf-view-day="'+esc(r.meta.studentId)+'" data-rf-view-date="'+esc(r.date)+'">View in template</button>');
  }
  return buttons.join(' ')||'—';
 };
 const displayed=rows.slice(0,s.limit),live=s.tab==='active';
 const rowsHtml=displayed.map(r=>{
  const cells=r.cells.map(esc);
  if(live&&r.ownPass)cells[0]+=' <small class="rf-movement-own-label">Your pass</small>';
  return showActions?[...cells,actions(r)]:cells;
 });
 return UI.table({headers:[...v.headers,...(showActions?['Action']:[])],label:v.label,rowsHtml,rowClasses:live?displayed.map(r=>r.ownPass?'rf-movement-own-pass':''):[]})+
  (rows.length>s.limit?'<button type="button" data-service-more>Show more records</button>':'');
}
function movementChrome(vm,s,hasPageHeading){
 if(s.tab==='exceptions'){s.tab='history';s.movementExceptions=true}
 const availableTabs=serviceTabs(vm);
 if(!availableTabs.some(([id])=>id===s.tab))s.tab='active';
 const showIssue=vm.movementWorkspace.canIssue;
 return '<section class="rf-service-bar rf-movement-chrome">'+(hasPageHeading?'':'<h2>↔ Student Movements</h2>')+
  '<div class="rf-movement-navigation">'+movementTabMarkup(availableTabs,s)+
  (showIssue?'<button type="button" class="rf-movement-issue" data-movement-issue aria-haspopup="dialog" aria-controls="rf-service-workflow-panel" aria-expanded="'+Boolean(s.movementIssueOpen)+'">+ Issue pass</button>':'')+
  '</div></section><section id="rf-service-panel" class="rf-service-results rf-movement-results" role="tabpanel" aria-labelledby="rf-service-tab-'+s.tab+'">'+
  movementControls(vm,s)+'<div data-service-results>'+movementResult(vm,s)+'</div></section>';
}
const attendanceMovementTypes={arrival:'Late arrival',departure:'Early departure'};
const attendanceMovementTimeValid=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
function attendanceMovementTime(value){
 const [hour,minute]=value.split(':');
 return (Number(hour)%12||12)+':'+minute+(Number(hour)<12?' am':' pm');
}
function attendanceMovementLessons(lessons,kind,time){
 if(!attendanceMovementTimeValid(time)||!Object.hasOwn(attendanceMovementTypes,kind))return [];
 return [...new Map(lessons.filter(l=>attendanceMovementTimeValid(l.start)&&attendanceMovementTimeValid(l.end)&&
  (kind==='arrival'?l.start<time:l.end>time)).map(lesson=>[lesson.id,lesson])).values()].sort((a,b)=>a.start.localeCompare(b.start)||a.code.localeCompare(b.code));
}
function attendanceMovementRecord(records,fields,access){
 if(!access?.actor||!access.students.some(p=>p.id===fields.student))throw Error('Select a student available to the attendance office.');
 const {kind,time,student}=fields,reason=String(fields.reason||'').trim();
 if(!Object.hasOwn(attendanceMovementTypes,kind)||!attendanceMovementTimeValid(time))throw Error('Enter a valid arrival or departure time.');
 if(!reason||reason.length>500)throw Error('Enter a reason of up to 500 characters.');
 if(records.some(r=>r.date===access.today&&r.student===student&&r.kind===kind&&r.time===time))throw Error('This arrival or departure is already recorded.');
 return {id:access.id,date:access.today,student,kind,time,reason,actor:access.actor,createdAt:access.now,
  lessons:attendanceMovementLessons(access.lessons(student),kind,time).map(({id,label})=>({id,label}))};
}
function attendanceMovementNotes(records,date,lessonId){
 const notes=new Map();
 for(const r of records){
  if(r.date!==date||!attendanceMovementTimeValid(r.time)||!Object.hasOwn(attendanceMovementTypes,r.kind)||!r.lessons?.some(l=>l.id===lessonId))continue;
  const label=(r.kind==='arrival'?'Arrived at ':'Left at ')+attendanceMovementTime(r.time);
  if(!notes.has(r.student))notes.set(r.student,[]);
  notes.get(r.student).push(label);
 }
 return notes;
}
function attendanceMovementBadge(notes,id){
 const values=notes.get(id);
 return values?.length?'<span class="rf-roll-movement-note">'+values.map(esc).join(' · ')+'</span>':'';
}
function mountAttendanceMovements(root,get,save){
 const toolbar=root.querySelector('.rf-movement-navigation'),initial=get();
 if(!toolbar||!initial||toolbar.querySelector('[data-attendance-movement]'))return;
 toolbar.insertAdjacentHTML('beforeend','<div class="rf-attendance-movement-actions">'+Object.entries(attendanceMovementTypes).map(([id,label])=>
  '<button type="button" class="rf-ui-button" data-attendance-movement="'+id+'" aria-haspopup="dialog">'+label+'</button>').join('')+'</div>');
 const register=document.createElement('details');register.className='rf-attendance-movement-register';
 register.innerHTML='<summary>Arrivals and departures</summary><label>School day <input type="date" data-attendance-movement-day value="'+esc(initial.today)+'" required></label><div data-attendance-movement-rows></div>';
 toolbar.closest('.rf-movement-chrome').after(register);
 const dialog=document.createElement('dialog');dialog.className='rf-ui-dialog rf-attendance-movement-editor';dialog.setAttribute('aria-labelledby','rf-attendance-movement-title');
 register.after(dialog);
 const day=register.querySelector('[data-attendance-movement-day]');
 function paintRegister(){
  const current=get();if(!current)return;
  const rows=current.records.filter(r=>r.date===day.value).slice().sort((a,b)=>b.time.localeCompare(a.time));
  register.querySelector('[data-attendance-movement-rows]').innerHTML=UI.table({headers:['Student','Event','Time','Reason','Affected periods'],label:'Arrivals and departures',
   rowsHtml:rows.map(r=>[current.name(r.student),attendanceMovementTypes[r.kind],attendanceMovementTime(r.time),r.reason,r.lessons.map(l=>l.label).join(' · ')||'No timetabled periods'].map(esc)),
   empty:'No arrivals or departures recorded for this day.'});
 }
 day.addEventListener('change',paintRegister);paintRegister();
 let opener;
 toolbar.querySelector('.rf-attendance-movement-actions').addEventListener('click',event=>{
  const button=event.target.closest('[data-attendance-movement]'),current=button&&get();if(!current)return;
  const kind=button.dataset.attendanceMovement;
  opener=button;
  dialog.innerHTML='<header class="rf-ui-header"><div class="rf-ui-header-copy"><h2 id="rf-attendance-movement-title">'+attendanceMovementTypes[kind]+'</h2></div>'+
   '<button type="button" class="rf-ui-close" data-attendance-movement-close aria-label="Close">×</button></header>'+
   '<form class="rf-ui-stack" data-attendance-movement-form="'+kind+'"><label class="rf-ui-field">Student<select name="student" data-smart-select="student" data-smart-min="1" required><option value="">Choose student</option>'+
   current.students.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name+' · '+p.id)+'</option>').join('')+'</select></label>'+
   '<label class="rf-ui-field">'+(kind==='arrival'?'Arrival time':'Departure time')+'<input type="time" name="time" value="'+esc(current.time)+'" required></label>'+
   '<label class="rf-ui-field">Reason<textarea name="reason" maxlength="500" rows="2" required></textarea></label>'+
   '<section class="rf-ui-context"><strong>Affected periods</strong><p data-attendance-movement-preview aria-live="polite">Choose a student and time.</p></section>'+
   '<p role="alert" data-attendance-movement-error></p><footer class="rf-ui-footer"><button type="button" class="rf-ui-button" data-attendance-movement-close>Cancel</button><button type="submit" class="rf-ui-button rf-ui-button--primary">Save '+(kind==='arrival'?'arrival':'departure')+'</button></footer></form>';
  dialog.showModal();
 });
 const preview=()=>{
  const form=dialog.querySelector('form'),current=get(),student=form?.elements.student.value,time=form?.elements.time.value;
  if(!form)return;
  if(!current||!student||!attendanceMovementTimeValid(time)){form.querySelector('[data-attendance-movement-preview]').textContent='Choose a student and time.';return}
  const lessons=attendanceMovementLessons(current.lessons(student),form.dataset.attendanceMovementForm,time);
  form.querySelector('[data-attendance-movement-preview]').textContent=lessons.map(l=>l.label).join(' · ')||'No timetabled periods are affected.';
 };
 dialog.addEventListener('input',preview);
 dialog.addEventListener('change',preview);
 dialog.addEventListener('click',e=>{if(e.target.closest('[data-attendance-movement-close]'))dialog.close()});
 dialog.addEventListener('close',()=>opener?.focus({preventScroll:true}));
 dialog.addEventListener('submit',e=>{
  if(!e.target.matches('[data-attendance-movement-form]'))return;
  e.preventDefault();e.stopPropagation();
  try{
   const form=e.target,current=get();if(!current)throw Error('Arrival and departure recording is available to attendance officers only.');
   save({...Object.fromEntries(new FormData(form)),kind:form.dataset.attendanceMovementForm});
   dialog.close();day.value=current.today;register.open=true;paintRegister();
  }catch(error){dialog.querySelector('[data-attendance-movement-error]').textContent=error.message}
 });
}
function movementEditors(workflow,wrapper,s){
 const issue=workflow.querySelector('[data-movement-issue-editor]');
 const day=workflow.querySelector('[data-movement-day-editor]');
 const destinations=workflow.querySelector('[data-movement-destination-editor]');
 workflow.replaceChildren(...(issue?[issue]:[]));
 workflow.removeAttribute('role');
 workflow.removeAttribute('aria-labelledby');
 workflow.classList.add('rf-movement-editor','rf-ui-dialog','rf-ui-stack');
 workflow.setAttribute('aria-labelledby','rf-movement-issue-title');
 workflow.insertAdjacentHTML('afterbegin','<header class="rf-ui-header"><span class="rf-ui-icon" aria-hidden="true">↔</span><div class="rf-ui-header-copy"><h2 id="rf-movement-issue-title" tabindex="-1">Issue a pass</h2></div><button type="button" class="rf-ui-close" aria-label="Close" data-movement-close>×</button></header>');
 if(issue){
  const form=issue.querySelector('form');
  const submit=issue.querySelector('button[type=submit],#movement button:not([type]),#movementIssueButton');
  if(form){
   issue.querySelector('h2')?.remove();
   form.classList.add('rf-ui-stack');
   for(const label of form.querySelectorAll('label'))label.classList.add('rf-ui-field');
  }
  const host=form||workflow;
  host.insertAdjacentHTML('beforeend','<p class="rf-movement-message" role="alert" data-movement-message></p><footer class="rf-ui-footer"><button type="button" class="rf-ui-button" data-movement-close>Cancel</button></footer>');
  if(submit){
   submit.classList.remove('btn','green');
   submit.classList.add('rf-ui-button','rf-ui-button--primary');
   host.querySelector('.rf-ui-footer').append(submit);
  }
 }
 function dismiss(){
  s.movementIssueOpen=false;
  workflow.close();
  const trigger=wrapper.querySelector('[data-movement-issue]');
  trigger?.setAttribute('aria-expanded','false');
  trigger?.focus({preventScroll:true});
 }
 workflow.addEventListener('click',event=>{
  if(event.target.closest('[data-movement-close]'))dismiss();
 });
 workflow.addEventListener('cancel',event=>{
  event.preventDefault();
  dismiss();
 });
 if(day){
  const review=workflow.ownerDocument.createElement('details');
  review.className='rf-service-results rf-movement-day';
  review.dataset.movementDay='';
  review.innerHTML='<summary>Student movements by period</summary>';
  review.open=Boolean(s.movementDayOpen);
  review.append(day);wrapper.append(review);
 }
 if(destinations){
  destinations.classList.add('rf-movement-destination-editor');
  wrapper.append(destinations);
 }
}
function showMovementEditors(wrapper,flow,s){
 const results=wrapper.querySelector('#rf-service-panel');
 if(!flow.isConnected)wrapper.append(flow);
 if(s.movementIssueOpen&&!flow.open){
  flow.showModal();
  (flow.querySelector('#movementStudentSearch')||flow.querySelector('#rf-movement-issue-title')).focus({preventScroll:true});
 }
 for(const [selector,tab] of [['[data-movement-day]','history'],['[data-movement-destination-editor]','destinations']]){
  const editor=wrapper.querySelector(selector);
  if(editor){editor.hidden=s.tab!==tab;results.append(editor)}
 }
}
function seating(vm,s){
 const classes=vm.seating.classes||[];if(!classes.some(c=>c.code===s.classCode))s.classCode=classes[0]?.code||'';
 const c=classes.find(c=>c.code===s.classCode);if(!c)return UI.state({kind:'restricted',title:'No complete class roster available',message:'Seating plans require access to every student in the class.'});
 const roster=c.students,allowed=new Set(roster.map(p=>p.id)),saved=c.plan,stamp=JSON.stringify([c.code,roster.map(p=>p.id),saved?.updatedAt,saved?.order]);
 if(stamp!==s.seatStamp){s.seatStamp=stamp;s.seatOrder=[...(saved?.order||[])].filter(id=>allowed.has(id));for(const p of roster)if(!s.seatOrder.includes(p.id))s.seatOrder.push(p.id);s.columns=saved?.columns||5;s.seatSelected=''}
 const editable=!!c.canEdit;
 return (s.recordFilter?'<p role="status">Selected record: '+esc(s.recordFilter.label)+'</p>':'')+'<div class="rf-service-controls"><label>Class<select data-service-seat-class>'+classes.map(x=>'<option value="'+esc(x.code)+'" '+(x.code===c.code?'selected':'')+'>'+esc(x.code)+'</option>').join('')+'</select></label><label>Columns<select data-service-columns '+(!editable?'disabled':'')+'>'+[2,3,4,5,6,7,8].filter(n=>n>=(vm.seating.minColumns||2)).map(n=>'<option '+(n===Number(s.columns)?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'+(editable?'<button type="button" data-service-seat-reset>Reset alphabetical</button><button type="button" data-service-seat-save>Save seating plan</button>':'')+'</div><p>'+esc(saved?'Saved seating plan'+(saved.ownerName?' · '+saved.ownerName:''):'Alphabetical preview · no seating plan saved')+'</p>'+(editable?'<p>Select two students to swap their seats, then save.</p>':'<p>Read-only view within your current responsibility.</p>')+'<div class="rf-service-front">Front of classroom</div><div class="rf-service-seats" role="region" tabindex="0" aria-label="Seating plan; scroll horizontally to review all seats" style="--seat-columns:'+Math.max(2,Math.min(8,Number(s.columns)))+'">'+s.seatOrder.map((id,i)=>{const p=roster.find(p=>p.id===id);return '<button type="button" data-service-seat="'+esc(id)+'" aria-pressed="'+(s.seatSelected===id)+'" '+(!editable?'disabled':'')+'><small>Seat '+(i+1)+'</small><strong>'+esc(p?.name||id)+'</strong></button>'}).join('')+'</div>';
}
function controls(vm,s){
 const view=vm.views?.[s.tab];if(!view)return '';
 const statuses=[...new Set(view.rows.map(r=>r.status).filter(Boolean))].sort();
 return '<div class="rf-service-controls">'+UI.finderSearch({id:'rf-service-query-'+vm.kind,label:'Search '+view.label.toLowerCase(),placeholder:'Search records…',query:s.query,queryAttribute:'data-service-filter="query"'})+(!vm.attendanceData&&view.rows.some(r=>r.date)?'<label>Date<input type="date" data-service-filter="date" value="'+esc(s.date)+'"></label>':'')+(statuses.length?'<label>Status<select data-service-filter="status"><option value="">All statuses</option>'+statuses.map(v=>'<option '+(s.status===v?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>':'')+'<button type="button" data-service-clear>Clear filters</button></div>';
}
function result(vm,s){
 if(vm.staffUpdates)return staffUpdateFeed(vm,s);
 if(s.tab==='oneschool-transfer'&&vm.officeAttendance?.writable&&vm.exceptionQueue)return transferResult(vm,s);
 if(s.tab==='unexplained'&&vm.officeAttendance?.writable&&vm.exceptionQueue)return followupResult(vm,s);
 if(s.tab==='exceptions'&&vm.exceptionQueue)return exceptionResult(vm,s);
 if(vm.movementWorkspace)return movementResult(vm,s);
 vm=serviceReview(vm,s);
 if(s.tab==='seating')return seating(vm,s);
 if(s.tab==='students'&&hasAbsenceRecord(vm,s))return absenceHistory(vm,s);
 const v=vm.views?.[s.tab];if(!v)return '';
 const catalogue=vm.kind==='movements'&&s.tab==='destinations',rows=matching(v,catalogue?{...s,from:'',to:'',date:'',year:'',subject:'',classFilter:'',student:'',destination:'',issuer:'',owner:'',priority:'',recordFilter:null}:s),body=rows.slice(0,s.limit).map(r=>[...r.cells.map(esc),...(v.actions?[((r.actions||[]).map(a=>'<button type="button" data-service-action="'+esc(a.id)+'" data-service-target="'+esc(a.target||r.id)+'">'+esc(a.label)+'</button>').join(' ')+(r.meta?.studentId&&vm.profileStudentIds?.includes(r.meta.studentId)?' <button type="button" data-service-profile="'+esc(r.meta.studentId)+'">Student profile</button>':'')||'—')]:[])]);
 return (vm.reportData?'<div class="rf-report-caption"><h2>'+esc(vm.title)+' · '+esc(v.label)+'</h2><p>'+esc(vm.contextLabel)+'</p><p>'+esc(vm.reviewNote)+'</p><p>Filters: '+esc(['year','subject','classFilter','student','query','status'].filter(k=>s[k]).map(k=>k+': '+s[k]).join(' · ')||'All authorised records')+'</p></div>':'')+(catalogue?'<p>Current configured destinations. Pass-history filters do not change this list.</p>':'')+(s.tab==='trends'?trendChart(vm.trendRows):'')+(vm.reportData&&s.tab==='comparison'?comparisonChart(rows):'')+'<p role="status">Showing '+Math.min(rows.length,s.limit)+' of '+rows.length+' matching records.'+(v.download?' CSV includes all matching records; print includes displayed records.':'')+'</p>'+UI.table({headers:[...v.headers,...(v.actions?['Action']:[])],rowsHtml:body,label:v.label})+(rows.length>s.limit?'<button type="button" data-service-more>Show more records</button>':'')+(v.download&&rows.length?'<button type="button" data-service-download>'+esc(v.downloadLabel||'Download authorised class list CSV')+'</button><button type="button" data-service-print>Print displayed records</button>':'');
}
function chrome(vm,s,hasPageHeading){
 if(vm.staffUpdates)return staffUpdateChrome(vm,s,hasPageHeading);
 if(vm.movementWorkspace)return movementChrome(vm,s,hasPageHeading);
 if(!['exceptions','unexplained','oneschool-transfer'].includes(s.tab)||!vm.exceptionQueue)vm=serviceReview(vm,s);
 const list=tabs(vm);if(!list.some(([id])=>id===s.tab))s.tab='overview';
 const directory=s.tab==='overview'&&!vm.summaryInWorkflow&&vm.directory?.length?'<div class="rf-service-controls rf-service-directory"><label>Search authorised records<select data-service-directory><option value="">Find a student, staff member, class or room…</option>'+vm.directory.map(x=>'<option value="'+esc(x.key)+'">'+esc(x.label+' · '+x.detail)+'</option>').join('')+'</select></label></div>':'';
 const quick=s.tab==='overview'&&!vm.summaryInWorkflow&&vm.quickActions?.length?'<div class="rf-service-quick" aria-label="Quick access">'+vm.quickActions.map((a,i)=>'<button type="button" data-service-quick="'+i+'">'+esc(a.label)+'</button>').join('')+'</div>':'';
 return '<section class="rf-service-bar"><div class="rf-service-heading"><h2>'+esc(vm.title||labels[vm.kind]||vm.kind)+'</h2><span>'+esc(vm.contextLabel||'Current responsibility')+'</span>'+(vm.officeAttendance?.manageLabels?'<button type="button" class="rf-ui-button" data-office-labels>Attendance labels</button>':'')+'</div><div class="rf-service-tabs" role="tablist" aria-label="'+esc(vm.title||labels[vm.kind]||vm.kind)+' sections">'+list.map(([id,label])=>'<button type="button" role="tab" data-service-tab="'+id+'" id="rf-service-tab-'+id+'" aria-controls="'+(["overview","workflows"].includes(id)?"rf-service-workflow-panel":"rf-service-panel")+'" aria-selected="'+(id===s.tab)+'" tabindex="'+(id===s.tab?0:-1)+'">'+esc(label)+'</button>').join('')+'</div>'+directory+(s.tab==='overview'&&!vm.summaryInWorkflow?'<div class="rf-service-metrics">'+(vm.metrics||[]).map(([label,n],i)=>vm.metricLinks?.[i]?'<button type="button" data-service-metric="'+i+'"><span>'+esc(label)+'</span><strong>'+esc(n)+'</strong></button>':'<div><span>'+esc(label)+'</span><strong>'+esc(n)+'</strong></div>').join('')+'</div>'+quick:'')+(s.tab==='oneschool-transfer'&&vm.officeAttendance?.writable&&vm.exceptionQueue?transferControls(vm,s):s.tab==='unexplained'&&vm.officeAttendance?.writable&&vm.exceptionQueue?exceptionControls(vm,s)+'<div class="rf-service-controls">'+UI.finderSearch({id:'rf-followup-search',label:'Search students',placeholder:'Search students…',query:s.query,queryAttribute:'data-service-filter="query"'})+'</div>':s.tab==='exceptions'&&vm.exceptionQueue?exceptionControls(vm,s):s.tab==='students'&&hasAbsenceRecord(vm,s)?'':reviewControls(vm,s)+(vm.reviewNote?'<p>'+esc(vm.reviewNote)+'</p>':'')+controls(vm,s))+'</section><section id="rf-service-panel" role="tabpanel" aria-labelledby="rf-service-tab-'+s.tab+'" class="rf-service-results" data-service-results '+(['overview','workflows'].includes(s.tab)?'hidden':'')+'>'+result(vm,s)+'</section>';
}
function enhance(root,vm,s){
 if(!root||!vm||root.querySelector(':scope > .rf-service-workspace'))return;
 const wrapper=document.createElement('div');wrapper.className='rf-service-workspace';wrapper.dataset.serviceKind=vm.kind;
 const portalHeading=root.closest('.content-shell')?.querySelector('.rf-workspace-heading h1');
 const standaloneSchool=root.ownerDocument.querySelector('.school-header')&&!root.ownerDocument.body.classList.contains('embedded');
 if(portalHeading&&vm.staffUpdates)portalHeading.textContent='Staff updates';
 if(portalHeading&&vm.movementWorkspace)portalHeading.textContent='↔ Student Movements';
 if(portalHeading||standaloneSchool)wrapper.dataset.servicePageHeading='';
 const workflow=document.createElement(vm.movementWorkspace?'dialog':'div');workflow.dataset.serviceWorkflow='';workflow.id='rf-service-workflow-panel';workflow.setAttribute('role','tabpanel');workflow.setAttribute('aria-labelledby','rf-service-tab-'+s.tab);const notices=[];while(root.firstChild){const node=root.firstChild;if(node.nodeType===1&&(node.id==='notice'||node.matches('p.v31-message,p[role=alert],p[role=status]'))){notices.push(node);root.removeChild(node)}else workflow.append(node)}
 for(const panel of workflow.querySelectorAll(':scope > .panel,:scope > .v31-panel')){const heading=panel.firstElementChild;if(panel.children.length===1&&heading?.matches('h1,h2')&&!heading.id&&!panel.id&&panel.textContent.trim()===heading.textContent.trim())panel.remove()}
 UI.enhanceEditor(workflow,{kind:vm.kind});
 if(vm.movementWorkspace&&!vm.movementWorkspace.canIssue)s.movementIssueOpen=false;
 wrapper.innerHTML=chrome(vm,s,wrapper.hasAttribute('data-service-page-heading'));
 if(vm.movementWorkspace){
  wrapper.firstElementChild.after(...notices);
  wrapper.classList.add('rf-movement-workspace');movementEditors(workflow,wrapper,s);wrapper.append(workflow)}
 else{
  for(const node of notices)wrapper.prepend(node);
  workflow.hidden=!['overview','workflows'].includes(s.tab);
  workflow.setAttribute('aria-labelledby','rf-service-tab-'+s.tab);
  wrapper.append(workflow);
  if(vm.staffUpdates){
   const dialog=document.createElement('dialog');
   dialog.className='rf-staff-update-dialog';
   dialog.dataset.staffUpdateDialog='';
   wrapper.append(dialog);
  }
 }
 root.append(wrapper);
 if(vm.movementWorkspace)showMovementEditors(wrapper,workflow,s);
}
function connect(document,get){
 const host=el=>el.closest?.('[data-service-kind]'),context=el=>{const h=host(el);const c=h&&get(h.dataset.serviceKind);return c?{...c,host:h}:null};
 function updateNow(c,focus){
  const flow=c.host.querySelector('[data-service-workflow]');
  const movement=c.vm.movementWorkspace,attendanceActions=c.host.querySelector('.rf-attendance-movement-actions');
  if(movement){
   const current=c.host.querySelector('#rf-service-panel');
   c.state.movementFiltersOpen=current.querySelector('[data-movement-filters]')?.open??c.state.movementFiltersOpen;
   const day=current.querySelector('[data-movement-day]');
   if(day)c.state.movementDayOpen=day.open;
   for(const editor of current.querySelectorAll('[data-movement-day],[data-movement-destination-editor]'))c.host.append(editor);
  }
  c.host.querySelectorAll(':scope > .rf-service-bar,:scope > .rf-service-results:not([data-movement-day])').forEach(x=>x.remove());
  c.host.insertAdjacentHTML('afterbegin',chrome(c.vm,c.state,c.host.hasAttribute('data-service-page-heading')));
  if(movement){
   if(attendanceActions){
    const toolbar=c.host.querySelector('.rf-movement-navigation');
    toolbar.append(attendanceActions);
    toolbar.closest('.rf-movement-chrome').after(c.host.querySelector('.rf-attendance-movement-register'),c.host.querySelector('.rf-attendance-movement-editor'));
   }
   showMovementEditors(c.host,flow,c.state);
  }
  else{flow.hidden=!['overview','workflows'].includes(c.state.tab);flow.setAttribute('aria-labelledby','rf-service-tab-'+c.state.tab)}
  if(focus)requestAnimationFrame(()=>c.host.querySelector(focus)?.focus({preventScroll:true}));
 }
 // A committing native date/number field may dispatch change again while it
 // loses focus. Batch the structural update so blur cannot remove the same bar twice.
 const pendingUpdates=new WeakMap();
 function update(c,focus){let task=pendingUpdates.get(c.host);if(task){task.c=c;if(focus)task.focus=focus;return}task={c,focus};pendingUpdates.set(c.host,task);queueMicrotask(()=>{try{if(task.c.host.isConnected)updateNow(task.c,task.focus)}finally{pendingUpdates.delete(c.host)}})}
 function selectTab(c,id){if(!serviceTabs(serviceReview(c.vm,c.state)).some(([key])=>key===id))return;const s=c.state;if(c.vm.movementWorkspace){if(s.tab!==id)s.query='';s.movementIssueOpen=false}else{s.status='';if(id==='destinations')s.query=''}s.tab=id;s.limit=100;if(id==='seating'&&s.classFilter)s.classCode=s.classFilter;update(c,'[data-service-tab="'+id+'"]')}
 document.addEventListener('click',e=>{
  const button=e.target.closest?.('[data-transfer-mode],[data-transfer-record],[data-transfer-open-failed],[data-transfer-compare],[data-transfer-route]'),c=button&&context(button);
  if(!c?.vm.officeAttendance?.writable||c.state.tab!=='oneschool-transfer')return;
  e.preventDefault();
  const {dataset:d}=button,s=c.state;
  if(d.transferMode)Object.assign(s,{transferMode:d.transferMode,transferRecord:d.transferMode==='practice'?'DEMO-7299':'',transferCompare:false});
  if(d.transferRecord)s.transferRecord=d.transferRecord;
  if(button.hasAttribute('data-transfer-open-failed'))s.transferRecord=attendanceTransferView(c.vm,s).rows.find(row=>row.status==='failed')?.id;
  if(button.hasAttribute('data-transfer-compare'))s.transferCompare=true;
  if(d.transferRoute)Object.assign(s,{tab:d.transferRoute,exceptionDay:transferDay(c.vm,s),date:d.transferRoute==='missing'?transferDay(c.vm,s):'',followupStudent:d.transferStudent,followupReply:false,followupStatus:'',query:''});
  update(c,d.transferRoute?'[data-service-tab="'+s.tab+'"]':d.transferMode?'[data-transfer-mode]':d.transferRecord?'[data-transfer-record][aria-pressed=true]':
   button.hasAttribute('data-transfer-open-failed')?'[data-transfer-form] select':'[data-transfer-form] button[value=verify], [data-transfer-form] button[value=close]');
 },true);
 document.addEventListener('change',e=>{
  if(!e.target.matches?.('[data-transfer-day]'))return;
  const c=context(e.target);
  if(!c?.vm.officeAttendance?.writable||c.state.tab!=='oneschool-transfer')return;
  const day=e.target.value;
  if(!validDate(day)||day>c.vm.today||day<(c.vm.exceptionQueue.firstDay||c.vm.today))return;
  Object.assign(c.state,{transferDay:day,transferRecord:'',transferCompare:false});
  update(c,'[data-transfer-day]');
 },true);
 document.addEventListener('submit',async e=>{
  if(!e.target.matches?.('[data-transfer-form]'))return;
  e.preventDefault();e.stopImmediatePropagation();
  const form=e.target,c=context(form),error=form.querySelector('[data-transfer-error]'),button=e.submitter;
  if(!c?.vm.officeAttendance?.writable||c.state.tab!=='oneschool-transfer'||!button)return;
  const review=attendanceTransferView(c.vm,c.state),fields=new FormData(form);
  button.disabled=true;
  try{
   await c.action('save-attendance-transfer','',{operation:button.value,day:review.day,mode:review.mode,token:form.dataset.transferToken,
    record:c.state.transferRecord,match:fields.get('match')});
  }catch(err){error.textContent=err.message;error.hidden=false}
  finally{button.disabled=false}
 },true);
 document.addEventListener('click',async e=>{
  const button=e.target.closest?.('[data-followup-status],[data-followup-student],[data-followup-reply],[data-followup-sample],[data-followup-copy]'),c=button&&context(button);
  if(!c?.vm.officeAttendance?.writable||c.state.tab!=='unexplained')return;
  e.preventDefault();
  const {dataset:d}=button;
  if(button.hasAttribute('data-followup-copy')){
   const panel=button.closest('.rf-followup-detail'),message=panel.querySelector('[data-followup-message]'),notice=panel.querySelector('[data-followup-notice]');
   try{await navigator.clipboard.writeText(message.textContent);notice.textContent='SMS copied. The case is still ready to notify.'}
   catch{const range=document.createRange();range.selectNodeContents(message);const selection=document.getSelection();selection.removeAllRanges();selection.addRange(range);notice.textContent='SMS selected. Use your device’s Copy command.'}
   notice.hidden=false;return;
  }
  if(d.followupSample){c.state.exceptionDay=d.followupSample;c.state.followupStudent='';c.state.followupReply=false;c.state.followupStatus='';c.state.query=''}
  if(d.followupStatus){c.state.followupStatus=d.followupStatus==='all'?'':d.followupStatus;c.state.limit=100}
  if(d.followupStudent){c.state.followupStudent=d.followupStudent;c.state.followupReply=false}
  if(button.hasAttribute('data-followup-reply'))c.state.followupReply=!c.state.followupReply;
  update(c,c.state.followupReply?'[data-followup-form] textarea':d.followupStudent?'[data-followup-student][aria-pressed=true]':d.followupStatus?'[data-followup-status][aria-pressed=true]':d.followupSample?'[data-service-filter=exceptionDay]':'[data-followup-reply]');
 },true);
 document.addEventListener('submit',async e=>{
  if(!e.target.matches?.('[data-followup-form]'))return;
  e.preventDefault();e.stopImmediatePropagation();
  const form=e.target,c=context(form),error=form.querySelector('[data-followup-error]'),button=e.submitter;
  if(!c?.vm.officeAttendance?.writable||c.state.tab!=='unexplained'||!button)return;
  const entries=new FormData(form),{version,decision,revision}=form.dataset;
  button.disabled=true;
  try{
   await c.action('save-attendance-followup',c.state.followupStudent,{...Object.fromEntries(entries),
    action:button.value,date:exceptionDay(c.vm,c.state),version,decisionId:decision,decisionVersion:revision,evidence:entries.getAll('evidence')});
  }catch(err){error.textContent=err.message;error.hidden=false}
  finally{button.disabled=false}
 },true);
 document.addEventListener('input',e=>{if(!e.target.matches?.('[data-service-filter=query]'))return;const c=context(e.target);if(!c)return;e.stopImmediatePropagation();c.state.query=e.target.value.slice(0,150);c.state.limit=100;c.host.querySelector('[data-service-results]').innerHTML=result(c.vm,c.state)},true);
 document.addEventListener('toggle',e=>{
  const disclosure=e.target;
  if(!disclosure.matches?.('[data-movement-filters],[data-movement-day]'))return;
  const c=context(disclosure);if(!c)return;
  if(disclosure.hasAttribute('data-movement-filters'))c.state.movementFiltersOpen=disclosure.open;
  else c.state.movementDayOpen=disclosure.open;
 },true);
 document.addEventListener('change',e=>{const c=context(e.target);if(!c)return;const day=e.target.closest('[data-movement-day]');if(day)c.state.movementDayOpen=day.open;const k=e.target.dataset.serviceFilter;if(c.vm.movementWorkspace&&e.target.matches('[data-movement-exception-filter]')){c.state.movementExceptions=e.target.checked;c.state.limit=100;update(c,'[data-movement-exception-filter]');return}if(e.target.hasAttribute('data-service-directory')){e.stopImmediatePropagation();const item=c.vm.directory?.find(x=>x.key===e.target.value);if(item)c.action('dashboard-search',item.key);return}if(k&&['exceptionDay','date','status','from','to','threshold',...filterKeys].includes(k)){if(['exceptionDay','date','from','to'].includes(k)&&e.target.value&&!validDate(e.target.value))return;if(k==='threshold'&&(!Number.isInteger(Number(e.target.value))||Number(e.target.value)<1||Number(e.target.value)>100))return;e.stopImmediatePropagation();if(k==='exceptionDay'&&c.state.tab==='unexplained'){c.state.followupStudent='';c.state.followupReply=false}
 c.state[k]=k==='threshold'?Number(e.target.value):e.target.value;c.state.limit=100;update(c,'[data-service-filter="'+k+'"]')}else if(e.target.hasAttribute('data-service-seat-class')){e.stopImmediatePropagation();c.state.classCode=e.target.value;c.state.seatStamp='';update(c,'[data-service-seat-class]')}else if(e.target.hasAttribute('data-service-columns')){e.stopImmediatePropagation();c.state.columns=Number(e.target.value);update(c,'[data-service-columns]')}},true);
 document.addEventListener('submit',e=>{
  const dialog=e.target.closest?.('.rf-absence-dialog');if(!dialog)return;
  e.preventDefault();e.stopImmediatePropagation();
  const c=context(e.target),f=new FormData(e.target),error=e.target.querySelector('[data-absence-error]');
  try{
   if(!c)throw Error('This attendance view changed. Close the panel and reopen the student record.');
   c.action('save-absence-explanation',c.state.absenceStudent,{scope:f.get('scope'),from:f.get('from'),to:f.get('to'),reason:f.get('reason'),note:f.get('note'),periods:f.getAll('period')});
   dialog.close();
   document.querySelector('[data-service-kind="attendance"] [data-absence-open]')?.focus();
  }catch(err){error.hidden=false;error.textContent=err.message}
 },true);
 document.addEventListener('click',e=>{
  const trigger=e.target.closest?.('[data-office-decision],[data-office-labels]'),c=trigger&&context(trigger);
  if(!c?.vm.officeAttendance)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(trigger.hasAttribute('data-office-labels'))openAttendanceLabels(c,trigger);
  else openOfficeDecision(c,trigger);
 },true);
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-absence-open],[data-absence-back],[data-absence-all],[data-service-action="absence-record"]'),c=b&&context(b);
  if(!c?.vm.absenceRecord)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(b.hasAttribute('data-absence-open')){openAbsenceEditor(c);return}
  const s=c.state;
  s.absenceSavedRange=null;s.absenceNotice='';s.limit=100;
  if(b.dataset.serviceAction&&c.vm.attendanceData.students.some(p=>p.id===b.dataset.serviceTarget))s.absenceStudent=b.dataset.serviceTarget;
  else if(b.hasAttribute('data-absence-back'))Object.assign(s,{absenceStudent:'',query:'',recordFilter:null});
  update(c,s.absenceStudent?'[data-absence-back]':'[data-service-tab=students]');
 },true);
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-exception-roll],[data-staff-update],[data-staff-update-close],[data-staff-update-clear],[data-movement-issue],[data-movement-exceptions],[data-report-period],[data-service-tab],[data-service-clear],[data-service-more],[data-service-action],[data-service-seat],[data-service-seat-save],[data-service-seat-reset],[data-service-download],[data-service-metric],[data-service-quick],[data-service-profile],[data-service-print]'),c=b&&context(b);if(!c)return;e.preventDefault();e.stopImmediatePropagation();const d=b.dataset,s=c.state;
  if(d.exceptionRoll){
   if(s.tab!=='exceptions'||!c.vm.exceptionQueue)return;
   const queue=attendanceExceptions(c.vm,s),roll=queue.rolls.get(d.exceptionRoll);
   const match=queue.studentsToCheck.some(entries=>entries.some(({student,mark,lesson})=>student.id===d.exceptionStudent&&mark==='A'&&lesson.id===d.exceptionRoll));
   if(roll&&(match||!d.exceptionStudent&&queue.rollsToCheck.includes(roll)))openExceptionRoll(b,c.vm,roll,d.exceptionStudent);
   return;
  }
  if(b.hasAttribute('data-staff-update-clear')){s.staffUpdateFilter='';update(c,'[data-service-tab="'+s.tab+'"]');return}
  if(b.hasAttribute('data-staff-update-close')){b.closest('dialog')?.close();return}
  if(d.staffUpdate){
   const row=c.vm.staffUpdates&&staffUpdateRows(c.vm,s.staffUpdateFilter).find(r=>r.id===d.staffUpdate);
   if(row)openStaffUpdate(c.host,row);
   return;
  }
  if(b.hasAttribute('data-movement-issue')){
   if(!c.vm.movementWorkspace?.canIssue)return;
   if(c.vm.movementWorkspace.legacyDay)c.action('prepare-movement','');
   s.movementIssueOpen=true;
   b.setAttribute('aria-expanded','true');
   showMovementEditors(c.host,c.host.querySelector('[data-service-workflow]'),s);return;
  }
  if(b.hasAttribute('data-movement-exceptions')){
   Object.assign(s,{tab:'history',movementExceptions:true,movementFiltersOpen:true,movementIssueOpen:false,query:'',student:'',status:'',from:'',to:'',classFilter:'',destination:'',issuer:'',recordFilter:null,limit:100});
   update(c,'[data-service-tab=history]');return;
  }
  if(d.reportPeriod){if(!c.vm.reportData)return;const dates=[...(c.vm.reportData.attendance?.records||[]),...(c.vm.reportData.events||[])].map(r=>r.date).filter(validDate).sort();s.to=d.reportPeriod==='all'?(dates.at(-1)||c.vm.today):c.vm.today;s.from=d.reportPeriod==='all'?(dates[0]||s.to):shiftDay(s.to,-Number(d.reportPeriod)+1);s.date='';s.reportDrill=null;update(c);return}
  if(d.serviceMetric!==undefined){const vm=serviceReview(c.vm,s),link=vm.metricLinks?.[Number(d.serviceMetric)];if(link?.action)c.action(link.action,link.target||'');else if(link){s.tab=link.tab;s.status=link.status||'';s.query=link.query||'';if(link.date!==undefined)s.date=link.date;update(c,'[data-service-tab="'+s.tab+'"]')}return}
  if(d.serviceQuick!==undefined){const a=c.vm.quickActions?.[Number(d.serviceQuick)];if(a)c.action(a.action||'navigate',a.target||'');return}
  if(d.serviceProfile){if(c.vm.profileStudentIds?.includes(d.serviceProfile))c.action('student-profile',d.serviceProfile);return}
  if(b.hasAttribute('data-service-print')){if(serviceReview(c.vm,s).views?.[s.tab]?.download)window.print();return}
  if(d.serviceTab)selectTab(c,d.serviceTab)
  else if(b.hasAttribute('data-service-clear')){Object.assign(s,{role:'',actor:'',eventAction:'',recordType:'',reportDrill:null,query:'',date:'',status:'',recordFilter:null,movementExceptions:false,limit:100,from:'',to:'',year:'',subject:'',classFilter:'',student:'',destination:'',issuer:'',owner:'',priority:'',category:''});update(c,'[data-service-filter=query]')}
  else if(b.hasAttribute('data-service-more')){s.limit+=100;update(c)}
  else if(d.serviceAction==='report-drill'){const vm=serviceReview(c.vm,s),row=Object.values(vm.views).flatMap(v=>v.rows).find(r=>r.actions?.some(a=>a.id==='report-drill'&&a.target===d.serviceTarget));if(row){try{s.reportDrill=JSON.parse(d.serviceTarget);s.tab='detail';s.query='';s.status='';update(c)}catch{}}return}
  else if(d.serviceAction&&['review-student','review-class','review-day'].includes(d.serviceAction)){const vm=attendanceReview(c.vm,s),row=Object.values(vm.views).flatMap(v=>v.rows).find(r=>(r.actions||[]).some(a=>a.id===d.serviceAction&&a.target===d.serviceTarget));if(row){s[d.serviceAction==='review-day'?'date':d.serviceAction==='review-class'?'classFilter':'student']=d.serviceTarget;s.tab='daily';s.status='';s.query='';update(c,'[data-service-tab=daily]')}return}
  else if(d.serviceAction){
   const row=Object.values(c.vm.views||{}).flatMap(v=>v.rows).find(r=>(r.actions||[]).some(a=>a.id===d.serviceAction&&(a.target||r.id)===d.serviceTarget));if(!row)return;
   const dialog=b.closest('[data-staff-update-dialog]');
   if(dialog)dialog.close();
   c.action(d.serviceAction,d.serviceTarget);
   if(dialog&&!c.host.isConnected){
    const replacement=document.querySelector('[data-service-kind="alerts"]');
    const trigger=[...replacement?.querySelectorAll('[data-staff-update]')||[]].find(el=>el.dataset.staffUpdate===dialog.dataset.updateId);
    (trigger||replacement?.querySelector('[role="tab"][aria-selected="true"]'))?.focus({preventScroll:true});
   }
  }
  else if(b.hasAttribute('data-service-download')){const v=serviceReview(c.vm,s).views?.[s.tab];if(!v?.download)return;const blob=new Blob([csv(v.headers,matching(v,s).map(r=>r.cells))],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=v.filename||'rollflow-authorised-class-list.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  else {const cls=c.vm.seating?.classes.find(x=>x.code===s.classCode);if(!cls?.canEdit)return;
   if(d.serviceSeat&&s.seatOrder.includes(d.serviceSeat)){if(s.seatSelected&&s.seatSelected!==d.serviceSeat){const a=s.seatOrder.indexOf(s.seatSelected),b=s.seatOrder.indexOf(d.serviceSeat);[s.seatOrder[a],s.seatOrder[b]]=[s.seatOrder[b],s.seatOrder[a]];s.seatSelected=''}else s.seatSelected=d.serviceSeat;update(c,'[data-service-seat="'+d.serviceSeat+'"]')}
   else if(b.hasAttribute('data-service-seat-reset')){s.seatOrder=cls.students.map(p=>p.id);s.seatSelected='';update(c)}
   else if(b.hasAttribute('data-service-seat-save'))c.action('save-seats',cls.code,{order:s.seatOrder.slice(),columns:s.columns});
  }
 },true);
 document.addEventListener('keydown',e=>{const b=e.target.closest?.('[data-service-tab]'),c=b&&context(b);if(!c||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const list=serviceTabs(serviceReview(c.vm,c.state)),i=list.findIndex(([id])=>id===b.dataset.serviceTab),j=e.key==='Home'?0:e.key==='End'?list.length-1:(i+(e.key==='ArrowRight'?1:-1)+list.length)%list.length;selectTab(c,list[j][0])},true);
}
const supportDefaults=[
 ['assessment','Assessment adjustment','Inclusion team',true,true,'learning'],
 ['guidance','Guidance and wellbeing','Guidance team',false,false,'guidance'],
 ['learning','Learning and inclusion','Learning support team',false,false,'learning'],
 ['engagement','Attendance and engagement','Year level team',false,false,'ylc'],
 ['language','EAL/D support','Language support team',false,false,'learning'],
 ['other','Other support','Student support team',false,false,'principal']
];
function supportData(source,training=false){
 return {
  types:Array.isArray(source?.types)?source.types:supportDefaults.map(([id,name,team,assessment,requireDate,recipient])=>({
   id,name,team,assessment,requireDate,active:true,audience:'teachers',recipients:training?[recipient]:[]
  })),
  requests:Array.isArray(source?.requests)?source.requests:[]
 };
}
function supportWorkspace(data,access){
 const staffIds=new Set(access.staff.map(p=>p.id)),studentIds=new Set(access.students.map(p=>p.id));
 const requests=data.requests.flatMap(r=>{
  const own=!!access.actor&&r.createdBy===access.actor&&staffIds.has(access.actor);
  const assigned=!!access.actor&&r.recipients.includes(access.actor)&&staffIds.has(access.actor)&&(access.scope==null||access.scope.has(r.student));
  if(!own&&!assigned)return [];
  return [{...r,own,assigned,studentName:access.studentName(r.student),privateNote:assigned?r.privateNote:'',approval:assigned?r.approval:undefined}];
 });
 const canSubmit=t=>access.canSubmit&&t.active&&(t.audience==='staff'||access.teacher)&&t.recipients.some(id=>staffIds.has(id));
 return {requests,types:data.types.filter(canSubmit),setupTypes:access.manage?data.types:[],staff:access.manage?access.staff:[],
  students:access.students,studentIds,manage:access.manage,canSubmit:access.canSubmit,
  hasQueue:!!access.actor&&data.types.some(t=>t.recipients.includes(access.actor))||requests.some(r=>r.assigned),
  actor:access.actor,lessonsOn:access.lessonsOn||(()=>[]),subjectsFor:access.subjectsFor||(()=>[])};
}
function supportSubjects(vm,students){
 if(!students.length)return [];
 const byStudent=students.map(id=>new Map(vm.subjectsFor(id).map(subject=>[norm(subject).trim(),subject.trim()]).filter(([key])=>key)));
 return [...byStudent[0]].filter(([key])=>byStudent.every(subjects=>subjects.has(key))).map(([,subject])=>subject).sort((a,b)=>a.localeCompare(b,'en-AU'));
}
const supportClosed=status=>['Closed','Declined'].includes(status);
function supportSteps(r){
 return ({
  Received:['In review','Needs info','Closed'],
  'In review':r.assessment?['Needs info','Approved','Declined']:['Needs info','Closed'],
  'Needs info':['In review','Closed'],
  Approved:['Arrangements ready','Declined'],
  'Arrangements ready':['Closed']
 })[r.status]||[];
}
function supportMutation(data,access,action,fields){
 const vm=supportWorkspace(data,access);
 function requireText(value,label,max,optional=false){
  const text=String(value??'').trim();
  if(text.length>max||!optional&&!text)throw Error(label+' must contain '+(optional?'up to ':'1–')+max+' characters.');
  return text;
 }
 const now=access.now;
 if(action==='configure'){
  if(!vm.manage)throw Error('Request type configuration requires school settings access.');
  const prior=data.types.find(t=>t.id===fields.id);
  if(fields.id&&!prior)throw Error('The request type is unavailable.');
  if(fields.archive){
   if(!prior)throw Error('Select a request type to archive.');
   return {...data,types:data.types.map(t=>t===prior?{...t,active:false}:t)};
  }
  const name=requireText(fields.name,'Request type name',60),team=requireText(fields.team,'Receiving team',60);
  if(data.types.some(t=>t.id!==prior?.id&&norm(t.name)===norm(name)))throw Error('A request type already uses that name.');
  if(!['teachers','staff'].includes(fields.audience))throw Error('Choose who may submit this request.');
  const recipients=[...new Set(fields.recipients||[])];
  if(!recipients.length||recipients.some(id=>!vm.staff.some(p=>p.id===id)))throw Error('Select at least one active recipient.');
  const type={id:prior?.id||access.id,name,team,recipients,assessment:prior?.assessment||false,requireContext:!!fields.requireContext,
   requireDate:!!prior?.assessment||!!fields.requireDate,audience:fields.audience,active:true};
  return {...data,types:prior?data.types.map(t=>t===prior?type:t):[...data.types,type]};
 }
 if(action==='create'){
  const t=vm.types.find(t=>t.id===fields.type);
  const students=[...new Set(fields.students??[fields.student])];
  if(!t||!students.length||students.some(id=>!vm.studentIds.has(id)))throw Error('Choose an available request type and students in your scope.');
  const due=String(fields.due||'');
  if(t.requireDate&&!due||due&&!validDate(due))throw Error('Choose a valid date.');
  const lesson=t.assessment&&fields.lessonId?vm.lessonsOn(due,students).find(item=>item.id===fields.lessonId):null;
  if(fields.lessonId&&!lesson)throw Error('Choose a class shared by the selected students on the assessment date.');
  const courseSubject=String(fields.courseSubject||'');
  if(courseSubject&&(t.assessment||!supportSubjects(vm,students).includes(courseSubject)))throw Error('Choose a subject shared by the selected students.');
  const subject=requireText(fields.subject,t.assessment?'Assessment':'Request context',100,!t.assessment&&!t.requireContext);
  const note=requireText(fields.note,'Support requested',1000);
  const pathway=t.assessment&&fields.pathway==='AARA'?'AARA':'';
  const context=lesson?{code:lesson.code,subject:lesson.subject,date:due,period:lesson.period,start:lesson.start,end:lesson.end}:undefined;
  const records=students.map((student,index)=>({id:index===0?access.id:access.id+'-'+index,student,lesson:context,courseSubject:courseSubject||undefined,typeId:t.id,type:t.name,team:t.team,recipients:t.recipients.filter(id=>access.staff.some(p=>p.id===id)),
   createdBy:vm.actor,createdAt:now,status:'Received',subject,note,due,assessment:t.assessment,pathway,updates:[],privateNote:''}));
  return {...data,requests:[...records,...data.requests]};
 }
 const r=vm.requests.find(item=>item.id===fields.id),prior=data.requests.find(item=>item.id===fields.id);
 if(!r||!prior)throw Error('This request is unavailable.');
 if(action==='respond'){
  if(!r.own||r.status!=='Needs info')throw Error('This request is not waiting for your reply.');
  const text=requireText(fields.shared,'Reply',1000);
  return {...data,requests:data.requests.map(item=>item===prior?{...prior,status:'In review',updates:[...prior.updates,{status:'In review',at:now,text}]}:item)};
 }
 if(action!=='review'||!r.assigned||!supportSteps(r).includes(fields.status))throw Error('This change is not available in your queue.');
 const text=requireText(fields.shared,'Update to requester',1000,!['Needs info','Arrangements ready'].includes(fields.status));
 const privateNote=requireText(fields.privateNote,'Team notes',2000,true);
 const next={...prior,status:fields.status,privateNote,updates:[...prior.updates,{status:fields.status,at:now,text}]};
 if(r.pathway==='AARA'&&fields.status==='Approved'){
  if(!['Principal-reported','QCAA-approved'].includes(fields.approvalSource))throw Error('Record the approval pathway before marking the request approved.');
  next.approval={source:fields.approvalSource,reference:requireText(fields.approvalReference,'Approval reference',100),at:now};
 }
 return {...data,requests:data.requests.map(item=>item===prior?next:item)};
}

function mountSupport(root,get,save,{settings=false,initialStudent='',initialOpen=false}={}){
 const vm=get();
 if(!vm||settings&&!vm.manage||root.querySelector(':scope > [data-rf-support-inbox]'))return;
 const pane=document.createElement('section');pane.dataset.rfSupportInbox='';pane.className='rf-support-inbox';
 const button=(label,attrs='',primary=false)=>'<button type="button" class="rf-ui-button'+(primary?' rf-ui-button--primary':'')+'" '+attrs+'>'+esc(label)+'</button>';
 const option=(value,label,selected=false)=>'<option value="'+esc(value)+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
 const header=(title,action='')=>'<header class="rf-support-inbox-head"><'+(settings?'h2':'h1')+'>'+title+'</'+(settings?'h2':'h1')+'>'+action+'</header>';
 const portalHeading=settings?null:root.closest('.content-shell')?.querySelector(':scope > .rf-workspace-heading');
 const portalActions=portalHeading?.querySelector('.page-right');
 const configure=vm.manage?button('Request types','data-support-configure'):'';
 if(portalActions){
  portalHeading.querySelector('h1').textContent='Student Support';
  portalActions.insertAdjacentHTML('beforeend',configure);
 }
 const requestTabs=(vm.canSubmit?button('My requests','data-support-list="mine"'):'')+
  (vm.hasQueue?button('Team queue','data-support-list="team"'):'')+
  (vm.canSubmit||vm.hasQueue?button('Closed','data-support-list="closed"'):'');
 const newRequestButton=vm.canSubmit?button('New request','data-support-new aria-haspopup="dialog"',true):'';
 pane.innerHTML=settings?header('Support request types',button('Manage request types','data-support-configure',true)):
  (portalActions?'':header('Student Support',configure))+
  (requestTabs?'<div class="rf-support-inbox-navigation"><div role="group" aria-label="Request list">'+requestTabs+'</div>'+newRequestButton+'</div>':'')+
  '<div class="rf-support-inbox-filters">'+UI.finderSearch({id:'rf-support-inbox-query',label:'Find a request',placeholder:'Search by student or request type…',queryAttribute:'data-support-query',clearLabel:'Clear request search'})+'</div><div data-support-rows></div>';
 root.prepend(pane);
 const dialog=document.createElement('dialog');
 dialog.className='rf-ui-dialog rf-support-request-dialog';dialog.setAttribute('aria-labelledby','rf-support-dialog-title');
 pane.append(dialog);
 let view=vm.hasQueue?'team':'mine',query='';
 const labels={mine:'My requests',team:'Team queue',closed:'Closed'};
 const scopedRows=next=>next.requests.filter(r=>view==='team'?r.assigned&&!supportClosed(r.status):view==='closed'?supportClosed(r.status):r.own&&!supportClosed(r.status));
 const dateLabel=date=>validDate(date)?new Intl.DateTimeFormat('en-AU',{day:'numeric',month:'short',timeZone:'Australia/Brisbane'}).format(new Date(date+'T12:00:00+10:00')):'';
 function paint(){
  const next=get(),list=pane.querySelector('[data-support-rows]');if(!next||!list)return;
  const rank=r=>r.status==='Needs info'&&r.own?0:r.due&&!supportClosed(r.status)?1:2;
  const rows=scopedRows(next).filter(r=>norm([r.studentName,r.type,r.subject,r.courseSubject,r.lesson?.code,r.lesson?.period].join(' ')).includes(norm(query))).sort((a,b)=>rank(a)-rank(b)||(rank(a)===1?a.due.localeCompare(b.due):b.createdAt.localeCompare(a.createdAt)));
  pane.querySelectorAll('[data-support-list]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.supportList===view)));
  list.innerHTML=rows.length?'<div class="rfsf-results-list">'+rows.map(r=>UI.finderResult({
   title:r.studentName,detail:[r.type,r.subject,r.courseSubject,r.lesson?.code,r.lesson?.period,dateLabel(r.due)].filter(Boolean).join(' · '),
   attributes:'data-support-case="'+esc(r.id)+'"',
   trailing:'<span class="rf-support-request-status" data-status="'+esc(r.status)+'">'+esc(r.status)+'</span>'+UI.finderIcon('chevron')
  })).join('')+'</div>':
  '<p class="rf-support-inbox-empty" role="status">'+(query?'No matching requests.':view==='closed'?'No closed requests.':'No requests to show.')+'</p>';
  list.setAttribute('aria-label',labels[view]);
 }
 function show(title,body){
  dialog.innerHTML='<header class="rf-ui-header"><div class="rf-ui-header-copy"><h2 id="rf-support-dialog-title">'+esc(title)+'</h2></div><button type="button" class="rf-ui-close" aria-label="Close" data-support-close>×</button></header>'+body;
  if(!dialog.open)dialog.showModal();
 }
 const field=(label,name,attrs='')=>'<label class="rf-ui-field">'+esc(label)+'<input name="'+name+'" '+attrs+'></label>';
 const area=(label,name,value='',required=false)=>'<label class="rf-ui-field">'+esc(label)+'<textarea name="'+name+'" maxlength="'+(name==='privateNote'?2000:1000)+'" rows="3"'+(required?' required':'')+'>'+esc(value)+'</textarea></label>';
 const footer=(label)=>'<p role="status" data-support-message></p><footer class="rf-ui-footer">'+button('Cancel','data-support-close')+'<button class="rf-ui-button rf-ui-button--primary" type="submit">'+label+'</button></footer>';
 const lessonLabel=lesson=>[lesson.code,lesson.subject].filter(Boolean).join(' · ');
 const lessonTime=lesson=>[lesson.period,lesson.start&&lesson.end?lesson.start+'–'+lesson.end:''].filter(Boolean).join(' · ');
 function newRequest(next,student=''){
  let lessonId='',courseSubject='',choices=[],choiceKey='';
  const picks=new Set(next.studentIds.has(student)?[student]:[]);
  const studentById=new Map(next.students.map(p=>[p.id,p]));
  show('New support request',next.types.length?'<form class="rf-ui-stack" data-support-form="create">'+
   '<input type="hidden" name="lessonId"><section class="rf-ui-stack rf-support-recipient-picker" aria-label="Select students">'+
   UI.finderSearch({id:'rf-support-recipient-query',label:'Student name',searchLabel:'Search by student name',placeholder:'Search by student name…',clearLabel:'Clear student search'})+
   '<div data-support-matches></div><div class="rf-support-lesson"><strong>Selected students</strong><small data-support-count aria-live="polite"></small></div>'+
   '<div class="rf-support-picks" data-support-picks></div></section>'+
   '<label class="rf-ui-field">Request type<select name="type" required>'+option('','Choose a request type')+next.types.map(t=>option(t.id,t.name)).join('')+'</select></label><div class="rf-ui-stack" data-support-fields hidden></div><section class="rf-ui-stack rf-support-lesson-picker" data-support-links hidden></section>'+area('Support requested','note','',true)+'<small>Each student gets a separate request.</small>'+footer('Submit request')+'</form>':'<p>No support request types are available. A school administrator can configure recipients in Settings.</p>');
  const form=dialog.querySelector('[data-support-form=create]');
  if(!form)return;
  const search=form.querySelector('#rf-support-recipient-query'),results=form.querySelector('[data-support-matches]');
  const links=form.querySelector('[data-support-links]');
  const classDate=new Intl.DateTimeFormat('en-AU',{weekday:'short',day:'numeric',month:'short',timeZone:'Australia/Brisbane'});
  function renderMatches(){
   const terms=norm(search.value).trim().split(/\s+/).filter(Boolean);
   if(!terms.length){
    results.innerHTML='<div class="rfsf-empty"><span>'+UI.finderIcon('search')+'</span><strong>Find a student to get started</strong><p>Enter a student name to see matching results.</p></div>';
    return;
   }
   const students=next.students.filter(p=>!picks.has(p.id)&&terms.every(term=>norm(p.name).includes(term))).slice(0,12);
   results.innerHTML=students.length?'<div class="rfsf-results-list">'+students.map(p=>UI.finderResult({title:p.name,detail:p.id,
    attributes:'data-support-add="'+esc(p.id)+'" aria-label="Add '+esc(p.name)+'"'})).join('')+'</div>':
    '<p class="rfsf-empty" role="status">No matching students.</p>';
  }
  function renderSelection(){
   form.querySelector('[data-support-picks]').innerHTML=[...picks].map(id=>'<span>'+button(studentById.get(id).name+' ×','data-support-remove="'+esc(id)+'" aria-label="Remove '+esc(studentById.get(id).name)+'"')+'<input type="hidden" name="students" value="'+esc(id)+'"></span>').join('');
   form.querySelector('[data-support-count]').textContent=picks.size+' selected';
   const submit=form.querySelector('[type=submit]');
   submit.disabled=picks.size===0;
   submit.textContent=picks.size>1?'Submit '+picks.size+' requests':'Submit request';
  }
  function renderLinks(){
   const t=next.types.find(item=>item.id===form.elements.type.value),date=form.elements.due?.value||'',ids=[...picks];
   links.hidden=!ids.length||!t;
   if(links.hidden){links.innerHTML='';choices=[];form.elements.lessonId.value='';return}
   if(!t.assessment){
    const subjects=supportSubjects(next,ids);
    if(!subjects.includes(courseSubject))courseSubject='';
    form.elements.lessonId.value='';
    links.innerHTML='<label class="rf-ui-field">Subject <small>Optional</small><select name="courseSubject">'+option('','No subject',!courseSubject)+
     subjects.map(subject=>option(subject,subject,subject===courseSubject)).join('')+'</select></label>'+
     (subjects.length?'':'<p role="status">No subjects are shared by the selected students.</p>');
    return;
   }
   const dateValid=validDate(date),key=JSON.stringify([date,ids]);
   if(key!==choiceKey){
    choices=dateValid?next.lessonsOn(date,ids).sort((a,b)=>a.start.localeCompare(b.start)||a.code.localeCompare(b.code)):[];
    choiceKey=key;
   }
   if(!choices.some(item=>item.id===lessonId))lessonId='';
   form.elements.lessonId.value=lessonId;
   const row=(title,detail,id)=>UI.finderResult({title,detail,icon:UI.finderIcon('book'),
    attributes:'data-support-class-choice="'+esc(id)+'" aria-pressed="'+(lessonId===id)+'"',trailing:lessonId===id?'<span class="rf-support-choice-mark" aria-hidden="true">✓</span>':''});
   links.innerHTML='<h3>Link a class <small>· Optional</small></h3>'+(dateValid?
    '<p>Classes on '+esc(classDate.format(new Date(date+'T12:00:00+10:00')))+'.</p><div class="rfsf-results-list" role="group" aria-label="Select a class">'+
    choices.map(item=>row(lessonLabel(item),lessonTime(item),item.id)).join('')+row('No class','General support request','')+'</div>'+
    (choices.length?'':'<p role="status">No shared classes on this date.</p>'):'<p>Choose an assessment date to see classes.</p>');
  }
  function resetSearch(){search.value='';search.focus()}
  form.addEventListener('click',event=>{
   const control=event.target.closest('button'),id=control?.dataset.supportAdd;
   if(id&&studentById.has(id)){
    picks.add(id);resetSearch();renderSelection();renderMatches();renderLinks();
   }else if(control?.dataset.supportRemove){
    picks.delete(control.dataset.supportRemove);renderSelection();renderMatches();renderLinks();search.focus();
   }else if(control?.hasAttribute('data-support-class-choice')){
    lessonId=control.dataset.supportClassChoice;
    renderLinks();
    links.querySelector('[aria-pressed="true"]')?.focus();
   }
  });
  form.addEventListener('change',event=>{
   if(event.target.name==='type'){
    courseSubject='';lessonId='';choiceKey='';
    updateFields(next,event.target.value);renderLinks();
   }else if(event.target.name==='due'&&next.types.some(t=>t.id===form.elements.type.value&&t.assessment)){
    lessonId='';renderLinks();
   }else if(event.target.name==='courseSubject')courseSubject=event.target.value;
  });
  search.addEventListener('input',renderMatches);
  search.addEventListener('keydown',event=>{
   if(event.key!=='Enter')return;
   event.preventDefault();
   const buttons=results.querySelectorAll('button');
   if(buttons.length===1)buttons[0].click();
   else buttons[0]?.focus();
  });
  renderSelection();
  renderMatches();
  renderLinks();
  search.focus();
 }
 function updateFields(next,type){
  const fields=dialog.querySelector('[data-support-fields]'),t=next.types.find(item=>item.id===type);
  if(!fields)return;fields.hidden=!t;if(!t){fields.innerHTML='';return}
  fields.innerHTML='<p class="rf-ui-context">Sent to '+esc(t.team)+'</p>'+
   '<div class="rf-support-request-fields">'+(t.assessment||t.requireContext?field(t.assessment?'Assessment':'Request context','subject','maxlength="100" required'):'')+
   (t.requireDate?field(t.assessment?'Assessment date':'Requested date','due','type="date" required'):'')+'</div>'+
   (t.assessment?'<label class="rf-ui-field">Assessment pathway<select name="pathway">'+option('','School assessment')+option('AARA','Senior AARA review')+'</select></label>':'');
 }
 function caseDetails(r){
  const steps=supportSteps(r);
  const log=r.updates.length?'<ol class="rf-support-timeline">'+r.updates.map(u=>'<li><strong>'+esc(u.status)+'</strong><small>'+esc(dateLabel(u.at.slice(0,10)))+'</small>'+(u.text?'<p>'+esc(u.text)+'</p>':'')+'</li>').join('')+'</ol>':'';
  const review=r.assigned&&steps.length?'<form class="rf-ui-stack" data-support-form="review"><input type="hidden" name="id" value="'+esc(r.id)+'"><label class="rf-ui-field">Update status<select name="status" required>'+option('','Choose a status')+steps.map(s=>option(s,s)).join('')+'</select></label>'+
   (r.pathway==='AARA'?'<div class="rf-ui-stack" data-aara-approval hidden><label class="rf-ui-field">Approval pathway<select name="approvalSource" disabled>'+option('','Choose an approval pathway')+option('Principal-reported','Principal-reported')+option('QCAA-approved','QCAA-approved')+'</select></label>'+field('Approval reference','approvalReference','maxlength="100" disabled')+'</div>':'')+area('Update to requester','shared')+area('Private team notes','privateNote',r.privateNote)+footer('Save update')+'</form>':
   r.own&&r.status==='Needs info'?'<form class="rf-ui-stack" data-support-form="respond"><input type="hidden" name="id" value="'+esc(r.id)+'">'+area('Reply to team','shared','',true)+footer('Send reply')+'</form>':'';
  show(r.type,'<div class="rf-ui-stack"><section class="rf-ui-context"><strong>'+esc(r.studentName)+'</strong><small>'+esc([r.team,r.subject,r.courseSubject,dateLabel(r.due),r.pathway,r.status].filter(Boolean).join(' · '))+'</small>'+(r.lesson?'<small>'+esc([lessonLabel(r.lesson),dateLabel(r.lesson.date),lessonTime(r.lesson)].join(' · '))+'</small>':'')+'</section><p>'+esc(r.note)+'</p>'+log+(r.approval?'<p class="rf-ui-context"><strong>'+esc(r.approval.source)+'</strong><small>'+esc(r.approval.reference)+'</small></p>':'')+(r.assigned&&!steps.length&&r.privateNote?'<div class="rf-ui-context"><strong>Private team notes</strong><p>'+esc(r.privateNote)+'</p></div>':'')+review+'</div>');
 }
 function settingsForm(next,id){
  const t=next.setupTypes.find(item=>item.id===id);
  show('Support request types','<form class="rf-ui-stack" data-support-form="configure"><label class="rf-ui-field">Request type<select data-support-edit-type>'+option('','Add a request type',!t)+next.setupTypes.map(type=>option(type.id,type.name+(type.active?'':' (archived)'),type===t)).join('')+'</select></label>'+
   '<input type="hidden" name="id" value="'+esc(t?.id||'')+'">'+field('Name','name','required maxlength="60" value="'+esc(t?.name||'')+'"')+field('Receiving team','team','required maxlength="60" value="'+esc(t?.team||'')+'"')+
   '<label class="rf-ui-field">Case recipients<select name="recipients" multiple size="4" required>'+next.staff.map(p=>option(p.id,p.name,t?.recipients.includes(p.id))).join('')+'</select></label><label class="rf-ui-field">Who can submit<select name="audience">'+option('teachers','Teachers',t?.audience!=='staff')+option('staff','Staff with access to the student',t?.audience==='staff')+'</select></label>'+
   '<label><input type="checkbox" name="requireContext" '+(t?.requireContext?'checked':'')+'> Require request context</label><label><input type="checkbox" name="requireDate" '+(t?.requireDate?'checked':'')+(t?.assessment?' disabled':'')+'> Require a date</label>'+
   (t?.active?button('Archive type','data-support-archive'):'')+footer(t&&!t.active?'Save and restore type':'Save request type')+'</form>');
 }
 function handleClick(event){
  const b=event.target.closest('button');if(!b||b.matches('[data-support-add],[data-support-remove],[data-support-class-choice],[data-rf-search-clear]'))return;const next=get();if(!next)return;
  if(b.matches('[data-support-close]'))dialog.close();
  if(b.matches('[data-support-new]')&&next.canSubmit)newRequest(next);
  if(b.matches('[data-support-configure]')&&next.manage)settingsForm(next);
  if(b.dataset.supportList){view=b.dataset.supportList;paint()}
  if(b.dataset.supportCase){const r=scopedRows(next).find(item=>item.id===b.dataset.supportCase);if(r)caseDetails(r)}
  if(b.matches('[data-support-archive]')&&next.manage){
   try{save('configure',{id:dialog.querySelector('[name=id]').value,archive:true});settingsForm(get());paint()}
   catch(error){dialog.querySelector('[data-support-message]').textContent=error.message}
  }
 }
 pane.addEventListener('click',handleClick);
 portalActions?.addEventListener('click',handleClick);
 pane.addEventListener('input',event=>{if(event.target.matches('[data-support-query]')){query=event.target.value;paint()}});
 pane.addEventListener('change',event=>{
  const next=get();if(!next)return;
  if(event.target.matches('[data-support-edit-type]')&&next.manage)settingsForm(next,event.target.value);
  if(event.target.matches('[name=status]')){
   const approval=dialog.querySelector('[data-aara-approval]');if(!approval)return;
   approval.hidden=event.target.value!=='Approved';
   approval.querySelectorAll('select,input').forEach(el=>{el.disabled=approval.hidden;el.required=!approval.hidden});
  }
 });
 pane.addEventListener('submit',event=>{
  const form=event.target,action=form.dataset.supportForm;if(!action)return;
  event.preventDefault();event.stopPropagation();
  const values=new FormData(form),fields={...Object.fromEntries(values),recipients:values.getAll('recipients'),students:values.getAll('students')};
  try{
   save(action,fields);dialog.close();
   if(action==='create'){view='mine';query='';pane.querySelector('[data-support-query]').value=''}
   paint();
  }catch(error){form.querySelector('[data-support-message]').textContent=error.message}
 });
 paint();
 if(initialOpen&&vm.canSubmit&&vm.types.length)newRequest(vm,initialStudent);
}
const guidanceQueues = [
 ['attention','Needs attention','bell-ring','No new referrals or work due today.'],
 ['referrals','Open referrals','clipboard-check','No open referrals are assigned to you.'],
 ['followups','Follow-ups','calendar-days','No follow-ups are scheduled.'],
 ['caseload','My caseload','users','No active support work is assigned to you.']
];
const guidanceActive = status => !['Complete','Completed','Reviewed','Resolved','Recorded','Approved','Closed','Declined','Cancelled'].includes(status);
const guidanceNew = status => ['Received','Open','Awaiting review','New'].includes(status);
const guidanceDate = (date,options) => new Intl.DateTimeFormat('en-AU',{...options,timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
function guidanceStatus(row,today){
 if(row.type==='referral'&&guidanceNew(row.status))return ['New referral','warning'];
 if(row.type!=='referral'&&row.date&&row.date<today)return ['Overdue','critical'];
 if(row.type!=='referral'&&row.date===today)return ['Due today','warning'];
 return [row.type!=='referral'&&row.date?'Due '+guidanceDate(row.date,{day:'numeric',month:'short'}):row.status,'neutral'];
}
function guidanceDashboardView(rows,today){
 const active=rows.filter(row=>row.active??guidanceActive(row.status));
 const referrals=active.filter(row=>row.type==='referral');
 const followups=active.filter(row=>row.type==='followup');
 const attention=active.filter(row=>row.type==='referral'?guidanceNew(row.status):row.date&&row.date<=today);
 const byDate=(a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.title.localeCompare(b.title);
 const caseload=new Set(active.map(row=>row.studentId).filter(Boolean)).size;
 return {lists:{attention:attention.sort(byDate),referrals:referrals.sort(byDate),followups:followups.sort(byDate),caseload:active.sort(byDate)},
  counts:{attention:attention.length,referrals:referrals.length,followups:followups.length,caseload},
  upcoming:followups.filter(row=>row.date>today).slice(0,3)};
}
function mountGuidanceDashboard(host,{get,save,icon}){
 const doc=host.ownerDocument;
 const panel=doc.createElement('section');
 panel.className='rf-guidance-dashboard';
 host.prepend(panel);
 panel.innerHTML='<header class="rf-guidance-heading"><div><p>Guidance Officer</p><h2>Your support work</h2></div><time></time></header>'+
  '<div class="rf-guidance-metrics" role="group" aria-label="Filter assigned support work">'+guidanceQueues.map(([id,label,glyph])=>
   '<button type="button" data-guidance-filter="'+id+'" aria-pressed="false"><span>'+icon(glyph)+esc(label)+'</span><strong></strong></button>').join('')+'</div>'+
  '<div class="rf-guidance-columns"><section aria-labelledby="rf-guidance-queue"><header><h3 id="rf-guidance-queue"></h3><p data-guidance-count></p></header><div data-guidance-list></div></section>'+
  '<section aria-labelledby="rf-guidance-upcoming"><header><h3 id="rf-guidance-upcoming">Coming up</h3><p>Upcoming follow-ups</p></header><div data-guidance-upcoming></div></section></div>'+
  '<p class="rf-guidance-feedback" role="status" aria-atomic="true"></p>';
 const dialog=doc.createElement('dialog');
 dialog.className='rf-ui-dialog rf-guidance-dialog';
 dialog.setAttribute('aria-labelledby','rf-guidance-detail-title');
 panel.append(dialog);
 const find=selector=>panel.querySelector(selector);
 const buttons=[...panel.querySelectorAll('[data-guidance-filter]')];
 let filter='attention',selected='',vm;
 function listRow(row,upcoming){
  const [status,tone]=guidanceStatus(row,vm.today);
  const marker=upcoming?'<span class="rf-guidance-date" aria-hidden="true"><b>'+esc(guidanceDate(row.date,{day:'numeric'}))+'</b>'+esc(guidanceDate(row.date,{month:'short'}))+'</span>':
   '<span class="rf-guidance-initials" aria-hidden="true">'+esc(row.student.split(/\s+/).slice(0,2).map(part=>part[0]||'').join(''))+'</span>';
  return '<button type="button" class="rf-guidance-row'+(upcoming?' is-upcoming':'')+'" data-guidance-record="'+esc(row.key)+'">'+marker+
   '<span><strong>'+esc(row.student)+'</strong><small>'+esc((upcoming?guidanceDate(row.date,{day:'numeric',month:'short'})+' · ':'')+row.title)+'</small></span>'+
   (upcoming?'':'<span class="rf-guidance-status" data-tone="'+tone+'">'+esc(status)+'</span>')+'<span aria-hidden="true">›</span></button>';
 }
 function paint(message='',restoreFocus=false){
  vm=get();
  const {lists,counts,upcoming}=guidanceDashboardView(vm.rows,vm.today);
  const [,title,,empty]=guidanceQueues.find(([id])=>id===filter);
  const date=find('time');
  date.dateTime=vm.today;
  date.textContent=guidanceDate(vm.today,{weekday:'long',day:'numeric',month:'long'});
  for(const button of buttons){
   button.querySelector('strong').textContent=counts[button.dataset.guidanceFilter];
   button.setAttribute('aria-pressed',String(button.dataset.guidanceFilter===filter));
  }
  find('#rf-guidance-queue').textContent=title;
  find('[data-guidance-count]').textContent=lists[filter].length+(lists[filter].length===1?' assigned item':' assigned items');
  find('[data-guidance-list]').innerHTML=lists[filter].map(row=>listRow(row,false)).join('')||'<p class="rf-guidance-empty">'+esc(empty)+'</p>';
  find('[data-guidance-upcoming]').innerHTML=upcoming.map(row=>listRow(row,true)).join('')||'<p class="rf-guidance-empty">No upcoming follow-ups.</p>';
  find('.rf-guidance-feedback').textContent=message;
  if(restoreFocus)buttons.find(button=>button.dataset.guidanceFilter===filter).focus();
 }
 function showRecord(key){
  const row=vm.rows.find(item=>item.key===key);
  if(!row)return;
  selected=key;
  const isReferral=row.type==='referral',canReschedule=row.canChange&&row.type==='followup';
  const action=row.canChange&&(isReferral?(guidanceNew(row.status)?'review':''):'complete');
  const primary=action?'<button type="button" class="rf-ui-button rf-ui-button--primary" data-guidance-action="'+action+'">'+(isReferral?'Start review':'Mark complete')+'</button>':'';
  dialog.innerHTML='<header><div><p>'+esc(({referral:'Referral',followup:'Follow-up',task:'Support task'})[row.type])+'</p><h2 id="rf-guidance-detail-title">'+esc(row.title)+'</h2></div>'+
   '<button type="button" class="rf-ui-button" data-guidance-close aria-label="Close case">×</button></header>'+
   '<p>'+esc(row.student+(row.year?' · Year '+row.year:''))+'</p><dl><div><dt>Status</dt><dd>'+esc(row.status)+'</dd></div><div><dt>'+esc(row.dateLabel)+'</dt><dd>'+
   (row.date?esc(guidanceDate(row.date,{day:'numeric',month:'short',year:'numeric'})):'Not scheduled')+'</dd></div></dl>'+
   (row.detail?'<section class="rf-guidance-detail"><h3>Case details</h3><p>'+esc(row.detail)+'</p></section>':'')+
   (canReschedule?'<form hidden data-guidance-date-form><label for="rf-guidance-new-date">New due date</label><div><input id="rf-guidance-new-date" type="date" name="date" min="'+esc(vm.today)+'" required>'+
    '<button type="submit" class="rf-ui-button rf-ui-button--primary">Save date</button></div></form>':'')+
   '<p role="alert" data-guidance-error></p><footer>'+(canReschedule?'<button type="button" class="rf-ui-button" data-guidance-reschedule>Reschedule</button>':'')+primary+
   '<button type="button" class="rf-ui-button" data-guidance-close>Close</button></footer>';
  dialog.showModal();
 }
 function change(action,date){
  try{
   save(selected,action,date);
   dialog.close();
   paint(({review:'Review started.',complete:'Work marked complete.',reschedule:'Follow-up rescheduled.'})[action],true);
  }catch(error){
   dialog.querySelector('[data-guidance-error]').textContent=error.message;
  }
 }
 panel.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button||!panel.contains(button))return;
  if(button.dataset.guidanceFilter){filter=button.dataset.guidanceFilter;paint();}
  else if(button.dataset.guidanceRecord)showRecord(button.dataset.guidanceRecord);
  else if(button.hasAttribute('data-guidance-close'))dialog.close();
  else if(button.dataset.guidanceAction)change(button.dataset.guidanceAction);
  else if(button.hasAttribute('data-guidance-reschedule')){
   const row=vm.rows.find(item=>item.key===selected),form=dialog.querySelector('form');
   form.hidden=!form.hidden;
   if(!form.hidden){
    const date=form.elements.date;
    date.value=row.date>=vm.today?row.date:vm.today;
    date.focus();
   }
  }
 });
 dialog.addEventListener('submit',event=>{
  if(!event.target.matches('[data-guidance-date-form]'))return;
  event.preventDefault();
  change('reschedule',event.target.elements.date.value);
 });
 paint();
}

const api=Object.freeze({guidanceActive,guidanceDashboardView,mountGuidanceDashboard,attendanceTransferInput,followupCases,saveAttendanceFollowup,officeAttendanceDefaults,saveOfficeDecision,saveAttendanceLabel,officeRollNotes,attendanceMovementRecord,attendanceMovementNotes,attendanceMovementBadge,mountAttendanceMovements,attendanceMovementTimeValid,supportData,supportWorkspace,supportMutation,mountSupport,reportReview,reportPeriod,state,matching,csv,chrome,result,seating,enhance,connect,attendanceReview,attendanceExceptions,serviceReview,absenceReasons,recordAbsenceExplanation,elapsed,validDate,movementTime,movementLiveRows});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RollFlowStudentServices=api;
})(typeof window!=='undefined'?window:globalThis);
