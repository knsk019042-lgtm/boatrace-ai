'use strict';
// Exact automatic browser forecast calculations with isolated server history.
// Not the manual forecast screen; no manual adjustments, odds or purchase logic.
const C=require('./research-edge-audit.cjs');
const ST=require('./research-edge-st.cjs');
const num=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);const val=(v,d)=>num(v)??d;const fmt=(v,d=2)=>num(v)===null?'—':Number(v).toFixed(d);const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const W0=[1.25,.38,.12,.23,.16,.15,.21,.08,.13,.11,.06,-.12,.03,.06,-.05,.03,-.04,.02];
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);function expWeights(x,w){let s=x.map(a=>dot(a,w)),m=Math.max(...s);return s.map(v=>Math.exp(clamp(v-m,-40,0)))}
const v5key=r=>[r.date,r.stadium_number,r.race_number].join('/');
const v7date=(day,n)=>{let d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const {validateContextCache}=require('./free-context-cache.cjs');
function solSlitTraitLines(history,context,venue,conditions,habit,wx,windLabel){
 const validST=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1,validEx=x=>typeof x==='number'&&Number.isFinite(x)&&x>=-1&&x<=1;
 const mean=a=>a.reduce((s,x)=>s+x.st,0)/a.length,fmt=x=>x.toFixed(3),lines=[];
 const add=(short,detail)=>lines.push({short,detail});
 const pair=history.filter(x=>validST(x.st)&&validEx(x.ex)),band=x=>x<0?'F':x<=.10?'早め':x>=.20?'遅め':'中間';
 if(validEx(conditions.ex)){
  const b=band(conditions.ex),group=pair.filter(x=>band(x.ex)===b);
  if(group.length>=4&&b!=='F'){
   const delta=group.reduce((s,x)=>s+x.st-x.ex,0)/group.length,slow=group.filter(x=>x.st>x.ex+1e-6).length,fast=group.filter(x=>x.st<x.ex-1e-6).length;
   if(delta>=.03-1e-9&&slow/group.length>=.75)add('展示'+b+'・本番は展示より遅め','本番平均'+fmt(mean(group))+'秒、展示との差 +'+fmt(delta)+'秒（'+slow+'/'+group.length+'走で遅い）');
   else if(delta<=-.03+1e-9&&fast/group.length>=.75)add('展示'+b+'・本番は展示より早め','本番平均'+fmt(mean(group))+'秒、展示との差 −'+fmt(-delta)+'秒（'+fast+'/'+group.length+'走で早い）');
  }
  if(b==='F'){const other=pair.filter(x=>x.ex>=0);if(group.length>=4&&other.length>=4){const d=mean(group)-mean(other);if(Math.abs(d)>=.02-1e-9)add('展示F時の本番ST'+(d>0?'遅め':'早め'),'正常展示との本番平均差 '+fmt(Math.abs(d))+'秒（'+group.length+'対'+other.length+'走）');}}
 }
 const valid=context.filter(x=>validST(x.st)),local=valid.filter(x=>x.v===venue);
 const compare=(label,base,test,other,scope)=>{
  const a=base.filter(test),b=base.filter(other);if(a.length<4||b.length<4)return null;
  const d=mean(a)-mean(b);return {d,a:a.length,b:b.length,scope,label};
 };
 const emit=z=>{if(z&&Math.abs(z.d)>=.02-1e-9)add(z.label+(z.d>0?'遅め':'早め'),z.scope+'：他条件より平均'+fmt(Math.abs(z.d))+'秒'+(z.d>0?'遅い':'早い')+'（'+z.a+'対'+z.b+'走）')};
 const compareContext=(label,test,other)=>emit(compare(label,local,test,other,'当地')||compare(label,valid,test,other,'全場'));
 const direction=x=>{const p=x.p;if(!p||!Number.isFinite(p.w)||p.w<0||p.w>30)return '不明';if(p.w===0)return '無風';const d=windLabel(p.d);return ['追い風','向かい風','横風'].includes(d)?d:'不明'};
 const wind=conditions.wind;
 if(['向かい風','追い風','横風','無風'].includes(wind))compareContext(wind+'でST',x=>direction(x)===wind,x=>direction(x)!=='不明'&&direction(x)!==wind);
 const dn=conditions.day,first=x=>x.dn===1,later=x=>Number.isInteger(x.dn)&&x.dn>=2;
 if(Number.isInteger(dn)&&dn>=1)compareContext(dn===1?'初日スタート':'2日目以降スタート',dn===1?first:later,dn===1?later:first);
 if(Number.isFinite(conditions.wave)&&conditions.wave>=0&&conditions.wave<=100){
  const b=Math.floor(conditions.wave/3),known=x=>Number.isFinite(x.p?.h)&&x.p.h>=0&&x.p.h<=100,test=x=>known(x)&&Math.floor(x.p.h/3)===b;
  compareContext('波高'+b*3+'〜'+Math.min(100,b*3+2)+'cmでST',test,x=>known(x)&&!test(x));
 }
 const course=conditions.course;
 if(Number.isInteger(course)&&course>=1&&course<=6){
  const known=x=>Number.isInteger(x.c)&&x.c>=1&&x.c<=6&&validST(x.st);
  emit(compare(course+'コースST',history.filter(known),x=>x.c===course,x=>x.c!==course,'過去7日・本人の他コース比'));
  const a=history.filter(x=>x.c===course&&Number.isInteger(x.p)&&x.p>=1&&x.p<=6),base=conditions.courseBase;
  if(a.length>=5&&Number.isFinite(base)&&base>=0&&base<=1){const top=a.filter(x=>x.p<=3).length,rate=top/a.length;if(rate-base>=.20-1e-9)add(course+'コース3連対多め','過去7日：'+top+'/'+a.length+'走、同コース全体 '+Math.round(base*100)+'%（参考比較）');}
 }
 return lines;
}
function createModel(day,history,periods={},contextCache=null,options={}){
 const v7eligible=r=>!v15refundNotice(r)&&[1,2,3,4,5,6].every(i=>r.racers?.[i]?.name);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Array.isArray(history))throw Error('invalid training input');
 const jst=()=>day, v9period=new Map(),v9days=new Map(),recentRaces=new Map(),v7models=new Map();
 function v15refundNotice(r){return !!((r?.result?.refunds||[]).length||/返還|欠場/.test(r?.result?.remarks||''))}
function order(r){if((r.result?.refunds||[]).length||/同着|返還|不成立/.test(r.result?.remarks||''))return null;let a=Object.entries(r.result?.racers||{}).filter(([i,b])=>+i>=1&&+i<=6&&[1,2,3].includes(b.place_number)).sort((x,y)=>x[1].place_number-y[1].place_number);return a.length===3&&a.every((b,i)=>b[1].place_number===i+1)?a.map(b=>+b[0]-1):null}
function v9courses(r,e){let raw=e||r.preview?.racers||{},out={},used=new Set(),known=0;for(let i=1;i<=6;i++){let c=num(raw[i]?.course_number);if(Number.isInteger(c)&&c>=1&&c<=6&&!used.has(c)){out[i]=c;used.add(c);known++}}let free=[1,2,3,4,5,6].filter(c=>!used.has(c));for(let i=1;i<=6;i++)if(!out[i]){let j=free.indexOf(i);out[i]=free.splice(j>=0?j:0,1)[0]}return {out,known}}
function feature(r,edits=null){let all=[],entry=v9courses(r,edits).out;for(let i=1;i<=6;i++){let a=r.racers?.[i]||{},p=r.preview?.racers?.[i]||{},e=edits?.[i]||p;let co=num(e.course_number),ex=num(e.exhibition_time),st=num(e.start_timing);let has=co!==null&&ex!==null&&st!==null;all.push({i,a,co,ex,st,has,fly:edits?e.flying_count:a.flying_count,tilt:e.tilt_adjustment})}let mean=all.filter(b=>b.ex!==null);mean=mean.length?mean.reduce((s,b)=>s+b.ex,0)/mean.length:6.8;return all.map(b=>{let a=b.a,c=entry[b.i],st=b.st;return [Number(c===1), (val(a.national_win_rate,5)-5)/2,(val(a.local_win_rate,5)-5)/2,(val(a.motor_top_2_percent,33)-33)/20,(.17-val(a.average_start_timing,.17))/.08,(3.5-c)/2.5,(mean-(b.ex??mean))/.15,st===null?0:(.15-Math.max(st,0))/.15,Number(st!==null&&st<0),Number(b.has),Number(b.i===1),clamp(val(b.fly,0),0,3),clamp(val(b.tilt,0),-.5,3),clamp(val(b.tilt,0),-.5,3)*Number(c>=4),Number(c===1)*clamp(val(r.preview?.wave_height,0)/10,0,2),Number(c===1)*clamp(val(r.preview?.wind_speed,0)/5,0,2)*Number(windName(r.preview?.wind_direction_number)==="追い風"),Number(c===1)*clamp(val(r.preview?.wind_speed,0)/5,0,2)*Number(windName(r.preview?.wind_direction_number)==="向かい風"),Number(c===1)*clamp(val(r.preview?.wind_speed,0)/5,0,2)*Number(windName(r.preview?.wind_direction_number)==="横風") ]})}
function probabilities(x,w,adj=null){let e=expWeights(x,w).map((v,i)=>v*Math.exp(adj?.[i]||0)),sum=e.reduce((a,b)=>a+b,0),p=e.map(v=>v/sum),comb=[];for(let i=0;i<6;i++)for(let j=0;j<6;j++)if(i!==j)for(let k=0;k<6;k++)if(k!==i&&k!==j){let d2=e.reduce((s,v,t)=>s+(t===i?0:v),0),d3=e.reduce((s,v,t)=>s+(t===i||t===j?0:v),0);comb.push({key:[i+1,j+1,k+1].join('-'),p:p[i]*e[j]/d2*e[k]/d3})}comb.sort((a,b)=>b.p-a.p);return {p,comb}}
function windName(v){v=num(v);return v===null?'不明':v===17?'無風':v>=3&&v<=7?'追い風':v>=11&&v<=15?'向かい風':v>=1&&v<=16?'横風':'不明'}
function v9collect(r){if(!r?.date||r.date>=jst()||!r.stadium_number)return;let k=r.date+'/'+r.stadium_number,day=v9days.get(k)||new Map();if(day.has(r.race_number))return;let items=[];if(!order(r))return;for(let i=1;i<=6;i++){let m=num(r.racers?.[i]?.motor_number),p=num(r.result?.racers?.[i]?.place_number);if(m>0&&p>=1&&p<=6)items.push({m,p})}if(items.length){day.set(r.race_number,items);v9days.set(k,day)}}
function v9motorStats(r,i){let start=v9period.get(String(r.stadium_number)),m=num(r.racers?.[i]?.motor_number),n=0,h=0,n30=0,h30=0,loaded=0,from=null;let cutoff=v7date(r.date,-30),min=v7date(r.date,-365);if(!start||!m||start>=r.date)return {n,h,n30,h30,loaded,from,start};for(let [k,day] of v9days){let [d,v]=k.split('/');if(v!==String(r.stadium_number)||d<start||d<min||d>=r.date)continue;loaded++;if(!from||d<from)from=d;for(let items of day.values())for(let x of items)if(x.m===m){n++;h+=Number(x.p<=2);if(d>=cutoff){n30++;h30+=Number(x.p<=2)}}}return {n,h,n30,h30,loaded,from,start}}
function v9extra(r,i,e={},manual=false,officialCapture=null){let h=v9motorStats(r,i),a=r.racers?.[i]||{},items=[];if(h.n>=10){let base=val(a.motor_top_2_percent,33)/100;let rate=(h.h+10*base)/(h.n+10);items.push({label:'同一使用期・履歴2連率',value:.16*clamp((rate-base)/.20,-1,1)});if(h.n30>=5){let recent=(h.h30+5*rate)/(h.n30+5);items.push({label:'直近30日のモーター傾向',value:.12*clamp((recent-rate)/.20,-1,1)})}}if(manual){let deep=val(e.deep,0),rating=val(e.commentRating,0);if(deep>0&&v9courses(r,edits()).out[i]<=3)items.push({label:'深い進入（手入力）',value:-.14*deep});if(rating)items.push({label:'選手コメントの手動評価',value:.10*rating});const official=omuraLiveAdjustment(r,i,e);if(officialCapture)officialCapture[i-1]=official;if(official)items.push({label:'大村公式評価 '+official.score+'/7（試験・未検証）',value:official.value})}return items}
function v9adjust(r,e,manual=false,officialCapture=null){return Array.from({length:6},(_,j)=>v9extra(r,j+1,e?.[j+1],manual,officialCapture).reduce((a,b)=>a+b.value,0))}
function collectRecent(r){if(!r.date||r.date>=jst())return;let key=[r.date,r.stadium_number,r.race_number].join('/');if(recentRaces.has(key))return;let items=[];for(let i=1;i<=6;i++){let a=r.racers?.[i],b=r.result?.racers?.[i];if(!a?.number||!b)continue;let st=num(b.start_timing),place=num(b.place_number);if(st!==null||place!==null)items.push({id:String(a.number),st,place:place>=1&&place<=6?place:null})}if(items.length)recentRaces.set(key,{date:r.date,close:r.closed_at||r.date,items})}
function v10recent(id,date){let a=[],from=v7date(date,-7);if(id)for(let r of recentRaces.values())if(r.date>=from&&r.date<date)a.push(...r.items.filter(b=>b.id===String(id)).map(b=>({...b,close:r.close})));a.sort((x,y)=>y.close.localeCompare(x.close));a=a.slice(0,20);let st=a.map(b=>b.st).filter(x=>x!==null&&x>=0&&x<=1),pl=a.map(b=>b.place).filter(x=>x!==null);let avg=x=>x.length?x.reduce((t,v)=>t+v,0)/x.length:null,m=avg(st);return {nST:st.length,meanST:m,sd:st.length>1?Math.sqrt(st.reduce((t,v)=>t+(v-m)**2,0)/(st.length-1)):null,nPlace:pl.length,meanPlace:avg(pl)}}
function v10form(r,i){let a=r.racers?.[i]||{},h=v10recent(a.number,r.date),f=0;if(h.nST>=5){f+=.10*clamp((val(a.average_start_timing,.17)-h.meanST)/.08,-1,1);f-=.12*clamp((h.sd-.05)/.05,-1,2)}if(h.nPlace>=5)f+=.12*clamp((3.5-h.meanPlace)/2,-1,1);return f}
function v10formVector(r){return Array.from({length:6},(_,i)=>v10form(r,i+1))}
function v10select(rows){let days=[...new Set(rows.map(r=>r.date))].sort();if(days.length<3)return {use:false,n:0};let cut=days[days.length-1],tr=rows.filter(r=>r.date<cut),te=rows.filter(r=>r.date===cut);if(tr.length<50||te.length<50)return {use:false,n:te.length};let w=v7train(tr),a=0,b=0;for(let r of te){let q=probabilities(r.x,w),z=probabilities(r.x,w,v10formVector(r.raw));a-=Math.log(Math.max(q.p[r.o[0]],1e-12));b-=Math.log(Math.max(z.p[r.o[0]],1e-12))}a/=te.length;b/=te.length;return {use:b<a-.005,n:te.length,base:a,form:b,cut}}
function v7train(rows){let w=Array(W0.length).fill(0);for(let ep=0;ep<60;ep++){let g=w.map(v=>-.015*v);for(let r of rows){let e=expWeights(r.x,w),rem=[0,1,2,3,4,5];for(let target of r.o){let s=rem.reduce((a,i)=>a+e[i],0);for(let f=0;f<w.length;f++){let ex=0;for(let i of rem)ex+=e[i]*r.x[i][f];g[f]+=(r.x[target][f]-ex/s)/(rows.length*3)}rem=rem.filter(i=>i!==target)}}w=w.map((v,i)=>clamp(v+.6*g[i],-4,4))}return w}
function v18mean(a){return a.length?a.reduce((s,v)=>s+v,0)/a.length:null}
function v18band(v){return v===null?'unknown':v<0?'F':v>=.20?'late':'normal'}
function v18stats(a){let st=a.filter(x=>x.st!==null).map(x=>x.st),pair=a.filter(x=>x.st!==null&&x.ex!==null),delta=pair.map(x=>x.st-x.ex),ex=a.filter(x=>x.ex!==null),mean=v18mean(st),f0=a.filter(x=>x.f===0&&x.st!==null).map(x=>x.st),f1=a.filter(x=>x.f!==null&&x.f>=1&&x.st!==null).map(x=>x.st);return {n:a.length,ns:st.length,mean,sd:st.length>1?Math.sqrt(st.reduce((s,v)=>s+(v-mean)**2,0)/(st.length-1)):null,np:pair.length,delta:v18mean(delta),mae:v18mean(delta.map(Math.abs)),nf:ex.length,exf:ex.length?ex.filter(x=>x.ex<0).length/ex.length:null,f0:v18mean(f0),f1:v18mean(f1),n0:f0.length,n1:f1.length,afterF:pair.filter(x=>x.ex<0).map(x=>x.st),afterLate:pair.filter(x=>x.ex>=.20).map(x=>x.st)}}
function v18profiles(rows){let players=new Map(),byCourse=Array.from({length:7},()=>[]);for(let r of rows){if(!order(r))continue;for(let i=1;i<=6;i++){let a=r.racers?.[i],b=r.result?.racers?.[i],e=r.preview?.racers?.[i],id=a?.number;if(!id||!b||b.number!=null&&String(b.number)!==String(id))continue;let c=num(b.course_number),p=num(b.place_number),st=num(b.start_timing),ex=num(e?.start_timing),f=num(a.flying_count);if(!Number.isInteger(p)||p<1||p>6)continue;let x={c,p,st:st!==null&&st>=0&&st<=1?st:null,ex:ex!==null&&Math.abs(ex)<=1?ex:null,f};let k=String(id);if(!players.has(k))players.set(k,[]);players.get(k).push(x);if(Number.isInteger(c)&&c>=1&&c<=6)byCourse[c].push(Number(p<=3))}}return {players,base:byCourse.map(a=>v18mean(a))}}
function v18adjust(r,e,prof){return Array.from({length:6},(_,i)=>{let a=r.racers?.[i+1],v=e?e[i+1]:r.preview?.racers?.[i+1],id=a?.number,h=prof?.players.get(String(id))||[],c=num(v?.course_number),ex=num(v?.start_timing),f=num(e?v?.flying_count:a?.flying_count),stats=v18stats(h);let out={st:0,course:0,expected:null,courseN:0,bandN:0};if(stats.ns>=5){let group=h.filter(x=>x.st!==null&&f!==null&&x.f!==null&&(f>=1)===(x.f>=1)),m=stats.mean;if(group.length>=3&&stats.n0>=3&&stats.n1>=3)m+=(v18mean(group.map(x=>x.st))-m)*group.length/(group.length+8);if(ex!==null&&Math.abs(ex)<=1){let band=v18band(ex),same=h.filter(x=>x.st!==null&&x.ex!==null&&v18band(x.ex)===band&&(f===null||x.f!==null&&(f>=1)===(x.f>=1)));out.bandN=same.length;if(same.length>=3){let predicted=ex+v18mean(same.map(x=>x.st-x.ex));m+=(clamp(predicted,0,.5)-m)*same.length/(same.length+10)}}out.expected=m;let ref=val(a?.average_start_timing,.17);out.st=.20*clamp((ref-m)/.10,-1,1)}let valid=h.filter(x=>Number.isInteger(x.c)&&x.c>=1&&x.c<=6&&prof.base[x.c]!==null),same=valid.filter(x=>x.c===c);out.courseN=same.length;if(Number.isInteger(c)&&c>=1&&c<=6&&same.length>=3&&valid.length>=6){let rest=valid.filter(x=>x.c!==c);if(rest.length>=3){let residual=x=>Number(x.p<=3)-prof.base[x.c];out.course=.25*clamp((v18mean(same.map(residual))-v18mean(rest.map(residual)))*same.length/(same.length+12),-1,1)}}return out})}
function v18validate(rows){let ds=[...new Set(rows.map(x=>x.date))].sort(),hold=ds.slice(-2),tr=rows.filter(x=>!hold.includes(x.date)),te=rows.filter(x=>hold.includes(x.date)),prof=v18profiles(rows.map(x=>x.raw));let out={prof,use:false,n:te.length,affected:0,base:null,newLoss:null};if(ds.length<5||tr.length<100||te.length<100)return out;let w=v7train(tr),history=v18profiles(tr.map(x=>x.raw)),a=0,b=0,days={};for(let x of te){let adj=v18adjust(x.raw,null,history).map(z=>z.st+z.course);if(adj.some(z=>Math.abs(z)>.001))out.affected++;let q=probabilities(x.x,w),z=probabilities(x.x,w,adj),key=x.o.map(i=>i+1).join('-'),loss=p=>-Math.log(Math.max(p.comb.find(t=>t.key===key)?.p||0,1e-12)),l=loss(q),m=loss(z);a+=l;b+=m;days[x.date]=(days[x.date]||0)+l-m}out.base=a/te.length;out.newLoss=b/te.length;out.use=out.affected>=50&&out.newLoss<out.base-.005&&Object.values(days).every(v=>v>=0);return out}
function v18vector(r,e){let m=v7models.get(r.date)?.habit;if(!m?.use)return Array(6).fill(0);return v18adjust(r,e,m.prof).map(x=>x.st+x.course)}
function v19weather(p){let w=num(p?.wind_speed),d=num(p?.wind_direction_number),h=num(p?.wave_height);return {w:w!==null&&w>=0&&w<=30?w:null,d:d!==null&&Number.isInteger(d)&&d>=1&&d<=17?d:null,h:h!==null&&h>=0&&h<=100?h:null}}
function v19records(rs,day){let out=[],seen=new Set();for(let r of rs){if(r.date!==day||!order(r))continue;let k=v5key(r);if(seen.has(k))continue;seen.add(k);let p=v19weather(r.preview),actual=v19weather(r.result),dn=num(r.day_number),v=num(r.stadium_number);for(let i=1;i<=6;i++){let a=r.racers?.[i],b=r.result?.racers?.[i],st=num(b?.start_timing),place=num(b?.place_number),id=a?.number;if(!id||b?.number!=null&&String(b.number)!==String(id)||st===null||st<0||st>1||!Number.isInteger(place)||place<1||place>6)continue;out.push({k:k+'/'+i,id:String(id),date:day,v,dn:Number.isInteger(dn)&&dn>=1?dn:null,st,p,actual})}}return out}
function v19profile(items,cut){let players=new Map();for(let x of items){if(x.date>=cut)continue;if(!players.has(x.id))players.set(x.id,[]);players.get(x.id).push(x)}return players}
function v19summ(a){let m=v18mean(a.map(x=>x.st));return {n:a.length,m,sd:a.length>1?Math.sqrt(a.reduce((s,x)=>s+(x.st-m)**2,0)/(a.length-1)):null}}
function v19bin(v,step){return v===null?null:Math.floor(v/step)}
function v19context(r,players){let wx=v19weather(r.preview),dn=num(r.day_number),venue=num(r.stadium_number);return Array.from({length:6},(_,i)=>{let a=r.racers?.[i+1],h=players.get(String(a?.number))||[],all=v19summ(h),same=h.filter(x=>x.v===venue),other=h.filter(x=>x.v!==venue),first=h.filter(x=>x.dn===1),later=h.filter(x=>x.dn!==null&&x.dn>=2),sameDay=same.filter(x=>x.dn!==null&&dn!==null&&(x.dn===1)===(dn===1)),knownDay=dn!==null&&dn>=1,windKnown=wx.w!==null&&(wx.w===0||wx.d!==null),windMatch=x=>windKnown&&x.p.w!==null&&(wx.w===0?x.p.w===0:x.p.w>0&&x.p.d===wx.d&&v19bin(x.p.w,3)===v19bin(wx.w,3)),waveMatch=x=>wx.h!==null&&x.p.h!==null&&v19bin(x.p.h,3)===v19bin(wx.h,3),wind=same.filter(windMatch),wave=same.filter(waveMatch),joint=same.filter(x=>windMatch(x)&&waveMatch(x)&&knownDay&&x.dn!==null&&(x.dn===1)===(dn===1));let candidates=[[joint,same,1],[wind,same,1],[wave,same,1],[sameDay,same,1],[knownDay?(dn===1?first:later):[],h,1],[same,h,1]],chosen=null,delta=0;for(let [g,base] of candidates){let rest=base.filter(x=>!g.includes(x));if(g.length>=4&&rest.length>=4){let z=v19summ(g),b=v19summ(rest);chosen=z;delta=(z.m-b.m)*g.length/(g.length+15);break}}return {all,venue:v19summ(same),other:v19summ(other),first:v19summ(first),later:v19summ(later),sameDay:v19summ(sameDay),wind:v19summ(wind),wave:v19summ(wave),joint:v19summ(joint),expected:all.m===null?null:clamp(all.m+delta,0,1),delta,adjust:chosen?-.20*clamp(delta/.08,-1,1):0}})}
function v19validate(rows,items,day){let ds=[...new Set(rows.map(x=>x.date))].sort(),hold=ds.slice(-2),tr=rows.filter(x=>!hold.includes(x.date)),te=rows.filter(x=>hold.includes(x.date)),out={players:v19profile(items,day),use:false,n:te.length,affected:0,base:null,newLoss:null};if(ds.length<5||tr.length<100||te.length<100)return out;let w=v7train(tr),p=v19profile(items,hold[0]),habit=v18profiles(tr.map(x=>x.raw)),tot=[0,0],improve={};for(let x of te){let z=v19context(x.raw,p).map(t=>t.adjust),b=v18adjust(x.raw,null,habit).map(t=>t.st+t.course),key=x.o.map(i=>i+1).join('-'),loss=q=>-Math.log(Math.max(q.comb.find(t=>t.key===key)?.p||0,1e-12));if(z.some(t=>Math.abs(t)>.001))out.affected++;let a=loss(probabilities(x.x,w)),c=loss(probabilities(x.x,w,z)),d=loss(probabilities(x.x,w,b)),e=loss(probabilities(x.x,w,b.map((t,i)=>t+z[i])));tot[0]+=a;tot[1]+=c;(improve[x.date]??=[0,0]);improve[x.date][0]+=a-c;improve[x.date][1]+=d-e}out.base=tot[0]/te.length;out.newLoss=tot[1]/te.length;out.use=out.affected>=50&&out.newLoss<out.base-.005&&Object.values(improve).every(a=>a.every(v=>v>=0));return out}
function v19vector(r){let m=v7models.get(r.date)?.context;return m?.use?v19context(r,m.players).map(x=>x.adjust):Array(6).fill(0)}
function v58rows(r,e,prof,context){
 const entry=v9courses(r,e), valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1;
 const est=prof?v18adjust(r,e,prof):[],ctx=context?v19context(r,context):[];
 return Array.from({length:6},(_,i)=>{
  const a=r.racers?.[i+1]||{},h=prof?.players.get(String(a.number))||[],stats=v18stats(h),avg=num(a.average_start_timing),v=est[i]?.expected;
  return {lane:i+1,course:entry.known===6?entry.out[i+1]:null,st:valid(v)?v:valid(avg)?avg:null,method:valid(v)?'履歴推定':valid(avg)?'公表平均':'未取得',n:stats.ns,sd:stats.sd,context:valid(ctx[i]?.expected)?ctx[i].expected:null};
 }).sort((a,b)=>(a.course??a.lane)-(b.course??b.lane));
}
 // Offline trusted research snapshots. No production reader or writer.
 let w,formTest,habit,context,displayPlayers,metadata;
 const restore=options.restore??null;
 if(restore!==null){
  if(!options.researchSnapshot||restore.version!=='research-model-state-v1'||restore.day!==day||restore.source!==options.source||typeof options.source!=='string'||!options.source||Object.keys(periods).length||contextCache!==null||history.length!==0||Boolean(options.displayOnly)!==Boolean(restore.displayOnly)||!Array.isArray(restore.w)||restore.w.length!==W0.length||restore.w.some(x=>typeof x!=='number'||!Number.isFinite(x)||Math.abs(x)>4)||restore.metadata?.day!==day||restore.metadata?.motorPeriods!==0||restore.metadata?.contextDays!==7||!Number.isInteger(restore.metadata?.trainingRaces)||restore.metadata.trainingRaces<50||!restore.formTest||!restore.habit?.prof||!restore.context||![restore.formTest.use,restore.habit.use,restore.context.use].every(x=>typeof x==='boolean')||!Array.isArray(restore.habit.prof.base)||restore.habit.prof.base.length!==7)throw Error('invalid research snapshot');
  const map=(a)=>{if(!Array.isArray(a)||a.length>3000||a.some(e=>!Array.isArray(e)||e.length!==2)||new Map(a).size!==a.length)throw Error('invalid snapshot map');return new Map(a)};
  w=restore.w;formTest=restore.formTest;habit={...restore.habit,prof:{...restore.habit.prof,players:map(restore.habit.prof.players)}};context={...restore.context,players:map(restore.context.players)};
  for(const [k,v] of map(restore.recent))recentRaces.set(k,v);
  displayPlayers=restore.displayOnly?map(restore.displayPlayers):context.players;metadata=restore.metadata;v7models.set(day,{w,formTest,habit,context});
 }else{
 const prior=history.filter(r=>r?.date>=v7date(day,-365)&&r.date<day&&Number.isInteger(Number(r.stadium_number))&&Number(r.stadium_number)>=1&&Number(r.stadium_number)<=24&&Number.isInteger(Number(r.race_number))&&Number(r.race_number)>=1&&Number(r.race_number)<=12);
 const seen=new Set(),byDay=new Map();
 for(const r of prior){const key=v5key(r);if(seen.has(key))throw Error('duplicate historical race');seen.add(key);if(!byDay.has(r.date))byDay.set(r.date,[]);byDay.get(r.date).push(r);}
 for(const [v,start] of Object.entries(periods)){if(!/^([1-9]|1[0-9]|2[0-4])$/.test(v)||!/^\d{4}-\d{2}-\d{2}$/.test(start)||start>=day||start<v7date(day,-365))throw Error('invalid motor period');v9period.set(v,start);}
 // Browser v7model collects newest-to-oldest, preserving race input order.
 const rows=[],items=[],displayOnly=options.displayOnly===true,cached=contextCache===null?null:validateContextCache(day,contextCache);
 for(let n=1;n<=365;n++){
  const d=v7date(day,-n),rs=byDay.get(d)||[];
  if(n<=7&&!rs.length)throw Error('missing prior day '+d);
  for(const r of rs){if(n<=7){collectRecent(r);let o=order(r);if(o&&v7eligible(r))rows.push({date:r.date,x:feature(r),o,raw:r});}if(n<=7||v9period.has(String(r.stadium_number)))v9collect(r);}
  if(n<=30)items.push(...(cached&&!displayOnly?cached.get(d):v19records(rs,d)));
 }
 if(rows.length<50||new Set(rows.map(r=>r.date)).size<2)throw Error('insufficient training races');
 formTest=v10select(rows);habit=v18validate(rows);context=v19validate(rows,items,day);w=v7train(rows);
 v7models.set(day,{w,formTest,habit,context});
 displayPlayers=displayOnly&&cached?v19profile([...cached.values()].flat(),day):context.players;
 if(displayOnly&&!cached)throw Error('display-only requires complete cache');

 metadata={series:'free-server-compact-v1',day,trainingRaces:rows.length,contextDays:new Set(items.map(x=>x.date)).size,motorPeriods:v9period.size,formUsed:formTest.use,habitUsed:habit.use,contextUsed:context.use};
 }
 const snapshot=()=>{
  if(!options.researchSnapshot||typeof options.source!=='string'||!options.source||metadata.motorPeriods!==0||metadata.contextDays!==7)throw Error('unsupported research snapshot');
  return {version:'research-model-state-v1',day,source:options.source,displayOnly:options.displayOnly===true,w,formTest,habit:{...habit,prof:{...habit.prof,players:[...habit.prof.players]}},context:{...context,players:[...context.players]},recent:[...recentRaces],displayPlayers:options.displayOnly?[...displayPlayers]:null,metadata};
 };
 function forecast(r,now=Date.now()){
  if(r?.date!==day)return null;
  // Same numerical expression as browser v9predict; presentation explanation omitted.
  let adj=v9adjust(r,null,false),use=v7models.get(r.date)?.formTest?.use;if(use)adj=adj.map((a,i)=>a+v10form(r,i+1));let habit=v18vector(r,null),context=v19vector(r);adj=adj.map((a,i)=>a+habit[i]+context[i]);let q=probabilities(feature(r),w,adj);
  const slit=v58rows(r,r.preview?.racers||{},v7models.get(day).habit.prof,v7models.get(day).context.players);
  const audit=C.makeAudit(r,q,slit,now);if(!audit)return null;
   const stResearch=ST.snapshot(r,slit,audit.dailyCompactAudit);
   if(stResearch)audit.dailyCompactAudit.stResearch=stResearch;
   if(stResearch){try{
    const model=v7models.get(day),wx=v19weather(r.preview),wind=wx.w===0?'無風':wx.w!==null?windName(wx.d):'不明';
    const traits=[];
    for(const x of slit){
      const id=String(r.racers?.[x.lane]?.number??''),h=model.habit.prof.players.get(id)||[],ctx=displayPlayers.get(id)||[];
      const comments=solSlitTraitLines(h,ctx.filter(z=>typeof z.date==='string'&&z.date<r.date),Number(r.stadium_number),{wind,ex:num(r.preview?.racers?.[x.lane]?.start_timing),day:num(r.day_number),wave:wx.h,course:x.course,courseBase:model.habit.prof.base[x.course]},null,null,windName).map(z=>z.short).filter(s=>typeof s==='string'&&s.length<=100).slice(0,8);
      if(comments.length)traits.push({lane:x.lane,comments});
    }
    const warnings=C.solPatternWarnings(slit).filter(s=>/：(強警報|警報|注意)（|：試験警戒（/.test(s)).map(s=>({level:s.includes('：強警報（')?'red':'yellow',text:s.slice(0,160)}));
    audit.dailyCompactAudit.guestDisplay={version:'guest-display-v1',traits,warnings};
   }catch{/* Display-only metadata must never interrupt capture. */}}
  return {...audit,q,slit};
 }
 return {forecast,metadata,...(options.researchSnapshot?{snapshot}:{})};
}
module.exports={createModel};
