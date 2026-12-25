// Descriptive quality audit only. No changes to the live model.
// Exact condition overlap is deliberately conservative; missing fields are never imputed.
const labels=['present','absent-display'];
const int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
function group(map,k,label,st,day){if(!map.has(k))map.set(k,{present:[], 'absent-display':[]});map.get(k)[label].push({st,day})}
function summarize(g){const a=g.present,b=g['absent-display'],stat=x=>({n:x.length,days:new Set(x.map(y=>y.day)).size,mean:x.length?mean(x.map(y=>y.st))/100:null,sd:x.length>1?Math.sqrt(x.reduce((s,y)=>s+(y.st-mean(x.map(z=>z.st)))**2,0)/(x.length-1))/100:null});const p=stat(a),q=stat(b);return {present:p,absentDisplay:q,delta:p.n&&q.n?p.mean-q.mean:null,adequate:p.n>=30&&q.n>=30&&p.days>=10&&q.days>=10}}
function quality(rows){
 const weather=new Map(),players=new Map(),strict=new Map(),seen=new Set();
 const counts={accepted:0,excluded:0,unknown:0,missingDirection:0,missingCourse:0,incident:0};
 for(const r of rows){
  const key=[r.date,r.venue,r.race].join('/');if(seen.has(key))throw Error('duplicate '+key);seen.add(key);
  if(!r.settled||!int(r.venue,1,24)||!int(r.race,1,12)||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!int(r.distance,1,3000)||!int(r.wind,0,50)||!int(r.wave,0,100)||!Array.isArray(r.boats)||r.boats.length!==6||new Set(r.boats.map(b=>b.id)).size!==6||new Set(r.boats.map(b=>b.lane)).size!==6||!r.boats.every(b=>int(b.id,1,99999)&&int(b.lane,1,6)&&int(b.st,0,100))){counts.excluded++;continue}
  if(!labels.includes(r.label)){counts.unknown++;continue}
  counts.accepted++;if(r.incident)counts.incident++;
  const k=[r.venue,r.distance,r.date.slice(5,7),r.wind,r.wave].join('/');
  group(weather,k,r.label,mean(r.boats.map(b=>b.st)),r.date);
  const dir=typeof r.windDirection==='string'&&r.windDirection.trim()&&r.windDirection!=='unknown';
  const course=r.boats.every(b=>int(b.course,1,6))&&new Set(r.boats.map(b=>b.course)).size===6;
  if(!dir)counts.missingDirection++;if(!course)counts.missingCourse++;
  for(const b of r.boats){
   group(players,[r.venue,r.distance,b.id].join('/'),r.label,b.st,r.date);
   if(dir&&course&&!r.incident)group(strict,[k,r.windDirection,b.id,b.course].join('/'),r.label,b.st,r.date);
  }
 }
 const both=m=>[...m].filter(([,g])=>g.present.length&&g['absent-display'].length).map(([key,g])=>({key,...summarize(g)}));
 const p=both(players),w=both(weather),s=both(strict);
 return {counts,weatherOverlapCells:w.length,weatherOverlapRaces:w.reduce((n,g)=>n+g.present.n+g.absentDisplay.n,0),pairedPlayerGroups:p.length,adequatePlayerGroups:p.filter(g=>g.adequate).length,strictMatchedGroups:s.length,adequateStrictGroups:s.filter(g=>g.adequate).length,minimum:'30 starts and 10 distinct dates per label; provisional descriptive screening, not a statistical guarantee',warning:'Exact overlap is a diagnostic, not a causal estimate. No player classifications; absent-display is not an explicit negative.'};
}
module.exports={quality};
if(require.main===module){const fs=require('node:fs');const assert=require('node:assert/strict');const sample=require('./stabilizer-sample-study.cjs').sample;const rows=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')):sample;const q=quality(rows);if(!process.argv[2]){assert.equal(q.counts.accepted,16);assert.equal(q.weatherOverlapCells,0);assert.equal(q.pairedPlayerGroups,39);assert.equal(q.adequatePlayerGroups,0);assert.equal(q.strictMatchedGroups,0);assert.throws(()=>quality([sample[0],sample[0]]));const a={...sample[0],windDirection:'N',boats:sample[0].boats.map(b=>({...b,course:b.lane}))};const b={...a,date:'2025-12-27',label:'absent-display'};assert.equal(quality([a,b]).strictMatchedGroups,6);assert.equal(quality([a,b]).adequateStrictGroups,0);}console.log(JSON.stringify(q,null,2));}
