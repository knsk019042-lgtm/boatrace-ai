const {gzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
function dayAgo(n,now=new Date()){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  return new Date(Date.parse(today)-n*86400000).toISOString().slice(0,10);
}
// Research-only observations: no odds, predictions, purchases or results.
function deadline(value,day){
  if(typeof value!=='string')return NaN;
  if(!value.startsWith(day))return NaN;
  if(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(value))return Date.parse(value.replace(' ','T')+'+09:00');
  if(/(?:Z|[+-]\d{2}:\d{2})$/.test(value))return Date.parse(value);
  return NaN;
}
function numeric(v){return typeof v==='number'&&Number.isFinite(v)?v:null}

function responseMetadata(headers,observed){
  const parseDate=value=>{
    if(typeof value!=='string'||value.length>40||!/^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(value))return null;
    const ms=Date.parse(value);
    if(!Number.isFinite(ms)||new Date(ms).toUTCString()!==value||ms>observed.getTime()+60000)return null;
    return new Date(ms).toISOString();
  };
  const rawAge=headers.get('age'),age=typeof rawAge==='string'&&/^\d{1,10}$/.test(rawAge)?Number(rawAge):null;
  return {httpDate:parseDate(headers.get('date')),httpLastModified:parseDate(headers.get('last-modified')),httpAgeSeconds:age};
}

function snapshot(data,day,observed){
  const stadiums=data?.programs?.stadiums;
  if(!stadiums||typeof stadiums!=='object')throw Error('invalid upstream structure');
  const rs=Object.values(stadiums).flatMap(x=>Object.values(x.races||{}));
  if(!rs.length||rs.length>288||!rs.every(r=>r.date===day))throw Error('invalid race dates/count');
  const ids=new Set(),rows=[];
  for(const r of rs){
    const s=Number(r.stadium_number),n=Number(r.race_number),k=s+'/'+n;
    if(!Number.isInteger(s)||s<1||s>24||!Number.isInteger(n)||n<1||n>12||ids.has(k))throw Error('invalid race identifiers');
    ids.add(k);
    const close=deadline(r.closed_at,day);
    if(!Number.isFinite(close)||close<=observed.getTime())continue;
    const result=r.result||{};
    if(Object.values(result.racers||{}).some(x=>Number(x?.place_number)>0)||result.payouts?.trifecta?.length||/中止|不成立/.test(result.remarks||''))continue;
    const p=r.preview||{},boats=[];
    for(let i=1;i<=6;i++){
      const b=r.racers?.[i],e=p.racers?.[i];
      if(!b||!e||numeric(e.exhibition_time)===null||e.exhibition_time<=0||numeric(e.start_timing)===null||!Number.isInteger(e.course_number)||e.course_number<1||e.course_number>6)break;
      boats.push({lane:i,number:numeric(b.number),course:e.course_number,exhibition:e.exhibition_time,st:e.start_timing,tilt:numeric(e.tilt_adjustment)});
    }
    if(boats.length!==6||new Set(boats.map(b=>b.course)).size!==6)continue;
    rows.push({stadium:s,race:n,scheduledClose:new Date(close).toISOString(),wind:numeric(p.wind_speed),windDirection:numeric(p.wind_direction_number),wave:numeric(p.wave_height),boats});
  }
  rows.sort((a,b)=>a.stadium-b.stadium||a.race-b.race);
  return {kind:'research-observation-v1',day,observedAt:observed.toISOString(),sourceUpdatedAt:null,rows};
}
async function collectObservation(){
  const reply=(status,body)=>({status,body});
  if(process.env.VERCEL_ENV!=='production')return reply(200,{ok:true,skipped:'non-production'});
  if(dayAgo(0)<'2026-12-12'||dayAgo(0)>='2026-12-19')return reply(200,{ok:true,skipped:'pilot ended'});
  const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),email=process.env.SOL_ARCHIVE_EMAIL,password=process.env.SOL_ARCHIVE_PASSWORD;
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!email||!password)return reply(503,{error:'Archive credentials not configured'});
  let stage='source';
  function fail(status,error,details={}){
    console.warn('Research observation diagnostic',JSON.stringify({stage,httpStatus:status,error,...details}));
    return reply(status,{error,...details});
  }
  try{
    const day=dayAgo(0),dated='/v1/'+day.slice(0,4)+'/'+day.replaceAll('-','')+'.json';
    let data;
    for(const path of ['/api/v1/today.json','/api'+dated]){
      try{
        const r=await fetch('https://boatraceopenapi.github.io'+path,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
        if(!r.ok)continue;
        const raw=await r.json(),observed=new Date();
        if(dayAgo(0,observed)!==day)continue;
        data=snapshot(raw,day,observed);
        data.responseMetadata=responseMetadata(r.headers,observed);
        break;
      }catch(e){}
    }
    if(!data)return fail(502,'Today source unavailable',{day});
    const stats={races:data.rows.length};
    if(!stats.races)return reply(200,{ok:true,day,...stats,skipped:'no complete observations'});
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
    const name='research-observation-v1-'+day+'-'+hash+'.json.gz',body=gzipSync(bytes);
    if(body.length>64*1024)return fail(502,'Archive too large');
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
    const result={ok:true,day,...stats,observedAt:data.observedAt,existing:!upload.ok,file:name,bytes:body.length};
    console.info('Research observation archive',JSON.stringify(result));
    return reply(200,result);
  }catch(e){const kind=['AbortError','TimeoutError','TypeError','SyntaxError','RangeError'].includes(e?.name)?e.name:'Error';return fail(502,'Archive request failed',{kind});}
};
module.exports={collectObservation,snapshot,deadline};
