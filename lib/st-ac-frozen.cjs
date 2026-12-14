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
async function train(){if(v21busy){el('pdbModelStatus').textContent='他の学習・保存処理中です。';return}v21busy=true;v21stop=false;v23lock(true);el('pdbModelTrain').disabled=true;el('pdbModelStop').disabled=false;el('pdbModelCheck').disabled=true;const msg=el('pdbModelStatus');try{const m=await getModel('v26');if(!m||!Array.isArray(m.w)||m.w.length!==W0.length||!m.w.every(finite)||!/^\d{4}-\d{2}-\d{2}$/.test(m.day)||m.trainBefore!==v7date(m.day,-65))throw Error('先に6艇の相互関係モデルを学習・保存してください');const db=await v21db(),cut=m.trainBefore,testCut=v7date(m.day,-25),keys=(await v23keys(cut,'2020-01-01')).sort(),prof=new Map();let historyCount=0,historyDays=0;for(let i=0;i<keys.length;i++){checkStop();const d=keys[i];if(d>=cut)throw Error('履歴期間不整合');const rows=(await v24day(db,d)).filter(x=>v24valid(x,d)&&x.raw?.date===d);if(rows.length)historyDays++;for(const row of rows){collect(prof,row.raw);historyCount++}if(i%10===0){msg.textContent='個人履歴集計 '+(i+1)+'/'+keys.length+'日・'+historyCount.toLocaleString()+'レース';await yieldUI()}}if(historyDays<876||historyCount<1000||!prof.size)throw Error('履歴不足');const val=[],test=[];let vd=0,tdays=0;for(const d of (await v23keys(m.day,cut)).sort()){checkStop();const rows=(await v24day(db,d)).filter(x=>v24valid(x,d)&&x.raw?.date===d);if(!rows.length)continue;if(d<testCut){vd++;val.push(...rows)}else{tdays++;test.push(...rows)}}if(vd<32||tdays<20||val.length<100||test.length<100)throw Error('評価期間の保存データ不足');let coef=Array(N).fill(0);for(let ep=0;ep<8;ep++){let g=coef.map(()=>0),n=0;for(let i=0;i<val.length;i++){checkStop();const row=val[i];v26grad(row,expWeights(row.x,m.w),makeFeatures(prof,row.raw),coef,g);n++;if(n===256||i===val.length-1){coef=coef.map((v,j)=>clamp(v+.10/(1+ep*.25)*(g[j]/(3*n)-.03*v),-2,2));g.fill(0);n=0}if(i%300===299){msg.textContent='統合係数学習 '+(ep+1)+'/8回・'+(i+1)+'/'+val.length;await yieldUI()}}}const v=await score(val,m.w,coef,prof,'調整評価'),t=await score(test,m.w,coef,prof,'再評価');checkStop();const record={id:'pdb-v1',day:m.day,cut,w:m.w,coef,prof,historyCount,historyDays,val:v,test:t};await v26store(record);el('pdbModelReport').textContent=report(record);msg.textContent='統合モデル学習・端末保存完了（現行予測未適用）'}catch(e){msg.textContent='研究未完了：'+e.message}finally{v21busy=false;v23lock(false);el('pdbModelTrain').disabled=false;el('pdbModelStop').disabled=true;el('pdbModelCheck').disabled=false}}

const auditID='pdb-audit-fixed-v1', auditVersion='pdb-audit-1';
const auditHash=async x=>v30hash(new TextEncoder().encode(JSON.stringify(v30clean(x))));
const auditStatus=()=>el('pdbAuditStatus'),auditReport=()=>el('pdbAuditReport');
function auditHeader(a){return ['モデル基準日 '+a.model.day,'固定日 '+a.frozen+' ／ 評価期間 '+a.start+'〜'+v7date(a.end,-1)+'（30日）','固定モデルSHA-256 '+a.hash,'係数・個人履歴は固定。現行予測・既存検証は未変更。'].join('\n')}
async function auditRead(){const a=await getModel(auditID);if(!a)return null;if(a.version!==auditVersion||a.start!==v7date(a.frozen,1)||a.end!==v7date(a.start,30)||a.model?.day>a.frozen||await auditHash(a.model)!==a.hash)throw Error('固定モデルの内容照合に失敗しました');return a}
async function auditCheck(){try{const a=await auditRead();el('pdbAuditFreeze').disabled=!!a;auditStatus().textContent=a?'固定済み（上書き不可）':'未固定：先に統合モデルを固定してください';auditReport().textContent=a?auditHeader(a):'固定モデルなし'}catch(e){auditStatus().textContent='確認未完了：'+e.message}}
async function auditFreeze(){if(v21busy){auditStatus().textContent='別の研究処理中です';return}v21busy=true;v23lock(true);el('pdbAuditFreeze').disabled=true;el('pdbAuditRun').disabled=true;try{const prev=await auditRead();if(prev){auditReport().textContent=auditHeader(prev);auditStatus().textContent='既に固定済みです。上書きしません。';return}const m=await getModel('pdb-v1');if(!m)throw Error('先に統合モデルを学習・保存してください');const model=pdbCloudDecode(v30clean(m)),frozen=jst(),start=v7date(frozen,1),end=v7date(start,30),hash=await auditHash(model);const a={id:auditID,version:auditVersion,model,frozen,start,end,hash,created:new Date().toISOString()};await v33add(a);auditReport().textContent=auditHeader(a);auditStatus().textContent='独立検証のモデル・評価期間を固定しました（端末保存）'}catch(e){auditStatus().textContent='固定未完了：'+e.message}finally{v21busy=false;v23lock(false);el('pdbAuditRun').disabled=false;try{el('pdbAuditFreeze').disabled=!!await getModel(auditID)}catch(e){el('pdbAuditFreeze').disabled=false}}}
function auditMetric(row,w,coef,f){const base=expWeights(row.x,w),e=base.map((v,i)=>v*Math.exp(v26dot(f[i],coef))),sum=e.reduce((a,b)=>a+b,0),p=e.map(v=>v/sum);const brier=p.reduce((a,v,i)=>a+(v-Number(i===row.o[0]))**2,0);let ll=0,rem=[0,1,2,3,4,5];for(const target of row.o){ll-=Math.log(Math.max(e[target]/rem.reduce((a,i)=>a+e[i],0),1e-12));rem=rem.filter(i=>i!==target)}return {ll,brier}}
function auditRowKey(row,d){const r=row?.raw;if(!v24valid(row,d)||r?.date!==d)return null;const v=num(r.stadium_number),n=num(r.race_number);if(!Number.isInteger(v)||v<1||v>24||!Number.isInteger(n)||n<1||n>12)return null;const ids=Array.from({length:6},(_,i)=>String(r.racers?.[i+1]?.number??''));if(!ids.every(x=>/^\d+$/.test(x)&&Number(x)>0)||new Set(ids).size!==6)return null;return d+'/'+v+'/'+n}
async function auditRun(){if(v21busy){auditStatus().textContent='別の研究処理中です';return}v21busy=true;v21stop=false;v23lock(true);el('pdbAuditFreeze').disabled=true;el('pdbAuditRun').disabled=true;el('pdbAuditStop').disabled=false;el('pdbAuditCheck').disabled=true;try{const a=await auditRead();if(!a)throw Error('先に独立検証モデルを固定してください');const m=a.model,until=jst()<a.end?jst():a.end;if(until<=a.start){auditReport().textContent=auditHeader(a)+'\n評価可能な終了日はまだありません。';auditStatus().textContent='新規データ待ち（学習済み期間は再使用しません）';return}const db=await v21db(),keys=(await v23keys(until,a.start)).sort(),none=Array(N).fill(0),coverage=Array(N).fill(0),byDay=[];let n=0,baseLL=0,extraLL=0,baseB=0,extraB=0,excluded=0,affected=0;
for(const d of keys){checkStop();if(d<a.start||d>=until)throw Error('評価期間が不正です');const rows=await v24day(db,d),seen=new Set(),accepted=[];let dayN=0,dayExcluded=0,dayBase=0,dayExtra=0;for(const row of rows){const key=auditRowKey(row,d);if(!key||seen.has(key)){excluded++;dayExcluded++;continue}seen.add(key);const f=makeFeatures(m.prof,row.raw),base=auditMetric(row,m.w,none,f),extra=auditMetric(row,m.w,m.coef,f);if(![base.ll,extra.ll,base.brier,extra.brier].every(Number.isFinite)){excluded++;dayExcluded++;continue}n++;dayN++;baseLL+=base.ll;extraLL+=extra.ll;baseB+=base.brier;extraB+=extra.brier;dayBase+=base.ll;dayExtra+=extra.ll;const present=coverage.map((_,j)=>f.some(x=>x[j]!==0));present.forEach((v,j)=>{if(v)coverage[j]++});if(present.some(Boolean))affected++;accepted.push({key,x:row.x,o:row.o,f})}byDay.push({date:d,n:dayN,excluded:dayExcluded,base:dayBase,extra:dayExtra,inputHash:await auditHash(accepted)});auditStatus().textContent='事後評価 '+d+' ／ '+n.toLocaleString()+'レース';await yieldUI()}
checkStop();const eligibleDays=Math.round((Date.parse(until)-Date.parse(a.start))/86400000),days=byDay.filter(x=>x.n>0).length;let lines=[auditHeader(a),'経過済み '+eligibleDays+'/30日 ／ 有効保存日 '+days+'日','同一評価 '+n.toLocaleString()+'レース ／ 除外 '+excluded+'件','未保存・全開催網羅率は未確認。'];if(n){lines.push('対数損失：基本 '+(baseLL/n).toFixed(4)+' ／ 統合 '+(extraLL/n).toFixed(4),'1着Brier：基本 '+(baseB/n).toFixed(4)+' ／ 統合 '+(extraB/n).toFixed(4),'非ゼロ特徴量あり '+affected+'/'+n+'レース',...featureNames.map((name,j)=>name+'：非ゼロ '+coverage[j]+'/'+n+'レース'));}else lines.push('対象期間の有効保存レースがありません。');lines.push('非ゼロ件数は値の変動を示す指標であり、欠損率・項目の有効性そのものではありません。','30日終了前・少数例では結論を出しません。終了後も網羅性と不確実性の確認が必要です。','最終公開展示の事後研究。実際の締切前情報・収益は評価しません。');const snapshot={version:auditVersion,modelHash:a.hash,start:a.start,end:a.end,until,n,excluded,affected,coverage,baseLL,extraLL,baseB,extraB,byDay,report:lines.join('\n')};const hash=await auditHash(snapshot),id='pdb-audit-result-'+hash;checkStop();if(!await getModel(id))await v33add({id,...snapshot});auditReport().textContent=snapshot.report+'\n結果照合ID '+hash+'\n端末に別記録として保存。';auditStatus().textContent='事後評価完了（モデル・既存記録未変更）'}catch(e){auditStatus().textContent='検証未完了：'+e.message}finally{v21busy=false;v23lock(false);el('pdbAuditRun').disabled=false;el('pdbAuditStop').disabled=true;el('pdbAuditCheck').disabled=false;try{el('pdbAuditFreeze').disabled=!!await getModel(auditID)}catch(e){el('pdbAuditFreeze').disabled=false}}}
el('pdbAuditFreeze').onclick=auditFreeze;el('pdbAuditRun').onclick=auditRun;el('pdbAuditStop').onclick=()=>{v21stop=true};el('pdbAuditCheck').onclick=auditCheck;


const fullHistID='full-history-basic-v1';
function fullHistBounds(day,cut,freezeStart){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||cut!==v7date(day,-65)||day>=freezeStart||cut<='2020-01-01')throw Error('固定モデルの期間が不正です');
 return {start:'2020-01-01',cut,testCut:v7date(day,-25),end:day};
}
function fullHistRows(rows,d){
 const seen=new Set(),valid=[];
 for(const row of rows){const key=auditRowKey(row,d);if(!key||seen.has(key))continue;seen.add(key);valid.push(row)}
 return valid;
}
function fullHistMetric(row,w){
 const e=expWeights(row.x,w);let rem=[0,1,2,3,4,5],ll=0;
 const sum=e.reduce((a,b)=>a+b,0),brier=e.reduce((a,v,i)=>a+(v/sum-Number(i===row.o[0]))**2,0);
 for(const target of row.o){ll-=Math.log(Math.max(e[target]/rem.reduce((a,i)=>a+e[i],0),1e-12));rem=rem.filter(i=>i!==target)}
 return {ll,brier};
}
function fullHistRender(r){
 el('fullHistReport').textContent=['基準日 '+r.day,'学習期間 '+r.bounds.start+'〜'+v7date(r.bounds.cut,-1),'全保存期間：'+r.days+'有効日・'+r.total.toLocaleString()+'レース（抽出なし・3回）','除外 '+r.excluded+'件（初回読み込み、無効・重複）','調整 '+r.val.days+'日・'+r.val.n+'レース：対数損失 基本3年 '+r.val.base.toFixed(4)+'／全期間 '+r.val.full.toFixed(4),'再評価 '+r.test.days+'日・'+r.test.n+'レース：対数損失 基本3年 '+r.test.base.toFixed(4)+'／全期間 '+r.test.full.toFixed(4),'再評価1着Brier：基本3年 '+r.test.baseB.toFixed(4)+'／全期間 '+r.test.fullB.toFixed(4),'小さいほど良い。以前使用した期間の事後比較です。','全保存期間モデルは端末の別領域に保存。クラウド保存は保存・設定の学習済みモデル保存ボタンから実行できます。','独立検証期間・現行予測・既存モデルは未変更。'].join('\n');
}
async function fullHistCheck(){try{const r=await getModel(fullHistID);el('fullHistStatus').textContent=r?'全保存期間研究モデル保存済み（上書き不可）':'未保存';el('fullHistTrain').disabled=!!r;if(r)fullHistRender(r)}catch(e){el('fullHistStatus').textContent='確認未完了：'+e.message}}
async function fullHistTrain(){
 if(v21busy||v27busy){el('fullHistStatus').textContent='別の処理中です。';return}
 v21busy=true;v21stop=false;v23lock(true);el('fullHistTrain').disabled=true;el('fullHistCheck').disabled=true;el('fullHistStop').disabled=false;
 const msg=el('fullHistStatus');
 try{
  const existing=await getModel(fullHistID);if(existing){fullHistRender(existing);msg.textContent='保存済みです。上書きしません。';return}
  const a=await auditRead();if(!a)throw Error('先に独立検証モデルを固定してください');
  const m=a.model,b=fullHistBounds(m.day,m.cut,a.start),db=await v21db();
  const keys=(await v23keys(b.end,b.start)).sort(),train=keys.filter(d=>d<b.cut),valKeys=keys.filter(d=>d>=b.cut&&d<b.testCut),testKeys=keys.filter(d=>d>=b.testCut&&d<b.end);
  if(train.length<876||valKeys.length<32||testKeys.length<20)throw Error('保存履歴または評価期間のデータが不足しています');
  let w=Array(W0.length).fill(0),total=0,days=0,excluded=0;
  const dayCounts=new Map();
  for(let ep=0;ep<3;ep++){
   let g=w.map(()=>0),n=0;
   for(let i=0;i<train.length;i++){
    checkStop();const d=train[i];if(d<b.start||d>=b.cut)throw Error('学習期間不整合');
    const raw=await v24day(db,d),rows=fullHistRows(raw,d);
    if(ep===0){dayCounts.set(d,rows.length);total+=rows.length;days+=Number(rows.length>0);excluded+=raw.length-rows.length}
    else if(dayCounts.get(d)!==rows.length)throw Error('学習中に保存件数が変わりました');
    for(const row of rows){v25gradient(row,w,g);n++;if(n>=256){w=v25step(w,g,n,.18/(ep+1));g.fill(0);n=0}}
    if(i%10===0){msg.textContent='全期間学習 '+(ep+1)+'/3回・'+(i+1)+'/'+train.length+'日 ／ 初回 '+total.toLocaleString()+'レース';await yieldUI()}
   }
   if(n)w=v25step(w,g,n,.18/(ep+1));
   if(!w.every(Number.isFinite))throw Error('学習係数が不正です');
  }
  if(total<1000||days<876)throw Error('有効学習データが不足しています');
  async function evaluate(dates,from,until,label){
   let n=0,days=0,base=0,full=0,baseB=0,fullB=0;
   for(const d of dates){
    checkStop();if(d<from||d>=until)throw Error('評価期間不整合');
    const rows=fullHistRows(await v24day(db,d),d);if(rows.length)days++;
    for(const row of rows){const u=fullHistMetric(row,m.w),v=fullHistMetric(row,w);if(![u.ll,u.brier,v.ll,v.brier].every(Number.isFinite))throw Error('評価値が不正です');n++;base+=u.ll;full+=v.ll;baseB+=u.brier;fullB+=v.brier}
    msg.textContent=label+' '+d+' ／ '+n+'レース';await yieldUI();
   }
   if(n<100||days<(label==='調整評価'?32:20))throw Error('有効評価データが不足しています');
   return {n,days,base:base/n,full:full/n,baseB:baseB/n,fullB:fullB/n};
  }
  const val=await evaluate(valKeys,b.cut,b.testCut,'調整評価'),test=await evaluate(testKeys,b.testCut,b.end,'再評価');
  checkStop();const r={id:fullHistID,version:'full-history-basic-1',day:m.day,bounds:b,baselineHash:a.hash,w,baselineW:m.w.slice(),total,days,excluded,val,test,created:new Date().toISOString()};
  await v33add(r);fullHistRender(r);msg.textContent='全保存期間の学習・比較・端末保存完了（現行予測未適用）';
 }catch(e){msg.textContent='研究未完了：'+e.message}
 finally{v21busy=false;v23lock(false);el('fullHistStop').disabled=true;el('fullHistCheck').disabled=false;try{el('fullHistTrain').disabled=!!await getModel(fullHistID)}catch(e){el('fullHistTrain').disabled=false}}
}
el('fullHistTrain').onclick=fullHistTrain;el('fullHistStop').onclick=()=>{v21stop=true};el('fullHistCheck').onclick=fullHistCheck;

