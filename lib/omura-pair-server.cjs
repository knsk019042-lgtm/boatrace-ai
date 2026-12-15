// Independent server-only prospective rating study, fixed W0 baseline (not the live browser model).
const F=require('./st-ac-frozen.cjs');
const {extract}=require('../api/omura-comment-history.js');
const {gzipSync,gunzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const sha=b=>createHash('sha256').update(b).digest('hex');
const jst=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const protocol=()=>sha(JSON.stringify([F.code(),F.W0,'omura-fixed-w0-v1',.02,60000,420000]));
const prefix='research-omura-pair-server-v1-';
const norm=s=>String(s??'').normalize('NFKC').replace(/\s/g,'');
const lanes=()=>[1,2,3,4,5,6];
function identity(r){return lanes().map(i=>({id:String(r.racers?.[i]?.number??''),motor:Number(r.racers?.[i]?.motor_number)}))}
function makeRow(r,day,now,comments,observed,sourceAt){
 const close=F.v5close(r),race=Number(r.race_number),left=close-now;
 if(Number(r.stadium_number)!==24||!Number.isInteger(race)||race<1||race>12||left<60000||left>420000||!F.pReady(r,day,now)||r.result?.refunds?.length||r.result?.technique_number>0)return null;
 if(!Number.isFinite(observed)||!Number.isFinite(sourceAt)||observed>now||sourceAt>now||now-Math.min(observed,sourceAt)>120000||jst(new Date(observed))!==day||jst(new Date(sourceAt))!==day)return null;
 const ids=identity(r);
 if(ids.some(x=>!/^\d{4}$/.test(x.id)||!Number.isInteger(x.motor)||x.motor<1||x.motor>199))return null;
 const scores=ids.map((x,i)=>{const m=comments.filter(y=>y.date===day&&y.venue===24&&y.player===x.id&&y.motor===x.motor&&norm(y.name)===norm(r.racers[i+1].name)&&Number.isInteger(y.score)&&y.score>=1&&y.score<=7);return m.length===1?m[0].score:null});
 if(scores.some(x=>x===null))return null;
 const variants=F.variants(r,null);if(!variants)return null;
 const features=variants[0],a=F.pProbs(features,F.W0),z=a.map((p,i)=>p*Math.exp((scores[i]-4)*.02)),sum=z.reduce((s,p)=>s+p,0),b=z.map(p=>p/sum);
 return {format:'sol-omura-pair-server-v1',protocol:protocol(),day,race,close:r.closed_at,time:new Date(now).toISOString(),commentObserved:new Date(observed).toISOString(),raceObserved:new Date(sourceAt).toISOString(),ids,scores,features,a,b};
}
function valid(x){
 if(x?.format!=='sol-omura-pair-server-v1'||x.protocol!==protocol()||!/^\d{4}-\d{2}-\d{2}$/.test(x.day)||!Number.isInteger(x.race)||x.race<1||x.race>12)return false;
 const close=F.v5close({closed_at:x.close}),t=Date.parse(x.time),c=Date.parse(x.commentObserved),s=Date.parse(x.raceObserved);
 if(![close,t,c,s].every(Number.isFinite)||x.close.slice(0,10)!==x.day||close-t<60000||close-t>420000||Math.max(c,s)>t||t-Math.min(c,s)>120000)return false;
 if(!Array.isArray(x.ids)||x.ids.length!==6||new Set(x.ids.map(y=>y.id)).size!==6||!x.ids.every(y=>/^\d{4}$/.test(y.id)&&Number.isInteger(y.motor)&&y.motor>=1&&y.motor<=199)||!Array.isArray(x.scores)||x.scores.length!==6||!x.scores.every(v=>Number.isInteger(v)&&v>=1&&v<=7))return false;
 if(!Array.isArray(x.features)||x.features.length!==6||!x.features.every(f=>Array.isArray(f)&&f.length===F.W0.length&&f.every(Number.isFinite)))return false;
 if(![x.a,x.b].every(p=>Array.isArray(p)&&p.length===6&&p.every(v=>Number.isFinite(v)&&v>0&&v<1)&&Math.abs(p.reduce((a,b)=>a+b,0)-1)<1e-8))return false;
 const a=F.pProbs(x.features,F.W0),z=a.map((p,i)=>p*Math.exp((x.scores[i]-4)*.02)),sum=z.reduce((s,p)=>s+p,0);
 return a.every((p,i)=>Math.abs(p-x.a[i])<1e-10&&Math.abs(z[i]/sum-x.b[i])<1e-10);
}
const fileName=x=>prefix+x.protocol+'-'+x.day+'-'+x.race+'.json.gz';
function outcome(x,r,now){
 if(!valid(x)||r?.date!==x.day||Number(r.stadium_number)!==24||Number(r.race_number)!==x.race||F.v5close(r)!==F.v5close({closed_at:x.close})||now<F.v5close(r))return null;
 if(!identity(r).every((v,i)=>v.id===x.ids[i].id&&v.motor===x.ids[i].motor))return null;
 const p=lanes().map(i=>r.result?.racers?.[i]?.place_number),pay=r.result?.payouts?.trifecta;
 if(r.result?.refunds?.length||/欠場|返還|同着|不成立|中止/.test(r.result?.remarks||'')||!p.every(v=>Number.isInteger(v)&&v>=1&&v<=6)||new Set(p).size!==6||!Array.isArray(pay)||pay.length!==1||!(Number(pay[0].amount)>0))return null;
 const order=lanes().sort((a,b)=>p[a-1]-p[b-1]).slice(0,3).join('-');
 if(String(pay[0].combination).replace(/[^\d]/g,'')!==order.replace(/-/g,''))return null;
 return {format:'sol-omura-pair-server-result-v1',protocol:x.protocol,day:x.day,race:x.race,predictionHash:sha(JSON.stringify(x)),winner:p.indexOf(1)+1,checked:new Date(now).toISOString()};
}
async function fetchDay(day,today){
 const path='/v1/'+day.slice(0,4)+'/'+day.replaceAll('-','')+'.json',paths=day===today?['/api/v1/today.json','/api'+path]:['/api'+path,'/api-archive'+path,'/api-mirror'+path];
 for(const p of paths){try{const res=await fetch('https://boatraceopenapi.github.io'+p,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4000)});if(!res.ok)continue;const rs=F.v7list(await res.json()),now=Date.now();if(rs.length&&rs.length<=288&&rs.every(x=>x.date===day)&&new Set(rs.map(F.v5key)).size===rs.length)return {rs,now}}catch{}}
 throw Error('race source unavailable '+day);
}
async function fetchComments(day){
 const r=await fetch('https://www.omurakyotei.jp/yosou/comment.php?day='+day.replaceAll('-',''),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Omura source HTTP '+r.status);
 const buf=await r.arrayBuffer(),now=Date.now();if(buf.byteLength>2500000||jst(new Date(now))!==day)throw Error('comment source date/size');
 const utf=new TextDecoder().decode(buf),html=/charset\s*=\s*["']?(?:shift[_-]?jis|windows-31j)/i.test((r.headers.get('content-type')||'')+utf.slice(0,3000))?new TextDecoder('shift_jis').decode(buf):utf;
 return {rows:extract(html,day),now};
}
async function collect(){
 if(process.env.VERCEL_ENV!=='production')return {skipped:'non-production'};
 const started=Date.now(),day=jst(new Date()),url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),email=process.env.SOL_ARCHIVE_EMAIL,password=process.env.SOL_ARCHIVE_PASSWORD;
 if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!email||!password)throw Error('archive credentials not configured');
 const {rs,now:sourceAt}=await fetchDay(day,day),omura=rs.filter(r=>Number(r.stadium_number)===24),eligible=omura.filter(r=>F.pReady(r,day,Date.now())&&F.v5close(r)-Date.now()<=420000);
 const login=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),redirect:'error',signal:AbortSignal.timeout(6000)});
 if(!login.ok)throw Error('archive login HTTP '+login.status);
 const auth=await login.json();if(!auth.access_token)throw Error('archive login invalid');
 const headers={apikey:key,Authorization:'Bearer '+auth.access_token},root='/storage/v1/object/',bucket='sol-boat-backup',req=(path,opt={})=>fetch(url+root+path,{...opt,headers:{...headers,...opt.headers},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
 async function read(name){const r=await req('authenticated/'+bucket+'/'+encodeURIComponent(name));if(r.status===400||r.status===404)return null;if(!r.ok)throw Error('read HTTP '+r.status);return JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer()),{maxOutputLength:65536}).toString('utf8'))}
 async function put(name,row,check){const bytes=Buffer.from(JSON.stringify(row)),up=await req(bucket+'/'+encodeURIComponent(name),{method:'POST',headers:{'Content-Type':'application/gzip','x-upsert':'false'},body:gzipSync(bytes)});if(!up.ok&&up.status!==400&&up.status!==409)throw Error('upload HTTP '+up.status);const stored=await read(name);if(!stored||!check(stored)||(up.ok&&sha(JSON.stringify(stored))!==sha(bytes)))throw Error('verify mismatch');return up.ok}
 async function list(d){const q=prefix+protocol()+'-'+d+'-',r=await req('list/'+bucket,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',search:q,limit:100,offset:0})});if(!r.ok)throw Error('list HTTP '+r.status);const a=await r.json();if(!Array.isArray(a)||a.length>=100)throw Error('list invalid');return new Set(a.map(x=>x.name))}
 const report={day,scheduled:omura.length,eligible:eligible.length,created:0,already:0,missing:0,settled:0,failed:0,budgetSkipped:0};
 const fail=e=>{report.failed++;if(!report.firstError)report.firstError=e.message};
 if(eligible.length){try{const c=await fetchComments(day);for(const r of eligible){const x=makeRow(r,day,Date.now(),c.rows,c.now,sourceAt);if(!x){report.missing++;continue}try{const created=await put(fileName(x),x,y=>valid(y)&&fileName(y)===fileName(x));report[created?'created':'already']++}catch(e){fail(e)}}}catch(e){fail(e)}}
 async function settle(d,races){
  const names=await list(d);
  for(const r of races.filter(r=>Number(r.stadium_number)===24)){
   if(Date.now()-started>39000){report.budgetSkipped++;break}
   const name=prefix+protocol()+'-'+d+'-'+r.race_number+'.json.gz',resultName=name.replace('.json.gz','-result.json.gz');
   if(!names.has(name)||names.has(resultName)||Date.now()<F.v5close(r))continue;
   try{const x=await read(name);if(!x||!valid(x)||fileName(x)!==name)throw Error('invalid prediction archive');const o=outcome(x,r,Date.now());if(o&&await put(resultName,o,y=>y.format===o.format&&y.protocol===o.protocol&&y.day===o.day&&y.race===o.race&&y.predictionHash===o.predictionHash&&y.winner===o.winner&&Number.isFinite(Date.parse(y.checked))))report.settled++}catch(e){fail(e)}
  }
 }
 try{await settle(day,omura);const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',hour:'2-digit',hourCycle:'h23'}).format(new Date()));if(hour===7&&Date.now()-started<25000){const prev=F.v7date(day,-1);await settle(prev,(await fetchDay(prev,day)).rs)}}catch(e){fail(e)}
 return report;
}
module.exports={collect,makeRow,valid,outcome,fileName,protocol};
