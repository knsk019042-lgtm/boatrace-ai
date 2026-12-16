// Self-contained helper for users who cannot deploy the application.
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const page=read('index.html');
const css=page.slice(page.indexOf('#ocrPanel [hidden]'),page.indexOf('</style>',page.indexOf('#ocrPanel [hidden]')));
const start=page.indexOf('<details id="ocrPanel">');
if(start<0||!css.includes('.ocrRow'))throw Error('OCR panel missing');
const panel=page.slice(start,page.indexOf('</details>',start)+10)
 .replace('id="ocrPanel"','id="ocrPanel" open data-offline')
 .replace('120通りを一括反映・端末に予想と保存','確認した120通りをコピー');
const script=read('odds-screen.js');
const html=`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>SOL BOAT AI ｜ オッズ画像読取</title>
<style>
body{max-width:680px;margin:auto;padding:16px;background:#f2f7fc;color:#122b47;font:16px/1.55 system-ui}
h1{font-size:24px}details{background:white}button,input,textarea{font:inherit;border:1px solid #98adc0;border-radius:7px;padding:8px;background:white;color:#123456}
.primary{background:#075caa;color:white;font-weight:700}label{display:block;margin:10px 0}
${css}</style>
<h1>SOL BOAT AI　画像読取</h1>
<p>3連単専用・端末内処理。画像や倍率は保存しません。読取後は同じレースの「オッズを手入力・貼り付け」にコピーし、締切前に反映してください。</p>
<noscript>このプレビューでは実行できません。ファイルを保存し、JavaScriptの使えるブラウザで開いてください。</noscript>
${panel}
<script>${script}</script></html>`;
fs.writeFileSync(process.argv[2],html,{flag:'wx'});
