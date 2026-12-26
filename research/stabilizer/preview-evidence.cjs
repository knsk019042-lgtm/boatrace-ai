// Research-only parser, extracted from the four-race historical audit.
const plain=s=>s.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').normalize('NFKC').replace(/\s+/g,' ').trim();
function identities(html){
 const tables=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)].map(m=>m[0]).filter(t=>{const head=plain(t).slice(0,180);return /枠\s+写真\s+ボートレーサー/.test(head)&&/展示\s*タイム/.test(head);});
 if(tables.length!==1)return null;
 const bodies=[...tables[0].matchAll(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/gi)];
 if(bodies.length!==6)return null;
 const result=[];
 for(const body of bodies){
  const lane=/^([1-6])\s/.exec(plain(body[1]));if(!lane)return null;
  const ids=new Set();
  for(const m of body[1].matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)){
   let u;try{u=new URL(m[1].replace(/&amp;/gi,'&'),'https://www.boatrace.jp');}catch{continue;}
   if(u.protocol!=='https:'||u.hostname!=='www.boatrace.jp'||!/^\/owpc\/pc\/data\/racersearch\/profile\/?$/.test(u.pathname))continue;
   const values=[...u.searchParams.getAll('toban'),...u.searchParams.getAll('toban_no')];
   if(values.length!==1||!/^\d{4}$/.test(values[0]))return null;
   ids.add(Number(values[0]));
  }
  if(ids.size!==1)return null;
  result.push({lane:Number(lane[1]),id:[...ids][0]});
 }
 if(new Set(result.map(r=>r.lane)).size!==6||new Set(result.map(r=>r.id)).size!==6)return null;
 return result;
}
function starts(html){
 const m=/スタート展示\s+コース\s+並び\s+ST\s+([\s\S]*?)\s+水面気象情報/.exec(plain(html));
 if(!m)return null;
 const re=/([1-6])\s+(F?\.\d{2})(?=\s|$)/g;
 const a=[...m[1].matchAll(re)];
 if(a.length!==6||new Set(a.map(x=>x[1])).size!==6||m[1].replace(re,'').trim()!=='')return null;
 return a.map((x,i)=>({lane:Number(x[1]),course:i+1,st:(x[2].startsWith('F')?-1:1)*Number(x[2].slice(-2))}));
}

// Record the parsed identity/start data from the same successful beforeinfo response.
const crypto=require('node:crypto');
function parsePreview(html){
 if(typeof html!=='string'||html.length>2000000)return null;
 const ids=identities(html),st=starts(html);
 if(!ids||!st)return null;
 return {kind:'official-preview-fields-v1',sha256:crypto.createHash('sha256').update(html).digest('hex'),boats:ids.map(b=>({...b,...st.find(x=>x.lane===b.lane)}))};
}
function verifiedPreview(row,raw,preview){
 const e=preview?.fields;
 if(e?.kind!=='official-preview-fields-v1'||!/^[a-f0-9]{64}$/.test(e.sha256)||!Array.isArray(e.boats)||e.boats.length!==6||new Set(e.boats.map(b=>b.lane)).size!==6||new Set(e.boats.map(b=>b.id)).size!==6||new Set(e.boats.map(b=>b.course)).size!==6)return false;
 return row.boats.length===6&&row.boats.every(b=>{
  const x=e.boats.find(x=>x.lane===b.lane),p=raw.preview?.racers?.[b.lane];
  return !!x&&!!p&&p.entry_number===b.lane&&(p.number==null||p.number===b.id)&&x.id===b.id&&Number.isInteger(x.course)&&x.course>=1&&x.course<=6&&Number.isInteger(x.st)&&x.st>=-100&&x.st<=100&&x.course===b.exhibitionCourse&&x.st===b.exhibitionST;
 });
}
module.exports={parsePreview,verifiedPreview};
