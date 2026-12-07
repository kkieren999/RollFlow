/* Search-first Staff Management, shared by both Admin data modes.
   View and navigation only: adapters provide authorised directory/profile data. */
(function(root){
'use strict';
const UI=typeof module!=='undefined'&&module.exports?require('./workspace-ui.js'):root.RollFlowWorkspaceUI;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={search:'<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.4 15.4 4.4 4.4"/>',person:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',users:'<circle cx="9" cy="7" r="4"/><path d="M1 21v-2a8 8 0 0 1 16 0v2m1-18a4 4 0 0 1 0 8m0 3a6 6 0 0 1 5 6"/>',chevron:'<path d="m9 6 6 6-6 6"/>',back:'<path d="m14 6-6 6 6 6"/>',clear:'<path d="m6 6 12 12M18 6 6 18"/>',plus:'<path d="M12 4v16M4 12h16"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/>',shield:'<path d="m12 3 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6Z"/><path d="m8 12 3 3 5-6"/>',edit:'<path d="m4 16 12-12 4 4-12 12H4zM13 7l4 4"/>',table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18m-12-5v10"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',empty:'<circle cx="10" cy="8" r="4"/><path d="M2 21v-3a7 7 0 0 1 9-6"/><circle cx="17" cy="16" r="4"/><path d="m20 19 3 3"/>'};
const icon=name=>'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(icons[name]||icons.chevron)+'</svg>';
const tabs=[['overview','Overview'],['timetable','Timetable'],['classes','Classes'],['responsibilities','Responsibilities'],['workforce','Workforce'],['account','Account']];
const availableTabs=vm=>tabs.filter(([key])=>!vm.tabs||vm.tabs.includes(key));
const state=()=>({query:'',faculty:'',status:'all',role:'',teaching:'',selected:'',tab:'overview',day:'',week:false,mode:'list',limit:12});
const dateValid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
function dates(day,week=false){
 if(!dateValid(day))return [];
 const base=new Date(day+'T12:00:00Z'),offset=week?(base.getUTCDay()+6)%7:0;
 base.setUTCDate(base.getUTCDate()-offset);return Array.from({length:week?7:1},(_,i)=>{const d=new Date(base);d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10)});
}
const statusText={active:'Active',pending:'Pending setup',inactive:'Inactive'};
const badge=(text,tone='neutral')=>'<span class="rfsf-badge rfsf-'+(['success','warning','neutral','info'].includes(tone)?tone:'neutral')+'">'+esc(text)+'</span>';
const statusBadge=p=>badge(statusText[p.status]||'Unknown',p.status==='active'?'success':p.status==='pending'?'warning':'neutral');
const norm=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('en-AU').trim();
function matches(vm,s){
 const tokens=norm(s.query).split(/\s+/).filter(Boolean);
 if(!tokens.length&&!s.faculty&&s.status==='all'&&!s.role&&!s.teaching)return [];
 return vm.entries.filter(p=>(!s.faculty||p.groups.includes(s.faculty))&&(s.status==='all'||p.status===s.status)&&(!s.role||p.roles.includes(s.role))&&(!s.teaching||p.teaching===s.teaching)&&tokens.every(t=>norm([p.name,p.preferred,p.code,p.id,p.username,...p.groups,...p.roles].join(' ')).includes(t))).sort((a,b)=>a.name.localeCompare(b.name,'en-AU',{sensitivity:'base'})||a.code.localeCompare(b.code));
}
const initials=p=>p.name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();
function avatar(p,large=false){return '<span class="rfsf-avatar'+(large?' rfsf-avatar-lg':'')+'" aria-hidden="true">'+esc(initials(p))+'</span>'}
function action(a){
 const extra=a.action==='edit'&&a.id?' data-admin-edit="'+esc(a.id)+'"':a.action==='toggle'&&a.id?' data-admin-toggle="'+esc(a.id)+'"':' data-rfsf-action="'+esc(a.action)+'"'+(a.id?' data-rfsf-target="'+esc(a.id)+'"':'');
 return '<button type="button" class="rfsf-button'+(a.primary?' rfsf-primary':'')+'"'+extra+'>'+icon(a.icon||'chevron')+esc(a.label)+'</button>';
}
function select(label,name,values,value,smart=false){
 const opts=values.map(([k,v])=>'<option value="'+esc(k)+'" '+(k===value?'selected':'')+'>'+esc(v)+'</option>').join('');
 return '<label>'+esc(label)+'<select data-rfsf-filter="'+name+'"'+(smart?' data-smart-select="subject" data-smart-min="11"':'')+'>'+opts+'</select></label>';
}
function results(vm,s){
 const narrowed=!!(s.query.trim()||s.faculty||s.role||s.teaching||s.status!=='all'),all=matches(vm,s),visible=all.slice(0,s.limit);
 if(!narrowed)return '<div class="rfsf-empty"><span>'+icon('empty')+'</span><strong>Find a staff member to get started</strong><p>Enter a name, staff code or username, or choose a specific filter. The full staff list stays hidden.</p></div>';
 if(!all.length)return '<div class="rfsf-empty"><span>'+icon('search')+'</span><strong>No matching staff found</strong><p>Try another name, staff code or filter.</p></div>';
 const chooser='<div class="rfsf-results-toolbar"><strong>'+all.length+' matching staff '+(all.length===1?'member':'members')+'</strong><div class="rfsf-segments" aria-label="Results layout"><button type="button" data-rfsf-mode="list" aria-pressed="'+(s.mode==='list')+'">'+icon('list')+' List</button><button type="button" data-rfsf-mode="table" aria-pressed="'+(s.mode==='table')+'">'+icon('table')+' Table</button></div></div>';
 const name=p=>'<button type="button" class="rfsf-name" data-rfsf-pick="'+esc(p.id)+'">'+avatar(p)+'<span><strong>'+esc(p.name)+'</strong><small>'+esc([p.code,p.username].filter(Boolean).join(' · '))+'</small></span></button>';
 const layout=s.mode==='table'?'<div class="rfsf-table-wrap" role="region" aria-label="Staff search results" tabindex="0"><table><thead><tr><th scope="col">Staff member</th><th scope="col">'+esc(vm.groupLabel)+'</th><th scope="col">Responsibilities</th><th scope="col">Status</th></tr></thead><tbody>'+visible.map(p=>'<tr><td>'+name(p)+'</td><td>'+esc(p.groups.join(' · ')||'—')+'</td><td>'+esc(p.roles.join(' · ')||'—')+'</td><td>'+statusBadge(p)+'</td></tr>').join('')+'</tbody></table></div>':'<div class="rfsf-results-list">'+visible.map(p=>'<button class="rfsf-result" type="button" data-rfsf-pick="'+esc(p.id)+'">'+avatar(p)+'<span class="rfsf-result-person"><strong>'+esc(p.name)+'</strong><small>'+esc([p.code,p.groups.join(' · ')].filter(Boolean).join(' · '))+'</small>'+(p.roles.length?'<small>'+esc(p.roles.join(' · '))+'</small>':'')+'</span>'+statusBadge(p)+icon('chevron')+'</button>').join('')+'</div>';
 return chooser+layout+(all.length>visible.length?'<button type="button" class="rfsf-button" data-rfsf-more>Show more ('+(all.length-visible.length)+' remaining)</button>':'');
}
function field(x){return '<div class="rfsf-field"><small>'+esc(x.label)+'</small><strong>'+esc(x.value??'—')+'</strong>'+(x.detail?'<small>'+esc(x.detail)+'</small>':'')+'</div>'}
function section(x){
 const content=x.rows?.length?'<div class="rfsf-records">'+x.rows.map(r=>'<div class="rfsf-record"><div><strong>'+esc(r.title)+'</strong>'+(r.detail?'<small>'+esc(r.detail)+'</small>':'')+'</div>'+(r.meta?badge(r.meta,r.tone||'neutral'):'')+(r.action?action(r.action):'')+'</div>').join('')+'</div>':'<p class="rfsf-muted">'+esc(x.empty||'No recorded items.')+'</p>';
 return '<section class="rfsf-panel"><h3>'+esc(x.title)+'</h3>'+(x.description?'<p class="rfsf-muted">'+esc(x.description)+'</p>':'')+content+(x.action?action(x.action):'')+'</section>';
}
function profile(vm,s,p){
 const panel=vm.profile(p.id,s.day&&dateValid(s.day)?s.day:vm.today,s.week);
 if(!panel)return null;
 const shownTabs=availableTabs(vm),tab=shownTabs.some(([k])=>k===s.tab)?s.tab:'overview',data=panel[tab]||{},schedule=['timetable','workforce'].includes(tab);
 return '<div class="rf-staff-finder" data-rfsf-mode="'+esc(vm.mode)+'" data-rfsf-profile="'+esc(p.id)+'"><button type="button" class="rfsf-button rfsf-back" data-rfsf-back>'+icon('back')+' Back to staff finder</button><section class="rfsf-panel rfsf-profile-head"><div class="rfsf-person-head">'+avatar(p,true)+'<div><span class="rfsf-eyebrow">STAFF PROFILE · '+esc(vm.mode==='imported'?'IMPORTED SCHOOL':'TRAINING DEMO')+'</span><h2>'+esc(p.name)+'</h2><p>'+esc([p.code,...p.groups].filter(Boolean).join(' · '))+'</p><div class="rfsf-badges">'+statusBadge(p)+p.roles.map(r=>badge(r,'info')).join('')+'</div></div><div class="rfsf-profile-actions">'+(panel.headerActions||[]).map(action).join('')+'</div></div></section>'+UI.tabs({items:shownTabs,selected:tab,label:'Staff profile sections'})+'<div id="rfsf-tabpanel" role="tabpanel" aria-labelledby="rfsf-tab-'+tab+'" class="rfsf-profile-content">'+(data.description?'<p class="rfsf-muted">'+esc(data.description)+'</p>':'')+(schedule?''+UI.dateRange({day:s.day&&dateValid(s.day)?s.day:vm.today,week:s.week})+'':'')+(data.fields?.length?'<section class="rfsf-panel"><h3>'+esc(data.title||'Staff details')+'</h3><div class="rfsf-fields">'+data.fields.map(field).join('')+'</div></section>':'')+(data.sections||[]).map(section).join('')+(data.actions?.length?'<section class="rfsf-panel"><h3>Quick actions</h3><div class="rfsf-actions">'+data.actions.map(action).join('')+'</div></section>':'')+'</div><p class="rfsf-foot">Fictional training workspace · records are browser-local.</p></div>';
}
function render(vm,s){
 const p=vm.entries.find(x=>x.id===s.selected);
 if(p){const html=profile(vm,s,p);if(html)return html}
 const groups=[...new Set(vm.entries.flatMap(p=>p.groups))].sort((a,b)=>a.localeCompare(b)),roles=[...new Set(vm.entries.flatMap(p=>p.roles))].sort((a,b)=>a.localeCompare(b));
 const counts=[['all','Total staff',vm.entries.length],['active',vm.mode==='imported'?'Active · ready':'Active',vm.entries.filter(p=>p.status==='active').length],...(vm.mode==='imported'?[['pending','Pending setup',vm.entries.filter(p=>p.status==='pending').length]]:[]),['inactive','Inactive',vm.entries.filter(p=>p.status==='inactive').length]];
 return '<div class="rf-staff-finder" data-rfsf-mode="'+esc(vm.mode)+'"><section class="rfsf-panel rfsf-intro"><div class="rfsf-heading"><div><span class="rfsf-eyebrow">'+(vm.mode==='imported'?'IMPORTED SCHOOL':'TRAINING DEMO')+'</span><h2>Staff Management</h2><p>Find, manage and review staff members · '+esc(vm.school)+'</p></div><div class="rfsf-actions">'+(vm.actions||[]).map(action).join('')+'</div></div><div class="rfsf-summary" aria-label="Staff summary">'+counts.map(([k,label,count])=>'<button type="button" data-rfsf-summary="'+k+'" aria-pressed="'+(s.status===k)+'" class="rfsf-summary-chip"><strong>'+count.toLocaleString('en-AU')+'</strong><span>'+esc(label)+'</span></button>').join('')+'</div></section><section class="rfsf-panel rfsf-find"><h3>Find a staff member</h3><div class="rfsf-search-group"><label class="rfsf-search-label" for="rfsf-query">Staff name or code</label><div class="rfsf-search"><span class="rfsf-search-icon">'+icon('search')+'</span><input type="search" id="rfsf-query" data-rfsf-query autocomplete="off" maxlength="150" aria-label="Search staff by name, code or username" placeholder="Search name, staff code or username…" value="'+esc(s.query)+'"><button type="button" data-rfsf-clear aria-label="Clear staff search" '+(!s.query?'hidden':'')+'>'+icon('clear')+'</button></div></div><div class="rfsf-filters">'+select(vm.groupLabel,'faculty',[['','All '+vm.groupPlural],...groups.map(x=>[x,x])],s.faculty,true)+select('Staff status','status',[['all','All statuses'],['active',vm.mode==='imported'?'Active · ready':'Active'],...(vm.mode==='imported'?[['pending','Pending setup']]:[]),['inactive','Inactive']],s.status)+select('Responsibility','role',[['','All responsibilities'],...roles.map(x=>[x,x])],s.role,true)+(vm.entries.some(p=>p.teaching)?select('Teaching allocations','teaching',[['','All teaching allocations'],...[...new Set(vm.entries.map(p=>p.teaching).filter(Boolean))].map(x=>[x,x])],s.teaching):'')+'</div><div data-rfsf-results aria-label="Staff search results">'+results(vm,s)+'</div><span class="rfsf-sr" role="status" data-rfsf-announcement></span></section><p class="rfsf-foot">Search and filters apply to this school only. No records are shown on an empty search.</p></div>';
}
function connect(document,get){
 const context=e=>{const el=e.target.closest?.('.rf-staff-finder');return el?get(el):null};
 const focus=selector=>requestAnimationFrame(()=>document.querySelector('.rf-staff-finder '+selector)?.focus({preventScroll:true}));
 const update=(c,el)=>{const result=el.querySelector('[data-rfsf-results]');if(result){const clear=el.querySelector('[data-rfsf-clear]');if(clear)clear.hidden=!c.state.query;result.innerHTML=results(c.vm,c.state);el.querySelector('[data-rfsf-announcement]').textContent=c.state.query.trim()||c.state.faculty||c.state.role||c.state.teaching||c.state.status!=='all'?matches(c.vm,c.state).length+' matching staff members':'Enter a search or filter';}};
 document.addEventListener('input',e=>{if(!e.target.matches?.('[data-rfsf-query]'))return;const c=context(e);if(c){e.stopImmediatePropagation();c.state.query=e.target.value.slice(0,150);c.state.limit=12;update(c,e.target.closest('.rf-staff-finder'))}},true);
 document.addEventListener('change',e=>{const c=context(e);if(!c)return;const k=e.target.dataset.rfsfFilter;if(['faculty','status','role','teaching'].includes(k)){c.state[k]=e.target.value;c.state.limit=12;update(c,e.target.closest('.rf-staff-finder'));const chips=e.target.closest('.rf-staff-finder').querySelectorAll('[data-rfsf-summary]');for(const b of chips)b.setAttribute('aria-pressed',String(b.dataset.rfsfSummary===c.state.status));}else if(e.target.hasAttribute('data-rfsf-day')&&dateValid(e.target.value)){c.state.day=e.target.value;c.render();focus('[data-rfsf-day]')}},true);
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-rfsf-pick],[data-rfsf-back],[data-rfsf-tab],[data-rfsf-mode],[data-rfsf-more],[data-rfsf-clear],[data-rfsf-summary],[data-rfsf-action],[data-rfsf-range],[data-rfsf-today]'),c=b&&context(e);if(!c)return;
  e.preventDefault();e.stopImmediatePropagation();const s=c.state,d=b.dataset;
  if(d.rfsfPick){if(c.vm.entries.some(p=>p.id===d.rfsfPick)){s.selected=d.rfsfPick;s.tab='overview';s.day=c.vm.today;s.week=false;c.render();focus('[data-rfsf-back]')}return}
  if(b.hasAttribute('data-rfsf-back')){s.selected='';s.tab='overview';c.render();focus('[data-rfsf-query]');return}
  if(d.rfsfTab&&availableTabs(c.vm).some(([k])=>k===d.rfsfTab)){s.tab=d.rfsfTab;c.render();focus('[data-rfsf-tab="'+s.tab+'"]');return}
  if(d.rfsfMode&&['list','table'].includes(d.rfsfMode)){s.mode=d.rfsfMode;update(c,b.closest('.rf-staff-finder'));focus('[data-rfsf-mode="'+s.mode+'"]');return}
  if(b.hasAttribute('data-rfsf-more')){const old=s.limit;s.limit+=12;update(c,b.closest('.rf-staff-finder'));const picks=document.querySelectorAll('.rf-staff-finder [data-rfsf-pick]');picks[old]?.focus({preventScroll:true});return}
  if(b.hasAttribute('data-rfsf-clear')){s.query='';s.limit=12;const el=b.closest('.rf-staff-finder');el.querySelector('[data-rfsf-query]').value='';update(c,el);focus('[data-rfsf-query]');return}
  if(d.rfsfSummary){s.status=d.rfsfSummary;s.query='';s.faculty='';s.role='';s.teaching='';s.limit=12;c.render();focus('[data-rfsf-summary="'+s.status+'"]');return}
  if(d.rfsfRange){s.week=d.rfsfRange==='week';c.render();focus('[data-rfsf-range="'+d.rfsfRange+'"]');return}
  if(b.hasAttribute('data-rfsf-today')){s.day=c.vm.today;c.render();focus('[data-rfsf-day]');return}
  if(d.rfsfAction)c.action(d.rfsfAction,d.rfsfTarget||'',s.selected);
 },true);
 document.addEventListener('keydown',e=>{
  if(e.target.matches?.('[data-rfsf-query]')&&e.key==='Enter'){const c=context(e),rows=c?matches(c.vm,c.state):[];if(rows.length===1){e.preventDefault();c.state.selected=rows[0].id;c.state.tab='overview';c.state.day=c.vm.today;c.state.week=false;c.render();focus('[data-rfsf-back]');return}}
  const b=e.target.closest?.('[data-rfsf-tab]'),c=b&&context(e);if(!c||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();const tabs=availableTabs(c.vm);const i=tabs.findIndex(([k])=>k===b.dataset.rfsfTab),j=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;c.state.tab=tabs[j][0];c.render();focus('[data-rfsf-tab="'+c.state.tab+'"]');
 },true);
}
const api={state,dates,dateValid,matches,render,results,connect};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RollFlowStaffFinder=api;
})(typeof window!=='undefined'?window:globalThis);

