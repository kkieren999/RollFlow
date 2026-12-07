/* Shared service review UI. Adapters supply authorised rows and keep every
   operational mutation behind their existing context and record checks. */
(function(root){
'use strict';
const UI=typeof module!=='undefined'&&module.exports?require('./workspace-ui.js'):root.RollFlowWorkspaceUI,esc=UI.escape;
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
function elapsed(departedAt,returnedAt,now=Date.now()){
 const start=Date.parse(departedAt),end=returnedAt?Date.parse(returnedAt):now;
 return Number.isFinite(start)&&Number.isFinite(end)&&end>=start?Math.floor((end-start)/60000):null;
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
 const view=(label,headers,rows,actions=false)=>({label,headers,rows,actions}),drill=(id,target,label)=>({id,target,label}),aggregate=(map,student)=>[...map].map(([id,c])=>local(id,'','Submitted',[student?(studentMap.get(id)?.name||id)+' · '+id:id,c.P,c.L,c.A,pct(c)],[drill(student?'review-student':'review-class',id,'View underlying rolls')],student?{studentId:id}:{classCode:id})),studentRows=aggregate(byStudent,true),classRows=aggregate(byClass,false),below=studentRows.filter(r=>(byStudent.get(r.id).P+byStudent.get(r.id).L)*100/total(byStudent.get(r.id))<threshold),trend=[...byDay].sort(([a],[b])=>a.localeCompare(b)).map(([day,c])=>local(day,day,'Submitted',[day,c.P,c.L,c.A,pct(c)],[drill('review-day',day,'View daily rolls')])),counts=[...byDay.values()].reduce((a,c)=>({P:a.P+c.P,L:a.L+c.L,A:a.A+c.A}),empty()),drafts=(vm.views.drafts?.rows||[]).filter(r=>(!s.date||r.date===s.date)&&(!s.from||!r.date||r.date>=s.from)&&(!s.to||!r.date||r.date<=s.to)&&(!r.meta?.classCode?!(s.classFilter||s.subject||s.student||s.year):classSet.has(r.meta.classCode))&&(!r.meta?.studentIds||!(s.student||s.year)||r.meta.studentIds.some(id=>eligible.has(id))));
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
function tabs(vm){return [['overview','Overview'],['workflows',vm.workflowLabel||'Current workflows'],...Object.entries(vm.views||{}).map(([id,v])=>[id,v.label]),...(vm.seating?[['seating','Seating plans']]:[])]}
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
 return '<div class="rf-service-controls"><label>Search '+esc(view.label.toLowerCase())+'<input type="search" data-service-filter="query" maxlength="150" value="'+esc(s.query)+'"></label>'+(!vm.attendanceData&&view.rows.some(r=>r.date)?'<label>Date<input type="date" data-service-filter="date" value="'+esc(s.date)+'"></label>':'')+(statuses.length?'<label>Status<select data-service-filter="status"><option value="">All statuses</option>'+statuses.map(v=>'<option '+(s.status===v?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>':'')+'<button type="button" data-service-clear>Clear filters</button></div>';
}
const attendanceWorkspace=vm=>vm.kind==='attendance'&&!!vm.attendanceData&&vm.attendanceOverview!==false;
const attendanceTabs=[['daily','Rolls'],['students','Students'],['trends','Trends']];
const attendanceMore=[['classes','Class attendance'],['drafts','Drafts to review'],['corrections','Correction history'],['workflows','Attendance tools']];
const attendanceDay=(vm,s)=>s.date||vm.today;
const attendanceDateLabel=new Intl.DateTimeFormat('en-AU',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'Australia/Brisbane'});
const attendanceShortDate=new Intl.DateTimeFormat('en-AU',{day:'numeric',month:'short',timeZone:'Australia/Brisbane'});
const schoolDate=date=>new Date(date+'T12:00:00+10:00');
function attendanceSelection(s,vm){
 if(s.tab==='daily')return {...s,date:attendanceDay(vm,s),from:'',to:''};
 return {...s,date:'',student:s.tab==='students'?'':s.student};
}
function attendanceOptions(s,key,label,placeholder,options){
 return '<label>'+esc(label)+'<select data-service-filter="'+key+'"><option value="">'+esc(placeholder)+'</option>'+options.map(([value,name])=>'<option value="'+esc(value)+'" '+(String(s[key])===String(value)?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label>';
}
function attendanceChrome(vm,s){
 if(s.tab==='missing'){s.tab='daily';s.status='Not submitted'}
 if(s.tab==='below')s.tab='trends';
 if(![...attendanceTabs,...attendanceMore].some(([key])=>key===s.tab))s.tab='daily';
 const daily=s.tab==='daily',students=s.tab==='students',tools=s.tab==='workflows';
 const views=attendanceReview(vm,attendanceSelection(s,vm)).views;
 const scope=vm.attendanceData,years=[...new Set(scope.students.map(p=>String(p.year??'')).filter(Boolean))].sort((a,b)=>Number(a)-Number(b)),subjects=[...new Set(scope.classes.map(c=>c.subject).filter(Boolean))].sort();
 const classSelect=attendanceOptions(s,'classFilter','Class',vm.attendanceOwnClasses?'All my classes':'All authorised classes',scope.classes.map(c=>[c.code,c.code+(c.subject?' · '+c.subject:'')]).sort((a,b)=>a[0].localeCompare(b[0])));
 const date=attendanceDay(vm,s),rolls=views.daily.rows;
 const submitted=rolls.filter(r=>r.status==='Submitted').length,outstanding=rolls.filter(r=>r.status==='Not submitted').length,drafts=vm.views.drafts?.rows.length||0;
 const menu=attendanceMore.filter(([key])=>key==='workflows'||vm.views[key]||views[key]);
 const extraView=menu.find(([key])=>key===s.tab)?.[1];
 const filters='<details class="rf-attendance-filters" '+(s.attendanceFilters?'open':'')+'><summary>Filters'+(s.year||s.subject?' •':'')+'</summary><div class="rf-attendance-controls">'+attendanceOptions(s,'year','Year','All years',years.map(y=>[y,y==='0'?'Prep':'Year '+y]))+attendanceOptions(s,'subject','Subject','All subjects',subjects.map(x=>[x,x]))+'<button type="button" data-service-clear>Clear filters</button></div></details>';
 const dates='<div class="rf-attendance-day"><button type="button" data-attendance-day="-1" aria-label="Previous school day">‹</button><label><span>'+esc(date===vm.today?'Today':attendanceDateLabel.format(schoolDate(date)))+'</span><input type="date" aria-label="School day" data-service-filter="date" value="'+esc(date)+'"></label><button type="button" data-attendance-day="1" aria-label="Next school day">›</button></div>';
 const range='<label>From<input type="date" data-service-filter="from" value="'+esc(s.from)+'"></label><label>To<input type="date" data-service-filter="to" value="'+esc(s.to)+'"></label>';
 const search='<label>Search students<input type="search" data-service-filter="query" value="'+esc(s.query)+'" placeholder="Name or student ID"></label>';
 const controls=tools?'':'<div class="rf-attendance-controls">'+(daily?dates:range)+classSelect+(daily?'<label>Roll status<select data-service-filter="status"><option value="">All rolls</option><option value="Not submitted" '+(s.status==='Not submitted'?'selected':'')+'>Needs marking</option><option value="Submitted" '+(s.status==='Submitted'?'selected':'')+'>Submitted</option></select></label>':students?search:s.tab==='trends'?'<label>Threshold (%)<input type="number" min="1" max="100" data-service-filter="threshold" value="'+esc(Number(s.threshold)||90)+'"></label>':'')+filters+'</div>';
 return '<section class="rf-service-bar rf-attendance-header">'+(vm.attendanceShowHeading?'<h1>Attendance Overview</h1>':'')+'<div class="rf-attendance-navigation"><div class="rf-service-tabs" role="tablist" aria-label="Attendance views">'+attendanceTabs.map(([key,label])=>'<button type="button" role="tab" id="rf-service-tab-'+key+'" aria-controls="rf-service-panel" data-service-tab="'+key+'" aria-selected="'+(key===s.tab)+'" tabindex="'+(key===s.tab||key==='daily'&&!attendanceTabs.some(([id])=>id===s.tab)?0:-1)+'">'+label+'</button>').join('')+'</div><details class="rf-attendance-more"><summary aria-label="More attendance views">···</summary><div>'+menu.map(([key,label])=>'<button type="button" id="rf-service-tab-'+key+'" data-service-tab="'+key+'" '+(s.tab===key?'aria-current="page"':'')+'>'+label+'</button>').join('')+'</div></details></div>'+(extraView?'<h2 class="rf-attendance-view-title">'+extraView+'</h2>':'')+controls+
  (daily?'<p class="rf-attendance-summary" role="status"><strong>'+outstanding+' need marking</strong><span>'+submitted+' of '+rolls.length+' rolls submitted</span>'+(drafts?'<button type="button" data-attendance-drafts>'+drafts+' '+(drafts===1?'draft':'drafts')+' to review</button>':'')+'</p>':'')+
  (!daily&&s.from&&s.to&&s.from>s.to?'<p role="alert">From must be on or before To.</p>':'')+'</section><section id="rf-service-panel" role="tabpanel" aria-labelledby="rf-service-tab-'+s.tab+'" class="rf-service-results rf-attendance-results" data-service-results '+(tools?'hidden':'')+'>'+attendanceResult(vm,s,views)+'</section>';
}
function attendanceResult(vm,s,views=attendanceReview(vm,attendanceSelection(s,vm)).views){
 const status=(value)=>value==='Not submitted'?'Needs marking':value==='Pending'||value==='Future'?'Upcoming':value;
 const actions=r=>r.actions.filter(a=>a.id!=='open-roll'||r.status!=='Future').map(a=>'<button type="button" data-service-action="'+esc(a.id)+'" data-service-target="'+esc(a.target||r.id)+'">'+esc(a.id==='open-roll'?(r.status==='Submitted'?'View roll':'Mark roll'):a.id==='correct'?'Correct roll':a.label)+'</button>').join(' ');
 if(s.tab==='daily'){
  const rank={'Not submitted':0,Submitted:1,Pending:2,Future:2};
  const rows=views.daily.rows.filter(r=>!s.status||r.status===s.status).sort((a,b)=>(rank[a.status]??3)-(rank[b.status]??3)||String(a.cells[2]).localeCompare(String(b.cells[2]),'en-AU',{numeric:true})||String(a.cells[1]).localeCompare(String(b.cells[1])));
  if(!rows.length)return '<p class="rf-attendance-empty">'+(s.status?'No rolls match this status.':'No rolls scheduled for this selection.')+'</p>';
  return UI.table({headers:['Period','Class','Status','Action'],label:'Class rolls',rowsHtml:rows.slice(0,s.limit).map(r=>[esc(/^\d+$/.test(r.cells[2])?'Period '+r.cells[2]:r.cells[2]==='ROLL'?'Home group':r.cells[2]),'<strong>'+esc(r.cells[1])+'</strong>','<span class="rf-attendance-status" data-attendance-status="'+esc(r.status)+'">'+esc(status(r.status))+'</span>',actions(r)])})+attendanceMoreRows(rows,s);
 }
 if(s.tab==='students')return attendanceStudents(vm,s,views);
 if(s.tab==='trends'){
  const below=views.below.rows,trend=views.trends.rows;
  const drill=(row,type,label)=>'<button type="button" data-service-action="'+type+'" data-service-target="'+esc(row.id)+'">'+label+'</button>';
  const daily=UI.table({headers:[...views.trends.headers,'Action'],label:'Daily attendance figures',rowsHtml:trend.map(r=>[...r.cells.map(esc),drill(r,'review-day','View rolls')])});
  const classes=UI.table({headers:[...views.classes.headers,'Action'],label:'Attendance by class',rowsHtml:views.classes.rows.map(r=>[...r.cells.map(esc),drill(r,'review-class','View rolls')])});
  const students=UI.table({headers:['Student','Attendance'],label:'Students below threshold',rowsHtml:below.map(r=>['<button type="button" data-attendance-student="'+esc(r.id)+'">'+esc(r.cells[0])+'</button>',esc(r.cells[4])])});
  return trendChart(trend)+'<p>Rates use submitted marks. Late counts as present.</p>'+
   (below.length?'<details><summary>'+below.length+' students below '+esc(Number(s.threshold)||90)+'%</summary>'+students+'</details>':'<p>0 students below '+esc(Number(s.threshold)||90)+'%</p>')+
   '<details><summary>Daily figures</summary>'+daily+'</details><details><summary>Attendance by class</summary>'+classes+'</details>';
 }
 const view=views[s.tab];
 if(!view)return '';
 const rows=matching(view,attendanceSelection(s,vm));
 return UI.table({headers:[...view.headers,...(view.actions?['Action']:[])],label:view.label,rowsHtml:rows.slice(0,s.limit).map(r=>[...r.cells.map(esc),...(view.actions?[actions(r)]:[])])})+attendanceMoreRows(rows,s);
}
function attendanceMoreRows(rows,s){
 return rows.length>s.limit?'<button type="button" data-service-more>Show more records</button>':'';
}
function attendanceStudents(vm,s,views){
 const data=vm.attendanceData,summary=new Map(views.students.rows.map(r=>[r.id,r]));
 const classIds=new Set(data.classes.filter(c=>(!s.classFilter||c.code===s.classFilter)&&(!s.subject||c.subject===s.subject)).flatMap(c=>c.studentIds||[]));
 const eligible=data.students.filter(p=>(!s.year||String(p.year)===s.year)&&(!(s.classFilter||s.subject)||classIds.has(p.id)));
 const list=eligible.filter(p=>norm(p.name+' '+p.id).includes(norm(s.query).trim())&&(!s.recordFilter?.metaValue||p.id===s.recordFilter.metaValue)).sort((a,b)=>a.name.localeCompare(b.name));
 const selected=list.find(p=>p.id===(s.attendanceStudent||s.recordFilter?.metaValue));
 let detail='<p class="rf-attendance-empty">Select a student to see their attendance history.</p>';
 if(selected){
  const marks={P:'Present',L:'Late',A:'Absent'};
  const history=data.records.filter(r=>r.status==='Submitted'&&Object.hasOwn(marks,r.marks?.[selected.id])&&(!s.classFilter||r.code===s.classFilter)&&(!s.subject||data.classes.some(c=>c.code===r.code&&c.subject===s.subject))&&(!s.from||r.date>=s.from)&&(!s.to||r.date<=s.to)).sort((a,b)=>b.date.localeCompare(a.date));
  detail='<h3>'+esc(selected.name)+'</h3>'+(vm.profileStudentIds?.includes(selected.id)?'<button type="button" data-service-profile="'+esc(selected.id)+'">Student profile</button>':'')+(history.length?UI.table({headers:['Date','Class','Period','Mark'],label:'Student attendance history',rowsHtml:history.slice(0,s.limit).map(r=>[esc(validDate(r.date)?attendanceShortDate.format(schoolDate(r.date)):r.date),esc(r.code),esc(r.period),marks[r.marks[selected.id]]])})+attendanceMoreRows(history,s):'<p>No submitted marks in this selection.</p>');
 }
 return '<div class="rf-attendance-students"><div>'+UI.table({headers:['Student','Attendance','Absent','Late'],label:'Student attendance',rowsHtml:list.slice(0,s.limit).map(p=>{
  const totals=summary.get(p.id)?.cells||[];
  return ['<button type="button" data-attendance-student="'+esc(p.id)+'" aria-pressed="'+(p.id===selected?.id)+'">'+esc(p.name)+'</button>',esc(totals[4]||'—'),esc(totals[3]??'—'),esc(totals[2]??'—')];
 })})+(!list.length?'<p>No matching students.</p>':'')+attendanceMoreRows(list,s)+'</div><section class="rf-attendance-history" aria-label="Attendance history">'+detail+'</section></div>';
}
function result(vm,s){
 if(attendanceWorkspace(vm))return attendanceResult(vm,s);
 vm=serviceReview(vm,s);
 if(s.tab==='seating')return seating(vm,s);
 const v=vm.views?.[s.tab];if(!v)return '';
 const catalogue=vm.kind==='movements'&&s.tab==='destinations',rows=matching(v,catalogue?{...s,from:'',to:'',date:'',year:'',subject:'',classFilter:'',student:'',destination:'',issuer:'',owner:'',priority:'',recordFilter:null}:s),body=rows.slice(0,s.limit).map(r=>[...r.cells.map(esc),...(v.actions?[((r.actions||[]).map(a=>'<button type="button" data-service-action="'+esc(a.id)+'" data-service-target="'+esc(a.target||r.id)+'">'+esc(a.label)+'</button>').join(' ')+(r.meta?.studentId&&vm.profileStudentIds?.includes(r.meta.studentId)?' <button type="button" data-service-profile="'+esc(r.meta.studentId)+'">Student profile</button>':'')||'—')]:[])]);
 return (vm.reportData?'<div class="rf-report-caption"><h2>'+esc(vm.title)+' · '+esc(v.label)+'</h2><p>'+esc(vm.contextLabel)+'</p><p>'+esc(vm.reviewNote)+'</p><p>Filters: '+esc(['year','subject','classFilter','student','query','status'].filter(k=>s[k]).map(k=>k+': '+s[k]).join(' · ')||'All authorised records')+'</p></div>':'')+(catalogue?'<p>Current configured destinations. Pass-history filters do not change this list.</p>':'')+(s.tab==='trends'?trendChart(vm.trendRows):'')+(vm.reportData&&s.tab==='comparison'?comparisonChart(rows):'')+'<p role="status">Showing '+Math.min(rows.length,s.limit)+' of '+rows.length+' matching records.'+(v.download?' CSV includes all matching records; print includes displayed records.':'')+'</p>'+UI.table({headers:[...v.headers,...(v.actions?['Action']:[])],rowsHtml:body,label:v.label})+(rows.length>s.limit?'<button type="button" data-service-more>Show more records</button>':'')+(v.download&&rows.length?'<button type="button" data-service-download>'+esc(v.downloadLabel||'Download authorised class list CSV')+'</button><button type="button" data-service-print>Print displayed records</button>':'');
}
function chrome(vm,s){
 if(attendanceWorkspace(vm))return attendanceChrome(vm,s);
 vm=serviceReview(vm,s);
 const list=tabs(vm);if(!list.some(([id])=>id===s.tab))s.tab='overview';
 const directory=s.tab==='overview'&&!vm.summaryInWorkflow&&vm.directory?.length?'<div class="rf-service-controls rf-service-directory"><label>Search authorised records<select data-service-directory><option value="">Find a student, staff member, class or room…</option>'+vm.directory.map(x=>'<option value="'+esc(x.key)+'">'+esc(x.label+' · '+x.detail)+'</option>').join('')+'</select></label></div>':'';
 const quick=s.tab==='overview'&&!vm.summaryInWorkflow&&vm.quickActions?.length?'<div class="rf-service-quick" aria-label="Quick access">'+vm.quickActions.map((a,i)=>'<button type="button" data-service-quick="'+i+'">'+esc(a.label)+'</button>').join('')+'</div>':'';
 return '<section class="rf-service-bar"><div class="rf-service-heading"><h2>'+esc(vm.title||labels[vm.kind]||vm.kind)+'</h2><span>'+esc(vm.contextLabel||'Current responsibility')+'</span></div><div class="rf-service-tabs" role="tablist" aria-label="'+esc(vm.title||labels[vm.kind]||vm.kind)+' sections">'+list.map(([id,label])=>'<button type="button" role="tab" data-service-tab="'+id+'" id="rf-service-tab-'+id+'" aria-controls="'+(["overview","workflows"].includes(id)?"rf-service-workflow-panel":"rf-service-panel")+'" aria-selected="'+(id===s.tab)+'" tabindex="'+(id===s.tab?0:-1)+'">'+esc(label)+'</button>').join('')+'</div>'+directory+(s.tab==='overview'&&!vm.summaryInWorkflow?'<div class="rf-service-metrics">'+(vm.metrics||[]).map(([label,n],i)=>vm.metricLinks?.[i]?'<button type="button" data-service-metric="'+i+'"><span>'+esc(label)+'</span><strong>'+esc(n)+'</strong></button>':'<div><span>'+esc(label)+'</span><strong>'+esc(n)+'</strong></div>').join('')+'</div>'+quick:'')+reviewControls(vm,s)+(vm.reviewNote?'<p>'+esc(vm.reviewNote)+'</p>':'')+controls(vm,s)+'</section><section id="rf-service-panel" role="tabpanel" aria-labelledby="rf-service-tab-'+s.tab+'" class="rf-service-results" data-service-results '+(['overview','workflows'].includes(s.tab)?'hidden':'')+'>'+result(vm,s)+'</section>';
}
function enhance(root,vm,s){
 if(!root||!vm||root.querySelector(':scope > .rf-service-workspace'))return;
 const wrapper=document.createElement('div');wrapper.className='rf-service-workspace';wrapper.dataset.serviceKind=vm.kind;
 const workflow=document.createElement('div');workflow.dataset.serviceWorkflow='';workflow.id='rf-service-workflow-panel';workflow.setAttribute('role','tabpanel');workflow.setAttribute('aria-labelledby','rf-service-tab-'+s.tab);const notices=[];while(root.firstChild){const node=root.firstChild;if(node.nodeType===1&&(node.id==='notice'||node.matches('p.v31-message,p[role=alert],p[role=status]'))){notices.push(node);root.removeChild(node)}else workflow.append(node)}
 for(const panel of workflow.querySelectorAll(':scope > .panel,:scope > .v31-panel')){const heading=panel.firstElementChild;if(panel.children.length===1&&heading?.matches('h1,h2')&&!heading.id&&!panel.id&&panel.textContent.trim()===heading.textContent.trim())panel.remove()}
 UI.enhanceEditor(workflow,{kind:vm.kind});
 wrapper.innerHTML=chrome(vm,s);for(const node of notices)wrapper.prepend(node);workflow.hidden=!['overview','workflows'].includes(s.tab);wrapper.append(workflow);root.append(wrapper);
}
function connect(document,get){
 const host=el=>el.closest?.('[data-service-kind]'),context=el=>{const h=host(el);const c=h&&get(h.dataset.serviceKind);return c?{...c,host:h}:null};
 function updateNow(c,focus){const flow=c.host.querySelector('[data-service-workflow]');c.host.querySelectorAll(':scope > .rf-service-bar,:scope > .rf-service-results').forEach(x=>x.remove());c.host.insertAdjacentHTML('afterbegin',chrome(c.vm,c.state));flow.hidden=!['overview','workflows'].includes(c.state.tab);flow.setAttribute('aria-labelledby','rf-service-tab-'+c.state.tab);if(focus)requestAnimationFrame(()=>c.host.querySelector(focus)?.focus({preventScroll:true}))}
 // A committing native date/number field may dispatch change again while it
 // loses focus. Batch the structural update so blur cannot remove the same bar twice.
 const pendingUpdates=new WeakMap();
 function update(c,focus){let task=pendingUpdates.get(c.host);if(task){task.c=c;if(focus)task.focus=focus;return}task={c,focus};pendingUpdates.set(c.host,task);queueMicrotask(()=>{try{if(task.c.host.isConnected)updateNow(task.c,task.focus)}finally{pendingUpdates.delete(c.host)}})}
 function selectTab(c,id){const candidates=attendanceWorkspace(c.vm)?[...attendanceTabs,...attendanceMore]:tabs(serviceReview(c.vm,c.state));if(!candidates.some(([key])=>key===id))return;const s=c.state;if(attendanceWorkspace(c.vm)&&s.tab!==id){s.query='';s.attendanceFilters=false}s.tab=id;s.status='';s.limit=100;if(id==='destinations')s.query='';if(id==='seating'&&s.classFilter)s.classCode=s.classFilter;update(c,attendanceWorkspace(c.vm)&&attendanceMore.some(([key])=>key===id)?'.rf-attendance-more summary':'[data-service-tab="'+id+'"]')}
 document.addEventListener('toggle',e=>{if(e.target.isConnected&&e.target.matches?.('.rf-attendance-filters')){const c=context(e.target);if(c)c.state.attendanceFilters=e.target.open}},true);
 document.addEventListener('input',e=>{if(!e.target.matches?.('[data-service-filter=query]'))return;const c=context(e.target);if(!c)return;e.stopImmediatePropagation();c.state.query=e.target.value.slice(0,150);c.state.limit=100;c.host.querySelector('[data-service-results]').innerHTML=result(c.vm,c.state)},true);
 document.addEventListener('change',e=>{const c=context(e.target);if(!c)return;const k=e.target.dataset.serviceFilter;if(e.target.hasAttribute('data-service-directory')){e.stopImmediatePropagation();const item=c.vm.directory?.find(x=>x.key===e.target.value);if(item)c.action('dashboard-search',item.key);return}if(k&&['date','status','from','to','threshold',...filterKeys].includes(k)){if(['date','from','to'].includes(k)&&e.target.value&&!validDate(e.target.value))return;if(k==='threshold'&&(!Number.isInteger(Number(e.target.value))||Number(e.target.value)<1||Number(e.target.value)>100))return;e.stopImmediatePropagation();c.state[k]=k==='threshold'?Number(e.target.value):e.target.value;c.state.limit=100;update(c,'[data-service-filter="'+k+'"]')}else if(e.target.hasAttribute('data-service-seat-class')){e.stopImmediatePropagation();c.state.classCode=e.target.value;c.state.seatStamp='';update(c,'[data-service-seat-class]')}else if(e.target.hasAttribute('data-service-columns')){e.stopImmediatePropagation();c.state.columns=Number(e.target.value);update(c,'[data-service-columns]')}},true);
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-report-period],[data-service-tab],[data-service-clear],[data-service-more],[data-service-action],[data-service-seat],[data-service-seat-save],[data-service-seat-reset],[data-service-download],[data-service-metric],[data-service-quick],[data-service-profile],[data-service-print],[data-attendance-day],[data-attendance-student],[data-attendance-drafts]'),c=b&&context(b);if(!c)return;e.preventDefault();e.stopImmediatePropagation();const d=b.dataset,s=c.state;
  if(d.attendanceDay!==undefined){
   const shift=Number(d.attendanceDay);let next=shiftDay(attendanceDay(c.vm,s),shift);
   while([0,6].includes(new Date(next+'T12:00:00Z').getUTCDay()))next=shiftDay(next,shift);
   s.date=next;s.limit=100;update(c,'[data-attendance-day="'+shift+'"]');return;
  }
  if(d.attendanceStudent!==undefined){s.attendanceStudent=d.attendanceStudent;if(s.tab!=='students'){s.tab='students';s.query='';s.limit=100;s.attendanceFilters=false}update(c,'[data-attendance-student="'+CSS.escape(d.attendanceStudent)+'"]');return;}
  if(d.attendanceDrafts!==undefined){selectTab(c,'drafts');return;}
  if(d.reportPeriod){if(!c.vm.reportData)return;const dates=[...(c.vm.reportData.attendance?.records||[]),...(c.vm.reportData.events||[])].map(r=>r.date).filter(validDate).sort();s.to=d.reportPeriod==='all'?(dates.at(-1)||c.vm.today):c.vm.today;s.from=d.reportPeriod==='all'?(dates[0]||s.to):shiftDay(s.to,-Number(d.reportPeriod)+1);s.date='';s.reportDrill=null;update(c);return}
  if(d.serviceMetric!==undefined){const vm=serviceReview(c.vm,s),link=vm.metricLinks?.[Number(d.serviceMetric)];if(link?.action)c.action(link.action,link.target||'');else if(link){s.tab=link.tab;s.status=link.status||'';s.query=link.query||'';if(link.date!==undefined)s.date=link.date;update(c,'[data-service-tab="'+s.tab+'"]')}return}
  if(d.serviceQuick!==undefined){const a=c.vm.quickActions?.[Number(d.serviceQuick)];if(a)c.action(a.action||'navigate',a.target||'');return}
  if(d.serviceProfile){if(c.vm.profileStudentIds?.includes(d.serviceProfile))c.action('student-profile',d.serviceProfile);return}
  if(b.hasAttribute('data-service-print')){if(serviceReview(c.vm,s).views?.[s.tab]?.download)window.print();return}
  if(d.serviceTab)selectTab(c,d.serviceTab)
  else if(b.hasAttribute('data-service-clear')){Object.assign(s,{role:'',actor:'',eventAction:'',recordType:'',reportDrill:null,query:'',date:'',status:'',recordFilter:null,limit:100,from:'',to:'',year:'',subject:'',classFilter:'',student:'',destination:'',issuer:'',owner:'',priority:'',category:'',attendanceFilters:false});update(c,attendanceWorkspace(c.vm)?'.rf-attendance-filters summary':'[data-service-filter=query]')}
  else if(b.hasAttribute('data-service-more')){s.limit+=100;update(c)}
  else if(d.serviceAction==='report-drill'){const vm=serviceReview(c.vm,s),row=Object.values(vm.views).flatMap(v=>v.rows).find(r=>r.actions?.some(a=>a.id==='report-drill'&&a.target===d.serviceTarget));if(row){try{s.reportDrill=JSON.parse(d.serviceTarget);s.tab='detail';s.query='';s.status='';update(c)}catch{}}return}
  else if(d.serviceAction&&['review-student','review-class','review-day'].includes(d.serviceAction)){const vm=attendanceReview(c.vm,attendanceWorkspace(c.vm)?attendanceSelection(s,c.vm):s),row=Object.values(vm.views).flatMap(v=>v.rows).find(r=>(r.actions||[]).some(a=>a.id===d.serviceAction&&a.target===d.serviceTarget));if(row){s[d.serviceAction==='review-day'?'date':d.serviceAction==='review-class'?'classFilter':'student']=d.serviceTarget;s.tab='daily';s.status='';s.query='';update(c,'[data-service-tab=daily]')}return}
  else if(d.serviceAction){const row=Object.values(c.vm.views||{}).flatMap(v=>v.rows).find(r=>(r.actions||[]).some(a=>a.id===d.serviceAction&&(a.target||r.id)===d.serviceTarget));if(row)c.action(d.serviceAction,d.serviceTarget)}
  else if(b.hasAttribute('data-service-download')){const v=serviceReview(c.vm,s).views?.[s.tab];if(!v?.download)return;const blob=new Blob([csv(v.headers,matching(v,s).map(r=>r.cells))],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=v.filename||'rollflow-authorised-class-list.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  else {const cls=c.vm.seating?.classes.find(x=>x.code===s.classCode);if(!cls?.canEdit)return;
   if(d.serviceSeat&&s.seatOrder.includes(d.serviceSeat)){if(s.seatSelected&&s.seatSelected!==d.serviceSeat){const a=s.seatOrder.indexOf(s.seatSelected),b=s.seatOrder.indexOf(d.serviceSeat);[s.seatOrder[a],s.seatOrder[b]]=[s.seatOrder[b],s.seatOrder[a]];s.seatSelected=''}else s.seatSelected=d.serviceSeat;update(c,'[data-service-seat="'+d.serviceSeat+'"]')}
   else if(b.hasAttribute('data-service-seat-reset')){s.seatOrder=cls.students.map(p=>p.id);s.seatSelected='';update(c)}
   else if(b.hasAttribute('data-service-seat-save'))c.action('save-seats',cls.code,{order:s.seatOrder.slice(),columns:s.columns});
  }
 },true);
 document.addEventListener('keydown',e=>{const b=e.target.closest?.('[role=tab][data-service-tab]'),c=b&&context(b);if(!c||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const list=attendanceWorkspace(c.vm)?attendanceTabs:tabs(serviceReview(c.vm,c.state)),i=list.findIndex(([id])=>id===b.dataset.serviceTab),j=e.key==='Home'?0:e.key==='End'?list.length-1:(i+(e.key==='ArrowRight'?1:-1)+list.length)%list.length;selectTab(c,list[j][0])},true);
}
const api=Object.freeze({reportReview,reportPeriod,state,matching,csv,chrome,result,seating,enhance,connect,attendanceReview,serviceReview,elapsed,validDate,movementTime});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RollFlowStudentServices=api;
})(typeof window!=='undefined'?window:globalThis);
