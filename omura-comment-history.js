/* Independent Omura archive; never changes the prediction model. */
(()=>{
'use strict';
const root=document.getElementById('playerDB'), KEY='sol-omura-comment-v1', FORMAT='sol-omura-comment-v1';
if(!root)return;
const section=document.createElement('details');section.className='sol-fold';
section.innerHTML='<summary>大村・節間コメントとモーター履歴</summary><p class="muted">公式掲載日ごとに保存。選手コメント・7段階評価を研究用に記録します。予想には反映しません。モーター交換期の異なる記録を同一機とみなさないでください。</p><div class="flex"><label>掲載日<input id="omhDate" type="date"></label><label>確認済みモーター使用開始日（不明は空欄）<input id="omhCycle" type="date"></label><button id="omhGet" type="button">大村全選手を取得・保存</button><label><input id="omhAuto" type="checkbox">当日自動取得（画面表示中・5分間隔）</label></div><p><a href="https://www.omurakyotei.jp/yosou/comment.php" target="_blank" rel="noopener noreferrer">大村公式ページ</a></p><div class="flex"><label>登録番号・選手名・号機で検索<input id="omhQuery" type="search" placeholder="例：57号機"></label><button id="omhPlayer" type="button">カルテの選手で検索</button><button id="omhClear" type="button">全履歴</button></div><p id="omhStatus" role="status"></p><div class="flex"><button id="omhSync" type="button">サーバー履歴を取り込む</button><label><input id="omhSyncAuto" type="checkbox"> サーバー履歴の自動取り込み（ログイン中）</label></div><p id="omhSyncStatus" role="status"></p><p id="omhCount" class="muted"></p><div id="omhRows"></div><div class="flex"><button id="omhCloud" type="button">クラウド保存・照合</button><label><input id="omhCloudAuto" type="checkbox">取得後のクラウド自動保存</label><button id="omhList" type="button">復元候補取得</button><select id="omhFiles" aria-label="復元候補" style="max-width:100%;min-width:0;width:min(100%,24rem)"></select><button id="omhRestore" type="button">追加復元</button></div><p id="omhCloudStatus" role="status"></p>';
root.append(section);
const e=id=>document.getElementById('omh'+id);
let rows=[],bad='',busy=false,cloudBusy=false,lastCloud='';
const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const valid=x=>x&&day(x.date)&&x.venue===24&&/^\d{4}$/.test(x.player)&&typeof x.name==='string'&&x.name.length>0&&x.name.length<=100&&Number.isInteger(x.motor)&&x.motor>=1&&x.motor<=199&&Number.isInteger(x.score)&&x.score>=1&&x.score<=7&&typeof x.comment==='string'&&x.comment.length>0&&x.comment.length<=4000&&(x.cycle===null||day(x.cycle)&&x.cycle<=x.date)&&typeof x.observed==='string'&&Number.isFinite(Date.parse(x.observed));
const key=x=>JSON.stringify([x.date,x.player,x.motor,x.cycle,x.score,x.comment]);
function read(){const s=localStorage.getItem(KEY);if(!s)return [];const a=JSON.parse(s);if(!Array.isArray(a)||!a.every(valid))throw Error('保存形式不一致');return a}
try{rows=read()}catch(err){bad=err.message}
function merge(incoming){if(bad)throw Error('既存履歴を読み取れません：'+bad);if(!Array.isArray(incoming)||!incoming.every(valid))throw Error('取得形式不一致');const m=new Map(read().map(x=>[key(x),x])),n=m.size;for(const x of incoming)if(!m.has(key(x)))m.set(key(x),x);const next=[...m.values()];if(next.length!==n)localStorage.setItem(KEY,JSON.stringify(next));rows=next;render();paintRace();return rows.length-n}
function render(){const q=e('Query').value.trim().replace(/\s/g,''),a=rows.filter(x=>(x.player+' '+x.name+' '+x.motor+'号機').replace(/\s/g,'').includes(q)).sort((a,b)=>b.date.localeCompare(a.date)||b.observed.localeCompare(a.observed)||a.motor-b.motor);e('Count').textContent='端末保存 '+rows.length+'件／該当 '+a.length+'件（最新100件）';const out=e('Rows');out.replaceChildren();for(const x of a.slice(0,100)){const d=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('p'),m=document.createElement('p');s.textContent=x.date+'｜'+x.motor+'号機｜'+x.name+'｜'+x.score+'点';p.textContent=x.comment;m.className='muted';m.textContent='登録番号 '+x.player+'／使用開始 '+(x.cycle||'不明')+'／取得 '+new Date(x.observed).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'});d.append(s,p,m);out.append(d)}}
e('Date').value=jst();e('Query').oninput=render;e('Clear').onclick=()=>{e('Query').value='';render()};e('Player').onclick=()=>{const p=document.getElementById('pdbPlayer').value;if(p){e('Query').value=p;render()}else e('Status').textContent='カルテで選手を指定してください'};
async function getComments(auto=false){if(busy||auto&&(!e('Auto').checked||document.hidden))return;const date=auto?jst():e('Date').value,cycle=e('Cycle').value||null;if(!day(date)||date>jst()||cycle&&(!day(cycle)||cycle>date)){e('Status').textContent='日付を確認してください';return}busy=true;e('Get').disabled=true;e('Status').textContent='公式情報を照合中';try{const r=await fetch('/api/omura-comment-history?date='+encodeURIComponent(date),{cache:'no-store',signal:AbortSignal.timeout(15000)}),data=await r.json();if(!r.ok)throw Error(data.error||'取得失敗');if(!Array.isArray(data.rows)||!data.rows.length||data.rows.some(x=>x.date!==date))throw Error('掲載日不一致');const n=merge(data.rows.map(x=>({...x,cycle,observed:data.observed})));e('Status').textContent=date+'：'+data.rows.length+'選手を照合／新規 '+n+'件';if(e('CloudAuto').checked)await cloud(true)}catch(err){e('Status').textContent='取得未完了：'+err.message+'（既存履歴保持）'}finally{busy=false;e('Get').disabled=false}}
const prefKey=KEY+'-settings';
function restorePreferences(){try{const p=JSON.parse(localStorage.getItem(prefKey)||'{}');e('Auto').checked=p.auto===true;e('CloudAuto').checked=p.cloud===true;e('SyncAuto').checked=p.sync!==false}catch(err){e('Status').textContent='自動取得設定の読み込みに失敗しました'}}
function savePreferences(){try{localStorage.setItem(prefKey,JSON.stringify({auto:e('Auto').checked,cloud:e('CloudAuto').checked,sync:e('SyncAuto').checked}))}catch(err){e('Status').textContent='設定を端末に保存できませんでした'}}
restorePreferences();
e('Get').onclick=()=>getComments();e('Auto').onchange=()=>{savePreferences();if(e('Auto').checked)getComments(true)};setInterval(()=>getComments(true),300000);
async function cloud(auto=false){if(cloudBusy||v29busy||!v29session||bad||!rows.length){if(!auto||!v29session)e('CloudStatus').textContent='保存・設定からログインし、端末履歴と処理状況を確認してください';return}const snapshot=JSON.stringify(rows);if(auto&&snapshot===lastCloud)return;cloudBusy=true;try{const z=await v30put('omura-comments-v1',{format:FORMAT,rows:JSON.parse(snapshot)});lastCloud=snapshot;e('CloudStatus').textContent='クラウド保存・照合完了 '+JSON.parse(snapshot).length+'件'+(z.skipped?'（同一内容）':'')}catch(err){e('CloudStatus').textContent='クラウド保存未完了：'+err.message}finally{cloudBusy=false}}
e('Cloud').onclick=()=>cloud();e('CloudAuto').onchange=()=>{savePreferences();if(e('CloudAuto').checked)cloud(true)};setInterval(()=>{if(e('CloudAuto').checked&&!document.hidden)cloud(true)},300000);
const pattern=/^research-v30-omura-comments-v1-([a-f0-9]{64})\.json\.gz$/;
const serverPattern=/^research-omura-server-v1-(\d{4}-\d{2}-\d{2})-([a-f0-9]{64})\.json\.gz$/;
e('List').onclick=async()=>{if(cloudBusy||v29busy||!v29session){e('CloudStatus').textContent='ログイン・処理終了後に実行してください';return}cloudBusy=true;try{const files=[];for(let offset=0;offset<10000;offset+=100){const r=await v29request('/storage/v1/object/list/'+v29bucket,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',limit:100,offset,sortBy:{column:'name',order:'asc'}})}),a=await r.json();if(!Array.isArray(a))throw Error('一覧形式不一致');files.push(...a.filter(f=>pattern.test(f.name)||serverPattern.test(f.name)));if(a.length<100)break}const sel=e('Files');sel.replaceChildren();files.sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));for(const f of files){const o=document.createElement('option');o.value=f.name;o.textContent=(serverPattern.test(f.name)?'サーバー '+serverPattern.exec(f.name)[1]:'端末バックアップ')+' '+(f.created_at||'日時不明')+' '+f.name.slice(-20);sel.append(o)}e('CloudStatus').textContent='復元候補 '+files.length+'件（最大1万ファイルを確認）'}catch(err){e('CloudStatus').textContent='取得未完了：'+err.message}finally{cloudBusy=false}};
async function readArchive(name,session){
 const m=pattern.exec(name),sm=serverPattern.exec(name);if(!m&&!sm)throw Error('ファイル名不一致');
 if(v29session!==session)throw Error('ログイン状態が変わりました');
 const r=await v29request('/storage/v1/object/authenticated/'+v29bucket+'/'+encodeURIComponent(name),{signal:AbortSignal.timeout(15000)});
 const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 if(bytes.byteLength>8*1024*1024)throw Error('復元容量超過');
 if(m&&await v30hash(bytes)!==m[1])throw Error('ハッシュ不一致');
 const x=JSON.parse(new TextDecoder().decode(bytes));if(x.format!==FORMAT||!Array.isArray(x.rows)||!x.rows.every(valid))throw Error('形式不一致');
 if(sm){if(!x.rows.length||x.rows.length>100||x.rows.some(z=>z.date!==sm[1]||z.cycle!==null||new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(z.observed))!==z.date))throw Error('サーバー記録の日付不一致');const raw=x.rows.map(({cycle,observed,...z})=>z);if(await v30hash(new TextEncoder().encode(JSON.stringify(raw)))!==sm[2])throw Error('サーバー記録のハッシュ不一致')}
 if(v29session!==session)throw Error('ログイン状態が変わりました');
 return x.rows;
}
e('Restore').onclick=async()=>{const name=e('Files').value;if((!pattern.test(name)&&!serverPattern.test(name))||cloudBusy||v29busy||!v29session)return;cloudBusy=true;try{const n=merge(await readArchive(name,v29session));e('CloudStatus').textContent='追加復元 '+n+'件（既存履歴保持）'}catch(err){e('CloudStatus').textContent='復元未完了：'+err.message}finally{cloudBusy=false}};
// Only server-created archives; never overwrite local history or touch prediction calculations.
let syncSession=null,syncChecked=new Set(),syncLast=0;
function canSync(){return !!v29session&&Date.now()<v29session.expires}
async function syncServer(auto=false){
 if(auto&&(!e('SyncAuto').checked||document.hidden))return;
 if(!canSync()){e('SyncStatus').textContent='保存・設定からログインするとサーバー履歴を取り込めます。既存履歴は保持します。';return}
 if(cloudBusy||busy||v29busy||bad)return;
 cloudBusy=true;e('Sync').disabled=true;syncLast=Date.now();
 const session=v29session;
 if(syncSession!==session){syncSession=session;syncChecked=new Set()}
 try{
  const names=new Set();let truncated=false;
  for(let offset=0;offset<10000;offset+=100){
   if(v29session!==session)throw Error('ログイン状態が変わりました');
   const r=await v29request('/storage/v1/object/list/'+v29bucket,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',limit:100,offset,sortBy:{column:'name',order:'asc'},search:'research-omura-server-v1-'}),signal:AbortSignal.timeout(15000)}),a=await r.json();
   if(!Array.isArray(a))throw Error('一覧形式不一致');for(const f of a)if(serverPattern.test(f.name))names.add(f.name);
   if(a.length<100)break;if(offset===9900)truncated=true;
  }
  const pending=[...names].filter(n=>!syncChecked.has(n)).sort().reverse(),batch=pending.slice(0,20);let added=0,done=0,failed=0,firstError='';
  for(const name of batch){
   if(auto&&document.hidden)break;
   if(v29session!==session)throw Error('ログイン状態が変わりました');
   try{const incoming=await readArchive(name,session);added+=merge(incoming);syncChecked.add(name);done++}
   catch(err){failed++;if(!firstError)firstError=err.message;if(!canSync()||v29session!==session)break}
  }
  const remaining=[...names].filter(n=>!syncChecked.has(n)).length;
  e('SyncStatus').textContent='サーバー履歴照合 '+syncChecked.size+'/'+names.size+'ファイル／今回追加 '+added+'件／未確認 '+remaining+'ファイル'+(failed?'／失敗 '+failed+'件：'+firstError:'')+(truncated?'（一覧上限1万件）':'')+'／既存履歴保持。'+(remaining?'次回の同期で未確認分を再試行します。':'')+' 最終確認 '+new Date().toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'});
 }catch(err){e('SyncStatus').textContent='サーバー取り込み未完了：'+err.message+'（既存履歴保持）'}
 finally{cloudBusy=false;e('Sync').disabled=false}
}
e('Sync').onclick=()=>syncServer(false);
e('SyncAuto').onchange=()=>{savePreferences();if(e('SyncAuto').checked)syncServer(true)};
function autoSyncTick(){if(!e('SyncAuto').checked||document.hidden)return;if(!canSync()){if(syncSession!==null){syncSession=null;syncChecked.clear();e('SyncStatus').textContent='再ログイン後に自動取り込みを再開します。'}return}if(syncSession!==v29session||Date.now()-syncLast>=300000)syncServer(true)}
setInterval(autoSyncTick,10000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)autoSyncTick()});
section.addEventListener('toggle',()=>{if(section.open)autoSyncTick()});


// Omura retrospective research: read-only, same-day, pre-close archive observations.
function omuraOutcomeRows(history,races,now=Date.now()){
 const lanes=[],seen=new Set(),stats={races:0,eligible:0,unconfirmed:0,excluded:0,matched:0,missing:0};
 const index=new Map();
 for(const x of history){
  if(!valid(x)||jstObserved(x.observed)!==x.date)continue;
  const k=[x.date,x.player,x.motor].join('/');if(!index.has(k))index.set(k,[]);index.get(k).push(x);
 }
 function jstObserved(s){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s))}
 const number=x=>x==null||x===''?null:Number(x);
 const norm=x=>String(x??'').normalize('NFKC').replace(/\s/g,'');
 for(const r of races){
  if(Number(r?.stadium_number)!==24||!day(r.date)||!Number.isInteger(Number(r.race_number))||Number(r.race_number)<1||Number(r.race_number)>12)continue;
  const k=r.date+'/'+Number(r.race_number);if(seen.has(k))continue;seen.add(k);stats.races++;
  const close=v5close(r),places=Array.from({length:6},(_,i)=>number(r.result?.racers?.[i+1]?.place_number));
  if((r.result?.refunds||[]).length||/同着|返還|不成立|中止|欠場/.test(r.result?.remarks||'')){stats.excluded++;continue}
  if(!Number.isFinite(close)||close>now||places.some(p=>!Number.isInteger(p)||p<1||p>6)||new Set(places).size!==6||!order(r)){stats.unconfirmed++;continue}
  if(!Array.from({length:6},(_,i)=>r.racers?.[i+1]).every(a=>a&&/^\d{4}$/.test(String(a.number))&&Number(a.motor_number)>0&&norm(a.name))||new Set(Object.values(r.racers).map(a=>String(a.number))).size!==6){stats.excluded++;continue}
  stats.eligible++;
  for(let i=1;i<=6;i++){
   const a=r.racers[i],b=r.result.racers[i],e=r.preview?.racers?.[i];
   if(b.number!=null&&String(b.number)!==String(a.number)){stats.missing++;continue}
   const candidates=(index.get([r.date,a.number,Number(a.motor_number)].join('/'))||[]).filter(x=>norm(x.name)===norm(a.name)&&Date.parse(x.observed)<close).sort((a,b)=>Date.parse(b.observed)-Date.parse(a.observed));
   const x=candidates[0];if(!x||candidates.some(y=>Date.parse(y.observed)===Date.parse(x.observed)&&(y.score!==x.score||y.comment!==x.comment))){stats.missing++;continue}
   const st=number(b.start_timing),ex=number(e?.exhibition_time),course=number(b.course_number);
   lanes.push({date:r.date,race:Number(r.race_number),lane:i,course:Number.isInteger(course)&&course>=1&&course<=6?course:null,player:x.player,motor:x.motor,score:x.score,comment:x.comment,observed:x.observed,place:places[i-1],st:Number.isFinite(st)&&st>=0&&st<=1?st:null,ex:Number.isFinite(ex)&&ex>=5&&ex<=9?ex:null});
   stats.matched++;
  }
 }
 return {lanes,stats};
}
function omuraOutcomeSummary(lanes,course=null){
 const group=Array.from({length:7},(_,i)=>({score:i+1,n:0,win:0,top2:0,top3:0,place:0,stN:0,st:0,exN:0,ex:0}));
 for(const x of lanes){if(course!==null&&x.course!==course)continue;const g=group[x.score-1];if(!g)continue;g.n++;g.win+=+(x.place===1);g.top2+=+(x.place<=2);g.top3+=+(x.place<=3);g.place+=x.place;if(x.st!==null){g.stN++;g.st+=x.st}if(x.ex!==null){g.exN++;g.ex+=x.ex}}
 return group;
}
// End pure Omura outcome helpers.
const researchRoot=document.querySelector('main > section[data-sol-tab="research"]');
if(researchRoot){
 const research=document.createElement('details');research.className='sol-fold';research.id='omhOutcomeResearch';
 research.innerHTML='<summary>大村・公式コメントとモーター評価の結果照合（研究）</summary><p class="muted">端末に保存された当日コメントのうち、締切より前に観測した最新記録だけを出走表・確定結果と照合します。評価点は公式7段階のまま。展示は結果配信時点の値で、締切前に観測した展示とは限りません。選手能力などの影響を含む記述集計であり、因果関係・予測性能は示しません。</p><div class="flex"><label>対象期間（今日を含む）<select id="omhOutcomeDays"><option value="7">7日</option><option value="14" selected>14日</option><option value="30">30日</option></select></label><button type="button" id="omhOutcomeRun">確定結果と照合</button><button type="button" id="omhOutcomeStop" disabled>停止</button></div><p id="omhOutcomeStatus" role="status"></p><label>本番進入コース別<select id="omhOutcomeCourse"><option value="">全コース</option>'+[1,2,3,4,5,6].map(i=>'<option value="'+i+'">'+i+'コース</option>').join('')+'</select></label><p class="muted">各評価点の出走数（同じ選手・機の複数走を含む）。ST・展示の欠測は各平均の分母から除外。少数例（30走未満）は参考値。</p><div class="tablewrap"><table><thead><tr><th>評価</th><th>走数</th><th>1着率</th><th>2連対率</th><th>3連対率</th><th>平均着順</th><th>平均本番ST（件数）</th><th>平均展示秒（件数）</th></tr></thead><tbody id="omhOutcomeTable"></tbody></table></div><details><summary>照合できたコメント原文と結果（最新50走）</summary><div id="omhOutcomeExamples"></div></details>';
 researchRoot.append(research);
 const out=id=>document.getElementById('omhOutcome'+id);
 let audit=null,abort=null;
 function show(){
  if(!audit)return;
  const c=out('Course').value===''?null:Number(out('Course').value),table=out('Table');table.replaceChildren();
  const pct=(x,n)=>n?(100*x/n).toFixed(1)+'%':'—',avg=(x,n,d)=>n?(x/n).toFixed(d):'—';
  for(const g of omuraOutcomeSummary(audit.lanes,c)){
   const tr=document.createElement('tr');
   for(const v of [g.score+'点',g.n+(g.n>0&&g.n<30?'（参考）':''),pct(g.win,g.n),pct(g.top2,g.n),pct(g.top3,g.n),avg(g.place,g.n,2),avg(g.st,g.stN,3)+'（'+g.stN+'）',avg(g.ex,g.exN,2)+'（'+g.exN+'）']){const td=document.createElement('td');td.textContent=v;tr.append(td)}table.append(tr);
  }
  const examples=out('Examples');examples.replaceChildren();
  const xs=audit.lanes.filter(x=>c===null||x.course===c).sort((a,b)=>b.date.localeCompare(a.date)||b.race-a.race||a.lane-b.lane);
  for(const x of xs.slice(0,50)){const d=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('p');s.textContent=x.date+' '+x.race+'R '+x.lane+'号艇｜'+x.score+'点 → '+x.place+'着';p.textContent=x.comment+'（取得 '+new Date(x.observed).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+'）';d.append(s,p);examples.append(d)}
  if(!xs.length)examples.textContent='照合できた走行記録はありません。';
 }
 out('Course').onchange=show;
 out('Stop').onclick=()=>abort?.abort();
 out('Run').onclick=async()=>{
  if(abort)return;
  audit=null;out('Table').replaceChildren();out('Examples').replaceChildren();
  let snapshot;try{snapshot=read()}catch(err){out('Status').textContent='履歴読込失敗：'+err.message;return}
  const today=jst(),min=v7date(today,1-Number(out('Days').value)),days=[...new Set(snapshot.filter(x=>x.date>=min&&x.date<=today).map(x=>x.date))].sort().reverse();
  if(!days.length){out('Status').textContent='対象期間に端末コメント履歴がありません。先にサーバー履歴を取り込んでください。';return}
  abort=new AbortController();out('Run').disabled=true;out('Stop').disabled=false;out('Days').disabled=true;
  const races=[],failed=[];let done=0;
  try{
   for(const d of days){
    if(abort.signal.aborted)break;
    out('Status').textContent='結果照合 '+done+'/'+days.length+'日：'+d;
    try{const rs=v7list(await window.get(d,null,abort.signal));races.push(...rs.filter(r=>r.date===d&&Number(r.stadium_number)===24));done++}catch(err){if(abort.signal.aborted)break;failed.push(d+'：'+String(err?.message||err).slice(0,350))}
   }
   audit=omuraOutcomeRows(snapshot,races);show();
   const t=audit.stats;out('Status').textContent=(abort.signal.aborted?'中止・途中集計。':'')+'履歴のある日 '+days.length+'日／結果取得 '+done+'日／失敗 '+failed.length+'日'+(failed.length?'（'+failed.join('、')+'）':'')+'。大村 '+t.races+'レース／正常確定 '+t.eligible+'／未確定・欠測 '+t.unconfirmed+'／除外 '+t.excluded+'。照合 '+t.matched+'走／一致する締切前記録なし等 '+t.missing+'走。既存予想・履歴は変更しません。';
  }catch(err){out('Status').textContent='照合未完了：'+err.message}
  finally{abort=null;out('Run').disabled=false;out('Stop').disabled=true;out('Days').disabled=false}
 };
}

// Independent paired rating audit; first eligible observation in the final seven minutes.
function omuraPairVector(p){return Array.isArray(p)&&p.length===6&&p.every(x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=1)&&Math.abs(p.reduce((a,b)=>a+b,0)-1)<1e-8}
function omuraPairValid(x){
 if(!x||!day(x.date)||!Number.isInteger(x.race)||x.race<1||x.race>12||!['trained','heuristic'].includes(x.model)||!omuraPairVector(x.a)||!omuraPairVector(x.b))return false;
 const close=v5close({closed_at:x.close}),t=Date.parse(x.time);
 if(!Number.isFinite(close)||!Number.isFinite(t)||x.close.slice(0,10)!==x.date||t>=close||close-t>420000)return false;
 if(!Array.isArray(x.ids)||x.ids.length!==6||new Set(x.ids).size!==6||!x.ids.every(v=>/^\d{4}$/.test(v))||!Array.isArray(x.motors)||x.motors.length!==6||!x.motors.every(v=>Number.isInteger(v)&&v>0&&v<=199))return false;
 if(!Array.isArray(x.scores)||x.scores.length!==6||!x.scores.every(s=>s&&Number.isInteger(s.score)&&s.score>=1&&s.score<=7&&s.value===(s.score-4)*.02&&Number.isFinite(Date.parse(s.observed))&&Date.parse(s.observed)<=t&&t-Date.parse(s.observed)<=1800000))return false;
 const z=x.a.map((p,i)=>p*Math.exp(x.scores[i].value)),sum=z.reduce((a,b)=>a+b,0);
 if(z.some((p,i)=>Math.abs(p/sum-x.b[i])>1e-8))return false;
 return x.outcome===null||(x.outcome&&['settled','excluded'].includes(x.outcome.status)&&Number.isFinite(Date.parse(x.outcome.checked))&&Date.parse(x.outcome.checked)>=close&&(x.outcome.status==='excluded'||Number.isInteger(x.outcome.winner)&&x.outcome.winner>=1&&x.outcome.winner<=6));
}
function omuraPairOutcome(x,r,now=Date.now()){
 if(!r||r.date!==x.date||Number(r.stadium_number)!==24||Number(r.race_number)!==x.race||v5close(r)!==v5close({closed_at:x.close})||now<v5close(r))return null;
 if((r.result?.refunds||[]).length||/欠場|返還|同着|不成立|中止/.test(r.result?.remarks||''))return {status:'excluded',checked:new Date(now).toISOString()};
 if(!x.ids.every((id,i)=>String(r.racers?.[i+1]?.number)===id&&Number(r.racers?.[i+1]?.motor_number)===x.motors[i]))return null;
 const places=Array.from({length:6},(_,i)=>r.result?.racers?.[i+1]?.place_number);
 if(!places.every(p=>Number.isInteger(p)&&p>=1&&p<=6)||new Set(places).size!==6)return null;
 const result=v5result(r),o=order(r);
 if(result.status!=='settled'||result.resultKind!=='ordinary'||result.refundNotice||!o||result.win!==o.map(i=>i+1).join('-'))return null;
 return {status:'settled',winner:places.indexOf(1)+1,checked:new Date(now).toISOString()};
}
function omuraPairStats(rows){
 const out={n:0,pending:0,excluded:0,a:{hit:0,loss:0,brier:0},b:{hit:0,loss:0,brier:0},better:0,worse:0,tied:0};
 for(const x of rows){
  if(!omuraPairValid(x))continue;
  if(x.outcome?.status==='excluded'){out.excluded++;continue}
  if(x.outcome?.status!=='settled'){out.pending++;continue}
  const i=x.outcome.winner-1;out.n++;
  for(const k of ['a','b']){const p=x[k],s=out[k];s.hit+=+(p.indexOf(Math.max(...p))===i);s.loss-=Math.log(Math.max(p[i],1e-15));s.brier+=p.reduce((a,v,j)=>a+(v-+(j===i))**2,0)}
  if(x.b[i]>x.a[i]+1e-12)out.better++;else if(x.a[i]>x.b[i]+1e-12)out.worse++;else out.tied++;
 }
 return out;
}
// Restore only identical prediction snapshots, or previously missing race records.
function omuraPairMerge(local,incoming){
 if(!Array.isArray(local)||!Array.isArray(incoming)||![...local,...incoming].every(omuraPairValid))throw Error('比較記録の形式不一致');
 const key=x=>x.date+'/24/'+x.race,signature=x=>JSON.stringify([x.date,x.race,x.close,x.time,x.model,x.ids,x.motors,x.scores.map(s=>[s.score,s.value,s.observed]),x.a,x.b]);
 const map=new Map(local.map(x=>[key(x),x]));let added=0,settled=0;const conflicts=new Set();
 if(map.size!==local.length)throw Error('端末の比較記録が重複しています');
 for(const x of incoming){
  const k=key(x),old=map.get(k);
  if(!old){map.set(k,x);added++;continue}
  if(signature(old)!==signature(x)){conflicts.add(k);continue}
  if(!old.outcome&&x.outcome){map.set(k,{...old,outcome:x.outcome});settled++}
  else if(old.outcome&&x.outcome&&(old.outcome.status!==x.outcome.status||old.outcome.winner!==x.outcome.winner))conflicts.add(k);
 }
 if(map.size>5000)throw Error('比較記録の上限超過（既存履歴保持）');
 return {rows:[...map.values()],added,settled,conflicts:[...conflicts]};
}
// End pure Omura paired audit helpers.
if(researchRoot){
 const PAIRKEY='sol-omura-rating-pair-v1',pair=document.createElement('details');pair.className='sol-fold';pair.id='omhPairResearch';
 pair.innerHTML='<summary>大村・公式評価補正 A/B 比較（独立研究）</summary><p class="muted">A＝補正なし、B＝現在の公式評価補正のみ追加。同じ入力・重み・時点で比較。大村の選択レースで6艇の評価が有効、締切7分以内に最初に分析した1件を端末保存。後から予測を再作成しません。アプリを閉じている間は記録・照合しません。ログイン中は独立したクラウド保存・追加復元もできます。モデル自動変更なし。</p><div class="flex"><button type="button" id="omhPairRun">確定結果を照合</button><label>集計対象<select id="omhPairModel"><option value="">全モデル</option><option value="trained">学習済み</option><option value="heuristic">仮ルール</option></select></label><button type="button" id="omhPairExport">研究記録をJSON保存</button></div><p id="omhPairStatus" role="status"></p><p id="omhPairCloudStatus" class="muted" role="status"></p><div class="flex"><label><input type="checkbox" id="omhPairCloudAuto" checked> ログイン中に自動保存・追加復元</label><button type="button" id="omhPairCloud">クラウド同期</button></div><p class="muted">同じレースの異なる予測や結果は上書きせず競合として通知します。端末記録も保持します。</p><p id="omhPairSummary" class="note" style="white-space:pre-wrap"></p><div class="tablewrap"><table><thead><tr><th>日付</th><th>照合数</th><th>A 1着一致</th><th>B 1着一致</th><th>A 対数損失</th><th>B 対数損失</th><th>A Brier</th><th>B Brier</th><th>未確定／除外</th></tr></thead><tbody id="omhPairTable"></tbody></table></div><p class="muted">対数損失・Brier（6艇の二乗誤差合計）は小さいほど良い。1着一致は最大確率の艇（同率は艇番順）。少数例では採否を判断せず、選択レースのみの標本です。</p>';
 researchRoot.append(pair);
 const pe=id=>document.getElementById('omhPair'+id);
 let pairBusy=false,pairCloudBusy=false,pairCloudSession=null,pairCloudLast=0,pairCloudDirty=true;const pairVerified=new Set(),pairConflicts=new Set();
 const pairKey=x=>x.date+'/24/'+x.race;
 function pairRead(){const raw=localStorage.getItem(PAIRKEY);if(!raw)return [];const a=JSON.parse(raw);if(!Array.isArray(a)||a.length>5000||!a.every(omuraPairValid)||new Set(a.map(pairKey)).size!==a.length)throw Error('研究記録の形式不一致（既存データ保持）');return a}
 function pairSave(a){if(a.length>5000)throw Error('研究記録が上限に達しました。JSON保存してください');localStorage.setItem(PAIRKEY,JSON.stringify(a));pairCloudDirty=true}
 function pairDraw(){
  try{
   const all=pairRead(),rows=all.filter(x=>!pe('Model').value||x.model===pe('Model').value),s=omuraPairStats(rows),fmt=(v,n)=>n?(v/n).toFixed(4):'—',pct=(v,n)=>n?(100*v/n).toFixed(1)+'%':'—';
   pe('Summary').textContent='端末保存 '+all.length+'レース／集計対象 '+rows.length+'／照合 '+s.n+'／未確定 '+s.pending+'／除外 '+s.excluded+'\nA：1着一致 '+pct(s.a.hit,s.n)+'／対数損失 '+fmt(s.a.loss,s.n)+'／Brier '+fmt(s.a.brier,s.n)+'\nB：1着一致 '+pct(s.b.hit,s.n)+'／対数損失 '+fmt(s.b.loss,s.n)+'／Brier '+fmt(s.b.brier,s.n)+'\n実際の勝者への確率がBで上昇 '+s.better+'／低下 '+s.worse+'／同等 '+s.tied+'。'+(s.n<100?'少数例・参考集計。':'自動採否なし。');
   const table=pe('Table');table.replaceChildren();
   for(const d of [...new Set(rows.map(x=>x.date))].sort().reverse()){
    const g=omuraPairStats(rows.filter(x=>x.date===d)),tr=document.createElement('tr');
    for(const v of [d,g.n,pct(g.a.hit,g.n),pct(g.b.hit,g.n),fmt(g.a.loss,g.n),fmt(g.b.loss,g.n),fmt(g.a.brier,g.n),fmt(g.b.brier,g.n),g.pending+'／'+g.excluded]){const cell=document.createElement('td');cell.textContent=v;tr.append(cell)}table.append(tr);
   }
  }catch(err){pe('Status').textContent='研究記録読込失敗：'+err.message}
 }
 window.solOmuraPairRecord=(r,p,base)=>{
  try{
   if(demo||!v5pre(r)||r.date!==jst()||Number(r.stadium_number)!==24||p.demo)return;
   const x={date:r.date,race:Number(r.race_number),close:r.closed_at,time:p.calculated_at,model:p.model,ids:Array.from({length:6},(_,i)=>String(r.racers?.[i+1]?.number)),motors:Array.from({length:6},(_,i)=>Number(r.racers?.[i+1]?.motor_number)),scores:p.omura_official_trial,a:base,b:p.first,outcome:null};
   if(!omuraPairValid(x))return;
   const rows=pairRead();if(rows.some(y=>pairKey(y)===pairKey(x)))return;
   pairSave([...rows,x]);pe('Status').textContent='締切前の比較記録を保存：'+x.date+' '+x.race+'R';pairDraw();
  }catch(err){pe('Status').textContent='比較記録保存失敗：'+err.message}
 };
 async function pairSettle(auto=false){
  if(pairBusy||auto&&document.hidden)return;
  let rows;try{rows=pairRead()}catch(err){pe('Status').textContent=err.message;return}
  const now=Date.now(),pending=rows.filter(x=>x.outcome===null&&v5close({closed_at:x.close})<=now),days=[...new Set(pending.map(x=>x.date))].sort().slice(0,auto?2:14);
  if(!days.length){if(!auto)pe('Status').textContent='照合待ちの締切済み記録はありません。';pairDraw();return}
  pairBusy=true;pe('Run').disabled=true;let done=0,failed=[];
  try{
   for(const d of days){
    try{
     const rs=v7list(await window.get(d));const updates=new Map();
     for(const x of pending.filter(x=>x.date===d)){const match=rs.filter(r=>r.date===d&&Number(r.stadium_number)===24&&Number(r.race_number)===x.race);if(match.length!==1)continue;const o=omuraPairOutcome(x,match[0]);if(o)updates.set(pairKey(x),o)}
     if(updates.size){const latest=pairRead();pairSave(latest.map(x=>x.outcome===null&&updates.has(pairKey(x))?{...x,outcome:updates.get(pairKey(x))}:x));done+=updates.size}
    }catch(err){failed.push(d+'：'+String(err?.message||err).slice(0,120))}
   }
   pe('Status').textContent='今回照合 '+done+'件／取得失敗 '+failed.length+'日'+(failed.length?'（'+failed.join('／')+'）':'')+'。未確定は次回再照合。';
  }finally{pairBusy=false;pe('Run').disabled=false;pairDraw()}
 }
 const pairCloudFormat='sol-omura-rating-pair-cloud-v1',pairCloudPattern=/^research-v30-omura-rating-pair-v1-([a-f0-9]{64})\.json\.gz$/;
 function pairSessionGuard(session){if(v29session!==session||!canSync())throw Error('ログイン状態が変わりました')}
 async function pairCloudRead(name,session){
  const m=pairCloudPattern.exec(name);if(!m)throw Error('ファイル名不一致');
  pairSessionGuard(session);
  const r=await v29request('/storage/v1/object/authenticated/'+v29bucket+'/'+encodeURIComponent(name),{signal:AbortSignal.timeout(15000)});
  const reader=r.body.pipeThrough(new DecompressionStream('gzip')).getReader(),parts=[];let length=0;
  try{for(;;){const x=await reader.read();if(x.done)break;length+=x.value.byteLength;if(length>65536)throw Error('比較ファイル容量超過');parts.push(x.value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  const bytes=new Uint8Array(length);let pos=0;for(const p of parts){bytes.set(p,pos);pos+=p.byteLength}
  if(await v30hash(bytes)!==m[1])throw Error('ハッシュ不一致');
  const data=JSON.parse(new TextDecoder().decode(bytes));if(data.format!==pairCloudFormat||!omuraPairValid(data.row))throw Error('比較記録の形式不一致');
  pairSessionGuard(session);return data.row;
 }
 async function pairCloud(auto=false){
  if(auto&&(!pe('CloudAuto').checked||document.hidden))return;
  if(!canSync()){pe('CloudStatus').textContent='保存・設定からログインすると比較記録の同期を開始できます。';return}
  if(pairCloudBusy||cloudBusy||v29busy||v30running)return;
  pairCloudBusy=true;cloudBusy=true;pe('Cloud').disabled=true;pairCloudLast=Date.now();
  const session=v29session;
  if(pairCloudSession!==session){pairCloudSession=session;pairVerified.clear();pairConflicts.clear()}
  try{await v29action(async()=>{
   try{
    pairRead();const names=new Set();let capped=false;
    for(let offset=0;offset<10000;offset+=100){
     pairSessionGuard(session);
     const r=await v29request('/storage/v1/object/list/'+v29bucket,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',limit:100,offset,sortBy:{column:'name',order:'asc'},search:'research-v30-omura-rating-pair-v1-'}),signal:AbortSignal.timeout(15000)}),a=await r.json();
     if(!Array.isArray(a))throw Error('一覧形式不一致');for(const f of a)if(pairCloudPattern.test(f.name))names.add(f.name);
     if(a.length<100)break;if(offset===9900)capped=true;
    }
    let added=0,settled=0,saved=0,failed=0,firstError='';
    const note=err=>{failed++;if(!firstError)firstError=String(err.message||err).slice(0,120)};
    for(const name of [...names].filter(n=>!pairVerified.has(n)).sort().slice(0,20)){
     if(auto&&document.hidden)break;
     try{const row=await pairCloudRead(name,session),m=omuraPairMerge(pairRead(),[row]);if(m.added||m.settled)pairSave(m.rows);added+=m.added;settled+=m.settled;for(const k of m.conflicts)pairConflicts.add(k);pairVerified.add(name)}catch(err){note(err);pairSessionGuard(session)}
    }
    const rows=pairRead(),snapshot=JSON.stringify(rows);let waiting=0;
    for(const row of rows){
     pairSessionGuard(session);
     const record={format:pairCloudFormat,row},hash=await v30hash(new TextEncoder().encode(JSON.stringify(record))),name='research-v30-omura-rating-pair-v1-'+hash+'.json.gz';
     if(pairVerified.has(name))continue;
     if(saved>=12||auto&&document.hidden){waiting++;continue}
     try{
      // Existing uploader is immutable and verifies bytes; read again to avoid trusting a cached receipt.
      const z=await v30put('omura-rating-pair-v1',record);if(z.name!==name)throw Error('保存名不一致');
      await pairCloudRead(name,session);pairVerified.add(name);names.add(name);saved++;
     }catch(err){note(err);waiting++;pairSessionGuard(session)}
    }
    const remaining=[...names].filter(n=>!pairVerified.has(n)).length;
    pairCloudDirty=!!(remaining||waiting||failed||JSON.stringify(pairRead())!==snapshot);
    pe('CloudStatus').textContent='クラウド照合 '+pairVerified.size+'ファイル／今回保存 '+saved+'／追加復元 '+added+'／結果復元 '+settled+'／未確認 '+remaining+'／未保存 '+waiting+'／競合 '+pairConflicts.size+'／失敗 '+failed+(firstError?'：'+firstError:'')+(capped?'／一覧上限1万件':'')+'。'+(pairConflicts.size?'競合レース '+[...pairConflicts].slice(0,10).join('、')+'。':'')+'既存記録を保持。';
   }catch(err){pairCloudDirty=true;pe('CloudStatus').textContent='クラウド同期未完了：'+err.message+'（端末記録保持）'}
  })}finally{pairCloudBusy=false;cloudBusy=false;pe('Cloud').disabled=false;pairDraw()}
 }
 try{pe('CloudAuto').checked=localStorage.getItem('solOmuraPairCloudAuto')!=='0'}catch(err){}
 pe('Cloud').onclick=()=>pairCloud();
 pe('CloudAuto').onchange=()=>{try{localStorage.setItem('solOmuraPairCloudAuto',pe('CloudAuto').checked?'1':'0')}catch(err){}if(pe('CloudAuto').checked)pairCloud(true)};
 function pairCloudTick(){if(!pe('CloudAuto').checked||document.hidden)return;if(!canSync()){if(pairCloudSession!==null){pairCloudSession=null;pairVerified.clear();pe('CloudStatus').textContent='再ログイン後に同期を再開します。'}return}const elapsed=Date.now()-pairCloudLast;if(pairCloudSession!==v29session||elapsed>=300000||pairCloudDirty&&elapsed>=30000)pairCloud(true)}
 setInterval(pairCloudTick,10000);document.addEventListener('visibilitychange',pairCloudTick);pair.addEventListener('toggle',()=>{if(pair.open)pairCloudTick()});
 pe('CloudStatus').textContent='保存・設定からログインすると自動同期します。';
 pe('Run').onclick=()=>pairSettle();pe('Model').onchange=pairDraw;
 pe('Export').onclick=()=>{try{const b=new Blob([JSON.stringify({format:PAIRKEY,rows:pairRead()},null,2)],{type:'application/json'}),url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download='SOL_OMURA_RATING_PAIR_'+jst()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(err){pe('Status').textContent='書出失敗：'+err.message}};
 pair.addEventListener('toggle',()=>{if(pair.open){pairDraw();pairSettle(true)}});
 setInterval(()=>pairSettle(true),180000);pairDraw();
}

// Server-only fixed W0 research, never merged into device paired observations.
function omuraServerPairValid(x){
 const w=[1.25,.38,.12,.23,.16,.15,.21,.08,.13,.11,.06,-.12,.03,.06,-.05,.03,-.04,.02];
 if(x?.format!=='sol-omura-pair-server-v1'||!/^[a-f0-9]{64}$/.test(x.protocol)||!day(x.day)||!Number.isInteger(x.race)||x.race<1||x.race>12)return false;
 const c=v5close({closed_at:x.close}),t=Date.parse(x.time),o=Date.parse(x.commentObserved),s=Date.parse(x.raceObserved);
 if(![c,t,o,s].every(Number.isFinite)||x.close.slice(0,10)!==x.day||c-t<60000||c-t>420000||Math.max(o,s)>t||t-Math.min(o,s)>120000||[t,o,s].some(v=>jstObserved(new Date(v).toISOString())!==x.day))return false;
 if(!Array.isArray(x.ids)||x.ids.length!==6||!x.ids.every(v=>v&&/^\d{4}$/.test(v.id)&&Number.isInteger(v.motor)&&v.motor>=1&&v.motor<=199)||new Set(x.ids.map(v=>v.id)).size!==6||!Array.isArray(x.scores)||x.scores.length!==6||!x.scores.every(v=>Number.isInteger(v)&&v>=1&&v<=7))return false;
 if(!Array.isArray(x.features)||x.features.length!==6||!x.features.every(f=>Array.isArray(f)&&f.length===w.length&&f.every(Number.isFinite))||![x.a,x.b].every(omuraPairVector))return false;
 const z=x.features.map(f=>f.reduce((a,v,i)=>a+v*w[i],0)),max=Math.max(...z),a=z.map(v=>Math.exp(Math.max(-40,Math.min(0,v-max)))),sum=a.reduce((a,b)=>a+b,0),b=a.map((v,i)=>v*Math.exp((x.scores[i]-4)*.02)),total=b.reduce((a,b)=>a+b,0);
 return a.every((v,i)=>Math.abs(v/sum-x.a[i])<1e-10&&Math.abs(b[i]/total-x.b[i])<1e-10);
}
function omuraServerResultValid(x,o,hash){
 return o?.format==='sol-omura-pair-server-result-v1'&&o.protocol===x.protocol&&o.day===x.day&&o.race===x.race&&o.predictionHash===hash&&Number.isInteger(o.winner)&&o.winner>=1&&o.winner<=6&&Number.isFinite(Date.parse(o.checked))&&Date.parse(o.checked)>=v5close({closed_at:x.close});
}
function omuraServerPairStats(rows){
 const out={n:0,pending:0,a:{hit:0,loss:0,brier:0},b:{hit:0,loss:0,brier:0}};
 for(const {x,o} of rows){if(!o){out.pending++;continue}out.n++;const i=o.winner-1;for(const k of ['a','b']){const p=x[k],s=out[k];s.hit+=+(p.indexOf(Math.max(...p))===i);s.loss-=Math.log(Math.max(p[i],1e-15));s.brier+=p.reduce((a,v,j)=>a+(v-+(j===i))**2,0)}}
 return out;
}
// End pure Omura server display helpers.
if(researchRoot){
 const panel=document.createElement('details');panel.id='omhServerPairResearch';panel.className='sol-fold';
 panel.innerHTML='<summary>大村・サーバー自動収集 A/B 比較（独立研究）</summary><p class="muted">固定基礎モデルW0の比較。ブラウザ版とは別集計。サーバーが締切1～7分前に6艇の展示・公式評価を取得できたレースのみ保存します。未取得レースは後から予測を作成しません。15分間隔の定期実行（実行時刻のずれあり）のため、全レースの取得を保証するものではありません。</p><div class="flex"><label>期間<select id="omhServerPairDays"><option value="3">3日</option><option value="7" selected>7日</option><option value="14">14日</option></select></label><button type="button" id="omhServerPairRead">サーバー研究を集計</button><button type="button" id="omhServerPairStop" disabled>停止</button></div><label>研究方式<select id="omhServerPairProtocol"></select></label><p id="omhServerPairStatus" role="status"></p><p id="omhServerPairSummary" class="note" style="white-space:pre-wrap"></p><div class="tablewrap"><table><thead><tr><th>日付</th><th>開催確認数</th><th>収集数</th><th>取得率</th><th>照合数</th><th>A 1着一致</th><th>B 1着一致</th><th>A 対数損失</th><th>B 対数損失</th><th>A Brier</th><th>B Brier</th><th>未照合</th></tr></thead><tbody id="omhServerPairRows"></tbody></table></div><p class="muted">開催数は取得できた日別レース配信から確認した数（当日は変動）。確認できない日は取得率を表示しません。未照合には異常レースや未確定結果も含みます。収集時のエラー詳細はVercelログで確認してください。</p>';
 researchRoot.append(panel);
 const se=id=>document.getElementById('omhServerPair'+id),pattern=/^research-omura-pair-server-v1-([a-f0-9]{64})-(\d{4}-\d{2}-\d{2})-([1-9]|1[0-2])(-result)?\.json\.gz$/;
 let audit=null,stop=false,busyServer=false;
 function show(){
  if(!audit)return;const {days,rows,coverage}=audit,selected=se('Protocol').value,rr=rows.filter(z=>z.x.protocol===selected),g=omuraServerPairStats(rr),fmt=(v,n)=>n?(v/n).toFixed(4):'—',pct=(v,n)=>n?(100*v/n).toFixed(1)+'%':'—';
  se('Summary').textContent='収集 '+rr.length+'／照合 '+g.n+'／未照合 '+g.pending+'\nA：1着一致 '+pct(g.a.hit,g.n)+'／対数損失 '+fmt(g.a.loss,g.n)+'／Brier '+fmt(g.a.brier,g.n)+'\nB：1着一致 '+pct(g.b.hit,g.n)+'／対数損失 '+fmt(g.b.loss,g.n)+'／Brier '+fmt(g.b.brier,g.n)+'\n少数例では補正の有効性を判断しません。';
  const tbody=se('Rows');tbody.replaceChildren();
  for(const d of days){const r=rr.filter(z=>z.x.day===d),g=omuraServerPairStats(r),ids=coverage.get(d),n=ids?.size,matched=ids?r.filter(z=>ids.has(z.x.race)).length:0,tr=document.createElement('tr');
   for(const v of [d,n??'未確認',r.length,ids&&matched===r.length?pct(matched,n):'—',g.n,pct(g.a.hit,g.n),pct(g.b.hit,g.n),fmt(g.a.loss,g.n),fmt(g.b.loss,g.n),fmt(g.a.brier,g.n),fmt(g.b.brier,g.n),g.pending]){const td=document.createElement('td');td.textContent=v;tr.append(td)}tbody.append(tr)}
 }
 async function read(name,session){
  if(stop||session!==v29session||!canSync())throw Error('停止またはログイン変更');
  const r=await v29request('/storage/v1/object/authenticated/'+v29bucket+'/'+encodeURIComponent(name),{signal:AbortSignal.timeout(12000)}),reader=r.body.pipeThrough(new DecompressionStream('gzip')).getReader(),parts=[];let n=0;
  try{for(;;){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>65536)throw Error('容量超過');parts.push(x.value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  const bytes=new Uint8Array(n);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.byteLength}
  const data=JSON.parse(new TextDecoder().decode(bytes));return {data,hash:await v30hash(bytes)};
 }
 se('Read').onclick=async()=>{
  if(busyServer||!canSync()||cloudBusy||v29busy){se('Status').textContent='ログイン・他のクラウド処理終了後に実行してください。';return}
  busyServer=true;cloudBusy=true;stop=false;se('Read').disabled=true;se('Stop').disabled=false;const session=v29session;
  try{
   const today=jst(),days=Array.from({length:Number(se('Days').value)},(_,i)=>v7date(today,-i)),names=new Set(),rows=[],coverage=new Map();let errors=0,coverageErrors=0,capped=false;
   for(let offset=0;offset<10000;offset+=100){
    if(stop||session!==v29session)throw Error('停止またはログイン変更');
    const r=await v29request('/storage/v1/object/list/'+v29bucket,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',search:'research-omura-pair-server-v1-',limit:100,offset,sortBy:{column:'name',order:'asc'}}),signal:AbortSignal.timeout(12000)}),a=await r.json();if(!Array.isArray(a))throw Error('一覧形式不一致');
    for(const f of a){const m=pattern.exec(f.name);if(m&&days.includes(m[2]))names.add(f.name)}if(a.length<100)break;if(offset===9900)capped=true;
   }
   const files=[...names].filter(n=>!pattern.exec(n)[4]).sort().reverse();let done=0;
   for(const name of files){
    if(stop||session!==v29session)throw Error('停止またはログイン変更');
    try{const m=pattern.exec(name),{data:x,hash}=await read(name,session);if(!omuraServerPairValid(x)||x.protocol!==m[1]||x.day!==m[2]||x.race!==Number(m[3]))throw Error('予測形式不一致');
     const resultName=name.replace('.json.gz','-result.json.gz');let o=null;
     if(names.has(resultName)){try{const z=(await read(resultName,session)).data;if(!omuraServerResultValid(x,z,hash))throw Error('結果形式不一致');o=z}catch(err){errors++}}
     rows.push({x,o});
    }catch(err){errors++}
    se('Status').textContent='サーバー記録照合 '+(++done)+'/'+files.length;
   }
   for(const d of days){if(stop||session!==v29session)throw Error('停止またはログイン変更');
    try{const rs=v7list(await window.get(d));if(!rs.length||!rs.every(r=>r.date===d))throw Error('日別配信不明');const a=rs.filter(r=>Number(r.stadium_number)===24).map(r=>Number(r.race_number));if(a.some(n=>!Number.isInteger(n)||n<1||n>12)||new Set(a).size!==a.length)throw Error('開催数不一致');coverage.set(d,new Set(a))}catch(err){coverageErrors++}
   }
   if(stop||session!==v29session)throw Error('停止またはログイン変更');
   audit={days,rows,coverage};const sel=se('Protocol');sel.replaceChildren();for(const p of [...new Set(rows.map(z=>z.x.protocol))].sort()){const opt=document.createElement('option');opt.value=p;opt.textContent=p.slice(0,12)+'…';sel.append(opt)}show();
   se('Status').textContent='集計完了：予測 '+rows.length+'／読込・照合失敗 '+errors+'／開催数未確認 '+coverageErrors+'日'+(capped?'／一覧上限1万件（部分集計）':'')+'。'+(!rows.length?'対象期間の有効な保存記録はありません。':'');
  }catch(err){se('Status').textContent='集計未完了：'+err.message+'（前回集計を保持）'}finally{busyServer=false;cloudBusy=false;se('Read').disabled=false;se('Stop').disabled=true}
 };
 se('Stop').onclick=()=>{stop=true};se('Protocol').onchange=show;se('Status').textContent='保存・設定からログイン後にサーバー研究を集計できます。';
}

// Read-only race view. Match venue, registration, motor, and observed time.
function raceRows(r, now=Date.now()){
 if(!r||Number(r.stadium_number)!==24||!day(r.date))return [];
 const close=Date.parse(r.closed_at||''),cutoff=Math.min(now,Number.isFinite(close)?close:now);
 return Object.entries(r.racers||{}).filter(([lane,a])=>/^[1-6]$/.test(lane)&&/^\d{4}$/.test(String(a?.number))&&Number(a.motor_number)>0).map(([lane,a])=>{
 const history=rows.filter(x=>x.player===String(a.number)&&x.motor===Number(a.motor_number)&&x.date<=r.date&&Date.parse(x.observed)<=cutoff).sort((a,b)=>b.date.localeCompare(a.date)||b.observed.localeCompare(a.observed));
 const latest=history[0]||null;
 const motor=latest?.cycle?rows.filter(x=>x.motor===latest.motor&&x.cycle===latest.cycle&&x.date<=r.date&&Date.parse(x.observed)<=cutoff).sort((a,b)=>b.date.localeCompare(a.date)||b.observed.localeCompare(a.observed)):history;
 return {lane,name:a.name||String(a.number),id:String(a.number),motor:Number(a.motor_number),latest,history,motorHistory:motor};
 });
}
const boats=document.getElementById('boats'),panel=document.createElement('details');
panel.className='sol-fold';panel.id='omhRacePanel';panel.hidden=true;
const title=document.createElement('summary');title.textContent='大村・選手コメント／モーター評価';
const body=document.createElement('div');panel.append(title,body);
const table=boats?.closest('table');if(table){const wrap=table.closest('.tablewrap')||table;wrap.after(panel)}
function openArchive(q){e('Query').value=q;section.open=true;render();section.scrollIntoView({block:'start'});}
function paintRace(){
 if(!boats||!panel.isConnected)return;
 const data=demo?[]:raceRows(current);panel.hidden=!data.length;body.replaceChildren();if(!data.length)return;
 const note=document.createElement('p');note.className='muted';note.textContent='端末保存済みの観測情報。予想には反映しません。使用期不明のモーター履歴は同一選手・番号の参考記録のみ。';body.append(note);
 for(const x of data){
 const d=document.createElement('details'),h=document.createElement('summary'),p=document.createElement('p'),b=document.createElement('button'),m=document.createElement('p');
 h.textContent=x.lane+'号艇 '+x.name+'｜'+x.motor+'号機｜'+(x.latest?x.latest.score+'/7点':'未取得');
 p.textContent=x.latest?x.latest.date+'：'+x.latest.comment:'締切以前に保存された一致記録がありません。';
 m.className='muted';m.textContent=x.latest?'取得 '+new Date(x.latest.observed).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+'／使用期 '+(x.latest.cycle||'不明'):'';
 b.type='button';b.textContent='選手コメント履歴';b.onclick=()=>{window.solOpenPlayerCard?.(x.id,b);openArchive(x.id)};
 const motor=document.createElement('button');motor.type='button';motor.textContent='モーター番号別履歴';motor.onclick=()=>{window.solOpenPlayerCard?.(x.id,motor);openArchive(x.motor+'号機')};
 d.append(h,p,m,b,motor);
 if(x.motorHistory.length){const list=document.createElement('p');list.className='muted';list.textContent='評価記録：'+x.motorHistory.slice(0,8).map(z=>z.date+' '+z.score+'/7').join(' ／ ');d.append(list)}
 body.append(d);
 }
}
const orig=window.solOpenPlayerCard;
if(typeof orig==='function')window.solOpenPlayerCard=function(id,source){orig(id,source);if(!demo&&Number(current?.stadium_number)===24){e('Query').value=String(id);section.open=true;render();}};
if(boats)new MutationObserver(paintRace).observe(boats,{childList:true});
document.getElementById('pdbPlayer').addEventListener('change',()=>{const id=document.getElementById('pdbPlayer').value;if(id){e('Query').value=id;render()}});

render();if(bad)e('Status').textContent='既存履歴の読み取り失敗：'+bad;
paintRace();
if(e('SyncAuto').checked){if(canSync())syncServer(true);else e('SyncStatus').textContent='保存・設定からログインすると自動取り込みを開始します。'}
if(e('Auto').checked&&!document.hidden)getComments(true);
else if(e('CloudAuto').checked&&!document.hidden)cloud(true);
})();
