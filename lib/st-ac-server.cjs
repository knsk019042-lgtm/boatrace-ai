// Separate prospective research archive; does not change production forecasts.
const F=require('./st-ac-frozen.cjs');
const {createHash}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');
const sha=b=>createHash('sha256').update(b).digest('hex');
const jst=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const modelPattern=/^research-v30-st-ac-model-v1-([a-f0-9]{64})\.json\.gz$/;
const finite=Number.isFinite;
function modelFrom(bytes,name){
 const m=modelPattern.exec(name);
 if(!m||sha(bytes)!==m[1])throw Error('fixed model file hash mismatch');
 const x=JSON.parse(bytes.toString('utf8')),a=x.model;
 if(x.format!=='sol-st-ac-cloud-v1'||x.kind!=='model'||a?.id!=='st-ac-v1'||a.code!==F.code()||a.days!==245||!Number.isInteger(a.n)||a.n<500||!finite(Date.parse(a.registered))||![a.trainFrom,a.trainEnd,a.start,a.end].every(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d))||F.v7date(a.trainEnd,-245)!==a.trainFrom||F.v7date(a.trainEnd,1)!==a.start||F.v7date(a.start,30)!==a.end||jst(new Date(a.registered))!==a.trainEnd||!Array.isArray(a.weights)||a.weights.length!==2||!a.weights.every((w,i)=>Array.isArray(w)&&w.length===F.W0.length+(i?2:0)&&w.every(v=>finite(v)&&Math.abs(v)<=4)))throw Error('fixed model invalid or browser/server code mismatch');
 return {a,hash:sha(Buffer.from(JSON.stringify(a)))};
}
function makeRow(r,day,now,model,prof){
 const {a,hash}=model;
 if(day<a.start||day>=a.end||!F.pReady(r,day,now)||r.result?.refunds?.length||r.result?.technique_number>0)return null;
 const venue=Number(r.stadium_number),race=Number(r.race_number);
 if(!Number.isInteger(venue)||venue<1||venue>24||!Number.isInteger(race)||race<1||race>12)return null;
 const x=F.variants(r,prof);if(!x)return null;
 const features=[x[0],x[2]],probs=features.map((m,i)=>F.pProbs(m,a.weights[i]));
 if(probs.some(p=>p.some(v=>!finite(v)||v<=0||v>=1)))return null;
 return {format:'sol-st-ac-server-v1',modelHash:hash,source:'server-public-api-history',observation:{key:F.v5key(r),protocol:a.id,day,venue,race,observed:new Date(now).toISOString(),close:new Date(F.v5close(r)).toISOString(),ids:Array.from({length:6},(_,i)=>String(r.racers[i+1].number)),features,probs}};
}
function fileName(row){const o=row.observation;return 'research-st-ac-server-v1-'+row.modelHash+'-'+o.day+'-'+o.venue+'-'+o.race+'.json.gz'}
function verify(existing,row){
 const a=existing.observation,b=row.observation;
 if(existing.format!==row.format||existing.source!==row.source||existing.modelHash!==row.modelHash||!a||a.key!==b.key||a.protocol!==b.protocol||a.day!==b.day||a.venue!==b.venue||a.race!==b.race||!finite(Date.parse(a.observed))||!finite(Date.parse(a.close))||Date.parse(a.close)-Date.parse(a.observed)<60000||Date.parse(a.close)-Date.parse(a.observed)>900000||!Array.isArray(a.ids)||a.ids.length!==6||new Set(a.ids).size!==6||!a.ids.every(id=>typeof id==='string'&&/^\d+$/.test(id)&&Number(id)>0)||!Array.isArray(a.features)||a.features.length!==2||!Array.isArray(a.probs)||a.probs.length!==2||!a.features.every((m,i)=>Array.isArray(m)&&m.length===6&&m.every(v=>Array.isArray(v)&&v.length===F.W0.length+(i?2:0)&&v.every(finite)))||!a.probs.every(p=>Array.isArray(p)&&p.length===6&&p.every(v=>finite(v)&&v>0&&v<1)&&Math.abs(p.reduce((x,y)=>x+y,0)-1)<1e-10))throw Error('stored observation identity invalid');
}
async function fetchDay(day,today){
 const base='https://boatraceopenapi.github.io',dated='/v1/'+day.slice(0,4)+'/'+day.replaceAll('-','')+'.json',paths=day===today?['/api/v1/today.json','/api'+dated]:['/api'+dated,'/api-archive'+dated,'/api-mirror'+dated];
 for(const p of paths){try{const r=await fetch(base+p,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4500)});if(!r.ok)continue;const rs=F.v7list(await r.json());if(rs.length&&rs.length<=288&&rs.every(x=>x.date===day))return rs}catch{}}
 throw Error('race source unavailable '+day);
}
async function collect(){
 if(process.env.VERCEL_ENV!=='production')return {skipped:'non-production'};
 const started=Date.now(),day=jst(new Date()),url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),email=process.env.SOL_ARCHIVE_EMAIL,password=process.env.SOL_ARCHIVE_PASSWORD;
 if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!email||!password)throw Error('archive credentials not configured');
 const login=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),redirect:'error',signal:AbortSignal.timeout(6000)});
 if(!login.ok)throw Error('archive login HTTP '+login.status);const auth=await login.json();if(!auth.access_token)throw Error('archive login invalid');
 const headers={apikey:key,Authorization:'Bearer '+auth.access_token},root='/storage/v1/object/',bucket='sol-boat-backup';
 const req=(path,opt={})=>fetch(url+root+path,{...opt,headers:{...headers,...opt.headers},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
 async function list(search){const out=[];for(let offset=0;offset<1000;offset+=100){const r=await req('list/'+bucket,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',search,limit:100,offset,sortBy:{column:'name',order:'asc'}})});if(!r.ok)throw Error('archive list HTTP '+r.status);const a=await r.json();if(!Array.isArray(a))throw Error('archive list invalid');out.push(...a.map(x=>x.name));if(a.length<100)return out}throw Error('archive list limit')}
 async function read(name){const r=await req('authenticated/'+bucket+'/'+encodeURIComponent(name));if(!r.ok)throw Error('archive read HTTP '+r.status);return gunzipSync(Buffer.from(await r.arrayBuffer()),{maxOutputLength:1024*1024})}
 const names=(await list('research-v30-st-ac-model-v1-')).filter(n=>modelPattern.test(n));
 if(names.length!==1)throw Error('expected exactly one fixed A/C archive; found '+names.length);
 const model=modelFrom(await read(names[0]),names[0]);
 if(day<model.a.start||day>=model.a.end)return {day,modelVerified:true,code:model.a.code,trainingRaces:model.a.n,skipped:'outside fixed period'};
 const existing=new Set(await list('research-st-ac-server-v1-'+model.hash+'-'+day+'-'));
 const priorDays=Array.from({length:7},(_,i)=>F.v7date(day,i-7)),prior=[];
 // Fetch completed prior-day records only; source may differ from cached device history.
 for(let i=0;i<7;i+=3){const sets=await Promise.all(priorDays.slice(i,i+3).map(d=>fetchDay(d,day)));sets.forEach((rs,j)=>{const d=priorDays[i+j],rr=F.pRows(rs,d);if(!rr.length)throw Error('prior history missing '+d);prior.push(...rr.map(x=>x.r))})}
 if(prior.length<50)throw Error('insufficient prior history');
 const prof=F.v18profiles(prior),rs=await fetchDay(day,day),seen=new Set();let eligible=0,created=0,already=0,failed=0,firstError='',budgetSkipped=0;
 const pending=[];
 for(const r of rs){const row=makeRow(r,day,Date.now(),model,prof);if(!row)continue;const name=fileName(row);if(seen.has(name))continue;seen.add(name);eligible++;if(existing.has(name)){already++;continue}pending.push({r,name})}
 for(let i=0;i<pending.length;i+=4){if(Date.now()-started>40000){budgetSkipped=pending.length-i;break}
 await Promise.all(pending.slice(i,i+4).map(async ({r,name})=>{try{const row=makeRow(r,day,Date.now(),model,prof);if(!row){budgetSkipped++;return}
 const bytes=Buffer.from(JSON.stringify(row)),up=await req(bucket+'/'+encodeURIComponent(name),{method:'POST',headers:{'Content-Type':'application/gzip','x-upsert':'false'},body:gzipSync(bytes)});
 if(!up.ok&&up.status!==400&&up.status!==409)throw Error('archive upload HTTP '+up.status);
 const stored=await read(name);if(up.ok){if(sha(stored)!==sha(bytes))throw Error('archive content mismatch');created++}else{verify(JSON.parse(stored.toString('utf8')),row);already++}
 }catch(err){failed++;if(!firstError)firstError=err.message}}))}
 return {day,modelVerified:true,modelHash:model.hash,historyRaces:prior.length,eligible,created,already,failed,budgetSkipped,firstError};
}
module.exports={collect,modelFrom,makeRow,fileName,verify};