/* Search-first Student Management, shared by both Admin data modes.
   View and navigation only: adapters provide authorised directory/profile data. */
(function(root){
'use strict';
const UI=typeof module!=='undefined'&&module.exports?require('./workspace-ui.js'):root.RollFlowWorkspaceUI;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={search:'<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.4 15.4 4.4 4.4"/>',person:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',users:'<circle cx="9" cy="7" r="4"/><path d="M1 21v-2a8 8 0 0 1 16 0v2m1-18a4 4 0 0 1 0 8m0 3a6 6 0 0 1 5 6"/>',chevron:'<path d="m9 6 6 6-6 6"/>',back:'<path d="m14 6-6 6 6 6"/>',clear:'<path d="m6 6 12 12M18 6 6 18"/>',plus:'<path d="M12 4v16M4 12h16"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/>',shield:'<path d="m12 3 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6Z"/><path d="m8 12 3 3 5-6"/>',edit:'<path d="m4 16 12-12 4 4-12 12H4zM13 7l4 4"/>',table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18m-12-5v10"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',empty:'<circle cx="10" cy="8" r="4"/><path d="M2 21v-3a7 7 0 0 1 9-6"/><circle cx="17" cy="16" r="4"/><path d="m20 19 3 3"/>'};
const icon=name=>'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(icons[name]||icons.chevron)+'</svg>';
const tabGroups=[
 ['Student information',[['overview','Overview'],['attendance','Attendance'],['timetable','Timetable'],['classes','Classes & Enrolments']]],
 ['Quick actions',[['movements','Movements'],['support','Support & Actions'],['history','Activity History']]]
];
const availableTabs=vm=>tabGroups.flatMap(([,items])=>items).filter(([key])=>!vm.tabs||vm.tabs.includes(key));
function groupedTabs(shown,selected){
 const visible=new Set(shown.map(([key])=>key));
 return '<div class="rfsf-tabs rfstu-section-nav" role="tablist" aria-label="Student profile sections" aria-orientation="vertical">'+
  tabGroups.map(([label,items])=>{
   const buttons=items.filter(([key])=>visible.has(key)).map(([key,text])=>
    '<button type="button" role="tab" id="rfsf-tab-'+key+'" aria-controls="rfsf-tabpanel" aria-selected="'+(key===selected)+'" tabindex="'+(key===selected?0:-1)+'" data-rfsf-tab="'+key+'">'+esc(text)+'</button>').join('');
   return buttons?'<div role="group" aria-label="'+esc(label)+'"><span class="rfstu-section-label" aria-hidden="true">'+esc(label)+'</span>'+buttons+'</div>':'';
  }).join('')+'</div>';
}
const state=()=>({query:'',faculty:'',status:'all',role:'',classCode:'',selected:'',tab:'overview',day:'',week:false,mode:'list',limit:12});
const dateValid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
function dates(day,week=false){
 if(!dateValid(day))return [];
 const base=new Date(day+'T12:00:00Z'),offset=week?(base.getUTCDay()+6)%7:0;
 base.setUTCDate(base.getUTCDate()-offset);return Array.from({length:week?7:1},(_,i)=>{const d=new Date(base);d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10)});
}
const statusText={active:'Enrolled',inactive:'Inactive',left:'Left',unknown:'Not recorded'};
const badge=(text,tone='neutral')=>'<span class="rfsf-badge rfsf-'+(['success','warning','neutral','info'].includes(tone)?tone:'neutral')+'">'+esc(text)+'</span>';
const statusBadge=p=>badge(statusText[p.status]||'Unknown',p.status==='active'?'success':p.status==='unknown'?'neutral':'neutral');
const norm=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('en-AU').trim();
function matches(vm,s){
 const tokens=norm(s.query).split(/\s+/).filter(Boolean);
 if(!tokens.length&&!s.faculty&&s.status==='all'&&!s.role&&!s.classCode)return [];
 return vm.entries.filter(p=>(!s.faculty||p.groups.includes(s.faculty))&&(s.status==='all'||s.status==='any'||(s.status==='missing'?(vm.mode==='imported'||p.status==='active')&&!p.classes.length:p.status===s.status))&&(!s.role||p.roles.includes(s.role))&&(!s.classCode||p.classes.includes(s.classCode))&&tokens.every(t=>norm([p.name,p.code,p.id,p.preferred].join(' ')).includes(t))).sort((a,b)=>a.name.localeCompare(b.name,'en-AU',{sensitivity:'base'})||a.code.localeCompare(b.code));
}
const initials=p=>p.name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();
function avatar(p,large=false){if(p.portraitSrc&&/^data:image\/svg\+xml[;,]/.test(p.portraitSrc))return '<img class="rfsf-avatar'+(large?' rfsf-avatar-lg':'')+' rfstu-portrait" src="'+esc(p.portraitSrc)+'" alt="Generated portrait">';return '<span class="rfsf-avatar'+(large?' rfsf-avatar-lg':'')+'" aria-hidden="true">'+esc(initials(p))+'</span>'}
function action(a){
 const extra=' data-rfsf-action="'+esc(a.action)+'"'+(a.id?' data-rfsf-target="'+esc(a.id)+'"':'');
 return '<button type="button" class="rfsf-button'+(a.primary?' rfsf-primary':'')+'"'+extra+'>'+icon(a.icon||'chevron')+esc(a.label)+'</button>';
}
function select(label,name,values,value,smart=false){
 const opts=values.map(([k,v])=>'<option value="'+esc(k)+'" '+(k===value?'selected':'')+'>'+esc(v)+'</option>').join('');
 return '<label>'+esc(label)+'<select data-rfsf-filter="'+name+'"'+(smart?' data-smart-select="subject" data-smart-min="11"':'')+'>'+opts+'</select></label>';
}
function results(vm,s){
 const narrowed=!!(s.query.trim()||s.faculty||s.role||s.classCode||s.status!=='all'),all=matches(vm,s),visible=all.slice(0,s.limit);
 if(!narrowed)return '<div class="rfsf-empty"><span>'+icon('empty')+'</span><strong>Find a student to get started</strong><p>Enter a name, student ID or preferred name, or choose a specific filter. The full student list stays hidden.</p></div>';
 if(!all.length)return '<div class="rfsf-empty"><span>'+icon('search')+'</span><strong>No matching students found</strong><p>Try another name, student ID or filter.</p></div>';
 const chooser='<div class="rfsf-results-toolbar"><strong>'+all.length+' matching '+(all.length===1?'student':'students')+'</strong><div class="rfsf-segments" aria-label="Results layout"><button type="button" data-rfsf-mode="list" aria-pressed="'+(s.mode==='list')+'">'+icon('list')+' List</button><button type="button" data-rfsf-mode="table" aria-pressed="'+(s.mode==='table')+'">'+icon('table')+' Table</button></div></div>';
 const picked=p=>' data-rfsf-pick="'+esc(p.id)+'" aria-pressed="'+(p.id===s.selected)+'"';
 const name=p=>'<button type="button" class="rfsf-name"'+picked(p)+'>'+avatar(p)+'<span><strong>'+esc(p.name)+'</strong><small>'+esc([p.code,p.preferred].filter(Boolean).join(' · '))+'</small></span></button>';
 const layout=s.mode==='table'?'<div class="rfsf-table-wrap" role="region" aria-label="Student search results" tabindex="0"><table><thead><tr><th scope="col">Student</th><th scope="col">'+esc(vm.groupLabel)+'</th><th scope="col">Home group</th><th scope="col">Status</th></tr></thead><tbody>'+visible.map(p=>'<tr><td>'+name(p)+'</td><td>'+esc(p.groups.join(' · ')||'—')+'</td><td>'+esc(p.roles.join(' · ')||'—')+'</td><td>'+statusBadge(p)+'</td></tr>').join('')+'</tbody></table></div>':'<div class="rfsf-results-list">'+visible.map(p=>'<button class="rfsf-result" type="button"'+picked(p)+'>'+avatar(p)+'<span class="rfsf-result-person"><strong>'+esc(p.name)+'</strong><small>'+esc([p.code,p.groups.join(' · '),p.roles.join(' · ')].filter(Boolean).join(' · '))+'</small>' + '</span>'+statusBadge(p)+icon('chevron')+'</button>').join('')+'</div>';
 return chooser+layout+(all.length>visible.length?'<button type="button" class="rfsf-button" data-rfsf-more>Show more ('+(all.length-visible.length)+' remaining)</button>':'');
}
function field(x){return '<div class="rfsf-field"><small>'+esc(x.label)+'</small><strong>'+esc(x.value??'—')+'</strong>'+(x.detail?'<small>'+esc(x.detail)+'</small>':'')+'</div>'}
function section(x){
 const content=x.rows?.length?'<div class="rfsf-records">'+x.rows.map(r=>'<div class="rfsf-record"><div><strong>'+esc(r.title)+'</strong>'+(r.detail?'<small>'+esc(r.detail)+'</small>':'')+(/^(?:100(?:\.0)?|[0-9]{1,2}(?:\.[0-9]+)?)%$/.test(r.meta||'')?'<meter class="rfstu-attendance-meter" min="0" max="100" value="'+esc(parseFloat(r.meta))+'" aria-label="Attendance percentage for '+esc(r.title)+'">'+esc(r.meta)+'</meter>':'')+'</div>'+(r.meta?badge(r.meta,r.tone||'neutral'):'')+(r.action?action(r.action):'')+'</div>').join('')+'</div>':'<p class="rfsf-muted">'+esc(x.empty||'No recorded items.')+'</p>';
 return '<section class="rfsf-panel"><h3>'+esc(x.title)+'</h3>'+(x.description?'<p class="rfsf-muted">'+esc(x.description)+'</p>':'')+content+(x.action?action(x.action):'')+'</section>';
}
function profile(vm,s,p){
 const panel=vm.profile(p.id,s.day&&dateValid(s.day)?s.day:vm.today,s.week);
 if(!panel)return null;
 const shownTabs=availableTabs(vm),tab=shownTabs.some(([k])=>k===s.tab)?s.tab:'overview',data=panel[tab]||{},schedule=tab==='timetable';
 const canIssue=Boolean(vm.issuePass?.(p.id));
 return '<div class="rfstu-record"><header class="rfstu-modal-header rf-ui-header"><h2>Student record</h2><button type="button" class="rf-ui-close" data-rfsf-back aria-label="Close student record" autofocus>'+icon('clear')+'</button></header><section class="rfsf-panel rfsf-profile-head"><div class="rfsf-person-head">'+avatar(p,true)+'<div><h3 id="rfstu-modal-title">'+esc(p.name)+'</h3><p>'+esc([...p.groups,...p.roles].filter(Boolean).join(' · '))+'</p>'+(p.classes.length?'<p>'+esc(p.classes.join(', '))+'</p>':'')+'<p>Student ID: '+esc(p.code)+'</p></div></div></section><div class="rfstu-record-body">'+groupedTabs(shownTabs,tab)+
  ((canIssue||panel.headerActions?.length)?'<div class="rfsf-profile-actions">'+(canIssue?'<button type="button" class="rf-ui-button" data-rfstu-issue>'+icon('calendar')+' Issue pass</button>':'')+(panel.headerActions||[]).map(action).join('')+'</div>':'')+'<div id="rfsf-tabpanel" role="tabpanel" aria-labelledby="rfsf-tab-'+tab+'" class="rfsf-profile-content">'+(data.description?'<p class="rfsf-muted">'+esc(data.description)+'</p>':'')+(schedule?''+UI.dateRange({day:s.day&&dateValid(s.day)?s.day:vm.today,week:s.week})+'':'')+(data.fields?.length?'<section class="rfsf-panel"><h3>'+esc(data.title||'Student details')+'</h3><div class="rfsf-fields">'+data.fields.map(field).join('')+'</div></section>':'')+(data.sections||[]).map(section).join('')+(data.actions?.length?'<section class="rfsf-panel"><h3>Quick actions</h3><div class="rfsf-actions">'+data.actions.map(action).join('')+'</div></section>':'')+'</div></div></div>';
}
function render(vm,s){
 const p=vm.entries.find(x=>x.id===s.selected),record=p?profile(vm,s,p):null;
 const groups=[...new Set(vm.entries.flatMap(p=>p.groups))].sort((a,b)=>a.localeCompare(b)),roles=[...new Set(vm.entries.flatMap(p=>p.roles))].sort((a,b)=>a.localeCompare(b));
 const classes=[...new Set(vm.entries.flatMap(p=>p.classes))].sort((a,b)=>a.localeCompare(b)); const missingLabel=vm.mode==='imported'?'No class allocations':'Enrolled without classes',statusOptions=Object.entries(statusText).filter(([k])=>vm.mode==='demo'?k!=='unknown':vm.entries.some(p=>p.status===k));
 return '<div class="rf-staff-finder rf-student-finder rfstu-workspace" data-rfsf-mode="'+esc(vm.mode)+'"'+(record?' data-rfsf-profile="'+esc(p.id)+'"':'')+'><div class="rfstu-directory"><section class="rfsf-panel rfsf-intro"><div class="rfsf-heading"><div><h2>Student Management</h2></div><div class="rfsf-actions">'+(vm.actions||[]).map(action).join('')+'</div></div></section><section class="rfsf-panel rfsf-find"><div class="rfstu-search-row"><div class="rfsf-search-group"><label class="rfsf-search-label" for="rfsf-query">Student name or ID</label><div class="rfsf-search"><span class="rfsf-search-icon">'+icon('search')+'</span><input type="search" id="rfsf-query" data-rfsf-query autocomplete="off" maxlength="150" aria-label="Search students by name, preferred name or ID" placeholder="Search name, student ID or preferred name…" value="'+esc(s.query)+'"><button type="button" data-rfsf-clear aria-label="Clear student search" '+(!s.query?'hidden':'')+'>'+icon('clear')+'</button></div></div>'+select(vm.groupLabel,'faculty',[['','All '+vm.groupPlural],...groups.map(x=>[x,x])],s.faculty,true)+'</div><div class="rfsf-filters">'+select('Enrolment status','status',[['all','Choose status'],['any','Any status'],...statusOptions,['missing',missingLabel]],s.status)+select('Home group','role',[['','All groups'],...roles.map(x=>[x,x])],s.role,true)+select('Class','classCode',[['','All classes'],...classes.map(x=>[x,x])],s.classCode,true)+'</div><div data-rfsf-results aria-label="Student search results">'+results(vm,s)+'</div><span class="rfsf-sr" role="status" data-rfsf-announcement></span></section></div>'+(record?dialogMarkup(record):'')+'</div>';
}
function dialogMarkup(record){
 return '<dialog class="rf-ui-dialog rfstu-modal" aria-labelledby="rfstu-modal-title" data-rfstu-modal>'+record+'</dialog>';
}
const observedDocuments=new WeakSet();
function connect(document,get){
 if(!observedDocuments.has(document)){
  observedDocuments.add(document);
  const openPending=()=>{
   for(const dialog of document.querySelectorAll('[data-rfstu-modal]:not([open])'))dialog.showModal();
  };
  new MutationObserver(changes=>{
   if(changes.some(change=>[...change.addedNodes].some(node=>node.nodeType===1&&(node.matches('[data-rfstu-modal]')||node.querySelector('[data-rfstu-modal]')))))openPending();
  }).observe(document.getElementById('app')||document.body,{childList:true,subtree:true});
  openPending();
 }
 const rootOf=target=>target.closest?.('.rf-student-finder');
 const context=e=>{const el=rootOf(e.target);return el?get(el):null};
 const focus=(selector,root=document.querySelector('.rf-student-finder'))=>root?.querySelector(selector)?.focus({preventScroll:true});
 const updateProfile=(c,root,selector)=>{
  const student=c.vm.entries.find(p=>p.id===c.state.selected);
  const record=student?profile(c.vm,c.state,student):null;
  let dialog=root.querySelector('[data-rfstu-modal]');
  if(!record){dialog?.remove();delete root.dataset.rfsfProfile;return}
  root.dataset.rfsfProfile=student.id;
  if(dialog)dialog.innerHTML=record;
  else{
   root.insertAdjacentHTML('beforeend',dialogMarkup(record));
   dialog=root.querySelector('[data-rfstu-modal]');
   dialog.showModal();
  }
  for(const pick of root.querySelectorAll('[data-rfsf-pick]'))pick.setAttribute('aria-pressed',String(pick.dataset.rfsfPick===student.id));
  if(selector)focus(selector,root);
 };
 const choose=(c,root,id,trigger)=>{
  const preferred=c.vm.preferredStudentAction?.(id);
  if(preferred){
   trigger.focus({preventScroll:true});
   if(c.action(preferred,id,id)===true)return;
  }
  c.state.selected=id;c.state.tab='overview';c.state.day=c.vm.today;c.state.week=false;
  updateProfile(c,root,'[data-rfsf-back]');
 };
 const dismiss=(c,root)=>{
  const id=c.state.selected;
  c.state.selected='';c.state.tab='overview';
  updateProfile(c,root);
  const previous=[...root.querySelectorAll('[data-rfsf-pick]')].find(button=>button.dataset.rfsfPick===id);
  previous?.setAttribute('aria-pressed','false');
  (previous||root.querySelector('[data-rfsf-query]'))?.focus({preventScroll:true});
 };
 const issuePass=(c,root)=>{
  const id=c.state.selected,p=c.vm.entries.find(entry=>entry.id===id),options=p&&c.vm.issuePass?.(id);
  if(!options)return;
  const issue=document.createElement('dialog');
  issue.className='rf-ui-dialog rfstu-pass-modal';
  issue.setAttribute('aria-labelledby','rfstu-pass-title');
  const opts=rows=>rows.map(([value,label])=>'<option value="'+esc(value)+'">'+esc(label)+'</option>').join('');
  issue.innerHTML='<form class="rf-ui-stack"><header class="rf-ui-header"><div class="rf-ui-header-copy"><h2 id="rfstu-pass-title">Issue pass</h2><p>'+esc(p.name)+' · '+esc(p.code)+'</p></div><button class="rf-ui-close" type="button" data-rfstu-pass-close aria-label="Close pass form">'+icon('clear')+'</button></header>'+
   (options.lessons?.length?'<label class="rf-ui-field">Today’s lesson<select name="lesson" required>'+opts(options.lessons)+'</select></label>':'')+
   '<label class="rf-ui-field">Destination<select name="destination" required><option value="">Choose a destination</option>'+opts(options.destinations.map(value=>[value,value]))+'</select></label>'+
   '<p class="rfstu-pass-feedback" role="alert"></p><footer class="rf-ui-footer"><button type="button" class="rf-ui-button" data-rfstu-pass-close>Cancel</button><button type="submit" class="rf-ui-button rf-ui-button--primary">Issue pass</button></footer></form>';
  root.querySelector('[data-rfstu-modal]').append(issue);
  issue.addEventListener('click',event=>event.stopPropagation());
  issue.addEventListener('close',()=>{issue.remove();focus('[data-rfstu-issue]',root)});
  issue.querySelector('form').addEventListener('submit',event=>{
   event.preventDefault();event.stopPropagation();
   const confirmed=get(root),data=new FormData(event.currentTarget);
   const current=confirmed?.state.selected===id&&confirmed.vm.issuePass?.(id);
   if(!current){issue.querySelector('[role=alert]').textContent='You can no longer issue a pass for this student.';return}
   try{
    const error=current.issue(String(data.get('destination')||''),String(data.get('lesson')||''));
    if(error){issue.querySelector('[role=alert]').textContent=error;return}
    issue.close();
    root.querySelector('[data-rfstu-modal]')?.insertAdjacentHTML('beforeend','<p class="rfstu-pass-result" role="status">Pass issued.</p>');
   }catch(error){issue.querySelector('[role=alert]').textContent=error.message}
  });
  issue.showModal();
 };
 document.addEventListener('cancel',e=>{
  if(!e.target.matches?.('[data-rfstu-modal]'))return;
  const c=context(e);if(!c)return;
  e.preventDefault();dismiss(c,rootOf(e.target));
 },true);
 const update=(c,el)=>{const result=el.querySelector('[data-rfsf-results]');if(result){const clear=el.querySelector('[data-rfsf-clear]');if(clear)clear.hidden=!c.state.query;result.innerHTML=results(c.vm,c.state);el.querySelector('[data-rfsf-announcement]').textContent=c.state.query.trim()||c.state.faculty||c.state.role||c.state.classCode||c.state.status!=='all'?matches(c.vm,c.state).length+' matching students':'Enter a search or filter';}};
 document.addEventListener('input',e=>{if(!e.target.matches?.('[data-rfsf-query]'))return;const c=context(e);if(c){e.stopImmediatePropagation();c.state.query=e.target.value.slice(0,150);c.state.limit=12;update(c,e.target.closest('.rf-staff-finder'))}},true);
 document.addEventListener('change',e=>{const c=context(e);if(!c)return;const k=e.target.dataset.rfsfFilter;if(['faculty','status','role','classCode'].includes(k)){c.state[k]=e.target.value;c.state.limit=12;update(c,e.target.closest('.rf-staff-finder'));}else if(e.target.hasAttribute('data-rfsf-day')&&dateValid(e.target.value)){c.state.day=e.target.value;updateProfile(c,rootOf(e.target),'[data-rfsf-day]')}},true);
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-rfsf-pick],[data-rfsf-back],[data-rfsf-tab],button[data-rfsf-mode],[data-rfsf-more],[data-rfsf-clear],[data-rfsf-action],[data-rfstu-issue],[data-rfstu-pass-close],[data-rfsf-range],[data-rfsf-today]'),c=b&&context(e);if(!c)return;
  e.preventDefault();e.stopImmediatePropagation();const s=c.state,d=b.dataset,root=rootOf(b);
  if(d.rfsfPick){if(c.vm.entries.some(p=>p.id===d.rfsfPick))choose(c,root,d.rfsfPick,b);return}
  if(b.hasAttribute('data-rfsf-back')){dismiss(c,root);return}
  if(b.hasAttribute('data-rfstu-pass-close')){
   const pass=b.closest('.rfstu-pass-modal');
   if(pass){pass.close();pass.remove();focus('[data-rfstu-issue]',root)}
   return;
  }
  if(b.hasAttribute('data-rfstu-issue')){issuePass(c,root);return}
  if(d.rfsfTab&&availableTabs(c.vm).some(([k])=>k===d.rfsfTab)){s.tab=d.rfsfTab;updateProfile(c,root,'[data-rfsf-tab="'+s.tab+'"]');return}
  if(d.rfsfMode&&['list','table'].includes(d.rfsfMode)){s.mode=d.rfsfMode;update(c,b.closest('.rf-staff-finder'));focus('[data-rfsf-mode="'+s.mode+'"]');return}
  if(b.hasAttribute('data-rfsf-more')){const old=s.limit;s.limit+=12;update(c,b.closest('.rf-staff-finder'));const picks=document.querySelectorAll('.rf-staff-finder [data-rfsf-pick]');picks[old]?.focus({preventScroll:true});return}
  if(b.hasAttribute('data-rfsf-clear')){s.query='';s.limit=12;const el=b.closest('.rf-staff-finder');el.querySelector('[data-rfsf-query]').value='';update(c,el);focus('[data-rfsf-query]');return}
  if(d.rfsfRange){s.week=d.rfsfRange==='week';updateProfile(c,root,'[data-rfsf-range="'+d.rfsfRange+'"]');return}
  if(b.hasAttribute('data-rfsf-today')){s.day=c.vm.today;updateProfile(c,root,'[data-rfsf-day]');return}
  if(d.rfsfAction){
   const selected=s.selected;
   if(d.rfsfAction==='teaching-tools')dismiss(c,root);
   c.action(d.rfsfAction,d.rfsfTarget||'',selected);
  }
 },true);
 document.addEventListener('keydown',e=>{
  if(e.target.matches?.('[data-rfsf-query]')&&e.key==='Enter'){const c=context(e),rows=c?matches(c.vm,c.state):[];if(rows.length===1){e.preventDefault();choose(c,rootOf(e.target),rows[0].id,e.target);return}}
  const b=e.target.closest?.('[data-rfsf-tab]'),c=b&&context(e);if(!c||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();const tabs=availableTabs(c.vm);const i=tabs.findIndex(([k])=>k===b.dataset.rfsfTab),j=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(['ArrowDown','ArrowRight'].includes(e.key)?1:-1)+tabs.length)%tabs.length;c.state.tab=tabs[j][0];updateProfile(c,rootOf(b),'[data-rfsf-tab="'+c.state.tab+'"]');
 },true);
}
const api={state,dates,dateValid,matches,render,results,connect};if(typeof module!=='undefined'&&module.exports)module.exports.studentFinder=api;else root.RollFlowStudentFinder=api;
})(typeof window!=='undefined'?window:globalThis);
