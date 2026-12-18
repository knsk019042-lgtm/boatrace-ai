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
  if(query<'2020-01-01'||query>end)throw Error('Archive date outside supported range (2020-01-01 through yesterday)');
  return query;
}

function monthDates(month,now=new Date()){
 if(typeof month!=='string'||!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month))throw Error('Invalid month');
 const end=dayAgo(1,now);
 const first=Date.parse(month+'-01T00:00:00Z'),dates=[];
 if(!Number.isFinite(first))throw Error('Invalid month');
 for(let i=0;i<31;i++){const d=new Date(first+i*86400000).toISOString().slice(0,10);if(!d.startsWith(month+'-'))break;if(d>='2020-01-01'&&d<=end)dates.push(d)}
 if(!dates.length)throw Error('Month outside supported range');return dates;
}
function inventoryFromNames(dates,names){
 const counts=new Map(dates.map(d=>[d,new Set()]));
 for(const name of names){if(typeof name!=='string')continue;const m=name.match(/^course-research-v31-(\d{4}-\d{2}-\d{2})-([a-f0-9]{64})\.json$/);if(m&&counts.has(m[1]))counts.get(m[1]).add(name)}
 const missing=[],present=[],multiple=[];
 for(const [day,files] of counts){if(!files.size)missing.push(day);else{present.push(day);if(files.size>1)multiple.push({day,versions:files.size})}}
 return {days:dates.length,present,missing,multiple};
}
async function listMonth({url,headers,month,prefix='course-research-v31-',request=fetch}){
 if(!['course-research-v31-','daily-source-'].includes(prefix))throw Error('Invalid storage prefix');
 const names=[],seen=new Set(),limit=100;
 for(let offset=0;offset<1000;offset+=limit){
  const r=await request(url+'/storage/v1/object/list/sol-boat-backup',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({prefix:'',search:prefix+month+'-',limit,offset,sortBy:{column:'name',order:'asc'}}),redirect:'error',signal:AbortSignal.timeout(2500)});
  if(!r.ok)throw Error('Storage listing failed');
  const page=await r.json();if(!Array.isArray(page)||page.length>limit)throw Error('Storage listing malformed');
  for(const x of page){if(typeof x?.name!=='string'||seen.has(x.name))throw Error('Storage listing inconsistent');seen.add(x.name);names.push(x.name)}
  if(page.length<limit)return names;
 }
 throw Error('Storage listing limit exceeded');
}


