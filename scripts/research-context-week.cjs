'use strict';
// One-time retrospective research. No DB credentials, writes or scheduled execution.
const {compareContext}=require('../lib/free-context-compare.cjs');
async function run(){
 const cache=new Map(),dates=Array.from({length:7},(_,i)=>'2026-12-'+(19+i)),rows=[];
 let requests=0,cacheHits=0,networkMs=0;
 async function cachedFetch(url,opts){
  if(cache.has(url)){cacheHits++;return {ok:true,json:async()=>structuredClone(cache.get(url))}}
  const t=Date.now();requests++;
  try{const r=await fetch(url,opts);if(!r.ok)return {ok:false};const data=await r.json();cache.set(url,data);return {ok:true,json:async()=>structuredClone(data)}}finally{networkMs+=Date.now()-t}
 }
 const start=Date.now();
 for(const day of dates){const r=await compareContext(day,cachedFetch);rows.push(r);console.log('DAY '+JSON.stringify(r))}
 const sum=k=>rows.reduce((s,r)=>s+r[k],0),weighted=(k,n)=>sum(n)?rows.reduce((s,r)=>s+(r[k]??0)*r[n],0)/sum(n):null;
 console.log('SUMMARY '+JSON.stringify({kind:'offline-week-final-exhibition-not-live-performance',days:dates,paired:sum('paired'),total:sum('total'),excluded:sum('excluded'),mainSame:sum('mainSame'),holeSame:sum('holeSame'),stCount:sum('stCount'),stSame:sum('stSame'),ctxCount:sum('ctxCount'),ctxSame:sum('ctxSame'),meanAbsContextST:weighted('meanAbsContextST','ctxCount'),logLoss7:weighted('logLoss7','settled'),logLoss30:weighted('logLoss30','settled'),contextUsed7:rows.filter(r=>r.metadata7.contextUsed).length,contextUsed30:rows.filter(r=>r.metadata30.contextUsed).length,meanTrain7Ms:sum('train7Ms')/rows.length,meanTrain30Ms:sum('train30Ms')/rows.length,requests,cacheHits,networkMs,elapsedMs:Date.now()-start}));
}
run().catch(e=>{console.error('Research failed: '+e.message);process.exitCode=1});
