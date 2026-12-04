const assert=require('node:assert/strict'),{create}=require('../render-read-cache.js');
let actor='teacher',value=1,reads=0;const cache=create({context:()=>[actor]}),read=cache.memo(key=>{reads++;return value+key});
assert.equal(read(2),3);value=2;assert.equal(read(2),4,'Action-time reads are always fresh');assert.equal(reads,2);
cache.run(()=>{assert.equal(read(2),4);assert.equal(read(2),4);assert.equal(reads,3);actor='leader';value=3;assert.equal(read(2),5,'A different identity/context cannot share the cached result');value=4;cache.clear();assert.equal(read(2),6)});
value=5;assert.equal(read(2),7,'No result survives render completion');
cache.run(()=>{read(2);cache.run(()=>{value=6;assert.equal(read(2),8)});assert.equal(read(2),8,'A nested render invalidates outer cached reads')});
assert.throws(()=>cache.run(()=>{read(2);throw Error('render failed')}));value=7;assert.equal(read(2),9,'Failed renders release cached data');
const ids=cache.memo(set=>[...set]);cache.run(()=>{const a=new Set(['A']),b=new Set(['B']);assert.deepEqual(ids(a),['A']);assert.deepEqual(ids(b),['B']);ids(a).push('foreign');assert.deepEqual(ids(a),['A'],'Consumers cannot mutate a cached array by sorting or pushing')});
let fail=true;const retry=cache.memo(()=>{if(fail)throw Error('unavailable');return 'fresh'});cache.run(()=>{assert.throws(retry);fail=false;assert.equal(retry(),'fresh')});
console.log('PASS render read lifetime: fresh action reads, identity/context separation, object keys, array isolation, mutation invalidation, nested renders and exception cleanup.');

let context=['identity'];const variable=create({context:()=>context}),scoped=variable.memo((...args)=>args.length);variable.run(()=>{assert.equal(scoped('scope'),1);context=['identity','scope'];assert.equal(scoped(),0,'Context and argument boundaries cannot alias')});
