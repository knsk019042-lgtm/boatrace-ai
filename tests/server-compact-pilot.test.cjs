const {test}=require('node:test');
const assert=require('node:assert/strict');
const {merge,make,validAudit}=require('../scripts/server-compact-pilot.cjs');
const day='2026-12-22',key=day+'/1/1',close=Date.parse(day+'T10:00:00+09:00');
const audit={version:'compact-daily-v1',time:close-120000,close,main:['1-2-3','1-3-2','1-4-2','1-2-4'],hole:['4-5-1']};
test('only records server-observed before close; preserves first prediction',()=>{
 const raw={pred:{[key]:{dailyCompactAudit:audit}}};
 assert.equal(validAudit(audit,close),false);
 assert.deepEqual(merge(day,make(day),raw,close).pred,{});
 const first=merge(day,make(day),raw,close-60000);
 assert.equal(first.pred[key].serverSeenAt,close-60000);
 const later=merge(day,first,{pred:{[key]:{dailyCompactAudit:{...audit,hole:[]}}}},close-30000);
 assert.deepEqual(later.pred[key],first.pred[key]);
});
test('settled records are not erased by waiting updates',()=>{
 const r={status:'settled',resultKind:'ordinary',close:'2026-12-22 10:00:00',win:'4-5-1',amount:10000,recorded:new Date(close+60000).toISOString()};
 const first=merge(day,make(day),{results:{[key]:r}},close+60000);
 assert.deepEqual(merge(day,first,{results:{[key]:{status:'waiting'}}},close+120000),first);
});
