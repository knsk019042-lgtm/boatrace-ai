// Official start exhibition only. Fail closed on missing/ambiguous six-boat data.
const cache = new Map(), inflight = new Map();
const clean = s => String(s).replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;/gi,' ').trim().normalize('NFKC');
function parseST(s){
  const m=/^(F|L)?(?:0)?\.(\d{2})$/i.exec(clean(s));
  if(!m || m[1]?.toUpperCase()==='L') return null;
  return (m[1]?-1:1)*Number(m[2])/100;
}
function extract(html){
  const blocks=[...html.matchAll(/<div\b[^>]*class=["'][^"']*\btable1_boatImage1\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi)];
  if(blocks.length!==6)return null;
  const rows=blocks.map((m,i)=>{
    const span=cls=>{const a=[...m[1].matchAll(new RegExp('<span\\b[^>]*class=["\'][^"\']*\\b'+cls+'\\b[^"\']*["\'][^>]*>([\\s\\S]*?)<\\/span>','gi'))];return a.length===1?clean(a[0][1]):'';};
    const lane=span('table1_boatImage1Number'),st=parseST(span('table1_boatImage1Time'));
    return /^[1-6]$/.test(lane)&&st!==null?{lane:Number(lane),course:i+1,st}:null;
  });
  return rows.every(Boolean)&&new Set(rows.map(x=>x.lane)).size===6?rows:null;
}
async function request(url){
  let r;
  try { r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(6500),headers:{Accept:'text/html','Cache-Control':'no-cache'}}); }
  catch(e){ throw Error(e.name==='TimeoutError'?'公式サイト通信タイムアウト':('公式サイト通信失敗'+(e.cause?.code?' ('+String(e.cause.code).slice(0,40)+')':''))); }
  if(r.status>=300&&r.status<400)throw Error('公式サイト リダイレクト (HTTP '+r.status+')');
  if(!r.ok)throw Error('公式サイト HTTP '+r.status);
  if(!(r.headers.get('content-type')||'').includes('text/html'))throw Error('公式サイト HTML以外の応答');
  const html=await r.text();
  if(html.length>2500000)throw Error('page too large');
  // The official endpoint is a fixed host and exact requested race URL.
  return {rows:extract(html),observed:new Date().toISOString()};
}
async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).json({error:'GET only'});
  const {date,venue,race}=req.query;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(typeof date!=='string'||date!==today||typeof venue!=='string'||!/^(?:[1-9]|1[0-9]|2[0-4])$/.test(venue)||typeof race!=='string'||!/^(?:[1-9]|1[0-2])$/.test(race))return res.status(400).json({error:'Invalid race'});
  const url='https://www.boatrace.jp/owpc/pc/race/beforeinfo?rno='+race+'&jcd='+venue.padStart(2,'0')+'&hd='+date.replaceAll('-','');
  try{
    let value=cache.get(url);
    if(!value||Date.now()-value.at>(value.rows?60000:30000)){
      if(!inflight.has(url))inflight.set(url,request(url).then(v=>{const item={...v,at:Date.now()};if(cache.size>300)cache.clear();cache.set(url,item);return item;}).finally(()=>inflight.delete(url)));
      value=await inflight.get(url);
    }
    return res.status(200).json({date,venue:Number(venue),race:Number(race),source:url,observed:value.observed,rows:value.rows,status:value.rows?'complete':'unavailable'});
  }catch(e){return res.status(502).json({error:'公式展示取得不可',detail:e.message});}
}
module.exports=handler;module.exports.extract=extract;module.exports.parseST=parseST;
