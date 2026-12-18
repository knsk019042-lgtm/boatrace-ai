const test=require('node:test');
const assert=require('node:assert/strict');
const {snapshot,deadline}=require('../lib/cloud-observation.cjs');
const day='2026-12-12', observed=new Date(day+'T03:00:00Z');
function race(n=1){
  const racers={},preview={racers:{}};
  for(let i=1;i<=6;i++){racers[i]={number:4000+i};preview.racers[i]={course_number:i,exhibition_time:6.8,start_timing:.12,tilt_adjustment:0};}
  return {date:day,stadium_number:2,race_number:n,closed_at:day+' 12:10:00',racers,preview};
}
const input=(...races)=>({programs:{stadiums:{2:{races:Object.fromEntries(races.map((r,i)=>[i,r]))}}}});
test('JST cutoff and invalid dates',()=>{assert.equal(deadline(day+' 12:10:00',day),Date.parse(day+'T03:10:00Z'));assert.ok(Number.isNaN(deadline('bad',day)));});
test('valid observation, no result data',()=>{const s=snapshot(input(race()),day,observed);assert.equal(s.rows.length,1);assert.equal(s.rows[0].boats.length,6);assert.equal(s.sourceUpdatedAt,null);assert.equal(s.rows[0].result,undefined);});
test('excludes closed, settled and incomplete observations',()=>{let a=race(1),b=race(2),c=race(3);a.closed_at=day+' 12:00:00';b.result={racers:{1:{place_number:1}}};delete c.preview.racers[6];assert.equal(snapshot(input(a,b,c),day,observed).rows.length,0);});
test('rejects duplicate race identities',()=>assert.throws(()=>snapshot(input(race(),race()),day,observed)));

test('diagnostics classify each race once without changing the archive',()=>{
  const rows=Array.from({length:9},(_,i)=>race(i+1));
  rows[1].closed_at='invalid';
  rows[2].closed_at=day+' 12:00:00';
  rows[3].result={remarks:'中止'};
  delete rows[4].racers[6];
  delete rows[5].preview.racers[6];
  rows[6].preview.racers[6].exhibition_time=null;
  rows[7].preview.racers[6].start_timing=null;
  rows[8].preview.racers[6].course_number=1;
  const d={}, data=input(...rows);
  assert.deepEqual(snapshot(data,day,observed,d),snapshot(data,day,observed));
  assert.deepEqual(d.counts,{eligible:1,invalid_deadline:1,scheduled_deadline_passed:1,result_or_cancelled:1,missing_entry:1,missing_preview:1,invalid_or_missing_exhibition_time:1,invalid_or_missing_exhibition_st:1,duplicate_course:1});
  assert.equal(d.total,9);
  assert.deepEqual(d.byVenue[2].duplicate_course,[9]);
});
test('zero eligible observations still have selection diagnostics',()=>{
  const a=race();a.preview.racers[6].course_number=7;
  const d={};assert.equal(snapshot(input(a),day,observed,d).rows.length,0);
  assert.deepEqual(d.counts,{invalid_or_missing_course:1});
  assert.equal(d.total,1);
});

test('diagnostic record remains separate from observation archive',()=>{
  const {diagnosticRecord}=require('../lib/cloud-observation.cjs');
  const d={},original=snapshot(input(race()),day,observed,d);
  const record=diagnosticRecord(day,original.observedAt,d,[{path:'/api/v1/today.json',status:200,reason:'accepted'}],{status:'verified',races:1});
  assert.equal(record.kind,'research-selection-diagnostic-v1');
  assert.equal(record.selection.total,1);
  assert.equal(record.selection.counts.eligible,1);
  assert.equal(record.rows,undefined);
  assert.equal(original.selection,undefined);
  const failed=diagnosticRecord(day,observed.toISOString(),null,[],{status:'source_unavailable',races:0});
  assert.equal(failed.selection,null);
});

test('acquisition and archive timestamps preserve chronological order',()=>{
 const {acquisitionRecord,archiveTiming,observationWindow}=require('../lib/cloud-observation.cjs');
 const a=observed,b=new Date(+a+100),c=new Date(+a+200);
 assert.equal(acquisitionRecord('/api/v1/today.json',a,b,c).bodyCompletedAt,c.toISOString());
 assert.equal(archiveTiming(a,b,c).hashVerifiedAt,c.toISOString());
 assert.equal(archiveTiming(a,b,null).hashVerifiedAt,null);
 assert.throws(()=>archiveTiming(b,a,c));
 assert.throws(()=>acquisitionRecord('/api/v1/today.json',b,a,c));
 assert.equal(observationWindow('2027-01-17'),true);
 assert.equal(observationWindow('2027-01-18'),false);
});
test('research observation includes whitelisted entry and preview fields only',()=>{
 const r=race();Object.assign(r.racers[1],{flying_count:0,national_win_rate:6.2,motor_number:15,motor_top_2_percent:45,average_start_timing:.14,unrelated:'discard'});r.preview.racers[1].weight=52;
 const b=snapshot(input(r),day,observed).rows[0].boats[0];
 assert.equal(b.entry.flyingCount,0);assert.equal(b.entry.motorTop2Percent,45);assert.equal(b.entry.motorTop3Percent,null);assert.equal(b.preview.weight,52);assert.equal(b.entry.unrelated,undefined);assert.equal(b.result,undefined);
});
