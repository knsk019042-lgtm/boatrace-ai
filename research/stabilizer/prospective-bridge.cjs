// Research-only, bounded acquisition bridge. No schedule, cloud DB write, or production model.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {merge}=require('../../scripts/stabilizer-join.cjs');
const {pilot,url}=require('../../scripts/stabilizer-label-pilot.cjs');
const {intake}=require('./prospective-intake.cjs');
const {parsePreview,verifiedPreview}=require('./preview-evidence.cjs');
const key=r=>[r.date,r.venue,r.race].join('/');
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
function validateList(day,list){
 if(!validDate(day)||!Array.isArray(list)||list.length<1||list.length>12)throw Error('one date and 1-12 explicit race identities required');
 for(const r of list){if(r.date!==day)throw Error('mixed race date');url(r,'raceresult');}
 if(new Set(list.map(key)).size!==list.length)throw Error('duplicate race');
}
async function fetchDay(day,fetcher=fetch){
 if(!validDate(day))throw Error('invalid date');
 const failures=[];
 for(const root of ['api','api-archive','api-mirror']){
  const u='https://boatraceopenapi.github.io/'+root+'/v1/'+day.slice(0,4)+'/'+day.replaceAll('-','')+'.json';
  try{
   const res=await fetcher(u,{redirect:'error',signal:AbortSignal.timeout(12000)});
   if(!res.ok||res.url!==u)throw Error('unexpected HTTP status or URL');
   const raw=await res.text();
   if(raw.length>15000000)throw Error('size limit');
   const archive=JSON.parse(raw);
   const races=Object.values(archive.programs?.stadiums||{}).flatMap(v=>Object.values(v.races||{}));
   if(!races.length||races.some(r=>r.date!==day))throw Error('empty or wrong date archive');
   return {archive,source:u,failures};
  }catch(e){failures.push({root,reason:String(e?.cause?.code||e?.message||e?.name||'Error').slice(0,120)});}
 }
 throw Error('daily archive unavailable: '+JSON.stringify(failures));
}
async function acquire(day,list,{fetchDayFn=fetchDay,pilotFn=pilot}={}){
 validateList(day,list);
 const daily=await fetchDayFn(day);
 const {rows,diagnostics}=merge([daily.archive],[]);
 const present=new Map(rows.map(r=>[key(r),r]));
 // Do not request official pages for results absent from the settled archive.
 const selected=list.filter(r=>present.has(key(r)));
 const evidence=selected.length?await pilotFn(selected,{previewParser:parsePreview}):{kind:'stabilizer-candidate-pilot-v1',rows:[]};
 assert.equal(evidence.rows.length,selected.length);
 assert.deepEqual(evidence.rows.map(key),selected.map(key));
 return {...daily,rows,diagnostics,evidence,requested:list,unavailable:list.filter(r=>!present.has(key(r)))};
}
async function collect(day,list,deps){
 // Only completed JST dates, never the reserved 2026 cohort.
 const todayJST=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 if(!validDate(day)||day<'2027-01-01'||day>=todayJST)throw Error('completed 2027-or-later JST date required');
 const x=await acquire(day,list,deps);
 return {...intake(day,x.archive,x.evidence),acquisition:{archiveSource:x.source,archiveFailures:x.failures,requested:x.requested,unavailable:x.unavailable,noticeEvidence:x.evidence.rows}};
}
async function smoke(){
 const day='2025-04-13',list=[{date:day,venue:22,race:1}];
 const x=await acquire(day,list);
 const a=x.rows.find(r=>key(r)===key(list[0])),e=x.evidence.rows[0];
 assert.ok(a&&a.boats.length===6);
 assert.equal(x.unavailable.length,0);
 assert.equal(e.status,'present-candidate');
 assert.equal(e.result.distance,a.distance);assert.equal(e.preview.distance,a.distance);
 assert.equal(e.result.evidence,'安定板使用');assert.equal(e.preview.evidence,'安定板使用');
 const old=JSON.parse(fs.readFileSync(__dirname+'/snapshots/2026-12-26/stabilizer-nonwinter-controls/cumulative-targeted.json','utf8')).find(r=>key(r)===key(list[0]));
 assert.ok(old);
 const fields=r=>({distance:r.distance,wind:r.wind,wave:r.wave,windDirection:r.windDirection,boats:r.boats.map(b=>[b.id,b.course,b.st,b.exhibitionCourse,b.exhibitionST])});
 assert.deepEqual(fields(a),fields(old));
 const raw=x.archive.programs.stadiums[22].races[1];
 const previewIdentity=verifiedPreview(a,raw,e.preview);
 assert.equal(previewIdentity,true,'official preview identity/ST/course must match all six boats');
 assert.throws(()=>intake(day,x.archive,x.evidence),/prospective cohort/);
 // No prospective output from historical smoke test.
 return {kind:'historical-connection-smoke',date:day,venue:22,race:1,dailyArchive:x.source,archiveFailures:x.failures,archiveRaces:x.diagnostics.total,officialNoticePages:2,notice:e.status,archiveSnapshotFieldsMatch:true,previewIdentityVerified:previewIdentity,prospectiveHistoricalDateRejected:true,warning:'One historical race tested. Not a 2027 observation, not an independent verification of all ST fields, no automatic schedule.'};
}
module.exports={fetchDay,acquire,collect,smoke};
if(require.main===module){
 const args=process.argv.slice(2);
 (async()=>{
  let report,out;
  if(args[0]==='--historical-smoke'&&args.length===2){report=await smoke();out=args[1];}
  else if(args.length===3){report=await collect(args[0],JSON.parse(fs.readFileSync(args[1],'utf8')));out=args[2];}
  else throw Error('Usage: node research/stabilizer/prospective-bridge.cjs --historical-smoke report.json OR DATE race-list.json output.json');
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  if(report.kind==='historical-connection-smoke')console.log('Historical connection smoke',JSON.stringify(report));
  else console.log('Prospective intake counts',JSON.stringify(report.counts));
 })().catch(e=>{console.error(e.message);process.exitCode=1;});
}
