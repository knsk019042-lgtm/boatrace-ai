// Bounded manual research pilot; candidate evidence only, never reviewed labels.
const valid=x=>typeof x?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&Number.isFinite(Date.parse(x.date))&&new Date(x.date).toISOString().slice(0,10)===x.date&&Number.isInteger(x.venue)&&x.venue>=1&&x.venue<=24&&Number.isInteger(x.race)&&x.race>=1&&x.race<=12;
function url(x,type){if(!valid(x)||!['raceresult','beforeinfo'].includes(type))throw Error('invalid request');return 'https://www.boatrace.jp/owpc/pc/race/'+type+'?hd='+x.date.replaceAll('-','')+'&jcd='+String(x.venue).padStart(2,'0')+'&rno='+x.race}
function plain(html){return html.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').normalize('NFKC').replace(/\s+/g,' ').trim()}
function inspect(html,type){
 if(typeof html!=='string'||html.length>2000000)return {status:'unknown',reason:'invalid body'};
 const t=plain(html);
 if(!/締切予定時刻/.test(t))return {status:'unknown',reason:'race header missing'};
 const m=/\b(?:1200|1800|600)\s*m\b/.exec(t);
 if(!m)return {status:'unknown',reason:'distance missing'};
 const tail=t.slice(m.index+m[0].length),tabs=/出走表\s+オッズ\s+直前情報/.exec(tail);
 if(!tabs||tabs.index>180)return {status:'unknown',reason:'race tab boundary missing'};
 const h=tail.slice(0,tabs.index).trim();
 if(/中止|不成立/.test(h)||/レース(?:は|が)?(?:中止|不成立)/.test(t))return {status:'cancelled'};
 const complete=type==='raceresult'?/スタート情報/.test(t)&&/水面気象情報/.test(t)&&/決まり手/.test(t)&&/レースタイム/.test(t):/スタート展示/.test(t)&&/水面気象情報/.test(t)&&/展示\s*タイム/.test(t);
 if(!complete)return {status:'unknown',reason:'race content incomplete'};
 if(h==='安定板使用'||h==='')return {status:h?'present-candidate':'absent-display-candidate',distance:Number(m[0].replace(/\D/g,'')),evidence:h};
 return {status:'unknown',reason:'unrecognized race notice'};
}
async function retrieve(x,type,fetcher,makeSignal,previewParser){
 const u=url(x,type);
 try{
  const r=await fetcher(u,{redirect:'error',signal:makeSignal(),headers:{Accept:'text/html'}});
  if(!r.ok||!r.headers.get('content-type')?.includes('text/html')||r.url!==u)return {url:u,status:'unknown',reason:'HTTP, content type or URL mismatch'};
  const html=await r.text(), notice=inspect(html,type);
  const fields=type==='beforeinfo'&&previewParser&&['present-candidate','absent-display-candidate'].includes(notice.status)?previewParser(html):undefined;
  return {url:u,...notice,...(fields?{fields}:{})};
 }catch(e){return {url:u,status:'unknown',reason:'fetch failed: '+String(e?.cause?.code||e?.name||'Error').slice(0,60)};}
}
async function retrieveWithRetry(x,type,fetcher,makeSignal,pause,previewParser){
 const first=await retrieve(x,type,fetcher,makeSignal,previewParser);
 if(type!=='raceresult'||!/^fetch failed: (?:TimeoutError|UND_ERR_CONNECT_TIMEOUT|ETIMEDOUT)$/.test(first.reason||''))return {...first,attempts:1};
 await pause(3000);
 return {...await retrieve(x,type,fetcher,makeSignal,previewParser),attempts:2,firstReason:first.reason};
}
function combine(a,b){
 if(a.status==='cancelled'||b.status==='cancelled')return 'cancelled';
 if(a.status===b.status&&a.distance===b.distance&&['present-candidate','absent-display-candidate'].includes(a.status))return a.status;
 return 'unknown';
}
async function pilot(list,{fetcher=fetch,pause=ms=>new Promise(r=>setTimeout(r,ms)),makeSignal=()=>AbortSignal.timeout(15000),previewParser}={}){
 if(!Array.isArray(list)||!list.length||list.length>12||!list.every(valid))throw Error('pilot requires 1–12 explicit race identities');
 if(new Set(list.map(x=>url(x,'raceresult'))).size!==list.length)throw Error('duplicate race');
 const rows=[];
 for(const x of list){
  const a=await retrieveWithRetry(x,'raceresult',fetcher,makeSignal,pause,previewParser);await pause(1500);
  const b=await retrieveWithRetry(x,'beforeinfo',fetcher,makeSignal,pause,previewParser);await pause(1500);
  rows.push({...x,observedAt:new Date().toISOString(),status:combine(a,b),result:a,preview:b,reviewRequired:true});
 }
 return {kind:'stabilizer-candidate-pilot-v1',rows};
}
module.exports={inspect,combine,pilot,url};
if(require.main===module){
 const fs=require('node:fs');
 if(process.argv.length!==3)throw Error('Usage: node scripts/stabilizer-label-pilot.cjs races.json');
 pilot(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))).then(x=>{for(const r of x.rows)console.error(r.date,r.venue,r.race,'result:',r.result.status,r.result.attempts,r.result.reason||'', 'preview:',r.preview.status,r.preview.attempts,r.preview.reason||'');console.log(JSON.stringify(x,null,2))}).catch(e=>{console.error(e.message);process.exitCode=1});
}
