'use strict';
// Offline research guard only. A checksum detects corruption, not malicious substitution.
// The expected source digest must come from a separately trusted manifest.
const {createHash,timingSafeEqual}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');
const FORMAT='research-snapshot-envelope-v1',MODEL='research-edge-v6-display30-v1',MAX_GZIP=2*1024*1024,MAX_RAW=16*1024*1024;
const digest=b=>createHash('sha256').update(b).digest('hex');
const dayOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const hashOK=h=>typeof h==='string'&&/^[0-9a-f]{64}$/.test(h);
const check=(v,m)=>{if(!v)throw Error('snapshot envelope: '+m)};
function identity(p,e){
 check(p&&p.version==='research-model-packed-v1'&&p.day===e.day&&p.source===e.source&&p.displayOnly===true,'inner identity mismatch');
}
function seal(packed){
 check(packed&&dayOK(packed.day)&&hashOK(packed.source),'invalid identity');
 identity(packed,packed);
 const raw=Buffer.from(JSON.stringify(packed));
 check(raw.length>0&&raw.length<=MAX_RAW,'raw size');
 const gz=gzipSync(raw);
 check(gz.length>0&&gz.length<=MAX_GZIP,'compressed size');
 return {format:FORMAT,model:MODEL,day:packed.day,source:packed.source,rawBytes:raw.length,compressedBytes:gz.length,sha256:digest(gz),payload:gz.toString('base64')};
}
function open(env,expected){
 check(expected&&dayOK(expected.day)&&hashOK(expected.source),'invalid expected identity');
 check(env&&env.format===FORMAT&&env.model===MODEL&&env.day===expected.day&&env.source===expected.source,'outer identity mismatch');
 check(Number.isInteger(env.rawBytes)&&env.rawBytes>0&&env.rawBytes<=MAX_RAW&&Number.isInteger(env.compressedBytes)&&env.compressedBytes>0&&env.compressedBytes<=MAX_GZIP,'declared size');
 check(hashOK(env.sha256)&&typeof env.payload==='string'&&env.payload.length===4*Math.ceil(env.compressedBytes/3)&&env.payload.length<=4*Math.ceil(MAX_GZIP/3),'payload size or digest');
 const gz=Buffer.from(env.payload,'base64');
 check(gz.length===env.compressedBytes&&gz.toString('base64')===env.payload,'invalid base64 or size');
 check(timingSafeEqual(Buffer.from(digest(gz),'hex'),Buffer.from(env.sha256,'hex')),'checksum mismatch');
 let raw,p;
 try{raw=gunzipSync(gz,{maxOutputLength:Math.min(MAX_RAW,env.rawBytes)});check(raw.length===env.rawBytes,'raw size mismatch');p=JSON.parse(raw.toString('utf8'));}catch{throw Error('snapshot envelope: invalid compressed data or JSON')}
 identity(p,expected);
 return p;
}
module.exports={seal,open,MAX_GZIP,MAX_RAW};
