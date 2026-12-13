// Experimental, read-only official race comments. No betting or scoring.
const SOURCES={
 6:{url:r=>'https://www.boatrace-hamanako.jp/sp/?race='+r,kind:'race'},
 7:{url:(r,d)=>'https://www.gamagori-kyotei.com/asp/gamagori/sp/kyogi/kyogihtml/recomend/recomend'+d.replaceAll('-','')+'07'+String(r).padStart(2,'0')+'.htm',kind:'race'},
 10:{url:r=>'https://www.mikuniks-web.jp/races/'+r,kind:'race'},
 13:{url:r=>'https://www.boatrace-amagasaki.jp/sp/?race='+r,kind:'race'},
 14:{url:r=>'https://www.n14.jp/sp/?race='+r,kind:'race'},
 19:{url:r=>'https://www.boatrace-shimonoseki.jp/sp/?race='+r,kind:'race'},
 20:{url:r=>'https://www.wmb.jp/sp/?race='+r,kind:'race'},
 21:{url:()=> 'https://www.boatrace-ashiya.com/modules/raceinfo/?page=index_racers_comment',kind:'list'},
 23:{url:()=> 'https://www.boatrace-karatsu.jp/modules/raceinfo/?page=index_racers_comment',kind:'list'}
};
const cache=new Map();
function plain(s){return String(s||'').replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#(\d+);/g,(_,n)=>Number(n)<=0x10ffff?String.fromCodePoint(Number(n)):'').replace(/\s+/g,' ').trim().normalize('NFKC')}
const compact=s=>plain(s).replace(/\s/g,'');
function verifyListDay(html,date,venue){
 // Match the meeting calendar and its explicitly selected day, not today's site header.
 const text=plain(html).split(venue===21?'※ コメントは前日のものになります。':'※モーター評価の')[0];
 const section=text.slice(text.lastIndexOf(venue===21?'選手コメント':'全選手コメント')).slice(-1500);
 const calendars=[...section.matchAll(/(?:^|\s)(\d{1,2})\s*\/?\s+((?:\d{1,2}\s*[日月火水木金土]\s*){2,})/g)];
 if(calendars.length!==1)return false;
 const m=calendars[0],days=[...m[2].matchAll(/(\d{1,2})\s*([日月火水木金土])/g)];
 const labels=[...section.matchAll(/初\s*日|最終\s*日|([2-9])\s*日目/g)];
 if(labels.length!==1)return false;
 const l=labels[0],idx=l[0].includes('初')?0:l[0].includes('最終')?days.length-1:Number(l[1])-1;
 const wd='日月火水木金土'[new Date(date+'T12:00:00+09:00').getUTCDay()];
 return idx>=0&&idx<days.length&&+m[1]===+date.slice(5,7)&&+days[idx][1]===+date.slice(8,10)&&days[idx][2]===wd;
}
function verifyDay(html,date){
 const top=plain(html).slice(0,1100);
 const [y,m,d]=date.split('-').map(Number),weekday='日月火水木金土'[new Date(date+'T12:00:00+09:00').getUTCDay()];
 const explicit=new RegExp('(?:^|[^0-9])'+y+'[年/.-]0?'+m+'[月/.-]0?'+d+'(?:日|[^0-9]|$)');
 const short=new RegExp('(?:^|[^0-9])0?'+m+'\\s*[/月]\\s*0?'+d+'\\s*(?:日\\s*)?\\(?\\s*(?:'+weekday+'|'+['sun','mon','tue','wed','thu','fri','sat'][new Date(date+'T12:00:00+09:00').getUTCDay()]+')', 'i');
 // Require the matching weekday or full year/date near the top, not a calendar elsewhere.
 return explicit.test(top)||short.test(top);
}
function extract(html,venue,ids,names){
 const found=new Map(),conflicts=new Set();
 for(const t of html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)){
 const rows=[...t[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(x=>[...x[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c=>plain(c[1])));
 const headers=rows.filter(c=>c.some(s=>/選手コメント|^コメント$|モーター.*コメント/.test(s))&&c.some(s=>/選手名|登番|登録番号|枠番/.test(s)));
 if(!headers.length)continue;
 for(const row of rows){
 for(let i=0;i<6;i++){
 const name=compact(names[i]); if(name.length<2)continue;
 let comment=null;
 if(venue===21){
 if(row.length!==4||row[0]!==ids[i]||compact(row[1])!==name||!/^[AB][12]$/.test(row[2]))continue;
 comment=row[3];
 }else if(venue===23){
 // The identity can be one cell or multiple adjacent cells. Keep exact ID and name.
 // The final three columns are motor assessment, comment and history.
 if(row.length<4||row.length>6)continue;
 const identity=compact(row.slice(0,-3).join(' '));
 const match=identity.match(/^(\d{4})[\/／]?(?:[AB][12])[\/／]?(.*)$/);
 if(!match||match[1]!==ids[i]||match[2]!==name)continue;
 comment=row[row.length-2];
 }else if(venue===10){
 if(row.length<10||row[1]!==String(i+1)||!compact(row[2]).includes(name)||row[7]!==ids[i])continue;
 comment=row[row.length-1];
 }else{
 for(const h of headers){
 if(row.length!==h.length)continue;
 const ci=h.findIndex(s=>/選手コメント|^コメント$/.test(s));if(ci<0)continue;
 const ni=h.findIndex(s=>/選手名/.test(s));const bi=h.findIndex(s=>/^枠(?:番)?$|^艇番$|^番$/.test(s));
 if(ni<0||!compact(row[ni]).includes(name))continue;
 const identity=row.filter((_,j)=>j!==ci).join(' ');
 if(!new RegExp('(?:^|\\D)'+ids[i]+'(?:\\D|$)').test(identity))continue;
 if(bi>=0&&row[bi]!==String(i+1))continue;
 comment=row[ci];break;
 }
 }
 if(!comment||comment.length>600||!/[ぁ-んァ-ン一-龯]/.test(comment)||/^(未掲載|未更新|更新前|準備中|コメントなし|選手コメント|公開まで|更新まで)/.test(comment))continue;
 if(found.has(ids[i])&&found.get(ids[i]).comment!==comment)conflicts.add(ids[i]);
 else found.set(ids[i],{id:ids[i],name:names[i],comment});
 }
 }
 }
 return [...found.values()].filter(x=>!conflicts.has(x.id));
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 const {date,venue,race,ids,names}=req.query,today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 if(typeof date!=='string'||date!==today||typeof venue!=='string'||!Object.hasOwn(SOURCES,venue)||typeof race!=='string'||!/^(?:[1-9]|1[0-2])$/.test(race)||typeof ids!=='string'||!/^\d{4}(,\d{4}){5}$/.test(ids)||new Set(ids.split(',')).size!==6||typeof names!=='string'||names.length>150||names.split(',').length!==6)return res.status(400).json({error:'当日の対応会場・レース・6選手の情報が必要です'});
 const source=SOURCES[venue],url=source.url(race,date);
 try{
 let data=cache.get(url);
 if(!data||Date.now()-data.at>180000){
 const r=await fetch(url,{signal:AbortSignal.timeout(6500),redirect:'error',headers:{Accept:'text/html'}});
 if(!r.ok)throw Error('HTTP '+r.status);
 const bytes=await r.arrayBuffer();if(bytes.byteLength>2500000)throw Error('ページが大きすぎます');
 const utf=new TextDecoder('utf-8').decode(bytes);
 const html=/charset\s*=\s*["']?(?:shift[_-]?jis|windows-31j)/i.test((r.headers.get('content-type')||'')+' '+utf.slice(0,3000))?new TextDecoder('shift_jis').decode(bytes):utf;
 data={html,at:Date.now()};if(cache.size>80)cache.clear();cache.set(url,data);
 }
 if(!(source.kind==='list'?verifyListDay(data.html,date,+venue):verifyDay(data.html,date)))return res.status(422).json({error:'公式ページの開催日を確認できません',source:url});
 const comments=extract(data.html,+venue,ids.split(','),names.split(','));
 if(!comments.length)return res.status(404).json({error:+venue===23?'唐津：開催日確認済み・登録番号と氏名に一致するコメントなし（未掲載／表形式／氏名表記を確認）':'選手コメントを照合できません（未掲載・形式変更等）',source:url});
 return res.status(200).json({source:url,dateVerified:true,type:+venue===21?'前日':+venue===23?'前日／直前（公式欄）':'掲載区分は公式欄で確認',observed:new Date(data.at).toISOString(),comments});
 }catch(e){return res.status(502).json({error:'公式コメント取得不可：'+e.message,source:url})}
};
module.exports.extract=extract;
module.exports.verifyDay=verifyDay;