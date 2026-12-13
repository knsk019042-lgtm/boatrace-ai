const {createHash}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');
const {inspect,readDailySource,chooseDailySource}=require('../api/cloud-daily.js');
const sha=b=>createHash('sha256').update(b).digest('hex');
const jstDay=(date=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
function windowDays(today){
  const epoch=Date.parse(today),days=Array.from({length:7},(_,i)=>new Date(epoch-(i+1)*86400000).toISOString().slice(0,10));
  const offset=Math.floor(epoch/86400000)%7;
  return [...days.slice(offset),...days.slice(0,offset)];
}
function chooseTarget(rows){
  return rows.find(r=>r.state==='missing')||rows.find(r=>r.state==='incomplete')||null;
}
function improves(target,stats){return target.state==='missing'||(stats.withResult>target.withResult&&stats.races>=target.races);}
async function assessDay(day,files,read){
  if(!files.length)return {day,state:'missing',files:0};
  // Only a verified complete snapshot is a reason to skip. Limit reads to two
  // recent versions; a failed read must not be mistaken for a missing archive.
  let best=null,failed=0;
  for(const f of files.slice(0,2)){
    try{
      const stats=inspect(await read(f.name,10*1024*1024),day);
      if(stats.races===stats.withResult)return {day,state:'complete',files:files.length,...stats};
      if(!best||stats.withResult>best.withResult)best=stats;
    }catch(e){failed++;}
  }
  if(failed||!best||files.length>2)return {day,state:'unverified',files:files.length};
  return {day,state:'incomplete',files:files.length,...best};
}
async function runRetry(){
  if(process.env.VERCEL_ENV!=='production')return {ok:true,skipped:'non-production'};
  const today=jstDay();
  if(today<'2026-12-13'||today>'2026-12-19')return {ok:true,skipped:'outside retry pilot'};
  const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),email=process.env.SOL_ARCHIVE_EMAIL,password=process.env.SOL_ARCHIVE_PASSWORD;
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!email||!password)throw Error('Retry credentials missing');
  const login=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!login.ok)throw Error('Retry login failed '+login.status);
  const session=await login.json();
  if(!session.access_token)throw Error('Retry login invalid');
  const headers={apikey:key,Authorization:'Bearer '+session.access_token},root='/storage/v1/object/',bucket='sol-boat-backup/',stop=Date.now()+45000;
  let deadline=stop-13000;
  async function request(path,options={}){
    const remaining=deadline-Date.now();if(remaining<1000)throw Error('Retry time budget');
    return fetch(url+path,{...options,headers:{...headers,...options.headers},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(Math.min(6000,remaining))});
  }
  async function list(day){
    const prefix='daily-source-'+day+'-',pattern=new RegExp('^'+prefix+'[a-f0-9]{64}\\.json\\.gz$');
    const r=await request(root+'list/sol-boat-backup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',search:prefix,limit:100,offset:0,sortBy:{column:'created_at',order:'desc'}})});
    if(!r.ok)throw Error('Retry listing failed');
    const rows=await r.json();if(!Array.isArray(rows)||rows.length>=100)throw Error('Retry listing incomplete');
    const files=new Map();
    for(const item of rows)if(typeof item.name==='string'&&pattern.test(item.name))files.set(item.name,{name:item.name});
    return [...files.values()];
  }
  async function read(name,limit){
    const r=await request(root+'authenticated/'+bucket+encodeURIComponent(name));
    if(!r.ok)throw Error('Retry read failed');
    const reader=r.body.getReader(),parts=[];let size=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw Error('Retry compressed size cap');parts.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
    const bytes=gunzipSync(Buffer.concat(parts),{maxOutputLength:limit===65536?262144:50*1024*1024});
    if(sha(bytes)!==name.match(/([a-f0-9]{64})\.json\.gz$/)?.[1])throw Error('Retry checksum mismatch');
    return JSON.parse(bytes.toString('utf8'));
  }
  async function put(prefix,data,limit){
    const bytes=Buffer.from(JSON.stringify(data)),name=prefix+sha(bytes)+'.json.gz',body=gzipSync(bytes);
    if(body.length>limit)throw Error('Retry output size cap');
    const r=await request(root+bucket+encodeURIComponent(name),{method:'POST',headers:{'Content-Type':'application/gzip','x-upsert':'false'},body});
    if(!r.ok&&r.status!==400&&r.status!==409)throw Error('Retry upload failed');
    await read(name,limit);
    return {file:name,existing:!r.ok};
  }
  const days=windowDays(today);
  const listings=await Promise.all(days.map(async day=>{try{return {day,files:await list(day)}}catch(e){return {day,files:null}}}));
  const rows=[];
  for(const {day,files} of listings){
    if(files===null){rows.push({day,state:'unverified'});continue;}
    if(!files.length){rows.push({day,state:'missing',files:0});continue;}
    if(deadline-Date.now()<24000){rows.push({day,state:'unchecked',files:files.length});continue;}
    rows.push(await assessDay(day,files,read));
  }
  const target=chooseTarget(rows);
  let outcome={state:'no_confirmed_target'};
  if(target){
    if(deadline-Date.now()<19000)outcome={state:'deferred',day:target.day};
    else{
      const day=target.day,dated='/v1/'+day.slice(0,4)+'/'+day.replaceAll('-','')+'.json';
      const candidates=await Promise.all(['/api'+dated,'/api-archive'+dated,'/api-mirror'+dated].map((p,i)=>readDailySource(p,day,i)));
      const chosen=chooseDailySource(candidates);
      if(!chosen)outcome={state:'source_unavailable_or_no_results',day};
      else if(!improves(target,chosen.stats))outcome={state:'no_count_improvement',day,...chosen.stats};
      else{
        try{outcome={state:'verified',day,...chosen.stats,...await put('daily-source-'+day+'-',chosen.data,10*1024*1024)};}
        catch(e){outcome={state:'archive_unverified',day};}
      }
    }
  }
  const record={kind:'research-daily-retry-v1',day:today,checkedAt:new Date().toISOString(),rows,outcome};
  deadline=stop;
  const receipt=await put('research-daily-retry-v1-'+today+'-',record,65536);
  return {ok:true,...record,receipt};
}
module.exports={windowDays,chooseTarget,assessDay,improves,runRetry};
