const authorized=require('./authorized.cjs');
// Read-only, manual or daily official-page connectivity diagnostic.
// No repeated requests per check, odds extraction, wagering, or automatic model changes.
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
async function nextRace() {
 const now = new Date(Date.now()+9*3600000).toISOString();
 const date = now.slice(0,10);
 const response = await fetch('https://boatraceopenapi.github.io/api/v1/today.json', {
  redirect:'error', signal:AbortSignal.timeout(6500)
 });
 if (!response.ok) return null;
 const data = await response.json();
 const races = Object.values(data.programs.stadiums).flatMap(s => Object.values(s.races || {}))
  .filter(r => r.date === date && r.closed_at?.startsWith(date) && r.closed_at.replace(' ','T') > now)
  .sort((a,b) => a.closed_at.localeCompare(b.closed_at));
 for (const race of races) {
  const target = params({date, venue:String(race.stadium_number), race:String(race.race_number), type:'trifecta'});
  if (target) return target;
 }
 return null;
}

async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 const header=req.headers?.authorization;
 const scheduled=req.query?.scheduled==='1';
 if(!authorized(header,process.env.CRON_SECRET) && (scheduled || !authorized(header,process.env.ODDS_PROBE_SECRET)))
  return res.status(401).json({error:'Unauthorized'});
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 if(scheduled) {
  let target;
  try { target=await nextRace(); } catch { target=null; }
  if(!target) {
   console.info('Daily odds check: 当日の締切前レースを取得できませんでした');
   return res.status(200).json({available:false,reason:'no-upcoming-race-data'});
  }
  const result=await check(target);
  const {date,venue,race,httpStatus,available,oddsCells}=result;
  console.info('Daily odds check',available?'オッズ表を検出':'オッズ表を確認できません',JSON.stringify({date,venue,race,httpStatus,available,oddsCells}));
  return res.status(200).json(result);
 }
 const p=params(req.query||{});
 if(!p)return res.status(400).json({error:'Specify today, venue 1–24, race 1–12 and type trifecta/exacta/trio'});
 return res.status(200).json(await check(p));
}

async function check(p){
 try{
  const r=await fetch(p.url,{signal:AbortSignal.timeout(8000),redirect:'manual',headers:{Accept:'text/html'}});
  const contentType=r.headers.get('content-type')||'';
  if(!r.ok||!contentType.includes('text/html'))return {...p,httpStatus:r.status,contentType,available:false,checkedAt:new Date().toISOString()};
  const html=await r.text();
  if(html.length>2000000)return {...p,httpStatus:r.status,available:false,error:'Unexpected page size'};
  const x=inspect(html);
  return {...p,httpStatus:r.status,available:x.hasOddsTable,...x,checkedAt:new Date().toISOString(),note:'Diagnostic only; no odds imported and no display time verified.'};
 }catch(e){return {...p,available:false,error:String(e.message||e),checkedAt:new Date().toISOString()}}
}
module.exports=handler;
module.exports.params=params;
module.exports.inspect=inspect;
