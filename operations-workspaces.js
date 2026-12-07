/* Shared fictional notice records. Authority and audience come from each workspace. */
(function(root){
'use strict';
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
function validate(rows,identities){
 if(!Array.isArray(rows)||rows.length>500)throw Error('Notices must contain at most 500 records.');
 const seen=new Set();for(const n of rows){
  if(!n||typeof n.id!=='string'||!n.id||seen.has(n.id)||typeof n.title!=='string'||!n.title.trim()||n.title.length>100||typeof n.body!=='string'||!n.body.trim()||n.body.length>1000||!date(n.start)||!date(n.end)||n.end<n.start||!Number.isFinite(Date.parse(n.at))||!Array.isArray(n.audience)||new Set(n.audience).size!==n.audience.length||n.audience.some(id=>!identities.includes(id))||!Array.isArray(n.acknowledgements)||new Set(n.acknowledgements.map(a=>a.actor)).size!==n.acknowledgements.length||n.acknowledgements.some(a=>!identities.includes(a.actor)||n.audience.length&&!n.audience.includes(a.actor)||!Number.isFinite(Date.parse(a.at)))||n.withdrawnAt!==null&&!Number.isFinite(Date.parse(n.withdrawnAt)))throw Error('Invalid fictional notice record.');
  seen.add(n.id);
 }return rows;
}
function create(rows,input,identities,today,now=new Date()){
 validate(rows,identities);const title=String(input.title||'').trim(),body=String(input.body||'').trim(),audience=Array.isArray(input.audience)?[...new Set(input.audience)]:null;
 const n={id:'notice:'+now.toISOString()+':'+rows.length,title,body,start:input.start,end:input.end,audience,at:now.toISOString(),withdrawnAt:null,acknowledgements:[]};
 validate([...rows,n],identities);if(n.end<today)throw Error('A notice must end today or later.');return [...rows,n];
}
function visible(rows,actor,today,admin=false){return rows.filter(n=>admin||!n.withdrawnAt&&n.start<=today&&today<=n.end&&(!n.audience.length||n.audience.includes(actor))).map(n=>({id:n.id,title:n.title,body:n.body,start:n.start,end:n.end,at:n.at,status:n.withdrawnAt?'Withdrawn':today<n.start?'Scheduled':today>n.end?'Expired':'Active',acknowledgedAt:n.acknowledgements.find(a=>a.actor===actor)?.at||null}));}
function acknowledge(rows,actor,today,id,now=new Date()){
 if(!visible(rows,actor,today).some(n=>n.id===id&&!n.acknowledgedAt))throw Error('Notice is unavailable or already acknowledged.');
 return rows.map(n=>n.id===id?{...n,acknowledgements:[...n.acknowledgements,{actor,at:now.toISOString()}]}:n);
}
function withdraw(rows,id,now=new Date()){if(!rows.some(n=>n.id===id&&!n.withdrawnAt))throw Error('Notice is unavailable.');return rows.map(n=>n.id===id?{...n,withdrawnAt:now.toISOString()}:n)}
function alertUpdate({section,title,detail,acknowledgedAt,severity}){
 const labels={attendance:'Attendance',workforce:'Workforce',movements:'Student movements',support:'Student support'};
 return {category:labels[section]||section,categoryKey:section,title,summary:detail,acknowledged:!!acknowledgedAt,task:true,status:severity==='Urgent'?'Urgent':''};
}
function noticeUpdate(n){
 return {category:'Staff notice',title:n.title,summary:n.body,detail:n.body,at:n.at,notice:true,acknowledged:!!n.acknowledgedAt,status:n.status==='Active'?'':n.status};
}
function form(identities,esc,today){return '<section class="rf-service-bar"><h2>Publish a fictional notice</h2><p>Browser-local notices only. Choose specific recipients or leave all recipients unselected for the whole school.</p><form id="rf-operations-notice" class="rf-operations-form v31-form"><label>Title<input name="title" maxlength="100" required></label><label>Message<textarea name="body" maxlength="1000" required></textarea></label><label>From<input type="date" name="start" value="'+esc(today)+'" required></label><label>Until<input type="date" name="end" value="'+esc(today)+'" required></label><label>Recipients<select name="audience" multiple size="5">'+identities.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></label><button type="submit">Publish notice</button></form></section>'}
const api=Object.freeze({date,validate,create,visible,acknowledge,withdraw,alertUpdate,noticeUpdate,form});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RollFlowOperations=api;
})(typeof window!=='undefined'?window:globalThis);
