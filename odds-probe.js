'use strict';
const key = document.querySelector('#key');
const result = document.querySelector('#result');
const run = document.querySelector('#run');
document.querySelector('#generate').onclick = async () => {
  if (!key.value) {
    key.value = Array.from(crypto.getRandomValues(new Uint8Array(32)),
      n => n.toString(16).padStart(2, '0')).join('');
  }
  try {
    await navigator.clipboard.writeText(key.value);
    result.textContent = 'コピーしました。Vercel の Value 欄に貼り付けてください。';
  } catch {
    result.textContent = 'コピーできませんでした。ブラウザのクリップボードへのアクセスを許可して再度押してください。';
  }
};

async function get(path, headers = {}) {
  const response = await fetch(path, {headers, redirect:'error', cache:'no-store', signal:AbortSignal.timeout(20000)});
  if (response.status === 401) throw Error('認証できません。キーと本番の再デプロイを確認してください。');
  if (!response.ok) throw Error('API エラー HTTP '+response.status);
  return response.json();
}

run.onclick = async () => {
  const secret = key.value.trim();
  if (secret.length < 32) {
    result.textContent = '32文字以上の診断専用キーを入力してください。';
    return;
  }
  run.disabled = true;
  result.textContent = '当日のレースを確認中…';
  try {
    const now = new Date(Date.now()+9*3600000).toISOString();
    const date = now.slice(0,10);
    const data = await get('/api/races?date='+date);
    const races = Object.values(data.programs.stadiums).flatMap(s => Object.values(s.races))
      .filter(r => r.date === date && r.closed_at?.startsWith(date))
      .sort((a,b) => a.closed_at.localeCompare(b.closed_at));
    const race = races.find(r => r.closed_at.replace(' ','T') > now) || races.at(-1);
    if (!race) throw Error('本日のレースが見つかりません。');
    const params = new URLSearchParams({date, venue:race.stadium_number, race:race.race_number, type:'trifecta'});
    const probe = await get('/api/official-odds-probe?'+params, {Authorization:'Bearer '+secret});
    result.textContent = [
      date+'　場番号 '+race.stadium_number+'　'+race.race_number+'R',
      '公式サイト '+(probe.httpStatus ? 'HTTP '+probe.httpStatus : '応答なし'),
      probe.available ? 'オッズ表を検出（'+probe.oddsCells+'セル）' : 'オッズ表を確認できませんでした'
    ].join('\n');
  } catch (error) {
    result.textContent = error.name === 'Error' ? error.message : '通信または応答の確認に失敗しました。';
  } finally {
    run.disabled = false;
  }
};
