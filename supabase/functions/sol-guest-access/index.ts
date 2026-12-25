// Guest-only endpoint. verify_jwt=false: invitation bearer is checked by DB;
// owner operations separately verify the Supabase Auth user and the owner allowlist.
const base=Deno.env.get('SUPABASE_URL')||'', key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey,authorization,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Referrer-Policy':'no-referrer'};
const reply=(x,s=200)=>Response.json(x,{status:s,headers});
const validToken=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
const uuid=t=>typeof t==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(t);
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const hash=async t=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t))));
async function rpc(name,args){
 const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(8000),redirect:'error'});
 if(!r.ok)throw Error('database unavailable');return r.json();
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({status:'invalid'},405);
 if(!base||!key)return reply({status:'unavailable'},503);
 try{
  if(Number(req.headers.get('content-length')||0)>2048)return reply({status:'invalid'},413);
  const raw=await req.text();if(raw.length>2048)return reply({status:'invalid'},413);
  let b;try{b=JSON.parse(raw)}catch{return reply({status:'invalid'},400)}
  if(b?.action==='open'){
   if(!validToken(b.token)||!validToken(b.device))return reply({status:'invalid'},400);
   const result=await rpc('sol_guest_open',{p_hash:await hash(b.token),p_device_hash:await hash(b.device)});
   return reply(result,result.status==='ok'?200:403);
  }
  if(!['issue','list','revoke'].includes(b?.action))return reply({status:'invalid'},400);
  const auth=req.headers.get('Authorization')||'';
  if(!/^Bearer [A-Za-z0-9._-]+$/.test(auth))return reply({status:'forbidden'},401);
  const user=await fetch(base+'/auth/v1/user',{headers:{apikey:key,Authorization:auth},signal:AbortSignal.timeout(8000),redirect:'error'});
  if(!user.ok)return reply({status:'forbidden'},401);
  const u=await user.json();if(!uuid(u.id))return reply({status:'forbidden'},403);
  if(b.action==='issue'){
   if(typeof b.label!=='string'||!b.label.trim()||b.label.trim().length>40)return reply({status:'invalid'},400);
   const token=hex(crypto.getRandomValues(new Uint8Array(32)));
   const result=await rpc('sol_guest_issue',{p_owner:u.id,p_hash:await hash(token),p_label:b.label.trim()});
   return reply(result.status==='ok'?{...result,token}:result,result.status==='ok'?200:403);
  }
  if(b.action==='revoke'&&!uuid(b.id))return reply({status:'invalid'},400);
  const result=await rpc(b.action==='list'?'sol_guest_list':'sol_guest_revoke',b.action==='list'?{p_owner:u.id}:{p_owner:u.id,p_id:b.id});
  return reply(result,result.status==='ok'?200:403);
 }catch{return reply({status:'unavailable'},503)}
});
