/* Phase 2 presentation contracts. Every adapter must supply already authorised
   records. This module never resolves grants, loads storage, or mutates records. */
(function(root){
'use strict';
const UI=typeof module!=='undefined'&&module.exports?require('./workspace-ui.js'):root.RollFlowWorkspaceUI,esc=UI.escape;
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
function days(day,week=false){if(!validDate(day))return [];const d=new Date(day+'T12:00:00Z');if(week)d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return Array.from({length:week?5:1},(_,i)=>{const x=new Date(d);x.setUTCDate(x.getUTCDate()+i);return x.toISOString().slice(0,10)})}
const norm=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const search=(q,values)=>norm(q).split(/\s+/).filter(Boolean).every(w=>norm(values.join(' ')).includes(w));
const year=v=>v===0?'Prep':v===undefined||v===null?'Not recorded':'Year '+v;
const person=(ctx,id)=>ctx.people?.find(p=>p.id===id)?.name||ctx.staff?.find(p=>p.id===id)?.name||ctx.staffNames?.find(p=>p.id===id)?.name||id||'Unassigned';
function finderProjection(kind,ctx){
 const entries=ctx.people.map(p=>({id:p.id,name:p.name,code:p.code||p.id,username:kind==='staff'?p.username||'':undefined,preferred:p.preferred||'',teaching:kind==='staff'?((ctx.lessons||[]).some(l=>l.staffId===p.id||l.originalStaffId===p.id)?'Allocated lessons':'No recorded allocations'):undefined,groups:[...(p.groups||[])],roles:[...(p.roles||[])],classes:(ctx.classes||[]).filter(c=>(kind==='staff'?c.staffIds:c.studentIds)?.includes(p.id)).map(c=>c.code),status:p.status||(kind==='staff'?'active':'unknown')}));
 const act=code=>({action:'class',label:'View class',icon:'chevron',id:code});
 return {mode:ctx.mode,school:ctx.school,today:ctx.today,entries,groupLabel:kind==='staff'?'Faculty / subject':'Year level',groupPlural:kind==='staff'?'faculties / subjects':'years',tabs:['overview','timetable','classes',...(kind==='staff'?['responsibilities']:ctx.attendance?['attendance']:[]),...(ctx.profileTabs?.[kind]||[])],actions:[],profile(id,day,week){
  const p=entries.find(p=>p.id===id);if(!p)return null;
  const classes=(ctx.classes||[]).filter(c=>p.classes.includes(c.code)),codes=new Set(classes.map(c=>c.code)),selected=new Set(days(validDate(day)?day:ctx.today,week));
  const lessons=(ctx.lessons||[]).filter(l=>selected.has(l.date)&&(kind==='staff'?l.staffId===id||l.originalStaffId===id:codes.has(l.code))).sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start));
  const classRows=classes.map(c=>({title:c.code,detail:[c.name,c.subject,year(c.year)].filter(Boolean).join(' · '),...(ctx.canClasses?{action:act(c.code)}:{})}));
  const counts=ctx.attendance?.students?.[id],fields=counts?[{label:'Present',value:counts.P||0},{label:'Absent',value:counts.A||0},{label:'Late',value:counts.L||0}]:[];
  const extra=ctx.profileExtras?.(kind,id,day,week)||{};
  return {...extra,overview:{fields:[{label:kind==='staff'?'Staff code':'Student ID',value:p.code},{label:kind==='staff'?'Faculty / subject':'Year level',value:p.groups.join(' · ')||'Not recorded'},{label:kind==='staff'?'Responsibilities':'Home group',value:p.roles.join(' · ')||'Not recorded'}],sections:[{title:'Authorised classes',rows:classRows,empty:'No classes available in this responsibility.'}]},timetable:{description:'Only lessons within the current responsibility are included.',sections:[{title:week?'Weekly timetable':'Daily timetable',rows:lessons.map(l=>({title:l.code+' · '+l.period,detail:[l.date,l.start+'–'+l.end,l.room||'Room not assigned'].join(' · '),meta:l.status||'Allocated'})),empty:'No scheduled lessons for this selection.'}]},classes:{sections:[{title:'Authorised classes',rows:classRows,empty:'No classes available in this responsibility.'}]},responsibilities:{fields:[{label:'Responsibilities',value:p.roles.join(' · ')||'Not recorded'}]},attendance:{description:'Submitted marks within your attendance scope only. Late counts as present.',fields,sections:[],actions:ctx.attendance?[{action:'student-attendance',id,label:'Open student attendance'}]:[]}};
 }};
}
const classState=()=>({query:'',selected:'',tab:'overview',classDay:'',classWeek:true,portraits:false,resultLimit:24,limit:24});
function restoreClassFilters(raw){
 const state=classState();
 try{const input=JSON.parse(raw||'{}');if(typeof input?.query==='string')state.query=input.query.slice(0,150)}catch{}
 return state;
}
const timetableState=today=>({date:today,week:false,query:'',year:'',subject:'',staff:'',room:'',period:'',code:'',view:'school',density:'comfortable',scheduleView:'schedule',limit:100});
const button=(text,attr)=>'<button type="button" class="rfsf-button" '+attr+'>'+esc(text)+'</button>';
function select(label,key,values,value){const unique=[...new Set(values.filter(v=>v!==undefined&&v!==null&&v!==''))].sort((a,b)=>String(a).localeCompare(String(b),'en-AU',{numeric:true}));return '<label>'+esc(label)+'<select data-rfw-filter="'+key+'"><option value="">All authorised '+esc(label.toLowerCase())+'</option>'+unique.map(v=>'<option value="'+esc(v)+'" '+(String(value)===String(v)?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'}
function classMatches(ctx,s){
 return ctx.classes.filter(c=>search(s.query,[c.code,c.name,c.subject,...(c.staffIds||[]).map(id=>person(ctx,id))]));
}
function classListCsv(ctx,code){const c=ctx.canStudents&&ctx.classes.find(c=>c.code===code),ids=c&&ctx.classListIds?.(code);if(!c||!ids)return null;const cell=v=>'"'+(/^[=+\-@\t\r]/.test(String(v??''))?"'":'')+String(v??'').replace(/"/g,'""')+'"';return '\uFEFF'+[['Class','Student','Student ID'],...(ctx.people||[]).filter(p=>c.studentIds?.includes(p.id)&&ids.includes(p.id)).map(p=>[c.code,p.name,p.id])].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n'}
function classRollData(ctx,code){
 const klass=ctx?.canStudents&&ctx.classes.find(c=>c.code===code);
 if(!klass)return null;
 const ids=new Set(klass.studentIds);
 const name=p=>p.last?[p.last,p.first].filter(Boolean).join(', '):p.name;
 const students=ctx.people.filter(p=>ids.has(p.id)).sort((a,b)=>name(a).localeCompare(name(b),'en-AU')||a.id.localeCompare(b.id)).map(p=>[name(p),p.year===0?'Prep':p.year??'',p.homeGroup||'']);
 return {school:ctx.school,code:klass.code,teachers:(klass.staffIds||[]).map(id=>person(ctx,id)).join(', '),students};
}
function classRollDocument(roll,stylesheet,now=new Date()){
 const blanks=Array.from({length:12},(_,i)=>'<th scope="col" aria-label="Marking column '+(i+1)+'"></th>').join('');
 const date=new Intl.DateTimeFormat('en-AU',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Australia/Brisbane'}).format(now);
 return '<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><title>'+esc(roll.code)+' class roll</title><link rel="stylesheet" href="'+esc(stylesheet)+'"></head>'+
  '<body class="rf-print-roll"><header><p>'+esc(roll.school)+'</p><h1>Class List</h1><div><strong>'+esc(roll.code)+'</strong><span>'+esc(roll.teachers)+'</span></div></header>'+
  '<table aria-label="Class roll"><colgroup><col class="rf-print-student"><col class="rf-print-year"><col class="rf-print-group"><col span="12"></colgroup>'+
  '<thead><tr><th scope="col">Student</th><th scope="col">Year Level</th><th scope="col">Roll Class</th>'+blanks+'</tr></thead>'+
  '<tbody>'+roll.students.map(student=>'<tr>'+student.map(v=>'<td>'+esc(v)+'</td>').join('')+'<td></td>'.repeat(12)+'</tr>').join('')+'</tbody></table>'+
  '<p class="rf-print-total">Number of students: '+roll.students.length+'</p><footer>'+esc(date)+'</footer></body></html>';
}
function printClassRoll(getContext,code,source){
 const roll=classRollData(getContext(),code);
 if(!roll)return false;
 const document=source.ownerDocument,stylesheet=document.querySelector('link[href*="styles/school-workspaces.css"]')?.href;
 if(!stylesheet)return false;
 const host=source.closest('[data-rfw-kind]')||source.parentElement;
 host.querySelector('[data-rfw-print-frame]')?.remove();
 const frame=document.createElement('iframe');
 frame.className='rf-print-roll-frame';
 frame.dataset.rfwPrintFrame='';
 frame.title='Printable class roll';
 frame.tabIndex=-1;
 frame.setAttribute('aria-hidden','true');
 frame.addEventListener('load',()=>{
  const current=classRollData(getContext(),code);
  if(!frame.isConnected||!source.isConnected||JSON.stringify(current)!==JSON.stringify(roll)){frame.remove();return}
  const view=frame.contentWindow;
  view.addEventListener('afterprint',()=>{frame.remove();if(source.isConnected)source.focus({preventScroll:true})},{once:true});
  view.print();
 },{once:true});
 frame.srcdoc=classRollDocument(roll,stylesheet);
 host.append(frame);
 return true;
}
function classIcon(large=false){
 return '<span class="rfsf-avatar'+(large?' rfsf-avatar-lg':'')+'" aria-hidden="true">'+UI.finderIcon('book')+'</span>';
}
function classResults(ctx,s){
 if(!s.query.trim())return '<div class="rfsf-empty"><span>'+UI.finderIcon('search')+'</span><strong>Find a class to get started</strong><p>Enter a class code, name, subject or teacher. The full class list stays hidden.</p></div>';
 const rows=classMatches(ctx,s),visible=rows.slice(0,s.resultLimit);
 if(!rows.length)return '<div class="rfsf-empty"><span>'+UI.finderIcon('search')+'</span><strong>No matching classes</strong><p>Try another class code, subject or teacher.</p></div>';
 const meta=c=>[c.subject,year(c.year),(c.staffIds||[]).map(id=>person(ctx,id)).join(', ')].filter(Boolean).join(' · ');
 const list='<div class="rfsf-results-list">'+visible.map(c=>{
  const code=esc(c.code),title=c.code+(c.name&&c.name!==c.code?' · '+c.name:'');
  const owned=c.isOwn?'<span class="rfsf-badge rfsf-success">My class</span>':'';
  return '<div class="rf-class-result">'+UI.finderResult({title,detail:meta(c),icon:UI.finderIcon('book'),attributes:'data-rfw-class="'+code+'" data-my-class="'+Boolean(c.isOwn)+'" aria-haspopup="dialog"',trailing:owned})+'<button type="button" class="rfsf-button rf-class-record-button" data-rfw-open-record="'+code+'" aria-label="Open class record for '+code+'" aria-haspopup="dialog" title="Open class record">'+UI.finderIcon('book')+'</button></div>';
 }).join('')+'</div>';
 return list+(rows.length>visible.length?button('Show more ('+(rows.length-visible.length)+' remaining)','data-rfw-more'):'');
}
function classDirectory(ctx,s){
 const heading='<section class="rfsf-panel rfsf-intro"><div class="rfsf-heading"><div><h2>Class Finder</h2></div><div class="rfsf-actions">'+(ctx.actions||[]).map(a=>button(a.label,'data-rfw-action="'+esc(a.id)+'"')).join('')+'</div></div></section>';
 const search=UI.finderSearch({id:'rfw-query',label:'Class code, subject or teacher',searchLabel:'Search classes by code, name, subject or teacher',placeholder:'Search class code, name, subject or teacher…',query:s.query,queryAttribute:'data-rfw-query',clearAttribute:'data-rfw-clear-search',clearLabel:'Clear class search'});
 return '<div class="rfstu-directory">'+heading+'<section class="rfsf-panel rfsf-find">'+search+'<div class="rf-class-results" data-rfw-results aria-label="Class search results">'+classResults(ctx,s)+'</div><span class="rfsf-sr" role="status" data-rfw-announcement></span></section></div>';
}
function classActionDialog({source,container=source.ownerDocument.body,klass,lessons,availability,perform,printRoll,now=Date.now()}){
 const document=source.ownerDocument;
 document.querySelector('[data-rfw-class-actions-dialog]')?.remove();
 const at=(lesson,time)=>Date.parse(lesson.date+'T'+time+':00+10:00');
 const ordered=lessons.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start));
 const current=ordered.find(l=>at(l,l.start)<=now&&now<at(l,l.end))||ordered.find(l=>at(l,l.start)>now)||ordered.at(-1);
 let lesson=current;
 const dayLabel=date=>new Date(date+'T12:00:00+10:00').toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short',timeZone:'Australia/Brisbane'});
 const lessonLabel=l=>[dayLabel(l.date),l.label||l.period,l.start&&l.end?l.start+'–'+l.end:''].filter(Boolean).join(' · ');
 const details='<section class="rf-ui-context"><strong>'+esc([klass.code,klass.subject||klass.name].filter(Boolean).join(' — '))+'</strong><small data-rfw-lesson-info></small></section>';
 const picker=ordered.length>1?'<label class="rf-ui-field">Lesson<select data-rfw-action-lesson>'+ordered.map((l,i)=>'<option value="'+i+'"'+(l===current?' selected':'')+'>'+esc(lessonLabel(l))+'</option>').join('')+'</select></label>':'';
 const dialog=document.createElement('dialog');
 dialog.className='rf-ui-dialog rf-class-actions';
 dialog.dataset.rfwClassActionsDialog='';
 dialog.setAttribute('aria-labelledby','rfw-class-actions-title');
 dialog.innerHTML='<div class="rf-ui-stack"><header class="rf-ui-header"><span class="rf-ui-icon">'+UI.finderIcon('book')+'</span><div class="rf-ui-header-copy"><h2 id="rfw-class-actions-title">Class actions</h2></div><button type="button" class="rf-ui-close" data-master-lesson="close" aria-label="Close" autofocus>×</button></header>'+details+picker+
  '<div class="rf-class-action-options"><button type="button" class="rf-ui-button" data-master-lesson="pin"></button><button type="button" class="rf-ui-button" data-master-lesson="room">Change room</button>'+(printRoll?'<button type="button" class="rf-ui-button" data-master-lesson="print">Print roll</button>':'')+'</div><p class="rf-ui-muted rf-class-action-status" role="status"></p><footer class="rf-ui-footer"><button type="button" class="rf-ui-button rf-ui-button--primary" data-master-lesson="roll"></button></footer></div>';
 const status=dialog.querySelector('[role=status]'),roll=dialog.querySelector('[data-master-lesson=roll]'),pin=dialog.querySelector('[data-master-lesson=pin]'),room=dialog.querySelector('[data-master-lesson=room]');
 function update(message){
  const a=lesson?availability(lesson):{};
  roll.textContent=a.submitted?'View roll':'Mark roll';
  pin.textContent=a.pinned?'Unpin from Supervisions':'Pin to Supervisions';
  pin.setAttribute('aria-pressed',String(Boolean(a.pinned)));
  roll.disabled=!a.roll;pin.disabled=!a.pin;room.disabled=!a.room;
  dialog.querySelector('[data-rfw-lesson-info]').textContent=lesson?[lessonLabel(lesson),lesson.teacher,lesson.room&&'Room '+lesson.room].filter(Boolean).join(' · '):'';
  status.textContent=message||(lesson?(a.note||''):'No scheduled lessons are available for this class.');
 }
 dialog.querySelector('[data-rfw-action-lesson]')?.addEventListener('change',e=>{lesson=ordered[Number(e.target.value)];update()});
 dialog.addEventListener('click',e=>{
  const action=e.target.closest('[data-master-lesson]')?.dataset.masterLesson;
  if(action==='close'||e.target===dialog){dialog.close();return}
  if(action==='print'){if(!printRoll(e.target.closest('button')))update('The class roll is unavailable in your current responsibility.');return}
  if(!lesson||!['roll','pin','room'].includes(action))return;
  if(!availability(lesson)[action]){update('This action is unavailable for the selected lesson.');return}
  if(action!=='pin')dialog.close();
  const message=perform(action,lesson);
  if(action==='pin')update(message);
 });
 dialog.addEventListener('close',()=>{
  dialog.remove();
  if(!document.querySelector('dialog[open]'))source.focus({preventScroll:true});
 });
 update();container.append(dialog);dialog.showModal();
}
function classRender(ctx,s){
 const c=ctx.classes.find(c=>c.code===s.selected),sections=c?(ctx.classSections?.(c)||{}):{};
 let record='';
 if(c){
  const roster=(ctx.people||[]).filter(p=>c.studentIds?.includes(p.id)),lessons=(ctx.lessons||[]).filter(l=>l.code===c.code&&days(validDate(s.classDay)?s.classDay:ctx.today,s.classWeek!==false).includes(l.date)),tabs=[['overview','Overview'],...(ctx.canStudents?[['students','Students']]:[]),...(ctx.attendance?[['attendance','Attendance']]:[]),['timetable','Timetable'],...Object.entries(sections).map(([id,v])=>[id,v.label]),...(ctx.classActions?.(c)?.length?[['actions','Class actions']]:[])],tab=tabs.some(([k])=>k===s.tab)?s.tab:'overview';
  const exportIds=tab==='students'?ctx.classListIds?.(c.code):null;
  const close='<button type="button" class="rf-ui-close" data-rfw-back aria-label="Close class record" autofocus>'+UI.finderIcon('clear')+'</button>';
  const tabButtons=tabs.map(([k,v])=>button(v,'role="tab" id="rfw-tab-'+k+'" aria-controls="rfw-panel" aria-selected="'+(tab===k)+'" tabindex="'+(tab===k?0:-1)+'" data-rfw-tab="'+k+'"')).join('');
  record='<dialog class="rf-ui-dialog rfstu-modal rf-class-record" data-rfw-dialog aria-labelledby="rfw-record-title"><div class="rfstu-record"><header class="rf-ui-header"><h2>Class record</h2>'+close+'</header><section class="rfsf-panel rfsf-profile-head"><div class="rfsf-person-head">'+classIcon(true)+'<div><h3 id="rfw-record-title">'+esc(c.code+' · '+(c.name||c.subject||'Class'))+'</h3><p>'+esc([year(c.year),c.subject].filter(Boolean).join(' · '))+'</p></div></div></section><div class="rfstu-record-body"><div class="rfsf-tabs rfstu-section-nav" role="tablist" aria-label="Class sections">'+tabButtons+'</div><section class="rfsf-panel" id="rfw-panel" role="tabpanel" aria-labelledby="rfw-tab-'+tab+'">';
  if(tab==='overview')record+='<h3>Class details</h3><dl class="rfw-fields"><dt>Class code</dt><dd>'+esc(c.code)+'</dd><dt>Subject</dt><dd>'+esc(c.subject||'Not recorded')+'</dd><dt>Year level</dt><dd>'+esc(year(c.year))+'</dd><dt>Allocated staff</dt><dd>'+esc((c.staffIds||[]).map(id=>person(ctx,id)).join(' · ')||'Not assigned')+'</dd>'+(ctx.canStudents?'<dt>Authorised students</dt><dd>'+roster.length+'</dd>':'')+'</dl>';
  if(tab==='students'){const portrait=p=>typeof p.portraitSrc==='string'&&/^data:image\/svg\+xml[;,]/.test(p.portraitSrc),available=roster.some(portrait);record+='<h3>Authorised student list</h3><div class="rfw-controls">'+(available?button(s.portraits?'Hide recorded portraits':'Show recorded portraits','data-rfw-portraits aria-pressed="'+Boolean(s.portraits)+'"'):'')+(exportIds?button('Download class list CSV','data-rfw-download'):'')+button('Print roll','data-rfw-print')+'</div><p role="status">Showing '+Math.min(roster.length,s.limit)+' of '+roster.length+' authorised students. Downloads and printing include the authorised class list.</p>'+UI.table({headers:['Student','ID',''],rowsHtml:roster.slice(0,s.limit).map(p=>['<span class="rfw-roster-person">'+(s.portraits&&portrait(p)?'<img class="rfw-roster-portrait" src="'+esc(p.portraitSrc)+'" alt="Generated portrait">':'')+esc(p.name)+'</span>',esc(p.id),button('View profile','data-rfw-student="'+esc(p.id)+'"')])});if(roster.length>s.limit)record+=button('Show more students','data-rfw-more');}
  if(tab==='timetable')record+='<h3>Class timetable</h3><div class="rfw-controls"><label>Class timetable day<input type="date" data-rfw-filter="classDay" value="'+esc(validDate(s.classDay)?s.classDay:ctx.today)+'"></label>'+button('Day','data-rfw-class-range="day" aria-pressed="'+(s.classWeek===false)+'"')+button('Week','data-rfw-class-range="week" aria-pressed="'+(s.classWeek!==false)+'"')+'</div>'+UI.table({headers:['Date','Period','Time','Room','Assigned staff','Status'],rowsHtml:lessons.slice(0,s.limit).map(l=>[esc(l.date),esc(l.period),esc(l.start+'–'+l.end),esc(l.room||'Not assigned'),esc(person(ctx,l.staffId)),esc(l.status||'Allocated')])})+(lessons.length>s.limit?button('Show more lessons','data-rfw-more'):'');
  if(tab==='attendance'){const counts=ctx.attendance.classes?.[c.code]||{P:0,A:0,L:0},total=(counts.P||0)+(counts.A||0)+(counts.L||0);record+='<h3>Submitted attendance</h3>'+button('Open class attendance','data-rfw-action="class-attendance"')+'<p>'+esc(total?((counts.P+counts.L)*100/total).toFixed(1)+'% · '+total+' submitted marks':'No submitted attendance in this responsibility.')+'</p>'+UI.table({headers:['Present','Late','Absent'],rowsHtml:[[counts.P||0,counts.L||0,counts.A||0]]})}
  if(sections[tab]){const v=sections[tab];record+='<h3>'+esc(v.label)+'</h3>'+(v.description?'<p>'+esc(v.description)+'</p>':'')+(v.headers?UI.table({headers:v.headers,rowsHtml:(v.rows||[]).slice(0,s.limit).map(row=>row.map(esc))})+(v.rows?.length>s.limit?button('Show more records','data-rfw-more'):''):'')+(v.actions||[]).map(a=>button(a.label,'data-rfw-action="'+esc(a.id)+'"')).join('')}
  if(tab==='actions')record+='<h3>Available class actions</h3><div class="rfsf-actions">'+ctx.classActions(c).map(a=>button(a.label,'data-rfw-action="'+esc(a.id)+'"')).join('')+'</div>';
  record+='</section></div></div></dialog>';
 }
 return '<div class="rf-class-workspace rf-staff-finder rfstu-workspace" data-rfw-kind="classes"'+(c?' data-rfw-profile="'+esc(c.code)+'"':'')+'>'+classDirectory(ctx,s)+record+'</div>';
}
// Work only from the adapter's authorised lessons. Conflict flags never disclose
// a hidden allocation and intentionally describe this visible scope only.
function timetableConflicts(lessons){
 const flags=new Map(),groups=new Map();
 for(const l of lessons)if(/^\d{2}:\d{2}$/.test(l.start)&&/^\d{2}:\d{2}$/.test(l.end)&&l.start<l.end)for(const [kind,id]of [['Staff',l.staffId],['Room',l.room]])if(id){const key=JSON.stringify([l.date,kind,id]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(l)}
 const mark=(l,kind)=>{if(!flags.has(l.id))flags.set(l.id,new Set());flags.get(l.id).add(kind)};
 for(const [key,rows]of groups){const kind=JSON.parse(key)[1];let longest;for(const l of rows.sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end))){if(longest&&l.start<longest.end){mark(l,kind);mark(longest,kind)}if(!longest||l.end>longest.end)longest=l}}
 return flags;
}
function timetableMatches(ctx,s){const dates=new Set(days(s.date,s.week));return (ctx.lessons||[]).filter(l=>dates.has(l.date)&&(!s.year||String(l.year)===s.year)&&(!s.subject||l.subject===s.subject)&&(!s.code||l.code===s.code)&&(!s.staff||l.staffId===s.staff)&&(!s.room||l.room===s.room)&&(!s.period||l.period===s.period)&&search(s.query,[l.code,l.name,l.subject,l.room,l.staffId,person(ctx,l.staffId)]))}
function timetableHighlight(value,query){const text=String(value??''),words=norm(query).split(/\s+/).filter(Boolean);if(!words.length)return esc(text);const chunks=text.split(/(\s+)/);return chunks.map(c=>words.some(w=>norm(c).includes(w))?'<mark>'+esc(c)+'</mark>':esc(c)).join('')}
function lessonIndicator(ctx,l){const now=ctx.now??Date.now(),start=Date.parse(l.date+'T'+l.start+':00+10:00'),end=Date.parse(l.date+'T'+l.end+':00+10:00');return now>=start&&now<end?'In progress':now<start?'Upcoming':''}
function attendanceBackRail(action){
 return '<button type="button" class="rf-attendance-back-rail" '+action+' aria-label="Back to Daily Schedule" title="Back to Daily Schedule"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button>';
}
function dayScheduleLayout(agenda,updates=[],footer=''){
 const items=updates.map(item=>'<article class="rf-day-update"><small'+(item.actionRequired?' class="rf-day-urgent"':'')+'>'+ esc(item.actionRequired?'Action required':item.category||'Notice')+'</small><h3>'+esc(item.title)+'</h3>'+(item.detail?'<p>'+esc(item.detail)+'</p>':'')+(item.control||'')+'</article>').join('');
 return '<div class="rf-day-layout"><div class="rf-day-agenda">'+agenda+'</div><aside class="rf-day-updates" aria-label="Staff updates"><h2>Staff updates</h2>'+
  (items||'<p class="rf-day-updates-empty">No updates to review.</p>')+(footer?'<div class="rf-day-updates-footer">'+footer+'</div>':'')+'</aside></div>';
}
function timetableRender(ctx,s){
 if(ctx.schedule)s.scheduleView='schedule';
 if(!validDate(s.date))s.date=ctx.today;
 const dates=new Set(days(s.date,s.week)),all=ctx.lessons||[],selected=all.filter(l=>dates.has(l.date)),flags=timetableConflicts(selected),staffIds=[...new Set(all.map(l=>l.staffId).filter(Boolean))],hl=v=>timetableHighlight(v,s.query);
 let rows=timetableMatches(ctx,s).sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)||a.code.localeCompare(b.code));
 if(ctx.schedule&&s.scheduleView==='outstanding')rows=rows.filter(l=>l.outstanding===true);
 const compactDay=ctx.schedule&&!s.week;
 const choices=ctx.schedule?[]:[['school','School Timetable'],['year','Year Level'],['staff','Staff'],['classes','Classes'],['rooms','Rooms']];
 const currentView=ctx.schedule?s.scheduleView:s.view,viewButtons=choices.length?'<div class="rfw-controls" role="group" aria-label="'+(ctx.schedule?'Schedule views':'Timetable resource views')+'">'+choices.map(([k,v])=>button(v,'data-rfw-view="'+k+'" aria-pressed="'+(currentView===k)+'"')).join('')+'</div>':'';
 const head='<section class="rfsf-panel"><h2>'+esc(ctx.title||'Master Timetable')+'</h2><p>'+esc(ctx.scopeLabel||'Authorised lesson allocations')+' · '+esc(ctx.school)+'</p>'+viewButtons+'<div class="rfw-controls"><label>School day<input type="date" data-rfw-filter="date" value="'+esc(s.date)+'"></label>'+button('Previous','data-rfw-shift="-1"')+button('Today','data-rfw-today')+button('Next','data-rfw-shift="1"')+button('Day','data-rfw-range="day" aria-pressed="'+(!s.week)+'"')+button('Week','data-rfw-range="week" aria-pressed="'+s.week+'"')+'</div>'+UI.finderSearch({id:'rfw-timetable-query',label:'Search timetable',placeholder:'Search class, staff or room…',query:s.query,queryAttribute:'data-rfw-query',clearLabel:'Clear timetable search'})+'<div class="rfw-controls">'+select('Years','year',all.map(l=>l.year),s.year)+select('Subjects','subject',all.map(l=>l.subject),s.subject)+select('Classes','code',all.map(l=>l.code),s.code)+'<label>Staff<select data-rfw-filter="staff"><option value="">All authorised staff</option>'+staffIds.map(id=>'<option value="'+esc(id)+'" '+(s.staff===id?'selected':'')+'>'+esc(person(ctx,id))+'</option>').join('')+'</select></label>'+select('Rooms','room',all.map(l=>l.room),s.room)+select('Periods','period',all.map(l=>l.period),s.period)+button('Clear filters','data-rfw-clear')+'</div><div class="rfw-controls" role="group" aria-label="Display density">'+['compact','comfortable'].map(d=>button(d==='compact'?'Compact':'Comfortable','data-rfw-density="'+d+'" aria-pressed="'+(s.density===d)+'"')).join('')+'</div><p role="status">'+rows.length+' matching lessons</p></section>';
 const notes=(ctx.events||[]).filter(e=>e.date<=[...dates].at(-1)&&(e.end||e.date)>=[...dates][0]);
 const notices=notes.length?'<section class="rfsf-panel" aria-label="Scheduling exceptions"><h3>School events &amp; scheduling exceptions</h3>'+notes.map(e=>'<p><strong>'+esc(e.title)+'</strong> · '+esc([e.date,e.end!==e.date?e.end:'',e.time,e.category].filter(Boolean).join(' · '))+'</p>').join('')+'<p>Planning notices do not cancel or rewrite lessons.</p></section>':'';
 let body='';
 if(ctx.schedule&&s.scheduleView==='duties'){
  const duties=(ctx.duties||[]).filter(r=>dates.has(r.date)).sort((a,b)=>(a.date+(a.time||'99:99')).localeCompare(b.date+(b.time||'99:99')));
  body='<section class="rfsf-panel"><h3>My Duties</h3><p>'+esc(ctx.dutiesMessage||'Recorded assignments for the selected dates.')+'</p>'+UI.table({headers:['Date','Time','Duty','Status'],rowsHtml:duties.map(r=>[esc(r.date),esc(r.time||'Unscheduled'),esc(r.title),esc(r.status)])})+'</section>';
 }else{
  const detail=l=>{
   if(ctx.schedule&&l.activity)return activity.card(l.activity,l.staffId,ctx.activityStaffName||((id)=>person(ctx,id)),{imported:true,week:s.week});
   const indicator=lessonIndicator(ctx,l),conflicts=[...(flags.get(l.id)||[])],badges=[indicator,l.status,l.relief?'Relief allocation':'',l.roomChanged?'Room changed':'',...conflicts.map(k=>k+' conflict in visible scope')].filter(Boolean);
   const roll=ctx.schedule?ctx.lessonActions?.(l)?.find(action=>action.id==='roll'):null;
   const combined=ctx.schedule?ctx.combinedActions?.(l)||'':'';
   if(ctx.schedule&&s.week){
    const name=l.code+' · '+(l.name||l.subject||'');
    const rollButton=roll?'<button type="button" class="rf-week-roll" data-rfw-lesson="'+esc(l.id)+'" data-rfw-action="roll" aria-label="'+esc(roll.label+' for '+l.code+' on '+l.date)+'"></button>':'';
    return '<article class="rfw-lesson '+(indicator==='In progress'?'rfw-current':'')+'" data-rfw-lesson-card="'+esc(l.id)+'">'+
     '<strong>'+esc(l.start+'–'+l.end+' · '+l.period)+'</strong><h4>'+hl(name)+'</h4><p>'+hl(l.room||'Room not assigned')+'</p>'+
     '<div class="rfw-indicators">'+badges.map(v=>'<span>'+esc(v)+'</span>').join('')+'</div>'+rollButton+combined+'</article>';
   }
   if(compactDay){
    const status=l.status==='Submitted'?'Submitted':l.outstanding?'Roll overdue':l.status==='Draft'?'Draft saved':indicator;
    return '<article class="rfw-lesson rf-imported-day-row '+(l.relief?'rf-imported-relief ':'')+(indicator==='In progress'?'rfw-current':'')+'" data-rfw-lesson-card="'+esc(l.id)+'">'+
     '<div class="rf-imported-day-time"><strong>'+esc(l.start+'–'+l.end)+'</strong><small>'+esc(l.period)+'</small></div>'+
     '<div><h4>'+hl(l.code+' · '+(l.name||l.subject||''))+'</h4><p>'+hl(l.room||'Room not assigned')+'</p>'+
      (l.roomChanged?'<small>Moved from '+esc(l.originalRoom||'original room')+'</small>':'')+
      (l.relief?'<small class="rf-day-change">Cover class <span class="sr-only">Relief allocation</span></small>':'')+'</div>'+
     '<div class="rf-imported-day-action">'+(status?'<small>'+esc(status)+'</small>':'')+
      (roll?button(roll.label,'data-rfw-lesson="'+esc(l.id)+'" data-rfw-action="roll"'):'')+combined+'</div></article>';
   }
   const cls=ctx.canClasses&&ctx.classes?.some(c=>c.code===l.code)&&(!ctx.profileClassCodes||ctx.profileClassCodes.includes(l.code)),staff=ctx.canStaff&&ctx.staff?.some(p=>p.id===l.staffId)&&(!ctx.profileStaffIds||ctx.profileStaffIds.includes(l.staffId));
   return '<article class="rfw-lesson '+(indicator==='In progress'?'rfw-current':'')+'" data-rfw-lesson-card="'+esc(l.id)+'"><strong>'+esc(l.start+'–'+l.end+' · '+l.period)+'</strong><h4>'+hl(l.code+' · '+(l.name||l.subject||''))+'</h4><p>'+hl(l.room||'Room not assigned')+' · '+hl(person(ctx,l.staffId))+'</p><div class="rfw-indicators">'+badges.map(v=>'<span>'+esc(v)+'</span>').join('')+'</div><details><summary>Lesson details</summary><dl class="rfw-fields"><dt>School day</dt><dd>'+esc(l.date)+'</dd><dt>Original staff</dt><dd>'+esc(person(ctx,l.originalStaffId))+'</dd>'+(l.roomChanged?'<dt>Original room</dt><dd>'+esc(l.originalRoom||'Not recorded')+'</dd>':'')+(Number.isInteger(l.studentCount)?'<dt>Authorised students</dt><dd>'+l.studentCount+'</dd>':'')+'</dl><div class="rfw-controls">'+(cls?button('View class profile','data-rfw-lesson="'+esc(l.id)+'" data-rfw-action="class"'):'')+(staff?button('View staff profile','data-rfw-lesson="'+esc(l.id)+'" data-rfw-action="staff"'):'')+(ctx.lessonActions?.(l)||[]).map(a=>button(a.label,'data-rfw-lesson="'+esc(l.id)+'" data-rfw-action="'+esc(a.id)+'"')).join('')+'</div></details></article>';
  };
  if(ctx.tableView&&!s.week&&(!s.view||s.view==='school')){
   body=UI.table({headers:['Date','Period','Time','Class','Assigned staff','Room','Status','Details'],rowsHtml:rows.slice(0,s.limit).map(l=>{const html=detail(l),details=html.slice(html.indexOf('<details>'),html.indexOf('</details>')+10);return [esc(l.date),esc(l.period),esc(l.start+'–'+l.end),hl(l.code),hl(person(ctx,l.staffId)),hl(l.room||'Not assigned'),esc([lessonIndicator(ctx,l),l.status,l.relief?'Relief allocation':'',l.roomChanged?'Room changed':'',...[...(flags.get(l.id)||[])].map(k=>k+' conflict in visible scope')].filter(Boolean).join(' · ')),'<div data-rfw-lesson-card="'+esc(l.id)+'">'+details+'</div>']})})+(rows.length>s.limit?button('Show more lessons','data-rfw-more'):'');
  }else{
  let remaining=s.limit;
  body='<div class="rfw-days '+(s.week?'rfw-week':'')+'">'+days(s.date,s.week).map(date=>{
   const dayRows=rows.filter(l=>l.date===date),visible=dayRows.slice(0,Math.max(0,remaining));remaining-=visible.length;
   const groupKey=({year:'year',staff:'staffId',classes:'code',rooms:'room'})[s.view],groups=new Map();for(const l of visible){const key=groupKey?String(l[groupKey]??'Not recorded'):'';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(l)}
   return '<section class="rfsf-panel rfw-day"><h3>'+esc(date)+'</h3>'+(!dayRows.length?UI.state({title:'No scheduled lessons',message:s.scheduleView==='outstanding'?'No outstanding rolls for this selection.':'No lessons match this day and the selected filters.'}):[...groups].map(([key,ls])=>(key?'<h4 class="rfw-resource-heading">'+esc(s.view==='staff'?person(ctx,key):s.view==='year'?year(Number(key)):key)+'</h4>':'')+ls.map(detail).join('')).join('')+(visible.length<dayRows.length?'<p>More lessons are available below.</p>':''))+'</section>';
  }).join('')+'</div>'+(rows.length>s.limit?button('Show more lessons','data-rfw-more'):'');
  }
 }
 return '<div class="rf-timetable-workspace-p2 rf-staff-finder" data-rfw-kind="timetable" data-rfw-spacing="'+(s.density==='compact'?'compact':'comfortable')+'">'+head+notices+(compactDay?dayScheduleLayout(body,ctx.staffUpdates,ctx.staffUpdatesFooter):body)+'</div>';
}
function connect(document,get){
 const host=el=>el.closest?.('[data-rfw-kind]');const context=el=>{const h=host(el);return h?get(h.dataset.rfwKind):null};
 const focus=sel=>requestAnimationFrame(()=>document.querySelector('[data-rfw-kind] '+sel)?.focus({preventScroll:true}));
 const openRecords=()=>{
  for(const dialog of document.querySelectorAll('[data-rfw-dialog]:not([open])'))dialog.showModal();
 };
 new MutationObserver(changes=>{
  if(changes.some(change=>[...change.addedNodes].some(node=>node.nodeType===1&&(node.matches('[data-rfw-dialog]')||node.querySelector('[data-rfw-dialog]')))))openRecords();
 }).observe(document.getElementById('app')||document.body,{childList:true,subtree:true});
 openRecords();
 function refresh(c,sel){c.render();openRecords();if(sel)focus(sel)}
 function updateResults(c,root){
  root.querySelector('[data-rfw-clear-search]').hidden=!c.state.query;
  root.querySelector('[data-rfw-results]').innerHTML=classResults(c.vm,c.state);
  root.querySelector('[data-rfw-announcement]').textContent=c.state.query.trim()?classMatches(c.vm,c.state).length+' matching classes':'Enter a class search';
 }
 function dismiss(c){
  const code=c.state.selected;
  c.state.selected='';c.state.tab='overview';c.state.limit=24;
  refresh(c);
  const directory=document.querySelector('.rf-class-workspace');
  const result=[...(directory?.querySelectorAll('[data-rfw-open-record]')||[])].find(button=>button.dataset.rfwOpenRecord===code);
  (result||directory?.querySelector('[data-rfw-query]'))?.focus({preventScroll:true});
 }
 document.addEventListener('cancel',e=>{
  if(!e.target.matches?.('[data-rfw-dialog]'))return;
  const c=context(e.target);if(!c)return;
  e.preventDefault();dismiss(c);
 },true);
 document.addEventListener('input',e=>{
  if(!e.target.matches?.('[data-rfw-query]'))return;
  const c=context(e.target);if(!c)return;e.stopImmediatePropagation();
  c.state.query=e.target.value.slice(0,150);
  const root=host(e.target);
  if(root.dataset.rfwKind==='classes'){c.state.resultLimit=24;updateResults(c,root)}
  else{c.state.limit=24;refresh(c,'[data-rfw-query]')}
 },true);
 document.addEventListener('change',e=>{
  const k=e.target.dataset?.rfwFilter;if(!k)return;
  const c=context(e.target);if(!c)return;e.stopImmediatePropagation();
  if(!['date','year','subject','staff','room','period','status','classDay','code'].includes(k)||['date','classDay'].includes(k)&&e.target.value&&!validDate(e.target.value))return;
  c.state[k]=e.target.value;
  c.state.limit=100;refresh(c,'[data-rfw-filter="'+k+'"]');
 },true);
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-rfw-class],[data-rfw-open-record],[data-rfw-student],[data-rfw-tab],[data-rfw-back],[data-rfw-more],[data-rfw-clear],[data-rfw-clear-search],[data-rfw-action],[data-rfw-shift],[data-rfw-today],[data-rfw-range],[data-rfw-class-range],[data-rfw-download],[data-rfw-print],[data-rfw-view],[data-rfw-density],[data-rfw-portraits]'),c=b&&context(b);if(!c)return;e.preventDefault();e.stopImmediatePropagation();const d=b.dataset,s=c.state;
 if(b.hasAttribute('data-rfw-portraits')){s.portraits=!s.portraits;refresh(c,'[data-rfw-portraits]');return}
 if(b.hasAttribute('data-rfw-density')){if(['compact','comfortable'].includes(d.rfwDensity)){s.density=d.rfwDensity;refresh(c,'[data-rfw-density="'+s.density+'"]')}return}
 if(d.rfwView){const values=c.vm.schedule?['schedule','duties',...(c.vm.canAttendance?['outstanding']:[])]:['school','year','staff','classes','rooms'];if(values.includes(d.rfwView)){s[c.vm.schedule?'scheduleView':'view']=d.rfwView;s.limit=100;refresh(c,'[data-rfw-view="'+d.rfwView+'"]')}return}
 if(b.hasAttribute('data-rfw-download')){const data=classListCsv(c.vm,s.selected);if(data){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));a.href=url;a.download='rollflow-class-list.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}return}
 if(b.hasAttribute('data-rfw-print')){printClassRoll(()=>context(b)?.vm,s.selected,b);return}
 if(d.rfwClassRange){s.classWeek=d.rfwClassRange==='week';refresh(c,'[data-rfw-class-range="'+d.rfwClassRange+'"]')}
 else if(d.rfwClass){if(c.vm.classes.some(x=>x.code===d.rfwClass))c.action('class-options',d.rfwClass,b)}
 else if(d.rfwOpenRecord){if(!c.vm.classes.some(x=>x.code===d.rfwOpenRecord))return;s.selected=d.rfwOpenRecord;s.tab='overview';s.classDay=c.vm.today;s.classWeek=true;s.limit=100;refresh(c,'[data-rfw-back]')}
 else if(b.hasAttribute('data-rfw-back'))dismiss(c);
 else if(d.rfwStudent){const cls=c.vm.classes.find(x=>x.code===s.selected);if(c.vm.canStudents&&cls?.studentIds?.includes(d.rfwStudent)&&c.vm.people.some(p=>p.id===d.rfwStudent))c.action('student',d.rfwStudent)}
 else if(d.rfwTab){s.tab=d.rfwTab;refresh(c,'[data-rfw-tab="'+s.tab+'"]')}
 else if(b.hasAttribute('data-rfw-more')){
  if(host(b).dataset.rfwKind==='classes'&&!b.closest('[data-rfw-dialog]')){
   const root=host(b),previous=s.resultLimit;s.resultLimit+=24;updateResults(c,root);
   root.querySelectorAll('[data-rfw-class]')[previous]?.focus({preventScroll:true});
  }else{s.limit+=100;refresh(c,'[data-rfw-more]')}
 }
 else if(b.hasAttribute('data-rfw-clear-search')){
  const root=host(b),input=root.querySelector('[data-rfw-query]');
  s.query='';s.resultLimit=24;input.value='';updateResults(c,root);input.focus({preventScroll:true});
 }
 else if(b.hasAttribute('data-rfw-clear')){Object.assign(s,{query:'',year:'',subject:'',staff:'',room:'',date:s.date&&host(e.target).dataset.rfwKind==='timetable'?s.date:'',period:'',code:'',status:'',browse:'',resultLimit:24,limit:100});refresh(c,'[data-rfw-query]')}
 else if(d.rfwRange){s.week=d.rfwRange==='week';s.limit=100;refresh(c,'[data-rfw-range="'+d.rfwRange+'"]')}
 else if(d.rfwShift){const date=new Date(s.date+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+Number(d.rfwShift)*(s.week?7:1));s.date=date.toISOString().slice(0,10);refresh(c,'[data-rfw-shift="'+d.rfwShift+'"]')}
 else if(b.hasAttribute('data-rfw-today')){s.date=c.vm.today;refresh(c,'[data-rfw-today]')}
 else if(d.rfwAction){const lesson=d.rfwLesson&&c.vm.lessons?.find(l=>l.id===d.rfwLesson);if(d.rfwLesson&&!lesson)return;if(lesson&&d.rfwAction==='class'){if(c.vm.canClasses&&c.vm.classes.some(x=>x.code===lesson.code))c.action('class',lesson.code)}else if(lesson&&d.rfwAction==='staff'){if(c.vm.canStaff&&c.vm.staff.some(x=>x.id===lesson.staffId))c.action('staff',lesson.staffId)}else c.action(d.rfwAction,d.rfwLesson||s.selected||'')}
 },true);
 document.addEventListener('keydown',e=>{
  const directory=e.target.matches?.('[data-rfw-query]')&&e.target.closest('.rf-class-workspace');
  if(directory&&e.key==='Enter'){
   const results=directory.querySelectorAll('[data-rfw-class]');
   if(results.length===1){e.preventDefault();results[0].click()}
   return;
  }
  const b=e.target.closest?.('[data-rfw-tab]'),c=b&&context(b);
  if(!c||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();
  const tabs=[...b.parentElement.querySelectorAll('[data-rfw-tab]')],index=tabs.indexOf(b),step=['ArrowRight','ArrowDown'].includes(e.key)?1:-1;
  const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+step+tabs.length)%tabs.length;
  c.state.tab=tabs[next].dataset.rfwTab;
  refresh(c,'[data-rfw-tab="'+c.state.tab+'"]');
 },true);
}
// Activity sessions have their own roster and receipt. A session never edits a timetabled roll.
const activityRoles=Object.freeze(['principal','deputy','hod','ylc']);
const activityTime=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
function activityPeriods(rows){
 const periods=rows.filter(p=>p.label&&activityTime(p.start)&&activityTime(p.end)&&p.start<p.end).map(({label,start,end,key})=>({id:JSON.stringify([label,start,end]),label,start,end,...(key?{key}:{})}));
 return [...new Map(periods.map(p=>[p.id,p])).values()].sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end)||a.label.localeCompare(b.label));
}
function activitySchedule(schedule,access){
 if(!Array.isArray(schedule)||!schedule.length||schedule.some(day=>!validDate(day?.date)||day.date<access.today))throw Error('Choose at least one current or future school day.');
 if(new Set(schedule.map(day=>day.date)).size!==schedule.length)throw Error('Select each school day once.');
 return schedule.map(({date,allDay,periodIds})=>{
  const available=access.periodsOn(date);
  if(!available.length)throw Error('No timetable periods are available on '+date+'. Choose another school day.');
  const periods=allDay===true?available:Array.isArray(periodIds)?available.filter(p=>periodIds.includes(p.id)):[];
  if(!periods.length||allDay!==true&&periods.length!==periodIds.length)throw Error('Choose periods or All day for '+date+'.');
  const end=periods.reduce((latest,p)=>p.end>latest?p.end:latest,'');
  return {date,start:periods[0].start,end,periods,allDay:allDay===true};
 }).sort((a,b)=>a.date.localeCompare(b.date));
}
function activityCreate(rows,access,input,{id,now=new Date()}){
 if(!access)throw Error('Class Creator requires a leadership responsibility.');
 const title=String(input.title||'').trim(),room=String(input.room||'').trim(),{schedule,teachers,students}=input;
 if(!title||title.length>80||room.length>60)throw Error('Enter a class name of up to 80 characters and a location of up to 60 characters.');
 const slots=activitySchedule(schedule,access);
 const validIDs=(ids,allowed)=>Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length&&ids.every(value=>allowed.has(value));
 if(!Array.isArray(teachers)||teachers.length&&!validIDs(teachers,new Set(activityAssignable(access,slots).map(p=>p.id))))throw Error('Choose teachers available for all selected periods, or leave the class unassigned.');
 for(const {date} of slots)if(!validIDs(students,new Set((access.studentsOn?.(date)||access.students).map(p=>p.id))))throw Error('Choose at least one student from your authorised roster for each selected day.');
 const additions=slots.map((slot,i)=>({id:i===0?id:id+':'+(i+1),...slot,title,room,teachers:teachers.slice(),students:students.slice(),createdBy:access.actor,createdAt:now.toISOString()}));
 if(additions.some(row=>rows.some(r=>r.id===row.id)))throw Error('This activity session already exists.');
 return [...rows,...additions];
}
function activitySubmit(rows,{id,actor,today,marks,now=new Date(),coverage=false}){
 const row=rows.find(r=>r.id===id&&(coverage||r.teachers.includes(actor)));
 if(!row||row.date>today)throw Error('This roll is unavailable in your teaching workspace.');
 if(row.receipt)throw Error('An assigned teacher has already submitted this roll. Reopen it to see the saved marks.');
 if(!marks||Object.keys(marks).length!==row.students.length||row.students.some(id=>!['P','A','L'].includes(marks[id])))throw Error('Mark every student before submitting.');
 return rows.map(r=>r===row?{...r,receipt:{actor,at:now.toISOString(),marks:{...marks},...(!row.teachers.includes(actor)?{coverage:true}:{})}}:r);
}
function activityValidate(rows,students,staff){
 const identities=new Set(),unique=(ids,allowed)=>Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length&&ids.every(id=>allowed.has(id));
 for(const r of rows){
  if(!r||typeof r.id!=='string'||!r.id||identities.has(r.id)||typeof r.title!=='string'||!r.title.trim()||r.title.length>80||typeof r.room!=='string'||r.room.length>60||!validDate(r.date)||!activityTime(r.start)||!activityTime(r.end)||r.start>=r.end||!staff.has(r.createdBy)||!Number.isFinite(Date.parse(r.createdAt))||!unique(r.students,students)||!Array.isArray(r.teachers)||r.teachers.length>0&&!unique(r.teachers,staff))throw Error('Snapshot contains an invalid activity session.');
  if(r.periods!==undefined){
   const valid=Array.isArray(r.periods)&&r.periods.length&&r.periods.every(p=>typeof p?.label==='string'&&p.label&&p.id===JSON.stringify([p.label,p.start,p.end])&&(p.key===undefined||typeof p.key==='string'&&p.key));
   if(!valid||typeof r.allDay!=='boolean')throw Error('Snapshot contains invalid activity periods.');
   const periods=activityPeriods(r.periods);
   if(periods.length!==r.periods.length||r.start!==periods[0].start||r.end!==periods.reduce((latest,p)=>p.end>latest?p.end:latest,''))throw Error('Snapshot contains invalid activity periods.');
  }
  const saved=r.receipt;
  if(saved&&(!(r.teachers.includes(saved.actor)||saved.coverage===true&&staff.has(saved.actor))||!Number.isFinite(Date.parse(saved.at))||!saved.marks||Object.keys(saved.marks).length!==r.students.length||r.students.some(id=>!['P','A','L'].includes(saved.marks[id]))))throw Error('Snapshot contains an invalid activity roll.');
  identities.add(r.id);
 }
}
function activityPicker(label,placeholder,kind){
 return UI.finderSearch({id:'rf-activity-'+kind+'-search',label,placeholder,query:'',queryAttribute:'data-activity-search="'+kind+'"',clearLabel:'Clear '+label.toLowerCase()+' search'});
}
function activityStudentPrompt(){
 return '<div class="rfsf-empty"><span>'+UI.finderIcon('search')+'</span><strong>Find a student to get started</strong><p>Enter a name, student ID or preferred name, or choose a specific filter. The full student list stays hidden.</p></div>';
}
function activityStudentResults(found,selected,limit){
 if(!found.length)return '<div class="rfsf-empty"><span>'+UI.finderIcon('search')+'</span><strong>No matching students found</strong><p>Try another name, student ID or class.</p></div>';
 return '<div class="rfsf-results-list">'+found.slice(0,limit).map(p=>{
  const initials=p.name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join('').toUpperCase();
  return '<label class="rfsf-result rf-activity-student-result"><span class="rfsf-avatar" aria-hidden="true">'+esc(initials)+'</span><span class="rfsf-result-person"><strong>'+esc(p.name)+'</strong><small>'+esc([p.code||p.id,p.preferred,p.year===undefined?'':year(p.year),p.group].filter(Boolean).join(' · '))+'</small></span><input type="checkbox" value="'+esc(p.id)+'" '+(selected.has(p.id)?'checked':'')+'></label>';
 }).join('')+'</div>'+(found.length>limit?button('Show more ('+(found.length-limit)+' remaining)','data-activity-more'):'');
}
function activityDayFields(date,min){
 return '<fieldset class="rf-activity-day" data-activity-day><legend>School day</legend><div class="rf-activity-day-heading"><label class="rf-ui-field">Date<input data-activity-date type="date" value="'+esc(date)+'" min="'+esc(min)+'" required></label><button class="rf-ui-button" type="button" data-activity-remove-day>Remove day</button></div><fieldset class="rf-activity-periods"><legend>Periods</legend><div data-activity-periods></div></fieldset></fieldset>';
}
function activityPeriodLabel(row){return row.allDay?'All day':row.periods?.map(p=>p.label).join(', ')||row.start+'–'+row.end}
function activityCreator(access,rows){
 const scope=new Set(access.students.map(p=>p.id));
 const filters=[...new Set(access.students.flatMap(p=>p.classCodes||[]))].sort((a,b)=>a.localeCompare(b,'en-AU',{numeric:true}));
 const classRows=rows.filter(r=>r.students.every(id=>scope.has(id))).sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start));
 return '<section data-activity-creator><form class="rf-activity-form"><section class="rf-ui-card rf-staff-finder"><header class="rf-activity-head"><h2>Student roster</h2><span data-activity-count="students" role="status"></span></header><div class="rf-activity-student-search">'+activityPicker('Student name, ID or class','Search name, preferred name, student ID or class…','students')+(filters.length?'<label class="rf-ui-field">Class<select data-activity-class-filter data-smart-select="class"><option value="">All classes</option>'+filters.map(code=>'<option>'+esc(code)+'</option>').join('')+'</select></label>':'')+'</div><label class="rf-activity-select" data-activity-bulk hidden><input type="checkbox" data-activity-all> Select all matching students</label><div class="rf-activity-student-results" data-activity-results="students" aria-label="Student search results">'+activityStudentPrompt()+'</div><span class="rfsf-sr" role="status" data-activity-match-count></span><section aria-labelledby="rf-activity-selected-students"><h3 id="rf-activity-selected-students">Review selected students</h3><ul data-activity-selected="students"></ul></section></section>'+
 '<section class="rf-ui-card"><h2>Class details</h2><label class="rf-ui-field">Class name<input name="title" required maxlength="80"></label><section class="rf-activity-schedule" aria-label="Days and periods"><div class="rf-activity-days" data-activity-days>'+activityDayFields(access.today,access.today)+'</div><button type="button" class="rf-ui-button" data-activity-add-day>+ Add day</button><p data-activity-schedule-summary role="status"></p></section>'+
 '<section data-activity-staff>'+activityPicker('Assigned teachers','Search by teacher name or staff ID…','teachers')+'<div class="rf-activity-results" data-activity-results="teachers" hidden></div><div class="rf-activity-chips" data-activity-selected="teachers"></div><p data-activity-count="teachers" role="status"></p></section><label class="rf-ui-field">Location (optional)<input name="room" maxlength="60"></label></section>'+
 '<footer class="rf-ui-footer"><p data-activity-error role="alert" hidden></p><button class="rf-ui-button rf-ui-button--primary" type="submit">Create activity session</button></footer></form>'+
 (classRows.length?'<section class="rf-ui-card rf-activity-history"><h2>Scheduled activity sessions</h2>'+UI.table({headers:['Class','Date and periods','Teachers','Students','Roll'],label:'Scheduled activity sessions',rowsHtml:classRows.map(r=>{
   const available=r.teachers.filter(id=>!access.available||access.available(id,r));
   const state=r.receipt?'Submitted':available.length?'Pending':'Needs a teacher';
   const unavailable=r.receipt?[]:r.teachers.filter(id=>!available.includes(id));
   const status='<span class="'+(state==='Needs a teacher'?'rf-activity-needs-teacher':'')+'">'+state+'</span>';
   const assign=r.receipt?'':' <button type="button" class="rf-ui-button" data-activity-assign="'+esc(r.id)+'">'+(available.length?'Change teachers':'Assign teacher')+'</button>';
   const staff=r.teachers.map(id=>access.teacherName(id)+(unavailable.includes(id)?' (unavailable)':'')).join(', ');
   return [esc(r.title),esc(r.date+' · '+activityPeriodLabel(r)),esc(staff||'Unassigned'),r.students.length,status+assign];
  })})+'</section>':'')+'</section>';
}
function mountActivityCreator(host,access,save,{rows=[],assign}={}){
 const form=host?.querySelector('.rf-activity-form');if(!form)return;
 if(assign)host.addEventListener('click',e=>{
  const button=e.target.closest('[data-activity-assign]');
  if(!button||host.querySelector('.rf-activity-assignment'))return;
  const row=rows.find(r=>r.id===button.dataset.activityAssign&&!r.receipt&&activityVisible(access,r));
  if(row)openActivityAssignment(host,access,row,teachers=>assign(row.id,teachers));
 });
 const chosen={students:new Set(),teachers:new Set()},errors=form.querySelector('[data-activity-error]'),bulk=form.querySelector('[data-activity-all]');
 const result=kind=>form.querySelector('[data-activity-results="'+kind+'"]');
 const box=kind=>form.querySelector('[data-activity-search="'+kind+'"]');
 const selected=kind=>form.querySelector('[data-activity-selected="'+kind+'"]');
 const dayList=form.querySelector('[data-activity-days]');
 const dayFields=()=>[...dayList.querySelectorAll('[data-activity-day]')];
 const readSchedule=()=>dayFields().map(day=>({date:day.querySelector('[data-activity-date]').value,
  allDay:day.querySelector('[data-activity-all-day]')?.checked===true,
  periodIds:[...day.querySelectorAll('[data-activity-period]:checked')].map(input=>input.value)}));
 const selectedSlots=()=>{try{return activitySchedule(readSchedule(),access)}catch{return []}};
 const filter=form.querySelector('[data-activity-class-filter]'),bulkLabel=form.querySelector('[data-activity-bulk]');
 const matchCount=form.querySelector('[data-activity-match-count]');
 let studentLimit=24;
 const narrowed=()=>Boolean(box('students').value.trim()||filter?.value);
 const studentMatches=()=>narrowed()?access.students.filter(p=>
  (!filter?.value||p.classCodes?.includes(filter.value))&&search(box('students').value,[p.name,p.id,p.code,p.preferred,...(p.classes||[])])
 ):[];
 const sync=kind=>{
  const ids=chosen[kind],people=access[kind].filter(p=>ids.has(p.id));
  form.querySelector('[data-activity-count="'+kind+'"]').textContent=ids.size+(kind==='students'?' selected':' assigned');
  selected(kind).innerHTML=kind==='students'?people.map(p=>'<li>'+esc(p.name)+' · '+esc(p.id)+'</li>').join(''):activityTeacherChips(people);
  if(kind==='students'){
   const options=studentMatches(),count=options.filter(p=>ids.has(p.id)).length;
   bulkLabel.hidden=!options.length;
   bulk.disabled=!options.length;bulk.checked=options.length>0&&count===options.length;bulk.indeterminate=count>0&&count<options.length;
  }
 };
 const render=kind=>{
  if(kind==='teachers'){
   const available=activityAssignable(access,selectedSlots()),ids=new Set(available.map(p=>p.id));
   for(const id of chosen.teachers)if(!ids.has(id))chosen.teachers.delete(id);
   result(kind).innerHTML=activityTeacherOptions(available,box(kind).value,chosen.teachers);sync(kind);return;
  }
  const found=studentMatches();
  result(kind).innerHTML=narrowed()?activityStudentResults(found,chosen.students,studentLimit):activityStudentPrompt();
  matchCount.textContent=narrowed()?found.length+' matching '+(found.length===1?'student':'students'):'';
  sync(kind);
 };
 for(const kind of ['students','teachers']){
  box(kind).addEventListener('input',()=>{if(kind==='teachers')result(kind).hidden=!box(kind).value.trim();else studentLimit=24;render(kind)});
  result(kind).addEventListener('change',e=>{if(e.target.checked)chosen[kind].add(e.target.value);else chosen[kind].delete(e.target.value);sync(kind)});
 }
 const staff=form.querySelector('[data-activity-staff]');
 box('teachers').addEventListener('focus',()=>{result('teachers').hidden=!box('teachers').value.trim();render('teachers')});
 staff.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();box('teachers').focus();result('teachers').hidden=true}});
 form.addEventListener('click',e=>{
  if(!staff.contains(e.target))result('teachers').hidden=true;
  const remove=e.target.closest('[data-activity-remove]');
  if(remove){chosen.teachers.delete(remove.dataset.activityRemove);box('teachers').focus();render('teachers')}
 });
 filter?.addEventListener('change',()=>{studentLimit=24;render('students')});
 result('students').addEventListener('click',e=>{
  if(!e.target.closest('[data-activity-more]'))return;
  const firstNew=studentLimit;studentLimit+=24;render('students');
  result('students').querySelectorAll('input')[firstNew]?.focus({preventScroll:true});
 });
 bulk.addEventListener('change',()=>{for(const p of studentMatches()){if(bulk.checked)chosen.students.add(p.id);else chosen.students.delete(p.id)}render('students')});
 const updateSchedule=()=>{
  const fields=dayFields(),slots=selectedSlots();
  for(const day of fields){
   day.querySelector('[data-activity-remove-day]').hidden=fields.length===1;
   for(const period of day.querySelectorAll('[data-activity-period]'))period.disabled=day.querySelector('[data-activity-all-day]').checked;
  }
  form.querySelector('[data-activity-schedule-summary]').textContent=slots.length===1?'1 activity roll':slots.length>1?slots.length+' activity rolls · one per day':'';
  render('teachers');
 };
 const renderPeriods=day=>{
  const date=day.querySelector('[data-activity-date]').value,periods=validDate(date)&&date>=access.today?access.periodsOn(date):[];
  const controls=day.querySelector('[data-activity-periods]');
  controls.innerHTML=periods.length?'<label><input type="checkbox" data-activity-all-day> All day</label>'+periods.map(p=>
   '<label><input type="checkbox" data-activity-period value="'+esc(p.id)+'"><span>'+esc(p.label)+'<small>'+esc(p.start+'–'+p.end)+'</small></span></label>').join(''):
   '<p>'+(date?'No timetable periods on this date.':'Choose a school date.')+'</p>';
 };
 dayList.addEventListener('change',e=>{
  if(e.target.matches('[data-activity-date]'))renderPeriods(e.target.closest('[data-activity-day]'));
  updateSchedule();
 });
 const add=form.querySelector('[data-activity-add-day]');
 add.addEventListener('click',()=>{
  dayList.insertAdjacentHTML('beforeend',activityDayFields('',access.today));
  const day=dayList.lastElementChild;
  renderPeriods(day);updateSchedule();day.querySelector('[data-activity-date]').focus();
 });
 dayList.addEventListener('click',e=>{
  const remove=e.target.closest('[data-activity-remove-day]');
  if(!remove||dayFields().length===1)return;
  remove.closest('[data-activity-day]').remove();updateSchedule();add.focus();
 });
 form.addEventListener('submit',async e=>{
  e.preventDefault();e.stopPropagation();errors.hidden=true;
  const submit=form.querySelector('[type=submit]');if(submit.disabled)return;
  submit.disabled=true;
  try{await save({...Object.fromEntries(new FormData(form)),schedule:readSchedule(),teachers:[...chosen.teachers],students:[...chosen.students]})}
  catch(err){errors.textContent=err.message;errors.hidden=false}
  finally{submit.disabled=false}
 });
 render('students');dayFields().forEach(renderPeriods);updateSchedule();
}
function activityCard(row,actor,staffName,{imported=false,week=false}={}){
 const staff=row.teachers.filter(id=>id!==actor).map(staffName),css=imported?'rfw-lesson '+(week?'':'rf-imported-day-row'):'day-lesson simple-row rf-timetable-card';
 return '<article class="'+css+' rf-activity-session" data-activity-session="'+esc(row.id)+'"><div class="'+(imported?'rf-imported-day-time':'lesson-time')+'"><strong>'+esc(activityPeriodLabel(row))+'</strong><small>Activity session</small></div><div class="lesson-details"><h3>'+esc(row.title)+'</h3><p>'+esc([row.room,row.students.length+' students',staff.length?'Also assigned: '+staff.join(', '):''].filter(Boolean).join(' · '))+'</p></div><div class="lesson-actions">'+(row.receipt?'<span>Submitted</span>':'')+'<button type="button" class="rf-ui-button" data-open-activity="'+esc(row.id)+'">'+(row.receipt?'View roll':'Open roll')+'</button></div></article>';
}
function dailyRollPicker(options){
 if(!options.length)return '';
 return '<details class="rf-ui-card rf-daily-roll-picker"><summary>Find another roll</summary><label class="rf-ui-field">Class or activity<select data-daily-roll-picker data-smart-select="lesson" data-smart-min="1"><option value="">Choose a roll</option>'+options.map(o=>'<option value="'+esc(o.value)+'">'+esc(o.label)+'</option>').join('')+'</select></label><button type="button" class="rf-ui-button" data-open-daily-roll>Open roll</button></details>';
}
function attendanceTable(students,marks,{locked=false,note=()=>'',codeValues=true}={}){
 return UI.table({headers:['Student','ID','Attendance'],label:'Class roll',rowsHtml:students.map(({id,name})=>[esc(name)+note(id),esc(id),'<select name="'+esc(id)+'" aria-label="Attendance for '+esc(name)+'" '+(locked?'disabled':'')+'><option value="">Not marked</option>'+Object.entries({P:'Present',A:'Absent',L:'Late'}).map(([key,label])=>'<option value="'+(codeValues?key:label)+'" '+(marks[id]===(codeValues?key:label)?'selected':'')+'>'+label+'</option>').join('')+'</select>'])});
}
function openActivityRoll(host,{row,today,studentName,staffName,save,returned,photoLayout}){
 if(!host||host.querySelector('[data-activity-roll]'))return;
 const form=document.createElement('form'),locked=Boolean(row.receipt)||row.date>today;
 form.dataset.activityRoll='';form.className='rf-activity-roll-page';
 if(photoLayout)form.dataset.schedulePhotoRoll='';
 const marks=Object.assign(Object.create(null),row.receipt?.marks||{});
 const context=[row.date,activityPeriodLabel(row),row.room].filter(Boolean).join(' · ');
 let saving=false;
 const close=()=>{returned()};
 function refresh(){
  const count=row.students.filter(id=>marks[id]).length,submit=form.querySelector('[type=submit]');
  if(submit)submit.disabled=saving||count!==row.students.length;
  const caption=form.querySelector('.photo-roll-caption span');
  if(caption&&!row.receipt)caption.textContent=count+' of '+row.students.length+' marked';
  const message=form.querySelector('#footerMsg');
  if(message&&!locked)message.textContent=count===row.students.length?'All students marked. Ready to save.':(row.students.length-count)+' students still need marking';
 }
 if(photoLayout)photoLayout(form,{row,marks,locked,period:activityPeriodLabel(row)});
 else form.innerHTML='<header class="rf-ui-header rf-attendance-rail-header rf-imported-roll-header">'+attendanceBackRail('data-activity-close')+'<div class="rf-ui-header-copy"><h1>Take Attendance</h1><p>'+esc(context)+'</p></div></header><h2>'+esc(row.title)+'</h2>'+
  attendanceTable(row.students.map(id=>({id,name:studentName(id)})),marks,{locked})+
  (row.receipt?'<p>Submitted by '+esc(staffName(row.receipt.actor))+'</p>':locked?'<p>Attendance opens on the scheduled date.</p>':'<footer class="rf-ui-footer"><p role="alert" data-activity-error></p><button type="submit" class="rf-ui-button rf-ui-button--primary">Save fictional attendance</button></footer>');
 form.addEventListener('click',e=>{
  if(e.target.closest('[data-activity-close]')){close();return}
  const button=e.target.closest('[data-activity-student]');
  if(!button||locked||saving)return;
  const id=button.dataset.activityStudent,next=({P:'A',A:'L',L:''})[marks[id]]??'P';
  if(next)marks[id]=next;else delete marks[id];
  const card=button.closest('article');
  card.classList.remove('is-p','is-a','is-l');
  if(next)card.classList.add('is-'+next.toLowerCase());
  button.querySelector('.photo-letter').textContent=next||'?';
  button.setAttribute('aria-label',studentName(id)+', '+({P:'Present',A:'Absent',L:'Late'}[next]||'Unmarked'));
  const counts=Object.values(marks);
  for(const mark of ['?','P','A','L'])form.querySelector('[data-activity-count-mark="'+mark+'"]').textContent=mark==='?'?row.students.length-counts.length:counts.filter(x=>x===mark).length;
  refresh();
 });
 form.addEventListener('change',e=>{
  if(locked||saving||!e.target.matches('select')||!row.students.includes(e.target.name))return;
  if(e.target.value)marks[e.target.name]=e.target.value;else delete marks[e.target.name];
  refresh();
 });
 form.addEventListener('submit',async e=>{
  e.preventDefault();e.stopImmediatePropagation();
  if(locked||saving||row.students.some(id=>!marks[id]))return;
  saving=true;refresh();
  try{await save({...marks});UI.showRollSuccess(returned)}
  catch(err){form.querySelector('[data-activity-error]').textContent=err.message;saving=false;refresh()}
 });
 host.replaceChildren(form);refresh();
 form.querySelector('h1')?.setAttribute('tabindex','-1');form.querySelector('h1')?.focus({preventScroll:true});
}
function activityOverlaps(left,right){
 if(!activityTime(right.start)||!activityTime(right.end))return false;
 return (left.periods||[left]).some(p=>p.key&&right.key?p.key===right.key:activityTime(p.start)&&activityTime(p.end)&&p.start<right.end&&right.start<p.end);
}
function activityNotes(rows,{date,start,end,key}){
 const notes=new Map();
 for(const r of rows.filter(r=>r.date===date&&activityOverlaps(r,{start,end,key}))){
  for(const id of r.students){
   const prefix=({P:'Present at',A:'Absent from',L:'Late to'})[r.receipt?.marks?.[id]]||'Scheduled for';
   if(!notes.has(id))notes.set(id,[]);
   notes.get(id).push({label:prefix+' '+r.title,mark:r.receipt?.marks?.[id]||''});
  }
 }
 return notes;
}
function activityNoteContent(notes,id){
 return (notes.get(id)||[]).map(n=>'<small class="rf-activity-roll-note" data-activity-mark-status="'+esc(n.mark)+'">'+esc(n.label)+'</small>').join('');
}
function activityBadge(notes,id){
 return '<span data-activity-context-student="'+esc(id)+'">'+activityNoteContent(notes,id)+'</span>';
}
function refreshActivityBadges(host,notes){
 for(const badge of host.querySelectorAll('[data-activity-context-student]'))badge.innerHTML=activityNoteContent(notes,badge.dataset.activityContextStudent);
}
function activityVisible(access,row){
 const scope=new Set(access.students.map(p=>p.id));
 return row.students.every(id=>scope.has(id));
}
function activityAssignable(access,row){
 const slots=Array.isArray(row)?row:[row];
 return access.teachers.filter(p=>!access.available||slots.every(slot=>access.available(p.id,slot)));
}
function activityAssign(rows,access,id,teachers){
 const row=rows.find(r=>r.id===id);
 if(!access||!row||row.receipt||!activityVisible(access,row))throw Error('This activity roll is unavailable for assignment.');
 const allowed=new Set(activityAssignable(access,row).map(p=>p.id));
 if(!Array.isArray(teachers)||!teachers.length||new Set(teachers).size!==teachers.length||teachers.some(id=>!allowed.has(id)))throw Error('Choose at least one available teacher.');
 return rows.map(r=>r===row?{...r,teachers:teachers.slice()}:r);
}
function activityTeacherChips(teachers){
 return teachers.map(p=>'<button type="button" class="rf-ui-button" data-activity-remove="'+esc(p.id)+'" aria-label="Remove '+esc(p.name)+'">'+esc(p.name)+' ×</button>').join('');
}
function activityTeacherOptions(teachers,query,chosen){
 if(!query.trim())return '';
 const found=teachers.filter(p=>search(query,[p.name,p.id,p.code,...(p.classes||[])]));
 return found.slice(0,60).map(p=>'<label class="rf-activity-option"><input type="checkbox" value="'+esc(p.id)+'" '+(chosen.has(p.id)?'checked':'')+'><span>'+esc(p.name)+'<small>'+esc([p.code||p.id,...(p.classes||[]).slice(0,3)].join(' · '))+'</small></span></label>').join('')+(found.length>60?'<p>First 60 of '+found.length+' matches. Narrow the search to see specific names.</p>':!found.length?'<p>No matches.</p>':'');
}
function openActivityAssignment(host,access,row,save){
 const dialog=host.ownerDocument.createElement('dialog'),teachers=activityAssignable(access,row),chosen=new Set(teachers.filter(p=>row.teachers.includes(p.id)).map(p=>p.id));
 dialog.className='rf-ui-dialog rf-activity-assignment';
 dialog.setAttribute('aria-labelledby','rf-activity-assign-title');
 dialog.innerHTML='<form class="rf-ui-stack"><header class="rf-ui-header"><div class="rf-ui-header-copy"><h2 id="rf-activity-assign-title">Assign teacher</h2><p>'+esc(row.title+' · '+row.date+' · '+activityPeriodLabel(row))+'</p></div><button class="rf-ui-close" type="button" data-assign-close aria-label="Close">×</button></header>'+
 activityPicker('Find a teacher','Search by teacher name or staff ID…','assignment')+'<p data-assigned-count role="status"></p><div class="rf-activity-chips"></div><div class="rf-activity-results" hidden></div><p role="alert" data-activity-error></p><footer class="rf-ui-footer"><button class="rf-ui-button rf-ui-button--primary" type="submit">Save assignment</button></footer></form>';
 const input=dialog.querySelector('input[type=search]'),result=dialog.querySelector('.rf-activity-results'),submit=dialog.querySelector('[type=submit]'),error=dialog.querySelector('[data-activity-error]');
 const chips=dialog.querySelector('.rf-activity-chips');
 const update=()=>{
  dialog.querySelector('[data-assigned-count]').textContent=chosen.size+' assigned';
  chips.innerHTML=activityTeacherChips(teachers.filter(p=>chosen.has(p.id)));
  submit.disabled=!chosen.size;
 };
 const searchTeachers=()=>{
  result.hidden=!input.value.trim();
  result.innerHTML=activityTeacherOptions(teachers,input.value,chosen);
 };
 chips.addEventListener('click',e=>{
  const remove=e.target.closest('[data-activity-remove]');
  if(!remove)return;
  chosen.delete(remove.dataset.activityRemove);
  input.focus();searchTeachers();update();
 });
 input.addEventListener('input',searchTeachers);
 result.addEventListener('change',e=>{if(e.target.checked)chosen.add(e.target.value);else chosen.delete(e.target.value);update()});
 dialog.querySelector('[data-assign-close]').addEventListener('click',()=>dialog.close());
 dialog.querySelector('form').addEventListener('submit',async e=>{
  e.preventDefault();e.stopPropagation();if(submit.disabled)return;submit.disabled=true;error.textContent='';
  try{await save([...chosen]);dialog.close()}catch(err){error.textContent=err.message;update()}
 });
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 host.append(dialog);update();dialog.showModal();input.focus();
}
function combinedStudents(lessons){
 const rows=new Map();
 for(const lesson of lessons){
  for(const p of lesson.students){
   if(!rows.has(p.id))rows.set(p.id,{...p,classes:[],drafts:new Set()});
   const row=rows.get(p.id),mark=lesson.draft?.[p.id];
   if(!row.classes.includes(lesson.code))row.classes.push(lesson.code);
   if(['P','A','L'].includes(mark))row.drafts.add(mark);
  }
 }
 return [...rows.values()].sort((a,b)=>a.name.localeCompare(b.name,'en-AU')||a.id.localeCompare(b.id));
}
function combinedMarks(lessons,marks){
 const roster=combinedStudents(lessons);
 if(lessons.length<2||lessons.some(l=>!l.students.length)||!marks||roster.length!==Object.keys(marks).length||roster.some(p=>!['P','A','L'].includes(marks[p.id])))throw Error('Mark every student on the current combined roster before submitting.');
 return lessons.map(l=>({id:l.id,marks:Object.fromEntries(l.students.map(p=>[p.id,marks[p.id]]))}));
}
function openCombinedRoll(host,{lessons,context,notes,save,returned}){
 if(host.querySelector('.rf-combined-roll')||lessons.length<2)return;
 const roster=combinedStudents(lessons),marks=Object.create(null),dialog=host.ownerDocument.createElement('dialog');
 for(const p of roster)if(p.drafts.size===1)marks[p.id]=[...p.drafts][0];
 dialog.className='rf-ui-dialog rf-activity-roll rf-combined-roll';
 dialog.setAttribute('aria-labelledby','rf-combined-title');
 dialog.innerHTML='<form class="rf-ui-stack"><header class="rf-ui-header rf-attendance-rail-header">'+attendanceBackRail('data-combined-close')+'<div class="rf-ui-header-copy"><h2 id="rf-combined-title">Mark combined classes</h2><p>'+esc(context+' · '+lessons.map(l=>l.code).join(' + '))+'</p></div></header><p role="status" data-combined-count></p>'+
 '<div>'+roster.map(p=>'<div class="rf-activity-mark"><div><strong>'+esc(p.name)+'</strong><small class="rf-combined-class">'+esc(p.classes.join(' · '))+'</small>'+activityBadge(notes,p.id)+'</div><div role="group" aria-label="Attendance for '+esc(p.name)+'">'+Object.entries({P:'Present',A:'Absent',L:'Late'}).map(([k,label])=>'<button type="button" class="rf-ui-button" data-combined-student="'+esc(p.id)+'" data-combined-mark="'+k+'" aria-pressed="'+(marks[p.id]===k)+'">'+label+'</button>').join('')+'</div></div>').join('')+'</div>'+
 '<footer class="rf-ui-footer"><p role="alert" data-activity-error></p><button type="submit" class="rf-ui-button rf-ui-button--primary">Submit '+lessons.length+' rolls</button></footer></form>';
 const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]');
 let saving=false;
 const update=()=>{dialog.querySelector('[data-combined-count]').textContent=Object.keys(marks).length+' of '+roster.length+' students marked';submit.disabled=Object.keys(marks).length!==roster.length};
 dialog.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-combined-close')){dialog.close();return}
  if(saving||!b.dataset.combinedMark)return;
  marks[b.dataset.combinedStudent]=b.dataset.combinedMark;
  for(const button of b.parentElement.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button===b));
  update();
 });
 form.addEventListener('submit',async e=>{
  e.preventDefault();e.stopPropagation();if(saving||submit.disabled)return;saving=true;submit.disabled=true;
  try{await save({...marks});dialog.close();UI.showRollSuccess(returned)}
  catch(err){form.querySelector('[data-activity-error]').textContent=err.message;saving=false;update()}
 });
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 host.append(dialog);update();dialog.showModal();
}
const combinedRoll=Object.freeze({open:openCombinedRoll,marks:combinedMarks});
const activity=Object.freeze({roles:activityRoles,periods:activityPeriods,create:activityCreate,submit:activitySubmit,validate:activityValidate,notes:activityNotes,badge:activityBadge,refreshBadges:refreshActivityBadges,overlaps:activityOverlaps,assign:activityAssign,creator:activityCreator,mount:mountActivityCreator,card:activityCard,open:openActivityRoll});
const api=Object.freeze({validDate,days,search,year,finderProjection,classState,restoreClassFilters,timetableState,classMatches,classListCsv,classRollData,classRollDocument,printClassRoll,classRender,classActionDialog,timetableMatches,timetableConflicts,timetableHighlight,lessonIndicator,timetableRender,dayScheduleLayout,attendanceBackRail,dailyRollPicker,attendanceTable,activity,combinedRoll,connect});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RollFlowSchoolWorkspaces=api;
})(typeof window!=='undefined'?window:globalThis);
