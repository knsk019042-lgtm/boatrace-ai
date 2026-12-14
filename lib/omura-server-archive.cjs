// Independent scheduled research archive. No predictions or purchases.
const {gzipSync,gunzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const {extract}=require('../api/omura-comment-history.js');
const sha=b=>createHash('sha256').update(b).digest('hex');
const jst=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
function build(html,day,observed){
 const rows=extract(html,day).sort((a,b)=>a.player.localeCompare(b.player));
 if(!rows.length)return null;
 if(rows.length>100||rows.some(x=>x.name.length>100||x.motor>199))throw Error('invalid rows');
 // Identity excludes the observation timestamp so unchanged official content is saved only once.
 const fingerprint=sha(Buffer.from(JSON.stringify(rows)));
 return {name:'research-omura-server-v1-'+day+'-'+fingerprint+'.json.gz',record:{format:'sol-omura-comment-v1',rows:rows.map(x=>({...x,cycle:null,observed}))},fingerprint};
}
function verify(bytes,expected){
 const x=JSON.parse(gunzipSync(bytes,{maxOutputLength:1024*1024}).toString('utf8'));
 if(x.format!=='sol-omura-comment-v1'||!Array.isArray(x.rows)||x.rows.length!==expected.record.rows.length)throw Error('invalid archive');
 const rows=x.rows.map(({cycle,observed,...r})=>{if(cycle!==null||!Number.isFinite(Date.parse(observed))||jst(new Date(observed))!==r.date)throw Error('invalid observation');return r});
 if(sha(Buffer.from(JSON.stringify(rows)))!==expected.fingerprint)throw Error('content mismatch');
 return x.rows.length;
}
async function collect(){
 if(process.env.VERCEL_ENV!=='production')return {skipped:'non-production'};
 const url=(process.env.SUPABASE_URL||'').trim().replace(/\/$/,''),key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim(),email=process.env.SOL_ARCHIVE_EMAIL,password=process.env.SOL_ARCHIVE_PASSWORD;
 if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!email||!password)throw Error('Archive credentials not configured');
 const day=jst(new Date());
 const r=await fetch('https://www.omurakyotei.jp/yosou/comment.php?day='+day.replaceAll('-',''),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Omura source HTTP '+r.status);
 const buf=await r.arrayBuffer(),observed=new Date();if(buf.byteLength>2500000||jst(observed)!==day)throw Error('source size/date mismatch');
 const utf=new TextDecoder().decode(buf),html=/charset\s*=\s*["']?(?:shift[_-]?jis|windows-31j)/i.test((r.headers.get('content-type')||'')+utf.slice(0,3000))?new TextDecoder('shift_jis').decode(buf):utf;
 const expected=build(html,day,observed.toISOString());if(!expected)return {day,rows:0,skipped:'no verified current-day comments'};
 const login=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password}),redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!login.ok)throw Error('Archive login HTTP '+login.status);
 const auth=await login.json();if(!auth.access_token)throw Error('Archive login invalid');
 const headers={apikey:key,Authorization:'Bearer '+auth.access_token},object='sol-boat-backup/'+encodeURIComponent(expected.name),root='/storage/v1/object/';
 const read=()=>fetch(url+root+'authenticated/'+object,{headers,redirect:'error',signal:AbortSignal.timeout(8000)});
 let existing=await read(),created=false;
 if(existing.status===400||existing.status===404){
  const body=gzipSync(Buffer.from(JSON.stringify(expected.record)));if(body.length>256*1024)throw Error('archive size');
  const up=await fetch(url+root+object,{method:'POST',headers:{...headers,'Content-Type':'application/gzip','x-upsert':'false'},body,redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!up.ok&&up.status!==400&&up.status!==409)throw Error('Archive upload HTTP '+up.status);
  created=up.ok;existing=await read();
 }
 if(!existing.ok)throw Error('Archive verify HTTP '+existing.status);
 const rows=verify(Buffer.from(await existing.arrayBuffer()),expected);
 return {day,rows,created,verified:true,file:expected.name};
}
module.exports={collect,build,verify};
