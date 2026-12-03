/* Shared service review UI. Adapters supply authorised rows and keep every
   operational mutation behind their existing context and record checks. */
(function(root){
'use strict';
const UI=typeof module!=='undefined'&&module.exports?require('./workspace-ui.js'):root.RollFlowWorkspaceUI,esc=UI.escape;
const labels={attendance:'Attendance',movements:'Student Movements',classroom:'Classroom Management',support:'Student Support'};
const state=()=>({tab:'overview',query:'',date:'',status:'',limit:100,classCode:'',seatOrder:[],columns:5,seatSelected:'',seatStamp:''});
const norm=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
function matching(view,s){return (view.rows||[]).filter(r=>(!s.recordFilter||r.cells?.[s.recordFilter.column]===s.recordFilter.value)&&(!s.date||r.date===s.date)&&(!s.status||r.status===s.status)&&norm(s.query).trim().split(/\s+/).filter(Boolean).every(w=>norm((r.search||r.cells||[]).join(' ')).includes(w)))}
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
 return '<div class="rf-service-controls"><label>Search '+esc(view.label.toLowerCase())+'<input type="search" data-service-filter="query" maxlength="150" value="'+esc(s.query)+'"></label>'+(view.rows.some(r=>r.date)?'<label>Date<input type="date" data-service-filter="date" value="'+esc(s.date)+'"></label>':'')+(statuses.length?'<label>Status<select data-service-filter="status"><option value="">All statuses</option>'+statuses.map(v=>'<option '+(s.status===v?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>':'')+'<button type="button" data-service-clear>Clear filters</button></div>';
}
function result(vm,s){
 if(s.tab==='seating')return seating(vm,s);
 const v=vm.views?.[s.tab];if(!v)return '';
 const rows=matching(v,s),body=rows.slice(0,s.limit).map(r=>[...r.cells.map(esc),...(v.actions?[((r.actions||[]).map(a=>'<button type="button" data-service-action="'+esc(a.id)+'" data-service-target="'+esc(a.target||r.id)+'">'+esc(a.label)+'</button>').join(' ')||'—')]:[])]);
 return '<p role="status">'+rows.length+' matching records</p>'+UI.table({headers:[...v.headers,...(v.actions?['Action']:[])],rowsHtml:body,label:v.label})+(rows.length>s.limit?'<button type="button" data-service-more>Show more records</button>':'')+(v.download&&rows.length?'<button type="button" data-service-download>'+esc(v.downloadLabel||'Download authorised class list CSV')+'</button>':'');
}
function chrome(vm,s){
 const list=tabs(vm);if(!list.some(([id])=>id===s.tab))s.tab='overview';
 return '<section class="rf-service-bar"><div class="rf-service-heading"><h2>'+esc(vm.title||labels[vm.kind]||vm.kind)+'</h2><span>'+esc(vm.contextLabel||'Current responsibility')+'</span></div><div class="rf-service-tabs" role="tablist" aria-label="'+esc(vm.title||labels[vm.kind]||vm.kind)+' sections">'+list.map(([id,label])=>'<button type="button" role="tab" data-service-tab="'+id+'" id="rf-service-tab-'+id+'" aria-controls="'+(["overview","workflows"].includes(id)?"rf-service-workflow-panel":"rf-service-panel")+'" aria-selected="'+(id===s.tab)+'" tabindex="'+(id===s.tab?0:-1)+'">'+esc(label)+'</button>').join('')+'</div>'+(s.tab==='overview'?'<div class="rf-service-metrics">'+(vm.metrics||[]).map(([label,n])=>'<div><span>'+esc(label)+'</span><strong>'+esc(n)+'</strong></div>').join('')+'</div>':'')+controls(vm,s)+'</section><section id="rf-service-panel" role="tabpanel" aria-labelledby="rf-service-tab-'+s.tab+'" class="rf-service-results" data-service-results '+(['overview','workflows'].includes(s.tab)?'hidden':'')+'>'+result(vm,s)+'</section>';
}
function enhance(root,vm,s){
 if(!root||!vm||root.querySelector(':scope > .rf-service-workspace'))return;
 const wrapper=document.createElement('div');wrapper.className='rf-service-workspace';wrapper.dataset.serviceKind=vm.kind;
 const workflow=document.createElement('div');workflow.dataset.serviceWorkflow='';workflow.id='rf-service-workflow-panel';workflow.setAttribute('role','tabpanel');workflow.setAttribute('aria-labelledby','rf-service-tab-'+s.tab);const notices=[];while(root.firstChild){const node=root.firstChild;if(node.nodeType===1&&(node.id==='notice'||node.matches('p.v31-message,p[role=alert],p[role=status]'))){notices.push(node);root.removeChild(node)}else workflow.append(node)}
 wrapper.innerHTML=chrome(vm,s);for(const node of notices)wrapper.prepend(node);workflow.hidden=!['overview','workflows'].includes(s.tab);wrapper.append(workflow);root.append(wrapper);
}
function connect(document,get){
 const host=el=>el.closest?.('[data-service-kind]'),context=el=>{const h=host(el);const c=h&&get(h.dataset.serviceKind);return c?{...c,host:h}:null};
 function update(c,focus){const flow=c.host.querySelector('[data-service-workflow]');c.host.querySelectorAll(':scope > .rf-service-bar,:scope > .rf-service-results').forEach(x=>x.remove());c.host.insertAdjacentHTML('afterbegin',chrome(c.vm,c.state));flow.hidden=!['overview','workflows'].includes(c.state.tab);flow.setAttribute('aria-labelledby','rf-service-tab-'+c.state.tab);if(focus)requestAnimationFrame(()=>c.host.querySelector(focus)?.focus({preventScroll:true}))}
 document.addEventListener('input',e=>{if(!e.target.matches?.('[data-service-filter=query]'))return;const c=context(e.target);if(!c)return;e.stopImmediatePropagation();c.state.query=e.target.value.slice(0,150);c.state.limit=100;c.host.querySelector('[data-service-results]').innerHTML=result(c.vm,c.state)},true);
 document.addEventListener('change',e=>{const c=context(e.target);if(!c)return;const k=e.target.dataset.serviceFilter;if(k&&['date','status'].includes(k)){e.stopImmediatePropagation();c.state[k]=e.target.value;c.state.limit=100;update(c,'[data-service-filter="'+k+'"]')}else if(e.target.hasAttribute('data-service-seat-class')){e.stopImmediatePropagation();c.state.classCode=e.target.value;c.state.seatStamp='';update(c,'[data-service-seat-class]')}else if(e.target.hasAttribute('data-service-columns')){e.stopImmediatePropagation();c.state.columns=Number(e.target.value);update(c,'[data-service-columns]')}},true);
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-service-tab],[data-service-clear],[data-service-more],[data-service-action],[data-service-seat],[data-service-seat-save],[data-service-seat-reset],[data-service-download]'),c=b&&context(b);if(!c)return;e.preventDefault();e.stopImmediatePropagation();const d=b.dataset,s=c.state;
  if(d.serviceTab){if(!tabs(c.vm).some(([id])=>id===d.serviceTab))return;s.tab=d.serviceTab;s.query='';s.date='';s.status='';s.limit=100;update(c,'[data-service-tab="'+s.tab+'"]')}
  else if(b.hasAttribute('data-service-clear')){Object.assign(s,{query:'',date:'',status:'',recordFilter:null,limit:100});update(c,'[data-service-filter=query]')}
  else if(b.hasAttribute('data-service-more')){s.limit+=100;update(c)}
  else if(d.serviceAction){const row=Object.values(c.vm.views||{}).flatMap(v=>v.rows).find(r=>(r.actions||[]).some(a=>a.id===d.serviceAction&&(a.target||r.id)===d.serviceTarget));if(row)c.action(d.serviceAction,d.serviceTarget)}
  else if(b.hasAttribute('data-service-download')){const v=c.vm.views?.[s.tab];if(!v?.download)return;const blob=new Blob([csv(v.headers,matching(v,s).map(r=>r.cells))],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=v.filename||'rollflow-authorised-class-list.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  else {const cls=c.vm.seating?.classes.find(x=>x.code===s.classCode);if(!cls?.canEdit)return;
   if(d.serviceSeat&&s.seatOrder.includes(d.serviceSeat)){if(s.seatSelected&&s.seatSelected!==d.serviceSeat){const a=s.seatOrder.indexOf(s.seatSelected),b=s.seatOrder.indexOf(d.serviceSeat);[s.seatOrder[a],s.seatOrder[b]]=[s.seatOrder[b],s.seatOrder[a]];s.seatSelected=''}else s.seatSelected=d.serviceSeat;update(c,'[data-service-seat="'+d.serviceSeat+'"]')}
   else if(b.hasAttribute('data-service-seat-reset')){s.seatOrder=cls.students.map(p=>p.id);s.seatSelected='';update(c)}
   else if(b.hasAttribute('data-service-seat-save'))c.action('save-seats',cls.code,{order:s.seatOrder.slice(),columns:s.columns});
  }
 },true);
 document.addEventListener('keydown',e=>{const b=e.target.closest?.('[data-service-tab]'),c=b&&context(b);if(!c||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const list=tabs(c.vm),i=list.findIndex(([id])=>id===b.dataset.serviceTab),j=e.key==='Home'?0:e.key==='End'?list.length-1:(i+(e.key==='ArrowRight'?1:-1)+list.length)%list.length;c.state.tab=list[j][0];c.state.query='';c.state.date='';c.state.status='';update(c,'[data-service-tab="'+c.state.tab+'"]')},true);
}
const api=Object.freeze({state,matching,csv,chrome,result,seating,enhance,connect});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RollFlowStudentServices=api;
})(typeof window!=='undefined'?window:globalThis);
