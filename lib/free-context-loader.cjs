'use strict';
// Research-only: caller supplies a server-side reader. No production connection.
const {unpackContextCache}=require('./free-context-cache.cjs');
function createContextLoader({fetchPacked,clock=Date.now,deadline=()=>AbortSignal.timeout(2000),retryMs=300000}){
 if(typeof fetchPacked!=='function'||typeof clock!=='function'||typeof deadline!=='function'||!Number.isFinite(retryMs)||retryMs<60000)throw Error('invalid loader configuration');
 let current=null;
 function get(day){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day)return Promise.resolve(null);
  if(!current||current.day!==day)current={day,value:null,pending:null,next:0};
  const state=current;
  if(state.value)return Promise.resolve(state.value);
  if(state.pending)return state.pending;
  if(clock()<state.next)return Promise.resolve(null);
  state.pending=Promise.resolve().then(async()=>{
   let signal,onAbort;
   try{
    signal=deadline();
    if(signal.aborted)throw Error('deadline');
    const timeout=new Promise((_,reject)=>{onAbort=()=>reject(Error('deadline'));signal.addEventListener('abort',onAbort,{once:true});});
    const packed=await Promise.race([Promise.resolve().then(()=>fetchPacked(day,signal)),timeout]);
    const result=unpackContextCache(day,packed);
    if(current!==state)return null;
    state.value=result;return result;
   }catch{state.next=clock()+retryMs;return null;}
   finally{if(signal&&onAbort)signal.removeEventListener('abort',onAbort);state.pending=null;}
  });
  return state.pending;
 }
 return {get};
}
module.exports={createContextLoader};
