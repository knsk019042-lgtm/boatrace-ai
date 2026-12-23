const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createModel}=require('../lib/free-compact-model.cjs');
const root=path.join(__dirname,'..');
const h=fs.readFileSync(path.join(root,'index.html'),'utf8').split('\n'),m=fs.readFileSync(path.join(root,'lib/free-compact-model.cjs'),'utf8');
test('automatic prediction functions copied verbatim',()=>{
 for(const name of ["v15refundNotice","order","v9courses","feature","probabilities","windName","v9collect","v9motorStats","v9extra","v9adjust","collectRecent","v10recent","v10form","v10formVector","v10select","v7train","v18mean","v18band","v18stats","v18profiles","v18adjust","v18validate","v18vector","v19weather","v19records","v19profile","v19summ","v19bin","v19context","v19validate","v19vector","v58rows"]){
 const i=h.findIndex(l=>l.startsWith('function '+name+'('));assert.ok(i>=0,name);const end=h[i].endsWith('}')?i:h.findIndex((l,j)=>j>i&&l==='}');assert.ok(m.includes(h.slice(i,end+1).join('\n')),name);
 }
});
const day='2026-12-22',close=Date.parse(day+'T12:00:00+09:00');
function race(date,n,settled){
 const r={date,stadium_number:Math.floor(n/12)+1,race_number:n%12+1,closed_at:date+' 12:00:00',racers:{},preview:{racers:{},wind_speed:2,wind_direction_number:4,wave_height:2},result:{racers:{}}};
 for(let i=1;i<=6;i++){r.racers[i]={name:'synthetic '+i,number:4000+i,national_win_rate:7-i/2,local_win_rate:7-i/2,average_start_timing:.15,motor_number:i,motor_top_2_percent:33,flying_count:0};r.preview.racers[i]={course_number:i,exhibition_time:6.7+i/100,start_timing:.12+i/100,tilt_adjustment:0};if(settled)r.result.racers[i]={number:4000+i,place_number:i,course_number:i,start_timing:.13+i/100};}return r;
}
const hist=[];for(let d=15;d<=21;d++)for(let n=0;n<12;n++)hist.push(race('2026-12-'+d,n,true));
test('fit only prior dates; produce normalized probability and prospective audit',()=>{
 const a=createModel(day,hist),b=createModel(day,[...hist,race(day,0,true)]);assert.equal(a.metadata.trainingRaces,84);assert.deepEqual(a.metadata,b.metadata);
 const r=race(day,0,false),x=a.forecast(r,close-60000);assert.ok(x);assert.equal(x.q.comb.length,120);assert.ok(Math.abs(x.q.comb.reduce((s,v)=>s+v.p,0)-1)<1e-8);assert.deepEqual(x,b.forecast(r,close-60000));assert.equal(a.forecast(r,close),null);assert.equal(a.forecast(race(day,0,true),close-60000),null);
});
test('reject missing day and duplicate history',()=>{assert.throws(()=>createModel(day,hist.slice(12)),/missing prior day/);assert.throws(()=>createModel(day,[...hist,hist[0]]),/duplicate/);});

test('frozen ST research measures spread and relative error independently of picks',()=>{
 const {evaluate}=require('../lib/free-slit-observation.cjs');
 const model=createModel(day,hist),r=race(day,0,false),x=model.forecast(r,close-60000),a=x.dailyCompactAudit;
 assert.equal(a.stResearch.boats.length,6);
 assert.deepEqual(a.stResearch.boats.map(b=>b.predicted),x.slit.slice().sort((a,b)=>a.lane-b.lane).map(b=>b.st));
 const result=race(day,0,true);result.result.payouts={trifecta:[{combination:'1-2-3',amount:1200}]};
 result.result.racers[6].start_timing=.35;
 const e=evaluate(a,result);assert.equal(e.status,'matched');assert.equal(e.actualSpread,.21);assert.equal(e.spreadClass,'narrow-wide');assert.equal(e.pairs.length,5);
 assert.equal(evaluate({...a,stResearch:undefined},result).status,'missing-prediction');
 result.result.racers[6].course_number=5;result.result.racers[5].course_number=6;
 assert.equal(evaluate(a,result).status,'course-changed');
 result.result.racers[6].number=9999;assert.equal(evaluate(a,result).status,'identity-mismatch');
});
