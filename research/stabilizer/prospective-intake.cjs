// Offline prospective observation intake; no network, database writes, or prediction changes.
// Start 2027-01-01 so the 2026 independent evaluation data stays untouched.
const {merge,official}=require('../../scripts/stabilizer-join.cjs');
const {verifiedPreview}=require('./preview-evidence.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const key=r=>[r.date,r.venue,r.race].join('/');
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const labels=['present-candidate','absent-display-candidate'];
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
function intake(day,archive,evidence){
  if(!validDate(day)||day<'2027-01-01')throw Error('prospective cohort starts 2027-01-01');
  if(!archive?.programs?.stadiums||!Array.isArray(evidence?.rows))throw Error('invalid input');
  const raw=new Map();
  for(const [v,stadium] of Object.entries(archive.programs.stadiums))for(const [n,r] of Object.entries(stadium.races||{})){
    if(r.date!==day||r.stadium_number!==Number(v)||r.race_number!==Number(n))throw Error('mixed date or invalid key');
    const k=key({date:day,venue:Number(v),race:Number(n)});if(raw.has(k))throw Error('duplicate race');raw.set(k,r);
  }
  if(!raw.size)throw Error('empty day is not a completed collection');
  const em=new Map();
  for(const e of evidence.rows){
    const k=key(e);if(e.date!==day||!raw.has(k)||em.has(k))throw Error('unmatched or duplicate evidence');
    em.set(k,e);
  }
  const {rows,diagnostics}=merge([archive],[]);
  const merged=new Map(rows.map(r=>[key(r),r]));
  const observations=[],ledger=[];
  for(const [k,r] of raw){
    const row=merged.get(k),e=em.get(k);
    if(!row){ledger.push({key:k,status:'result-ineligible-or-unavailable',plateEvidenceStatus:e?.status??'not-collected'});continue;}
    const sourceOK=labels.includes(e?.status)&&e.result?.url===official(day,row.venue,row.race,'raceresult')&&e.preview?.url===official(day,row.venue,row.race,'beforeinfo')&&e.result?.status===e.status&&e.preview?.status===e.status&&e.result?.distance===row.distance&&e.preview?.distance===row.distance&&typeof e.observedAt==='string'&&Number.isFinite(Date.parse(e.observedAt))&&e.result?.evidence===(e.status==='present-candidate'?'安定板使用':'')&&e.preview?.evidence===(e.status==='present-candidate'?'安定板使用':'');
    const candidate=sourceOK?e.status:'unknown';
    const previewIdentity=sourceOK&&verifiedPreview(row,r,e.preview);
    // Missing or unverified preview identity is never treated as zero ST or an observed course.
    const boats=row.boats.map(b=>({...b,exhibitionST:previewIdentity?b.exhibitionST:null,exhibitionCourse:previewIdentity?b.exhibitionCourse:null}));
    const eligible=labels.includes(candidate)&&!row.incident&&[1200,1800].includes(row.distance)&&row.wind!==null&&row.wave!==null&&row.windDirection!==null&&row.winningCourse!==null;
    observations.push({...row,boats,candidate,evidence:sourceOK?e:null,reviewRequired:true,previewIdentityVerified:previewIdentity,eligibleForComparison:eligible});
    ledger.push({key:k,status:eligible?'candidate-complete':'incomplete-or-unknown',plateEvidenceStatus:candidate,sourceReportedStatus:e?.status??'not-collected'});
  }
  assert.equal(ledger.length,raw.size);
  const counts={};for(const r of ledger)counts[r.status]=(counts[r.status]||0)+1;
  return {kind:'stabilizer-prospective-v1',day,inputHashes:{archive:hash(archive),evidence:hash(evidence)},diagnostics,counts,ledger,observations,warning:'Source candidates only. No-display is not confirmed non-use. Archive is not independent official numeric verification. Missing/incident races remain in ledger; excluded from comparison. No model or prediction use.'};
}
function selfTest(){
 const date='2027-01-02';
 const racers=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{number:4000+i,rank_number:1}]));
 const result=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{number:4000+i,entry_number:i+1,course_number:i+1,place_number:i+1,start_timing:.15}]));
 const preview=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{entry_number:i+1,course_number:i+1,start_timing:.12}]));
 const race={date,stadium_number:17,race_number:1,distance:1800,racers,result:{racers:result,wind_speed:4,wave_height:4,wind_direction_number:1},preview:{racers:preview}};
 const archive={programs:{stadiums:{17:{races:{1:race}}}}};
 const x={date,venue:17,race:1,status:'present-candidate',observedAt:date+'T10:00:00Z'};
 for(const [k,t] of [['result','raceresult'],['preview','beforeinfo']])x[k]={url:official(date,17,1,t),status:x.status,distance:1800,evidence:'安定板使用'};
 x.preview.fields={kind:'official-preview-fields-v1',sha256:'a'.repeat(64),boats:Array.from({length:6},(_,i)=>({lane:i+1,id:4000+i,course:i+1,st:12}))};
 const good=intake(date,archive,{rows:[x]});
 assert.equal(good.counts['candidate-complete'],1);assert.equal(good.observations[0].boats[0].exhibitionST,12);
 assert.equal(intake(date,archive,{rows:[]}).observations[0].candidate,'unknown');
 const bad=structuredClone(x);bad.preview.distance=1200;
 assert.equal(intake(date,archive,{rows:[bad]}).observations[0].candidate,'unknown');
 const a=structuredClone(archive);a.programs.stadiums[17].races[1].preview.racers[1].number=9999;
 assert.equal(intake(date,a,{rows:[x]}).observations[0].boats[0].exhibitionST,null);
 const cancelled=structuredClone(archive);cancelled.programs.stadiums[17].races[1].result.remarks='中止';
 assert.equal(intake(date,cancelled,{rows:[x]}).counts['result-ineligible-or-unavailable'],1);
 assert.throws(()=>intake(date,archive,{rows:[x,x]}));
 assert.throws(()=>intake('2026-12-26',archive,{rows:[]}));
 assert.throws(()=>intake('2027-01-03',archive,{rows:[]}));
 const noFields=structuredClone(x);delete noFields.preview.fields;
 assert.equal(intake(date,archive,{rows:[noFields]}).observations[0].boats[0].exhibitionST,null);
 const wrong=structuredClone(x);wrong.preview.fields.boats[0].st=13;
 assert.equal(intake(date,archive,{rows:[wrong]}).observations[0].boats[0].exhibitionST,null);
 const wrongId=structuredClone(x);wrongId.preview.fields.boats[0].id=9999;
 assert.equal(intake(date,archive,{rows:[wrongId]}).observations[0].previewIdentityVerified,false);
 const wrongCourse=structuredClone(x);wrongCourse.preview.fields.boats[0].course=2;
 assert.equal(intake(date,archive,{rows:[wrongCourse]}).observations[0].previewIdentityVerified,false);
 console.log('Prospective intake self-test: 12 scenarios passed; synthetic data only');
}
module.exports={intake,selfTest};
if(require.main===module){
 const args=process.argv.slice(2);
 if(args[0]==='--self-test'){selfTest();}
 else{
  if(args.length!==4)throw Error('Usage: node research/stabilizer/prospective-intake.cjs DATE daily.json evidence.json output.json');
  const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
  fs.writeFileSync(args[3],JSON.stringify(intake(args[0],read(args[1]),read(args[2])),null,2)+'\n',{flag:'wx'});
 }
}