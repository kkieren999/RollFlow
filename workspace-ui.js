/* Shared presentation only. Callers retain permission, data and event ownership.
   Only options named *Html accept trusted, already escaped application markup. */
(function(root){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function state({kind='empty',title='',message='',className=''}={}){
 const type=['empty','loading','error','restricted'].includes(kind)?kind:'empty';
 return '<div class="rf-workspace-state '+esc(className)+'" data-state="'+type+'"'+(type==='error'?' role="alert"':type==='loading'?' role="status" aria-live="polite"':'')+'><strong>'+esc(title)+'</strong>'+(message?'<p>'+esc(message)+'</p>':'')+'</div>';
}
function panel({title='',description='',bodyHtml='',className='rf-workspace-panel'}={}){
 return '<section class="'+esc(className)+'">'+(title?'<h2>'+esc(title)+'</h2>':'')+(description?'<p>'+esc(description)+'</p>':'')+bodyHtml+'</section>';
}
function table({headers=[],rowsHtml=[],label='',wrapClass='rf-workspace-table',tableClass='',empty='No matching records.'}={}){
 return '<div class="'+esc(wrapClass)+'" role="region" aria-label="'+esc(label||headers.join(', '))+'" tabindex="0"><table class="'+esc(tableClass)+'"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rowsHtml.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+(rowsHtml.length?'':'<tr><td colspan="'+Math.max(1,headers.length)+'">'+esc(empty)+'</td></tr>')+'</tbody></table></div>';
}
function tabs({items=[],selected='',label='Profile sections',prefix='rfsf',className='rfsf-tabs'}={}){
 return '<div class="'+esc(className)+'" role="tablist" aria-label="'+esc(label)+'">'+items.map(([id,text])=>'<button type="button" role="tab" id="'+esc(prefix)+'-tab-'+esc(id)+'" aria-controls="'+esc(prefix)+'-tabpanel" aria-selected="'+(id===selected)+'" tabindex="'+(id===selected?0:-1)+'" data-rfsf-tab="'+esc(id)+'">'+esc(text)+'</button>').join('')+'</div>';
}
function dateRange({day='',week=false}={}){
 return '<section class="rfsf-panel rfsf-dates"><label>School day<input type="date" data-rfsf-day value="'+esc(day)+'"></label><div class="rfsf-segments"><button type="button" data-rfsf-range="day" aria-pressed="'+(!week)+'">Day</button><button type="button" data-rfsf-range="week" aria-pressed="'+Boolean(week)+'">Week</button></div><button type="button" class="rfsf-button" data-rfsf-today>Today</button></section>';
}
const api=Object.freeze({escape:esc,state,panel,table,tabs,dateRange});
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.RollFlowWorkspaceUI=api;
})(typeof window!=='undefined'?window:globalThis);
