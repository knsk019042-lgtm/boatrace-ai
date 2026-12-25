// Exploratory coverage audit only; no ability ratings, effect estimates or prediction.
const fs=require('node:fs');
const valid=r=>r.settled&&!r.incident&&['present-candidate','absent-display-candidate'].includes(r.candidate)&&typeof r.date==='string'&&Number.isFinite(Date.parse(r.date))&&Number.isInteger(r.venue)&&Number.isInteger(r.race)&&[1200,1800].includes(r.distance)&&Number.isFinite(r.wind)&&Number.isFinite(r.wave)&&r.windDirection!=null&&Array.isArray(r.boats)&&r.boats.length===6&&new Set(r.boats.map(b=>b.id)).size===6&&new Set(r.boats.map(b=>b.course)).size===6&&r.boats.every(b=>Number.isInteger(b.id)&&Number.isInteger(b.course)&&b.course>=1&&b.course<=6&&Number.isInteger(b.st)&&b.st>=0&&b.st<=100);
const key=r=>[r.date,r.venue,r.race].join('/');
function audit(rows){
 const seen=new Set(),groups=new Map(),diagnostics={eligibleRaces:0,excludedRaces:0,duplicateRaces:0};
 for(const r of rows){
  if(seen.has(key(r))){diagnostics.duplicateRaces++;continue}
  seen.add(key(r));
  if(!valid(r)){diagnostics.excludedRaces++;continue}
  diagnostics.eligibleRaces++;
  for(const b of r.boats){
   const k=[b.id,r.venue,b.course,r.distance,r.date.slice(5,7),r.windDirection].join('/');
   if(!groups.has(k))groups.set(k,{id:b.id,present:[],absent:[]});
   const side=r.candidate==='present-candidate'?'present':'absent';
   groups.get(k)[side].push({key:key(r),date:r.date,wind:r.wind,wave:r.wave});
  }
 }
 function compare(tolerance){
  const racers=new Map();let strata=0;
  for(const g of groups.values()){
   const a=new Map(),b=new Map();
   for(const p of g.present)for(const q of g.absent){
    if(Math.abs(p.wind-q.wind)>tolerance||Math.abs(p.wave-q.wave)>tolerance)continue;
    a.set(p.key,p);b.set(q.key,q);
   }
   if(!a.size)continue;
   strata++;
   if(!racers.has(g.id))racers.set(g.id,{present:new Map(),absent:new Map()});
   const t=racers.get(g.id);
   for(const [k,v] of a)t.present.set(k,v);
   for(const [k,v] of b)t.absent.set(k,v);
  }
  const totals={strata,racers:racers.size,presentStarts:0,absentStarts:0,adequateRacers:0};
  for(const g of racers.values()){
   totals.presentStarts+=g.present.size;totals.absentStarts+=g.absent.size;
   if(['present','absent'].every(s=>g[s].size>=30&&new Set([...g[s].values()].map(x=>x.date)).size>=10))totals.adequateRacers++;
  }
  return totals;
 }
 return {diagnostics,exact:compare(0),near:compare(1),nearDefinition:'same racer, venue, actual course, distance, month, wind direction; wind difference <=1 m/s and wave difference <=1 cm',warning:'Near includes exact. Unique starts with any counterpart, not independent matched pairs; unreviewed candidate labels; descriptive coverage only.'};
}
if(require.main===module){
 const assert=require('node:assert/strict');
 const r={date:'2025-12-26',venue:24,race:1,settled:true,incident:false,distance:1800,wind:5,wave:4,windDirection:'11',candidate:'present-candidate',boats:Array.from({length:6},(_,i)=>({id:1000+i,course:i+1,st:15}))};
 const q={...r,date:'2025-12-27',wind:4,wave:3,candidate:'absent-display-candidate'};
 const a=audit([r,q]);assert.equal(a.exact.racers,0);assert.equal(a.near.racers,6);assert.equal(a.near.adequateRacers,0);
 assert.equal(audit([r,{...q,wind:3}]).near.racers,0);assert.equal(audit([r,r,q]).diagnostics.duplicateRaces,1);
 assert.equal(audit([r,{...q,candidate:'unknown'}]).near.racers,0);
 assert.equal(audit([r,{...q,wind:5,wave:4}]).exact.racers,6);
 console.log(JSON.stringify(process.argv[2]?audit(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))):a,null,2));
}
module.exports={audit};