el('pdbModelTrain').onclick=train;el('pdbModelStop').onclick=()=>{v21stop=true};el('pdbModelCheck').onclick=async()=>{try{const m=await getModel('pdb-v1');el('pdbModelStatus').textContent=m?'統合研究モデル保存済み（現行予測未適用）':'統合研究モデルは未保存';if(m)el('pdbModelReport').textContent=report(m)}catch(e){el('pdbModelStatus').textContent='確認エラー：'+e.message}};
})();


/* Retrospective, read-only start timing research. No changes to live predictions. */
(()=>{
 const root=document.getElementById('fullHistReport');
 if(!root)return;
 const panel=document.createElement('div');
 panel.innerHTML='<h3>スタート・スリット推定の時系列検証（研究用）</h3><p><a href="/st-weighted-fixed-v1.html">学習重みST・固定モデル／着順研究 v1 を開く</a>（専用研究ページ・通常予想には使用しない）</p><p class="muted">保存済みレースを使用。各対象日の前7日・30日だけから推定し、当日の実STと比較。現行予測には反映しません。</p><div class="flex"><label>検証期間<select id="slitResearchDays"><option value="30">30日</option><option value="90" selected>90日</option><option value="365">365日</option></select></label><label>対象期間<select id="slitResearchOffset"><option value="0">直近の選択期間</option><option value="1">その前の同じ長さ（重複なし）</option></select></label><button id="slitResearchRun">ST・スリット検証開始</button><button id="slitResearchStop" disabled>停止</button></div><p id="slitResearchStatus" role="status">未実行</p><pre id="slitResearchReport" style="white-space:pre-wrap"></pre><details id="slitBreakdown" hidden><summary>条件別・選手別のST誤差（研究用）</summary><p class="muted">公表平均と30日推定の両方が存在する同じ艇で比較。最速・艇間先後は6艇全て比較可能なレースのみ。風・波・コースは展示情報、開催日は日番号（最終日の識別なし）。</p><div class="flex"><label>集計区分<select id="slitGroup"><option value="venue">会場（24場）</option><option value="wind">風向</option><option value="speed">風速</option><option value="wave">波高</option><option value="day">開催日番号</option><option value="course">展示コース</option><option value="player">選手</option><option value="playerCourse">選手 × 展示コース</option><option value="playerWind">選手 × 風向</option><option value="playerDay">選手 × 開催日番号</option><option value="windSpeed">風向 × 風速</option><option value="speedWave">風速 × 波高</option><option value="venueWindCourse">会場 × 風向 × 展示コース</option></select></label><label id="slitPlayerLabel" hidden>登録番号・氏名・条件<input id="slitPlayerFilter" type="search" placeholder="例：桐生、向かい風、3612"></label><label>最低比較艇数<select id="slitGroupMin"><option value="30">30艇</option><option value="100" selected>100艇</option><option value="300">300艇</option><option value="1">全件（少数含む）</option></select></label></div><p class="muted" id="slitGroupNote"></p><pre id="slitGroupReport" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></details><details id="slitSavedPanel"><summary>ST検証結果の自動保存・比較（端末内）</summary><p class="muted">正常終了した検証の集計結果を端末に別保存します。元レース・現行予測は変更しません。</p><div class="flex"><button id="slitSavedRefresh" type="button">保存結果を更新</button><label>結果A<select id="slitSavedA"></select></label><label>結果B<select id="slitSavedB"></select></label><button id="slitSavedCompare" type="button">2期間を比較</button><button id="slitSavedLoad" type="button">結果Aの条件別集計を表示</button><button id="slitSavedCSV" type="button">結果AのCSV出力（全区分）</button></div><p id="slitSavedStatus" role="status"></p><pre id="slitSavedReport" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></details><details id="slitCloudPanel"><summary>ST研究結果のクラウド保存・復元</summary><p class="muted">保存・設定でSupabaseへログインしてから使用。集計と固定登録情報を別ファイルとして保存し、既存データを上書きしません。自動保存はログイン中かつページ表示中のみです。</p><div class="flex"><button type="button" id="slitCloudSave">ST研究結果をクラウド保存</button><label><input type="checkbox" id="slitCloudAuto"> 自動保存（5分間隔）</label><button type="button" id="slitCloudList">復元候補を取得</button><label>復元候補<select id="slitCloudFile"></select></label><button type="button" id="slitCloudCheck">内容照合</button><button type="button" id="slitCloudRestore">選択結果を追加復元</button></div><p id="slitCloudStatus" role="status">未接続・未実行</p></details><details id="slitHoldoutPanel"><summary>将来30日間の固定検証（研究用）</summary><p class="muted"><a href="/st-fixed-20261214.html#slitHoldoutPanel">2026年12月14日登録の固定検証専用ページを開く</a>。同じ端末・ブラウザで使用してください。通常版更新後も固定版のコードを保持します。</p><p class="muted">登録翌日から30日間を固定し、現行のST集計方式のコード照合値を保存。期間終了後に過去日データで評価します。レース前予測の記録ではありません。コード変更時は評価を拒否します。端末内の記録のみで第三者による時刻証明はありません。</p><div class="flex"><button type="button" id="slitHoldoutFreeze">将来30日間を固定</button><button type="button" id="slitHoldoutCheck">固定条件を確認</button><button type="button" id="slitHoldoutRun">固定期間を検証</button></div><p id="slitHoldoutStatus" role="status"></p><pre id="slitHoldoutReport" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></details>';
 root.insertAdjacentElement('afterend',panel);
 const el=id=>document.getElementById(id),valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1;
 // Keep this validator local: auditRowKey is scoped to the separate player-card research closure.
 function slitResearchRowKey(row,d){const r=row?.raw;if(!v24valid(row,d)||r?.date!==d)return null;const v=num(r.stadium_number),n=num(r.race_number);if(!Number.isInteger(v)||v<1||v>24||!Number.isInteger(n)||n<1||n>12)return null;const ids=Array.from({length:6},(_,i)=>String(r.racers?.[i+1]?.number??''));if(!ids.every(x=>/^\d+$/.test(x)&&Number(x)>0)||new Set(ids).size!==6)return null;return d+'/'+v+'/'+n}
 const make=()=>({n:0,abs:0,races:0,fast:0,pairs:0,agree:0,ties:0});
 function add(m,p,a){
  for(let i=0;i<6;i++)if(valid(p[i])&&valid(a[i])){m.n++;m.abs+=Math.abs(p[i]-a[i]);}
  if(!p.every(valid)||!a.every(valid))return;
  m.races++;
  const minP=Math.min(...p),minA=Math.min(...a);
  // Credit only a unique predicted fastest boat, allowing actual ties.
  const winners=p.map((x,i)=>Math.abs(x-minP)<1e-9?i:-1).filter(i=>i>=0);
  if(winners.length===1&&Math.abs(a[winners[0]]-minA)<1e-9)m.fast++;
  for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
   const d=a[i]-a[j],q=p[i]-p[j];if(Math.abs(d)<1e-9){m.ties++;continue;}
   m.pairs++;if(Math.abs(q)>=1e-9&&Math.sign(d)===Math.sign(q))m.agree++;
  }
 }
 const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
 // Paired comparisons: baseline and contextual ST on exactly the same boats.
 let groupResult=null;
 const crossKinds=['playerCourse','playerWind','playerDay','windSpeed','speedWave','venueWindCourse'];
 const groupKinds=['venue','wind','speed','wave','day','course','player',...crossKinds];
 let groupPeriods=null;
 const groupMaps=()=>Object.fromEntries(groupKinds.map(k=>[k,new Map()]));
 function groupGet(groups,kind,key,label){let g=groups[kind].get(key);if(!g){g={key,label,base:make(),ctx:make(),n:0,sum:0,sq:0,phases:[{n:0,b:0,c:0},{n:0,b:0,c:0}]};groups[kind].set(key,g)}return g}
 function groupBoat(g,b,c,a,phase){if(!valid(b)||!valid(c)||!valid(a))return;g.n++;g.base.n++;g.ctx.n++;const be=Math.abs(b-a),ce=Math.abs(c-a);g.base.abs+=be;g.ctx.abs+=ce;const e=c-a;g.sum+=e;g.sq+=e*e;if(phase===0||phase===1){const p=g.phases[phase];p.n++;p.b+=be;p.c+=ce}}
 function groupRace(g,b,c,a,phase){for(let i=0;i<6;i++)groupBoat(g,b[i],c[i],a[i],phase);if(!a.every((v,i)=>valid(v)&&valid(b[i])&&valid(c[i])))return;
  // Reuse the existing race metric rules without counting boat errors twice.
  const x=make(),y=make();add(x,b,a);add(y,c,a);
  for(const k of ['races','fast','pairs','agree','ties']){g.base[k]+=x[k];g.ctx[k]+=y[k]}
 }
 function groupBand(v,step,unit){if(v===null)return '不明';const lo=Math.floor(v/step)*step;return lo+'〜'+(lo+step-1)+unit}
 function groupWind(wx){if(wx.w===0)return '無風';if(wx.w===null||wx.d===null||wx.d===17)return '不明';return windName(wx.d)}
 function groupCollect(groups,r,display,b,c,a,phase){
  const wx=v19weather(r.preview),day=num(r.day_number),v=num(r.stadium_number),wind=groupWind(wx),speed=groupBand(wx.w,3,'m/s'),wave=groupBand(wx.h,3,'cm'),dk=Number.isInteger(day)&&day>=1?String(day):'不明';
  for(const [kind,key,label] of [['venue',String(v),venues[v]||'不明'],['wind',wind,wind],['speed',speed,speed],['wave',wave,wave],['day',dk,dk==='不明'?dk:day===1?'初日':dk+'日目']])groupRace(groupGet(groups,kind,key,label),b,c,a,phase);
  for(const [kind,parts] of [['windSpeed',[wind,speed]],['speedWave',[speed,wave]]]){
   if(!parts.includes('不明'))groupRace(groupGet(groups,kind,parts.join('/'),parts.join(' × ')),b,c,a,phase);
  }
  for(const x of display){const i=x.lane-1,co=x.course===null?'不明':String(x.course),p=r.racers?.[i+1],id=String(p?.number??'');
   groupBoat(groupGet(groups,'course',co,co==='不明'?co:co+'コース'),b[i],c[i],a[i],phase);
   const name=id+' '+String(p?.name??''),course=co==='不明'?co:co+'コース',dayLabel=dk==='不明'?dk:dk==='1'?'初日':dk+'日目';
   if(id){
    groupBoat(groupGet(groups,'player',id,name),b[i],c[i],a[i],phase);
    for(const [kind,part,label] of [['playerCourse',co,course],['playerWind',wind,wind],['playerDay',dk,dayLabel]]){
     if(part!=='不明')groupBoat(groupGet(groups,kind,id+'/'+part,name+' × '+label),b[i],c[i],a[i],phase);
    }
   }
   if(wind!=='不明'&&co!=='不明')groupBoat(groupGet(groups,'venueWindCourse',[v,wind,co].join('/'),(venues[v]||'不明')+' × '+wind+' × '+course),b[i],c[i],a[i],phase);
  }
 }
 function groupRender(){
  if(!groupResult)return;
  const kind=el('slitGroup').value,q=el('slitPlayerFilter').value.trim().toLowerCase(),isCross=crossKinds.includes(kind),isPlayer=kind.startsWith('player'),isBoat=isPlayer||kind==='course'||kind==='venueWindCourse',searchable=isPlayer||isCross,min=Number(el('slitGroupMin').value);
  el('slitPlayerLabel').hidden=!searchable;el('slitPlayerFilter').disabled=!searchable;
  let rows=Array.from(groupResult[kind].values()).filter(g=>g.n>=min);
  if(searchable){rows=rows.filter(g=>!q||g.label.toLowerCase().includes(q));rows.sort((a,b)=>b.n-a.n||a.key.localeCompare(b.key))}
  else rows.sort((a,b)=>a.key.localeCompare(b.key,'ja',{numeric:true}));
  const total=rows.length;if(searchable)rows=rows.slice(0,30);
  el('slitGroupNote').textContent='該当 '+total+'区分（最低 '+min+'艇）'+(searchable?'／最大30区分（比較艇数順）、条件で検索。':'。')+' 前半 '+groupPeriods[0]+'／後半 '+groupPeriods[1]+'。誤差は秒、偏り＝推定−実測、SD＝標準偏差。各半期30艇未満は差を表示しない。過去の記述比較であり独立検証・有意差ではない。クロス集計は該当条件不明を除外。';
  const f=x=>x.toFixed(4),lines=rows.map(g=>{
   const mb=g.base.abs/g.n,mc=g.ctx.abs/g.n,bias=g.sum/g.n,sd=Math.sqrt(Math.max(0,g.sq/g.n-bias*bias));
   const metrics=g.label+'／'+g.n+'艇'+(g.n<30?'（少数）':'')+'\nMAE 公表 '+f(mb)+' → 30日 '+f(mc)+'／差 '+f(mc-mb)+'\n30日 偏り '+f(bias)+'／SD '+f(sd);
   const parts=g.phases.map(p=>p.n>=30?f((p.c-p.b)/p.n)+'（'+p.n+'艇）':'不足（'+p.n+'艇）');
   const report=metrics+'\nMAE差 前半 '+parts[0]+'／後半 '+parts[1];
   return isBoat?report:report+'\n6艇共通 '+g.ctx.races+'R／最速 '+pct(g.base.fast,g.base.races)+' → '+pct(g.ctx.fast,g.ctx.races)+'／先後 '+pct(g.base.agree,g.base.pairs)+' → '+pct(g.ctx.agree,g.ctx.pairs);
  });
  el('slitGroupReport').textContent=lines.join('\n\n')||'比較可能なデータがありません。';
 }
 el('slitGroup').onchange=groupRender;el('slitPlayerFilter').oninput=groupRender;el('slitGroupMin').onchange=groupRender;
 // Dedicated local archive; no writes to historical race/model stores.
 const slitArchiveName='sol-boat-st-research-results-v1';
 let slitArchiveBusy=false,slitArchivePromise=null,slitSavedMeta=[];
 function slitArchive(){if(!slitArchivePromise)slitArchivePromise=new Promise((resolve,reject)=>{const q=indexedDB.open(slitArchiveName,1);q.onupgradeneeded=()=>{const db=q.result;db.createObjectStore('summaries',{keyPath:'id'});db.createObjectStore('details',{keyPath:'id'});db.createObjectStore('protocol',{keyPath:'id'})};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)}).catch(e=>{slitArchivePromise=null;throw e});return slitArchivePromise}
 async function slitGet(store,id){const db=await slitArchive();return new Promise((resolve,reject)=>{const q=db.transaction(store).objectStore(store).get(id);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
 async function slitList(){const db=await slitArchive();return new Promise((resolve,reject)=>{const q=db.transaction('summaries').objectStore('summaries').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
 async function slitFingerprint(){return v30hash(new TextEncoder().encode(JSON.stringify(Array.from(document.scripts,x=>[x.getAttribute('src')||'',x.textContent]))))}
 async function slitSave(meta,groups){
  const db=await slitArchive(),hash=await v30hash(new TextEncoder().encode(JSON.stringify([meta.mode,meta.start,meta.end,meta.code,meta.days,meta.races,meta.all,meta.paired,meta.report,groupKinds.map(k=>Array.from(groups[k].entries()))]))),id='st-'+hash;
  return new Promise((resolve,reject)=>{const tx=db.transaction(['summaries','details'],'readwrite'),a=tx.objectStore('summaries'),q=a.get(id);let added=false;
   q.onsuccess=()=>{if(q.result)return;a.add({...meta,id,savedAt:new Date().toISOString()});tx.objectStore('details').add({id,groups});added=true};
   tx.oncomplete=()=>resolve({id,added});tx.onabort=()=>reject(tx.error||Error('保存中断'));tx.onerror=()=>reject(tx.error||Error('保存失敗'));
  });
 }
 async function slitRefresh(){
  slitSavedMeta=(await slitList()).sort((a,b)=>b.savedAt.localeCompare(a.savedAt));
  for(const id of ['slitSavedA','slitSavedB']){const select=el(id),old=select.value;select.replaceChildren();for(const m of slitSavedMeta){const o=document.createElement('option');o.value=m.id;o.textContent=m.start+'〜'+v7date(m.end,-1)+'／'+m.races+'R'+(m.mode==='fixed'?'／固定':'');select.append(o)}if(slitSavedMeta.some(x=>x.id===old))select.value=old;else if(id==='slitSavedB'&&slitSavedMeta.length>1)select.selectedIndex=1;}
  el('slitSavedCompare').disabled=slitSavedMeta.length<2;el('slitSavedLoad').disabled=!slitSavedMeta.length;el('slitSavedCSV').disabled=!slitSavedMeta.length;el('slitSavedStatus').textContent='端末内保存 '+slitSavedMeta.length+'件（同一内容は重複保存しません）';
 }
 async function slitGuard(status,fn){if(v21busy||v27busy||slitArchiveBusy){el(status).textContent='別の処理中です';return}slitArchiveBusy=true;try{await fn()}catch(e){el(status).textContent='処理未完了：'+e.message}finally{slitArchiveBusy=false}}
 function slitCompare(){
  const a=slitSavedMeta.find(x=>x.id===el('slitSavedA').value),b=slitSavedMeta.find(x=>x.id===el('slitSavedB').value);if(!a||!b||a.id===b.id)throw Error('異なる2件を選択してください');
  const summary=m=>[m.start+'〜'+v7date(m.end,-1)+'／保存 '+m.days+'/'+m.span+'日／'+m.races+'R','【3方式共通】',...m.paired.map((x,i)=>line(['公表平均ST','7日履歴','30日条件別'][i],x))].join('\n');
  const overlap=a.start<b.end&&b.start<a.end,mae=m=>m.paired[0].n&&m.paired[2].n?(m.paired[2].abs/m.paired[2].n-m.paired[0].abs/m.paired[0].n).toFixed(4):'—';
  el('slitSavedReport').textContent=['結果A',summary(a),'結果B',summary(b),'30日−公表のMAE差 A '+mae(a)+'／B '+mae(b),'期間 '+(overlap?'重複あり':'重複なし')+'／コード '+(a.code===b.code?'同一':'異なるため単純比較注意'),'別期間の記述比較。統計的有意差や着順改善は判定しません。'].join('\n');
 }
 async function slitLoad(){
  const m=slitSavedMeta.find(x=>x.id===el('slitSavedA').value);if(!m)throw Error('保存結果を選択してください');const detail=await slitGet('details',m.id);
  if(!detail?.groups||!groupKinds.every(k=>detail.groups[k] instanceof Map))throw Error('条件別集計が見つかりません');
  groupResult=detail.groups;groupPeriods=m.periods;el('slitResearchReport').textContent=m.report;el('slitBreakdown').hidden=false;groupRender();el('slitResearchStatus').textContent='保存結果の再表示（再計算なし）';el('slitSavedStatus').textContent='結果Aを再表示しました';
 }
 async function slitProtocolCheck(){
  const p=await slitGet('protocol','fixed-v1'),now=jst();el('slitHoldoutFreeze').disabled=!!p;
  el('slitHoldoutRun').disabled=!p||now<p.end;
  if(!p){el('slitHoldoutStatus').textContent='未登録';el('slitHoldoutReport').textContent='';return null}
  const same=p.code===await slitFingerprint();el('slitHoldoutRun').disabled=!same||now<p.end;
  el('slitHoldoutReport').textContent=['登録日 '+p.frozen,'固定対象 '+p.start+'〜'+v7date(p.end,-1)+'（30日）','照合コード '+p.code,'コード照合 '+(same?'一致':'不一致：評価不可'),'端末内登録・最終展示を使う事後評価。前日までの履歴で日別推定。'].join('\n');
  el('slitHoldoutStatus').textContent=!same?'コード変更のため固定検証不可':now<p.end?'固定済み・対象期間終了待ち':'固定期間終了・検証可能';return p;
 }
 async function slitFreeze(){
  const frozen=jst(),start=v7date(frozen,1),end=v7date(start,30),code=await slitFingerprint(),db=await slitArchive();
  if(await slitGet('protocol','fixed-v1')){await slitProtocolCheck();return}
  await new Promise((resolve,reject)=>{const tx=db.transaction('protocol','readwrite');tx.objectStore('protocol').add({id:'fixed-v1',frozen,start,end,code,created:new Date().toISOString()});tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('固定失敗'));tx.onerror=()=>reject(tx.error||Error('固定失敗'))});await slitProtocolCheck();
 }
 el('slitSavedRefresh').onclick=()=>slitGuard('slitSavedStatus',slitRefresh);
 el('slitSavedCompare').onclick=()=>slitGuard('slitSavedStatus',slitCompare);
 el('slitSavedLoad').onclick=()=>slitGuard('slitSavedStatus',slitLoad);
 el('slitHoldoutFreeze').onclick=()=>slitGuard('slitHoldoutStatus',slitFreeze);
 el('slitHoldoutCheck').onclick=()=>slitGuard('slitHoldoutStatus',slitProtocolCheck);
 el('slitHoldoutRun').onclick=()=>run(true);
 slitRefresh().catch(e=>{el('slitSavedStatus').textContent='保存一覧未取得：'+e.message});
 slitProtocolCheck().catch(e=>{el('slitHoldoutStatus').textContent='固定条件未取得：'+e.message;el('slitHoldoutRun').disabled=true});
 // Cloud copies of the separate ST research archive. Never write historical race/model data.
 const slitCloudPattern=/^research-v30-(st-report-v1|st-protocol-v1)-([a-f0-9]{64})\.json\.gz$/;
 const slitHex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 const slitCount=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
 const slitNumber=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
 function slitCloudProtocol(p){
  if(!p||p.id!=='fixed-v1'||!v28validDate(p.frozen)||p.frozen>jst()||p.start!==v7date(p.frozen,1)||p.end!==v7date(p.start,30)||!slitHex(p.code)||typeof p.created!=='string'||!Number.isFinite(Date.parse(p.created)))throw Error('固定登録情報が不正です');
  return {id:p.id,frozen:p.frozen,start:p.start,end:p.end,code:p.code,created:p.created};
 }
 function slitCloudMetric(m,max){
  if(!m||!slitCount(m.n,max)||!slitNumber(m.abs,0,m.n+1e-7)||!slitCount(m.races,Math.floor(max/6))||!slitCount(m.fast,m.races)||!slitCount(m.pairs,15*m.races)||!slitCount(m.agree,m.pairs)||!slitCount(m.ties,15*m.races)||m.pairs+m.ties!==15*m.races||m.races*6>m.n)throw Error('集計指標が不正です');
 }
 async function slitCloudReport(m,entries){
  if(!m||!['fixed','retrospective'].includes(m.mode)||!v28validDate(m.start)||!v28validDate(m.end)||m.end>jst()||![30,90,365].includes(m.span)||m.end!==v7date(m.start,m.span)||!slitCount(m.days,m.span)||!slitCount(m.races,m.days*288)||!m.races||!slitHex(m.code)||!/^st-[a-f0-9]{64}$/.test(m.id||'')||typeof m.savedAt!=='string'||!Number.isFinite(Date.parse(m.savedAt))||typeof m.report!=='string'||m.report.length>100000||!Array.isArray(m.periods)||!Array.isArray(m.all)||m.all.length!==3||!Array.isArray(m.paired)||m.paired.length!==3||!Array.isArray(entries)||entries.length!==groupKinds.length)throw Error('ST検証結果の形式が不正です');
  const mid=v7date(m.start,Math.floor(m.span/2)),periods=[m.start+'〜'+v7date(mid,-1),mid+'〜'+v7date(m.end,-1)];
  if(JSON.stringify(m.periods)!==JSON.stringify(periods)||m.mode==='fixed'&&m.span!==30)throw Error('検証期間が不正です');
  const max=m.races*6;
  for(const z of [...m.all,...m.paired])slitCloudMetric(z,max);
  const groups=groupMaps();
  for(let i=0;i<groupKinds.length;i++){const kind=groupKinds[i],rows=entries[i];if(!Array.isArray(rows)||rows.length>30000)throw Error('条件別集計が不正です');
   for(const pair of rows){if(!Array.isArray(pair)||pair.length!==2)throw Error('条件別データが不正です');const [k,g]=pair;
    if(typeof k!=='string'||k.length>150||groups[kind].has(k)||!g||g.key!==k||typeof g.label!=='string'||g.label.length>300||!slitCount(g.n,max)||!slitNumber(g.sum,-g.n,g.n)||!slitNumber(g.sq,0,g.n+1e-7)||!Array.isArray(g.phases)||g.phases.length!==2)throw Error('条件別集計の数値が不正です');
    slitCloudMetric(g.base,max);slitCloudMetric(g.ctx,max);
    if(g.base.n!==g.n||g.ctx.n!==g.n||g.phases.some(p=>!p||!slitCount(p.n,g.n)||!slitNumber(p.b,0,p.n+1e-7)||!slitNumber(p.c,0,p.n+1e-7))||g.phases[0].n+g.phases[1].n!==g.n)throw Error('条件別集計の件数不一致');
    groups[kind].set(k,g);
   }
  }
  const hash=await v30hash(new TextEncoder().encode(JSON.stringify([m.mode,m.start,m.end,m.code,m.days,m.races,m.all,m.paired,m.report,entries])));
  if(m.id!=='st-'+hash)throw Error('ST集計内容のSHA-256不一致');
  return groups;
 }
 async function slitCloudTask(fn,auto=false){
  const out=el('slitCloudStatus');
  if(!v29session){el('slitCloudAuto').checked=false;if(!auto)out.textContent='保存・設定でSupabaseへログインしてください。';return}
  if(v29busy||v30running||v21busy||v27busy||slitArchiveBusy){if(!auto)out.textContent='別の処理中です。終了後に実行してください。';return}
  slitArchiveBusy=true;
  try{await v29action(async()=>{try{await fn(out)}catch(e){out.textContent='クラウド処理未完了：'+e.message}})}finally{slitArchiveBusy=false}
 }
 async function slitCloudSave(auto=false){
  if(auto&&(!el('slitCloudAuto').checked||document.hidden))return;
  return slitCloudTask(async out=>{
   const rows=await slitList(),protocol=await slitGet('protocol','fixed-v1');let done=0,added=0,skipped=0;
   if(!rows.length&&!protocol){out.textContent='保存対象がありません。';return}
   const allowed=()=>!auto||el('slitCloudAuto').checked&&!document.hidden&&!!v29session;
   const save=async(kind,data)=>{if(!allowed())return false;const z=await v30put(kind,{format:'sol-boat-st-cloud-v1',kind,data});done++;if(z.skipped)skipped++;else added++;return true};
   if(protocol){out.textContent='固定登録情報を保存・照合中';if(!await save('st-protocol-v1',slitCloudProtocol(protocol)))return}
   for(let i=0;i<rows.length;i++){if(!allowed()){out.textContent='自動保存停止・照合済み '+done+'件';return}out.textContent='ST研究結果の保存・照合 '+(i+1)+'/'+rows.length;
    const m=rows[i],d=await slitGet('details',m.id);if(!d?.groups||!groupKinds.every(k=>d.groups[k] instanceof Map))throw Error('端末の条件別集計がありません');
    const entries=groupKinds.map(k=>Array.from(d.groups[k].entries()));await slitCloudReport(m,entries);
    if(!await save('st-report-v1',{meta:m,entries}))return;
   }
   out.textContent='クラウド保存・照合完了 '+done+'件（研究結果 '+rows.length+'件／固定登録 '+(protocol?1:0)+'件）／新規 '+added+'件・同一内容 '+skipped+'件。最終確認 '+new Date().toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'});
  },auto);
 }
 async function slitCloudList(){return slitCloudTask(async out=>{
  const sel=el('slitCloudFile');sel.replaceChildren();let found=0,scanned=0;
  for(let offset=0;offset<10000;offset+=100){
   const r=await v29request('/storage/v1/object/list/'+v29bucket,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',limit:100,offset,sortBy:{column:'name',order:'asc'}})}),rows=await r.json();
   if(!Array.isArray(rows))throw Error('一覧形式が不正です');scanned+=rows.length;
   for(const row of rows){const m=slitCloudPattern.exec(String(row.name));if(!m)continue;const o=document.createElement('option');o.value=row.name;o.textContent=(m[1]==='st-protocol-v1'?'固定登録':'ST集計')+' ／ '+String(row.updated_at||row.created_at||'日時不明').slice(0,19)+' ／ '+m[2].slice(0,12);sel.append(o);found++}
   if(rows.length<100)break;
  }
  out.textContent='復元候補 '+found+'件／一覧 '+scanned+'件確認'+(scanned>=10000?'（一覧上限）':'')+'。対象を選択してください。';
 })}
 async function slitCloudRead(name){
  const match=slitCloudPattern.exec(name);if(!match)throw Error('復元候補を選択してください');
  const r=await v29request('/storage/v1/object/authenticated/'+v29bucket+'/'+encodeURIComponent(name));if(!r.body)throw Error('ファイル内容がありません');
  const reader=r.body.pipeThrough(new DecompressionStream('gzip')).getReader(),parts=[];let size=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>128*1048576)throw Error('展開上限128MBを超えました');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}
  const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.byteLength}
  if(await v30hash(bytes)!==match[2])throw Error('ファイルSHA-256不一致');
  const x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(x?.format!=='sol-boat-st-cloud-v1'||x.kind!==match[1]||!x.data)throw Error('STクラウド形式が不正です');return x;
 }
 async function slitCloudInsert(stores,record,detail){
  const db=await slitArchive();return new Promise((resolve,reject)=>{
   const tx=db.transaction(stores,'readwrite'),st=tx.objectStore(stores[0]),q=st.get(record.id);let added=false,conflict=false;
   q.onsuccess=()=>{if(q.result){if(stores[0]==='protocol'){if(JSON.stringify(slitCloudProtocol(q.result))!==JSON.stringify(record))conflict=true;return}if(q.result.id!==record.id){conflict=true;return}return}
    st.add(record);if(detail)tx.objectStore('details').add(detail);added=true};
   tx.oncomplete=()=>conflict?reject(Error('異なる固定登録が存在します。上書きしません。')):resolve(added);
   tx.onabort=()=>reject(tx.error||Error('復元中断'));tx.onerror=()=>reject(tx.error||Error('復元失敗'));
  })
 }
 async function slitCloudRestore(apply=false){return slitCloudTask(async out=>{
  const x=await slitCloudRead(el('slitCloudFile').value);
  if(x.kind==='st-protocol-v1'){const p=slitCloudProtocol(x.data);const added=apply?await slitCloudInsert(['protocol'],p):false;out.textContent=(apply?(added?'固定登録の追加復元完了':'同一固定登録あり・上書きなし'):'固定登録の内容照合成功')+'／'+p.start+'〜'+v7date(p.end,-1)+'／コード '+p.code;if(apply)await slitProtocolCheck();return}
  const m=x.data.meta,groups=await slitCloudReport(m,x.data.entries);
  if(m.mode==='fixed'){const p=await slitGet('protocol','fixed-v1');if(!p||p.code!==m.code||p.start!==m.start||p.end!==m.end)throw Error('先に対応する固定登録情報を復元してください')}
  const added=apply?await slitCloudInsert(['summaries','details'],m,{id:m.id,groups}):false;
  if(apply)await slitRefresh();out.textContent=(apply?(added?'ST集計の追加復元完了':'同一IDの結果あり・上書きなし'):'ST集計の内容照合成功')+'／'+m.start+'〜'+v7date(m.end,-1)+'／'+m.races+'レース';
 })}
 el('slitCloudSave').onclick=()=>slitCloudSave();
 el('slitCloudAuto').onchange=()=>{if(el('slitCloudAuto').checked){if(!v29session){el('slitCloudAuto').checked=false;el('slitCloudStatus').textContent='先にクラウドへログインしてください';return}el('slitCloudStatus').textContent='自動保存を有効化（ページ表示中・5分間隔）';slitCloudSave(true)}else el('slitCloudStatus').textContent='自動保存停止'};
 el('slitCloudList').onclick=slitCloudList;el('slitCloudCheck').onclick=()=>slitCloudRestore(false);el('slitCloudRestore').onclick=()=>slitCloudRestore(true);
 setInterval(()=>{if(!v29session&&el('slitCloudAuto').checked){el('slitCloudAuto').checked=false;el('slitCloudStatus').textContent='自動保存停止（再ログインが必要）';return}slitCloudSave(true)},300000);
 // CSV: all saved groups, not just the visible search results. Text cells are formula-safe.
 function slitCSVCell(x){
  if(x===null||x===undefined)return '';
  if(typeof x==='number')return Number.isFinite(x)?String(x):'';
  let v=String(x);if(/^[\s\u0000-\u001f]*[=+\-@]/.test(v)||/^[\t\r\n]/.test(v))v="'"+v;
  return '"'+v.replace(/"/g,'""')+'"';
 }
 async function slitCSV(){
  const m=slitSavedMeta.find(x=>x.id===el('slitSavedA').value);if(!m)throw Error('結果Aを選択してください');
  const d=await slitGet('details',m.id);if(!d?.groups||!groupKinds.every(k=>d.groups[k] instanceof Map))throw Error('保存済み集計がありません');
  const groups=await slitCloudReport(m,groupKinds.map(k=>Array.from(d.groups[k].entries())));
  const names=['公表平均ST','7日履歴','30日条件別'];
  const kindName={venue:'会場',wind:'風向',speed:'風速',wave:'波高',day:'開催日番号',course:'展示コース',player:'選手',playerCourse:'選手×展示コース',playerWind:'選手×風向',playerDay:'選手×開催日番号',windSpeed:'風向×風速',speedWave:'風速×波高',venueWindCourse:'会場×風向×展示コース'};
  const rows=[['検証開始','検証終了','保存日数','対象日数','総レース数','集計区分','条件ID','条件','推定方式','比較艇数','MAE秒','偏り秒','誤差SD秒','6艇共通レース数','最速一致率%','艇間先後比較組数','艇間先後一致率%','実ST同着除外組数','MAE差秒（30日−公表）','前半MAE差秒','前半比較艇数','後半MAE差秒','後半比較艇数','コードSHA256','結果ID','検証報告（全体・信頼区間を含む場合あり）']];
  const ratio=(n,d,scale=1)=>d?scale*n/d:null;
  function row(kind,key,label,method,z,g=null,report=''){
   const contextual=g&&method===names[2],ph=g?.phases||[],diff=p=>p&&p.n>=30?(p.c-p.b)/p.n:null;
   const bias=contextual&&g.n?g.sum/g.n:null,sd=bias===null?null:Math.sqrt(Math.max(0,g.sq/g.n-bias*bias));
   const boatOnly=kind==='展示コース'||kind.startsWith('選手')||kind==='会場×風向×展示コース';
   rows.push([m.start,v7date(m.end,-1),m.days,m.span,m.races,kind,key,label,method,z.n,ratio(z.abs,z.n),bias,sd,boatOnly?null:z.races,ratio(z.fast,z.races,100),boatOnly?null:z.pairs,ratio(z.agree,z.pairs,100),boatOnly?null:z.ties,contextual&&g.n?(g.ctx.abs-g.base.abs)/g.n:null,contextual?diff(ph[0]):null,contextual?ph[0]?.n:null,contextual?diff(ph[1]):null,contextual?ph[1]?.n:null,m.code,m.id,report]);
  }
  for(const [key,metrics] of [['各方式の利用可能範囲',m.all],['3方式共通',m.paired]])metrics.forEach((z,i)=>row(key,'','全体',names[i],z,null,key==='3方式共通'&&i===2?m.report:''));
  for(const kind of groupKinds)for(const g of groups[kind].values()){if(!g.n)continue;row(kindName[kind],g.key,g.label,names[0],g.base,g);row(kindName[kind],g.key,g.label,names[2],g.ctx,g)}
  const csv='\ufeff'+rows.map(a=>a.map(slitCSVCell).join(',')).join('\r\n')+'\r\n';
  v28download(new Blob([csv],{type:'text/csv;charset=utf-8'}),'SOL_ST_'+m.start+'_'+v7date(m.end,-1)+'_'+m.id.slice(3,11)+'.csv');
  el('slitSavedStatus').textContent='CSV出力を開始：'+(rows.length-1)+'行。全区分・全件（少数例を含む）。端末のダウンロードを確認してください。';
 }
 el('slitSavedCSV').onclick=()=>slitGuard('slitSavedStatus',slitCSV);
 // Approximate paired 95% intervals using non-overlapping seven-calendar-day clusters.
 // Ratio-of-sums estimator with cluster residual variance; never treat boats as IID.
 function slitClusterCI(blocks,den,num){
  const xs=blocks.map(b=>({n:b[den],s:b[num]})).filter(b=>b.n>0),g=xs.length,n=xs.reduce((a,b)=>a+b.n,0);
  if(g<20||!n)return null;
  const mean=xs.reduce((a,b)=>a+b.s,0)/n;
  const se=Math.sqrt(g/(g-1)*xs.reduce((a,b)=>a+(b.s-mean*b.n)**2,0))/n;
  return {mean,lo:mean-2.1*se,hi:mean+2.1*se,g,n};
 }
 function slitCIReport(blocks,days,span){
  const lines=['【対応のある差の約95%信頼区間（30日条件別−公表平均、3方式共通）】','7暦日単位のクラスター分散・係数2.1の近似区間。ブロック間の独立を仮定。20ブロック以上かつ保存日80%以上が必要。'];
  if(days<Math.ceil(span*.8))return [...lines,'保存日不足：信頼区間を表示しません。'];
  const fmt=(v,k)=> (v*k).toFixed(k===100?2:5);
  for(const [label,den,num,k,unit] of [['MAE差','n','err',1,'秒'],['最速一致率差','races','fast',100,'pt'],['艇間先後一致率差','pairs','agree',100,'pt']]){
   const x=slitClusterCI(blocks,den,num);
   lines.push(x?label+' '+fmt(x.mean,k)+unit+'／区間 ['+fmt(x.lo,k)+', '+fmt(x.hi,k)+']'+unit+'／'+x.g+'ブロック':label+'：比較可能なブロック不足');
  }
  lines.push('探索的な全体比較のみ。長期の相関・欠測・多重比較は未調整。条件別の有意差、着順・収益の改善は判断できません。');
  return lines;
 }
 // Historical paired absolute-error distribution, not prospective coverage.
 const slitDistLabels=['公表平均ST','7日履歴','30日条件別'];
 const slitDistMake=()=>({n:0,signed:0,sq:0,abs:0,bins:new Uint32Array(1001)});
 function slitDistAdd(d,p,a){
  if(!valid(p)||!valid(a))return;
  const e=p-a,abs=Math.abs(e),bin=Math.min(1000,Math.max(0,Math.ceil(abs*1000-1e-9)));
  d.n++;d.signed+=e;d.sq+=e*e;d.abs+=abs;d.bins[bin]++;
 }
 function slitDistWithin(d,ms){let n=0;for(let i=0;i<=ms;i++)n+=d.bins[i];return n}
 function slitDistQuantile(d,q){
  if(!d.n)return null;
  const target=Math.ceil(d.n*q);let sum=0;
  for(let i=0;i<d.bins.length;i++){sum+=d.bins[i];if(sum>=target)return i/1000}
  return null;
 }
 function slitDistReport(ds,courseDs){
  const lines=['【ST推定誤差の分布・ばらつき（研究用）】','3方式共通の艇のみ比較。誤差＝推定ST−実ST、絶対誤差の分位点は0.001秒単位の上側丸め。過去の実測分布であり、次のレースの予測区間・的中確率ではありません。'];
  const f=x=>x===null?'—':x.toFixed(3),bar=(n,d)=>d?'■'.repeat(Math.round(10*n/d))+'□'.repeat(10-Math.round(10*n/d)):'—';
  for(let i=0;i<ds.length;i++){
   const d=ds[i];if(!d.n){lines.push(slitDistLabels[i]+'：比較対象なし');continue}
   const counts=[30,50,100].map(ms=>slitDistWithin(d,ms));
   lines.push(slitDistLabels[i]+'／'+d.n+'艇','0.03秒以内 '+bar(counts[0],d.n)+' '+pct(counts[0],d.n),'0.05秒以内 '+bar(counts[1],d.n)+' '+pct(counts[1],d.n),'0.10秒以内 '+bar(counts[2],d.n)+' '+pct(counts[2],d.n),'0.10秒超 '+pct(d.n-counts[2],d.n)+'／平均偏り '+(d.signed/d.n).toFixed(4)+'秒','絶対誤差中央値 '+f(slitDistQuantile(d,.5))+'秒／80%点 '+f(slitDistQuantile(d,.8))+'秒／90%点 '+f(slitDistQuantile(d,.9))+'秒');
  }
  lines.push('【展示コース別：0.05秒以内の割合（公表→30日）】');
  for(let co=1;co<=6;co++){const [b,c]=courseDs[co-1];lines.push(co+'コース／'+b.n+'艇：'+(b.n<100?'100艇未満のため表示なし':pct(slitDistWithin(b,50),b.n)+' → '+pct(slitDistWithin(c,50),c.n)+'／30日90%点 '+f(slitDistQuantile(c,.9))+'秒'))}
  lines.push('展示コース不明はコース別のみ除外。条件別の有意差・未来の誤差幅・着順予測の改善は判定しません。');
  return lines;
 }
 // Compare the two methods without requiring availability of the 7-day estimate.
 function slitTwoDistReport(ds,courseDs,metrics,wins,threeN){
  const [b,c]=ds,f=x=>x===null?'—':x.toFixed(3);
  const lines=['【2方式共通サンプル：公表平均ST vs 30日条件別】','実ST・公表平均・30日推定が揃う艇を比較。7日履歴の有無は問わない。3方式共通 '+threeN+'艇／2方式共通 '+b.n+'艇。',line('公表平均ST',metrics[0]),line('30日条件別',metrics[1])];
  if(!b.n)return [...lines,'比較可能な艇がありません。'];
  for(let i=0;i<2;i++){
   const d=ds[i];lines.push((i===0?'公表平均ST':'30日条件別')+'／'+d.n+'艇',
    '0.03秒以内 '+pct(slitDistWithin(d,30),d.n)+'／0.05秒以内 '+pct(slitDistWithin(d,50),d.n)+'／0.10秒以内 '+pct(slitDistWithin(d,100),d.n),
    '0.10秒超 '+pct(d.n-slitDistWithin(d,100),d.n)+'／0.15秒超 '+pct(d.n-slitDistWithin(d,150),d.n)+'／0.20秒超 '+pct(d.n-slitDistWithin(d,200),d.n),
    '絶対誤差中央値 '+f(slitDistQuantile(d,.5))+'秒／80%点 '+f(slitDistQuantile(d,.8))+'秒／90%点 '+f(slitDistQuantile(d,.9))+'秒／95%点 '+f(slitDistQuantile(d,.95))+'秒',
    '平均偏り '+(d.signed/d.n).toFixed(4)+'秒／RMSE '+Math.sqrt(d.sq/d.n).toFixed(4)+'秒');
  }
  lines.push('艇ごとの絶対誤差比較：30日が小さい '+pct(wins[0],b.n)+'／同じ '+pct(wins[1],b.n)+'／公表が小さい '+pct(wins[2],b.n));
  lines.push('【2方式共通・展示コース別（公表→30日）】');
  for(let co=1;co<=6;co++){const [x,y]=courseDs[co-1];lines.push(co+'コース／'+x.n+'艇：'+(x.n<100?'100艇未満のため表示なし':'MAE '+(x.abs/x.n).toFixed(4)+' → '+(y.abs/y.n).toFixed(4)+'秒／0.05秒以内 '+pct(slitDistWithin(x,50),x.n)+' → '+pct(slitDistWithin(y,50),y.n)+'／0.10秒超 '+pct(x.n-slitDistWithin(x,100),x.n)+' → '+pct(y.n-slitDistWithin(y,100),y.n)));}
  lines.push('誤差分位点は0.001秒単位の上側丸め。展示コース不明はコース別のみ除外。最速・先後一致率は6艇共通のレースのみ。過去の記述比較であり、将来の誤差や着順の改善は保証しません。');
  return lines;
 }
 // Exploratory chronological holdout; no live prediction or fixed evaluation changes.
 function slitHybridMake(three){
  const weights=[];
  for(let b=4;b>=0;b--)for(let h=three?4-b:0;h>=0;h--)weights.push([b,h,4-b-h]);
  return {three,weights,train:weights.map(()=>make()),courses:Array.from({length:6},()=>weights.map(()=>({n:0,abs:0}))),pick:null,test:Array.from({length:three?6:5},make)};
 }
 function slitHybridBlend(w,b,h,c,i){
  if((w[0]&&!valid(b[i]))||(w[1]&&!valid(h[i]))||(w[2]&&!valid(c[i])))return null;
  return (w[0]*(b[i]??0)+w[1]*(h[i]??0)+w[2]*(c[i]??0))/4;
 }
 function slitHybridChoose(metrics,score,min,den,fallback){
  let best=-1;
  for(let j=0;j<metrics.length;j++){
   const x=metrics[j];if(x[den]<min)continue;
   if(best<0||score(x)<score(metrics[best])-1e-12)best=j;
  }
  return best<0?fallback:best;
 }
 function slitHybridLock(z){
  const mae=x=>x.abs/x.n,rank=x=>-x.agree/x.pairs;
  const global=slitHybridChoose(z.train,mae,100,'n',0);
  const relative=slitHybridChoose(z.train,rank,1500,'pairs',global);
  const courses=z.courses.map(xs=>slitHybridChoose(xs,mae,100,'n',global));
  z.pick={global,relative,courses};
 }
 function slitHybridCollect(z,base,h,c,a,display,training){
  const common=a.map((v,i)=>valid(v)&&valid(base[i])&&valid(c[i])&&(!z.three||valid(h[i]))?v:null);
  if(!common.some(valid))return;
  const co=Array(6).fill(null);
  for(const x of display)if(Number.isInteger(x.course)&&x.course>=1&&x.course<=6)co[x.lane-1]=x.course-1;
  const prediction=w=>common.map((v,i)=>valid(v)?slitHybridBlend(w,base,h,c,i):null);
  if(training){
   for(let j=0;j<z.weights.length;j++){
    const p=prediction(z.weights[j]);add(z.train[j],p,common);
    for(let i=0;i<6;i++)if(co[i]!==null&&valid(common[i])&&valid(p[i])){
     const x=z.courses[co[i]][j];x.n++;x.abs+=Math.abs(p[i]-common[i]);
    }
   }
   return;
  }
  if(!z.pick)slitHybridLock(z);
  const {global,relative,courses}=z.pick;
  const byCourse=common.map((v,i)=>valid(v)?slitHybridBlend(z.weights[co[i]===null?global:courses[co[i]]],base,h,c,i):null);
  const preds=[base,...(z.three?[h]:[]),c,prediction(z.weights[global]),prediction(z.weights[relative]),byCourse];
  preds.forEach((p,i)=>add(z.test[i],p,common));
 }
 function slitHybridReport(z,start,mid,end){
  if(!z.pick)slitHybridLock(z);
  const label=z.three?'3方式共通':'2方式共通（7日履歴不問）',lines=['【ハイブリッドST・時系列分離検証：'+label+'】','比率選択期間 '+start+'〜'+v7date(mid,-1)+'／評価期間 '+mid+'〜'+v7date(end,-1),'候補：公表・7日・30日の重みを25%刻み（2方式は7日=0%）。前半のみで比率を選び後半に固定。比率選択は艇100件以上、先後は1500組以上、少数コースは全体MAE比率、全体不足は公表のみ。'];
  const w=j=>z.weights[j].map(v=>v*25+'%').join(' / ');
  lines.push('前半比較艇数 '+z.train[0].n+'／6艇共通 '+z.train[0].races+'R','混合比率（公表 / 7日 / 30日）：全体MAE '+w(z.pick.global)+'／先後一致 '+w(z.pick.relative));
  for(let i=0;i<6;i++)lines.push((i+1)+'コース '+w(z.pick.courses[i])+'／前半 '+z.courses[i][0].n+'艇');
  const names=['公表平均ST',...(z.three?['7日履歴']:[]),'30日条件別','混合：全体MAE重視','混合：艇間先後重視','混合：コース別MAE重視'];
  if(z.test.some(m=>m.n!==z.test[0].n||m.races!==z.test[0].races||m.pairs!==z.test[0].pairs))throw Error('ハイブリッド共通比較件数不一致');
  lines.push('【後半のみ・同一サンプル】',...z.test.map((m,i)=>line(names[i],m)));
  lines.push('探索的比較。後半で最良の方式を選び直して同じ後半を最終評価にしないこと。元のST推定には各対象日より前の履歴を使用。着順・収益改善や将来精度は未確認。');
  return lines;
 }
 // Research only: fit residual corrections after hybrid weights are frozen.
 const slitCorrectionNames=['会場×風向・風速×展示コース','展示STと混合STの差','開催初日・2日目以降×展示コース','F保有×展示コース','選手別残差','直近7日STばらつき×展示コース'];
 function slitCorrectionMake(){return {maps:slitCorrectionNames.map(()=>new Map()),fitN:0,fitDays:new Set(),testDays:new Set(),test:Array.from({length:slitCorrectionNames.length+2},make),covered:Array(slitCorrectionNames.length+1).fill(0)}}
 function slitCorrectionKeys(r,x,p){
  const co=Number.isInteger(x.course)&&x.course>=1&&x.course<=6?x.course:null,l=x.lane,a=r.racers?.[l],e=r.preview?.racers?.[l],wx=v19weather(r.preview);
  const v=num(r.stadium_number),d=num(r.day_number),f=num(a?.flying_count),ex=num(e?.start_timing),id=String(a?.number??'');
  const wind=wx.w===0?'calm':wx.w!==null&&wx.w>0&&wx.d!==null&&wx.d!==17?windName(wx.d)+'/'+(wx.w<3?'1-2':wx.w<6?'3-5':'6+'):null;
  const delta=ex!==null&&Math.abs(ex)<=1?ex-p:null;
  return [
   co!==null&&Number.isInteger(v)&&v>=1&&v<=24&&wind!==null?v+'/'+wind+'/'+co:null,
   delta!==null&&co!==null?co+'/'+(ex<0?'F':delta<-.10?'<-0.10':delta<-.04?'-.10/-.04':delta<.04?'-.04/.04':delta<.10?'.04/.10':'.10+'):null,
   co!==null&&Number.isInteger(d)&&d>=1?co+'/'+(d===1?'first':'later'):null,
   co!==null&&Number.isInteger(f)&&f>=0?co+'/'+(f===0?'0':'1+'):null,
   /^\d+$/.test(id)&&Number(id)>0?id:null,
   co!==null&&x.n>=5&&typeof x.sd==='number'&&Number.isFinite(x.sd)&&x.sd>=0?co+'/'+(x.sd<.04?'low':x.sd<.08?'mid':'high'):null
  ];
 }
 function slitCorrectionDelta(map,key,j){
  const x=key===null?null:map.get(key),min=j===4?20:100;
  if(!x||x.n<min)return null;
  return Math.max(-.03,Math.min(.03,x.sum/(x.n+100)));
 }
 function slitCorrectionCollect(z,hy,r,display,base,h,c,a,day,fitting){
  if(!hy.pick)slitHybridLock(hy);
  const common=a.map((v,i)=>valid(v)&&valid(base[i])&&valid(c[i])?v:null),byLane=Array(6).fill(null);
  for(const x of display)byLane[x.lane-1]=x;
  const p=common.map((v,i)=>{
   if(!valid(v))return null;
   const co=byLane[i]?.course,j=Number.isInteger(co)&&co>=1&&co<=6?hy.pick.courses[co-1]:hy.pick.global;
   return slitHybridBlend(hy.weights[j],base,h,c,i);
  });
  if(!p.some(valid))return;
  if(fitting)z.fitDays.add(day);else z.testDays.add(day);
  const preds=z.maps.map(()=>p.slice()),combined=p.slice();
  for(let i=0;i<6;i++){
   if(!valid(p[i])||!byLane[i])continue;
   const keys=slitCorrectionKeys(r,byLane[i],p[i]);
   if(fitting){
    z.fitN++;
    keys.forEach((key,j)=>{if(key===null)return;const m=z.maps[j],x=m.get(key)||{n:0,sum:0};x.n++;x.sum+=common[i]-p[i];m.set(key,x)});
   }else{
    const ds=[];
    keys.forEach((key,j)=>{const delta=slitCorrectionDelta(z.maps[j],key,j);if(delta===null)return;z.covered[j]++;ds.push(delta);preds[j][i]=Math.max(0,Math.min(1,p[i]+delta))});
    if(ds.length){z.covered[z.maps.length]++;combined[i]=Math.max(0,Math.min(1,p[i]+ds.reduce((a,b)=>a+b,0)/ds.length))}
   }
  }
  if(!fitting)[p,...preds,combined].forEach((q,i)=>add(z.test[i],q,common));
 }
 function slitCorrectionReport(z,start,mid,cut,end){
  const lines=['【条件別ST補正・3期間分離検証（研究用）】','2方式共通（公表・30日）を基準。比率選択 '+start+'〜'+v7date(mid,-1)+'／残差補正学習 '+mid+'〜'+v7date(cut,-1)+'／評価 '+cut+'〜'+v7date(end,-1),'補正学習 '+z.fitN+'艇・'+z.fitDays.size+'保存日／評価 '+z.testDays.size+'保存日。条件ごとの平均残差を100件相当でゼロ方向に縮小、±0.03秒で制限。選手別20件以上、その他100件以上。欠測・少数は補正なし。複合は利用可能な補正の平均（加算しない）。'];
  if(z.test.some(m=>m.n!==z.test[0].n||m.races!==z.test[0].races||m.pairs!==z.test[0].pairs))throw Error('条件別補正の共通比較件数不一致');
  lines.push('【最終期間のみ・同一サンプル】',line('基準：コース別ハイブリッド',z.test[0]));
  [...slitCorrectionNames,'複合補正'].forEach((name,i)=>lines.push(line(name,z.test[i+1])+'／補正適用 '+pct(z.covered[i],z.test[0].n)+'（'+z.covered[i]+'艇）'));
  lines.push('展示・出走表・対象日前の履歴のみ。実進入や本番風は不使用。スロー／ダッシュは実測情報がないため今回未検証。F保有は出走表の値のみ。既に閲覧した期間での再研究は探索的であり、最終評価には新規期間が必要。現行予測未変更。');
  return lines;
 }
 // Four chronological stages: hybrid selection, residual maps, weight fitting, holdout.
 function slitWeightMoments(){return {n:0,xx:Array.from({length:6},()=>Array(6).fill(0)),xy:Array(6).fill(0)}}
 function slitWeightAdd(m,x,y){
  m.n++;
  for(let j=0;j<6;j++){m.xy[j]+=x[j]*y;for(let k=0;k<6;k++)m.xx[j][k]+=x[j]*x[k]}
 }
 function slitWeightFit(m,min){
  if(m.n<min)return null;
  const w=Array(6).fill(0),ridge=.00001*m.n;
  for(let iter=0;iter<100;iter++){
   let change=0;
   for(let j=0;j<6;j++){
    let rhs=m.xy[j];for(let k=0;k<6;k++)if(k!==j)rhs-=m.xx[j][k]*w[k];
    const next=Math.max(0,Math.min(2,rhs/(m.xx[j][j]+ridge)));
    change=Math.max(change,Math.abs(w[j]-next));w[j]=next;
   }
   if(change<1e-8)break;
  }
  return w;
 }
 // Descriptive research only: predicted gaps between exhibition-adjacent boats.
 const slitAdjacentBands=['外側が0.05秒以上早い','外側が0.02〜0.05秒早い','差0.02秒未満','内側が0.02〜0.05秒早い','内側が0.05秒以上早い'];
 function slitAdjacentBand(d){return d<=-.05+1e-9?0:d<=-.02+1e-9?1:d<.02-1e-9?2:d<.05-1e-9?3:4}
 function slitAdjacentGroup(){return {n:0,gapAbs:0,nonTie:0,agree:0,outerAhead:0,outerWin:0,innerWin:0,knownTech:0,outerTech:Array(7).fill(0)}}
 function slitAdjacentMake(){return {seen:0,excluded:0,used:0,tech:0,actualKnown:0,actualChanged:0,frameChanged:0,pairs:Array.from({length:5},()=>Array.from({length:5},slitAdjacentGroup)),overall:Array.from({length:5},slitAdjacentGroup),entry:Array.from({length:3},()=>({n:0,actualKnown:0,actualChanged:0,tech:0,k:Array(7).fill(0)}))}}
 function slitAdjacentAdd(g,pg,ag,ip,op,tech){
  g.n++;g.gapAbs+=Math.abs(pg-ag);
  if(Math.abs(ag)>1e-9){g.nonTie++;if(Math.abs(pg)>1e-9&&Math.sign(pg)===Math.sign(ag))g.agree++}
  g.outerAhead+=+(op<ip);g.outerWin+=+(op===1);g.innerWin+=+(ip===1);
  if(tech!==null){g.knownTech++;if(op===1)g.outerTech[tech]++}
 }
 function slitAdjacentCollect(z,r,display,pred,actual){
  z.seen++;
  if(!pred.every(valid)||!actual.every(valid)||display.length!==6||!display.every(x=>Number.isInteger(x.course)&&x.course>=1&&x.course<=6)||new Set(display.map(x=>x.course)).size!==6){z.excluded++;return}
  const finish=Array.from({length:6},(_,i)=>{const a=r.racers?.[i+1],b=r.result?.racers?.[i+1];return b?.number!=null&&String(b.number)!==String(a?.number)?null:num(b?.place_number)});
  if(!finish.every(x=>Number.isInteger(x)&&x>=1&&x<=6)||new Set(finish).size!==6||!order(r)){z.excluded++;return}
  const lanes=display.slice().sort((a,b)=>a.course-b.course).map(x=>x.lane-1);
  const actualCourse=Array.from({length:6},(_,i)=>num(r.result?.racers?.[i+1]?.course_number));
  const known=actualCourse.every(x=>Number.isInteger(x)&&x>=1&&x<=6)&&new Set(actualCourse).size===6;
  const changed=known&&lanes.some((lane,i)=>actualCourse[lane]!==i+1),frame=lanes.some((lane,i)=>lane!==i);
  const t=num(r.result?.technique_number),winner=finish.indexOf(1),tech=known&&Number.isInteger(t)&&t>=1&&t<=6&&(t!==1||actualCourse[winner]===1)?t:null;
  z.used++;z.frameChanged+=+frame;z.actualKnown+=+known;z.actualChanged+=+changed;z.tech+=+(tech!==null);
  const e=z.entry[0],f=z.entry[frame?2:1];
  for(const x of [e,f]){x.n++;x.actualKnown+=+known;x.actualChanged+=+changed;if(tech!==null){x.tech++;x.k[tech]++}}
  for(let k=0;k<5;k++){
   const i=lanes[k],j=lanes[k+1],pg=pred[j]-pred[i],ag=actual[j]-actual[i],b=slitAdjacentBand(pg);
   for(const g of [z.overall[b],z.pairs[k][b]])slitAdjacentAdd(g,pg,ag,finish[i],finish[j],tech);
  }
 }
 function slitAdjacentReport(z,cut,end){
  const names=['逃げ','差し','捲り','捲り差し','抜き','恵まれ'];
  const lines=['【展示進入・隣接艇ST差と実着順の記述研究】','対象 '+cut+'〜'+v7date(end,-1)+'（学習重みの後半評価期のみ）。艇間ST差重視モデルの推定STを使用。6艇の展示進入・推定ST・実ST・着順が全て有効なレースに限定。','対象候補 '+z.seen+'R／有効 '+z.used+'R／除外 '+z.excluded+'R。実進入確認 '+z.actualKnown+'R／決まり手確認 '+z.tech+'R。'];
  if(z.overall.reduce((a,g)=>a+g.n,0)!==5*z.used)throw Error('隣接艇件数不一致');
  lines.push('【展示進入と本番進入】','展示枠なりでない '+pct(z.frameChanged,z.used)+'／本番と展示が異なる '+pct(z.actualChanged,z.actualKnown)+'（実進入既知のみ）');
  z.entry.forEach((e,i)=>lines.push(['全体','展示枠なり','展示枠なりでない'][i]+' '+e.n+'R／本番進入変化 '+pct(e.actualChanged,e.actualKnown)+'（'+e.actualKnown+'R）／決まり手既知 '+e.tech+'R：'+names.map((n,k)=>n+' '+pct(e.k[k+1],e.tech)).join('・')));
  const format=g=>'比較 '+g.n+'組／ST差MAE '+(g.n?(g.gapAbs/g.n).toFixed(4)+'秒':'—')+'／ST先後一致 '+pct(g.agree,g.nonTie)+'／外側先着 '+pct(g.outerAhead,g.n)+'／内側1着 '+pct(g.innerWin,g.n)+'／外側1着 '+pct(g.outerWin,g.n);
  lines.push('【展示で隣接する全5組の集計】','差＝外側ST−内側ST。外側先着は実着順。1レースが5組に含まれ、独立観測ではない。ST先後一致は実ST同着を除く。');
  z.overall.forEach((g,b)=>lines.push(slitAdjacentBands[b]+'：'+format(g)));
  lines.push('【展示コースの隣接組別】','各区分100組未満は割合を表示しない。決まり手の分母は当該区分の決まり手既知組。勝った外側艇の決まり手のみ計上。');
  z.pairs.forEach((gs,k)=>{lines.push((k+1)+'・'+(k+2)+'コース');gs.forEach((g,b)=>{lines.push(slitAdjacentBands[b]+'：'+(g.n<100?g.n+'組（少数）':format(g)+'／決まり手既知 '+g.knownTech+'組'+(g.knownTech>=100?'／外側艇勝利の決まり手：'+names.map((n,i)=>n+' '+pct(g.outerTech[i+1],g.knownTech)).join('・'):'')))})});
  lines.push('既閲覧の期間を用いた探索的記述統計。実進入・決まり手は結果照合にのみ使用し推定入力には使用しない。因果関係・将来精度・収益は判定しない。現行予測と固定登録済みモデルは変更していません。');
  return lines;
 }
 function slitWeightedMake(){return {maps:slitCorrectionNames.map(()=>new Map()),fitN:0,days:[new Set(),new Set(),new Set()],mom:slitWeightMoments(),pair:slitWeightMoments(),weights:null,metrics:Array.from({length:4},make),dist:Array.from({length:4},slitDistMake),coverage:Array(2).fill(0),adjacent:slitAdjacentMake()}}
 function slitWeightedCollect(z,hy,r,display,base,h,c,a,day,stage){
  if(!hy.pick)slitHybridLock(hy);
  const common=a.map((v,i)=>valid(v)&&valid(base[i])&&valid(c[i])?v:null),byLane=Array(6).fill(null);
  for(const x of display)byLane[x.lane-1]=x;
  const p=common.map((v,i)=>{
   if(!valid(v))return null;
   const co=byLane[i]?.course,j=Number.isInteger(co)&&co>=1&&co<=6?hy.pick.courses[co-1]:hy.pick.global;
   return slitHybridBlend(hy.weights[j],base,h,c,i);
  });
  if(!p.some(valid))return;
  z.days[stage].add(day);
  if(stage===2&&!z.weights)z.weights=[slitWeightFit(z.mom,1000),slitWeightFit(z.pair,1500)];
  const features=Array(6).fill(null),residual=Array(6).fill(null),equal=p.slice(),pred=[p.slice(),p.slice()];
  for(let i=0;i<6;i++){
   if(!valid(p[i]))continue;
   const keys=byLane[i]?slitCorrectionKeys(r,byLane[i],p[i]):Array(6).fill(null),y=common[i]-p[i];
   if(stage===0){
    z.fitN++;keys.forEach((key,j)=>{if(key===null)return;const map=z.maps[j],x=map.get(key)||{n:0,sum:0};x.n++;x.sum+=y;map.set(key,x)});
    continue;
   }
   const ds=keys.map((key,j)=>slitCorrectionDelta(z.maps[j],key,j)),known=ds.filter(x=>x!==null),x=ds.map(v=>v??0);
   features[i]=x;residual[i]=y;
   if(stage===1){slitWeightAdd(z.mom,x,y);continue}
   const apply=d=>Math.max(0,Math.min(1,p[i]+Math.max(-.03,Math.min(.03,d))));
   if(known.length)equal[i]=apply(known.reduce((a,b)=>a+b,0)/known.length);
   for(let j=0;j<2;j++)if(z.weights[j]){
    const d=x.reduce((sum,v,k)=>sum+v*z.weights[j][k],0);
    pred[j][i]=apply(d);if(Math.abs(pred[j][i]-p[i])>1e-9)z.coverage[j]++;
   }
  }
  if(stage===1&&features.every(x=>x!==null)){
   for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
    if(Math.abs(common[i]-common[j])<1e-9)continue;
    slitWeightAdd(z.pair,features[i].map((v,k)=>v-features[j][k]),residual[i]-residual[j]);
   }
  }
  if(stage===2&&z.weights[1])slitAdjacentCollect(z.adjacent,r,display,pred[1],common);
  if(stage===2)[p,equal,...pred].forEach((q,j)=>{
   add(z.metrics[j],q,common);
   for(let i=0;i<6;i++)if(valid(common[i]))slitDistAdd(z.dist[j],q[i],common[i]);
  });
 }
 function slitWeightedReport(z,start,mid,weightStart,cut,end){
  const names=['基準：コース別ハイブリッド','均等複合（同一残差マップ）','学習重み：個別ST差重視','学習重み：艇間ST差重視'];
  const lines=['【条件別ST補正・重み学習（4期間分離）】','比率選択 '+start+'〜'+v7date(mid,-1)+'／残差学習 '+mid+'〜'+v7date(weightStart,-1)+'／重み学習 '+weightStart+'〜'+v7date(cut,-1)+'／評価 '+cut+'〜'+v7date(end,-1),'残差学習 '+z.fitN+'艇・'+z.days[0].size+'日／重み学習 '+z.mom.n+'艇・'+z.pair.n+'組・'+z.days[1].size+'日／評価 '+z.days[2].size+'日','2方式共通。非負リッジ回帰（係数0〜2、正則化0.00001、切片なし）。個別ST残差・艇間ST差残差の二乗誤差を別々に学習。先後一致率を直接最適化するものではない。欠測はゼロ、合計補正±0.03秒、重み学習不足は補正なし。'];
  const ws=z.weights||[null,null];
  for(let j=0;j<2;j++)lines.push(names[j+2]+'：'+(ws[j]?slitCorrectionNames.map((n,k)=>n+' '+ws[j][k].toFixed(3)).join('／'):'学習不足（基準値に戻す）'));
  if(z.metrics.some((m,j)=>m.n!==z.metrics[0].n||m.races!==z.metrics[0].races||m.pairs!==z.metrics[0].pairs||z.dist[j].n!==m.n))throw Error('重み学習の共通比較件数不一致');
  lines.push('【最終期間のみ・同一サンプル】');
  for(let j=0;j<4;j++){
   const d=z.dist[j],q=slitDistQuantile(d,.9);
   lines.push(line(names[j],z.metrics[j])+'／0.05秒以内 '+pct(slitDistWithin(d,50),d.n)+'／90%点 '+(q===null?'—':q.toFixed(3)+'秒')+(j>=2?'／補正変更 '+pct(z.coverage[j-2],d.n):''));
  }
  lines.push('誤差の90%点は過去の記述統計であり、次回の予測区間ではありません。以前に結果を見た期間での探索的研究。未使用の新期間で再評価が必要。現行予測未変更。');
  return lines;
 }
 const line=(label,m)=>label+'：ST '+m.n+'艇／MAE '+(m.n?(m.abs/m.n).toFixed(4)+'秒':'—')+'／6艇 '+m.races+'R／最速一致 '+pct(m.fast,m.races)+'／艇間先後一致 '+pct(m.agree,m.pairs)+'（実ST同着 '+m.ties+'組除外）';
 async function run(fixed=false){
  if(v21busy||v27busy||slitArchiveBusy){el('slitResearchStatus').textContent='別の研究処理中です。';return;}
  v21busy=true;v21stop=false;v23lock(true);el('slitResearchRun').disabled=true;el('slitResearchDays').disabled=true;el('slitResearchOffset').disabled=true;el('slitResearchStop').disabled=false;
  const status=el('slitResearchStatus'),out=el('slitResearchReport');out.textContent='';groupResult=null;el('slitBreakdown').hidden=true;el('slitGroupReport').textContent='';
  try{
   const protocol=fixed?await slitGet('protocol','fixed-v1'):null,code=await slitFingerprint();
   if(fixed&&(!protocol||protocol.code!==code||protocol.end>jst()||protocol.start!==v7date(protocol.frozen,1)||protocol.end!==v7date(protocol.start,30)))throw Error('固定条件・コード照合・終了日を確認してください');
   const asof=fixed?protocol.end:el('date').value||jst(),span=fixed?30:Number(el('slitResearchDays').value),offset=fixed?0:Number(el('slitResearchOffset').value);
   if(![30,90,365].includes(span)||![0,1].includes(offset)||!/^\d{4}-\d{2}-\d{2}$/.test(asof)||asof>jst())throw Error('開催日・期間を確認してください');
   const end=v7date(asof,-offset*span),start=v7date(end,-span),mid=v7date(start,Math.floor(span/2)),warm=v7date(start,-30),db=await v21db(),keys=(await v23keys(end,warm)).sort();
   const dist=slitDistLabels.map(slitDistMake),courseDist=Array.from({length:6},()=>[slitDistMake(),slitDistMake()]);
   const hybrid=fixed?null:[slitHybridMake(true),slitHybridMake(false)];
   const correction=fixed?null:slitCorrectionMake(),correctionCut=v7date(start,Math.floor(span*3/4));
   const weighted=fixed?null:slitWeightedMake(),weightStart=v7date(start,Math.floor(span*5/8));
   const twoDist=[slitDistMake(),slitDistMake()],twoCourseDist=Array.from({length:6},()=>[slitDistMake(),slitDistMake()]),twoMetrics=[make(),make()],twoWins=[0,0,0];
   const all=[make(),make(),make()],paired=[make(),make(),make()],queue=[],groups=groupMaps(),blocks=Array.from({length:Math.ceil(span/7)},()=>({n:0,err:0,races:0,fast:0,pairs:0,agree:0}));
   let races=0,days=0,normal=0,hist=0,context=0,excluded=0,courseKnown=0;
   for(let k=0;k<keys.length;k++){
    if(v21stop)throw Error('停止しました。途中結果は採用しません');
    const d=keys[k],seen=new Set(),rows=[];
    for(const row of await v24day(db,d)){
     const key=slitResearchRowKey(row,d);if(!key||seen.has(key)){if(d>=start)excluded++;continue;}seen.add(key);rows.push(row.raw);
    }
    while(queue.length&&queue[0].date<v7date(d,-30))queue.shift();
    if(d>=start){
     days++;const prior7=queue.filter(x=>x.date>=v7date(d,-7)).flatMap(x=>x.rows);
     const prof=v18profiles(prior7),ctx=v19profile(queue.flatMap(x=>x.ctx),d),before=paired.map(x=>({...x}));
     for(const r of rows){
      races++;
      const a=Array.from({length:6},(_,i)=>{const b=r.result?.racers?.[i+1],id=r.racers?.[i+1]?.number;return b?.number!=null&&String(b.number)!==String(id)?null:num(b?.start_timing)});
      const base=Array.from({length:6},(_,i)=>num(r.racers?.[i+1]?.average_start_timing));
      const h=Array(6).fill(null),c=Array(6).fill(null);
      const display=v58rows(r,r.preview?.racers||{},prof,ctx);
      for(const x of display){if(x.method==='履歴推定')h[x.lane-1]=x.st;c[x.lane-1]=x.context;}
      if(display.every(x=>x.course!==null))courseKnown++;
      normal+=a.filter(valid).length;hist+=h.filter(valid).length;context+=c.filter(valid).length;
      [base,h,c].forEach((p,i)=>add(all[i],p,a));
      const common=a.map((v,i)=>valid(v)&&valid(base[i])&&valid(h[i])&&valid(c[i])?v:null);
      [base,h,c].forEach((p,i)=>add(paired[i],p,common));
      for(let i=0;i<6;i++)if(valid(common[i])){[base,h,c].forEach((p,j)=>slitDistAdd(dist[j],p[i],common[i]));}
      for(const x of display){const i=x.lane-1,co=x.course;if(Number.isInteger(co)&&co>=1&&co<=6&&valid(common[i])){slitDistAdd(courseDist[co-1][0],base[i],common[i]);slitDistAdd(courseDist[co-1][1],c[i],common[i]);}}
      const twoCommon=a.map((v,i)=>valid(v)&&valid(base[i])&&valid(c[i])?v:null);
      [base,c].forEach((p,i)=>add(twoMetrics[i],p,twoCommon));
      for(let i=0;i<6;i++)if(valid(twoCommon[i])){
       slitDistAdd(twoDist[0],base[i],twoCommon[i]);slitDistAdd(twoDist[1],c[i],twoCommon[i]);
       const delta=Math.abs(c[i]-twoCommon[i])-Math.abs(base[i]-twoCommon[i]);
       twoWins[Math.abs(delta)<1e-9?1:delta<0?0:2]++;
      }
      for(const x of display){const i=x.lane-1,co=x.course;if(Number.isInteger(co)&&co>=1&&co<=6&&valid(twoCommon[i])){slitDistAdd(twoCourseDist[co-1][0],base[i],twoCommon[i]);slitDistAdd(twoCourseDist[co-1][1],c[i],twoCommon[i]);}}
      if(hybrid)for(const z of hybrid)slitHybridCollect(z,base,h,c,a,display,d<mid);
      if(correction&&d>=mid)slitCorrectionCollect(correction,hybrid[1],r,display,base,h,c,a,d,d<correctionCut);
      if(weighted&&d>=mid)slitWeightedCollect(weighted,hybrid[1],r,display,base,h,c,a,d,d<weightStart?0:d<correctionCut?1:2);
      groupCollect(groups,r,display,base,c,a,d<mid?0:1);
     }
     const block=blocks[Math.floor((Date.parse(d)-Date.parse(start))/86400000/7)],b=paired[0],c=paired[2],b0=before[0],c0=before[2];
     if(!block)throw Error('信頼区間の日付が不正です');
     block.n+=b.n-b0.n;block.err+=(c.abs-c0.abs)-(b.abs-b0.abs);
     block.races+=b.races-b0.races;block.fast+=(c.fast-c0.fast)-(b.fast-b0.fast);
     block.pairs+=b.pairs-b0.pairs;block.agree+=(c.agree-c0.agree)-(b.agree-b0.agree);
    }
    queue.push({date:d,rows,ctx:v19records(rows,d)});
    status.textContent='検証 '+(k+1)+' / '+keys.length+'保存日 ／ '+races+'レース';
    await new Promise(resolve=>setTimeout(resolve,0));
   }
   if(!races)throw Error('対象期間に保存済み有効レースがありません');
   if(twoDist.some((x,i)=>x.n!==twoMetrics[i].n)||twoDist[0].n!==twoDist[1].n||twoWins.reduce((a,b)=>a+b,0)!==twoDist[0].n||twoDist[0].n<dist[0].n)throw Error('2方式共通の比較件数が不一致です');
   out.textContent=['対象期間 '+start+'〜'+v7date(end,-1),'保存日 '+days+'/'+span+'日／'+races+'重複除外レース／無効・重複 '+excluded+'件','正常実ST '+normal+'/'+(races*6)+'艇／履歴推定 '+hist+'艇／条件別参考 '+context+'艇','展示進入6艇確認 '+courseKnown+'R','【各方式の利用可能範囲】',line('公表平均ST',all[0]),line('7日履歴推定',all[1]),line('30日条件別参考',all[2]),'【3方式共通サンプル】',line('公表平均ST',paired[0]),line('7日履歴推定',paired[1]),line('30日条件別参考',paired[2]),...slitCIReport(blocks,days,span),...slitDistReport(dist,courseDist),...slitTwoDistReport(twoDist,twoCourseDist,twoMetrics,twoWins,dist[0].n),...(hybrid?hybrid.flatMap(z=>slitHybridReport(z,start,mid,end)):[]),...(correction?slitCorrectionReport(correction,start,mid,correctionCut,end):[]),...(weighted?slitWeightedReport(weighted,start,mid,weightStart,correctionCut,end):[]),...(weighted?slitAdjacentReport(weighted.adjacent,correctionCut,end):[]),'対象日以前の保存データのみ使用。展示進入と艇位置は別の概念。これはSTの検証であり、着順予測や決まり手の改善を保証しません。現行モデル・保存データは変更していません。'].join('\n');
   groupResult=groups;groupPeriods=[start+'〜'+v7date(mid,-1),mid+'〜'+v7date(end,-1)];el('slitBreakdown').hidden=false;groupRender();
   status.textContent='検証完了（現行予測未変更）・結果を保存中';
   try{const saved=await slitSave({mode:fixed?'fixed':'retrospective',start,end,span,days,races,all,paired,code,periods:groupPeriods,report:out.textContent},groups);await slitRefresh();status.textContent='検証完了・'+(saved.added?'端末へ自動保存':'同一結果保存済み')+'（現行予測未変更）';if(fixed)el('slitHoldoutStatus').textContent='固定期間の検証完了・保存日 '+days+'/30日。網羅性・有意差は未確認';}catch(e){status.textContent='検証完了・保存未完了：'+e.message;}
  }catch(e){status.textContent='検証未完了：'+e.message;}
  finally{v21busy=false;v23lock(false);el('slitResearchRun').disabled=false;el('slitResearchDays').disabled=false;el('slitResearchOffset').disabled=false;el('slitResearchStop').disabled=true;}
 }
 el('slitResearchRun').onclick=()=>run(false);el('slitResearchStop').onclick=()=>{v21stop=true;};
})();
</script>
<script>
// Independent retrospective audit of the currently displayed v58 slit estimates.
(()=>{
'use strict';
const anchor=document.getElementById('slitResearchReport')?.parentElement;if(!anchor)return;
const box=document.createElement('details');box.className='sol-fold';
box.innerHTML='<summary>スタート予想1位選手の実際の着順検証</summary><p class="muted">現行スリット（v58rows）の表示STを保存済みレースで再現し、最速予想選手の実着順を集計。前7日の履歴のみ使用し、当日の結果は推定に使いません。最終配信展示を使用する事後検証で、実際の締切前予想の保存記録ではありません。同率最速は主集計から除外します。現行予想・固定研究・購入記録は変更しません。</p><div class="flex"><label>対象期間<select id="solFastDays"><option value="30">直近30日</option><option value="90" selected>直近90日</option><option value="365">直近365日</option></select></label><button type="button" id="solFastRun">着順検証を開始</button><button type="button" id="solFastStop" disabled>停止</button></div><p id="solFastStatus" role="status">未実行</p><pre id="solFastReport" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre>';
anchor.insertAdjacentElement('beforebegin',box);
const e=id=>document.getElementById('solFast'+id),ok=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1;
const stat=()=>({n:0,places:Array(6).fill(0),actualN:0,actualFast:0,actualFastWin:0});
const rate=(n,d)=>d?(100*n/d).toFixed(1)+'% ('+n+'/'+d+')':'—';
const add=(g,p,fast)=>{g.n++;g.places[p-1]++;if(fast!==null){g.actualN++;if(fast){g.actualFast++;if(p===1)g.actualFastWin++}}};
const describe=g=>'対象 '+g.n+'R／1着 '+rate(g.places[0],g.n)+'／2連対 '+rate(g.places[0]+g.places[1],g.n)+'／3連対 '+rate(g.places.slice(0,3).reduce((a,b)=>a+b,0),g.n);
const uniqueMin=a=>{if(a.length!==6||!a.every(ok))return -2;const m=Math.min(...a),ids=a.map((v,i)=>Math.abs(v-m)<1e-9?i:-1).filter(i=>i>=0);return ids.length===1?ids[0]:-1};
// Compare displayed ST in integer hundredths, not floating-point gaps.
const gapNames=['0.01秒','0.02秒','0.03秒','0.04秒','0.05秒以上'];
const adjacentNames=['内側が0.05秒以上早い','内側が0.02〜0.04秒早い','内側が0.01秒早い','同タイム','外側が0.01秒早い','外側が0.02〜0.04秒早い','外側が0.05秒以上早い'];
const techniques=['逃げ','差し','まくり','まくり差し','抜き','恵まれ'];
const gapBand=n=>Math.min(5,n)-1;
const adjacentBand=n=>n<=-5?0:n<=-2?1:n===-1?2:n===0?3:n===1?4:n<=4?5:6;
const detailStat=()=>({ ...stat(), tech:Array(6).fill(0), techKnown:0, winUnknown:0, baseN:0,baseWin:0 });
const detailAdd=(g,p,fast,t,baseWin)=>{add(g,p,fast);if(baseWin!==null){g.baseN++;g.baseWin+=Number(baseWin)}if(p===1){if(t===null)g.winUnknown++;else{g.techKnown++;g.tech[t-1]++}}};
const detailDescribe=g=>describe(g)+'／決まり手判明 '+g.techKnown+'勝・不明 '+g.winUnknown+'勝'+(g.techKnown?'／'+techniques.map((x,i)=>x+' '+rate(g.tech[i],g.techKnown)).join('・'):'');

// Descriptive comparisons, not fitted prediction coefficients. All bins fixed before running.
const condNames=['展示タイム順位','モーター2連対率','選手級別','内側艇の公表平均ST'];
const condLabels=[['上位2艇','中位','下位2艇'],['30%未満','30〜40%未満','40%以上'],['A1','A2','B1','B2'],['0.15秒未満','0.15〜0.18秒未満','0.18秒以上']];
const condGapLabels=['0.01秒','0.02〜0.04秒','0.05秒以上'];
const condGap=n=>n===1?0:n>=2&&n<=4?1:n>=5?2:-1;
function condFeatures(r,display){
 const ex=display.map(x=>num(r.preview?.racers?.[x.lane]?.exhibition_time));
 const exOK=ex.every(v=>v!==null&&v>=5&&v<=9);
 const courses=display.map(x=>x.course);
 const courseOK=courses.every(c=>Number.isInteger(c)&&c>=1&&c<=6)&&new Set(courses).size===6;
 if(!courseOK)return null;
 return display.map((x,i)=>{
  const a=r.racers?.[x.lane],m=num(a?.motor_top_2_percent),g=num(a?.rank_number);
  let exBand=null;
  if(exOK){const lo=ex.filter(v=>v<ex[i]-1e-9).length,hi=ex.filter(v=>v<=ex[i]+1e-9).length-1;if(Math.floor(lo/2)===Math.floor(hi/2))exBand=Math.floor(lo/2)}
  const inner=display.find(y=>y.course===x.course-1),innerST=inner?num(r.racers?.[inner.lane]?.average_start_timing):null;
  return {course:x.course,bands:[exBand,m!==null&&m>0&&m<=100?(m<30?0:m<40?1:2):null,Number.isInteger(g)&&g>=1&&g<=4?g-1:null,innerST!==null&&innerST>0&&innerST<=1?(innerST<.15?0:innerST<.18?1:2):null]};
 });
}
const condGroup=()=>({fast:Array.from({length:3},stat),other:stat()});
function condCollect(z,r,display,pi,cents,places){
 const feat=condFeatures(r,display);if(!feat){z.noCourse++;return}
 const sorted=cents.slice().sort((a,b)=>a-b),gap=condGap(sorted[1]-sorted[0]);
 if(gap<0)return;
 z.races++;
 for(let i=0;i<6;i++){
  const f=feat[i],isFast=i===pi,p=places[i];
  f.bands.forEach((b,j)=>{
   if(b===null){z.missing[j][isFast?0:1]++;return}
   const key=[f.course,b].join('/'),map=z.single[j];
   if(!map.has(key))map.set(key,condGroup());
   const g=map.get(key);add(isFast?g.fast[gap]:g.other,p,null);
  });
  if(f.bands.slice(0,3).some(b=>b===null)){z.jointMissing[isFast?0:1]++;continue}
  const key=[f.course,...f.bands.slice(0,3)].join('/');
  if(!z.joint.has(key))z.joint.set(key,condGroup());
  const g=z.joint.get(key);add(isFast?g.fast[gap]:g.other,p,null);
 }
}
const condMake=()=>({races:0,noCourse:0,single:condNames.map(()=>new Map()),missing:condNames.map(()=>[0,0]),joint:new Map(),jointMissing:[0,0]});
function condReport(z){
 const lines=['【追加：展示・モーター・級別を考慮したST比較】','対象：単独ST1位・展示進入確認 '+z.races+'R／進入不明 '+z.noCourse+'R。ST1位以外の同コース・同条件の艇と比較。ST差は1位と2位の表示差。各区分の件数を表示し、20艇未満は参考のみ。','展示タイム同率が順位区分をまたぐ場合は欠測。モーター率0は未確認扱い。級別・モーターは当日の保存出走表、展示は最終配信値。'];
 const pct=(v)=>Number.isFinite(v)?(100*v).toFixed(1)+'%':'—';
 for(let j=0;j<condNames.length;j++){
  lines.push('【'+condNames[j]+' × 展示コース】欠測：ST1位 '+z.missing[j][0]+'艇／その他 '+z.missing[j][1]+'艇');
  for(let c=1;c<=6;c++){
   if(j===3&&c===1)continue;
   lines.push(c+'コース');
   condLabels[j].forEach((label,b)=>{
    const g=z.single[j].get(c+'/'+b);if(!g)return;
    lines.push(label+'／その他：'+describe(g.other));
    g.fast.forEach((v,k)=>{if(v.n)lines.push('  ST1位・差 '+condGapLabels[k]+'：'+describe(v)+(v.n<20||g.other.n<20?'（少数）':''))});
   });
  }
 }
 lines.push('【同一条件での記述比較：コース×展示順位×モーター率×級別】','各層のST1位とその他が各20艇以上ある場合のみ比較。ST1位側の件数を重みにしてその他の1着率を標準化。内側STは別集計。');
 for(let k=0;k<3;k++){
  let n=0,w=0,expected=0,groups=0,total=0;
  for(const g of z.joint.values()){
   const f=g.fast[k];total+=f.n;if(f.n<20||g.other.n<20)continue;
   n+=f.n;w+=f.places[0];expected+=f.n*g.other.places[0]/g.other.n;groups++;
  }
  lines.push('差 '+condGapLabels[k]+'：比較可能 '+n+'/'+total+'艇・'+groups+'層／ST1位 '+rate(w,n)+'／同条件その他（標準化） '+pct(n?expected/n:NaN)+'／差 '+(n?(100*(w-expected)/n).toFixed(1)+'pt':'—'));
 }
 lines.push('複合条件欠測：ST1位 '+z.jointMissing[0]+'艇／その他 '+z.jointMissing[1]+'艇。比較不能な層は除外。選手・場・日付の相関や交絡は残り、因果・将来精度の証明ではありません。');
 return lines;
}
let stop=false,running=false;
e('Stop').onclick=()=>{stop=true};
e('Run').onclick=async()=>{
 if(running||v21busy){e('Status').textContent='別の研究処理中です';return}
 running=true;stop=false;v21busy=true;e('Run').disabled=true;e('Days').disabled=true;e('Stop').disabled=false;v23lock(true);e('Report').textContent='';
 try{
 const end=jst(),span=Number(e('Days').value);if(![30,90,365].includes(span))throw Error('対象期間不正');
 const start=v7date(end,-span),warm=v7date(start,-7),db=await v21db(),keys=(await v23keys(end,warm)).sort(),queue=[];
 const main=stat(),raw=stat(),actual=stat(),history=stat(),fallback=stat(),byLane=Array.from({length:6},stat),byCourse=Array.from({length:6},stat),courseBase=Array.from({length:6},stat),venue=Array.from({length:24},stat),baseline=stat();
 const gaps=Array.from({length:5},detailStat),gapCourse=Array.from({length:6},()=>Array.from({length:5},detailStat)),adjacent=Array.from({length:5},()=>Array.from({length:7},detailStat)),fastAdjacent=Array.from({length:5},()=>Array.from({length:5},detailStat)),ranks=Array.from({length:6},detailStat),rankTies=Array(6).fill(0);
 const cond=condMake();
 let gapN=0,adjRaceN=0,rankRaceN=0;
 let days=0,scanned=0,invalid=0,missing=0,tied=0,rawTied=0,noCourse=0,actualTie=0,actualMissing=0,modelFallbackDays=0;
 for(const d of keys){
  if(stop)throw Error('停止しました。途中結果は表示しません');
  const rows=[],seen=new Set();
  for(const row of await v24day(db,d)){
   const r=row?.raw,v=Number(r?.stadium_number),n=Number(r?.race_number),id=d+'/'+v+'/'+n;
   if(!v24valid(row,d)||r?.date!==d||!Number.isInteger(v)||v<1||v>24||!Number.isInteger(n)||n<1||n>12||seen.has(id)){if(d>=start)invalid++;continue}
   seen.add(id);rows.push(r);
  }
  while(queue.length&&queue[0].date<v7date(d,-7))queue.shift();
  if(d>=start){
   days++;
   const prior=queue.flatMap(x=>x.rows).filter(r=>order(r)&&v7eligible(r));
   const priorDays=new Set(prior.map(r=>r.date)).size;
   const prof=prior.length>=50&&priorDays>=2?v18profiles(prior):null;if(!prof)modelFallbackDays++;
   for(const r of rows){
    scanned++;
    const ids=Array.from({length:6},(_,i)=>String(r.racers?.[i+1]?.number??''));
    const results=Array.from({length:6},(_,i)=>r.result?.racers?.[i+1]);
    const places=results.map(x=>num(x?.place_number));
    if(!order(r)||!ids.every(x=>/^\d+$/.test(x)&&Number(x)>0)||new Set(ids).size!==6||results.some((x,i)=>!x||(x.number!=null&&String(x.number)!==ids[i]))||!places.every(x=>Number.isInteger(x)&&x>=1&&x<=6)||new Set(places).size!==6){invalid++;continue}
    const input=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{...r.preview?.racers?.[i+1],flying_count:num(r.racers?.[i+1]?.flying_count)}]));
    const display=v58rows(r,input,prof,null).sort((a,b)=>a.lane-b.lane);
    const st=display.map(x=>x.st),rounded=st.map(x=>ok(x)?Number(fmt(x)):null);
    const a=results.map(x=>num(x.start_timing)),ai=uniqueMin(a);
    const ri=uniqueMin(st),pi=uniqueMin(rounded);
    // Finish and technique are evaluation labels only, never inputs to ST.
    const winner=places.indexOf(1),tc=num(r.result?.technique_number),actualWinnerCourse=num(results[winner]?.course_number);
    const tech=Number.isInteger(tc)&&tc>=1&&tc<=6&&(tc!==1||actualWinnerCourse===1)?tc:null;
    const cents=rounded.map(x=>ok(x)?Math.round(x*100):null);
    if(cents.every(Number.isInteger)){
     rankRaceN++;
     const sorted=cents.slice().sort((a,b)=>a-b);
     for(let j=0;j<6;j++){
      const value=sorted[j],same=cents.map((x,i)=>x===value?i:-1).filter(i=>i>=0);
      if(same.length!==1){rankTies[j]++;continue}
      const i=same[0];detailAdd(ranks[j],places[i],ai>=0?ai===i:null,tech,null);
     }
     const cs=display.map(x=>x.course);
     if(cs.every(x=>Number.isInteger(x)&&x>=1&&x<=6)&&new Set(cs).size===6){
      adjRaceN++;
      for(let c=2;c<=6;c++){
       const outer=display.findIndex(x=>x.course===c),inner=display.findIndex(x=>x.course===c-1);
       const diff=cents[inner]-cents[outer];
       detailAdd(adjacent[c-2][adjacentBand(diff)],places[outer],ai>=0?ai===outer:null,tech,places[inner]===1);
       if(pi===outer&&diff>0)detailAdd(fastAdjacent[c-2][gapBand(diff)],places[outer],ai>=0?ai===outer:null,tech,places[inner]===1);
      }
     }
     if(pi>=0){const diff=sorted[1]-sorted[0],b=gapBand(diff);if(b<0||b>=5)throw Error('ST差不正');gapN++;detailAdd(gaps[b],places[pi],ai>=0?ai===pi:null,tech,null);
      const course=display[pi].course;if(Number.isInteger(course)&&course>=1&&course<=6)detailAdd(gapCourse[course-1][b],places[pi],ai>=0?ai===pi:null,tech,null);
     }
    }
    if(ri===-1)rawTied++;
    if(ri>=0)add(raw,places[ri],ai>=0?ai===ri:null);
    if(pi===-2){missing++;continue}if(pi===-1){tied++;continue}
    condCollect(cond,r,display,pi,cents,places);
    const actualFast=ai>=0?ai===pi:null;if(ai===-1)actualTie++;if(ai===-2)actualMissing++;
    add(main,places[pi],actualFast);add(byLane[pi],places[pi],actualFast);add(venue[Number(r.stadium_number)-1],places[pi],actualFast);
    add(display[pi].method==='履歴推定'?history:fallback,places[pi],actualFast);
    add(baseline,places[0],null);if(ai>=0)add(actual,places[ai],null);
    const course=display[pi].course;
    if(Number.isInteger(course)&&course>=1&&course<=6){add(byCourse[course-1],places[pi],actualFast);for(const x of display)add(courseBase[x.course-1],places[x.lane-1],null)}else noCourse++;
   }
  }
  queue.push({date:d,rows});
  e('Status').textContent='検証中 '+d+'／走査 '+scanned+'R';await new Promise(resolve=>setTimeout(resolve,0));
 }
 if(!scanned)throw Error('端末に対象期間の保存レースがありません');
 const p=main.places, lines=['対象期間 '+start+'〜'+v7date(end,-1),'保存日 '+days+'/'+span+'日／走査 '+scanned+'R／無効・重複除外 '+invalid+'件','【主集計：表示STが単独1位の選手】',describe(main),'実着順：'+p.map((v,i)=>(i+1)+'着 '+rate(v,main.n)).join('／'),'同率最速除外 '+tied+'R／予想ST欠損除外 '+missing+'R','【実際のSTとの照合】','実ST単独最速との一致 '+rate(main.actualFast,main.actualN),'予想・実STとも単独最速だった選手の1着 '+rate(main.actualFastWin,main.actualFast),'実ST最速選手の1着率（同じ対象、実ST単独最速のみ） '+rate(actual.places[0],actual.n),'実ST同率 '+actualTie+'R／欠損 '+actualMissing+'R','【比較】','内部の丸め前ST単独1位：'+describe(raw)+'／同率 '+rawTied+'R','履歴推定で1位：'+describe(history),'公表平均で1位：'+describe(fallback),'同じ主集計レースの1号艇1着率 '+rate(baseline.places[0],baseline.n),'履歴学習条件不足で公表平均を使用した日 '+modelFallbackDays+'日','【艇番別】'];
 byLane.forEach((g,i)=>lines.push((i+1)+'号艇：'+describe(g)));
 lines.push('【展示コース別】（主集計中の6艇展示進入が確認できるレース。通常率は同じ対象レースの当該展示コース全体）');
 byCourse.forEach((g,i)=>lines.push((i+1)+'コース：'+describe(g)+'／通常1着 '+rate(courseBase[i].places[0],courseBase[i].n)));
 lines.push('展示コース不明 '+noCourse+'R','【会場別】');venue.forEach((g,i)=>{if(g.n)lines.push(venues[i+1]+'：'+describe(g))});
 if(gapN!==main.n||gaps.reduce((n,g)=>n+g.n,0)!==main.n||adjacent.some(a=>a.reduce((n,g)=>n+g.n,0)!==adjRaceN))throw Error('追加集計の件数が不一致');
 lines.push('【追加検証：ST1位と2位の表示タイム差】（区分は重複なし、単独1位のみ）');
 gaps.forEach((g,i)=>lines.push(gapNames[i]+'：'+detailDescribe(g)));
 lines.push('【ST1位と2位の差：展示コース別】');
 gapCourse.forEach((a,c)=>{lines.push((c+1)+'コース');a.forEach((g,i)=>lines.push(gapNames[i]+'：'+describe(g)))});
 lines.push('【予想ST順位別の実着順】（全6艇のSTが有効な '+rankRaceN+'R、同率で占めた順位は除外）');
 ranks.forEach((g,i)=>lines.push('ST予想'+(i+1)+'位：'+detailDescribe(g)+'／同率除外 '+rankTies[i]+'R'));
 lines.push('【隣接する内外の艇：外側艇の実着順】（展示進入確認 '+adjRaceN+'R、同じレースは各コース対で1回集計。ST1位に限定しない）');
 adjacent.forEach((a,c)=>{lines.push((c+1)+'・'+(c+2)+'コース');a.forEach((g,i)=>lines.push(adjacentNames[i]+'：'+detailDescribe(g)+'／内側艇1着 '+rate(g.baseWin,g.baseN)))});
 lines.push('【ST単独1位の外側艇：内隣艇とのST差】');
 fastAdjacent.forEach((a,c)=>{lines.push((c+2)+'コース');a.forEach((g,i)=>lines.push(gapNames[i]+'：'+describe(g)+'／内側艇1着 '+rate(g.baseWin,g.baseN)))});
 lines.push('決まり手の割合は該当選手が1着かつ決まり手判明の勝利が分母。展示コースは本番進入と異なる場合があります。ST順位・ST差の集計は表示上の0.01秒単位。');
 if(cond.races+cond.noCourse!==main.n)throw Error('条件比較件数不一致');
 lines.push(...condReport(cond));
 lines.push('少数例・欠測・コース構成の影響に注意。過去の記述集計であり、因果や将来の精度・収益は判断しません。');
 e('Report').textContent=lines.join('\n');e('Status').textContent='検証完了／単独最速 '+main.n+'R（現行予想は未変更）';
 }catch(err){e('Status').textContent='検証未完了：'+err.message}
 finally{running=false;v21busy=false;v23lock(false);e('Run').disabled=false;e('Days').disabled=false;e('Stop').disabled=true}
};
})();
</script>

