const {createHash}=require('node:crypto');
const cancellations=require('./official-cancellations.cjs');
const {gzipSync,gunzipSync}=require('node:zlib');
const jstDay=(date=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const previousDay=(day)=>new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
function order(r){if((r.result?.refunds||[]).length||/同着|返還|不成立/.test(r.result?.remarks||''))return null;let a=Object.entries(r.result?.racers||{}).filter(([i,b])=>+i>=1&&+i<=6&&[1,2,3].includes(b.place_number)).sort((x,y)=>x[1].place_number-y[1].place_number);return a.length===3&&a.every((b,i)=>b[1].place_number===i+1)?a.map(b=>+b[0]-1):null}
function observationCheck(data,day){
  if(!data||data.kind!=="research-observation-v1"||data.day!==day||typeof data.observedAt!=="string"||!Number.isFinite(Date.parse(data.observedAt))||!Array.isArray(data.rows)||!data.rows.length||data.rows.length>288)throw Error("観測原本の形式不正");
  const time=Date.parse(data.observedAt);
  const jday=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(time));
  if(jday!==day)throw Error("観測日不一致");
  const ids=new Set();
  for(const row of data.rows){
    if(!row||!Number.isInteger(row.stadium)||row.stadium<1||row.stadium>24||!Number.isInteger(row.race)||row.race<1||row.race>12||typeof row.scheduledClose!=="string"||!Number.isFinite(Date.parse(row.scheduledClose))||Date.parse(row.scheduledClose)<=time||!Array.isArray(row.boats)||row.boats.length!==6)throw Error("レース情報不正");
    const key=day+"/"+row.stadium+"/"+row.race;
    if(ids.has(key))throw Error("同一原本内に重複");
    ids.add(key);
  }
  return {time,ids};
}
function v42identity(boats){
  if(!Array.isArray(boats)||boats.length!==6)return null;
  const ids=Array(6).fill(null);
  for(const b of boats){
    if(!b||!Number.isInteger(b.lane)||b.lane<1||b.lane>6||!Number.isInteger(b.number)||b.number<=0||ids[b.lane-1]!==null)return null;
    ids[b.lane-1]=b.number;
  }
  return ids.every(x=>x!==null)&&new Set(ids).size===6?ids.join('/'):null;
}
function v42resultMap(data,day){
  data=cancellations.apply(structuredClone(data),day);
  const stadiums=data?.programs?.stadiums;
  if(!stadiums||typeof stadiums!=='object')throw Error('確定原本の形式不正');
  const rows=Object.values(stadiums).flatMap(x=>Object.values(x.races||{})),map=new Map();
  if(!rows.length||rows.length>288)throw Error('確定原本の件数不正');
  for(const r of rows){
    const stadium=Number(r.stadium_number),race=Number(r.race_number),key=day+'/'+stadium+'/'+race;
    if(r.date!==day||!Number.isInteger(stadium)||stadium<1||stadium>24||!Number.isInteger(race)||race<1||race>12||map.has(key))throw Error('確定原本の識別不正');
    const identity=v42identity(Array.from({length:6},(_,i)=>({lane:i+1,number:r.racers?.[i+1]?.number})));
    const rank=order(r);
    const excluded=!!((r.result?.refunds||[]).length||/中止|不成立|同着|返還/.test(r.result?.remarks||''));
    map.set(key,{identity,rank:excluded?null:rank?.join('/')||null,excluded});
  }
  return map;
}
function v42classify(observed,results){
  if(observed.size!==1||observed.has(null))return 'unverified';
  const identity=[...observed][0],usable=results.filter(Boolean);
  if(!usable.length)return 'pending';
  if(usable.some(r=>!r.identity||r.identity!==identity))return 'unverified';
  const states=new Set(usable.filter(r=>r.excluded||r.rank).map(r=>r.excluded?'excluded':r.rank));
  if(states.size>1)return 'unverified';
  if(!states.size)return 'pending';
  return states.has('excluded')?'excluded':'matched';
}

