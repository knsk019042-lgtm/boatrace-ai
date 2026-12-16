const authorized=require('./authorized.cjs');
// Read-only, manually invoked official-page connectivity diagnostic.
// No polling, odds extraction, wagering, or automatic model changes.
const pages={trifecta:'odds3t',exacta:'odds2tf',trio:'odds3f'};
function params(q,now=new Date()){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const {date,venue,race,type}=q;
 if(date!==today||typeof venue!=='string'||!/^(?:0?[1-9]|1[0-9]|2[0-4])$/.test(venue)||typeof race!=='string'||!/^(?:[1-9]|1[0-2])$/.test(race)||typeof type!=='string'||!Object.hasOwn(pages,type))return null;
 return {date,venue:Number(venue),race:Number(race),type,url:'https://www.boatrace.jp/owpc/pc/race/'+pages[type]+'?rno='+Number(race)+'&jcd='+String(Number(venue)).padStart(2,'0')+'&hd='+date.replaceAll('-','')};
}
function inspect(html){
 const cells=[...html.matchAll(/<td\b[^>]*\bclass\s*=\s*["'][^"']*\boddsPoint\b[^"']*["'][^>]*>/gi)].length;
 const times=[...new Set([...html.matchAll(/(?:更新時刻|更新日時|現在時刻|現在のオッズ)[^<\n]{0,40}?(\d{1,2}:\d{2})/g)].map(m=>m[1]))].slice(0,5);
 return {oddsCells:cells,displayTimeCandidates:times,hasOddsTable:cells>0};
}
async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 const header=req.headers?.authorization;
 if(!authorized(header,process.env.ODDS_PROBE_SECRET) && !authorized(header,process.env.CRON_SECRET))
  return res.status(401).json({error:'Unauthorized'});
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 const p=params(req.query||{});
 if(!p)return res.status(400).json({error:'Specify today, venue 1–24, race 1–12 and type trifecta/exacta/trio'});
 try{
  const r=await fetch(p.url,{signal:AbortSignal.timeout(8000),redirect:'manual',headers:{Accept:'text/html'}});
  const contentType=r.headers.get('content-type')||'';
  if(!r.ok||!contentType.includes('text/html'))return res.status(200).json({...p,httpStatus:r.status,contentType,available:false,checkedAt:new Date().toISOString()});
  const html=await r.text();
  if(html.length>2000000)return res.status(200).json({...p,httpStatus:r.status,available:false,error:'Unexpected page size'});
  const x=inspect(html);
  return res.status(200).json({...p,httpStatus:r.status,available:x.hasOddsTable,...x,checkedAt:new Date().toISOString(),note:'Diagnostic only; no odds imported and no display time verified.'});
 }catch(e){return res.status(200).json({...p,available:false,error:String(e.message||e),checkedAt:new Date().toISOString()})}
}
module.exports=handler;
module.exports.params=params;
module.exports.inspect=inspect;
