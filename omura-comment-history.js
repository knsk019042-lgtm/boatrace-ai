/* Independent Omura archive; never changes the prediction model. */
(()=>{
'use strict';
const root=document.getElementById('playerDB'), KEY='sol-omura-comment-v1', FORMAT='sol-omura-comment-v1';
if(!root)return;
const section=document.createElement('details');section.className='sol-fold';
section.innerHTML='<summary>大村・節間コメントとモーター履歴</summary><p class="muted">公式掲載日ごとに保存。選手コメント・7段階評価を研究用に記録します。予想には反映しません。モーター交換期の異なる記録を同一機とみなさないでください。</p><div class="flex"><label>掲載日<input id="omhDate" type="date"></label><label>確認済みモーター使用開始日（不明は空欄）<input id="omhCycle" type="date"></label><button id="omhGet" type="button">大村全選手を取得・保存</button><label><input id="omhAuto" type="checkbox">当日自動取得（画面表示中・5分間隔）</label></div><p><a href="https://www.omurakyotei.jp/yosou/comment.php" target="_blank" rel="noopener noreferrer">大村公式ページ</a></p><div class="flex"><label>登録番号・選手名・号機で検索<input id="omhQuery" type="search" placeholder="例：57号機"></label><button id="omhPlayer" type="button">カルテの選手で検索</button><button id="omhClear" type="button">全履歴</button></div><p id="omhStatus" role="status"></p><p id="omhCount" class="muted"></p><div id="omhRows"></div><div class="flex"><button id="omhCloud" type="button">クラウド保存・照合</button><label><input id="omhCloudAuto" type="checkbox">取得後のクラウド自動保存</label><button id="omhList" type="button">復元候補取得</button><select id="omhFiles" aria-label="復元候補"></select><button id="omhRestore" type="button">追加復元</button></div><p id="omhCloudStatus" role="status"></p>';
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
async function get(auto=false){if(busy||auto&&(!e('Auto').checked||document.hidden))return;const date=auto?jst():e('Date').value,cycle=e('Cycle').value||null;if(!day(date)||date>jst()||cycle&&(!day(cycle)||cycle>date)){e('Status').textContent='日付を確認してください';return}busy=true;e('Get').disabled=true;e('Status').textContent='公式情報を照合中';try{const r=await fetch('/api/omura-comment-history?date='+encodeURIComponent(date),{cache:'no-store',signal:AbortSignal.timeout(15000)}),data=await r.json();if(!r.ok)throw Error(data.error||'取得失敗');if(!Array.isArray(data.rows)||!data.rows.length||data.rows.some(x=>x.date!==date))throw Error('掲載日不一致');const n=merge(data.rows.map(x=>({...x,cycle,observed:data.observed})));e('Status').textContent=date+'：'+data.rows.length+'選手を照合／新規 '+n+'件';if(e('CloudAuto').checked)await cloud(true)}catch(err){e('Status').textContent='取得未完了：'+err.message+'（既存履歴保持）'}finally{busy=false;e('Get').disabled=false}}
const prefKey=KEY+'-settings';
function restorePreferences(){try{const p=JSON.parse(localStorage.getItem(prefKey)||'{}');e('Auto').checked=p.auto===true;e('CloudAuto').checked=p.cloud===true}catch(err){e('Status').textContent='自動取得設定の読み込みに失敗しました'}}
function savePreferences(){try{localStorage.setItem(prefKey,JSON.stringify({auto:e('Auto').checked,cloud:e('CloudAuto').checked}))}catch(err){e('Status').textContent='設定を端末に保存できませんでした'}}
restorePreferences();
e('Get').onclick=()=>get();e('Auto').onchange=()=>{savePreferences();if(e('Auto').checked)get(true)};setInterval(()=>get(true),300000);
async function cloud(auto=false){if(cloudBusy||v29busy||!v29session||bad||!rows.length){if(!auto||!v29session)e('CloudStatus').textContent='保存・設定からログインし、端末履歴と処理状況を確認してください';return}const snapshot=JSON.stringify(rows);if(auto&&snapshot===lastCloud)return;cloudBusy=true;try{const z=await v30put('omura-comments-v1',{format:FORMAT,rows:JSON.parse(snapshot)});lastCloud=snapshot;e('CloudStatus').textContent='クラウド保存・照合完了 '+JSON.parse(snapshot).length+'件'+(z.skipped?'（同一内容）':'')}catch(err){e('CloudStatus').textContent='クラウド保存未完了：'+err.message}finally{cloudBusy=false}}
e('Cloud').onclick=()=>cloud();e('CloudAuto').onchange=()=>{savePreferences();if(e('CloudAuto').checked)cloud(true)};setInterval(()=>{if(e('CloudAuto').checked&&!document.hidden)cloud(true)},300000);
const pattern=/^research-v30-omura-comments-v1-([a-f0-9]{64})\.json\.gz$/;
const serverPattern=/^research-omura-server-v1-(\d{4}-\d{2}-\d{2})-([a-f0-9]{64})\.json\.gz$/;
e('List').onclick=async()=>{if(cloudBusy||v29busy||!v29session){e('CloudStatus').textContent='ログイン・処理終了後に実行してください';return}cloudBusy=true;try{const files=[];for(let offset=0;offset<10000;offset+=100){const r=await v29request('/storage/v1/object/list/'+v29bucket,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'',limit:100,offset,sortBy:{column:'name',order:'asc'}})}),a=await r.json();if(!Array.isArray(a))throw Error('一覧形式不一致');files.push(...a.filter(f=>pattern.test(f.name)||serverPattern.test(f.name)));if(a.length<100)break}const sel=e('Files');sel.replaceChildren();files.sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));for(const f of files){const o=document.createElement('option');o.value=f.name;o.textContent=(serverPattern.test(f.name)?'サーバー '+serverPattern.exec(f.name)[1]:'端末バックアップ')+' '+(f.created_at||'日時不明')+' '+f.name.slice(-20);sel.append(o)}e('CloudStatus').textContent='復元候補 '+files.length+'件（最大1万ファイルを確認）'}catch(err){e('CloudStatus').textContent='取得未完了：'+err.message}finally{cloudBusy=false}};
e('Restore').onclick=async()=>{const name=e('Files').value,m=pattern.exec(name),sm=serverPattern.exec(name);if((!m&&!sm)||cloudBusy||v29busy||!v29session)return;cloudBusy=true;try{const r=await v29request('/storage/v1/object/authenticated/'+v29bucket+'/'+encodeURIComponent(name));const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();if(m&&await v30hash(bytes)!==m[1])throw Error('ハッシュ不一致');const x=JSON.parse(new TextDecoder().decode(bytes));if(x.format!==FORMAT||!Array.isArray(x.rows)||!x.rows.every(valid))throw Error('形式不一致');if(sm){if(!x.rows.length||x.rows.length>100||x.rows.some(z=>z.date!==sm[1]||z.cycle!==null||new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(z.observed))!==z.date))throw Error('サーバー記録の日付不一致');const raw=x.rows.map(({cycle,observed,...z})=>z);if(await v30hash(new TextEncoder().encode(JSON.stringify(raw)))!==sm[2])throw Error('サーバー記録のハッシュ不一致')}const n=merge(x.rows);e('CloudStatus').textContent='追加復元 '+n+'件（既存履歴保持）'}catch(err){e('CloudStatus').textContent='復元未完了：'+err.message}finally{cloudBusy=false}};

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
if(e('Auto').checked&&!document.hidden)get(true);
else if(e('CloudAuto').checked&&!document.hidden)cloud(true);
})();
