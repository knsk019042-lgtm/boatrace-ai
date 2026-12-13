const test=require('node:test');
const assert=require('node:assert/strict');
const {audit}=require('../lib/cloud-result-audit.cjs');
const day='2026-12-12';
const boats=Array.from({length:6},(_,i)=>({lane:i+1,number:4001+i}));
const row={stadium:2,race:1,scheduledClose:day+'T03:10:00Z',boats};
const obs={kind:'research-observation-v1',day,observedAt:day+'T03:00:00Z',rows:[row]};
const racers=Object.fromEntries(boats.map(b=>[b.lane,{number:b.number}]));
const race={date:day,stadium_number:2,race_number:1,racers,result:{racers:{1:{place_number:1},2:{place_number:2},3:{place_number:3}}}};
const ref=(...races)=>({programs:{stadiums:{2:{races}}}});
function expect(os,rs,status){
  const out=audit(day,os,rs);
  assert.equal(out.rows.length,1);
  assert.equal(out.rows[0].status,status);
  assert.equal(out.counts[status],1);
  assert.equal(Object.values(out.counts).reduce((a,b)=>a+b,0),1);
}
test('matches settled records',()=>expect([obs],[ref(race)],'matched'));
test('no reference remains pending',()=>expect([obs],[],'pending'));
test('unfinished result remains pending',()=>expect([obs],[ref({...race,result:{}})],'pending'));
test('cancelled record is excluded',()=>expect([obs],[ref({...race,result:{remarks:'中止'}})],'excluded'));
test('identity mismatch remains unverified',()=>expect([obs],[ref({...race,racers:{...racers,1:{number:9999}}})],'unverified'));
test('conflicting result versions remain unverified',()=>expect([obs],[ref(race),ref({...race,result:{racers:{1:{place_number:2},2:{place_number:1},3:{place_number:3}}}})],'unverified'));
test('repeated observations are counted once',()=>expect([obs,obs],[ref(race)],'matched'));
test('rejects wrong observation date',()=>assert.throws(()=>audit(day,[{...obs,day:'2026-12-11'}],[ref(race)])));
test('rejects duplicate rows in one observation',()=>assert.throws(()=>audit(day,[{...obs,rows:[row,row]}],[ref(race)])));
test('rejects duplicate reference race identifiers',()=>assert.throws(()=>audit(day,[obs],[ref(race,race)])));
test('empty observations produce no decisions',()=>{const x=audit(day,[],[ref(race)]);assert.equal(x.rows.length,0);assert.equal(Object.values(x.counts).reduce((a,b)=>a+b,0),0);});
test('HTTP metadata is optional and does not affect matching',()=>expect([{...obs,responseMetadata:{httpDate:day+'T03:00:00.000Z',httpLastModified:null,httpAgeSeconds:0}}],[ref(race)],'matched'));


/* Browser result-list regression: extract the small, pure helpers from the
   single-page application; use synthetic records, not live odds or results. */
const browserSource=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const browserFunctions=['v15refundNotice','v15raceState','order','v5pre','v5result'].map(name=>{
  const line=browserSource.split('\n').find(x=>x.startsWith('function '+name+'('));
  assert.ok(line,name);
  return line;
}).join('\n');
const ui=new Function("let demo=false,v5db={results:{}},v5key=r=>r.key||'r',v5close=r=>r.close,num=x=>x==null?null:Number(x),v8normalize=(t,x)=>x,v8valid=(t,x)=>/^\\d-\\d-\\d$/.test(x),v8payouts=()=>({});"+browserFunctions+";return {v15raceState,v5pre,v5result,v5db};")();
const futureRace=()=>({close:Date.now()+60000,result:{refunds:[1,3,4]}});
test('refund notice alone does not hide an open race',()=>assert.equal(ui.v15raceState(futureRace()),''));
test('refund notice is not treated as an ordinary six-boat calculation',()=>assert.equal(ui.v5pre(futureRace()),false));
test('refund notice before a final payout is pending',()=>assert.equal(ui.v5result(futureRace()).resultKind,'refund-pending'));
test('completed three-boat refund race preserves official combination but requires manual settlement',()=>{
  const r=futureRace();
  r.result.payouts={trifecta:[{combination:'2-5-6',amount:500}]};
  const result=ui.v5result(r);
  assert.equal(result.win,'2-5-6');
  assert.equal(result.amount,500);
  assert.equal(result.resultKind,'refund-finished');
  assert.equal(result.status,'excluded');
});
test('ordinary open race remains available',()=>{
  const r={close:Date.now()+60000,result:{}};
  assert.equal(ui.v15raceState(r),'');
  assert.equal(ui.v5pre(r),true);
});
test('cancellation is distinct from a refund notice',()=>assert.equal(ui.v5result({result:{remarks:'中止'}}).resultKind,'cancelled'));
test('closed refund-noted race is still hidden from open-race list',()=>assert.equal(ui.v15raceState({...futureRace(),close:Date.now()-1000}),'締切済み'));

test('timing audit deduplicates observations and includes seven-minute boundary',()=>{
  const near={...obs,observedAt:day+'T03:03:00Z'};
  assert.deepEqual(audit(day,[obs,near,near],[ref(race)]).timing,{version:1,within7:1,matchedWithin7:1});
});
test('timing audit excludes observations beyond seven minutes',()=>{
  assert.deepEqual(audit(day,[{...obs,observedAt:day+'T03:02:59Z'}],[ref(race)]).timing,{version:1,within7:0,matchedWithin7:0});
});
test('timing audit does not count pending or excluded as matched',()=>{
  const near={...obs,observedAt:day+'T03:09:00Z'};
  for(const refs of [[],[ref({...race,result:{remarks:'中止'}})]]){
    assert.deepEqual(audit(day,[near],refs).timing,{version:1,within7:1,matchedWithin7:0});
  }
});
const validatorStart=browserSource.indexOf('function v43validate(record,day){');
const validatorEnd=browserSource.indexOf('async function v43read(){',validatorStart);
assert.ok(validatorStart>=0&&validatorEnd>validatorStart);
const validateAudit=new Function(browserSource.slice(validatorStart,validatorEnd)+';return v43validate;')();
const validRecord={kind:'research-result-audit-v1',day,observationFiles:['research-observation-v1-'+day+'-'+'a'.repeat(64)+'.json.gz'],resultFiles:['daily-source-'+day+'-'+'b'.repeat(64)+'.json.gz'],...audit(day,[{...obs,observedAt:day+'T03:03:00Z'}],[ref(race)])};
test('UI accepts legacy and new timing audit records',()=>{
  const {timing,...legacy}=validRecord;
  assert.equal(validateAudit(legacy,day).timing,null);
  assert.deepEqual(validateAudit(validRecord,day).timing,{within7:1,matchedWithin7:1});
});
test('UI rejects inconsistent timing summaries',()=>{
  for(const timing of [null,{version:1,within7:2,matchedWithin7:1},{version:1,within7:0,matchedWithin7:1},{version:1,within7:1,matchedWithin7:0}]){
    assert.throws(()=>validateAudit({...validRecord,timing},day),/予定締切前観測件数/);
  }
});
