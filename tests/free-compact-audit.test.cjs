const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const C=require('../lib/free-compact-audit.cjs');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').split('\n');
test('browser audit functions are identical; fail closed on source drift',()=>{
 for(const name of ["v15refundNotice","order","v8normalize","v8valid","v8aggregate","v8payouts","v5result","v61conditional","solPatternKeys","solPatternWarningLevel","solPatternWarnings","solWarningHolePicks","solWarningHoleSnapshot","solDailyCompactSnapshot","solDailyCompactStats"]){
  const i=html.findIndex(l=>l.startsWith('function '+name+'('));
  assert.ok(i>=0,name);
  const end=html[i].endsWith('}')?i:html.findIndex((l,j)=>j>i&&l==='}');
  assert.ok(end>=i,name);
  assert.equal(C[name].toString(),html.slice(i,end+1).join('\n'),name);
 }
});
const date='2026-12-22', close=Date.parse(date+'T12:00:00+09:00');
function fixture(){
 const racers={},preview={racers:{}},comb=[];
 for(let i=1;i<=6;i++){racers[i]={name:'fixture '+i};preview.racers[i]={course_number:i,exhibition_time:6.8,start_timing:.15};}
 for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)if(new Set([a,b,c]).size===3)comb.push({key:[a,b,c].join('-'),p:1/120});
 const rows=Array.from({length:6},(_,i)=>({lane:i+1,course:i+1,st:i===3?.10:.16,n:10,method:'履歴推定'}));
 return {r:{date,stadium_number:1,race_number:1,closed_at:date+' 12:00:00',racers,preview},q:{p:Array(6).fill(1/6),comb},rows};
}
test('strict prospective audit, complete exhibition, no result leakage',()=>{
 const {r,q,rows}=fixture();
 const a=C.makeAudit(r,q,rows,close-60000);
 assert.ok(a);assert.equal(a.dailyCompactAudit.main.length,4);assert.ok(a.dailyCompactAudit.hole.length>0);
 assert.equal(C.makeAudit(r,q,rows,close),null);
 assert.equal(C.makeAudit(r,q,rows,close-420001),null);
 assert.equal(C.makeAudit({...r,result:{remarks:'中止'}},q,rows,close-60000),null);
 assert.equal(C.makeAudit({...r,result:{racers:{1:{place_number:1}}}},q,rows,close-60000),null);
 delete r.preview.racers[6].start_timing;
 assert.equal(C.makeAudit(r,q,rows,close-60000),null);
});
test('separate simulation accounting; missing forecasts are not successes',()=>{
 const {r,q,rows}=fixture(),a=C.makeAudit(r,q,rows,close-60000);
 const k=a.key, win=a.dailyCompactAudit.hole[0];
 const result={status:'settled',resultKind:'ordinary',win,amount:1500,close:r.closed_at,recorded:new Date(close+60000).toISOString()};
 const s=C.solDailyCompactStats({[k]:a},{[k]:result,[date+'/1/2']:result},()=>true).all;
 assert.equal(s.main.cost,400);assert.equal(s.main.hits,0);
 assert.equal(s.hole.hits,1);assert.equal(s.hole.returned,1500);assert.equal(s.missing,1);
});
