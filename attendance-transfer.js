/* Training-only OneSchool handover. Source decisions and destination receipts are separate records. */
(function(root){
'use strict';

const statuses={
 held:'Held for review',ready:'Ready',prepared:'In batch',pending:'Awaiting result',failed:'Rejected',
 retry:'Ready to retry',accepted:'Accepted',verified:'Verified'
};
const types={A:'Entire day',M:'Morning',P:'Afternoon',L:'Late arrival (no penalty)',E:'Early departure (no penalty)'};
const reasons={A:'School activity',B:'Attendance not required',C:'Excursion',D:'Sorry Business',F:'Off campus activity',
 G:'Family reasons',H:'Holiday',I:'Illness and medical appointments',J:'Unauthorised',N:'Natural disaster',O:'Other',
 P:'Short suspension',Q:'Long suspension',R:'Suspension pending exclusion',S:'Representative sport',U:'Unexplained',
 W:'Work experience',Z:'Exemption'};
const empty=()=>({version:0,batches:[],mappings:{},destination:{},verified:[],reviewed:{},events:[],closure:null});
const byId=(object,id)=>Object.hasOwn(object,id)?object[id]:undefined;
const snapshotKey=row=>JSON.stringify([row.id,row.revision,row.day,row.eq,row.type,row.reason,row.movementKind||'',row.time||'']);

function practice(day){
 const rows=[
  {id:'DEMO-7042',name:'Mia Chen',type:'M',reason:'I',evidence:'Morning roll and parent explanation reviewed'},
  {id:'DEMO-7183',name:'Noah Wilson',type:'L',reason:'I',evidence:'Period 1 absence and 9:23 am office sign-in',time:'09:23',movementKind:'arrival',eq:'DEMO-7138'},
  {id:'DEMO-7299',name:'Ava Singh',type:'A',reason:'U',evidence:'Final lesson roll has not been checked',review:true},
  {id:'DEMO-7416',name:'Jack Patel',type:'P',reason:'O',evidence:'Period 5 absence and office decision reviewed'}
 ];
 return {day,mode:'practice',schoolDay:true,holds:[],rows:rows.map(({id,eq,...row})=>({
  ...row,id,studentId:id,eq:eq||id,expectedEq:id,day,revision:1
 }))};
}

function view(input,state){
 const prior=state.batches.at(-1),active=prior&&['prepared','uploaded'].includes(prior.stage)?prior:null;
 const tracked=new Map();
 for(const batch of state.batches)if(batch.stage!=='discarded')for(const record of batch.rows)tracked.set(record.id,{record,batch});
 const holds=input.holds.slice();
 const rows=input.rows.map(source=>{
  const eq=byId(state.mappings,source.studentId)||source.eq;
  const record={...source,eq};
  if(record.review&&byId(state.reviewed,record.id))record.evidence='Final lesson roll and office decision reviewed';
  const key=snapshotKey(record),attempt=tracked.get(record.id),destination=byId(state.destination,record.id);
  const matches=!!destination&&snapshotKey(destination)===key;
  let status='ready';
  if(!eq||!Object.hasOwn(types,record.type)||!Object.hasOwn(reasons,record.reason)||record.review&&!byId(state.reviewed,record.id)){
   status='held';
   holds.push({id:record.id,label:record.name,detail:record.review?record.evidence:'Check the student mapping and official absence codes'});
  }else if(attempt?.batch===active)status=active.stage==='prepared'?'prepared':'pending';
  else if(matches)status=state.verified.includes(key)?'verified':'accepted';
  else if(attempt?.record.result==='failed'&&attempt.record.revision===record.revision)status=attempt.record.eq===eq?'failed':'retry';
  return {...record,attempt:attempt?.record,status,destination};
 });
 // A later office decision or unresolved roll reopens the day without deleting the earlier closure.
 const signature=JSON.stringify(rows.map(snapshotKey).sort());
 const closed=input.schoolDay&&!holds.length&&state.closure?.signature===signature;
 const token=JSON.stringify([state.version,signature,holds.map(item=>item.id).sort(),input.schoolDay]);
 return {active,prior,holds,rows,closed,token,signature};
}

function mutate(input,state,fields,stamp){
 const current=view(input,state),{active,rows,holds}=current;
 if(fields.token!==current.token)throw Error('The transfer or attendance records changed. Reload this view before continuing.');
 const next=structuredClone(state);
 const row=rows.find(item=>item.id===fields.record);
 let entry='';
 switch(fields.operation){
  case 'review':
   if(input.mode!=='practice'||row?.status!=='held'||!row.review)throw Error('Review this roll in Attendance Review before releasing it.');
   next.reviewed[row.id]=stamp;
   entry=row.name+' · Final lesson roll reviewed';
   break;
  case 'prepare':
  case 'retry':{
   if(active)throw Error('Check the result of the current batch first.');
   const eligible=rows.filter(item=>item.status===(fields.operation==='retry'?'retry':'ready'));
   if(!eligible.length)throw Error('There are no eligible records for this batch.');
   const batch={id:stamp.id,number:next.batches.length+1,stage:'prepared',prepared:stamp,rows:eligible.map(item=>({
    id:item.id,studentId:item.studentId,day:item.day,name:item.name,eq:item.eq,expectedEq:item.expectedEq,
    type:item.type,reason:item.reason,revision:item.revision,time:item.time||'',movementKind:item.movementKind||''
   }))};
   next.batches.push(batch);
   entry='Batch '+batch.number+' prepared · '+eligible.length+' '+(eligible.length===1?'record':'records')+(fields.operation==='retry'?' · retry':'');
   break;
  }
  case 'upload':{
   if(active?.stage!=='prepared')throw Error('Prepare a batch before logging an upload.');
   if(active.rows.some(record=>!rows.some(item=>item.status==='prepared'&&snapshotKey(item)===snapshotKey(record))))
    throw Error('An office decision changed after this batch was prepared. Discard the prepared batch and review the latest records.');
   const batch=next.batches.at(-1);
   batch.stage='uploaded';batch.uploaded=stamp;
   entry='Batch '+batch.number+' · Simulated upload logged';
   break;
  }
  case 'discard':
   if(active?.stage!=='prepared')throw Error('Only a prepared batch can be discarded.');
   next.batches.at(-1).stage='discarded';
   entry='Batch '+active.number+' · Prepared batch discarded';
   break;
  case 'result':{
   if(active?.stage!=='uploaded')throw Error('Log the upload before checking the result.');
   const batch=next.batches.at(-1);
   batch.stage='checked';batch.checked=stamp;
   for(const record of batch.rows){
    const accepted=record.eq===record.expectedEq;
    record.result=accepted?'accepted':'failed';
    if(accepted)next.destination[record.id]={id:record.id,revision:record.revision,day:record.day,eq:record.eq,
     type:record.type,reason:record.reason,time:record.time,movementKind:record.movementKind,batchId:batch.id};
   }
   const failures=batch.rows.filter(item=>item.result==='failed').length;
   entry='Batch '+batch.number+' result · '+(batch.rows.length-failures)+' accepted, '+failures+' rejected';
   break;
  }
  case 'fix':
   if(active||row?.status!=='failed'||!fields.match||fields.match!==row.expectedEq||fields.match===row.eq)
    throw Error('Choose the verified student match for a rejected record.');
   next.mappings[row.studentId]=fields.match;
   entry=row.name+' · Student mapping corrected from '+row.eq+' to '+fields.match;
   break;
  case 'verify':
   if(active||holds.length||!input.schoolDay||rows.some(item=>!['accepted','verified'].includes(item.status)))
    throw Error('Check every transfer result and clear the held records before verifying.');
   next.verified=rows.map(snapshotKey);
   next.verification={signature:current.signature,...stamp};
   entry=rows.length?rows.length+' of '+rows.length+' records matched the simulated OneSchool register':'Office verified there are no absence records to transfer';
   break;
  case 'close':
   if(active||holds.length||!input.schoolDay||state.verification?.signature!==current.signature||
    rows.some(item=>item.status!=='verified')||current.closed)
    throw Error('Verify the current day’s records before closing.');
   next.closure={signature:current.signature,...stamp};
   entry='School day closed after verification';
   break;
  default:throw Error('Choose an available transfer action.');
 }
 next.version++;
 next.events.push({...stamp,text:entry});
 return next;
}

const api=Object.freeze({empty,practice,view,mutate,statuses,types,reasons});
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.RollFlowAttendanceTransfer=api;
})(typeof globalThis!=='undefined'?globalThis:this);
