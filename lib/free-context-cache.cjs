'use strict';
// Research only: compact immutable context records. Never changes live model.
const {v5result}=require('./free-compact-audit.cjs');
const num=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
const v5key=r=>[r.date,r.stadium_number,r.race_number].join('/');
function order(r){if((r.result?.refunds||[]).length||/同着|返還|不成立/.test(r.result?.remarks||''))return null;let a=Object.entries(r.result?.racers||{}).filter(([i,b])=>+i>=1&&+i<=6&&[1,2,3].includes(b.place_number)).sort((x,y)=>x[1].place_number-y[1].place_number);return a.length===3&&a.every((b,i)=>b[1].place_number===i+1)?a.map(b=>+b[0]-1):null}
function v19weather(p){let w=num(p?.wind_speed),d=num(p?.wind_direction_number),h=num(p?.wave_height);return {w:w!==null&&w>=0&&w<=30?w:null,d:d!==null&&Number.isInteger(d)&&d>=1&&d<=17?d:null,h:h!==null&&h>=0&&h<=100?h:null}}
function v19records(rs,day){let out=[],seen=new Set();for(let r of rs){if(r.date!==day||!order(r))continue;let k=v5key(r);if(seen.has(k))continue;seen.add(k);let p=v19weather(r.preview),actual=v19weather(r.result),dn=num(r.day_number),v=num(r.stadium_number);for(let i=1;i<=6;i++){let a=r.racers?.[i],b=r.result?.racers?.[i],st=num(b?.start_timing),place=num(b?.place_number),id=a?.number;if(!id||b?.number!=null&&String(b.number)!==String(id)||st===null||st<0||st>1||!Number.isInteger(place)||place<1||place>6)continue;out.push({k:k+'/'+i,id:String(id),date:day,v,dn:Number.isInteger(dn)&&dn>=1?dn:null,st,p,actual})}}return out}
const prior=(day,i)=>new Date(Date.parse(day+'T00:00:00Z')-i*86400000).toISOString().slice(0,10);
function buildContextCache(day,byDay){
 const days=Array.from({length:30},(_,i)=>{const date=prior(day,i+1),rows=byDay.get(date);if(!rows?.length)throw Error('missing source day '+date);return {date,items:v19records(rows.filter(r=>v5result(r).status==='settled'),date)}});
 return {status:'ready',day,contextDays:30,recordCount:days.reduce((n,d)=>n+d.items.length,0),days};
}
function validateContextCache(day,cache){
 if(cache?.status!=='ready'||cache.day!==day||cache.contextDays!==30||!Array.isArray(cache.days)||cache.days.length!==30)throw Error('incomplete context cache');
 const out=new Map(),keys=new Set(),expected=new Set(Array.from({length:30},(_,i)=>prior(day,i+1)));
 const bounded=(v,lo,hi,int=false)=>v===null||typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi&&(!int||Number.isInteger(v));
 const weather=w=>w&&bounded(w.w,0,30)&&bounded(w.d,1,17,true)&&bounded(w.h,0,100);
 for(const d of cache.days){
  if(!expected.has(d.date)||out.has(d.date)||!Array.isArray(d.items)||d.items.length<1||d.items.length>1728)throw Error('invalid context day');
  for(const x of d.items){
   const key=typeof x?.k==='string'?x.k.split('/'):[];
   if(x?.date!==d.date||key.length!==4||key[0]!==d.date||!/^([1-9]|1[0-9]|2[0-4])$/.test(key[1])||!/^([1-9]|1[0-2])$/.test(key[2])||! /^[1-6]$/.test(key[3])||keys.has(x.k)||typeof x.id!=='string'||!/^[0-9]{4,6}$/.test(x.id)||x.v!==Number(key[1])||!bounded(x.dn,1,100,true)||x.st===null||!bounded(x.st,0,1)||!weather(x.p)||!weather(x.actual))throw Error('invalid context record');
   keys.add(x.k);
  }
  out.set(d.date,d.items);
 }
 if(keys.size!==cache.recordCount)throw Error('context count mismatch');
 return out;
}
// Match private database wire format; preserve order and null values.
function packContextCache(day,cache){
 validateContextCache(day,cache);
 return {...cache,format:'context-array-v1',days:cache.days.map(d=>({date:d.date,items:d.items.map(x=>[Number(x.k.split('/')[2]),Number(x.k.split('/')[3]),x.id,x.v,x.dn,x.st,x.p.w,x.p.d,x.p.h,x.actual.w,x.actual.d,x.actual.h])}))};
}
function unpackContextCache(day,packed){
 if(packed?.format!=='context-array-v1'||packed.status!=='ready'||packed.day!==day||packed.contextDays!==30||!Array.isArray(packed.days)||packed.days.length!==30)throw Error('invalid packed context');
 const days=packed.days.map(d=>{
  if(!d||!Array.isArray(d.items)||d.items.length<1||d.items.length>1728)throw Error('invalid packed context day');
  return {date:d.date,items:d.items.map(a=>{
   if(!Array.isArray(a)||a.length!==12||!Number.isInteger(a[0])||a[0]<1||a[0]>12||!Number.isInteger(a[1])||a[1]<1||a[1]>6||!Number.isInteger(a[3])||a[3]<1||a[3]>24)throw Error('invalid packed context record');
   return {k:[d.date,a[3],a[0],a[1]].join('/'),id:a[2],date:d.date,v:a[3],dn:a[4],st:a[5],p:{w:a[6],d:a[7],h:a[8]},actual:{w:a[9],d:a[10],h:a[11]}};
  })};
 });
 const cache={status:packed.status,day:packed.day,contextDays:packed.contextDays,recordCount:packed.recordCount,days};
 validateContextCache(day,cache);
 return cache;
}
module.exports={buildContextCache,validateContextCache,packContextCache,unpackContextCache};
