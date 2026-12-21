const {test}=require('node:test'),assert=require('node:assert/strict');
const {parseDay,readDay,diagnostic}=require('../lib/free-compact-diagnostic.cjs');
const day='2026-12-21';
const wrap=rs=>({programs:{stadiums:{1:{races:Object.fromEntries(rs.map((r,i)=>[i+1,r]))}}}});
const r={date:day,stadium_number:1,race_number:1,result:{remarks:'中止'}};
test('source parser rejects wrong dates, duplicates and invalid race identities',()=>{
 assert.deepEqual(parseDay(wrap([r]),day),[r]);
 assert.throws(()=>parseDay(wrap([r,r]),day),/identity/);
 assert.throws(()=>parseDay(wrap([{...r,date:'2026-12-20'}]),day),/identity/);
 assert.throws(()=>parseDay(wrap([{...r,stadium_number:25}]),day),/identity/);
});
test('source reader falls back and keeps fixed source host',async()=>{
 const called=[];const rows=await readDay(day,async url=>{called.push(url);return called.length===1?{ok:false}:{ok:true,json:async()=>wrap([r])}});
 assert.deepEqual(rows,[r]);assert.equal(called.length,2);assert.ok(called.every(x=>x.startsWith('https://boatraceopenapi.github.io/')));
});
test('one-off public data diagnostic (not a performance test)',{skip:process.env.GITHUB_HEAD_REF!=='sol/free-compact-diagnostic',timeout:90000},async t=>{
 try{const result=await diagnostic();console.log('SOL_FREE_DIAGNOSTIC '+JSON.stringify(result));assert.ok(result.processed>0);}
 catch(e){if(/^completed source unavailable:/.test(e.message)){console.log('SOL_FREE_DIAGNOSTIC_UNAVAILABLE '+e.message);t.skip('External data unavailable; no real-data verification');return;}throw e;}
});
