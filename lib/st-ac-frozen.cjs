// Frozen A/C research calculation source copied verbatim from browser. train and pProfile are retained only for original code fingerprint; never invoked server-side.
const W0=[1.25,.38,.12,.23,.16,.15,.21,.08,.13,.11,.06,-.12,.03,.06,-.05,.03,-.04,.02];
const num=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);const val=(v,d)=>num(v)??d;const fmt=(v,d=2)=>num(v)===null?'—':Number(v).toFixed(d);const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);function expWeights(x,w){let s=x.map(a=>dot(a,w)),m=Math.max(...s);return s.map(v=>Math.exp(clamp(v-m,-40,0)))}
const v5key=r=>[r.date,r.stadium_number,r.race_number].join('/');
const v5close=r=>{let s=r?.closed_at;return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/.test(s)?Date.parse(s.replace(' ','T')+'+09:00'):NaN};
const v7eligible=r=>!v15refundNotice(r)&&[1,2,3,4,5,6].every(i=>r.racers?.[i]?.name);
const v7date=(day,n)=>{let d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const v7list=j=>Object.values(j.programs.stadiums).flatMap(v=>Object.values(v.races||{}));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
function feature(r,edits=null){let all=[],entry=v9courses(r,edits).out;for(let i=1;i<=6;i++){let a=r.racers?.[i]||{},p=r.preview?.racers?.[i]||{},e=edits?.[i]||p;let co=num(e.course_number),ex=num(e.exhibition_time),st=num(e.start_timing);let has=co!==null&&ex!==null&&st!==null;all.push({i,a,co,ex,st,has,fly:edits?e.flying_count:a.flying_count,tilt:e.tilt_adjustment})}let mean=all.filter(b=>b.ex!==null);mean=mean.length?mean.reduce((s,b)=>s+b.ex,0)/mean.length:6.8;return all.map(b=>{let a=b.a,c=entry[b.i],st=b.st;return [Number(c===1), (val(a.national_win_rate,5)-5)/2,(val(a.local_win_rate,5)-5)/2,(val(a.motor_top_2_percent,33)-33)/20,(.17-val(a.average_start_timing,.17))/.08,(3.5-c)/2.5,(mean-(b.ex??mean))/.15,st===null?0:(.15-Math.max(st,0))/.15,Number(st!==null&&st<0),Number(b.has),Number(b.i===1),clamp(val(b.fly,0),0,3),clamp(val(b.tilt,0),-.5,3),clamp(val(b.tilt,0),-.5,3)*Number(c>=4),Number(c===1)*clamp(val(r.preview?.wave_height,0)/10,0,2),Number(c===1)*clamp(val(r.preview?.wind_speed,0)/5,0,2)*Number(windName(r.preview?.wind_direction_number)==="追い風"),Number(c===1)*clamp(val(r.preview?.wind_speed,0)/5,0,2)*Number(windName(r.preview?.wind_direction_number)==="向かい風"),Number(c===1)*clamp(val(r.preview?.wind_speed,0)/5,0,2)*Number(windName(r.preview?.wind_direction_number)==="横風") ]})}
function v18adjust(r,e,prof){return Array.from({length:6},(_,i)=>{let a=r.racers?.[i+1],v=e?e[i+1]:r.preview?.racers?.[i+1],id=a?.number,h=prof?.players.get(String(id))||[],c=num(v?.course_number),ex=num(v?.start_timing),f=num(e?v?.flying_count:a?.flying_count),stats=v18stats(h);let out={st:0,course:0,expected:null,courseN:0,bandN:0};if(stats.ns>=5){let group=h.filter(x=>x.st!==null&&f!==null&&x.f!==null&&(f>=1)===(x.f>=1)),m=stats.mean;if(group.length>=3&&stats.n0>=3&&stats.n1>=3)m+=(v18mean(group.map(x=>x.st))-m)*group.length/(group.length+8);if(ex!==null&&Math.abs(ex)<=1){let band=v18band(ex),same=h.filter(x=>x.st!==null&&x.ex!==null&&v18band(x.ex)===band&&(f===null||x.f!==null&&(f>=1)===(x.f>=1)));out.bandN=same.length;if(same.length>=3){let predicted=ex+v18mean(same.map(x=>x.st-x.ex));m+=(clamp(predicted,0,.5)-m)*same.length/(same.length+10)}}out.expected=m;let ref=val(a?.average_start_timing,.17);out.st=.20*clamp((ref-m)/.10,-1,1)}let valid=h.filter(x=>Number.isInteger(x.c)&&x.c>=1&&x.c<=6&&prof.base[x.c]!==null),same=valid.filter(x=>x.c===c);out.courseN=same.length;if(Number.isInteger(c)&&c>=1&&c<=6&&same.length>=3&&valid.length>=6){let rest=valid.filter(x=>x.c!==c);if(rest.length>=3){let residual=x=>Number(x.p<=3)-prof.base[x.c];out.course=.25*clamp((v18mean(same.map(residual))-v18mean(rest.map(residual)))*same.length/(same.length+12),-1,1)}}return out})}
function v18profiles(rows){let players=new Map(),byCourse=Array.from({length:7},()=>[]);for(let r of rows){if(!order(r))continue;for(let i=1;i<=6;i++){let a=r.racers?.[i],b=r.result?.racers?.[i],e=r.preview?.racers?.[i],id=a?.number;if(!id||!b||b.number!=null&&String(b.number)!==String(id))continue;let c=num(b.course_number),p=num(b.place_number),st=num(b.start_timing),ex=num(e?.start_timing),f=num(a.flying_count);if(!Number.isInteger(p)||p<1||p>6)continue;let x={c,p,st:st!==null&&st>=0&&st<=1?st:null,ex:ex!==null&&Math.abs(ex)<=1?ex:null,f};let k=String(id);if(!players.has(k))players.set(k,[]);players.get(k).push(x);if(Number.isInteger(c)&&c>=1&&c<=6)byCourse[c].push(Number(p<=3))}}return {players,base:byCourse.map(a=>v18mean(a))}}
function v18stats(a){let st=a.filter(x=>x.st!==null).map(x=>x.st),pair=a.filter(x=>x.st!==null&&x.ex!==null),delta=pair.map(x=>x.st-x.ex),ex=a.filter(x=>x.ex!==null),mean=v18mean(st),f0=a.filter(x=>x.f===0&&x.st!==null).map(x=>x.st),f1=a.filter(x=>x.f!==null&&x.f>=1&&x.st!==null).map(x=>x.st);return {n:a.length,ns:st.length,mean,sd:st.length>1?Math.sqrt(st.reduce((s,v)=>s+(v-mean)**2,0)/(st.length-1)):null,np:pair.length,delta:v18mean(delta),mae:v18mean(delta.map(Math.abs)),nf:ex.length,exf:ex.length?ex.filter(x=>x.ex<0).length/ex.length:null,f0:v18mean(f0),f1:v18mean(f1),n0:f0.length,n1:f1.length,afterF:pair.filter(x=>x.ex<0).map(x=>x.st),afterLate:pair.filter(x=>x.ex>=.20).map(x=>x.st)}}
function v9courses(r,e){let raw=e||r.preview?.racers||{},out={},used=new Set(),known=0;for(let i=1;i<=6;i++){let c=num(raw[i]?.course_number);if(Number.isInteger(c)&&c>=1&&c<=6&&!used.has(c)){out[i]=c;used.add(c);known++}}let free=[1,2,3,4,5,6].filter(c=>!used.has(c));for(let i=1;i<=6;i++)if(!out[i]){let j=free.indexOf(i);out[i]=free.splice(j>=0?j:0,1)[0]}return {out,known}}
function v18mean(a){return a.length?a.reduce((s,v)=>s+v,0)/a.length:null}
function v18band(v){return v===null?'unknown':v<0?'F':v>=.20?'late':'normal'}
function windName(v){v=num(v);return v===null?'不明':v===17?'無風':v>=3&&v<=7?'追い風':v>=11&&v<=15?'向かい風':v>=1&&v<=16?'横風':'不明'}
function v15refundNotice(r){return !!((r?.result?.refunds||[]).length||/返還|欠場/.test(r?.result?.remarks||''))}
function order(r){if((r.result?.refunds||[]).length||/同着|返還|不成立/.test(r.result?.remarks||''))return null;let a=Object.entries(r.result?.racers||{}).filter(([i,b])=>+i>=1&&+i<=6&&[1,2,3].includes(b.place_number)).sort((x,y)=>x[1].place_number-y[1].place_number);return a.length===3&&a.every((b,i)=>b[1].place_number===i+1)?a.map(b=>+b[0]-1):null}
function pProbs(x,w){const ex=expWeights(x,w),total=ex.reduce((a,b)=>a+b,0);return ex.map(v=>v/total)}
function pRows(raw,d){const out=[],seen=new Set();for(const r of raw){const v=Number(r?.stadium_number),n=Number(r?.race_number),k=v5key(r),o=order(r),ids=Array.from({length:6},(_,i)=>String(r.racers?.[i+1]?.number??''));if(r.date!==d||!Number.isInteger(v)||v<1||v>24||!Number.isInteger(n)||n<1||n>12||seen.has(k)||!o||!v7eligible(r)||!ids.every(x=>/^\d+$/.test(x)&&Number(x)>0)||new Set(ids).size!==6||Array.from({length:6},(_,i)=>r.result?.racers?.[i+1]).some((b,i)=>!b||(b.number!=null&&String(b.number)!==ids[i])))continue;seen.add(k);out.push({r,o})}return out}
function v58rows(r,e,prof,context){
 const entry=v9courses(r,e), valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1;
 const est=prof?v18adjust(r,e,prof):[],ctx=context?v19context(r,context):[];
 return Array.from({length:6},(_,i)=>{
  const a=r.racers?.[i+1]||{},h=prof?.players.get(String(a.number))||[],stats=v18stats(h),avg=num(a.average_start_timing),v=est[i]?.expected;
  return {lane:i+1,course:entry.known===6?entry.out[i+1]:null,st:valid(v)?v:valid(avg)?avg:null,method:valid(v)?'履歴推定':valid(avg)?'公表平均':'未取得',n:stats.ns,sd:stats.sd,context:valid(ctx[i]?.expected)?ctx[i].expected:null};
 }).sort((a,b)=>(a.course??a.lane)-(b.course??b.lane));
}
function variants(r,prof){
 const input=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{...r.preview?.racers?.[i+1],flying_count:num(r.racers?.[i+1]?.flying_count)}]));
 const d=v58rows(r,input,prof,null).sort((a,b)=>a.lane-b.lane);
 if(d.length!==6||!d.every((a,i)=>a.lane===i+1&&finite(a.st)&&a.st>=0&&a.st<=1&&Number.isInteger(a.course)&&a.course>=1&&a.course<=6)||new Set(d.map(a=>a.course)).size!==6)return null;
 const t=d.map(a=>Math.round(a.st*100)),base=feature(r);
 if(base.length!==6||base.some(x=>x.length!==W0.length||!x.every(finite)))return null;
 const ranked=base.map((x,i)=>{const rank=t.filter(v=>v<t[i]).length+(t.filter(v=>v===t[i]).length-1)/2;return [...x,(2.5-rank)/2.5]});
 const diff=ranked.map((x,i)=>{const others=t.filter((_,j)=>j!==i),delta=Math.min(...others)-t[i];return [...x,clamp(delta/5,-2,2)]});
 const inner=diff.map((x,i)=>{const co=d[i].course,j=d.findIndex(a=>a.course===co-1),gap=j<0?0:clamp((t[j]-t[i])/5,-2,2);return [...x,gap,Number(co>=4)*gap]});
 return [base,ranked,diff,inner];
}
async function train(rows,k){
 const w=Array(rows[0].x[k][0].length).fill(0);
 // Same 60 epochs, L2 regularization, step and bounded weights as v7train.
 for(let ep=0;ep<60;ep++){
  check();const g=w.map(v=>-.015*v);
  for(const r of rows){
   const x=r.x[k],ex=expWeights(x,w),rem=[0,1,2,3,4,5];
   for(const target of r.o){const z=rem.reduce((a,i)=>a+ex[i],0);for(let f=0;f<w.length;f++){let mean=0;for(const i of rem)mean+=ex[i]*x[i][f];g[f]+=(x[target][f]-mean/z)/(rows.length*3)}rem.splice(rem.indexOf(target),1)}
  }
  for(let f=0;f<w.length;f++)w[f]=clamp(w[f]+.6*g[f],-4,4);
  if(ep%5===4){e('Status').textContent='学習 '+(k+1)+'/4 ／ '+(ep+1)+'/60反復';await yieldUI()}
 }
 return w;
}
async function pProfile(day){if(profCache?.day===day)return profCache.prof;const db=await v21db(),prior=[];for(let i=7;i>=1;i--){const d=v7date(day,-i);let raw=(await v24day(db,d)).filter(x=>v24valid(x,d)).map(x=>x.raw);if(!raw.length)raw=v7list(await get(d));const rows=pRows(raw,d);if(!rows.length)throw Error('前7日履歴不足 '+d);prior.push(...rows.map(x=>x.r))}if(prior.length<50)throw Error('前7日履歴が不足');const prof=v18profiles(prior);profCache={day,prof};return prof}
function pReady(r,day,now){if(r?.date!==day||!v7eligible(r))return false;const close=v5close(r),left=close-now;if(!finite(close)||left<60000||left>900000||/中止|不成立|同着/.test(r.result?.remarks||''))return false;
 if(Object.values(r.result?.racers||{}).some(x=>num(x?.place_number)>0||num(x?.start_timing)>0)||Object.values(r.result?.payouts||{}).some(x=>Array.isArray(x)&&x.some(y=>num(y?.amount)>0)))return false;
 const ids=Array.from({length:6},(_,i)=>String(r.racers?.[i+1]?.number??'')),courses=[];
 if(!ids.every(x=>/^\d+$/.test(x)&&Number(x)>0)||new Set(ids).size!==6)return false;
 for(let i=1;i<=6;i++){const p=r.preview?.racers?.[i],c=num(p?.course_number),ex=num(p?.exhibition_time),st=num(p?.start_timing);if(!Number.isInteger(c)||c<1||c>6||ex===null||ex<5||ex>9||st===null||Math.abs(st)>1)return false;courses.push(c)}
 return new Set(courses).size===6}
const {createHash}=require('node:crypto');
const code=()=>createHash('sha256').update(JSON.stringify([variants,feature,v58rows,v18adjust,v18profiles,v18stats,v9courses,v18mean,v18band,expWeights,dot,train,pProbs,pReady,pRows,pProfile].map(f=>f.toString()))).digest('hex');
module.exports={code,variants,pProbs,pRows,pReady,v18profiles,v5key,v5close,v7date,v7list,W0};
