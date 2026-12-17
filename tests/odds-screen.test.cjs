const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const values=fs.readFileSync(path.join(__dirname,'fixtures','odds-120.txt'),'utf8').trim().split('\n').map(l=>l.split(' '));
async function fixture(page,side,ratio=1,format='image/png',font='Arial',offset=0,splitBar=false,bordered=false,notice=false){
 const url=await page.evaluate(({side,ratio,format,font,values,offset,splitBar,bordered,notice})=>{
   const c=document.createElement('canvas');c.width=576*ratio;c.height=1280*ratio;
   const g=c.getContext('2d');g.scale(ratio,ratio);
   g.fillStyle='white';g.fillRect(0,0,576,1280);
   const y=side?355:375;
   g.fillStyle='#1555a5';g.fillRect(14,y,548,53);
   if(splitBar){g.fillStyle='white';g.fillRect(14,y+18,548,1);}
   g.font='bold 25px Arial';g.fillStyle='white';g.fillText('1R',33,y+34);g.fillText('08:35',482,y+34);
   g.font='16px '+font;g.fillStyle='black';g.fillText('8:12',384,y-27);
   const gap=notice?53:0;
   if(notice){g.fillStyle='#b00';g.font='16px Arial';g.fillText('締切予定時刻が変更されております。',14,y+78);}
   const colors=['#eeeeee','#505050','#ef4040','#418bcd','#f1e857','#58b758'];
   for(let i=0;i<3;i++){
     const x=[-12,179,370][i]+offset,boat=side*3+i;
     g.fillStyle=colors[boat];g.fillRect(x,y+60+gap,191,45);
     g.font='16px '+font;g.textAlign='right';
     for(let j=0;j<20;j++){
       const top=y+106+gap+Math.round(j*30.85);
       g.fillStyle='#ddd';g.fillRect(x,top,190,1);
       g.fillStyle=colors[[0,1,2,3,4,5].filter(k=>k!==boat)[Math.floor(j/4)]];g.fillRect(x,top,86,30);
       const val=values[boat*20+j][1];
       g.fillStyle=+val>=1000?'#bb0000':'#111';g.fillText(val,x+(bordered?156:176),top+21);
       if(bordered){g.fillStyle='#14529b';g.fillRect(x+169,top,1,30);g.fillStyle=colors[[0,1,2,3,4,5].filter(k=>k!==boat)[Math.floor(j/4)]];g.fillRect(x+170,top,20,30);}
     }
   }
   return c.toDataURL(format,.9);
 },{side,ratio,format,font,values,offset,splitBar,bordered,notice});
 return {name:side+'.'+format.split('/')[1],mimeType:format,buffer:Buffer.from(url.split(',')[1],'base64')};
}
test('スクショ2枚の順不同、照合、再計算、別DB保存、締切・重複ガード', {timeout:60000},async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},timezoneId:'Asia/Tokyo'});
  p.on('pageerror',e=>console.log('error',e.message));
  await p.clock.setFixedTime(new Date('2026-12-17T08:15:00+09:00'));
  await p.route('**/*',route=>{
    const f=new URL(route.request().url()).pathname;
    if(f==='/'||f==='/odds-screen.js')return route.fulfill({path:path.join(__dirname,'..',f==='/'?'index.html':'odds-screen.js')});
    return route.fulfill({status:503,body:'{}'});
  });
  await p.goto('http://localhost:42189/');
  await p.evaluate(()=>{
   const r={date:'2026-12-17',stadium_number:14,race_number:1,closed_at:'2026-12-17 08:35:00',racers:{}};
   for(let i=1;i<=6;i++)r.racers[i]={number:4000+i,motor_number:10+i,name:'試験'+i};
   races={14:{races:{1:r}}};demo=false;
   $('venue').replaceChildren(new Option('鳴門','14'));$('race').replaceChildren(new Option('1R','1'));
   $('date').value=r.date;render();
   document.querySelector('[data-sol-target="race"]').click();
   for(const d of document.querySelectorAll('details'))if(d.contains($('ocrFiles')))d.open=true;
  });
  const left=await fixture(p,0),right=await fixture(p,1);
  async function upload(files){
   await p.setInputFiles('#ocrFiles',files);
   await p.waitForFunction(()=>!document.getElementById('ocrRead').disabled);
   return p.textContent('#ocrStatus');
  }
  assert.match(await upload([right,right]),/同じ側/);
  assert.match(await upload([right,left]),/候補/);
  async function inspect(){
   const readings=await p.locator('#ocrList input:not([type=checkbox])').evaluateAll(ns=>ns.map(n=>[n.getAttribute('aria-label').slice(0,5),n.value]));
   const wrong=values.filter(([k,v],i)=>readings[i][0]!==k||readings[i][1]!==v);
   const heads=await p.locator('#ocrHeads input').evaluateAll(ns=>ns.map(n=>n.value));
   console.log('mismatches',wrong.length,wrong.slice(0,7).map(([key,val])=>[key,val,Object.fromEntries(readings)[key]]),heads,await p.textContent('#ocrCount'));
   return {wrong,heads};
  }
  await p.evaluate(()=>render()); // a refresh of the same race keeps pending OCR corrections
  const {wrong,heads}=await inspect();
  assert.equal(wrong.length,0);
  assert.deepEqual(heads,['1','08:12','08:35','1','08:12','08:35']);
  assert.ok(await p.isDisabled('#ocrApply'));
  await p.evaluate(()=>document.querySelectorAll('#ocrList input[type=checkbox]:not([hidden])').forEach(n=>n.click()));
  await p.check('#ocrConfirm');
  assert.ok(await p.isEnabled('#ocrApply'));
  await p.click('#ocrApply');
  await p.waitForFunction(()=>document.getElementById('ocrStatus').textContent.includes('保存しました'),null,{timeout:3000});
  assert.equal(await p.evaluate(()=>Object.keys(odds).length),120);
  assert.equal(await p.evaluate(()=>last.odds['1-2-3']),11.5);
  await p.evaluate(()=>render());
  assert.deepEqual(await p.evaluate(()=>[odds['1-2-3'],last.odds_source,last.odds_time]),[11.5,'画像読取・利用者確認','2026-12-17T08:12:00+09:00']);
  const record=await p.evaluate(async()=>new Promise(resolve=>{
    const req=indexedDB.open('sol-odds-ocr-v1');
    req.onsuccess=()=>{const a=req.result.transaction('snapshots').objectStore('snapshots').getAll();a.onsuccess=()=>resolve(a.result[0])};
  }));
  assert.equal(record.combinations.length,120);
  assert.ok(record.combinations.every(x=>x.ev===x.p*record.odds[x.key]));
  await upload([await fixture(p,0,2,'image/jpeg','system-ui'),await fixture(p,1,2,'image/jpeg','system-ui')]);
  const jpeg=await inspect();assert.deepEqual(jpeg.wrong,[]);assert.deepEqual(jpeg.heads,heads);
  assert.match(await upload([await fixture(p,0,1,'image/png','Arial',-25,true),await fixture(p,1,1,'image/png','Arial',1,true)]),/候補/);
  const shifted=await inspect();assert.deepEqual(shifted.wrong,[]);assert.deepEqual(shifted.heads,heads);
  assert.match(await upload([await fixture(p,0,1,'image/png','Arial',-25,true,true),await fixture(p,1,1,'image/png','Arial',1,true,true)]),/候補/);
  const bordered=await inspect();assert.deepEqual(bordered.wrong,[]);assert.deepEqual(bordered.heads,heads);
  assert.match(await upload([await fixture(p,0,1,'image/png','Arial',-12,true,true,true),await fixture(p,1,1,'image/png','Arial',1,true,true,true)]),/候補/);
  const delayed=await inspect();assert.deepEqual(delayed.wrong,[]);assert.deepEqual(delayed.heads,heads);
  await p.clock.setFixedTime(new Date('2026-12-17T08:35:00+09:00'));
  await p.evaluate(()=>document.getElementById('ocrConfirm').click());
  assert.ok(await p.isDisabled('#ocrApply'));
 }finally{await browser.close()}
});
test('オフライン版は外部通信なしで時刻ずれ・無効値・修正の未照合を防ぐ', {timeout:60000},async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'sol-ocr-'));
 try{
  const out=path.join(tmp,'reader.html');
  require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'../scripts/odds-screen-offline.cjs'),out]);
  const p=await browser.newPage({viewport:{width:360,height:800}});
  const requests=[];
  p.on('request',req=>requests.push(req.url()));
  await p.setContent(fs.readFileSync(out,'utf8'));
  await p.setInputFiles('#ocrFiles',[await fixture(p,0),await fixture(p,1)]);
  await p.waitForFunction(()=>!document.getElementById('ocrRead').disabled);
  assert.match(await p.textContent('#ocrCount'),/120\/120/);
  await p.fill('[aria-label="右更新"]','08:13');
  await p.check('#ocrConfirm');
  assert.ok(await p.isDisabled('#ocrApply'));
  await p.fill('[aria-label="右更新"]','08:12');
  await p.fill('[aria-label="1-2-3の倍率"]','115');
  await p.check('#ocrConfirm');
  assert.ok(await p.isDisabled('#ocrApply'));
  await p.fill('[aria-label="1-2-3の倍率"]','11.5');
  await p.check('#ocrConfirm');
  assert.ok(await p.isDisabled('#ocrApply'));
  await p.evaluate(()=>document.querySelectorAll('#ocrList input[type=checkbox]:not([hidden])').forEach(n=>n.click()));
  await p.check('#ocrConfirm');
  await p.click('#ocrApply');
  assert.equal(await p.inputValue('#ocrText'),values.map(r=>r.join(' ')).join('\n'));
  assert.equal(requests.length,0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }finally{await browser.close()}
});
