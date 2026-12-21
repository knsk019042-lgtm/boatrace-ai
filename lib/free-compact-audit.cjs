// Exact browser audit functions, kept in sync by the source parity test.
// This is NOT the prediction engine: q and rows must be supplied by the verified model.
'use strict';
const num=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
const v5valid=k=>typeof k==='string'&&/^[1-6]-[1-6]-[1-6]$/.test(k)&&new Set(k.split('-')).size===3;
const v5key=r=>[r.date,r.stadium_number,r.race_number].join('/');
const v5close=r=>{let s=r?.closed_at;return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/.test(s)?Date.parse(s.replace(' ','T')+'+09:00'):NaN};
const v8types=['exacta','trio','trifecta'];
function v15refundNotice(r){return !!((r?.result?.refunds||[]).length||/返還|欠場/.test(r?.result?.remarks||''))}

function order(r){if((r.result?.refunds||[]).length||/同着|返還|不成立/.test(r.result?.remarks||''))return null;let a=Object.entries(r.result?.racers||{}).filter(([i,b])=>+i>=1&&+i<=6&&[1,2,3].includes(b.place_number)).sort((x,y)=>x[1].place_number-y[1].place_number);return a.length===3&&a.every((b,i)=>b[1].place_number===i+1)?a.map(b=>+b[0]-1):null}

function v8normalize(type,k){let text=String(k??'').trim().normalize('NFKC').replace(/[－ー−=]/g,'-');if(type==='trio'&&/^[1-6]-[1-6]-[1-6]$/.test(text))text=text.split('-').sort().join('-');return text}

function v8valid(type,k){if(!v8types.includes(type)||typeof k!=='string')return false;let n=type==='exacta'?2:3,a=k.split('-');return a.length===n&&a.every(x=>/^[1-6]$/.test(x))&&new Set(a).size===n&&(type!=='trio'||a.join('-')===a.slice().sort().join('-'))}

function v8aggregate(q){let out={exacta:{},trio:{},trifecta:{}};for(let c of q.comb||[]){let a=c.key.split('-');if(!v8valid('trifecta',c.key)||!Number.isFinite(c.p)||c.p<0)continue;for(let t of v8types){let k=t==='exacta'?a.slice(0,2).join('-'):t==='trio'?a.slice().sort().join('-'):c.key;out[t][k]=(out[t][k]||0)+c.p}}return Object.fromEntries(v8types.map(t=>[t,Object.entries(out[t]).map(([key,p])=>({key,p})).sort((a,b)=>b.p-a.p||a.key.localeCompare(b.key))]))}

function v8payouts(r,win){if(!win)return {};let out={},a=win.split('-');for(let t of v8types){let key=t==='exacta'?a.slice(0,2).join('-'):t==='trio'?a.slice().sort().join('-'):win;let entries=r.result?.payouts?.[t];let x=Array.isArray(entries)?entries.find(x=>v8normalize(t,x.combination)===key):null;let amount=num(x?.amount);if(amount>0)out[t]={win:key,amount}}return out}

function v5result(r){let remarks=r.result?.remarks||'',refund=v15refundNotice(r),cancelled=/不成立|中止/.test(remarks),deadheat=/同着/.test(remarks);let entries=r.result?.payouts?.trifecta,valid=Array.isArray(entries)?entries.filter(x=>v8valid('trifecta',v8normalize('trifecta',x.combination))&&Number.isFinite(num(x.amount))&&num(x.amount)>0):[];let o=order(r),win=o?o.map(x=>x+1).join('-'):null;if(!win&&valid.length===1)win=v8normalize('trifecta',valid[0].combination);let pay=valid.length===1&&v8normalize('trifecta',valid[0].combination)===win?valid[0]:null;let amount=num(pay?.amount),resultKind=cancelled?'cancelled':deadheat||valid.length>1?'deadheat':refund?(win&&amount>0?'refund-finished':'refund-pending'):win&&amount>0?'ordinary':'pending',status=['cancelled','deadheat','refund-finished'].includes(resultKind)?'excluded':resultKind==='ordinary'?'settled':'waiting';return {win,amount:amount>0?amount:null,payouts:v8payouts(r,win),status,resultKind,refundNotice:refund,close:r.closed_at||'',reason:resultKind==='cancelled'?'中止・不成立':resultKind==='deadheat'?'同着・複数払戻':refund?'欠場・返還情報あり（精算は公式確認）':'',recorded:new Date().toISOString()}}

