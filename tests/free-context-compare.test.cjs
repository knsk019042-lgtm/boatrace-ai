const {test}=require('node:test'),assert=require('node:assert/strict');
const {compareContext}=require('../lib/free-context-compare.cjs');
const day='2026-12-22';
function make(date,n){
 const r={date,stadium_number:1,race_number:n+1,closed_at:date+' 12:00:00',day_number:2,racers:{},preview:{racers:{},wind_speed:2,wind_direction_number:4,wave_height:2},result:{racers:{},payouts:{trifecta:[{combination:'1-2-3',amount:1000}]}}};
 for(let i=1;i<=6;i++){r.racers[i]={name:'synthetic '+i,number:4000+i,national_win_rate:7-i/2,local_win_rate:7-i/2,average_start_timing:.15,motor_number:i,motor_top_2_percent:33,flying_count:0};r.preview.racers[i]={course_number:i,exhibition_time:6.7+i/100,start_timing:.12+i/100,tilt_adjustment:0};r.result.racers[i]={number:4000+i,place_number:i,course_number:i,start_timing:.13+i/100};}return r;
}
const fake=async url=>{const d=url.match(/(\d{4})(\d{2})(\d{2})\.json$/),date=d.slice(1).join('-');return {ok:true,json:async()=>({programs:{stadiums:{1:{races:Object.fromEntries(Array.from({length:12},(_,i)=>[i+1,make(date,i)]))}}}})}};
test('30 day comparison preserves base training',async()=>{const r=await compareContext(day,fake);assert.equal(r.metadata7.trainingRaces,84);assert.equal(r.metadata30.trainingRaces,84);assert.equal(r.metadata30.contextDays,30);assert.equal(r.paired,12);assert.equal(r.stCount,72);assert.equal(r.stSame,72);assert.ok(Number.isFinite(r.logLoss30));});
test('missing older day fails closed',async()=>{await assert.rejects(compareContext(day,url=>url.endsWith('20261125.json')?Promise.resolve({ok:false}):fake(url)),/completed source unavailable/);});