<script>
// Fixed chronological research comparison; no production model or saved records are modified.
(()=>{
'use strict';
const anchor=document.getElementById('solFastReport')?.closest('details');
if(!anchor)return;
const panel=document.createElement('details');panel.className='sol-fold';
panel.innerHTML='<summary>ST追加モデルの比較検証（学習期間と評価期間を分離）</summary><p class="muted">共通の基本特徴量 feature() と同一の着順学習方式を使用する研究モデルです。本番の個別補正・手入力等は再現しません。前半を学習、後半を未学習評価とし、各対象日のST推定に当日以降の成績を使用しません。最終配信展示による事後検証です。</p><div class="flex"><label>期間<select id="stmDays"><option value="90" selected>90日（60日学習・30日評価）</option><option value="180">180日（120日学習・60日評価）</option><option value="365">365日（245日学習・120日評価）</option></select></label><button type="button" id="stmRun">4モデル比較を開始</button><button type="button" id="stmStop" disabled>停止</button></div><p id="stmStatus" role="status">未実行</p><pre id="stmReport" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre>';
anchor.insertAdjacentElement('afterend',panel);
const e=id=>document.getElementById('stm'+id);
const names=['基本モデル（研究用）','基本＋ST順位','基本＋ST順位・差','基本＋ST順位・差・内側艇'];
const finite=v=>typeof v==='number'&&Number.isFinite(v);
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
const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
let running=false,stop=false;
function check(){if(stop)throw Error('停止しました。途中結果は採用しません')}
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
