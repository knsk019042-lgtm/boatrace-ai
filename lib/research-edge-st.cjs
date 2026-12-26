'use strict';
// Retrospective ST measurement only. Never changes probabilities, picks or warnings.
const {v5result}=require('./research-edge-audit.cjs');
const num=v=>typeof v==='number'&&Number.isFinite(v)?v:typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const validST=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1;
const identity=v=>/^[0-9]+$/.test(String(v??''))&&Number(v)>0?String(v):null;
const courses=a=>a.length===6&&a.every(x=>Number.isInteger(x)&&x>=1&&x<=6)&&new Set(a).size===6;
const round=x=>Math.round(x*1000000)/1000000;
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const range=a=>round(Math.max(...a)-Math.min(...a));
const fastest=a=>a.flatMap((x,i)=>Math.abs(x-Math.min(...a))<1e-9?[i+1]:[]);
const key=r=>[r.date,Number(r.stadium_number),Number(r.race_number)].join('/');
const close=r=>typeof r?.closed_at==='string'&&/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/.test(r.closed_at)?Date.parse(r.closed_at.replace(' ','T')+'+09:00'):NaN;
const methods=new Set(['履歴推定','公表平均','未取得']);
function snapshot(r,rows,audit){
 if(!audit||!Number.isFinite(audit.time)||!Number.isFinite(audit.close)||audit.close!==close(r)||audit.close-audit.time<=0||audit.close-audit.time>420000||!Array.isArray(rows)||rows.length!==6)return null;
 const byLane=new Map(rows.map(x=>[x?.lane,x]));
 if(byLane.size!==6)return null;
 const boats=Array.from({length:6},(_,i)=>{
  const lane=i+1,x=byLane.get(lane),id=identity(r.racers?.[lane]?.number),course=num(r.preview?.racers?.[lane]?.course_number);
  if(!x||!id||x.course!==course||!methods.has(x.method)||!Number.isInteger(x.n)||x.n<0)return null;
  const predicted=validST(x.st)?x.st:null;
  if((predicted===null)!==(x.method==='未取得'))return null;
  return {lane,id,course,predicted,method:x.method,n:x.n};
 });
 if(boats.some(x=>!x)||new Set(boats.map(x=>x.id)).size!==6||!courses(boats.map(x=>x.course)))return null;
 return {version:'slit-observation-v1',key:key(r),time:audit.time,close:audit.close,boats};
}
function evaluate(audit,r,threshold=.10){
 if(!Number.isFinite(threshold)||threshold<=0||threshold>1)throw Error('invalid spread threshold');
 const s=audit?.stResearch;
 if(!s)return {status:'missing-prediction'};
 if(s.version!=='slit-observation-v1'||s.key!==key(r)||s.time!==audit.time||s.close!==audit.close||!Number.isFinite(s.time)||!Number.isFinite(s.close)||s.close!==close(r)||s.close-s.time<=0||s.close-s.time>420000||!Array.isArray(s.boats)||s.boats.length!==6||!courses(s.boats.map(x=>x?.course))||s.boats.some((x,i)=>x.lane!==i+1||!identity(x.id)||!methods.has(x.method)||!Number.isInteger(x.n)||x.n<0||(x.predicted===null)!==(x.method==='未取得')||(x.predicted!==null&&!validST(x.predicted)))||new Set(s.boats.map(x=>x.id)).size!==6)return {status:'invalid-snapshot'};
 const result=v5result(r);
 if(result.status==='waiting')return {status:'pending'};
 if(result.status!=='settled'||result.resultKind!=='ordinary')return {status:'excluded-result'};
 const observed=s.boats.map(x=>{
  const p=r.racers?.[x.lane],b=r.result?.racers?.[x.lane];
  if(identity(p?.number)!==x.id||!b||(b.number!=null&&identity(b.number)!==x.id))return null;
  return {...x,actualCourse:num(b.course_number),actual:num(b.start_timing)};
 });
 if(observed.some(x=>!x))return {status:'identity-mismatch'};
 if(!courses(observed.map(x=>x.actualCourse)))return {status:'missing-actual-course'};
 if(observed.some(x=>!validST(x.actual)))return {status:'missing-or-abnormal-actual-st'};
 const actual=observed.map(x=>x.actual),actualSpread=range(actual);
 if(observed.some(x=>x.course!==x.actualCourse))return {status:'course-changed',actualSpread,boats:observed};
 if(observed.some(x=>!validST(x.predicted)))return {status:'incomplete-prediction',actualSpread,boats:observed};
 const p=observed.map(x=>x.predicted),predictedSpread=range(p);
 const byCourse=observed.slice().sort((a,b)=>a.course-b.course);
 const pairs=byCourse.slice(1).map((b,i)=>{
  const a=byCourse[i],predictedGap=round(a.predicted-b.predicted),actualGap=round(a.actual-b.actual);
  return {inner:a.lane,outer:b.lane,predictedGap,actualGap,error:round(predictedGap-actualGap)};
 });
 const predictedWide=predictedSpread>=threshold,actualWide=actualSpread>=threshold;
 const predictedFastest=fastest(p),actualFastest=fastest(actual);
 return {status:'matched',threshold,actualSpread,predictedSpread,spreadError:round(predictedSpread-actualSpread),
  spreadClass:predictedWide?(actualWide?'wide-wide':'wide-narrow'):(actualWide?'narrow-wide':'narrow-narrow'),
  predictedFastest,actualFastest,fastestExact:predictedFastest.join(',')===actualFastest.join(','),
  mae:round(mean(p.map((v,i)=>Math.abs(v-actual[i])))),
  centeredMae:round(mean(p.map((v,i)=>Math.abs((v-mean(p))-(actual[i]-mean(actual)))))),
  adjacentMae:round(mean(pairs.map(x=>Math.abs(x.error)))),
  historyOnly:observed.every(x=>x.method==='履歴推定'&&x.n>=5),pairs,boats:observed};
}
module.exports={snapshot,evaluate};
