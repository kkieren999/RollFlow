/* Presentation helpers for administrator workspaces; adapters retain authority. */
(function(root){
'use strict';
const titles={accounts:'Account Management',roles:'Roles & Permissions',leadership:'Leadership Assignments',audit:'Audit & Activity',timetable:'Timetable Management',imports:'OneSchool Import Centre',settings:'Settings'};
const row=(id,date,status,cells,actions=[])=>({id:String(id),date,status,cells,search:[...cells],actions});
const view=(label,headers,rows,actions=false,download=false)=>({label,headers,rows,actions,download,downloadLabel:'Download filtered review CSV',filename:'rollflow-system-review.csv'});
function model(kind,mode,metrics=[],views={}){return {kind:'system-'+kind,title:titles[kind],contextLabel:mode+' · administrator',workflowLabel:kind==='audit'?'History guide':kind==='timetable'?'Source & publishing':kind==='imports'?'Setup & publication':'Manage settings & access',metrics,views};}
function complete(vm){
 const imported=vm.contextLabel.startsWith('Imported'),kind=vm.kind.replace('system-',''),all=Object.values(vm.views).flatMap(v=>v.rows),values=k=>[...new Set(all.map(r=>r.meta?.[k]).filter(Boolean))].sort();
 if(kind==='accounts'){
  for(const r of all){r.meta={...r.meta,role:String(r.cells[imported?4:2]||'None')};if(r.actions?.length&&!r.actions.some(a=>a.id==='system-activity'))r.actions.push({id:'system-activity',target:r.id,label:'Recorded account activity'});}
  vm.filterOptions={role:values('role')};vm.metricLinks=vm.metrics.map(([label])=>({tab:/First sign-in/.test(label)?'pending':/Inactive\/expired/.test(label)?'restricted':/^Inactive/.test(label)?'inactive':/^Active/.test(label)?'active':'accounts'})).map(l=>vm.views[l.tab]?l:{tab:'accounts'});
 }else if(kind==='audit'){
  vm.filterOptions={actor:values('actor'),eventAction:values('eventAction'),recordType:values('recordType')};
  vm.reviewNote='Recorded browser-local activity only; not a tamper-proof audit. Rejected operations appear only if a source recorded them. Missing historic sources are unavailable, not evidence that no changes occurred.';
 }else if(kind==='roles'){
  vm.views.matrix=vm.views.templates&&{...vm.views.templates,label:'Permission matrix'};
  vm.views.boundaries=view('Permission boundaries',['Layer','Enforcement'],[['Module access','Existing role/context sections only'],['Record scope','School, subject, year, assigned or referred scope'],['Field visibility','Private notes and credential data are excluded from review tables'],['Actions','Existing handlers recheck authority and stale data'],['Teaching','Dated allocation authority is separate from leadership'],['Expiry','Existing expiry and revocation checks remain authoritative']].map(([k,v])=>row(k,'','Guide',[k,v])));
 }else if(kind==='settings'){
  vm.views.capabilities=view('Configuration availability',['Area','Availability','Where to manage'],(imported?[
   ['School profile','Source-managed','Reviewed setup and publication'],['Appearance','Personal preferences','My Preferences in the account menu'],['Teaching allocations','Source-managed','Timetable imports and authorised relief allocations'],['Attendance thresholds','Supported','Current school settings form'],['Student action types / responses','Unavailable','Imported configuration dictionaries are not supplied'],['Movement destinations','Supported','Current school settings form; same operational destination store'],['Scheduling','Source-managed','Timetable source periods and rooms'],['Data and version','Supported','Data & history; current build stamp']
  ]:[['School profile','Training model','Existing setup and data controls'],['Appearance','Personal preferences','My Preferences in the account menu'],['Teaching access / expiry / restrictions','Supported','Account Management'],['Teaching module visibility','Supported','Current teaching module settings'],['Student actions','Supported existing configuration','Classroom Management administration'],['Movement destinations','Supported existing configuration','Student Movements'],['Scheduling','Supported existing configuration','Timetable Management'],['Data and version','Supported','Current build stamp and local dataset review']]).map(([k,s,v])=>row(k,'',s,[k,s,v])));
 }
 return vm;
}
function conflicts(lessons,limit=2000){
 const groups=new Map(),rows=[];let limited=false;
 for(const l of lessons)for(const [type,value] of [['Staff',l.staff],['Room',l.room]])if(value){const k=JSON.stringify([type,l.date,value]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(l)}
 outer:for(const [key,list]of groups){const [type,date,value]=JSON.parse(key),active=[];list.sort((a,b)=>a.start.localeCompare(b.start));for(const l of list){for(let i=active.length-1;i>=0;i--)if(active[i].end<=l.start)active.splice(i,1);for(const p of active){if(rows.length===limit){limited=true;break outer}rows.push(row(type+rows.length,date,'Overlap',[date,type,value,p.code+' · '+p.period,l.code+' · '+l.period,l.start+'–'+(p.end<l.end?p.end:l.end)]))}active.push(l)}}
 return {rows,limited};
}
function auditViews(rows){rows=rows.map(r=>({...r,date:Number.isFinite(Date.parse(r.cells[0]))?new Date(Date.parse(r.cells[0])+10*3600000).toISOString().slice(0,10):r.date,meta:{...r.meta,actor:String(r.cells[1]),eventAction:String(r.cells[2]),recordType:r.category}}));const make=(label,predicate)=>view(label,['Recorded','Actor','Action','Subject','Detail'],rows.filter(predicate),false,true);return {activity:make('Activity history',()=>true),accounts:make('Account changes',r=>r.category==='accounts'),permissions:make('Permission changes',r=>r.category==='permissions'),attendance:make('Attendance corrections',r=>r.category==='attendance'),imports:make('Imports & publications',r=>r.category==='imports'),operations:make('Operational changes',r=>r.category==='operations')};}
const api=Object.freeze({titles,row,view,model,conflicts,auditViews,complete});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RollFlowSystemWorkspaces=api;
})(typeof window!=='undefined'?window:globalThis);
