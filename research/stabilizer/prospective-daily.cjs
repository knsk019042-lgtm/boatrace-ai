// Research-only daily orchestration. No scheduler or production writes.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {fetchDay}=require('./prospective-bridge.cjs');
const {select}=require('./prospective-selector.cjs');
const {intake}=require('./prospective-intake.cjs');
const {pack,save}=require('./prospective-bundle.cjs');
const {pilot}=require('../../scripts/stabilizer-label-pilot.cjs');
const {parsePreview}=require('./preview-evidence.cjs');
const key=r=>[r.date,r.venue,r.race].join('/');
const policy='stabilizer-prospective-pilot-v1';
function checkDay(day,today){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||day<'2027-01-01'||day>=today)throw Error('completed 2027-or-later JST date required');
}
async function run(day,root,{fetchDayFn=fetchDay,pilotFn=pilot,today=new Date(Date.now()+9*3600000).toISOString().slice(0,10)}={}){
 checkDay(day,today);
 const target=path.join(root,policy,day.slice(0,4),day.slice(5,7),day+'.json');
 if(fs.existsSync(target)){
  const b=JSON.parse(fs.readFileSync(target,'utf8'));
  if(b.payload?.day!==day||b.payload?.policy!==policy||b.payload?.kind!=='stabilizer-prospective-bundle-v1'||b.sha256!==crypto.createHash('sha256').update(JSON.stringify(b.payload)).digest('hex'))throw Error('existing bundle failed verification');
  return {state:'already-saved',file:target,sha256:b.sha256};
 }
 const daily=await fetchDayFn(day),selection=select(day,daily.archive);
 const selected=selection.selected;
 const evidence=selected.length?await pilotFn(selected,{previewParser:parsePreview}):{kind:'stabilizer-candidate-pilot-v1',rows:[]};
 if(!Array.isArray(evidence?.rows)||evidence.rows.map(key).join('|')!==selected.map(key).join('|'))throw Error('official evidence does not match selection');
 const report={...intake(day,daily.archive,evidence),acquisition:{archiveSource:daily.source,archiveFailures:daily.failures,requested:selected,unavailable:[],noticeEvidence:evidence.rows}};
 const b=pack(selection,report),out=save(root,b);
 const obs=b.payload.observations;
 return {...out,archiveRaces:selection.archiveRaceCount,eligibleRaces:selection.eligibleRaceCount,selected:selected.length,present:obs.filter(r=>r.candidate==='present-candidate').length,absentDisplay:obs.filter(r=>r.candidate==='absent-display-candidate').length,unknown:obs.filter(r=>r.candidate==='unknown').length,previewVerified:obs.filter(r=>r.previewIdentityVerified).length};
}
async function selfTest(){
 const os=require('node:os'),day='2027-01-02',today='2027-01-03',root=fs.mkdtempSync(path.join(os.tmpdir(),'stabilizer-daily-'));
 const racers={},result={},preview={};
 for(let i=1;i<=6;i++){racers[i]={number:4000+i};result[i]={number:4000+i,entry_number:i,course_number:i,place_number:i,start_timing:.15};preview[i]={entry_number:i,course_number:i,start_timing:.12};}
 const races={};for(let n=1;n<=3;n++)races[n]={date:day,stadium_number:17,race_number:n,distance:n===3?1200:1800,racers,result:{racers:result,wind_speed:4,wave_height:4,wind_direction_number:1},preview:{racers:preview}};
 const archive={programs:{stadiums:{17:{races}}}};
 const {official}=require('../../scripts/stabilizer-join.cjs');
 let fetches=0,requests=0;
 const deps={today,fetchDayFn:async()=>{fetches++;return {archive,source:'synthetic',failures:[]};},pilotFn:async list=>{requests+=list.length;return {rows:list.map(r=>{
  if(r.race===2)return {...r,status:'unknown'};
  const x={...r,status:'present-candidate',observedAt:day+'T10:00:00Z'};
  for(const [k,t] of [['result','raceresult'],['preview','beforeinfo']])x[k]={url:official(day,r.venue,r.race,t),status:x.status,distance:1800,evidence:'安定板使用'};
  x.preview.fields={kind:'official-preview-fields-v1',sha256:'a'.repeat(64),boats:Array.from({length:6},(_,i)=>({lane:i+1,id:4001+i,course:i+1,st:12}))};return x;
 })};}};
 try{
  const a=await run(day,root,deps);
  assert.equal(a.state,'created');assert.equal(a.archiveRaces,3);assert.equal(a.selected,2);assert.equal(a.present,1);assert.equal(a.unknown,1);assert.equal(a.previewVerified,1);
  assert.equal((await run(day,root,deps)).state,'already-saved');assert.equal(fetches,1);assert.equal(requests,2);
  await assert.rejects(()=>run('2026-12-26',root,deps));await assert.rejects(()=>run(today,root,deps));
  const bad=JSON.parse(fs.readFileSync(a.file,'utf8'));bad.sha256='0'.repeat(64);fs.writeFileSync(a.file,JSON.stringify(bad));await assert.rejects(()=>run(day,root,deps),/verification/);assert.equal(fetches,1);
  const zeroRoot=path.join(root,'zero'),zero=structuredClone(archive);for(const r of Object.values(zero.programs.stadiums[17].races))r.distance=1200;
  const z=await run(day,zeroRoot,{today,fetchDayFn:async()=>({archive:zero,source:'synthetic',failures:[]}),pilotFn:async()=>{throw Error('zero sample must not request official pages');}});
  assert.equal(z.selected,0);
  console.log('Daily pipeline self-test: select, one retrieval, unknown retention, immutable save, skip duplicate before network, invalid dates, corrupt bundle, zero sample passed; synthetic only');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
}
module.exports={run,selfTest};
if(require.main===module){const args=process.argv.slice(2);(async()=>{
 if(args[0]==='--self-test'&&args.length===1)return selfTest();
 if(args.length!==2)throw Error('Usage: node research/stabilizer/prospective-daily.cjs DATE OUTPUT_ROOT');
 console.log(JSON.stringify(await run(args[0],args[1])));
})().catch(e=>{console.error(e.message);process.exitCode=1});}
