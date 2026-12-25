// Research only: compare the same racer within exact venue/course/distance/weather strata.
// Candidate labels remain unreviewed; no rankings or model integration.
const fs=require('node:fs');
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const stdev=a=>a.length>1?Math.sqrt(a.reduce((s,x)=>s+(x-mean(a))**2,0)/(a.length-1)):null;
const key=r=>[r.date,r.venue,r.race].join('/');
function study(rows){
 const seen=new Set(), racers=new Map(), strata=new Map();
 const diagnostics={races:0,boats:0,unknown:0,invalid:0,duplicate:0};
 for(const r of rows){
  if(seen.has(key(r))){diagnostics.duplicate++;continue}seen.add(key(r));
  if(!['present-candidate','absent-display-candidate'].includes(r.candidate)){diagnostics.unknown++;continue}
  if(!r.settled||r.incident||!Array.isArray(r.boats)||r.boats.length!==6||new Set(r.boats.map(b=>b.id)).size!==6||new Set(r.boats.map(b=>b.course)).size!==6||![r.wind,r.wave,r.distance].every(Number.isFinite)||r.windDirection==null||r.boats.some(b=>!Number.isInteger(b.id)||!Number.isInteger(b.course)||b.course<1||b.course>6||!Number.isInteger(b.st)||b.st<0||b.st>100)){diagnostics.invalid++;continue}
  diagnostics.races++;
  const side=r.candidate==='present-candidate'?'present':'absent';
  for(const b of r.boats){
   diagnostics.boats++;
   const obs={date:r.date,st:b.st/100,delta:Number.isInteger(b.exhibitionST)?(b.st-b.exhibitionST)/100:null};
   if(!racers.has(b.id))racers.set(b.id,{present:[],absent:[]});
   racers.get(b.id)[side].push(obs);
   const k=[b.id,r.venue,b.course,r.distance,r.date.slice(5,7),r.windDirection,r.wind,r.wave].join('/');
   if(!strata.has(k))strata.set(k,{present:[],absent:[]});
   strata.get(k)[side].push(obs);
  }
 }
 const describe=arr=>({starts:arr.length,dates:new Set(arr.map(x=>x.date)).size,meanST:mean(arr.map(x=>x.st)),sdST:stdev(arr.map(x=>x.st)),exhibitionGap:mean(arr.map(x=>x.delta).filter(x=>x!==null))});
 const both=[...racers.entries()].filter(([,g])=>g.present.length&&g.absent.length);
 const overlap=[...strata.entries()].filter(([,g])=>g.present.length&&g.absent.length);
 const matched=new Map();
 for(const [k,g] of overlap){
  const id=Number(k.split('/')[0]);if(!matched.has(id))matched.set(id,{present:[],absent:[]});
  for(const side of ['present','absent'])matched.get(id)[side].push(...g[side]);
 }
 const adequate=([...matched.entries()].filter(([,g])=>['present','absent'].every(s=>g[s].length>=30&&new Set(g[s].map(x=>x.date)).size>=10))).length;
 return {diagnostics,uniqueRacers:racers.size,racersWithBoth:both.length,exactMatchedStrata:overlap.length,exactMatchedRacers:matched.size,adequateRacers:adequate,screeningMinimum:{startsPerCondition:30,datesPerCondition:10},matchedCoverage:[...matched.entries()].map(([id,g])=>({id,present:describe(g.present),absent:describe(g.absent)})).map(x=>({id:x.id,presentStarts:x.present.starts,absentStarts:x.absent.starts,presentDates:x.present.dates,absentDates:x.absent.dates})),warning:'Candidate labels only; exact weather strata are descriptive, not causal. Insufficient sample is not a negative finding. No individual effect estimates or predictive use.'};
}
if(require.main===module){
 const assert=require('node:assert/strict');
 const r={date:'2025-12-26',venue:24,race:1,settled:true,incident:false,distance:1800,wind:5,wave:4,windDirection:'11',candidate:'present-candidate',boats:Array.from({length:6},(_,i)=>({id:1000+i,course:i+1,st:15,exhibitionST:10}))};
 const q={...r,date:'2025-12-27',candidate:'absent-display-candidate'};
 const a=study([r,q]);assert.equal(a.racersWithBoth,6);assert.equal(a.exactMatchedStrata,6);assert.equal(a.adequateRacers,0);
 assert.equal(study([r,{...q,wind:3}]).exactMatchedStrata,0);
 assert.equal(study([r,r]).diagnostics.duplicate,1);
 assert.equal(study([r,{...q,candidate:'unknown'}]).diagnostics.unknown,1);
 assert.equal(study([r,{...q,incident:true}]).diagnostics.invalid,1);
 console.log(JSON.stringify(process.argv[2]?study(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))):a,null,2));
}
module.exports={study};
