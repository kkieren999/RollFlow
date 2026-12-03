const assert=require('node:assert/strict');
const UI=require('../workspace-ui.js');
for(const kind of ['empty','loading','error','restricted']){
 const html=UI.state({kind,title:'<script>x</script>',message:'" & <'});
 assert(!html.includes('<script>'));assert(html.includes('&lt;script&gt;'));assert(html.includes('data-state="'+kind+'"'));
}
assert.match(UI.state({kind:'error'}),/role="alert"/);
assert.match(UI.state({kind:'loading'}),/role="status"/);
assert.match(UI.table({headers:['<Name>'],rowsHtml:[]}),/scope="col">&lt;Name&gt;/);
assert.match(UI.table({headers:['Name','Role'],rowsHtml:[]}),/colspan="2">No matching records/);
assert.match(UI.table({headers:['Name'],rowsHtml:[['<button>Open</button>']]}),/<td><button>Open<\/button><\/td>/);
assert.match(UI.panel({title:'<Title>',description:'<Help>',bodyHtml:'<button>Open</button>'}),/&lt;Title&gt;/);
const tabs=UI.tabs({items:[['overview','Overview'],['classes','Classes']],selected:'classes'});
assert.equal((tabs.match(/tabindex="0"/g)||[]).length,1);assert.match(tabs,/aria-selected="true" tabindex="0" data-rfsf-tab="classes"/);
assert.match(UI.dateRange({day:'2026-12-03',week:true}),/data-rfsf-range="week" aria-pressed="true"/);
console.log('Shared UI escaping, states, table semantics, trusted slots and selection contracts passed.');
