const test=require('node:test');
const assert=require('node:assert/strict');
const {windowDays,chooseTarget,assessDay,improves}=require('../lib/cloud-daily-retry.cjs');
const day='2026-12-12';
const race=(n,result)=>({date:day,stadium_number:2,race_number:n,result});
const archive=(...rs)=>({programs:{stadiums:{2:{races:rs}}}});
const settled={racers:{1:{place_number:1},2:{place_number:2},3:{place_number:3}}};
test('retry window includes precisely seven previous days',()=>{
 assert.deepEqual(windowDays('2026-12-13').sort(),['2026-12-06','2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12']);
});
test('retry targets only missing or incomplete days',()=>{
 const missing={day,state:'missing'},partial={day,state:'incomplete'};
 assert.equal(chooseTarget([{state:'unverified'},partial,missing]),missing);
 assert.equal(chooseTarget([{state:'unchecked'},partial]),partial);
 assert.equal(chooseTarget([{state:'complete'},{state:'unverified'}]),null);
});
test('empty listing and verified complete archive are distinct',async()=>{
 assert.equal((await assessDay(day,[],async()=>{throw Error('unexpected read')})).state,'missing');
 const x=await assessDay(day,[{name:'a'}],async()=>archive(race(1,settled),race(2,{remarks:'中止'})));
 assert.deepEqual(x,{day,state:'complete',files:1,races:2,withResult:2});
});
test('partial archive and failed read are distinct',async()=>{
 const files=[{name:'a'}],read=async()=>archive(race(1,settled),race(2,{}));
 assert.deepEqual(await assessDay(day,files,read),{day,state:'incomplete',files:1,races:2,withResult:1});
 assert.equal((await assessDay(day,files,async()=>{throw Error('read failure')})).state,'unverified');
 assert.equal((await assessDay(day,[...files,{name:'b'},{name:'c'}],read)).state,'unverified');
});
test('retry cannot select a replacement with fewer published races or no result improvement',()=>{
 const target={state:'incomplete',races:10,withResult:8};
 assert.equal(improves(target,{races:10,withResult:9}),true);
 assert.equal(improves(target,{races:9,withResult:9}),false);
 assert.equal(improves(target,{races:11,withResult:8}),false);
});
test('configured retry preserves existing archive schedules',()=>{
 const cfg=require('../vercel.json');
 assert.deepEqual(cfg.crons,[{path:'/api/daily-odds-check',schedule:'0 1 * * *'},{path:'/api/cloud-daily',schedule:'0 21 * * *'},{path:'/api/cloud-daily',schedule:'0 3 * * *'}]);
 assert.equal(cfg.schedules['research-daily-retry-pilot'].schedule,'0 16 * * *');
 assert.equal(cfg.schedules['research-daily-retry-pilot'].timezone,'Asia/Tokyo');
});
