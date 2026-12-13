const {test}=require('node:test')
const assert=require('node:assert/strict')
const {slitModel,slitRun,v18profiles}=require('../scripts/slit.cjs')
function row(date,n=12){
  const raw={date,stadium_number:20,race_number:n,day_number:1,racers:{},
    preview:{racers:{},wind_speed:3,wind_direction_number:4},result:{racers:{},technique_number:1}}
  for(let i=1;i<=6;i++){
    raw.racers[i]={number:4500+i,average_start_timing:.16,flying_count:0}
    raw.preview.racers[i]={start_timing:i/50,course_number:i}
    raw.result.racers[i]={start_timing:.1+i/100,course_number:i,place_number:i}
  }
  return {raw}
}
const train='2026-12-12',testDay='2026-12-13'
test('holdout results never affect estimates or subsequent model state',()=>{
  const m=slitModel(), a=row(train), b=row(testDay)
  m.day(train,[a],false)
  const before=structuredClone(m.predict(b.raw))
  b.raw.result.technique_number=3
  b.raw.result.racers[1].start_timing=.8
  b.raw.result.racers[1].course_number=5
  m.day(testDay,[b],true,v18profiles([a.raw]))
  assert.deepEqual(m.predict(b.raw),before)
  assert.deepEqual(m.report().sample.now,before.times)
  assert.throws(()=>m.day('2026-12-14',[],false))
  assert.throws(()=>m.day(train,[],true))
})
test('missing ST and technique, duplicate races, zero ST and fastest ties',()=>{
  const m=slitModel(), a=row(train), b=row(testDay), c=row(testDay,11)
  delete b.raw.result.racers[2].start_timing
  delete b.raw.result.technique_number
  for(const r of Object.values(c.raw.result.racers))r.start_timing=0
  m.day(train,[a],false)
  m.day(testDay,[b,b,c],true,v18profiles([]))
  const {scores,coverage,skipped}=m.report()
  assert.equal(skipped,1)
  assert.deepEqual(coverage['本番ST'],{n:18,got:17})
  assert.equal(scores.length,25)
  for(const s of scores[20]){
    assert.equal(s.MAE.n,11)
    assert.deepEqual(s['最速'],{n:1,total:1})
    assert.equal(s['決まり手'].n,1)
  }
})
test('day batches with repeated players stay stable and retain pairwise gaps',()=>{
  const m=slitModel()
  for(let d=10;d<=22;d++){
    const date='2026-10-'+d
    m.day(date,Array.from({length:144},(_,j)=>{
      const r=row(date,j%12+1)
      r.raw.stadium_number=1+Math.floor(j/12)
      return r
    }),false)
  }
  const p=m.predict(row(testDay).raw)
  assert.ok(p.times.every(t=>t>.05&&t<.25))
  assert.equal(p.f[0][1],-p.f[1][0])
  assert.equal(p.boats[0].h.n,13*144)
})
test('case is held out even with subsequent dates',async()=>{
  const dates=[train,testDay,'2026-12-14','2026-12-15','2026-12-16']
  const report=await slitRun(dates.reverse(),d=>[row(d)],()=>{})
  assert.match(report,/検証開始 2026-12-13/)
  assert.match(report,/学習 1R/)
  assert.match(report,/着順 .*1-2-3/)
})
