'use strict';
// Read public historical source only; never call production or save snapshots externally.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{gzipSync,gunzipSync}=require('node:zlib');
const {readDay}=require('../lib/free-compact-diagnostic.cjs'),{createModel}=require('../lib/research-model-snapshot.cjs'),{createModel:reference}=require('../lib/free-compact-model.cjs'),{buildContextCache}=require('../lib/free-context-cache.cjs'),{pack,unpack}=require('../lib/research-model-snapshot-codec.cjs');
async function run(){
 const day='2026-12-25',dates=Array.from({length:31},(_,i)=>new Date(Date.parse(day+'T00:00:00Z')-i*86400000).toISOString().slice(0,10)),data=[];
 for(let i=0;i<dates.length;i+=3)data.push(...await Promise.all(dates.slice(i,i+3).map(d=>readDay(d))));
 const history=data.slice(1,8).flat(),cache=buildContextCache(day,new Map(dates.slice(1).map((d,i)=>[d,data[i+1]]))),source=createHash('sha256').update(JSON.stringify([history,cache])).digest('hex'),opts={researchSnapshot:true,source,displayOnly:true,traits:true};
 const t=performance.now(),fresh=createModel(day,history,{},cache,opts),trainMs=performance.now()-t,s=fresh.snapshot(),raw=JSON.stringify(s),packed=JSON.stringify(pack(s)),gz=gzipSync(packed),u=performance.now(),restored=createModel(day,[],{},null,{...opts,restore:unpack(JSON.parse(gunzipSync(gz).toString()))}),restoreMs=performance.now()-u;
 assert.deepEqual(unpack(JSON.parse(packed)),s);
 const control=reference(day,history,{},cache,{displayOnly:true,traits:true});
 let paired=0,exact=0,referenceEqual=0,traits=0;
 for(const {result,...r} of data[0]){const at=Date.parse(String(r.closed_at||'').replace(' ','T')+'+09:00')-60000;if(!Number.isFinite(at))continue;const a=fresh.forecast(r,at),b=restored.forecast(r,at),c=control.forecast(r,at);if(!a||!b||!c)continue;paired++;exact+=Number(JSON.stringify(a)===JSON.stringify(b));referenceEqual+=Number(JSON.stringify(a)===JSON.stringify(c));traits+=a.dailyCompactAudit.researchTraits.reduce((n,x)=>n+x.comments.length,0);}
 assert.deepEqual(fresh.metadata,restored.metadata);
 for(const edit of [x=>x.day='2026-12-24',x=>x.source='other',x=>x.version='wrong',x=>x.w[0]=9,x=>x.displayOnly=false]){const x=JSON.parse(raw);edit(x);assert.throws(()=>createModel(day,[],{},null,{...opts,restore:x}),/snapshot/);}
 console.log('SNAPSHOT_RESULT '+JSON.stringify({day,paired,exact,referenceEqual,traits,trainMs,restoreMs,rawBytes:Buffer.byteLength(raw),packedBytes:Buffer.byteLength(packed),gzipBytes:gz.length,invalidRejected:5,metadata:fresh.metadata}));
 if(!paired||paired!==exact||paired!==referenceEqual||!traits)throw Error('snapshot parity failed');
}
run().catch(e=>{console.error(e.stack);process.exitCode=1});
