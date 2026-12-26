'use strict';
// Offline only. No database, writes, or live predictions.
const {createModel}=require('./free-compact-model.cjs');
const {readDay}=require('./free-compact-diagnostic.cjs');
const {v5result}=require('./free-compact-audit.cjs');
const dateAt=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const same=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
async function compareContext(day,fetcher=fetch){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||dateAt(day,0)!==day||day>=new Date(Date.now()+9*3600000).toISOString().slice(0,10))throw Error('completed evaluation date required');
 const dates=Array.from({length:31},(_,i)=>dateAt(day,-i)),data=[],start=Date.now();
 for(let i=0;i<dates.length;i+=3)data.push(...await Promise.all(dates.slice(i,i+3).map(d=>readDay(d,fetcher))));
 const downloadMs=Date.now()-start,t=Date.now(),a=createModel(day,data.slice(1,8).flat()),train7Ms=Date.now()-t,u=Date.now(),b=createModel(day,data.slice(1).flat()),train30Ms=Date.now()-u;
 if(a.metadata.contextDays!==7||b.metadata.contextDays!==30||a.metadata.trainingRaces!==b.metadata.trainingRaces)throw Error('incomplete context or unequal base training');
 let paired=0,excluded=0,mainSame=0,holeSame=0,stCount=0,stSame=0,stAbs=0,ctxCount=0,ctxSame=0,ctxAbs=0,settled=0,loss7=0,loss30=0;
 const at=Date.now();
 for(const original of data[0]){
  const result=v5result(original);if(result.status!=='settled'||result.resultKind!=='ordinary'){excluded++;continue}
  const {result:unused,...r}=original,close=Date.parse(String(r.closed_at||'').replace(' ','T')+'+09:00');
  if(!Number.isFinite(close))continue;
  const x=a.forecast(r,close-60000),y=b.forecast(r,close-60000);if(!x||!y)continue;
  paired++;mainSame+=Number(same(x.dailyCompactAudit.main,y.dailyCompactAudit.main));holeSame+=Number(same(x.dailyCompactAudit.hole,y.dailyCompactAudit.hole));
  for(const p of x.slit){const q=y.slit.find(z=>z.lane===p.lane);if(!q)continue;if(Number.isFinite(p.st)&&Number.isFinite(q.st)){stCount++;stAbs+=Math.abs(p.st-q.st);stSame+=Number(p.st===q.st)}if(Number.isFinite(p.context)&&Number.isFinite(q.context)){ctxCount++;ctxAbs+=Math.abs(p.context-q.context);ctxSame+=Number(p.context===q.context)}}
  const p=x.q.comb.find(z=>z.key===result.win)?.p,q=y.q.comb.find(z=>z.key===result.win)?.p;
  if(Number.isFinite(p)&&Number.isFinite(q)){settled++;loss7-=Math.log(Math.max(1e-12,p));loss30-=Math.log(Math.max(1e-12,q))}
 }
 if(!paired||!settled)throw Error('no comparable completed races');
 return {kind:'offline-final-exhibition-not-live-performance',day,historyDays:30,total:data[0].length,excluded,paired,settled,mainSame,holeSame,stCount,stSame,meanAbsST:stCount?stAbs/stCount:null,ctxCount,ctxSame,meanAbsContextST:ctxCount?ctxAbs/ctxCount:null,logLoss7:loss7/settled,logLoss30:loss30/settled,downloadMs,train7Ms,train30Ms,compareMs:Date.now()-at,metadata7:a.metadata,metadata30:b.metadata};
}
module.exports={compareContext};
if(require.main===module)compareContext(process.argv[2]||dateAt(new Date(Date.now()+9*3600000).toISOString().slice(0,10),-1)).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{console.error(e.message);process.exitCode=1});
