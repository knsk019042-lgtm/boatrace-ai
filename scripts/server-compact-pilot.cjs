// Opt-in server pilot. Run on a persistent Node 20+ host with Playwright Chromium.
'use strict';
const {createHash}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');
const {setTimeout:sleep}=require('node:timers/promises');
const path=require('node:path');
const dayOf=(ms=Date.now())=>new Date(ms+9*3600000).toISOString().slice(0,10);
const dayBack=d=>new Date(Date.parse(d+'T00:00:00Z')-86400000).toISOString().slice(0,10);
const hash=b=>createHash('sha256').update(b).digest('hex');
const bucket='sol-boat-backup',prefix='server-compact-pilot-v1-';
const keyOK=(k,d)=>new RegExp('^'+d+'/(?:[1-9]|1[0-9]|2[0-4])/(?:[1-9]|1[0-2])$').test(k);
const combo=k=>typeof k==='string'&&/^[1-6]-[1-6]-[1-6]$/.test(k)&&new Set(k.split('-')).size===3;
function validAudit(a,seen){
 return a?.version==='compact-daily-v1'&&Number.isFinite(a.time)&&Number.isFinite(a.close)&&Number.isFinite(seen)&&a.time<=seen&&seen<a.close&&a.close-a.time<=420000&&Array.isArray(a.main)&&a.main.length===4&&new Set(a.main).size===4&&a.main.every(combo)&&Array.isArray(a.hole)&&a.hole.length<=4&&new Set(a.hole).size===a.hole.length&&a.hole.every(k=>combo(k)&&!a.main.includes(k));
}
function make(day){return {version:1,kind:'server-compact-pilot',day,pred:{},results:{}}}
function merge(day,old,raw,seen){
 const out=make(day);
 for(const [k,p] of Object.entries(old?.pred||{}))if(keyOK(k,day)&&validAudit(p.dailyCompactAudit,p.serverSeenAt))out.pred[k]=p;
 for(const [k,p] of Object.entries(raw?.pred||{})){
  if(!keyOK(k,day)||out.pred[k]||!validAudit(p.dailyCompactAudit,seen)||dayOf(p.dailyCompactAudit.close)!==day)continue;
  out.pred[k]={dailyCompactAudit:p.dailyCompactAudit,serverSeenAt:seen};
 }
 for(const source of [old?.results,raw?.results])for(const [k,r] of Object.entries(source||{})){
  if(!keyOK(k,day)||!r||!['waiting','settled','excluded'].includes(r.status))continue;
  const prev=out.results[k];
  if(prev&&r.status==='waiting'&&prev.status!=='waiting')continue;
  const projected={status:r.status,resultKind:r.resultKind,close:r.close,win:r.win,amount:r.amount,recorded:r.status==='waiting'?null:r.recorded};
  // Avoid a new archive just because the API was retrieved again.
  if(prev&&['status','resultKind','close','win','amount'].every(x=>prev[x]===projected[x]))continue;
  out.results[k]=projected;
 }
 return out;
}
async function run(){
 const {chromium}=require('playwright');
 const app=new URL(process.env.SOL_APP_URL||'');
 const url=(process.env.SUPABASE_URL||'').replace(/\/$/,'');
 const key=process.env.SUPABASE_PUBLISHABLE_KEY||'',email=process.env.SOL_ARCHIVE_EMAIL,password=process.env.SOL_ARCHIVE_PASSWORD;
 const profile=process.env.SOL_WORKER_PROFILE,release=process.env.SOL_APP_RELEASE;
 if(app.protocol!=='https:'||app.username||app.password||app.search||app.hash||!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!key.startsWith('sb_publishable_')||!email||!password||!profile||!release)throw Error('Missing or invalid worker configuration');
 let token='',expiry=0;
 async function auth(){
  if(Date.now()<expiry)return;
  const r=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('Cloud authentication failed: '+r.status);
  const a=await r.json();if(!a.access_token||!Number.isFinite(a.expires_in))throw Error('Cloud authentication response invalid');
  token=a.access_token;expiry=Date.now()+a.expires_in*1000-60000;
 }
 async function req(p,o={}){
  await auth();
  const r=await fetch(url+'/storage/v1/object/'+p,{...o,headers:{apikey:key,Authorization:'Bearer '+token,...o.headers},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Cloud storage response: '+r.status);return r;
 }
 const cache=new Map();
 async function latest(day){
  if(cache.has(day))return cache.get(day);
  const head=prefix+day+'-';
  const r=await req('list/'+bucket,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',search:head,limit:10,offset:0,sortBy:{column:'name',order:'desc'}})});
  const rows=await r.json();if(!Array.isArray(rows))throw Error('Invalid archive listing');
  const name=rows.map(x=>x.name).filter(n=>typeof n==='string'&&n.startsWith(head)&&/^\d{13}-[a-f0-9]{64}\.json\.gz$/.test(n.slice(head.length))).sort().reverse()[0];
  let old=make(day);
  if(name){
   const res=await req('authenticated/'+bucket+'/'+encodeURIComponent(name));
   const bytes=gunzipSync(Buffer.from(await res.arrayBuffer()),{maxOutputLength:2000000});
   if(!name.endsWith(hash(bytes)+'.json.gz'))throw Error('Archive hash mismatch');
   const data=JSON.parse(bytes);if(data.kind!==old.kind||data.version!==1||data.day!==day||!data.pred||!data.results)throw Error('Archive schema mismatch');
   if(data.release!==release)throw Error('Release changed; choose a new pilot series before comparing');
   old=merge(day,data,null,0);
  }
  cache.set(day,old);return old;
 }
 async function save(day,raw,seen){
  const old=await latest(day),next=merge(day,old,raw,seen);
  if(JSON.stringify(next)===JSON.stringify(old))return;
  const bytes=Buffer.from(JSON.stringify({...next,release,serverObservedAt:new Date(seen).toISOString()})),name=prefix+day+'-'+Date.now()+'-'+hash(bytes)+'.json.gz';
  await req(bucket+'/'+encodeURIComponent(name),{method:'POST',headers:{'Content-Type':'application/gzip','x-upsert':'false'},body:gzipSync(bytes)});
  const verified=await req('authenticated/'+bucket+'/'+encodeURIComponent(name));
  if(hash(gunzipSync(Buffer.from(await verified.arrayBuffer()),{maxOutputLength:2000000}))!==hash(bytes))throw Error('Cloud verification failed');
  cache.set(day,next);
  console.log(day,'predictions',Object.keys(next.pred).length,'results',Object.values(next.results).filter(r=>r.status==='settled').length);
 }
 const context=await chromium.launchPersistentContext(path.resolve(profile),{headless:true,locale:'ja-JP',timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
 let stop=false;process.on('SIGINT',()=>{stop=true});process.on('SIGTERM',()=>{stop=true});
 try{
  const page=context.pages()[0]||await context.newPage();
  await page.goto(app.href,{waitUntil:'load',timeout:60000});
  await page.waitForFunction(()=>typeof v7poll==='function'&&typeof solDailyCompactStats==='function',null,{timeout:30000});
  let day='',lastYesterday=0;
  const maxMinutes=Number(process.env.SOL_PILOT_MINUTES||0),end=maxMinutes>0?Date.now()+maxMinutes*60000:Infinity;
  while(!stop&&Date.now()<end){
   const started=Date.now();
   try{
    const nowDay=dayOf();
    if(day!==nowDay){day=nowDay;await page.reload({waitUntil:'load',timeout:60000});await page.waitForFunction(()=>typeof v7poll==='function'&&typeof solDailyCompactStats==='function',null,{timeout:30000});}
    // Read current auto-poll's records without changing any prediction rules.
    const raw=await page.evaluate(async()=>{
     if(document.hidden)throw Error('worker page is hidden');
     // The app's existing 90-second interval performs the poll; read completed records.
     return {pred:v5db.pred,results:v5db.results};
    });
    const seen=Date.now();
    await save(day,raw,seen);
    const yesterday=dayBack(day);
    if(seen-lastYesterday>=15*60000){
     lastYesterday=seen;
     try{
      const prior=await page.evaluate(async d=>{const rows=v7list(await get(d));v5ingest(rows);return {results:v5db.results};},yesterday);
      await save(yesterday,prior,Date.now());
     }catch(e){console.error('Previous-day settlement incomplete');}
    }
   }catch(e){console.error('Pilot cycle incomplete:',String(e?.message||'error').slice(0,180));}
   // Read more frequently than the application's own 90-second API poll.
   if(!stop)await sleep(Math.max(1000,15000-(Date.now()-started)));
  }
 }finally{await context.close();}
}
module.exports={merge,validAudit,make,dayOf};
if(require.main===module)run().catch(e=>{console.error('Worker startup failed:',String(e?.message||'error').slice(0,180));process.exitCode=1;});
