const {gzipSync}=require('node:zlib');
const {timingSafeEqual,createHash}=require('node:crypto');
function dayAgo(n,now=new Date()){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  return new Date(Date.parse(today)-n*86400000).toISOString().slice(0,10);
}
function authorized(header,secret){
  if(typeof secret!=='string'||secret.length<32||typeof header!=='string')return false;
  const a=Buffer.from(header),b=Buffer.from('Bearer '+secret);
  return a.length===b.length&&timingSafeEqual(a,b);
}
function inspect(data,day){
  const stadiums=data?.programs?.stadiums;
  if(!stadiums||typeof stadiums!=='object')throw Error('invalid upstream structure');
  const rs=Object.values(stadiums).flatMap(x=>Object.values(x.races||{}));
  if(!rs.length||rs.length>288||!rs.every(r=>r.date===day))throw Error('invalid race dates/count');
  const ids=new Set();
  for(const r of rs){const s=Number(r.stadium_number),n=Number(r.race_number),k=s+'/'+n;if(!Number.isInteger(s)||s<1||s>24||!Number.isInteger(n)||n<1||n>12||ids.has(k))throw Error('invalid race identifiers');ids.add(k)}
  let result=0;
  for(const r of rs){const p=r.result?.racers||{},places=Object.values(p).map(x=>x.place_number);if([1,2,3].every(n=>places.includes(n))||r.result?.payouts?.trifecta?.length||/中止|不成立/.test(r.result?.remarks||''))result++}
  return {races:rs.length,withResult:result};
}
// Compare complete upstream snapshots without merging or altering the original data.
function chooseDailySource(candidates){
  const valid=candidates.filter(c=>c&&c.stats&&c.stats.withResult>0);
  return valid.sort((a,b)=>b.stats.withResult-a.stats.withResult||b.stats.races-a.stats.races||a.priority-b.priority)[0]||null;
}
async function readDailySource(path,day,priority,fetcher=fetch){
  try{
    const r=await fetcher('https://boatraceopenapi.github.io'+path,{redirect:'error',signal:AbortSignal.timeout(6000)});
    if(!r.ok)return {priority,status:'http-'+r.status};
    const data=await r.json(),stats=inspect(data,day);
    return {priority,status:'valid',data,stats};
  }catch(e){return {priority,status:'invalid-or-unavailable'}}
}
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).json({error:'GET only'});
  if(!authorized(req.headers.authorization,process.env.CRON_SECRET))return res.status(401).json({error:'Unauthorized'});
  const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),email=process.env.SOL_ARCHIVE_EMAIL,password=process.env.SOL_ARCHIVE_PASSWORD;
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!email||!password)return res.status(503).json({error:'Archive credentials not configured'});
  let stage='source';
  function fail(status,error,details={}){
    console.warn('Daily archive diagnostic',JSON.stringify({stage,httpStatus:status,error,...details}));
    return res.status(status).json({error,...details});
  }
  try{
    const day=dayAgo(1),dated='/v1/'+day.slice(0,4)+'/'+day.replaceAll('-','')+'.json';
    const candidates=await Promise.all(['/api'+dated,'/api-archive'+dated,'/api-mirror'+dated].map((path,i)=>readDailySource(path,day,i)));
    const sources=candidates.map(({priority,status,stats})=>({source:['primary','archive','mirror'][priority],status,...(stats||{})}));
    const chosen=chooseDailySource(candidates);
    if(!chosen)return fail(502,candidates.some(c=>c.stats)?'No results available':'Previous-day source unavailable',{day,sources});
    const {data,stats}=chosen;
    stage='supabase-login';
    const login=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!login.ok){
      const reply=await login.json().catch(()=>null);
      const allowed=['invalid_credentials','email_not_confirmed','user_banned','over_request_rate_limit','over_email_send_rate_limit','captcha_failed','email_provider_disabled','unexpected_failure','request_timeout','validation_failed','user_not_found'];
      const code=allowed.includes(reply?.error_code)?reply.error_code:'unclassified';
      return fail(502,'Archive login failed',{status:login.status,code});
    }
    const session=await login.json();
    if(!session.access_token)return fail(502,'Archive login invalid');
    stage='compress';
    const headers={apikey:key,Authorization:'Bearer '+session.access_token};
    const bytes=Buffer.from(JSON.stringify(data)),hash=createHash('sha256').update(bytes).digest('hex');
    const name='daily-source-'+day+'-'+hash+'.json.gz',body=gzipSync(bytes);
    if(body.length>10*1024*1024)return fail(502,'Archive too large');
    const path='/storage/v1/object/sol-boat-backup/'+encodeURIComponent(name),read='/storage/v1/object/authenticated/sol-boat-backup/'+encodeURIComponent(name);
    stage='storage-upload';
    let upload=await fetch(url+path,{method:'POST',headers:{...headers,'Content-Type':'application/gzip','x-upsert':'false'},body,redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!upload.ok&&upload.status!==400&&upload.status!==409)return fail(502,'Archive upload failed',{status:upload.status});
    stage='storage-read';
    const verify=await fetch(url+read,{headers,redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!verify.ok)return fail(502,'Archive verification failed',{status:verify.status});
    stage='checksum';
    const received=Buffer.from(await verify.arrayBuffer());
    const actual=createHash('sha256').update(require('node:zlib').gunzipSync(received,{maxOutputLength:50*1024*1024})).digest('hex');
    if(actual!==hash)return fail(502,'Archive checksum mismatch');
    const result={ok:true,day,...stats,completeResults:stats.withResult===stats.races,source:['primary','archive','mirror'][chosen.priority],sources,existing:!upload.ok,file:name,bytes:body.length};
    console.info('Daily source archive',JSON.stringify(result));
    return res.status(200).json(result);
  }catch(e){const kind=['AbortError','TimeoutError','TypeError','SyntaxError','RangeError'].includes(e?.name)?e.name:'Error';return fail(502,'Archive request failed',{kind});}
};
module.exports.chooseDailySource=chooseDailySource;
module.exports.readDailySource=readDailySource;

module.exports.inspect=inspect;
