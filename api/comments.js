// Experimental official comment import; only selected six racers, current JST date.
const SOURCES={21:{url:'https://www.boatrace-ashiya.com/modules/raceinfo/?page=index_racers_comment',type:'前日'},23:{url:'https://www.boatrace-karatsu.jp/modules/raceinfo/?page=index_racers_comment',type:'前日／直前（公式欄）'}};
const cache=new Map();
function plain(s){return s.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#(\d+);/g,(_,n)=>Number(n)<=0x10ffff?String.fromCodePoint(Number(n)):'').replace(/\s+/g,' ').trim();}
const norm=s=>plain(s).normalize('NFKC');
function tableData(html,venue){
 for(const table of html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)){
 const rows=[...table[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(x=>[...x[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c=>plain(c[1])));
 if(!rows.some(a=>a.join(' ').includes('コメント')&&/登録番号|登番/.test(a.join(' '))))continue;
 const results={};
 for(const c of rows){
 const first=(c[0]||'').normalize('NFKC');
 const m=first.match(venue===21?/^(\d{4})$/:/^(\d{4})\s*\/\s*[AB][12]\s*(.+)$/);
 if(!m||c.length<4)continue;
 const name=venue===21?c[1]:m[2];
 const comment=venue===21?c[3]:c[2];
 if(name&&comment&&comment!=='－'&&comment!=='—'&&comment.length<=600)results[m[1]]={name,comment};
 }
 if(Object.keys(results).length>=6)return {results,header:norm(html.slice(0,table.index)).slice(-1200)};
 }
 return null;
}
function verifyDay(header,date){
 // Calendar immediately above the roster, plus an explicit meeting-day label.
 const tail=header.slice(-550);
 const blocks=[...tail.matchAll(/(?:^|\s)(\d{1,2})\s*(?:\/|月)?\s+((?:\d{1,2}\s*[月火水木金土日]\s*){2,})/g)];
 if(blocks.length!==1)return false;
 const m=blocks[0],days=[...m[2].matchAll(/(\d{1,2})\s*[月火水木金土日]/g)].map(x=>+x[1]);
 const labels=[...tail.matchAll(/初\s*日|最終\s*日|([2-9])\s*日目/g)];
 if(labels.length!==1)return false;
 const l=labels[0],idx=l[0].includes('初')?0:l[0].includes('最終')?days.length-1:Number(l[1])-1;
 if(idx<0||idx>=days.length||days.some((d,i)=>i&&d!==days[i-1]+1))return false;
 return +date.slice(5,7)===+m[1]&&+date.slice(8,10)===days[idx];
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 const {date,venue,ids}=req.query, today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 if(typeof date!=='string'||date!==today||typeof venue!=='string'||!Object.hasOwn(SOURCES,venue)||typeof ids!=='string'||!/^\d{4}(,\d{4}){5}$/.test(ids)||new Set(ids.split(',')).size!==6)return res.status(400).json({error:'当日の対応会場と6選手の登録番号が必要です'});
 const source=SOURCES[venue];
 try{
 let data=cache.get(venue);
 if(!data||data.date!==today||Date.now()-data.at>180000){
 const r=await fetch(source.url,{signal:AbortSignal.timeout(8000),redirect:'error',headers:{'Accept':'text/html'}});
 if(!r.ok)throw Error('HTTP '+r.status);
 const html=await r.text();if(html.length>2500000)throw Error('ページが大きすぎます');
 const parsed=tableData(html,+venue);if(!parsed)throw Error('掲載形式を確認できません');
 data={...parsed,date:today,at:Date.now()};cache.set(venue,data);
 }
 const selected=ids.split(',').map(id=>({id,...data.results[id]}));
 if(selected.some(a=>!a.name||!a.comment))return res.status(404).json({error:'6選手のコメントを照合できません（未掲載または形式変更）'});
 return res.status(200).json({source:source.url,type:source.type,dateVerified:verifyDay(data.header,date),observed:new Date(data.at).toISOString(),comments:selected});
 }catch(e){return res.status(502).json({error:'公式コメント取得不可：'+e.message})}
};
module.exports.tableData=tableData;
module.exports.verifyDay=verifyDay;