function v61conditional(q){
 if(!Array.isArray(q?.comb)||q.comb.length!==120||!Array.isArray(q.p)||q.p.length!==6||q.p.some(p=>!Number.isFinite(p)||p<0||p>1))return null;
 const seen=new Set(),first=Array(6).fill(0);
 for(const c of q.comb){
  if(!v5valid(c?.key)||seen.has(c.key)||!Number.isFinite(c.p)||c.p<0||c.p>1)return null;
  seen.add(c.key);first[Number(c.key[0])-1]+=c.p;
 }
 if(Math.abs(first.reduce((a,b)=>a+b,0)-1)>1e-8||first.some((p,i)=>Math.abs(p-q.p[i])>1e-8))return null;
 const favorite=q.p.indexOf(Math.max(...q.p))+1,others=q.comb.filter(c=>Number(c.key[0])!==favorite),mass=others.reduce((a,b)=>a+b.p,0);
 const items=mass>1e-12?others.filter(c=>c.p>0).sort((a,b)=>b.p-a.p||a.key.localeCompare(b.key)).slice(0,3).map(c=>({key:c.key,p:c.p,conditional:c.p/mass})):[];
 return {favorite,mass,items,tied:q.p.filter(p=>p===q.p[favorite-1]).length>1};
}

function solPatternKeys(pattern){
 const g=pattern.split('-'),keys=new Set();if(g.length!==3)return [];
 for(const a of g[0])for(const b of g[1])for(const c of g[2])if(new Set([a,b,c]).size===3&&[a,b,c].every(x=>/^[1-6]$/.test(x)))keys.add([a,b,c].join('-'));return [...keys].sort();
}

function solPatternWarningLevel(gap){
 if(!Number.isFinite(gap))return '判定保留';
 return gap>=.05-1e-9?'強警報':gap>=.03-1e-9?'警報':gap>=.02-1e-9?'注意':'警報なし';
}

function solPatternWarnings(rows){
 if(!Array.isArray(rows)||rows.length!==6||new Set(rows.map(x=>x.course)).size!==6||rows.some(x=>!Number.isInteger(x.course)||x.course<1||x.course>6))return ['展示進入未確認・判定保留'];
 const by=new Map(rows.map(x=>[x.lane,x])),good=x=>x&&x.method==='履歴推定'&&x.n>=5&&Number.isFinite(x.st)&&x.st>=0&&x.st<=1,out=[];
 for(const [outer,inner,label] of [[4,3,'4号艇捲り警戒'],[3,2,'3号艇攻め・捲り差し警戒'],[5,4,'5号艇攻め・捲り差し警戒']]){
  const a=by.get(outer),b=by.get(inner);
  if(!good(a)||!good(b)||a.course!==b.course+1){out.push(label+'：履歴不足または進入変更・保留');continue}
  const gap=b.st-a.st;out.push(label+'：'+solPatternWarningLevel(gap)+'（'+outer+'号艇の先行差 '+gap.toFixed(3)+'秒）');
 }
 const a=by.get(4),b=by.get(5),c=by.get(3);
 if(good(a)&&good(b)&&good(c)&&a.course===c.course+1&&b.course===a.course+1&&c.st-a.st>=.03-1e-9&&b.st-a.st<=.03+1e-9)out.push('4号艇の攻めに伴う5号艇浮上：試験警戒（3艇の相対ST条件）');
 return out;
}

function solWarningHolePicks(q,favorite,main,rows){
 if(!Array.isArray(q?.comb)||!Array.isArray(rows))return [];
 const warnings=solPatternWarnings(rows),active=lane=>warnings.some(msg=>msg.startsWith(lane+'号艇')&&/：(強警報|警報)（/.test(msg));
 const labels=new Map();
 const add=(pattern,reason)=>{for(const key of solPatternKeys(pattern)){if(!labels.has(key))labels.set(key,reason)}};
 if(active(4))add('4-56-1456','4号艇捲り警報');
 if(active(3))add('3-14-1456','3号艇攻め警報');
 if(active(5))add('5-14-1456','5号艇攻め警報');
 if(active(4)&&warnings.some(msg=>msg.startsWith('4号艇の攻めに伴う5号艇浮上：試験警戒')))add('5-14-1456','4号艇攻め・5号艇浮上（試験警戒）');
 return q.comb.filter(x=>labels.has(x.key)&&Number(x.key[0])!==favorite&&!main.has(x.key)&&Number.isFinite(x.p)&&x.p>0)
  .sort((a,b)=>b.p-a.p||a.key.localeCompare(b.key)).slice(0,4).map(x=>({...x,warningReason:labels.get(x.key)}));
}

function solWarningHoleSnapshot(q,favorite,main,rows,now,close){
 if(!Number.isFinite(now)||!Number.isFinite(close)||close-now<=0||close-now>420000)return null;
 const warnings=solPatternWarnings(rows);
 const picks=solWarningHolePicks(q,favorite,main,rows).map(x=>({key:x.key,p:x.p,reason:x.warningReason}));
 return {version:'slit-hole-4-v1',time:now,close,warnings,picks};
}

