// Read-only Omura research archive. Date and identity must be explicit in each row.
const HOST='https://www.omurakyotei.jp';
function plain(s){return String(s).replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim().normalize('NFKC')}
function extract(html,date){
 const day=date.replace(/-/g,''),rows=[],seen=new Set();
 for(const m of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
  const c=[...m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>x[1]);if(c.length!==4)continue;
  const id=c[0].match(/[?&](?:amp;)?toban=(\d{4})(?!\d)/i)?.[1];
  const past=c[3].match(/comment_past\.php\?[^"'<> ]+/i)?.[0].replace(/&amp;/gi,'&');
  if(!id||!past)continue;
  const q=new URL(past,HOST+'/yosou/').searchParams;
  if(q.get('day')!==day||q.get('num')!==id)continue;
  const name=plain(c[0]),comment=plain(c[1]),v=plain(c[2]),score=v.match(/(?:^|\s)([1-7])\s*点/),motor=v.match(/(\d{1,3})\s*号機/);
  if(!name||!motor||!score||+motor[1]<1||!comment||comment.length>4000||seen.has(id))continue;
  seen.add(id);rows.push({date,venue:24,player:id,name,motor:+motor[1],score:+score[1],comment});
 }
 return rows;
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 const date=req.query.date,today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 if(req.method!=='GET'||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date>today)return res.status(400).json({error:'有効な過去・当日日付を指定してください'});
 const source=HOST+'/yosou/comment.php?day='+date.replace(/-/g,'');
 try{const r=await fetch(source,{signal:AbortSignal.timeout(8000),redirect:'error'});if(!r.ok)throw Error('HTTP '+r.status);const buf=await r.arrayBuffer();if(buf.byteLength>2500000)throw Error('ページ容量超過');const utf=new TextDecoder().decode(buf);const html=/charset\s*=\s*["']?(?:shift[_-]?jis|windows-31j)/i.test((r.headers.get('content-type')||'')+utf.slice(0,3000))?new TextDecoder('shift_jis').decode(buf):utf;const rows=extract(html,date);if(!rows.length)return res.status(422).json({error:'指定日・選手番号・評価を照合できません（未掲載・形式変更等）',source});return res.status(200).json({rows,source,observed:new Date().toISOString()})}catch(e){return res.status(502).json({error:'取得未完了：'+e.message,source})}
};
module.exports.extract=extract;
