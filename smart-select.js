/* RollFlow Smart Select — progressively enhance existing entity selects.
   Native selects remain the source of truth for forms, eligibility and change handlers. */
(function () {
  'use strict';
  const instances = new WeakMap();
  const entityNames = new Set(['staff','staff_id','teacher','owner','relief','reliefid','student','class','classid','classcode','room','lesson']);
  const entityIds = new Set(['movement-student','rf-module-student','rf-seat-class','rf-list-class','delegation-roll','delegation-cover','workforce-lesson','movement-lesson','rf-room-new']);
  const entityLabels = /^(?:staff(?: member| alias)?|available (?:relief )?staff|relief teacher|primary teacher|teacher|case owner|assigned student|student|class(?: requiring supervision)?|room(?: alias)?|alternative room|lesson(?: requiring cover)?|uncovered lesson|submitted roll)$/i;
  let nextId=0, active=null, pending=false;
  const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  function labelFor(select) {
    const label=select.labels?.[0];
    if(!label) return select.getAttribute('aria-label')||'';
    const copy=label.cloneNode(true);
    copy.querySelectorAll('select,.rf-smart-select,input,button').forEach(n=>n.remove());
    return select.getAttribute('aria-label')||copy.textContent.trim();
  }
  function qualifies(select) {
    if(select.multiple||select.size>1||select.hidden||select.closest('.rf-smart-select')||select.options.length<2) return false;
    if((select.getAttribute('aria-label')||'').startsWith('Attendance for ')) return false;
    const name=select.name.toLowerCase(), label=labelFor(select);
    return entityNames.has(name)||entityIds.has(select.id)||entityLabels.test(label)||
      select.dataset.studentFilter==='classId'||
      (name==='scope'&&/subject/i.test(label)&&select.options.length>10);
  }
  function mount(select) {
    const id='rf-smart-'+(++nextId), label=labelFor(select)||'Choose an item';
    const wrapper=document.createElement('div');wrapper.className='rf-smart-select';
    const field=document.createElement('div');field.className='rf-smart-field';
    const input=document.createElement('input');input.type='text';input.className='rf-smart-input';input.id=id;
    input.autocomplete='off';input.spellcheck=false;input.setAttribute('role','combobox');input.setAttribute('aria-label',label);
    input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');input.setAttribute('aria-controls',id+'-list');
    if(select.required)input.setAttribute('aria-required','true');
    const kind=/staff|teacher|owner|relief/i.test(label+' '+select.name)?'name or staff code':/student/i.test(label+' '+select.name)?'name or student ID':/room/i.test(label+' '+select.name)?'room code':/class|lesson|roll/i.test(label+' '+select.name)?'class, subject or code':'name or code';
    input.placeholder='Search '+kind+'…';
    const clear=document.createElement('button');clear.type='button';clear.className='rf-smart-clear';clear.textContent='×';clear.setAttribute('aria-label','Clear '+label.toLowerCase());clear.hidden=true;
    const toggle=document.createElement('button');toggle.type='button';toggle.className='rf-smart-toggle';toggle.textContent='⌄';toggle.setAttribute('aria-label','Show '+label.toLowerCase()+' options');toggle.tabIndex=-1;
    const popup=document.createElement('div');popup.className='rf-smart-popup';popup.hidden=true;
    const status=document.createElement('div');status.className='rf-smart-status';status.setAttribute('role','status');
    const list=document.createElement('div');list.id=id+'-list';list.className='rf-smart-list';list.setAttribute('role','listbox');list.setAttribute('aria-label',label+' suggestions');
    popup.append(status,list);field.append(input,clear,toggle);wrapper.append(field,popup);
    select.before(wrapper);wrapper.append(select);select.classList.add('rf-smart-native');select.tabIndex=-1;select.setAttribute('aria-hidden','true');
    let open=false, results=[], highlighted=-1, search='';
    const optionText=o=>o?.label||'';
    const eligible=()=>Array.from(select.options).filter(o=>!o.disabled&&!o.hidden&&!o.parentElement?.disabled);
    const emptyOption=()=>eligible().find(o=>o.value==='');
    function sync() {
      input.disabled=select.disabled;toggle.disabled=select.disabled;
      input.setAttribute('aria-required',String(select.required));
      clear.hidden=!select.value||!emptyOption();clear.disabled=select.disabled;
      if(!open){
        const chosen=select.selectedOptions[0], caption=optionText(chosen);
        input.value=select.value||chosen&&!/^(choose|select)\b/i.test(caption)?caption:'';
      }
    }
    function close() {
      open=false;popup.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');highlighted=-1;
      if(active===api)active=null;sync();
    }
    function mark(index,scroll=true) {
      highlighted=index;
      Array.from(list.children).forEach((node,i)=>node.classList.toggle('rf-smart-highlight',i===index));
      if(index>=0&&list.children[index]){
        input.setAttribute('aria-activedescendant',list.children[index].id);
        if(scroll)list.children[index].scrollIntoView({block:'nearest'});
      } else input.removeAttribute('aria-activedescendant');
    }
    function draw() {
      const terms=normalize(search).split(/\s+/).filter(Boolean);
      const options=eligible(), empty=emptyOption();
      const matches=options.filter(o=>o.value!==''&&terms.every(t=>normalize(optionText(o)+' '+o.value+' '+(o.dataset.search||'')).includes(t)))
        .sort((a,b)=>optionText(a).localeCompare(optionText(b),'en-AU',{numeric:true,sensitivity:'base'}));
      results=matches.slice(0,40);
      if(!terms.length&&empty&&!select.required)results.unshift(empty);
      list.replaceChildren();
      status.textContent=matches.length===0?'No matching results. Try another name or code.':matches.length>40?'Showing 40 of '+matches.length+' matches. Keep typing to narrow results.':matches.length+' matching option'+(matches.length===1?'':'s');
      results.forEach((o,i)=>{
        const row=document.createElement('div');row.className='rf-smart-option';row.id=id+'-option-'+i;row.setAttribute('role','option');
        row.setAttribute('aria-selected',String(o===select.selectedOptions[0]));
        const text=optionText(o), parts=text.split(' · '), primary=document.createElement('span');primary.className='rf-smart-name';primary.textContent=parts.shift()||text;row.append(primary);
        const details=parts.slice();if(o.value&&!normalize(text).includes(normalize(o.value))&&o.value.length<=50)details.push(o.value);
        if(details.length){const sub=document.createElement('span');sub.className='rf-smart-detail';sub.textContent=details.join(' · ');row.append(sub);}
        row.addEventListener('mousedown',e=>e.preventDefault());
        row.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();choose(o);});list.append(row);
      });
      mark(results.length?0:-1,false);
    }
    function show() {
      if(select.disabled)return;
      if(active&&active!==api)active.close();
      if(!open){open=true;active=api;search='';popup.hidden=false;input.setAttribute('aria-expanded','true');draw();}
    }
    function choose(option) {
      if(!option||!eligible().includes(option)||select.disabled)return;
      const old=select.selectedIndex;select.selectedIndex=option.index;close();
      input.removeAttribute('aria-invalid');
      if(old!==select.selectedIndex){select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));}
      if(select.isConnected)sync();
    }
    input.addEventListener('focus',()=>{sync();show();input.select();});
    input.addEventListener('click',()=>show());
    input.addEventListener('input',e=>{e.stopPropagation();show();search=input.value;draw();});
    input.addEventListener('change',e=>e.stopPropagation());
    input.addEventListener('keydown',e=>{
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();if(!open){show();return;}if(results.length)mark((highlighted+(e.key==='ArrowDown'?1:-1)+results.length)%results.length);}
      else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();if(open&&highlighted>=0)choose(results[highlighted]);else if(!open)show();}
      else if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();close();}
      else if(e.key==='Tab')close();
    });
    clear.addEventListener('mousedown',e=>e.preventDefault());
    clear.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();choose(emptyOption());if(input.isConnected){input.focus();show();}});
    toggle.addEventListener('mousedown',e=>e.preventDefault());
    toggle.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(open)close();else{input.focus();show();}});
    wrapper.addEventListener('focusout',e=>{if(!wrapper.contains(e.relatedTarget))close();});
    select.addEventListener('change',()=>{close();input.removeAttribute('aria-invalid');});
    select.addEventListener('invalid',e=>{e.preventDefault();input.setAttribute('aria-invalid','true');if(!document.querySelector('.rf-smart-input[aria-invalid="true"]:focus'))input.focus();status.textContent='Please choose '+label.toLowerCase()+' from the suggestions.';});
    const api={close,refresh(){if(!wrapper.isConnected){if(active===api)active=null;return;}if(select.disabled&&open)close();else if(open)draw();sync();},wrapper};
    instances.set(select,api);sync();
  }
  function scan(){
    pending=false;if(active&&!active.wrapper.isConnected)active=null;
    document.querySelectorAll('select').forEach(select=>{
      const instance=instances.get(select);if(instance)instance.refresh();else if(qualifies(select))mount(select);
    });
  }
  function schedule(){if(!pending){pending=true;queueMicrotask(scan);}}
  function start(){
    scan();
    new MutationObserver(records=>{
      if(records.some(r=>!r.target.closest?.('.rf-smart-select')||r.target.matches?.('select,option,optgroup')))schedule();
    }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','required','selected','hidden']});
    document.addEventListener('pointerdown',e=>{if(active&&!active.wrapper.contains(e.target))active.close();},true);
    document.addEventListener('reset',()=>queueMicrotask(scan),true);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
