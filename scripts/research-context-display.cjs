'use strict';
// Research-only: no live writes. Keep seven-day probability model and ST rows unchanged.
const {readDay}=require('../lib/free-compact-diagnostic.cjs'),{createModel}=require('../lib/free-compact-model.cjs'),{buildContextCache,packContextCache,unpackContextCache}=require('../lib/free-context-cache.cjs');
const assert=require('node:assert/strict');
async function run(){const day='2026-12-25',dates=Array.from({length:31},(_,i)=>new Date(Date.parse(day+'T00:00:00Z')-i*86400000).toISOString().slice(0,10)),data=[];
for(let i=0;i<dates.length;i+=3)data.push(...await Promise.all(dates.slice(i,i+3).map(d=>readDay(d))));
const history=data.slice(1,8).flat(),cache=unpackContextCache(day,JSON.parse(JSON.stringify(packContextCache(day,buildContextCache(day,new Map(dates.slice(1).map((d,i)=>[d,data[i+1]])))))));
const base=createModel(day,history,{},null,{traits:true}),full=createModel(day,data.slice(1).flat(),{},null,{traits:true}),candidate=createModel(day,history,{},cache,{traits:true,displayOnly:true});
assert.deepEqual(candidate.metadata,base.metadata);
let paired=0,coreEqual=0,traitEqual=0,changed=0,traitRows=0,baseTraitRows=0;
for(const {result,...r} of data[0]){const at=Date.parse(String(r.closed_at||'').replace(' ','T')+'+09:00')-60000;if(!Number.isFinite(at))continue;
const a=base.forecast(r,at),b=candidate.forecast(r,at),c=full.forecast(r,at);if(!a||!b||!c)continue;paired++;
const extract=x=>{const {researchTraits,...rest}=x.dailyCompactAudit;return {...x,dailyCompactAudit:rest}};
const ta=a.dailyCompactAudit.researchTraits,tb=b.dailyCompactAudit.researchTraits,tc=c.dailyCompactAudit.researchTraits;
coreEqual+=Number(JSON.stringify(extract(a))===JSON.stringify(extract(b)));
traitEqual+=Number(JSON.stringify(tb)===JSON.stringify(tc));changed+=Number(JSON.stringify(ta)!==JSON.stringify(tb));
traitRows+=tb.reduce((n,x)=>n+x.comments.length,0);baseTraitRows+=ta.reduce((n,x)=>n+x.comments.length,0);
}
console.log('DISPLAY_RESULT '+JSON.stringify({day,paired,coreEqual,traitEqual,changed,traitRows,baseTraitRows,metadata:candidate.metadata}));
if(!paired||paired!==coreEqual||paired!==traitEqual)throw Error('display isolation or reference mismatch');
}
run().catch(e=>{console.error(e.message);process.exitCode=1});