function dualInventory(dates,rawNames,researchNames){
 const entries=new Map(dates.map(day=>[day,{day,raw:new Set(),research:new Set()}]));
 for(const [names,key,pattern] of [[rawNames,"raw",/^daily-source-(\d{4}-\d{2}-\d{2})-[a-f0-9]{64}\.json\.gz$/],[researchNames,"research",/^course-research-v31-(\d{4}-\d{2}-\d{2})-[a-f0-9]{64}\.json$/]]){
  for(const name of names){const m=typeof name==="string"&&name.match(pattern);if(m&&entries.has(m[1]))entries.get(m[1])[key].add(name)}
 }
 const rows=[...entries.values()].map(x=>({day:x.day,raw:[...x.raw].sort(),research:[...x.research].sort()}));
 const blocked=rows.filter(r=>r.raw.length>1||r.research.length>1).map(r=>r.day);
 const missing=rows.filter(r=>r.raw.length<=1&&r.research.length<=1&&(!r.raw.length||!r.research.length)).map(r=>r.day);
 return {rows,days:dates.length,missing,blocked,rawMissing:rows.filter(r=>!r.raw.length).map(r=>r.day),researchMissing:rows.filter(r=>!r.research.length).map(r=>r.day),present:rows.filter(r=>r.raw.length===1&&r.research.length===1).map(r=>r.day)};
}
async function listDual({url,headers,month,dates,request=fetch}){
 const [raw,research]=await Promise.all([listMonth({url,headers,month,prefix:'daily-source-',request}),listMonth({url,headers,month,request})]);
 return dualInventory(dates,raw,research);
}
async function readExisting({url,headers,name,raw,request=fetch}){
 const r=await request(url+'/storage/v1/object/authenticated/sol-boat-backup/'+encodeURIComponent(name),{headers,redirect:'error',signal:AbortSignal.timeout(7000)});
 if(!r.ok)throw Error('Existing archive read failed');
 const max=raw?10*1024*1024:2*1024*1024;
 const declared=Number(r.headers?.get('content-length'));
 if(declared>max)throw Error('Existing archive too large');
 const body=Buffer.from(await r.arrayBuffer());if(body.length>max)throw Error('Existing archive too large');
 const bytes=raw?require('node:zlib').gunzipSync(body,{maxOutputLength:50*1024*1024}):body;
 const hash=createHash('sha256').update(bytes).digest('hex');
 if(!name.endsWith('-'+hash+(raw?'.json.gz':'.json')))throw Error('Existing archive checksum mismatch');
 return {data:JSON.parse(bytes.toString('utf8')),bytes:body.length};
}
function existingResearch(x,day,name){
 const d=x?.data;
 if(x?.format!=='sol-course-day'||x.version!==1||d?.day!==day||!Array.isArray(d.rows)||!d.rows.some(r=>r.t!==null)||d.rows.length>288||!Number.isInteger(d.sourceCount)||d.sourceCount<d.rows.length||d.sourceCount>288||typeof d.complete!=='boolean')throw Error('Existing research format invalid');
 return {file:name,existing:true,verified:true,complete:d.complete,sourceCount:d.sourceCount,eligible:d.rows.length,known:d.rows.filter(r=>r.t!==null).length,excluded:d.excluded,unresolved:Array.isArray(d.issues)?d.issues.length:null};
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

async function loginArchive({url,key,email,password}){
 const r=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),redirect:'error',signal:AbortSignal.timeout(7000)});
 if(!r.ok)throw Error('Archive login failed');
 const session=await r.json();if(typeof session.access_token!=='string'||!session.access_token)throw Error('Archive login invalid');
 return {apikey:key,Authorization:'Bearer '+session.access_token};
}
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).json({error:'GET only'});
  if(!authorized(req.headers.authorization,process.env.CRON_SECRET))return res.status(401).json({error:'Unauthorized'});
  const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),email=process.env.SOL_ARCHIVE_EMAIL,password=process.env.SOL_ARCHIVE_PASSWORD;
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!email||!password)return res.status(503).json({error:'Archive credentials not configured'});
  try{
    let day,headers,inventory,selected=null;
    const mode=req.query?.mode;
    if(mode!==undefined&&!['inventory','backfill','inventory-both','fill-missing'].includes(mode))return res.status(400).json({error:'Invalid mode'});
    if(mode==='fill-missing'){
      if(req.query?.month!==undefined)return res.status(400).json({error:'Specify date only'});
      try{day=archiveDay(req.query?.date);if(req.query?.date===undefined)throw Error('Date required')}catch(e){return res.status(400).json({error:e.message})}
      headers=await loginArchive({url,key,email,password});
      const d=await listDual({url,headers,month:day.slice(0,7),dates:[day]});selected=d.rows[0];
      if(d.blocked.length)return res.status(409).json({error:'Multiple archive versions; manual review required',day});
    }else if(mode){
      if(req.query?.date!==undefined)return res.status(400).json({error:'Specify month only'});
      let dates;
      try{dates=monthDates(req.query?.month)}catch(e){return res.status(400).json({error:e.message})}
      headers=await loginArchive({url,key,email,password});
      if(mode==='inventory-both'){
        const x=await listDual({url,headers,month:req.query.month,dates});
        const {rows,...summary}=x;return res.status(200).json({ok:true,mode,month:req.query.month,...summary,verifiedContents:false});
      }
      inventory=inventoryFromNames(dates,await listMonth({url,headers,month:req.query.month}));
      if(mode==='inventory'||!inventory.missing.length)return res.status(200).json({ok:true,mode,month:req.query.month,...inventory,verifiedContents:false});
      day=inventory.missing[0];
    }else{
      try{day=archiveDay(req.query?.date)}catch(e){return res.status(400).json({error:e.message})}
    }
    const dated='/v1/'+day.slice(0,4)+'/'+day.replaceAll('-','')+'.json';
    let data,stats,existingRaw=null,research=null;
    if(selected?.research.length){
      const name=selected.research[0],x=await readExisting({url,headers,name,raw:false});
      research=existingResearch(x.data,day,name);
    }
    if(selected?.raw.length){
      const name=selected.raw[0],x=await readExisting({url,headers,name,raw:true});
      data=x.data;stats=inspect(data,day);existingRaw={file:name,bytes:x.bytes};
    }
    const paths=Number(day.slice(0,4))<Number(dayAgo(0).slice(0,4))-1?['/api-archive'+dated,'/api'+dated,'/api-mirror'+dated]:['/api'+dated,'/api-archive'+dated,'/api-mirror'+dated];
    if(!existingRaw)for(const path of paths){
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
    if(!headers)headers=await loginArchive({url,key,email,password});
    let raw;
    if(existingRaw){
      raw={day,...stats,completeResults:stats.withResult===stats.races,existing:true,...existingRaw};
    }else{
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
    raw={day,...stats,completeResults:stats.withResult===stats.races,existing:!upload.ok,file:name,bytes:body.length};
    }
    try{
      if(!research)research=await archiveResearch({data,day,url,headers});
    }catch(e){
      console.error('Daily research archive failed',e?.name||'Error');
      return res.status(502).json({ok:false,rawSaved:true,...raw,error:'Research archive not verified'});
    }
    const result={ok:true,...raw,rawSaved:true,research,...(mode==='backfill'?{mode,month:req.query.month,missingBefore:inventory.missing.length}:{})};
    console.info('Daily source archive',JSON.stringify(result));
    return res.status(200).json(result);
  }catch(e){console.error('Daily source archive failed',e?.name||'Error');return res.status(502).json({error:'Archive request failed'});}
};
module.exports.archiveResearch=archiveResearch;
module.exports.archiveDay=archiveDay;
module.exports.monthDates=monthDates;
module.exports.inventoryFromNames=inventoryFromNames;
module.exports.listMonth=listMonth;
module.exports.dualInventory=dualInventory;
module.exports.existingResearch=existingResearch;
