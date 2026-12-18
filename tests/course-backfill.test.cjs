"use strict";
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {yesterday,monthList,execute,missingDates}=require('../scripts/course-backfill');
const base='https://boatrace-ai-git-course-research-v31-knsk019042-8293.vercel.app';
const now=Date.parse('2026-12-18T00:00:00Z');
function mock({recent=['2026-12-17'],old=['2020-01-04','2020-01-02','2020-01-03'],failDate,failStatus=429,partialDate,blocked=[]}={}){
 const calls=[];
 const request=async url=>{
  const q=new URL(url).searchParams,month=q.get('month'),day=q.get('date');
  if(month){assert.equal(q.get('mode'),'inventory-both');calls.push('inventory:'+month);return {ok:true,json:async()=>({ok:true,mode:'inventory-both',month,missing:month==='2026-12'?recent:month==='2020-01'?old:[],blocked:month==='2020-01'?blocked:[]})}}
  assert.equal(q.get('mode'),'fill-missing');calls.push(day);
  if(day===failDate)return {ok:false,status:failStatus};
  return {ok:true,json:async()=>({ok:true,day,rawSaved:true,research:{verified:true,complete:day!==partialDate}})};
 };
 return {calls,options:{base,secret:'x'.repeat(32),bypass:'y'.repeat(32),clock:()=>now,pause:async()=>{},log:()=>{},request,minutes:10,limit:3}};
}
test('JST yesterday and ascending month bounds',()=>{
 assert.equal(yesterday(new Date('2026-12-31T15:05:00Z')),'2026-12-31');
 const m=monthList(new Date(now));assert.equal(m[0],'2020-01');assert.equal(m.at(-1),'2026-12');assert.equal(m.length,84);
});
test('yesterday first then oldest missing; total limit includes yesterday',async()=>{
 const {calls,options}=mock();const result=await execute(options);
 assert.deepEqual(calls,['inventory:2026-12','2026-12-17','inventory:2020-01','2020-01-02','2020-01-03']);
 assert.equal(result.attempted,3);assert.equal(result.verified,3);
});
test('saved yesterday skipped; missing dates collected in order',async()=>{
 const {calls,options}=mock({recent:[],partialDate:'2020-01-03'});const r=await execute(options);
 assert.deepEqual(calls,['inventory:2026-12','inventory:2020-01','2020-01-02','2020-01-03','2020-01-04']);
 assert.equal(r.verified,3);assert.equal(r.unresolved,1);
});
test('authorization/rate limit stops additional requests',async()=>{
 const {calls,options}=mock({recent:[],failDate:'2020-01-02'});const r=await execute(options);
 assert.deepEqual(calls,['inventory:2026-12','inventory:2020-01','2020-01-02']);assert.ok(r.halted);assert.equal(r.verified,0);
});
test('invalid and duplicate missing dates rejected',()=>{
 for(const missing of [['2020-01-02','2020-01-02'],['2020-02-01'],['2020-01-32']])assert.throws(()=>missingDates({ok:true,mode:'inventory-both',month:'2020-01',blocked:[],missing},'2020-01'));
});
test('future date in inventory prevents collection',async()=>{
 const {calls,options}=mock({recent:['2026-12-18']});const r=await execute(options);assert.ok(r.halted);assert.deepEqual(calls,['inventory:2026-12']);
});

test('multiple versions are recorded and not requested',async()=>{
 const {calls,options}=mock({recent:[],blocked:['2020-01-01']});const r=await execute(options);
 assert.deepEqual(r.blocked,['2020-01-01']);assert.ok(!calls.includes('2020-01-01'));assert.equal(r.verified,3);
});
test('overlap with blocked dates is rejected',()=>{
 assert.throws(()=>missingDates({ok:true,mode:'inventory-both',month:'2020-01',missing:['2020-01-02'],blocked:['2020-01-02']},'2020-01'));
});

test('targeted range requests only selected dates; no default yesterday or older months',async()=>{
 const {calls,options}=mock({recent:['2026-12-17','2026-12-10','2026-12-11']});
 const r=await execute({...options,from:'2026-12-10',to:'2026-12-11'});
 assert.deepEqual(calls,['inventory:2026-12','2026-12-10','2026-12-11']);
 assert.equal(r.verified,2);
 assert.deepEqual(r.target,{from:'2026-12-10',to:'2026-12-11'});
});
test('invalid targeted range is rejected before requests',async()=>{
 for(const [from,to] of [['2026-12-10',''],['2026-12-10','2026-12-18'],['2025-01-01','2026-12-17'],['2026-11-31','2026-12-17']]){
  const {calls,options}=mock();await assert.rejects(execute({...options,from,to}));assert.deepEqual(calls,[]);
 }
});
test('targeted range retains request limit and fatal error handling',async()=>{
 const {calls,options}=mock({recent:['2026-12-10','2026-12-11','2026-12-12','2026-12-13']});
 const r=await execute({...options,from:'2026-12-10',to:'2026-12-17',limit:2});
 assert.deepEqual(calls,['inventory:2026-12','2026-12-10','2026-12-11']);assert.equal(r.verified,2);
 const f=mock({recent:['2026-12-10','2026-12-11'],failDate:'2026-12-10'});
 const z=await execute({...f.options,from:'2026-12-10',to:'2026-12-17'});
 assert.ok(z.halted);assert.deepEqual(f.calls,['inventory:2026-12','2026-12-10']);
});
