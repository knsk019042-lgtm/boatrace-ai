'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {capture,compare,summarize}=require('../scripts/st-slit-replay.cjs');
const close=Date.parse('2026-12-24T12:00:00+09:00');
function fixture(){
 const st=[.15,.16,.20,.10,.15,.17],actual=[.15,.16,.18,.11,.15,.17];
 const racers=Object.fromEntries(st.map((_,i)=>[i+1,{number:4001+i}]));
 const r={date:'2026-12-24',stadium_number:1,race_number:1,closed_at:'2026-12-24 12:00:00',racers};
 const f={dailyCompactAudit:{time:close-60000,close,hole:['4-5-1']},slit:st.map((v,i)=>({lane:i+1,course:i+1,st:v,method:'履歴推定',n:8}))};
 const result={...r,result:{racers:Object.fromEntries(actual.map((v,i)=>[i+1,{number:4001+i,course_number:i+1,start_timing:v,place_number:[1,4,5,2,3,6][i]}])),payouts:{trifecta:[{combination:'1-4-5',amount:6000}]}}};
 return {r,f,result};
}
test('confirmed relative warning may still miss actual order',()=>{
 const {r,f,result}=fixture(),s=capture(r,f,'offline-final-exhibition'),c=compare(s,result);
 assert.equal(c.warningStatus,'confirmed');assert.equal(c.holeHit,false);assert.equal(c.fastestMatch,true);
 const q=summarize([c]);assert.equal(q.races,1);assert.equal(q.boatSTCompared,6);assert.equal(q.warningPairs.tp,1);assert.equal(q.holeWarningStatus.confirmed,1);
 assert.ok(Math.abs(q.maeSeconds-.005)<1e-9);
});
test('missing ST and changed course do not become failed warnings',()=>{
 const {r,f,result}=fixture();result.result.racers[4].start_timing=null;
 const c=compare(capture(r,f,'offline-final-exhibition'),result);
 assert.equal(c.warningStatus,'unknown');assert.equal(c.fastestMatch,null);assert.equal(summarize([c]).boatSTCompared,5);
 const b=fixture();b.result.result.racers[4].course_number=5;const d=compare(capture(b.r,b.f,'offline-final-exhibition'),b.result);assert.equal(d.warningStatus,'unknown');
});
test('observed warning failure is distinct from missing data',()=>{
 const {r,f,result}=fixture();result.result.racers[4].start_timing=.18;
 const c=compare(capture(r,f,'offline-final-exhibition'),result);
 assert.equal(c.warningStatus,'not-confirmed');assert.equal(summarize([c]).warningPairs.fp,1);
});
test('no retrospective observation mislabeled and no result mismatch accepted',()=>{
 const {r,f,result}=fixture();assert.throws(()=>capture(r,f,'unknown'));assert.equal(compare(capture(r,f,'offline-final-exhibition'),{...result,race_number:2}),null);
 f.dailyCompactAudit.time=close;assert.equal(capture(r,f,'offline-final-exhibition'),null);
});
test('empty report uses null denominators',()=>{const q=summarize([]);assert.equal(q.maeSeconds,null);assert.equal(q.warningPairs.precision,null);assert.equal(q.fastestMatchRate,null);});
