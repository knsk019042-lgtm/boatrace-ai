'use strict';
// Offline research only. Storage is injected; no network, production writes or training.
// A real backend must provide atomic immutable putIfAbsent and an independently trusted manifest.
const {seal,open,MAX_GZIP}=require('./research-snapshot-envelope.cjs');
const {pack,unpack}=require('./research-model-snapshot-codec.cjs');
const MAX_ENVELOPE=4*Math.ceil(MAX_GZIP/3)+2048;
const dayOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const hashOK=h=>typeof h==='string'&&/^[0-9a-f]{64}$/.test(h);
const keyOf=(day,source)=>'research-edge-v6-display30-v1/'+day+'/'+source;
function createLifecycle({store,restore}){
 if(typeof store?.get!=='function'||typeof store?.putIfAbsent!=='function'||typeof restore!=='function')throw Error('invalid research lifecycle');
 function parse(text){if(typeof text!=='string'||Buffer.byteLength(text)>MAX_ENVELOPE)throw Error('invalid stored envelope size');return JSON.parse(text);}
 async function publish(state,expected){
  if(!dayOK(expected?.day)||!hashOK(expected?.source)||state?.day!==expected.day||state?.source!==expected.source)throw Error('invalid publish identity');
  const envelope=seal(pack(state)),key=keyOf(expected.day,expected.source),manifest={day:expected.day,source:expected.source,sha256:envelope.sha256};
  const text=JSON.stringify(envelope);
  const written=await store.putIfAbsent(key,text);
  if(typeof written!=='boolean')throw Error('storage acknowledgement missing');
  const existing=parse(await store.get(key));
  if(existing.sha256!==manifest.sha256)throw Error('immutable snapshot conflict');
  open(existing,expected);
  return {manifest,written};
 }
 async function load(day,manifest){
  if(!dayOK(day)||manifest?.day!==day||!hashOK(manifest.source)||!hashOK(manifest.sha256))return {mode:'legacy',reason:'missing-or-stale-manifest'};
  let env;
  try{
   const text=await store.get(keyOf(day,manifest.source));if(text==null)return {mode:'legacy',reason:'missing-snapshot'};
   env=parse(text);
  }catch{return {mode:'legacy',reason:'storage-or-format-error'}}
  try{
   if(env.sha256!==manifest.sha256)throw Error('manifest mismatch');
   const model=restore(unpack(open(env,manifest)),manifest);
   if(!model||typeof model.forecast!=='function')throw Error('invalid restored model');
   return {mode:'snapshot',model};
  }catch{return {mode:'legacy',reason:'invalid-snapshot'}}
 }
 return {publish,load};
}
module.exports={createLifecycle};
