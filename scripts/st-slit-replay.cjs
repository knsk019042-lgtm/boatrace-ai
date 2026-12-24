'use strict';
// Research only. No prediction, purchase or production persistence changes.
const {v5result}=require('../lib/free-compact-audit.cjs');
const PAIRS=[[3,2],[4,3],[5,4]];
const num=x=>typeof x==='number'||typeof x==='string'&&x.trim()!==''?Number(x):null;
const validST=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1;
const validCourse=x=>Number.isInteger(x)&&x>=1&&x<=6;
const raceKey=r=>[r.date,Number(r.stadium_number),Number(r.race_number)].join('/');
function capture(r,forecast,mode){
 if(!['offline-final-exhibition','prospective'].includes(mode))throw Error('explicit observation mode required');
 const a=forecast?.dailyCompactAudit,rows=forecast?.slit;
 if(!a||!Number.isFinite(a.time)||!Number.isFinite(a.close)||a.time>=a.close||a.close-a.time>420000||!Array.isArray(rows)||rows.length!==6||!Array.isArray(a.hole))return null;
 const lanes=rows.map(x=>x.lane),courses=rows.map(x=>x.course);
 if(new Set(lanes).size!==6||!lanes.every(validCourse)||new Set(courses).size!==6||!courses.every(validCourse))return null;
 return {version:1,mode,key:raceKey(r),time:a.time,close:a.close,hole:a.hole.slice(),boats:rows.map(x=>({lane:x.lane,course:x.course,st:validST(x.st)?x.st:null,method:x.method,n:x.n,id:r.racers?.[x.lane]?.number??null}))};
}
function compare(snapshot,r){
 if(!snapshot||snapshot.version!==1||!Array.isArray(snapshot.boats)||snapshot.boats.length!==6||new Set(snapshot.boats.map(b=>b.lane)).size!==6||!snapshot.boats.every(b=>validCourse(b.lane)&&validCourse(b.course))||!Array.isArray(snapshot.hole)||snapshot.key!==raceKey(r)||snapshot.close!==Date.parse(String(r.closed_at||'').replace(' ','T')+'+09:00'))return null;
 const result=v5result(r);
 if(result.status!=='settled'||result.resultKind!=='ordinary')return null;
 const boats=snapshot.boats.map(p=>{
  const b=r.result?.racers?.[p.lane],idOK=b&&p.id!=null&&(b.number==null||String(b.number)===String(p.id));
  const course=idOK?num(b.course_number):null,st=idOK?num(b.start_timing):null;
  return {...p,actualCourse:validCourse(course)?course:null,actualST:validST(st)?st:null,error:validST(p.st)&&validST(st)?st-p.st:null};
 });
 const by=new Map(boats.map(x=>[x.lane,x]));
 const good=x=>x.method==='履歴推定'&&x.n>=5&&validST(x.st);
 const pairs=PAIRS.map(([outer,inner])=>{
  const a=by.get(outer),b=by.get(inner),eligible=good(a)&&good(b)&&a.course===b.course+1;
  const predicted=eligible?b.st-a.st:null;
  const comparable=eligible&&a.actualCourse===a.course&&b.actualCourse===b.course&&validST(a.actualST)&&validST(b.actualST);
  const actual=comparable?b.actualST-a.actualST:null;
  const warned=eligible&&predicted>=.03-1e-9;
  return {outer,inner,predicted,actual,warned,comparable,actualWarning:comparable?actual>=.03-1e-9:null};
 });
 const warnings=pairs.filter(x=>x.warned);
 const warningStatus=!warnings.length?'none':warnings.some(x=>x.actualWarning===true)?'confirmed':warnings.every(x=>x.comparable)?'not-confirmed':'unknown';
 const eligible=boats.every(b=>validST(b.st)&&validST(b.actualST)&&b.course===b.actualCourse);
 const fastest=field=>{const min=Math.min(...boats.map(b=>b[field]));return boats.filter(b=>Math.abs(b[field]-min)<1e-9).map(b=>b.lane);};
 const fastestMatch=eligible?fastest('st').some(l=>fastest('actualST').includes(l)):null;
 return {key:snapshot.key,mode:snapshot.mode,hole:snapshot.hole.length>0,holeHit:snapshot.hole.length?snapshot.hole.includes(result.win):null,actualOrder:result.win,warningStatus,fastestMatch,boats,pairs};
}
function summarize(rows){
 const errors=rows.flatMap(x=>x.boats.map(b=>b.error).filter(Number.isFinite));
 const pairs=rows.flatMap(x=>x.pairs).filter(x=>x.comparable);
 const tp=pairs.filter(x=>x.warned&&x.actualWarning).length,fp=pairs.filter(x=>x.warned&&!x.actualWarning).length,fn=pairs.filter(x=>!x.warned&&x.actualWarning).length,tn=pairs.length-tp-fp-fn;
 const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
 const hole=rows.filter(x=>x.hole);
 const fastest=rows.filter(x=>typeof x.fastestMatch==='boolean');
 return {races:rows.length,boatSTCompared:errors.length,fastestCompared:fastest.length,fastestMatchRate:mean(fastest.map(x=>Number(x.fastestMatch))),maeSeconds:mean(errors.map(Math.abs)),relativeSTMaeSeconds:mean(pairs.map(x=>Math.abs(x.actual-x.predicted))),pairsCompared:pairs.length,warningPairs:{tp,fp,fn,tn,precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null},holeRaces:hole.length,holeWarningStatus:Object.fromEntries(['confirmed','not-confirmed','unknown','none'].map(k=>[k,hole.filter(x=>x.warningStatus===k).length])),holeHit:hole.filter(x=>x.holeHit).length};
}
async function replay(day){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(Date.parse(day+'T00:00:00Z')).toISOString().slice(0,10)!==day||day>=new Date(Date.now()+9*3600000).toISOString().slice(0,10))throw Error('completed historical day required');
 const {readDay}=require('../lib/free-compact-diagnostic.cjs'),{createModel}=require('../lib/free-compact-model.cjs');
 const dateAt=n=>new Date(Date.parse(day+'T00:00:00Z')-n*86400000).toISOString().slice(0,10);
 const days=[];for(let i=0;i<8;i+=3)days.push(...await Promise.all(Array.from({length:Math.min(3,8-i)},(_,j)=>readDay(dateAt(i+j)))));
 const model=createModel(day,days.slice(1).flat()),rows=[];let forecastCount=0;
 for(const original of days[0]){
  const {result,...input}=original;
  const close=Date.parse(String(input.closed_at||'').replace(' ','T')+'+09:00');
  if(!Number.isFinite(close))continue;
  const f=model.forecast(input,close-60000);
  if(!f)continue;
  forecastCount++;
  const s=capture(input,f,'offline-final-exhibition'),c=compare(s,original);
  if(c)rows.push(c);
 }
 return {kind:'offline-final-exhibition-replay-not-live-performance',day,sourceRaces:days[0].length,forecastCount,comparisonCount:rows.length,metadata:model.metadata,limitations:['Final exhibition data, not a verified deadline snapshot','Historical replay is not a recovered live prediction','Winning technique and causation are not established by ST alone'],summary:summarize(rows),rows};
}
module.exports={capture,compare,summarize,replay};
if(require.main===module)replay(process.argv[2]||'').then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1;});