function solDailyCompactSnapshot(r,main,audit){
 const e=r.preview?.racers||{},course=[1,2,3,4,5,6].map(i=>num(e[i]?.course_number));
 if(new Set(course).size!==6||course.some(c=>!Number.isInteger(c)||c<1||c>6)||![1,2,3,4,5,6].every(i=>num(e[i]?.exhibition_time)>0&&num(e[i]?.start_timing)!==null))return null;
 const keys=main.map(x=>x.key),holes=audit.picks.map(x=>x.key);
 if(keys.length!==4||new Set(keys).size!==4||!keys.every(v5valid)||holes.length>4||new Set(holes).size!==holes.length||!holes.every(k=>v5valid(k)&&!keys.includes(k)))return null;
 return {version:'compact-daily-v1',time:audit.time,close:audit.close,main:keys,hole:holes};
}

function solDailyCompactStats(pred,results,take){
 const group=()=>({races:0,hits:0,cost:0,returned:0});
 const make=()=>({total:0,observed:0,missing:0,empty:0,pending:0,excluded:0,main:group(),hole:group()});
 const all=make(),days={};
 const keys=new Set([...Object.keys(pred||{}),...Object.keys(results||{})]);
 const valid=(a)=>a?.version==='compact-daily-v1'&&Number.isFinite(a.time)&&Number.isFinite(a.close)&&a.close-a.time>0&&a.close-a.time<=420000&&Array.isArray(a.main)&&a.main.length===4&&new Set(a.main).size===4&&a.main.every(v5valid)&&Array.isArray(a.hole)&&a.hole.length<=4&&new Set(a.hole).size===a.hole.length&&a.hole.every(k=>v5valid(k)&&!a.main.includes(k));
 const add=(g,picks,r)=>{g.races++;g.cost+=picks.length*100;const hit=picks.includes(r.win);g.hits+=Number(hit);g.returned+=hit?r.amount:0;};
 for(const key of keys){
  if(!/^\d{4}-\d{2}-\d{2}\/\d{1,2}\/\d{1,2}$/.test(key)||!take(key))continue;
  const a=pred[key]?.dailyCompactAudit,r=results[key],day=key.slice(0,10),d=days[day]??(days[day]=make());
  for(const g of [all,d]){
   g.total++;
   if(!valid(a)){g.missing++;continue;}
   g.observed++;if(!a.hole.length)g.empty++;
   if(!r||r.status==='waiting'){g.pending++;continue;}
   if(r.status!=='settled'||r.resultKind!=='ordinary'||v5close({closed_at:r.close})!==a.close||!v5valid(r.win)||!Number.isFinite(r.amount)||r.amount<=0||!Number.isFinite(Date.parse(r.recorded))||Date.parse(r.recorded)<=a.time){g.excluded++;continue;}
   add(g.main,a.main,r);if(a.hole.length)add(g.hole,a.hole,r);
  }
 }
 return {all,days};
}

function makeAudit(r,q,rows,now=Date.now()){
 const close=v5close(r);
 if(!Number.isFinite(now)||!Number.isFinite(close)||close-now<=0||close-now>420000)return null;
 if(!r?.date||r.date!==new Date(close+9*3600000).toISOString().slice(0,10)||!Number.isInteger(Number(r.stadium_number))||Number(r.stadium_number)<1||Number(r.stadium_number)>24||!Number.isInteger(Number(r.race_number))||Number(r.race_number)<1||Number(r.race_number)>12)return null;
 if(v15refundNotice(r)||/同着|不成立|中止/.test(r.result?.remarks||'')||r.result?.payouts?.trifecta?.length||order(r)||[1,2,3,4,5,6].some(i=>num(r.result?.racers?.[i]?.place_number)>0))return null;
 if(![1,2,3,4,5,6].every(i=>r.racers?.[i]?.name))return null;
 const a=v61conditional(q);if(!a)return null;
 const main=v8aggregate(q).trifecta.slice(0,4);
 const audit=solWarningHoleSnapshot(q,a.favorite,new Set(main.map(x=>x.key)),rows,now,close);
 if(!audit)return null;
 const dailyCompactAudit=solDailyCompactSnapshot(r,main,audit);
 return dailyCompactAudit?{key:v5key(r),dailyCompactAudit}:null;
}
module.exports={makeAudit,v5result,solDailyCompactStats,v15refundNotice,order,v8normalize,v8valid,v8aggregate,v8payouts,v61conditional,solPatternKeys,solPatternWarningLevel,solPatternWarnings,solWarningHolePicks,solWarningHoleSnapshot,solDailyCompactSnapshot};
