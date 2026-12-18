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
function bounded(v,min,max){return typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?v:null}
function observationWindow(day){return day>='2026-12-12'&&day<='2027-01-17'}
function acquisitionRecord(path,started,headersReceived,completed){
  if(!['/api/v1/today.json'].includes(path)&&!/^\/api\/v1\/\d{4}\/\d{8}\.json$/.test(path))throw Error('invalid source path');
  const t=[started,headersReceived,completed].map(x=>x.getTime());
  if(!t.every(Number.isFinite)||t[0]>t[1]||t[1]>t[2])throw Error('acquisition clock order');
  return {version:1,source:'https://boatraceopenapi.github.io'+path,requestedAt:started.toISOString(),headersReceivedAt:headersReceived.toISOString(),bodyCompletedAt:completed.toISOString()};
}
function archiveTiming(started,responded,verified){
  const a=started.getTime(),b=responded===null?null:responded.getTime(),c=verified===null?null:verified.getTime();
  if(!Number.isFinite(a)||(b!==null&&(!Number.isFinite(b)||b<a))||(c!==null&&(!Number.isFinite(c)||b===null||c<b)))throw Error('archive clock order');
  return {version:1,uploadRequestedAt:started.toISOString(),uploadRespondedAt:responded?.toISOString()||null,hashVerifiedAt:verified?.toISOString()||null};
}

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

