/* Reuse read-only calculations during one synchronous render only. */
(function(root){
'use strict';
function create({context=()=>null}={}){
 let frame=null;
 const result=Symbol('result'),contextEnd=Symbol('context end');
 function clear(){frame?.clear()}
 function run(read){const parent=frame;frame=new Map();try{return read()}finally{frame.clear();frame=parent;clear()}}
 function memo(read){
  function cached(...args){
   if(!frame)return read.apply(this,args);
   const scope=context(),keys=[cached,...(Array.isArray(scope)?scope:[scope]),contextEnd,...args];let branch=frame;
   for(const key of keys){if(!branch.has(key))branch.set(key,new Map());branch=branch.get(key)}
   if(!branch.has(result))branch.set(result,read.apply(this,args));
   const value=branch.get(result);return Array.isArray(value)?value.slice():value;
  }
  return cached;
 }
 return Object.freeze({run,memo,clear});
}
const api=Object.freeze({create});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RollFlowRenderReads=api;
})(typeof window!=='undefined'?window:globalThis);
