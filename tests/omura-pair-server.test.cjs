const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const S=require('../lib/omura-pair-server.cjs');
const F=require('../lib/st-ac-frozen.cjs');
const day='2026-12-15',now=Date.parse(day+'T19:55:00+09:00');
function fixture(){
 const r={date:day,stadium_number:24,race_number:12,closed_at:day+'T20:00:00',racers:{},preview:{racers:{},wind_speed:2,wave_height:1},result:{}},comments=[];
 for(let i=1;i<=6;i++){
  r.racers[i]={number:1200+i,name:'選手'+i,motor_number:i,average_start_timing:.15,national_win_rate:6,local_win_rate:5,motor_top_2_percent:35,flying_count:0};
  r.preview.racers[i]={course_number:i,exhibition_time:6.8,start_timing:.12,tilt_adjustment:0};
  comments.push({date:day,venue:24,player:String(1200+i),motor:i,name:'選手'+i,score:i===1?7:4});
 }
 return {r,comments};
}
test('server prospective observation refuses invalid dates, stale inputs, missing ratings and late races',()=>{
 const {r,comments}=fixture(),make=(race=r,t=now,c=comments,o=now-1000,s=now-2000)=>S.makeRow(race,day,t,c,o,s);
 const x=make();assert.ok(x);assert.ok(S.valid(x));assert.ok(x.b[0]>x.a[0]);
 assert.match(S.fileName(x),/^research-omura-pair-server-v1-[a-f0-9]{64}-2026-12-15-12\.json\.gz$/);
 assert.equal(make(r,Date.parse(day+'T19:52:00+09:00')),null);
 assert.equal(make(r,Date.parse(day+'T20:00:00+09:00')),null);
 assert.equal(make({...r,stadium_number:23}),null);
 assert.equal(make(r,now,comments.slice(0,5)),null);
 assert.equal(make(r,now,comments,now-121000),null);
 assert.equal(make(r,now,comments,now+1000),null);
 assert.equal(make(r,now,comments.map((c,i)=>i===0?{...c,motor:999}:c)),null);
 assert.equal(S.valid({...x,b:x.a}),false);
 assert.equal(S.valid({...x,protocol:'a'.repeat(64)}),false);
});
test('server outcome requires full normal result, matching identity and payout',()=>{
 const {r,comments}=fixture(),x=S.makeRow(r,day,now,comments,now-1000,now-2000);
 assert.ok(x);const t=Date.parse(day+'T20:30:00+09:00');
 const result={racers:{},payouts:{trifecta:[{combination:'1-2-3',amount:1000}]}};
 for(let i=1;i<=6;i++)result.racers[i]={place_number:i};
 const rr={...r,result},o=S.outcome(x,rr,t);
 assert.ok(o);assert.equal(o.winner,1);assert.equal(o.predictionHash,crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex'));
 assert.equal(S.outcome(x,rr,now),null);
 assert.equal(S.outcome(x,{...rr,race_number:11},t),null);
 assert.equal(S.outcome(x,{...rr,result:{...result,remarks:'欠場'}},t),null);
 assert.equal(S.outcome(x,{...rr,result:{...result,payouts:{trifecta:[{combination:'2-1-3',amount:1000}]}}},t),null);
 assert.equal(S.outcome(x,{...rr,racers:{...r.racers,1:{...r.racers[1],motor_number:99}}},t),null);
});
test('scheduled server collector and separate read-only study screen are registered',()=>{
 const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..'),config=JSON.parse(fs.readFileSync(path.join(root,'vercel.json'),'utf8')),source=fs.readFileSync(path.join(root,'omura-comment-history.js'),'utf8');
 assert.equal(config.schedules['omura-comment-archive'].schedule,'0,15,30,45 7-23 * * *');
 assert.equal(config.schedules['omura-comment-archive'].function,'api/omura-server-archive');
 assert.equal(config.functions['api/omura-pair-server.ts'],undefined);
 assert.equal(fs.existsSync(path.join(root,'api','omura-pair-server.ts')),false);
 const handler=fs.readFileSync(path.join(root,'api','omura-server-archive.ts'),'utf8');
 assert.match(handler,/archive\.collect\(\)/);assert.match(handler,/study\.collect\(\)/);
 assert.equal(config.schedules['omura-comment-archive'].timezone,'Asia/Tokyo');
 assert.match(source,/id='omhServerPairResearch'/);
 assert.match(source,/omuraServerResultValid\(x,z,hash\)/);
 assert.match(source,/x\.protocol===selected/);
});
