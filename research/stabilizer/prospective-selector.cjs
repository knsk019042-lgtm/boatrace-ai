// Research-only fixed, deterministic sample; no network or model use.
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {merge}=require('../../scripts/stabilizer-join.cjs');
const policy='stabilizer-prospective-pilot-v1';
const key=r=>[r.date,r.venue,r.race].join('/');
function select(day,archive){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error('invalid date');
 const {rows,diagnostics}=merge([archive],[]);
 const raw=Object.values(archive.programs.stadiums).flatMap(s=>Object.values(s.races||{}));
 if(!raw.length||raw.some(r=>r.date!==day))throw Error('empty or mixed day');
 const eligible=rows.filter(r=>r.distance===1800&&!r.incident&&r.settled);
 const scored=eligible.map(r=>({date:r.date,venue:r.venue,race:r.race,hash:crypto.createHash('sha256').update([policy,r.date,r.venue,r.race].join('|')).digest('hex')})).sort((a,b)=>a.hash.localeCompare(b.hash)||a.venue-b.venue||a.race-b.race);
 const selected=scored.slice(0,12).map(({date,venue,race})=>({date,venue,race}));
 const chosen=new Set(selected.map(key)),universe=new Set(eligible.map(key)),valid=new Map(rows.map(r=>[key(r),r]));
 const ledger=raw.map(r=>{const k=key({date:r.date,venue:r.stadium_number,race:r.race_number});return {key:k,state:chosen.has(k)?'selected':universe.has(k)?'eligible-unsampled':!valid.has(k)?'result-ineligible-or-unavailable':valid.get(k).incident?'incident-excluded':'distance-excluded'};}).sort((a,b)=>a.key.localeCompare(b.key));
 assert.equal(new Set(ledger.map(r=>r.key)).size,ledger.length);
 return {policy,day,archiveRaceCount:raw.length,eligibleRaceCount:eligible.length,selected,ledger,diagnostics,warning:'Conditional sample from archive; not official nationwide census. No replacement of unknown official labels.'};
}
function selfTest(){
 const day='2027-01-02',stadiums={};
 for(const venue of [1,2,3]){
  const races={};for(let race=1;race<=6;race++){
   const racers={},results={};for(let i=1;i<=6;i++){racers[i]={number:4000+i};results[i]={number:4000+i,entry_number:i,course_number:i,place_number:i,start_timing:.15};}
   races[race]={date:day,stadium_number:venue,race_number:race,distance:1800,racers,result:{racers:results}};
  }stadiums[venue]={races};
 }
 const a={programs:{stadiums}},x=select(day,a);assert.equal(x.selected.length,12);assert.equal(x.eligibleRaceCount,18);assert.equal(x.ledger.filter(r=>r.state==='eligible-unsampled').length,6);
 const b=structuredClone(a);for(const v of Object.values(b.programs.stadiums))for(const r of Object.values(v.races))for(const p of Object.values(r.result.racers))p.start_timing=.23;
 assert.deepEqual(select(day,b).selected,x.selected);
 const c=structuredClone(a);c.programs.stadiums=Object.fromEntries(Object.entries(c.programs.stadiums).reverse());assert.deepEqual(select(day,c).selected,x.selected);
 const d=structuredClone(a);delete d.programs.stadiums[2];delete d.programs.stadiums[3];assert.equal(select(day,d).selected.length,6);
 const e=structuredClone(a);e.programs.stadiums[1].races[1].distance=1200;e.programs.stadiums[1].races[2].result.remarks='中止';assert.equal(select(day,e).eligibleRaceCount,16);
 assert.throws(()=>select('2027-01-03',a));
 console.log('Selector self-test: cap, ledger, timing blindness, input order, small sample, exclusions and date isolation passed');
}
module.exports={select,selfTest};
if(require.main===module&&process.argv[2]==='--self-test')selfTest();
