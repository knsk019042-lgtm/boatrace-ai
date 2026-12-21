'use strict';
// Bounded source reader and offline diagnostic. Never saves prospective observations.
const {createModel}=require('./free-compact-model.cjs');
const {v5result}=require('./free-compact-audit.cjs');
const base='https://boatraceopenapi.github.io';
const dateAt=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const jst=ms=>new Date(ms+9*3600000).toISOString().slice(0,10);
function parseDay(data,day){
 const stadiums=data?.programs?.stadiums;if(!stadiums||typeof stadiums!=='object'||Array.isArray(stadiums))throw Error('invalid upstream structure');
 const rows=Object.values(stadiums).flatMap(v=>Object.values(v.races||{})),seen=new Set();
 if(!rows.length||rows.length>288)throw Error('invalid race count');
 for(const r of rows){const s=Number(r.stadium_number),n=Number(r.race_number),k=s+'/'+n;if(r.date!==day||!Number.isInteger(s)||s<1||s>24||!Number.isInteger(n)||n<1||n>12||seen.has(k))throw Error('invalid race date or identity');seen.add(k);}
 return rows;
}
async function readDay(day,fetcher=fetch){
 const path='/v1/'+day.slice(0,4)+'/'+day.replaceAll('-','')+'.json';
 let best=null,score=-1;
 for(const prefix of ['/api','/api-archive','/api-mirror']){
  try{const r=await fetcher(base+prefix+path,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});if(!r.ok)continue;const rows=parseDay(await r.json(),day),n=rows.filter(x=>v5result(x).status!=='waiting').length;if(n>score){best=rows;score=n;}if(n===rows.length)return rows;}catch{}
 }
 if(!best||score<1)throw Error('completed source unavailable: '+day);
 return best;
}
async function diagnostic(day=dateAt(jst(Date.now()),-1),fetcher=fetch){
 const days=Array.from({length:8},(_,i)=>dateAt(day,-i)),data=[];
 const started=performance.now();
 for(let i=0;i<days.length;i+=3)data.push(...await Promise.all(days.slice(i,i+3).map(d=>readDay(d,fetcher))));
 const downloadedMs=Math.round(performance.now()-started),t=performance.now(),model=createModel(day,data.slice(1).flat());
 const trainMs=Math.round(performance.now()-t),start=performance.now();let processed=0,repeat=0;
 for(const original of data[0]){
  const {result,...r}=original; // deliberately remove actual race outcome
  const close=Date.parse(String(r.closed_at||'').replace(' ','T')+'+09:00');
  if(!Number.isFinite(close))continue;
  const a=model.forecast(r,close-60000); // artificial observation time: never a live record
  if(!a)continue;
  if(a.q.comb.length!==120||Math.abs(a.q.comb.reduce((s,x)=>s+x.p,0)-1)>1e-8)throw Error('invalid probability output');
  if(repeat<3){const b=model.forecast(r,close-60000);if(JSON.stringify(a)!==JSON.stringify(b))throw Error('non-deterministic forecast');repeat++;}
  processed++;
 }
 if(!processed)throw Error('no complete exhibition records in diagnostic');
 return {kind:'offline-diagnostic-not-performance',day,totalRaces:data[0].length,processed,repeat,downloadedMs,trainMs,forecastMs:Math.round(performance.now()-start),metadata:model.metadata};
}
module.exports={parseDay,readDay,diagnostic};
if(require.main===module)diagnostic(process.argv[2]).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e.message);process.exitCode=1});
