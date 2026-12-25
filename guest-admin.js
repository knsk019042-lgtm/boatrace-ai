'use strict';
(()=>{
const $=id=>document.getElementById(id);
let cfg=null,session=null,busy=false,ready=false,rows=[],serverNow=0,serverAnchor=0;
const fmt=x=>x?new Date(x).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
const status=s=>$('status').textContent=s;
function state(r,now){return r.revoked_at?'停止済み':r.expires_at&&Date.parse(r.expires_at)<=now?'期限切れ':r.activated_at?'利用中':'未使用'}
const currentTime=()=>serverNow+performance.now()-serverAnchor;
const isLive=()=>session&&performance.now()<session.until;
function buttons(){const n=rows.filter(r=>['利用中','未使用'].includes(state(r,currentTime()))).length;$('signIn').disabled=busy;$('reload').disabled=busy||!ready;$('generate').disabled=busy||!ready||n>=30;for(const b of $('list').querySelectorAll('button'))b.disabled=busy||!ready}
function clearIssued(){$('issued').hidden=true;$('url').value='';$('issuedName').textContent=''}
function reset(){session=null;ready=false;rows=[];serverNow=0;clearIssued();$('list').replaceChildren();$('panel').hidden=true;$('logout').hidden=true;$('login').hidden=false;$('password').value='';$('label').value='';buttons()}
async function config(){if(cfg)return cfg;const r=await fetch('/api/cloud-config',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('クラウド設定を取得できません');const x=await r.json();if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(x.url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(x.key))throw Error('クラウド設定が不正です');return cfg=x}
async function rpc(action,data={}){
 if(!isLive()){reset();throw Error('ログイン期限切れ。再ログインしてください。')}
 const c=await config(),r=await fetch(c.url+'/functions/v1/sol-guest-access',{method:'POST',headers:{apikey:c.key,Authorization:'Bearer '+session.token,'Content-Type':'application/json'},body:JSON.stringify({action,...data}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)}),x=await r.json();
 if(r.status===401||x.status==='forbidden'){reset();throw Error('管理者権限を確認できません')}
 if(!r.ok||x.status!=='ok')throw Error(x.status==='limit'?'招待枠30件が使用中です':x.status==='invalid'?'入力または招待情報が不正です':'招待サービスに接続できません');
 return x;
}
function textNode(tag,s){const el=document.createElement(tag);el.textContent=s;return el}
function render(){const now=currentTime(),live=rows.filter(r=>state(r,now)==='利用中'),pending=rows.filter(r=>state(r,now)==='未使用');$('used').textContent=(live.length+pending.length)+'/30';$('active').textContent=live.length;$('pending').textContent=pending.length;
 $('list').replaceChildren();
 if(!rows.length)$('list').append(textNode('p','まだ招待がありません'));
 for(const r of rows){const s=state(r,now),card=document.createElement('div');card.className='entry';card.append(textNode('b',r.label));const badge=textNode('p',s);badge.className='status';card.append(badge);const dates=textNode('p','発行 '+fmt(r.created_at)+' ／ 開始 '+fmt(r.activated_at)+' ／ 終了 '+fmt(r.expires_at));dates.className='muted';card.append(dates);if(s==='利用中'||s==='未使用'){const b=textNode('button','この招待だけ停止');b.className='stop';b.type='button';b.onclick=()=>{if(confirm(r.label+' の招待を停止しますか？'))run(async()=>{await rpc('revoke',{id:r.id});clearIssued();await refresh();status('招待を停止しました')})};card.append(b)}$('list').append(card)}buttons();
}
async function refresh(){const x=await rpc('list');if(!Array.isArray(x.invites)||!Number.isFinite(Date.parse(x.server_now)))throw Error('招待一覧の形式が不正です');rows=x.invites.filter(r=>typeof r.label==='string'&&typeof r.id==='string');serverNow=Date.parse(x.server_now);serverAnchor=performance.now();ready=true;render()}
async function run(fn){if(busy)return;busy=true;buttons();try{await fn()}catch(e){status(e instanceof Error?e.message:'処理に失敗しました')}finally{busy=false;buttons()}}
$('login').onsubmit=e=>{e.preventDefault();run(async()=>{let pw=$('password').value;try{const c=await config(),r=await fetch(c.url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:c.key,'Content-Type':'application/json'},body:JSON.stringify({email:$('email').value.trim(),password:pw}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});const x=await r.json();if(!r.ok||typeof x.access_token!=='string'||!Number.isFinite(x.expires_in)||x.expires_in<=5)throw Error('ログインできません');session={token:x.access_token,until:performance.now()+(x.expires_in-5)*1000};await refresh();$('login').hidden=true;$('logout').hidden=false;$('panel').hidden=false;status('管理者として接続しました')}catch(e){reset();throw e}finally{pw='';$('password').value=''}})};
$('reload').onclick=()=>run(async()=>{await refresh();status('招待一覧を更新しました')});
$('issue').onsubmit=e=>{e.preventDefault();run(async()=>{const label=$('label').value.trim();if(!label||label.length>40)throw Error('ニックネームを入力してください');if($('issued').hidden===false&&!confirm('現在のURL表示を消して新規発行しますか？'))return;const x=await rpc('issue',{label});if(!/^[a-f0-9]{64}$/.test(x.token||''))throw Error('発行結果を確認できません。招待一覧を更新してください');$('url').value=new URL('/guest.html#invite='+x.token,location.origin).href;$('issuedName').textContent=label+' さんの招待URL';$('issued').hidden=false;$('label').value='';try{await refresh();status('招待URLを発行しました')}catch(e){status('URL発行済み。一覧の更新に失敗しました。'+e.message)}})};
$('copy').onclick=async()=>{if(!isLive()){reset();status('ログイン期限切れ');return}try{await navigator.clipboard.writeText($('url').value);status('招待URLをコピーしました')}catch{$('url').focus();$('url').select();status('選択したURLをコピーしてください')}};
$('clear').onclick=clearIssued;$('logout').onclick=()=>{reset();status('管理画面からログアウトしました')};
window.addEventListener('pagehide',reset);setInterval(()=>{if(session&&!isLive()){reset();status('ログイン期限切れ。再ログインしてください。')}else if(ready&&!busy)render()},60000);
})();
