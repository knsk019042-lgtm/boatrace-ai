const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const F=require('../lib/st-ac-frozen.cjs'),S=require('../lib/st-ac-server.cjs');
const sha=b=>createHash('sha256').update(b).digest('hex');
const lines=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').split(/\r?\n/);
const line=p=>{const x=lines.find(s=>s.startsWith(p));assert.ok(x,p);return x};
const span=(p,q,from=0)=>{const i=lines.findIndex((s,k)=>k>=from&&s.startsWith(p)),j=lines.findIndex((s,k)=>k>i&&s.startsWith(q));assert.ok(i>=0&&j>i,p);return lines.slice(i,j).join('\n')};
const offset=lines.findIndex(s=>s.startsWith('function variants('));
function browser(){
 const names=['feature','v18adjust','v18profiles','v18stats','v9courses','v18mean','v18band','windName','v15refundNotice','order','pProbs','pRows'];
 const parts=[line('const W0=').split(';let races=')[0]+';',line('const num='),line('const dot='),line('const v5key='),line('const v5close='),line('const v7eligible='),line('const v7date='),line('const v7list='),'const finite=v=>typeof v==="number"&&Number.isFinite(v);',...names.map(n=>line('function '+n+'(')),span('function v58rows(','function v59slitMarker('),span('function variants(','const yieldUI=',offset),span('async function train(','function score(',offset),line('async function pProfile('),span('function pReady(','function pProbs(',offset)];
 return vm.runInNewContext(parts.join('\n')+'\n;({variants,pProbs,pRows,v18profiles,pReady,signature:JSON.stringify([variants,feature,v58rows,v18adjust,v18profiles,v18stats,v9courses,v18mean,v18band,expWeights,dot,train,pProbs,pReady,pRows,pProfile].map(f=>f.toString()))})');
}
function fixture(day='2026-12-16'){
 const racers={},preview={},result={};
 for(let i=1;i<=6;i++){racers[i]={number:4000+i,name:'Test '+i,average_start_timing:.10+i*.01,national_win_rate:5+i*.2,local_win_rate:5,motor_top_2_percent:30+i,flying_count:0};preview[i]={course_number:i,exhibition_time:6.7+i*.01,start_timing:.09+i*.01,tilt_adjustment:0};result[i]={number:4000+i,place_number:i,course_number:i,start_timing:.12+i*.01}}
 return {date:day,stadium_number:24,race_number:1,closed_at:day+' 12:00:00',racers,preview:{racers:preview,wind_speed:2,wind_direction_number:5,wave_height:1},result:{racers:result}};
}
const now=Date.parse('2026-12-16T11:50:00+09:00');
function model(overrides={}){
 const a={id:'st-ac-v1',registered:'2026-12-14T23:15:17.948Z',trainFrom:'2026-04-14',trainEnd:'2026-12-15',start:'2026-12-16',end:'2027-01-15',n:36869,days:245,weights:[Array(18).fill(.1),Array(20).fill(.2)],code:F.code(),...overrides};
 const bytes=Buffer.from(JSON.stringify({format:'sol-st-ac-cloud-v1',kind:'model',model:a}));
 return {bytes,name:'research-v30-st-ac-model-v1-'+sha(bytes)+'.json.gz'};
}
function current(){const r=fixture();delete r.result;return r}
test('frozen code fingerprint and calculations match browser source',()=>{
 const B=browser();assert.equal(F.code(),sha(B.signature));
 const history=Array.from({length:7},(_,i)=>fixture(F.v7date('2026-12-16',i-7)));
 const r=current(),fp=F.v18profiles(history),bp=B.v18profiles(history);
 const x=F.variants(r,fp),y=B.variants(r,bp);assert.equal(JSON.stringify(x),JSON.stringify(y));
 const m=model(),a=S.modelFrom(m.bytes,m.name);assert.equal(JSON.stringify(F.pProbs(x[2],a.a.weights[1])),JSON.stringify(B.pProbs(y[2],a.a.weights[1])));
 assert.equal(F.pReady(r,r.date,now),B.pReady(r,r.date,now));
});
test('fixed model rejects corrupted archive, changed code and changed dates',()=>{
 const m=model();assert.equal(S.modelFrom(m.bytes,m.name).a.n,36869);
 assert.throws(()=>S.modelFrom(Buffer.from('{}'),m.name),/hash/);
 for(const overrides of [{code:'0'.repeat(64)},{end:'2027-01-16'},{weights:[[],[]]},{id:'other'}]){const x=model(overrides);assert.throws(()=>S.modelFrom(x.bytes,x.name),/invalid/)}
});
test('research observations accept only eligible pre-close races',()=>{
 const m=model(),a=S.modelFrom(m.bytes,m.name),r=current(),prof=F.v18profiles([]);
 const row=S.makeRow(r,r.date,now,a,prof);assert.ok(row);assert.equal(row.observation.features[0][0].length,18);assert.equal(row.observation.features[1][0].length,20);assert.equal(row.observation.ids.length,6);
 assert.equal(S.makeRow(r,r.date,Date.parse('2026-12-16T11:44:59+09:00'),a,prof),null);
 assert.equal(S.makeRow(r,r.date,Date.parse('2026-12-16T11:59:01+09:00'),a,prof),null);
 assert.equal(S.makeRow(fixture(),r.date,now,a,prof),null);
 const missing=current();delete missing.preview.racers[1];assert.equal(S.makeRow(missing,r.date,now,a,prof),null);
 const dup=current();dup.preview.racers[2].course_number=1;assert.equal(S.makeRow(dup,r.date,now,a,prof),null);
 const outside=fixture('2027-01-15');delete outside.result;assert.equal(S.makeRow(outside,outside.date,Date.parse('2027-01-15T11:50:00+09:00'),a,prof),null);
 const later=S.makeRow(r,r.date,now+120000,a,prof);assert.equal(S.fileName(row),S.fileName(later));assert.doesNotThrow(()=>S.verify(row,later));
 const corrupt=structuredClone(row);corrupt.observation.close='invalid';assert.throws(()=>S.verify(corrupt,later),/invalid/);
 const corruptP=structuredClone(row);corruptP.observation.probs[0][0]=9;assert.throws(()=>S.verify(corruptP,later),/invalid/);
});
test('preview deployments never call storage or data providers',async()=>{const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';try{assert.deepEqual(await S.collect(),{skipped:'non-production'})}finally{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old}});
