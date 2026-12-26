// Read only the official 12-race deadline table, never infer a time from notices.
const cache=new Map(), pending=new Map(), failures=new Map();
const timeoutMs=12000, retryDelayMs=30000;
const clean=s=>s.replace(/<!--[\s\S]*?-->/g,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').replace(/\s+/g,'').normalize('NFKC');
const cells=row=>[...row.matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi)].map(m=>m[1]);
function parse(html,day,venue){
 const rows=[...html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)].map(m=>m[0]);
 for(let i=1;i<rows.length;i++){
  const h=cells(rows[i-1]), t=cells(rows[i]);
  if(h.length<13||h.length>14||t.length<13||t.length>14||clean(h[0])!=='レース'||clean(t[0])!=='締切予定時刻')continue;
  if(h.length===14&&clean(h[1])!==''||t.length===14&&clean(t[1])!=='')continue;
  const headers=h.slice(-12), deadlines=t.slice(-12);
  if(!headers.every((c,n)=>clean(c)===(n+1)+'R'))continue;
  const matches=new Set();let invalid=false;
  for(const m of headers.join(' ').matchAll(/href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi)){
   try{
    const u=new URL((m[1]||m[2]||m[3]).replace(/&amp;|&#38;|&#x26;/gi,'&'),'https://www.boatrace.jp/owpc/pc/race/racelist');
    if(u.origin!=='https://www.boatrace.jp'||!u.pathname.endsWith('/racelist'))continue;
    const n=Number(u.searchParams.get('rno'));
    if(Number(u.searchParams.get('jcd'))!==venue||u.searchParams.get('hd')!==day.replaceAll('-','')||!Number.isInteger(n)||n<1||n>12){invalid=true;break;}
    matches.add(n);
   }catch{invalid=true;break;}
  }
  if(invalid||matches.size<6)continue;
  const times={};let bad=false;
  for(let n=1;n<=12;n++){
   const value=clean(deadlines[n-1]);
   if(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))times[n]=value;
   else if(!/^(?:[-－—–―]*|中止)$/.test(value)){bad=true;break;}
  }
  if(!bad&&Object.keys(times).length)return times;
 }
 return null;
}
async function read(day,venue){
 const key=day+'/'+venue, old=cache.get(key);
 if(old&&Date.now()-Date.parse(old.checkedAt)<25000)return old;
 if(pending.has(key))return pending.get(key);
 const failure=failures.get(key);
 if(failure&&Date.now()-failure.at<retryDelayMs)return failure.result;
 const work=(async()=>{
  try{
   const url='https://www.boatrace.jp/owpc/pc/race/racelist?rno=1&jcd='+String(venue).padStart(2,'0')+'&hd='+day.replaceAll('-','');
   const r=await fetch(url,{signal:AbortSignal.timeout(timeoutMs),redirect:'error',headers:{Accept:'text/html','Cache-Control':'no-cache'}});
   if(!r.ok)return {venue,error:'HTTP '+r.status};
   if(!(r.headers.get('content-type')||'').includes('text/html'))return {venue,error:'content-type'};
   const html=await r.text();if(html.length>2500000)return {venue,error:'response-too-large'};
   const times=parse(html,day,venue);if(!times)return {venue,error:'deadline-table-not-recognized'};
   const data={venue,times,checkedAt:new Date().toISOString()};
   if(cache.size>96)cache.clear();cache.set(key,data);return data;
  }catch(e){return {venue,error:e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':'fetch-failed'};}
 })();
 pending.set(key,work);try{
  const result=await work;
  if(result?.error){if(failures.size>96)failures.clear();failures.set(key,{at:Date.now(),result});}
  else failures.delete(key);
  return result;
 }finally{pending.delete(key);}
}
async function handler(req,res,day){
 if(typeof req.query.venues!=='string'||!/^\d{1,2}(?:,\d{1,2}){0,23}$/.test(req.query.venues))return res.status(400).json({error:'Invalid venues'});
 const venues=[...new Set(req.query.venues.split(',').map(Number))];
 if(venues.some(n=>n<1||n>24))return res.status(400).json({error:'Invalid venues'});
 const results=await Promise.all(venues.map(v=>read(day,v)));
 res.setHeader('Cache-Control','no-store');
 return res.status(200).json({date:day,schedules:results.filter(x=>x?.times),unavailable:venues.filter((v,i)=>!results[i]?.times),diagnostics:results.filter(x=>x?.error).map(({venue,error})=>({venue,error}))});
}
module.exports={parse,handler,timeoutMs,retryDelayMs};