function audit(day,observations,results){
  const seen=new Map(),within7=new Set();
  for(const original of observations){
    const {time}=observationCheck(original,day);
    for(const row of original.rows){
      const key=day+'/'+row.stadium+'/'+row.race;
      const ids=seen.get(key)||new Set();
      ids.add(v42identity(row.boats));seen.set(key,ids);
      const gap=Date.parse(row.scheduledClose)-time;
      if(gap>0&&gap<=420000)within7.add(key);
    }
  }
  const maps=results.map(x=>v42resultMap(x,day));
  const counts={matched:0,pending:0,excluded:0,unverified:0},rows=[];
  for(const [key,ids] of [...seen].sort((a,b)=>a[0].localeCompare(b[0]))){
    const status=v42classify(ids,maps.map(m=>m.get(key)));counts[status]++;
    const [,stadium,race]=key.split('/');
    rows.push({stadium:Number(stadium),race:Number(race),status});
  }
  const timing={version:1,within7:within7.size,matchedWithin7:rows.filter(r=>r.status==='matched'&&within7.has(day+'/'+r.stadium+'/'+r.race)).length};
  return {counts,rows,timing};
}
function sha(bytes){return createHash('sha256').update(bytes).digest('hex')}
async function runAudit(){
  if(process.env.VERCEL_ENV!=='production')return {ok:true,skipped:'non-production'};
  const today=jstDay();
  if(today<'2026-12-13'||today>'2027-01-18')return {ok:true,skipped:'outside audit pilot'};
  const day=previousDay(today),url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),email=process.env.SOL_ARCHIVE_EMAIL,password=process.env.SOL_ARCHIVE_PASSWORD;
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!email||!password)throw Error('Audit credentials missing');
  const login=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!login.ok)throw Error('Audit login failed '+login.status);
  const session=await login.json();
  if(!session.access_token)throw Error('Audit login invalid');
  const headers={apikey:key,Authorization:'Bearer '+session.access_token},bucket='/storage/v1/object/',nameRoot='sol-boat-backup/',stop=Date.now()+42000;
  async function request(path,options={}){
    const remaining=stop-Date.now();if(remaining<1000)throw Error('Audit time budget exceeded');
    return fetch(url+path,{...options,headers:{...headers,...options.headers},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(Math.min(7000,remaining))});
  }
  async function list(prefix,cap){
    const found=new Set(),pattern=new RegExp('^'+prefix+'([a-f0-9]{64})\\.json\\.gz$');
    for(let offset=0;offset<=cap;offset+=100){
      const response=await request(bucket+'list/sol-boat-backup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',search:prefix,limit:100,offset,sortBy:{column:'name',order:'asc'}})});
      if(!response.ok)throw Error('Audit listing failed '+response.status);
      const rows=await response.json();if(!Array.isArray(rows))throw Error('Audit listing invalid');
      for(const r of rows)if(typeof r.name==='string'&&pattern.test(r.name))found.add(r.name);
      if(found.size>cap)throw Error('Audit listing cap exceeded');
      if(rows.length<100)return [...found].sort();
    }
    throw Error('Audit listing incomplete');
  }
  async function read(name,limit){
    const response=await request(bucket+'authenticated/'+nameRoot+encodeURIComponent(name));
    if(!response.ok)throw Error('Audit read failed '+response.status);
    const chunks=[];let bytes=0;const reader=response.body.getReader();
    try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>limit)throw Error('Compressed size cap exceeded');chunks.push(Buffer.from(value))}}finally{await reader.cancel().catch(()=>{})}
    const plain=gunzipSync(Buffer.concat(chunks),{maxOutputLength:limit===65536?1024*1024:50*1024*1024});
    if(sha(plain)!==name.match(/([a-f0-9]{64})\.json\.gz$/)?.[1])throw Error('Audit checksum mismatch');
    return JSON.parse(plain.toString('utf8'));
  }
  const obsNames=await list('research-observation-v1-'+day+'-',80);
  if(!obsNames.length)return {ok:true,day,skipped:'no observations'};
  const resultNames=await list('daily-source-'+day+'-',20);
  async function readAll(names,limit){
    const data=[];
    for(let i=0;i<names.length;i+=4)data.push(...await Promise.all(names.slice(i,i+4).map(n=>read(n,limit))));
    return data;
  }
  const observations=await readAll(obsNames,65536),results=await readAll(resultNames,10*1024*1024);
  await cancellations.notices(day);
  const record={kind:'research-result-audit-v1',day,observationFiles:obsNames,resultFiles:resultNames,...audit(day,observations,results)};
  const plain=Buffer.from(JSON.stringify(record)),hash=sha(plain),name='research-result-audit-v1-'+day+'-'+hash+'.json.gz',body=gzipSync(plain);
  if(body.length>65536)throw Error('Audit output size cap exceeded');
  const upload=await request(bucket+nameRoot+encodeURIComponent(name),{method:'POST',headers:{'Content-Type':'application/gzip','x-upsert':'false'},body});
  if(!upload.ok&&upload.status!==400&&upload.status!==409)throw Error('Audit upload failed '+upload.status);
  await read(name,65536);
  return {ok:true,day,...record.counts,timing:record.timing,observed:record.rows.length,observationFiles:obsNames.length,resultFiles:resultNames.length,existing:!upload.ok,file:name};
}
module.exports={audit,runAudit};
