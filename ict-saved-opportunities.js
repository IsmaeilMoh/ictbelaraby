/* Research review of saved levels using only subsequent closed candles. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.ICTSavedOpportunities=api;
})(globalThis,function(){
 'use strict';
 const entryWindow=6;
 function levelsValid(plan){
  const {side,entry,stop,target}=plan;
  if(![entry,stop,target].every(value=>Number.isFinite(value)&&value>0))return false;
  return side==='BUY'?stop<entry&&entry<target:side==='SELL'&&target<entry&&entry<stop;
 }
 function evaluate(plan,rows,ms,now=Date.now()){
  if(!levelsValid(plan)||!Number.isSafeInteger(plan.detectedAt)||plan.detectedAt<=0||
   !Number.isSafeInteger(ms)||ms<=0)return {status:'unresolved'};
  const first=Math.ceil(plan.detectedAt/ms)*ms;
  const last=Math.floor(now/ms)*ms-ms;
  if(last<first)return {status:'waiting'};
  let expected=first,entered=false;
  for(const bar of rows){
   if(bar.start<first)continue;
   if(bar.start>last)break;
   if(bar.start!==expected)return {status:'gap'};
   expected+=ms;
   const at=expected;
   const buy=plan.side==='BUY';
   const entry=bar.low<=plan.entry&&bar.high>=plan.entry;
   const stop=buy?bar.low<=plan.stop:bar.high>=plan.stop;
   const target=buy?bar.high>=plan.target:bar.low<=plan.target;
   if(!entered){
    if(entry&&(stop||target))return {status:'ambiguous',at};
    if(stop)return {status:'invalidated',at};
    entered=entry;
    if(!entered&&expected>=first+entryWindow*ms)return {status:'expired',at};
    continue;
   }
   if(target&&stop)return {status:'ambiguous',at};
   if(target)return {status:'target',at};
   if(stop)return {status:'stop',at};
  }
  if(expected<=last)return {status:'gap'};
  return {status:entered?'entered':'waiting',at:expected};
 }
 return Object.freeze({evaluate,levelsValid});
});