function snapshot(data,day,observed,diagnostics=null){
  const stadiums=data?.programs?.stadiums;
  if(!stadiums||typeof stadiums!=='object')throw Error('invalid upstream structure');
  const rs=Object.values(stadiums).flatMap(x=>Object.values(x.races||{}));
  if(!rs.length||rs.length>288||!rs.every(r=>r.date===day))throw Error('invalid race dates/count');
  const ids=new Set(),rows=[];
  const counts={},byVenue={};
  function note(stadium,race,reason){
    counts[reason]=(counts[reason]||0)+1;
    const venue=byVenue[stadium]||(byVenue[stadium]={});
    (venue[reason]||(venue[reason]=[])).push(race);
  }
  for(const r of rs){
    const s=Number(r.stadium_number),n=Number(r.race_number),k=s+'/'+n;
    if(!Number.isInteger(s)||s<1||s>24||!Number.isInteger(n)||n<1||n>12||ids.has(k))throw Error('invalid race identifiers');
    ids.add(k);
    const close=deadline(r.closed_at,day);
    if(!Number.isFinite(close)){note(s,n,'invalid_deadline');continue;}
    if(close<=observed.getTime()){note(s,n,'scheduled_deadline_passed');continue;}
    const result=r.result||{};
    if(Object.values(result.racers||{}).some(x=>Number(x?.place_number)>0)||result.payouts?.trifecta?.length||/中止|不成立/.test(result.remarks||'')){note(s,n,'result_or_cancelled');continue;}
    const p=r.preview||{},boats=[];
    let reason=null;
    for(let i=1;i<=6;i++){
      const b=r.racers?.[i],e=p.racers?.[i];
      if(!b){reason='missing_entry';break;}
      if(!e){reason='missing_preview';break;}
      if(numeric(e.exhibition_time)===null||e.exhibition_time<=0){reason='invalid_or_missing_exhibition_time';break;}
      if(numeric(e.start_timing)===null){reason='invalid_or_missing_exhibition_st';break;}
      if(!Number.isInteger(e.course_number)||e.course_number<1||e.course_number>6){reason='invalid_or_missing_course';break;}
      boats.push({lane:i,number:numeric(b.number),course:e.course_number,exhibition:e.exhibition_time,st:e.start_timing,tilt:numeric(e.tilt_adjustment),entry:{flyingCount:Number.isInteger(b.flying_count)?bounded(b.flying_count,0,20):null,nationalWinRate:bounded(b.national_win_rate,0,10),motorNumber:Number.isInteger(b.motor_number)?bounded(b.motor_number,1,999):null,motorTop2Percent:bounded(b.motor_top_2_percent,0,100),motorTop3Percent:bounded(b.motor_top_3_percent,0,100),averageST:bounded(b.average_start_timing,0,1)},preview:{weight:bounded(e.weight,30,100)}});
    }
    if(boats.length!==6){note(s,n,reason||'incomplete_boats');continue;}
    if(new Set(boats.map(b=>b.course)).size!==6){note(s,n,'duplicate_course');continue;}
    note(s,n,'eligible');
    rows.push({stadium:s,race:n,scheduledClose:new Date(close).toISOString(),wind:numeric(p.wind_speed),windDirection:numeric(p.wind_direction_number),wave:numeric(p.wave_height),boats});
  }
  rows.sort((a,b)=>a.stadium-b.stadium||a.race-b.race);
  if(diagnostics)Object.assign(diagnostics,{total:rs.length,counts,byVenue});
  return {kind:'research-observation-v1',day,observedAt:observed.toISOString(),sourceUpdatedAt:null,rows};
}
function diagnosticRecord(day,observedAt,selection,attempts,archive){
  return {kind:'research-selection-diagnostic-v1',day,observedAt,selection:selection||null,attempts,archive};
}
async function saveDiagnostic(url,headers,record){
  try{
    const bytes=Buffer.from(JSON.stringify(record)),hash=createHash('sha256').update(bytes).digest('hex');
    const name='research-selection-diagnostic-v1-'+record.day+'-'+hash+'.json.gz',body=gzipSync(bytes);
    if(body.length>65536)throw Error('size');
    const root='/storage/v1/object/',object='sol-boat-backup/'+encodeURIComponent(name);
    const upload=await fetch(url+root+object,{method:'POST',headers:{...headers,'Content-Type':'application/gzip','x-upsert':'false'},body,redirect:'error',signal:AbortSignal.timeout(4000)});
    if(!upload.ok&&upload.status!==400&&upload.status!==409)throw Error('upload');
    const verify=await fetch(url+root+'authenticated/'+object,{headers,redirect:'error',signal:AbortSignal.timeout(4000)});
    if(!verify.ok)throw Error('read');
    const received=Buffer.from(await verify.arrayBuffer());
    if(createHash('sha256').update(require('node:zlib').gunzipSync(received,{maxOutputLength:262144})).digest('hex')!==hash)throw Error('checksum');
    console.info('Research selection diagnostic archive',JSON.stringify({day:record.day,file:name}));
    return true;
  }catch(e){console.warn('Research selection diagnostic archive failed',JSON.stringify({day:record.day}));return false;}
}
async function collectObservation(){
  const reply=(status,body)=>({status,body});
  if(process.env.VERCEL_ENV!=='production')return reply(200,{ok:true,skipped:'non-production'});
  if(!observationWindow(dayAgo(0)))return reply(200,{ok:true,skipped:'pilot ended'});
  const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),email=process.env.SOL_ARCHIVE_EMAIL,password=process.env.SOL_ARCHIVE_PASSWORD;
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!email||!password)return reply(503,{error:'Archive credentials not configured'});
  let stage='source';
  function fail(status,error,details={}){
    console.warn('Research observation diagnostic',JSON.stringify({stage,httpStatus:status,error,...details}));
    return reply(status,{error,...details});
  }
  try{
    const day=dayAgo(0),dated='/v1/'+day.slice(0,4)+'/'+day.replaceAll('-','')+'.json';
    let data,selection;
    const attempts=[];
    for(const path of ['/api/v1/today.json','/api'+dated]){
      try{
        const started=new Date();
        const r=await fetch('https://boatraceopenapi.github.io'+path,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
        const headersReceived=new Date();
        if(!r.ok){attempts.push({path,status:r.status});continue;}
        const raw=await r.json(),observed=new Date();
        if(dayAgo(0,observed)!==day){attempts.push({path,reason:'day_changed'});continue;}
        const diagnostic={};
        const candidate=snapshot(raw,day,observed,diagnostic);
        candidate.responseMetadata=responseMetadata(r.headers,observed);
        candidate.acquisition=acquisitionRecord(path,started,headersReceived,observed);
        data=candidate;selection=diagnostic;
        attempts.push({path,status:r.status,reason:'accepted'});
        break;
      }catch(e){const kind=['AbortError','TimeoutError','TypeError','SyntaxError','RangeError'].includes(e?.name)?e.name:'Error';attempts.push({path,reason:kind});}
    }
    if(data){
      console.info('Research observation selection',JSON.stringify({day,observedAt:data.observedAt,total:selection.total,counts:selection.counts,attempts}));
      for(const [stadium,reasons] of Object.entries(selection.byVenue))console.info('Research observation venue selection',JSON.stringify({day,observedAt:data.observedAt,stadium:Number(stadium),reasons}));
    }else console.warn('Research observation source unavailable',JSON.stringify({day,attempts}));
    const stats={races:data?.rows.length||0};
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
    const recordTime=data?.observedAt||new Date().toISOString();
    const persist=archive=>saveDiagnostic(url,headers,diagnosticRecord(day,recordTime,selection,attempts,archive));
    if(!data){await persist({status:'source_unavailable',races:0});return fail(502,'Today source unavailable',{day,attempts});}
    if(!stats.races){const diagnosticSaved=await persist({status:'no_eligible',races:0});return reply(200,{ok:true,day,...stats,diagnosticSaved,skipped:'no complete observations'});}
    const bytes=Buffer.from(JSON.stringify(data)),hash=createHash('sha256').update(bytes).digest('hex');
    const name='research-observation-v1-'+day+'-'+hash+'.json.gz',body=gzipSync(bytes);
    if(body.length>64*1024)return fail(502,'Archive too large');
    const path='/storage/v1/object/sol-boat-backup/'+encodeURIComponent(name),read='/storage/v1/object/authenticated/sol-boat-backup/'+encodeURIComponent(name);
    stage='storage-upload';
    const uploadStarted=new Date();
    let upload=await fetch(url+path,{method:'POST',headers:{...headers,'Content-Type':'application/gzip','x-upsert':'false'},body,redirect:'error',signal:AbortSignal.timeout(10000)});
    const uploadResponded=new Date();
    if(!upload.ok&&upload.status!==400&&upload.status!==409){await persist({status:'upload_failed',races:stats.races,file:name,httpStatus:upload.status,timing:archiveTiming(uploadStarted,uploadResponded,null)});return fail(502,'Archive upload failed',{status:upload.status});}
    stage='storage-read';
    const verify=await fetch(url+read,{headers,redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!verify.ok){await persist({status:'read_failed',races:stats.races,file:name,httpStatus:verify.status,timing:archiveTiming(uploadStarted,uploadResponded,null)});return fail(502,'Archive verification failed',{status:verify.status});}
    stage='checksum';
    const received=Buffer.from(await verify.arrayBuffer());
    const actual=createHash('sha256').update(require('node:zlib').gunzipSync(received,{maxOutputLength:50*1024*1024})).digest('hex');
    if(actual!==hash){await persist({status:'checksum_mismatch',races:stats.races,file:name,timing:archiveTiming(uploadStarted,uploadResponded,null)});return fail(502,'Archive checksum mismatch');}
    const timing=archiveTiming(uploadStarted,uploadResponded,new Date());
    const result={ok:true,day,...stats,observedAt:data.observedAt,existing:!upload.ok,file:name,bytes:body.length,timing};
    console.info('Research observation archive',JSON.stringify(result));
    result.diagnosticSaved=await persist({status:'verified',races:stats.races,file:name,existing:!upload.ok,timing});
    return reply(200,result);
  }catch(e){const kind=['AbortError','TimeoutError','TypeError','SyntaxError','RangeError'].includes(e?.name)?e.name:'Error';return fail(502,'Archive request failed',{kind});}
};
module.exports={collectObservation,snapshot,deadline,diagnosticRecord,acquisitionRecord,archiveTiming,observationWindow};
