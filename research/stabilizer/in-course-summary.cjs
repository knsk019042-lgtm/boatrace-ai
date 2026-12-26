// Research only: source-consistent weather-matched in-course cohort. No prediction use.
const fs=require('node:fs'), assert=require('node:assert/strict');
const {url}=require('../../scripts/stabilizer-label-pilot.cjs');
const key=r=>[r.date,r.venue,r.race].join('/');
const weather=r=>[r.venue,r.distance,r.date.slice(5,7),r.windDirection,r.wind,r.wave].join('/');
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
function analyze(rows,manifest,excerpts){
 const selected=new Set(manifest.venueOverlap.map(g=>g.stratum)), sources=new Map(), seen=new Set(), valid=[], rejected=[];
 for(const e of excerpts){if(sources.has(e.url))throw Error('duplicate source');sources.set(e.url,e);}
 for(const r of rows){
  if(!selected.has(weather(r))||!['present-candidate','absent-display-candidate'].includes(r.candidate))continue;
  const k=key(r);if(seen.has(k))throw Error('duplicate race '+k);seen.add(k);
  const ok=r.settled&&!r.incident&&Number.isInteger(r.winningCourse)&&r.winningCourse>=1&&r.winningCourse<=6&&r.boats?.length===6&&new Set(r.boats.map(b=>b.course)).size===6&&r.boats.every(b=>Number.isInteger(b.course)&&b.course>=1&&b.course<=6)&&['raceresult','beforeinfo'].every(type=>{
   const e=sources.get(url(r,type));return e&&e.date===r.date&&e.venue===r.venue&&e.race===r.race&&e.type===type&&e.httpStatus===200&&e.outcome==='excerpt-saved'&&typeof e.excerpt==='string'&&e.excerpt.length>0&&e.parser?.status===r.candidate&&e.parser?.distance===r.distance&&(r.candidate==='present-candidate'?e.excerpt.includes('安定板使用'):!e.excerpt.includes('安定板使用'));
  });
  if(!ok){rejected.push(k);continue;}
  valid.push({r,side:r.candidate==='present-candidate'?'p':'a',win:Number(r.winningCourse===1),grade:r.boats.find(b=>b.course===1)?.grade});
 }
 function summarize(obs,groupKey){
  const groups=new Map();
  for(const x of obs){const k=groupKey(x);if(!groups.has(k))groups.set(k,{key:k,venue:x.r.venue,p:[],a:[]});groups.get(k)[x.side].push(x);}
  const overlap=[...groups.values()].filter(g=>g.p.length&&g.a.length);
  const delta=g=>100*(mean(g.p.map(x=>x.win))-mean(g.a.map(x=>x.win)));
  const total=gs=>({groups:gs.length,presentRaces:gs.reduce((n,g)=>n+g.p.length,0),absentDisplayRaces:gs.reduce((n,g)=>n+g.a.length,0),presentWins:gs.reduce((n,g)=>n+g.p.reduce((s,x)=>s+x.win,0),0),absentDisplayWins:gs.reduce((n,g)=>n+g.a.reduce((s,x)=>s+x.win,0),0),equalGroupDifferencePP:mean(gs.map(delta))});
  const venues=[...new Set(overlap.map(g=>g.venue))];
  return {...total(overlap),byVenue:venues.map(v=>({venue:v,...total(overlap.filter(g=>g.venue===v))})),leaveVenueOut:venues.map(v=>({venue:v,...total(overlap.filter(g=>g.venue!==v))}))};
 }
 return {sourceCoverage:{selected:seen.size,consistent:valid.length,rejected},weather:summarize(valid,x=>weather(x.r)),weatherAndInGrade:summarize(valid.filter(x=>Number.isInteger(x.grade)&&x.grade>0),x=>weather(x.r)+'/'+x.grade),warning:'Selected exploratory races, absent display is not explicit non-use. No causal inference, prediction use, or independent confirmation of the original archive result.'};
}
function test(){
 const p={date:'2025-12-26',venue:24,race:1,distance:1800,wind:5,wave:4,windDirection:'11',settled:true,incident:false,candidate:'present-candidate',winningCourse:1,boats:Array.from({length:6},(_,i)=>({course:i+1,grade:1}))};
 const a={...p,date:'2025-12-27',candidate:'absent-display-candidate',winningCourse:2};
 const m={venueOverlap:[{stratum:weather(p)}]};
 const e=[p,a].flatMap(r=>['raceresult','beforeinfo'].map(type=>({...r,type,url:url(r,type),httpStatus:200,outcome:'excerpt-saved',excerpt:r===p?'安定板使用':'出走表',parser:{status:r.candidate,distance:1800}})));
 const t=analyze([p,a],m,e);assert.equal(t.sourceCoverage.consistent,2);assert.equal(t.weather.equalGroupDifferencePP,100);assert.equal(t.weatherAndInGrade.groups,1);assert.equal(t.weather.leaveVenueOut[0].equalGroupDifferencePP,null);assert.equal(analyze([p,a],m,e.slice(1)).sourceCoverage.consistent,1);
}
if(require.main===module){test();if(process.argv.length===5){const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const t=analyze(read(process.argv[2]),read(process.argv[3]),read(process.argv[4]).rows);fs.writeFileSync('in-course-summary.json',JSON.stringify(t,null,2));console.log('Full in-course summary',JSON.stringify(t));}}
module.exports={analyze,test};