/* RollFlow Smart Select. Explicitly opt in an existing single select with
   data-smart-select="staff|student|class|room|lesson|…". Native option values,
   eligibility, form validation, and application change handlers stay authoritative.
   Optional data-smart-label/detail/search on each eligible option adds display
   metadata; the component never fetches records or expands a form's scope. */
(function () {
  'use strict';
  const instances = new WeakMap();
  const prompts = {
    staff: 'name or staff code', student: 'name or student ID',
    class: 'class code or subject', room: 'rooms', lesson: 'class or period',
    subject: 'subject', group: 'home group', destination: 'destination',
    date: 'school date', record: 'name or reference'
  };
  const collator = new Intl.Collator('en-AU', {numeric:true, sensitivity:'base'});
  const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const LIMIT = 50;
  let sequence = 0, active = null;
  const element = (tag, className) => Object.assign(document.createElement(tag), {className});

  // Vector icons inherit the workspace colour and stay decorative to assistive
  // technology; accessible button/input names describe the actual actions.
  const svgNS = 'http://www.w3.org/2000/svg';
  function icon(kind, className = '') {
    const svg = document.createElementNS(svgNS, 'svg');
    const attributes = {viewBox:'0 0 24 24', width:'18', height:'18', fill:'none',
      stroke:'currentColor', 'stroke-width':'1.8', 'stroke-linecap':'round',
      'stroke-linejoin':'round', 'aria-hidden':'true', focusable:'false',
      class:'rf-smart-icon' + (className ? ' ' + className : '')};
    for (const [name,value] of Object.entries(attributes)) svg.setAttribute(name,value);
    const shape = (tag, attrs) => {
      const node = document.createElementNS(svgNS, tag);
      for (const [name,value] of Object.entries(attrs)) node.setAttribute(name,value);
      svg.append(node);
    };
    if (kind === 'search') {
      shape('circle', {cx:'10.8', cy:'10.8', r:'6.3'});
      shape('path', {d:'m15.4 15.4 4.4 4.4'});
    } else if (kind === 'chevron') shape('path', {d:'m6.5 9.5 5.5 5.5 5.5-5.5'});
    else if (kind === 'clear') shape('path', {d:'m7 7 10 10M17 7 7 17'});
    return svg;
  }

  function labelFor(select) {
    const explicit = select.getAttribute('aria-label');
    if (explicit) return explicit;
    const label = select.labels?.[0];
    if (!label) return 'Choose an item';
    const copy = label.cloneNode(true);
    copy.querySelectorAll('select,input,button,.rf-smart-select').forEach(node => node.remove());
    return copy.textContent.trim() || 'Choose an item';
  }
  function eligible(option) {
    return !option.disabled && !option.hidden &&
      !(option.parentElement?.tagName === 'OPTGROUP' && (option.parentElement.disabled || option.parentElement.hidden));
  }
  function qualifies(select) {
    return Object.hasOwn(prompts, select.dataset.smartSelect) && !select.multiple &&
      select.size <= 1 && !select.hidden && select.options.length >= Number(select.dataset.smartMin || 0);
  }
  function mount(select) {
    const kind = select.dataset.smartSelect, id = 'rf-smart-' + (++sequence), label = labelFor(select);
    const recordSearch = select.matches('[data-rf-dash-search]') || Boolean(select.closest('.rf-record-picker'));
    const labels = Array.from(select.labels || []);
    const wrapper = element('div', 'rf-smart-select'); wrapper.dataset.smartKind = kind;
    const field = element('div', 'rf-smart-field');
    const input = element('input', 'rf-smart-input');
    Object.assign(input, {type:'text', id, autocomplete:'off', spellcheck:false, placeholder:select.dataset.smartPlaceholder || 'Search ' + prompts[kind] + '…'});
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-controls', id + '-list');
    input.setAttribute('aria-label', label);
    input.setAttribute('aria-describedby', id + '-error');
    const clear = element('button', 'rf-smart-clear');
    clear.type = 'button'; clear.append(icon('clear')); clear.setAttribute('aria-label', 'Clear ' + label.toLowerCase()); clear.hidden = true;
    const toggle = element('button', 'rf-smart-toggle');
    toggle.type = 'button'; toggle.append(icon('chevron')); toggle.setAttribute('aria-label', 'Show ' + label.toLowerCase() + ' options');
    toggle.setAttribute('aria-expanded','false'); toggle.setAttribute('aria-controls',id + '-list');
    toggle.tabIndex = -1;
    const popup = element('div', 'rf-smart-popup'); popup.hidden = true;
    const topLayer = typeof popup.showPopover === 'function';
    if (topLayer) popup.setAttribute('popover', 'manual');
    const status = element('div', 'rf-smart-status'); status.setAttribute('aria-hidden', 'true');
    const list = element('div', 'rf-smart-list rfsf-results-list'); list.id = id + '-list'; list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', label + ' suggestions');
    const live = element('div', 'rf-smart-sr'); live.setAttribute('role', 'status'); live.setAttribute('aria-live','polite');
    const error = element('div', 'rf-smart-error'); error.id = id + '-error'; error.hidden = true; error.setAttribute('role', 'alert');
    popup.append(status, list); field.append(input, icon('search','rf-smart-search-icon'), clear, toggle); wrapper.append(field, popup, live, error);
    select.before(wrapper); wrapper.append(select);
    select.classList.add('rf-smart-native'); select.tabIndex = -1; select.setAttribute('aria-hidden','true');
    // Retarget both implicit and explicit labels to the actual keyboard control.
    labels.forEach(node => {node.htmlFor = id});
    let open = false, rows = [], results = [], highlighted = -1, query = '', pointerInPopup = false;
    let committed = select.selectedIndex;
    const disabled = () => select.matches(':disabled');
    const emptyOption = () => Array.from(select.options).find(o => o.value === '' && eligible(o));
    const canClear = () => !!emptyOption() || select.required;
    function entry(option) {
      const parts = option.label.split(/\s+[·—]\s+/u);
      const primary = option.dataset.smartLabel || parts[0] || option.label;
      let detail = option.dataset.smartDetail || parts.slice(1).join(' · ');
      if (!option.dataset.smartDetail && (kind === 'staff' || kind === 'student') && option.value &&
          !normalize(option.label).includes(normalize(option.value))) detail = [option.value, detail].filter(Boolean).join(' · ');
      const display = option.dataset.smartDisplay || ((kind === 'staff' || kind === 'student') && option.value && detail ? primary + ' · ' + detail.split(' · ')[0] : option.label);
      return {option, primary, detail, display,
        searchable:normalize([option.label, option.value, primary, detail, option.dataset.smartSearch].join(' '))};
    }
    function selectionText() {
      const option = select.selectedOptions[0];
      if (!option) return '';
      if (!option.value) return select.required || /^(choose|select|no\b)/i.test(option.label) ? '' : option.label;
      return entry(option).display;
    }
    function clearError() {
      input.removeAttribute('aria-invalid'); error.hidden = true; error.textContent = '';
    }
    function syncClear() {
      clear.hidden = !(select.value && canClear() || recordSearch && open && query);
      wrapper.classList.toggle('rf-smart-has-value', !clear.hidden);
    }
    function sync() {
      const locked = disabled();
      wrapper.hidden = select.hidden;
      input.disabled = locked; toggle.disabled = locked; clear.disabled = locked;
      input.setAttribute('aria-required', String(select.required));
      syncClear();
      if (!open) input.value = selectionText();
      if (committed !== select.selectedIndex || select.validity.valid) clearError();
      committed = select.selectedIndex;
    }
    function position() {
      if (!open || !wrapper.isConnected) return;
      const rect = field.getBoundingClientRect(), viewport = window.visualViewport;
      const leftSafe = (viewport?.offsetLeft || 0) + 8, topSafe = (viewport?.offsetTop || 0) + 8;
      const rightSafe = leftSafe + (viewport?.width || innerWidth) - 16;
      const bottomSafe = topSafe + (viewport?.height || innerHeight) - 16;
      if (rect.bottom < topSafe || rect.top > bottomSafe || !rect.width) { close(); return; }
      const width = Math.min(Math.max(rect.width, 240), rightSafe - leftSafe);
      const left = Math.max(leftSafe, Math.min(rect.left, rightSafe - width));
      const below = bottomSafe - rect.bottom - 4, above = rect.top - topSafe - 4;
      const up = below < 230 && above > below;
      const available = Math.max(72, up ? above : below);
      popup.style.width = width + 'px'; popup.style.left = left + 'px'; popup.style.maxHeight = available + 'px';
      list.style.maxHeight = Math.max(42, Math.min(290, available - status.offsetHeight - 3)) + 'px';
      popup.style.top = up ? Math.max(topSafe, rect.top - 4 - popup.offsetHeight) + 'px' : (rect.bottom + 4) + 'px';
    }
    function setExpanded(expanded) {
      input.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-label', (expanded ? 'Hide ' : 'Show ') + label.toLowerCase() + ' options');
    }
    function close() {
      if (open && topLayer && popup.matches(':popover-open')) popup.hidePopover();
      open = false; popup.hidden = true; setExpanded(false);
      input.removeAttribute('aria-activedescendant'); highlighted = -1; pointerInPopup = false;
      if (active === api) active = null;
      live.textContent = ''; sync();
    }
    function mark(index, scroll = true) {
      highlighted = index;
      Array.from(list.children).forEach((node,i) => node.classList.toggle('rf-smart-highlight', i === index));
      if (index >= 0 && list.children[index]) {
        input.setAttribute('aria-activedescendant', list.children[index].id);
        if (scroll) {
          const row = list.children[index];
          if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
          else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
        }
      } else input.removeAttribute('aria-activedescendant');
    }
    function rebuild() {
      rows = Array.from(select.options).filter(o => o.value !== '' && eligible(o)).map(entry)
        .sort((a,b) => collator.compare(a.primary,b.primary) || collator.compare(a.detail,b.detail));
    }
    function draw() {
      syncClear();
      const terms = normalize(query).split(/\s+/u).filter(Boolean);
      const matches = rows.filter(row => terms.every(term => row.searchable.includes(term)));
      results = matches.slice(0, LIMIT);
      const empty = emptyOption();
      if (!terms.length && empty && !select.required && !/^(choose|select|no\b)/i.test(empty.label)) results.unshift(entry(empty));
      list.replaceChildren(); list.scrollTop = 0;
      status.textContent = matches.length === 0 ? 'No matching results. Try another search.' :
        matches.length > LIMIT ? `Showing ${LIMIT} of ${matches.length} matches. Keep typing to narrow results.` :
        `${matches.length} matching option${matches.length === 1 ? '' : 's'}`;
      live.textContent = status.textContent;
      results.forEach((item,i) => {
        const row = element('div', 'rf-smart-option rfsf-result'); row.id = id + '-option-' + i;
        row.setAttribute('role','option'); row.setAttribute('aria-selected', String(item.option === select.selectedOptions[0]));
        const avatar = element('span', 'rfsf-avatar'); avatar.setAttribute('aria-hidden','true');
        avatar.textContent = item.primary.trim().split(/\s+/u).slice(0,2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase('en-AU');
        const description = element('span', 'rfsf-result-person'), primary = element('strong', 'rf-smart-name');
        primary.textContent = item.primary; description.append(primary);
        if (item.detail) { const detail = element('small', 'rf-smart-detail'); detail.textContent = item.detail; description.append(detail); }
        row.append(avatar, description);
        row.addEventListener('mousedown', e => e.preventDefault());
        row.addEventListener('click', e => {e.preventDefault(); e.stopPropagation(); choose(item.option)});
        list.append(row);
      });
      const selected = results.findIndex(item => item.option === select.selectedOptions[0]);
      mark(terms.length || selected < 0 ? (results.length ? 0 : -1) : selected, false);
      position();
    }
    function show() {
      if (disabled() || open) return;
      if (active && active !== api) active.close();
      open = true; active = api; query = ''; popup.hidden = false;
      setExpanded(true);
      if (topLayer) popup.showPopover();
      rebuild(); draw();
    }
    function choose(option) {
      if (disabled() || (option && (!eligible(option) || !Array.from(select.options).includes(option)))) return;
      if (!option && !canClear()) return;
      const old = select.selectedIndex;
      select.selectedIndex = option ? option.index : -1;
      clearError(); close();
      if (old !== select.selectedIndex) {
        select.dispatchEvent(new Event('input', {bubbles:true}));
        if (select.isConnected) select.dispatchEvent(new Event('change', {bubbles:true}));
      }
      if (select.isConnected) sync();
    }
    input.addEventListener('focus', () => {sync(); show(); input.select()});
    input.addEventListener('click', () => show());
    input.addEventListener('input', e => {e.stopPropagation(); show(); query = input.value; draw()});
    input.addEventListener('change', e => e.stopPropagation());
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation();
        if (!open) {show(); return;}
        if (results.length) mark((highlighted + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
      } else if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault(); e.stopPropagation();
        if (open && highlighted >= 0) choose(results[highlighted].option); else if (!open) show();
      } else if (e.key === 'Escape' && open) {e.preventDefault(); e.stopPropagation(); close()}
      else if (e.key === 'Tab') close();
    });
    clear.addEventListener('mousedown', e => e.preventDefault());
    clear.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      if (recordSearch && open && query) {
        query = ''; input.value = ''; input.focus(); draw(); return;
      }
      choose(emptyOption());
      if (input.isConnected) {input.focus(); show(); input.select()}
    });
    toggle.addEventListener('mousedown', e => e.preventDefault());
    toggle.addEventListener('click', e => {e.preventDefault(); e.stopPropagation(); if (open) close(); else {input.focus(); show(); input.select()}});
    popup.addEventListener('pointerdown', () => {pointerInPopup = true});
    popup.addEventListener('pointerup', () => {pointerInPopup = false});
    popup.addEventListener('pointercancel', () => {pointerInPopup = false});
    wrapper.addEventListener('focusout', e => {if (!wrapper.contains(e.relatedTarget) && !pointerInPopup) close()});
    select.addEventListener('change', () => {clearError(); close()});
    select.addEventListener('invalid', e => {
      e.preventDefault();
      if (disabled()) return;
      if (!document.activeElement?.matches('.rf-smart-input[aria-invalid="true"]')) input.focus();
      input.setAttribute('aria-invalid','true'); error.hidden = false;
      error.textContent = 'Please choose ' + label.toLowerCase() + ' from the suggestions.';
      if (open) position();
    });
    const api = {wrapper, close, position, refresh() {
      if (!wrapper.isConnected) {if (active === api) active = null; return;}
      if ((disabled() || select.hidden) && open) close();
      else if (open) {rebuild(); draw();}
      sync();
    }};
    instances.set(select, api); sync();
  }

  function inspect(select) { if (!select.isConnected) return; const existing = instances.get(select); if (existing) existing.refresh(); else if (qualifies(select)) mount(select); }
  function scan(root = document) { if (root.matches?.('select[data-smart-select]')) inspect(root); root.querySelectorAll?.('select[data-smart-select]').forEach(inspect); }
  function start() {
    scan();
    const observer = new MutationObserver(records => {
      if (active && !active.wrapper.isConnected) active = null;
      const affected = new Set();
      for (const r of records) {
        const parent = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        const select = parent?.closest('select[data-smart-select]');
        if (select) affected.add(select);
        if (r.type === 'attributes' && parent?.matches('fieldset')) parent.querySelectorAll('select[data-smart-select]').forEach(s => affected.add(s));
        for (const node of r.addedNodes) {
          if (node.nodeType !== 1 || node.matches('.rf-smart-select')) continue;
          if (node.matches('select[data-smart-select]')) affected.add(node);
          // Generated component contents contain no other native selects.
          if (!node.closest('.rf-smart-select')) node.querySelectorAll('select[data-smart-select]').forEach(s => affected.add(s));
        }
      }
      affected.forEach(inspect);
    });
    observer.observe(document.body, {childList:true, subtree:true, characterData:true, attributes:true,
      attributeFilter:['disabled','required','selected','hidden','value','label','data-smart-label','data-smart-detail','data-smart-search','data-smart-display']});
    document.addEventListener('pointerdown', e => {if (active && !active.wrapper.contains(e.target)) active.close()}, true);
    document.addEventListener('reset', e => {const form=e.target; queueMicrotask(() => scan(form))}, true);
    document.addEventListener('scroll', e => {if (active && !active.wrapper.contains(e.target)) active.position()}, true);
    window.addEventListener('resize', () => active?.position());
    window.visualViewport?.addEventListener('resize', () => active?.position());
    window.visualViewport?.addEventListener('scroll', () => active?.position());
  }
  // Explicit refresh for a caller that sets a native value without dispatching a
  // change event. DOM replacement and native changes are observed automatically.
  window.RollFlowSmartSelect = Object.freeze({refresh: scan});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true}); else start();
})();
