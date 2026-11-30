// Test the exact pinned training wizard without using a real browser or school data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('training/index.html','utf8');
const start = html.indexOf('// Guided School Setup: public training rehearsal only');
const end = html.indexOf('function osImportPage(){',start);
assert.ok(start>=0 && end>start);
const source=html.slice(start,end);
const stored=new Map(), handlers={};
const body={innerHTML:''};
const sandbox={localStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v)},
  document:{addEventListener:(type,fn)=>handlers[type]=fn,getElementById:()=>body},
  esc:s=>String(s), confirm:()=>true};
vm.createContext(sandbox);
vm.runInContext(source,sandbox);
assert.match(vm.runInContext('rfSetupTrainingPage()',sandbox),/Fictional training walkthrough only/);
assert.match(vm.runInContext('rfSetupTrainingPage()',sandbox),/P1\.2-R1/);
assert.match(vm.runInContext('rfSetupTrainingBody()',sandbox),/rfst-layout/);
assert.match(vm.runInContext('rfSetupTrainingBody()',sandbox),/Three essential OneSchool reports/);
assert.match(vm.runInContext('rfSetupTrainingBody()',sandbox),/SM110 Excel/);
assert.match(vm.runInContext('rfSetupTrainingBody()',sandbox),/ExportTimetable CSV/);
assert.match(vm.runInContext('rfSetupTrainingBody()',sandbox),/ExportStudentClass CSV/);
assert.match(vm.runInContext('rfSetupTrainingBody()',sandbox),/0 of 9 required training steps reviewed/);
const button={dataset:{rfSetupStep:'1'},closest:()=>true,hasAttribute:()=>false};
handlers.click({target:{closest:()=>button}});
assert.match(body.innerHTML,/Step 2 of 10/);
handlers.change({target:{matches:()=>true,closest:()=>true,checked:true}});
assert.match(body.innerHTML,/1 of 9 required training steps reviewed/);
assert.deepEqual(JSON.parse(stored.get('rollflow_setup_training_v3')), {done:[1],step:1});
vm.runInContext('rfSetupTrainingStep=6;rfSetupTrainingRefresh()',sandbox);
assert.match(body.innerHTML,/Example: absent from active SM110/);
assert.match(body.innerHTML,/Unknown class codes remain blocking/);
vm.runInContext('rfSetupTrainingDone=Array.from({length:10},(_,i)=>i).filter(i=>i!==2);rfSetupTrainingRefresh()',sandbox);
assert.match(body.innerHTML,/No school database or production readiness has been configured/);
console.log('Public training wizard state and scope checks passed');
