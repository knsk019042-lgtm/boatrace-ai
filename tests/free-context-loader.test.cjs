'use strict';
const {test}=require('node:test');
const {createContextLoader}=require('../lib/free-context-loader.cjs');
const day='2026-12-26',next='2026-12-27';
function packed(d){return {status:'ready',format:'context-array-v1',day:d,contextDays:30,recordCount:30,days:Array.from({length:30},(_,i)=>({date:new Date(Date.parse(d+'T00:00:00Z')-(i+1)*86400000).toISOString().slice(0,10),items:[[1,1,'4001',1,1,.15,2,4,2,2,4,2]]}))}}
function controller(){const callbacks=new Set(),signal={aborted:false,addEventListener:(type,f)=>callbacks.add(f),removeEventListener:(type,f)=>callbacks.delete(f)};return {signal,abort(){signal.aborted=true;for(const f of callbacks)f();callbacks.clear()}}}
async function checks(createContextLoader){
 const c=controller(),deadline=()=>c.signal;let now=1000,calls=0;
 const check=(b,n)=>{if(!b)throw Error(n);return n},out=[];
 const l=createContextLoader({fetchPacked:async d=>{calls++;return packed(d)},clock:()=>now,deadline});
 const res=await Promise.all(Array.from({length:20},()=>l.get(day)));out.push(check(calls===1&&res.every(x=>x?.recordCount===30),'20 calls share one read'));await l.get(day);out.push(check(calls===1,'same-day reuse'));await l.get(next);out.push(check(calls===2,'date rollover'));
 let n=0;const fail=createContextLoader({fetchPacked:async d=>{if(++n===1)throw Error('mock');return packed(d)},clock:()=>now,deadline});out.push(check(await fail.get(day)===null,'network fallback'));out.push(check(await fail.get(day)===null&&n===1,'retry cooldown'));now+=300001;out.push(check((await fail.get(day))?.recordCount===30&&n===2,'retry recovery'));
 const a=controller(),slow=createContextLoader({fetchPacked:()=>new Promise(()=>{}),deadline:()=>a.signal});const p=slow.get(day);await Promise.resolve();a.abort();out.push(check(await p===null,'timeout fallback'));
 const wrong=createContextLoader({fetchPacked:async()=>packed(next),deadline});out.push(check(await wrong.get(day)===null,'wrong day rejected'));
 let resolveOld;const roll=createContextLoader({fetchPacked:d=>d===day?new Promise(r=>{resolveOld=r}):Promise.resolve(packed(d)),deadline});const old=roll.get(day);await Promise.resolve();await Promise.resolve();const latest=await roll.get(next);resolveOld(packed(day));out.push(check(latest.day===next&&await old===null,'late response discarded'));return out;
}
test('cache loader resilience',async()=>{await checks(createContextLoader)});
