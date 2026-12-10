const {gzipSync}=require('node:zlib');
const {timingSafeEqual,createHash}=require('node:crypto');
const {pack}=require('../lib/course-research-archive');
function dayAgo(n,now=new Date()){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  return new Date(Date.parse(today)-n*86400000).toISOString().slice(0,10);
}
function archiveDay(query,now=new Date()){
  const end=dayAgo(1,now);
  if(query===undefined)return end;
  if(typeof query!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(query)||!Number.isFinite(Date.parse(query))||new Date(query).toISOString().slice(0,10)!==query)throw Error('Invalid archive date');
  const earliestDate=new Date(end+'T00:00:00Z');
  earliestDate.setUTCFullYear(earliestDate.getUTCFullYear()-5);
  const earliest=earliestDate.toISOString().slice(0,10);
  if(query<earliest||query<'2020-01-01'||query>end)throw Error('Archive date outside supported five-year range');
  return query;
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

async function archiveResearch({data,day,url,headers,request=fetch}){
  const x=pack(data,day);
  if(!x.rows.some(r=>r.t!==null))throw Error('No eligible results with technique');
  const bytes=Buffer.from(JSON.stringify({format:'sol-course-day',version:1,data:x}));
  if(bytes.length>2*1024*1024)throw Error('Research archive too large');
  const hash=createHash('sha256').update(bytes).digest('hex');
  const name='course-research-v31-'+day+'-'+hash+'.json';
  const path='/storage/v1/object/sol-boat-backup/'+encodeURIComponent(name);
  const read='/storage/v1/object/authenticated/sol-boat-backup/'+encodeURIComponent(name);
  const upload=await request(url+path,{method:'POST',headers:{...headers,'Content-Type':'application/json','x-upsert':'false'},body:bytes,redirect:'error',signal:AbortSignal.timeout(7000)});
  if(!upload.ok&&upload.status!==400&&upload.status!==409)throw Error('Research upload failed');
  const verify=await request(url+read,{headers,redirect:'error',signal:AbortSignal.timeout(7000)});
  if(!verify.ok)throw Error('Research verification read failed');
  const received=Buffer.from(await verify.arrayBuffer());
  if(received.length!==bytes.length||createHash('sha256').update(received).digest('hex')!==hash)throw Error('Research checksum mismatch');
  return {file:name,existing:!upload.ok,verified:true,sourceCount:x.sourceCount,eligible:x.rows.length,known:x.rows.filter(r=>r.t!==null).length,excluded:x.excluded,unresolved:x.issues.length,complete:x.complete};
}

module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).json({error:'GET only'});
  if(!authorized(req.headers.authorization,process.env.CRON_SECRET))return res.status(401).json({error:'Unauthorized'});
  const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),email=process.env.SOL_ARCHIVE_EMAIL,password=process.env.SOL_ARCHIVE_PASSWORD;
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!email||!password)return res.status(503).json({error:'Archive credentials not configured'});
  try{
    let day;
    try{day=archiveDay(req.query?.date)}catch(e){return res.status(400).json({error:e.message})}
    const dated='/v1/'+day.slice(0,4)+'/'+day.replaceAll('-','')+'.json';
    let data,stats;
    const paths=Number(day.slice(0,4))<Number(dayAgo(0).slice(0,4))-1?['/api-archive'+dated,'/api'+dated,'/api-mirror'+dated]:['/api'+dated,'/api-archive'+dated,'/api-mirror'+dated];
    for(const path of paths){
      try{
        const r=await fetch('https://boatraceopenapi.github.io'+path,{redirect:'error',signal:AbortSignal.timeout(5000)});
        if(!r.ok)continue;
        const x=await r.json(),z=inspect(x,day);
        if(!stats||z.withResult>stats.withResult||z.withResult===stats.withResult&&z.races>stats.races){data=x;stats=z}
        if(z.races===z.withResult&&z.races>0)break;
      }catch(e){}
    }
    if(!data)return res.status(502).json({error:'Requested-day source unavailable',day});
    if(!stats.withResult)return res.status(502).json({error:'No results available',day,...stats});
    const login=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),redirect:'error',signal:AbortSignal.timeout(7000)});
    if(!login.ok)return res.status(502).json({error:'Archive login failed',status:login.status});
    const session=await login.json();
    if(!session.access_token)return res.status(502).json({error:'Archive login invalid'});
    const headers={apikey:key,Authorization:'Bearer '+session.access_token};
    const bytes=Buffer.from(JSON.stringify(data)),hash=createHash('sha256').update(bytes).digest('hex');
    const name='daily-source-'+day+'-'+hash+'.json.gz',body=gzipSync(bytes);
    if(body.length>10*1024*1024)return res.status(502).json({error:'Archive too large'});
    const path='/storage/v1/object/sol-boat-backup/'+encodeURIComponent(name),read='/storage/v1/object/authenticated/sol-boat-backup/'+encodeURIComponent(name);
    let upload=await fetch(url+path,{method:'POST',headers:{...headers,'Content-Type':'application/gzip','x-upsert':'false'},body,redirect:'error',signal:AbortSignal.timeout(9000)});
    if(!upload.ok&&upload.status!==400&&upload.status!==409)return res.status(502).json({error:'Archive upload failed',status:upload.status});
    const verify=await fetch(url+read,{headers,redirect:'error',signal:AbortSignal.timeout(9000)});
    if(!verify.ok)return res.status(502).json({error:'Archive verification failed',status:verify.status});
    const received=Buffer.from(await verify.arrayBuffer());
    const actual=createHash('sha256').update(require('node:zlib').gunzipSync(received,{maxOutputLength:50*1024*1024})).digest('hex');
    if(actual!==hash)return res.status(502).json({error:'Archive checksum mismatch'});
    // Preserve the verified raw archive, even if the additional research write fails.
    const raw={day,...stats,completeResults:stats.withResult===stats.races,existing:!upload.ok,file:name,bytes:body.length};
    let research;
    try{
      research=await archiveResearch({data,day,url,headers});
    }catch(e){
      console.error('Daily research archive failed',e?.name||'Error');
      return res.status(502).json({ok:false,rawSaved:true,...raw,error:'Research archive not verified'});
    }
    const result={ok:true,...raw,rawSaved:true,research};
    console.info('Daily source archive',JSON.stringify(result));
    return res.status(200).json(result);
  }catch(e){console.error('Daily source archive failed',e?.name||'Error');return res.status(502).json({error:'Archive request failed'});}
};
module.exports.archiveResearch=archiveResearch;
module.exports.archiveDay=archiveDay;
