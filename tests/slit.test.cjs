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

test('full refit stays independent of holdout scores and rejects past forecasts',async()=>{
  const dates=[train,testDay], read=d=>[row(d)]
  const baseline=await slitRun(dates,read,()=>{})
  let full
  const report=await slitRun(dates,read,()=>{},m=>{full=m})
  assert.equal(report,baseline+'\n全期間再学習 2R（検証集計とは別の研究用モデル）')
  assert.throws(()=>full.forecast(row(testDay).raw))
  const next=row('2026-12-14').raw
  const forecast=full.forecast(next)
  for(const a of [forecast.win,forecast.technique]){
    assert.ok(a.every(x=>x>=0&&x<=1))
    assert.ok(Math.abs(a.reduce((s,v)=>s+v,0)-1)<1e-9)
  }
  assert.equal(new Set(forecast.top).size,3)
  delete next.result
  assert.deepEqual(slitModel(full.snapshot()).forecast(next),forecast)
  assert.equal(full.snapshot().players.get(4501).n,2)
})

test('changed holdout labels cannot change scenario predictions',async()=>{
  const m=slitModel()
  m.day(train,[row(train)],false)
  const b=row(testDay), expected=m.forecast(b.raw)
  b.raw.result.technique_number=4
  b.raw.result.racers[1].start_timing=.9
  m.day(testDay,[b],true,v18profiles([]))
  const sample=m.report().sample
  assert.deepEqual(sample.scenario,expected.times)
  assert.deepEqual(sample.orders[2],expected.top)
  assert.equal(sample.tech[2],expected.tech)
  assert.throws(()=>m.snapshot())
})

test('120 unique ordered triples sum to one and agree with first place marginals',()=>{
  const m=slitModel()
  m.day(train,[row(train)],false)
  const b=row(testDay)
  b.raw.preview.racers[1].course_number=2
  b.raw.preview.racers[2].course_number=1
  const p=m.forecast(b.raw)
  assert.equal(p.tickets.length,120)
  assert.equal(new Set(p.tickets.map(t=>t.key)).size,120)
  assert.equal(p.top.join('-'),p.tickets[0].key)
  for(const [i,t] of p.tickets.entries()){
    assert.equal(new Set(t.key.split('-')).size,3)
    assert.ok(t.p>0&&t.p<1)
    if(i)assert.ok(t.p<=p.tickets[i-1].p)
  }
  p.win.forEach((v,i)=>{
    const total=p.tickets.filter(t=>t.key.startsWith((i+1)+'-')).reduce((s,t)=>s+t.p,0)
    assert.ok(Math.abs(total-v)<1e-10)
  })
})

test('payouts affect settlement only, missing and mismatched records never count as stakes',()=>{
  const m=slitModel()
  m.day(train,[row(train)],false)
  const b=row(testDay)
  const p=m.forecast(b.raw)
  const races=[0,2,4,9,10,119,0,0].map((rank,n)=>{
    const a=row(testDay,n+1)
    const {key}=p.tickets[rank]
    const ids=key.split('-').map(Number)
    ids.concat([1,2,3,4,5,6].filter(i=>!ids.includes(i))).forEach((i,j)=>{
      a.raw.result.racers[i].place_number=j+1
    })
    if(n!==6)a.raw.result.payouts={trifecta:[{combination:n===7?'wrong':key,amount:500}]}
    assert.deepEqual(m.forecast(a.raw),p)
    return a
  })
  m.day(testDay,races,true,v18profiles([]))
  const g=m.report().groups['全国']
  assert.equal(g.n,8)
  assert.equal(g.paid,6)
  assert.deepEqual(g.hit,{1:3,3:4,5:5,10:6})
  assert.deepEqual(g.yen,{1:500,3:1000,5:1500,10:2000})
  assert.deepEqual(g,m.report().groups['場20'])
  assert.ok(g.loss>0)
})

test('motor rolling window is venue-specific and pair history survives refitting',()=>{
  const m=slitModel()
  const rows=Array.from({length:17},(_,n)=>{
    const b=row(train,n%12+1)
    b.raw.stadium_number=n>=16?3:n>=12?2:1
    b.raw.racers[1].motor_number=42
    return b
  })
  m.day(train,rows,false)
  const next=rows.slice(0,8).map(b=>({raw:{...b.raw,date:testDay}}))
  m.day(testDay,next,false)
  const {motors,pairs}=m.snapshot().scenario.turn
  assert.equal(motors.get('1/42').length,15)
  assert.equal(motors.get('2/42').length,4)
  assert.equal(pairs.get('4501/4502').n,25)
})
