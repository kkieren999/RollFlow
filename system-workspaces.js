/* Presentation helpers for administrator workspaces; adapters retain authority. */
(function(root){
'use strict';
const titles={accounts:'Account Management',roles:'Roles & Permissions',leadership:'Leadership Assignments',audit:'Audit & Activity',timetable:'Timetable Management',imports:'OneSchool Import Centre',settings:'Settings'};
const row=(id,date,status,cells,actions=[])=>({id:String(id),date,status,cells,search:[...cells],actions});
const view=(label,headers,rows,actions=false,download=false)=>({label,headers,rows,actions,download,downloadLabel:'Download filtered review CSV',filename:'rollflow-system-review.csv'});
function model(kind,mode,metrics=[],views={}){return {kind:'system-'+kind,title:titles[kind],contextLabel:mode+' · administrator',workflowLabel:kind==='audit'?'History guide':kind==='timetable'?'Source & publishing':kind==='imports'?'Setup & publication':'Manage settings & access',metrics,views};}
function conflicts(lessons,limit=2000){
 const groups=new Map(),rows=[];let limited=false;
 for(const l of lessons)for(const [type,value] of [['Staff',l.staff],['Room',l.room]])if(value){const k=JSON.stringify([type,l.date,value]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(l)}
 outer:for(const [key,list]of groups){const [type,date,value]=JSON.parse(key),active=[];list.sort((a,b)=>a.start.localeCompare(b.start));for(const l of list){for(let i=active.length-1;i>=0;i--)if(active[i].end<=l.start)active.splice(i,1);for(const p of active){if(rows.length===limit){limited=true;break outer}rows.push(row(type+rows.length,date,'Overlap',[date,type,value,p.code+' · '+p.period,l.code+' · '+l.period,l.start+'–'+(p.end<l.end?p.end:l.end)]))}active.push(l)}}
 return {rows,limited};
}
function auditViews(rows){const make=(label,predicate)=>view(label,['Recorded','Actor','Action','Subject','Detail'],rows.filter(predicate),false,true);return {activity:make('Activity history',()=>true),accounts:make('Account changes',r=>r.category==='accounts'),permissions:make('Permission changes',r=>r.category==='permissions'),attendance:make('Attendance corrections',r=>r.category==='attendance'),imports:make('Imports & publications',r=>r.category==='imports'),operations:make('Operational changes',r=>r.category==='operations')};}
const api=Object.freeze({titles,row,view,model,conflicts,auditViews});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RollFlowSystemWorkspaces=api;
})(typeof window!=='undefined'?window:globalThis);
