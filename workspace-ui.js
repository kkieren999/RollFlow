/* Shared presentation only. Callers retain permission, data and event ownership.
   Only options named *Html accept trusted, already escaped application markup. */
(function(root){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function pageHeading({title='',titleHtml=esc(title),context='',contextHtml=esc(context),actionsHtml='',className=''}={}){
 return '<div class="rf-workspace-heading rf-brand-panel '+esc(className)+'"><div class="rf-brand-hero"><div><h1>'+titleHtml+'</h1></div><div class="page-right">'+actionsHtml+'</div></div>'+
  (contextHtml?'<div class="rf-brand-context"><p class="page-sub">'+contextHtml+'</p></div>':'')+'</div>';
}
function state({kind='empty',title='',message='',className=''}={}){
 const type=['empty','loading','error','restricted'].includes(kind)?kind:'empty';
 return '<div class="rf-workspace-state '+esc(className)+'" data-state="'+type+'"'+(type==='error'?' role="alert"':type==='loading'?' role="status" aria-live="polite"':'')+'><strong>'+esc(title)+'</strong>'+(message?'<p>'+esc(message)+'</p>':'')+'</div>';
}
function panel({title='',description='',bodyHtml='',className='rf-workspace-panel'}={}){
 return '<section class="'+esc(className)+'">'+(title?'<h2>'+esc(title)+'</h2>':'')+(description?'<p>'+esc(description)+'</p>':'')+bodyHtml+'</section>';
}
function table({headers=[],rowsHtml=[],label='',wrapClass='rf-workspace-table',tableClass='',rowClasses=[],empty='No matching records.'}={}){
 return '<div class="'+esc(wrapClass)+'" role="region" aria-label="'+esc(label||headers.join(', '))+'" tabindex="0"><table class="'+esc(tableClass)+'"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rowsHtml.map((row,i)=>'<tr'+(rowClasses[i]?' class="'+esc(rowClasses[i])+'"':'')+'>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+(rowsHtml.length?'':'<tr><td colspan="'+Math.max(1,headers.length)+'">'+esc(empty)+'</td></tr>')+'</tbody></table></div>';
}
function tabs({items=[],selected='',label='Profile sections',prefix='rfsf',className='rfsf-tabs'}={}){
 return '<div class="'+esc(className)+'" role="tablist" aria-label="'+esc(label)+'">'+items.map(([id,text])=>'<button type="button" role="tab" id="'+esc(prefix)+'-tab-'+esc(id)+'" aria-controls="'+esc(prefix)+'-tabpanel" aria-selected="'+(id===selected)+'" tabindex="'+(id===selected?0:-1)+'" data-rfsf-tab="'+esc(id)+'">'+esc(text)+'</button>').join('')+'</div>';
}
function finderIcon(name){
 const paths={search:'<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.4 15.4 4.4 4.4"/>',clear:'<path d="m6 6 12 12M18 6 6 18"/>',book:'<path d="M12 5v15M3 4c4-1 7 0 9 2 2-2 5-3 9-2v15c-4-1-7 0-9 2-2-2-5-3-9-2z"/>',chevron:'<path d="m9 6 6 6-6 6"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M10 9v11"/>'};
 return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||'')+'</svg>';
}
function finderResult({title,detail='',attributes='',icon='',className='',trailing=''}){
 const initials=String(title||'').trim().split(/\s+/u).slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase('en-AU');
 return '<button type="button" class="rfsf-result'+(className?' '+esc(className):'')+'" '+attributes+'><span class="rfsf-avatar" aria-hidden="true">'+(icon||esc(initials))+'</span>'+
  '<span class="rfsf-result-person"><strong>'+esc(title)+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</span>'+trailing+'</button>';
}
function finderSearchControl(inputHtml,{clearAttribute='data-rf-search-clear',clearLabel='Clear search',query='',submitOnClear=false}={}){
 return '<div class="rfsf-search rf-record-search"><span class="rfsf-search-icon">'+finderIcon('search')+'</span>'+inputHtml+
  '<button type="button" class="rfsf-search-clear" '+clearAttribute+(submitOnClear?' data-rf-search-submit':'')+
  ' aria-label="'+esc(clearLabel)+'"'+(clearAttribute!=='data-rf-search-clear'&&!query?' hidden':'')+'>'+finderIcon('clear')+'</button></div>';
}
function finderSearch({id,label,searchLabel=label,placeholder,query='',queryAttribute='',clearAttribute,clearLabel,submitOnClear}){
 const inputHtml='<input type="search" id="'+esc(id)+'" '+queryAttribute+' autocomplete="off" maxlength="150" aria-label="'+esc(searchLabel)+'" placeholder="'+esc(placeholder)+'" value="'+esc(query)+'">';
 return '<div class="rfsf-search-group"><label class="rfsf-search-label" for="'+esc(id)+'">'+esc(label)+'</label>'+
  finderSearchControl(inputHtml,{clearAttribute,clearLabel,query,submitOnClear})+'</div>';
}
root.document?.addEventListener('click',event=>{
 const button=event.target.closest?.('[data-rf-search-clear]');
 const input=button?.closest('.rf-record-search')?.querySelector('input[type=search]');
 if(!input||input.disabled)return;
 const form=input.form,id=input.id;
 input.value='';
 input.focus({preventScroll:true});
 input.dispatchEvent(new Event('input',{bubbles:true}));
 if(button.hasAttribute('data-rf-search-submit'))form?.requestSubmit();
 if(!input.isConnected&&id)root.document.getElementById(id)?.focus({preventScroll:true});
});
function rollCorrectionPrompt(id){
 const reasons=['Student arrived late','Attendance marked in error','Attendance confirmed by the office'];
 return '<div id="'+esc(id)+'" popover="auto" class="rf-roll-reason" role="group" aria-label="Correction reason">'+
  '<h3>Reason for the change</h3><div class="rf-roll-reason-options">'+reasons.map(reason=>'<button type="button" class="rf-ui-button" data-rf-roll-reason="'+esc(reason)+'">'+esc(reason)+'</button>').join('')+
  '</div><label class="rf-ui-field">Correction reason<textarea name="reason" maxlength="500" rows="2" placeholder="Choose a reason or write your own" required></textarea></label>'+
  '<p role="alert" data-rf-roll-reason-error></p><footer class="rf-ui-footer"><button type="button" class="rf-ui-button" popovertarget="'+esc(id)+'" popovertargetaction="hide">Cancel</button><button type="submit" class="rf-ui-button rf-ui-button--primary">Save correction</button></footer></div>';
}
root.document?.addEventListener('click',event=>{
 const button=event.target.closest?.('[data-rf-roll-reason]');
 const field=button?.closest('.rf-roll-reason')?.querySelector('textarea');
 if(!field)return;
 field.value=button.dataset.rfRollReason;
 field.focus();
 field.setSelectionRange(field.value.length,field.value.length);
});
function dateRange({day='',week=false}={}){
 return '<section class="rfsf-panel rfsf-dates"><label>School day<input type="date" data-rfsf-day value="'+esc(day)+'"></label><div class="rfsf-segments"><button type="button" data-rfsf-range="day" aria-pressed="'+(!week)+'">Day</button><button type="button" data-rfsf-range="week" aria-pressed="'+Boolean(week)+'">Week</button></div><button type="button" class="rfsf-button" data-rfsf-today>Today</button></section>';
}
function showRollSuccess(returnToSchedule,destination='Daily Schedule'){
 const doc=root.document;
 if(doc.querySelector('.rf-roll-success[open]'))return;
 const dialog=doc.createElement('dialog');
 dialog.className='rf-roll-success';
 dialog.setAttribute('aria-labelledby','rf-roll-success-title');
 dialog.setAttribute('aria-describedby','rf-roll-success-detail');
 dialog.innerHTML='<span class="rf-roll-success-icon" aria-hidden="true">'+
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg></span>'+
  '<h2 id="rf-roll-success-title" tabindex="-1" autofocus>Roll marked successfully</h2>'+
  '<p id="rf-roll-success-detail">Returning to '+esc(destination)+'…</p><span class="rf-roll-success-progress" aria-hidden="true"></span>';
 dialog.addEventListener('cancel',event=>event.preventDefault());
 doc.body.append(dialog);
 dialog.showModal();
 const timer=root.setTimeout(()=>{
  if(!dialog.open||!dialog.isConnected)return;
  dialog.close();
  dialog.remove();
  if(!returnToSchedule())return;
  const heading=doc.querySelector('.rf-workspace-heading h1');
  if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}
 },4000);
 dialog.addEventListener('close',()=>{root.clearTimeout(timer);dialog.remove()},{once:true});
}
// Reuse the real editor nodes: native form associations, values, validation,
// event handlers and existing confirmation steps must remain intact.
function enhanceEditor(root,{kind=''}={}){
 if(!root||!['system-timetable','system-imports','system-settings','system-accounts','system-roles','system-leadership'].includes(kind)||root.hasAttribute('data-rf-editor')&&root.querySelector('.rf-editor-form,.rf-editor-section'))return;
 root.dataset.rfEditor=kind;root.classList.add('rf-system-editor');
 const doc=root.ownerDocument,sections=[...root.children].filter(el=>el.matches('section,.panel,.v31-panel,.rf-workspace-panel,.wizard-progress'));
 for(const section of sections){section.classList.add('rf-editor-section');const heading=section.querySelector('h1,h2,h3');if(heading)heading.classList.add('rf-editor-heading')}
 for(const form of root.querySelectorAll('form')){
  form.classList.add('rf-editor-form');
  for(const label of form.querySelectorAll('label')){label.classList.add('rf-editor-field');if(label.querySelector('textarea,input[type=file],select[multiple]'))label.classList.add('rf-editor-wide');if(label.querySelector('input[type=checkbox],input[type=radio]'))label.classList.add('rf-editor-choice')}
  const buttons=[...form.children].filter(el=>el.matches('button,input[type=submit]'));
  form.querySelectorAll(':scope > .v31-form-actions,:scope > .actions').forEach(actions=>actions.classList.add('rf-editor-actions'));
  if(buttons.length){const actions=doc.createElement('div');actions.className='rf-editor-actions';for(const button of buttons)actions.append(button);form.append(actions)}
 }
 const wizard=root.querySelector('.wizard-nav');if(wizard){wizard.classList.add('rf-editor-stepper');return}
 const targets=sections.map(section=>({section,heading:section.querySelector('h1,h2,h3')})).filter(x=>x.heading);
 if(targets.length<2)return;
 const nav=doc.createElement('nav');nav.className='rf-editor-task-nav';nav.setAttribute('aria-label','Editor tasks');
 const caption=doc.createElement('span');caption.className='rf-editor-task-label';caption.textContent='Jump to';nav.append(caption);
 targets.forEach(({section,heading},i)=>{if(!section.id)section.id='rf-editor-'+kind+'-'+i;const button=doc.createElement('button');button.type='button';button.dataset.rfEditorJump=section.id;button.textContent=heading.textContent.trim();nav.append(button)});
 nav.addEventListener('click',e=>{const button=e.target.closest('[data-rf-editor-jump]');if(!button||!nav.contains(button))return;const target=targets.find(x=>x.section.id===button.dataset.rfEditorJump);if(!target)return;e.preventDefault();nav.querySelectorAll('[aria-current]').forEach(el=>el.removeAttribute('aria-current'));button.setAttribute('aria-current','location');target.section.scrollIntoView({block:'start',behavior:'auto'});target.heading.tabIndex=-1;target.heading.focus({preventScroll:true})});
 root.insertBefore(nav,sections[0]);
}
// A route render replaces its trigger. Keep keyboard users at the destination.
function connectNavigationFocus(win,selector){
 const doc=win.document;
 // Keep the shortcut outside #app so ordinary route renders preserve it.
 // Imported pages already provide their own skip link and target.
 let skip=doc.querySelector('.skip-link,.rf-skip-workspace'),created=false;
 if(!skip){skip=doc.createElement('button');skip.type='button';skip.className='rf-skip-workspace';skip.textContent='Skip to workspace';doc.body.prepend(skip);created=true}
 const skipToWorkspace=e=>{e.preventDefault();const target=[...doc.querySelectorAll('.content-shell main.main,.content-shell .main,main #app,main,#app')].find(el=>el.getClientRects().length&&!el.closest('[inert]'));if(!target)return;target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'})};
 skip.addEventListener('click',skipToWorkspace);
 const onClick=e=>{const trigger=e.target.closest?.(selector);if(e.detail!==0||!trigger||trigger.disabled||trigger.getAttribute('aria-haspopup')==='dialog')return;
  win.requestAnimationFrame(()=>win.requestAnimationFrame(()=>{const doc=win.document,heading=['#app .rf-support-inbox-head h1','.rf-workspace-heading h1','#app [data-service-kind] .rf-service-heading h2','#app .rf-staff-finder h2','#app h1'].map(s=>doc.querySelector(s)).find(el=>el&&el.getClientRects().length);if(!heading)return;heading.tabIndex=-1;heading.focus({preventScroll:true})}));
 };
 win.addEventListener('click',onClick,true);return ()=>{win.removeEventListener('click',onClick,true);skip.removeEventListener('click',skipToWorkspace);if(created)skip.remove()};
}
const api=Object.freeze({escape:esc,pageHeading,state,panel,table,tabs,finderIcon,finderResult,finderSearchControl,finderSearch,dateRange,showRollSuccess,enhanceEditor,connectNavigationFocus,rollCorrectionPrompt});
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.RollFlowWorkspaceUI=api;
})(typeof window!=='undefined'?window:globalThis);
