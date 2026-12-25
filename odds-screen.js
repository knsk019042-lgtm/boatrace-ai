'use strict';
// Local digit reader for the two horizontal halves of the mobile trifecta table.
// All coordinates are CSS-like units on a 576-wide reference image.
(()=>{
const scale=2,lanes=[1,2,3,4,5,6];
const requireOK=(ok,msg)=>{if(!ok)throw Error(msg)};
const canvas=(w,h)=>{
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
};
const context=c=>c.getContext('2d',{willReadFrequently:true});
function groups(n,active){
  const list=[];
  for(let i=0;i<n;i++){
    if(!active(i))continue;
    const last=list.at(-1);
    if(last&&last[1]===i)last[1]++;
    else list.push([i,i+1]);
  }
  return list;
}
function bounds(data,w,left,right){
  let top=data.length/w,bottom=-1;
  for(let i=left;i<right;i++)for(let j=0;j<data.length/w;j++){
    if(data[j*w+i]>.5){top=Math.min(top,j);bottom=Math.max(bottom,j)}
  }
  return {top,bottom,h:bottom-top+1};
}
// Normalize the ink in a glyph to 12x18, retaining its original aspect ratio.
function glyph(data,w,left,right){
  const {top,h}=bounds(data,w,left,right),a=new Float32Array(216);
  const span=right-left;
  for(let y=0;y<18;y++)for(let x=0;x<12;x++){
    let v=0;
    for(const dy of [.25,.75])for(const dx of [.25,.75])
      v+=data[(top+Math.floor((y+dy)*h/18))*w+left+Math.floor((x+dx)*span/12)];
    a[y*12+x]=v/4;
  }
  return {a,ratio:span/h,h};
}
function mask(ctx,x,y,w,h,invert=false,oddsOnly=false){
  const rgba=ctx.getImageData(x,y,w,h).data,ink=new Float32Array(w*h);
  for(let i=0;i<ink.length;i++){
    const t=i*4;
    // Red long-shot odds are dark in the green channel too.
    const r=rgba[t],g=rgba[t+1],b=rgba[t+2];
    if(oddsOnly){
      const dark=Math.max(r,g,b)<170&&Math.max(r,g,b)-Math.min(r,g,b)<45;
      const red=r>g+40&&r>b+35&&g<140&&b<140;
      if(!dark&&!red)continue;
    }
    const v=invert?r:255-g;
    ink[i]=Math.max(0,Math.min(1,(v-60)/130));
  }
  return ink;
}
function spans(data,w){
  const hist=new Int16Array(w);
  for(let i=0;i<data.length;i++)if(data[i]>.5)hist[i%w]++;
  return groups(w,x=>hist[x]>0);
}
let templates;
function library(){
  if(templates)return templates;
  templates=[];
  const ctx=context(canvas(54,58));
  for(const font of ['sans-serif','system-ui','Roboto','Arial','monospace'])
    for(const weight of [400,700])for(const px of [16,17,24,32,36])for(const dx of [0,.5]){
      ctx.font=weight+' '+px+'px '+font;
      for(const digit of '0123456789R'){
        ctx.fillStyle='#fff';ctx.fillRect(0,0,54,58);
        ctx.fillStyle='#000';ctx.fillText(digit,4+dx,44);
        const a=mask(ctx,0,0,54,58),parts=spans(a,54);
        if(parts.length)templates.push({digit,...glyph(a,54,parts[0][0],parts.at(-1)[1])});
      }
    }
  return templates;
}
function classify(g,race){
  const best={};
  for(const t of library()){
    if(!race&&t.digit==='R')continue;
    let loss=20*(g.ratio-t.ratio)**2;
    for(let i=0;i<216;i++)loss+=(g.a[i]-t.a[i])**2;
    best[t.digit]=Math.min(best[t.digit]??Infinity,loss/216);
  }
  const [[digit,a],[,b]]=Object.entries(best).sort((x,y)=>x[1]-y[1]);
  return {digit,uncertain:a>.105||b-a<.012};
}
function read(ctx,x,y,width,height,mode='odds'){
  const w=width*scale,h=height*scale;
  const a=mask(ctx,x*scale,Math.round(y*scale),w,h,mode==='close'||mode==='race',mode==='odds');
  if(mode==='odds'){
    // A full-height stripe is a cell border/background, not a numeral.
    // Remove it before measuring glyph height or recognising decimal points.
    for(let col=0;col<w;col++){
      let n=0;for(let row=0;row<h;row++)if(a[row*w+col]>.5)n++;
      if(n>=h*.86)for(let row=0;row<h;row++)a[row*w+col]=0;
    }
  }
  const parts=spans(a,w),all=bounds(a,w,0,w);
  let text='',uncertain=false;
  if(all.h<12)return {text,uncertain:true};
  for(const [l,r] of parts){
    const b=bounds(a,w,l,r);
    if(b.h<=all.h*.36){
      if(b.bottom>=all.bottom-4&&r-l<=all.h*.4)text+='.';
      else uncertain=true;
      continue;
    }
    if((mode==='time'||mode==='close')&&r-l<all.h*.28&&b.h<all.h*.9){text+=':';continue}
    // If anti-aliasing joins digits, split on the weakest internal column.
    const cuts=[l];
    let start=l;
    while((r-start)>all.h*1.08){
      let cut=start+Math.round(.74*all.h),low=Infinity;
      for(let i=start+Math.floor(.37*all.h);i<Math.min(r-3,start+all.h);i++){
        let cost=Math.abs(i-start-.7*all.h)*.3;
        for(let j=0;j<h;j++)cost+=a[j*w+i];
        if(cost<low){low=cost;cut=i}
      }
      cuts.push(cut);start=cut;uncertain=true;
    }
    cuts.push(r);
    for(let i=1;i<cuts.length;i++){
      const g=glyph(a,w,cuts[i-1],cuts[i]);
      if(g.h<6){uncertain=true;continue}
      const hit=classify(g,mode==='race');
      text+=hit.digit;uncertain||=hit.uncertain;
    }
  }
  return {text,uncertain};
}
function clock(hit){
  const m=hit.text.match(/^(\d{1,2})[:.]?([0-5]\d)$/);
  return m&&+m[1]<24?m[1].padStart(2,'0')+':'+m[2]:'';
}
function locate(ctx){
  const {width:w,height:h}=ctx.canvas,rgba=ctx.getImageData(0,0,w,h).data;
  const pixel=(x,y)=>4*(Math.round(y)*w+Math.round(x));
  const fragments=groups(h,y=>{
    let count=0;
    for(let x=40;x<w-40;x+=14){
      const p=pixel(x,y);
      if(rgba[p+2]-rgba[p]>65&&rgba[p+2]>120&&rgba[p+1]<175)count++;
    }
    return count>52;
  });
  // White lettering and the textured blue background can interrupt a row vote.
  // Join only very short gaps, keeping the original height and color guards.
  const bars=[];
  for(const [start,end] of fragments){
    const last=bars.at(-1);
    if(last&&start-last[1]<=4*scale)last[1]=end;
    else bars.push([start,end]);
  }
  for(const [y,end] of bars){
    if(end-y<38*scale||end-y>68*scale||y<47*scale||y+722*scale>=h)continue;
    // Find the actual racer header below the blue closing-time strip.
    // A changed closing time may insert an extra warning paragraph.
    const sideAt=row=>{
      let red=0,green=0,yellow=0,black=0,n=0;
      for(let i=0;i<155;i+=3){
        const p=pixel((391+i)*scale,row),q=pixel((200+i)*scale,row);
        if(rgba[p]-rgba[p+1]>70)red++;
        if(rgba[p+1]-rgba[p]>40)green++;
        if(rgba[q]>175&&rgba[q+1]>160&&rgba[q+2]<165)yellow++;
        if(rgba[q]<120&&rgba[q+1]<120&&rgba[q+2]<120)black++;
        n++;
      }
      return red>n*.55&&black>n*.55?0:green>n*.55&&yellow>n*.55?1:null;
    };
    let header=null,side=null;
    const from=Math.ceil(end+2*scale),to=Math.min(h,Math.round(y+190*scale));
    for(const candidate of [0,1]){
      const runs=[];
      for(const [l,r] of groups(Math.max(0,to-from),i=>sideAt(from+i)===candidate)){
        const prev=runs.at(-1);
        if(prev&&l-prev[1]<=10*scale)prev[1]=r;
        else runs.push([l,r]);
      }
      const run=runs.find(([l,r])=>r-l>=30*scale&&r-l<=57*scale);
      if(run){header=from+run[0];side=candidate;break}
    }
    if(header===null)continue;
    const tableTop=header/scale+46;
    if((tableTop+20*30.85)*scale>=h)continue;
    // Locate the start of the second header by its background color.
    // The first column may be partly offscreen on mobile, even at the left edge.
    const headerColor=x=>{
      let votes=0,total=0;
      for(let j=5;j<38;j+=2){
        const p=pixel(x*scale,header+j*scale),r=rgba[p],g=rgba[p+1],b=rgba[p+2];
        if(side===0?r<120&&g<120&&b<120:r>175&&g>160&&b<165)votes++;
        total++;
      }
      return votes>=total*.6;
    };
    let boundary=null;
    for(let x=125;x<=205;x++){
      let votes=0;
      for(let k=0;k<10;k++)if(headerColor(x+k))votes++;
      if(votes>=9){boundary=x;break}
    }
    if(boundary===null)continue;
    return {side,top:y/scale,tableTop,offset:boundary-179};
  }
  throw Error('3連単表の位置を特定できません。青い締切欄・艇色の見出し・下端まで入った縦画面を選んでください。');
}
function stripe(ctx,x,y){
  const a=ctx.getImageData(x*scale,Math.round(y*scale),8,10).data;
  const votes=[0,0,0,0,0,0,0];
  for(let i=0;i<a.length;i+=4){
    const r=a[i],g=a[i+1],b=a[i+2];
    const id=Math.max(r,g,b)-Math.min(r,g,b)<40?(g>175?1:2):
      r>g+60?3:b>r+60&&b>g+15?4:r>b+65&&g>b+65?5:g>r+35?6:0;
    votes[id]++;
  }
  return votes.indexOf(Math.max(...votes));
}
// The official table has a persistent thin blue divider at each cell's right
// edge. Detect it across many rows, not from an individual coloured cell.
function oddsCellWidth(ctx,x,tableTop){
  const left=Math.max(0,Math.round((x+60)*scale));
  const right=Math.min(ctx.canvas.width,Math.round((x+108)*scale));
  if(right<=left)return 92;
  const y=Math.round(tableTop*scale),height=Math.round(20*30.85*scale);
  if(y<0||y+height>ctx.canvas.height)return 92;
  const w=right-left,a=ctx.getImageData(left,y,w,height).data;
  const votes=new Int16Array(w);let samples=0;
  for(let j=0;j<20;j++)for(const dy of [-5,0,5]){
    const row=Math.round(((j+.5)*30.85+dy)*scale);
    if(row>=height)continue;
    samples++;
    for(let col=0;col<w;col++){
      const i=(row*w+col)*4,r=a[i],g=a[i+1],b=a[i+2];
      if(b>r+45&&b>g+12&&b>85)votes[col]++;
    }
  }
  const runs=groups(w,k=>votes[k]>=samples*.8);
  for(const [l,r] of runs){
    if(r-l>8*scale)continue;
    const width=Math.floor((left+l)/scale-x)-1;
    if(width>=58&&width<=105)return width;
  }
  return Math.min(92,576-x);
}
function scan(source){
  const height=Math.round(source.height*576*scale/source.width);
  requireOK(source.width>=360&&height<=6200&&height>=1540,'画像サイズが対象外です');
  const c=canvas(576*scale,height),ctx=context(c);
  ctx.drawImage(source,0,0,c.width,height);
  const {side,top,tableTop,offset}=locate(ctx);
  const time=clock(read(ctx,352,top-44,100,23,'time'));
  const close=clock(read(ctx,470,top+8,86,35,'close'));
  // The wide crop includes 10R–12R, but may also include the start of
  // 締切予定時刻. Only accept the leading race token, not the adjacent label.
  const raceText=read(ctx,19,top+7,91,37,'race').text;
  const race=raceText.match(/^(1[012]|[1-9])R/)?.[1]||
    raceText.match(/^(1[012]|[1-9])$/)?.[1]||'';
  const rows=[];
  for(let col=0;col<3;col++){
    const first=side*3+col+1,rest=lanes.filter(i=>i!==first);
    const x=[81,272,462][col]+offset,width=oddsCellWidth(ctx,x,tableTop);
    const matching=rest.filter((lane,j)=>stripe(ctx,[24,190,381][col],tableTop+20+j*123.4)===lane);
    requireOK(matching.length>=4,'艇色と行の位置が合いません。横スクロール位置を端まで戻し、3列ずつ撮影してください。');
    let j=0;
    for(const second of rest)for(const third of rest.filter(i=>i!==second)){
      const y=tableTop+(j++ + .5)*30.85-11;
      const hit=read(ctx,x,y,width,22);
      // Integer long shots in this layout use red ink. Flag a likely lost decimal.
      const colors=ctx.getImageData(x*scale,Math.round(y*scale),width*scale,22*scale).data;
      let red=0;
      for(let i=0;i<colors.length;i+=4)if(colors[i]-colors[i+1]>65)red++;
      if((red>12)!==(+hit.text>=1000))hit.uncertain=true;
      rows.push({key:[first,second,third].join('-'),...hit,x,y,width});
    }
  }
  requireOK(rows.filter(r=>valid(r.text)).length>=30,'読み取れた倍率が少なすぎます。表の横位置・拡大率を確認してください。');
  return {side,top,tableTop,rows,time,close,race,c};
}
const valid=s=>/^(?:[1-9]\d{0,2}\.\d|[1-9]\d{3,4})$/.test(s);
const el=id=>document.getElementById('ocr'+id);
const offline=el('Panel').hasAttribute('data-offline');
const pictures=[],fields=[];
let token=0,target='',active=false;
const status=s=>{el('Status').textContent=s};
function reset(){
  token++;pictures.length=0;fields.length=0;target='';
  el('Review').hidden=true;el('Confirm').checked=false;el('Only').checked=false;
  el('List').replaceChildren();el('Heads').replaceChildren();el('Text').value='';
  el('Files').value='';el('Read').disabled=false;status('');
}
function crop(c,x,y,w,h){
  const out=canvas(w*scale,h*scale);
  context(out).drawImage(c,x*scale,Math.round(y*scale),out.width,out.height,0,0,out.width,out.height);
  return out;
}
function add(parent,tag,text){
  const item=document.createElement(tag);item.textContent=text;parent.append(item);return item;
}
function checkForm(){
  const invalid=fields.filter(f=>!valid(f.input.value));
  const pending=fields.filter(f=>f.flag&&!f.checked.checked);
  const total=sumInverse(fields);
  let reason='';
  const a=pictures[0],b=pictures[1];
  if(!a||!b)return false;
  for(const f of fields){
    const bad=!valid(f.input.value);
    f.input.setAttribute('aria-invalid',String(bad));
    f.line.classList.toggle('ocrAlert',bad||f.flag&&!f.checked.checked);
    f.line.hidden=el('Only').checked&&!bad&&!f.flag;
  }
  if(!a.time.value||!a.close.value||!/^([1-9]|1[0-2])$/.test(a.race.value))reason='左右のレース・更新時刻・締切を確認してください。';
  else if(['time','close','race'].some(k=>a[k].value!==b[k].value))reason='左右のレース・時刻が一致しません。';
  else if(a.time.value>=a.close.value)reason='更新時刻は締切より前にしてください。';
  else if(!offline){
    if(!current||demo||target!==v5key(current)||current.date!==jst()||!v5pre(current)||v15raceState(current))reason='同じ当日レースの締切前だけ反映できます。';
    else if(+a.race.value!==+current.race_number||a.close.value!==current.closed_at.slice(11,16))reason='選択中のレース番号または締切と一致しません。';
    else if(Date.parse(current.date+'T'+a.time.value+':00+09:00')>Date.now())reason='更新時刻が未来になっています。';
  }
  if(!reason&&invalid.length)reason='赤枠の倍率を修正してください。例 11.5、1247';
  if(!reason&&pending.length)reason='要確認の画像と数字を照合してチェックしてください。';
  if(!reason&&!el('Confirm').checked)reason='画像・会場・日付・倍率の確認が必要です。';
  el('Apply').disabled=!!reason||active;
  el('Count').textContent='有効 '+(120-invalid.length)+'/120　要確認 '+pending.length+
    (total&&Math.abs(total-1.34)>.14?'　倍率の逆数合計が通常と異なります。小数点を再確認してください。':'');
  el('Reason').textContent=reason;
  return !reason;
}
function sumInverse(items){
  return items.every(f=>valid(f.input.value))?items.reduce((s,f)=>s+1/Number(f.input.value),0):0;
}
function changed(){
  el('Text').value='';el('Confirm').checked=false;status('');checkForm();
}
function show(){
  el('Target').textContent=offline?'画像のみの確認用。会場と日付は原画で確認してください。':
    current.date+'　'+document.getElementById('venue').selectedOptions[0]?.textContent+' '+current.race_number+'R ／ '+
    lanes.map(i=>current.racers[i]?.name||'—').join('・');
  for(const p of pictures){
    const card=add(el('Heads'),'div',p.side?'4〜6号艇頭':'1〜3号艇頭');
    const head=crop(p.c,12,p.top-66,552,170);head.style.width='100%';card.append(head);
    for(const [key,label] of [['race','R'],['time','更新'],['close','締切']]){
      const l=add(card,'label',label),input=add(l,'input','');
      input.type=key==='race'?'number':'time';input.value=p[key];input.oninput=changed;
      input.setAttribute('aria-label',(p.side?'右':'左')+label);p[key]=input;
    }
    for(const row of p.rows){
      const line=add(el('List'),'div','');line.className='ocrRow';
      add(line,'strong',row.key);
      const img=crop(p.c,row.x,row.y,row.width,22);img.style.width='100%';line.append(img);
      const input=add(line,'input','');input.value=row.text;input.inputMode='decimal';
      input.setAttribute('aria-label',row.key+'の倍率');
      const checked=add(line,'input','');checked.type='checkbox';checked.setAttribute('aria-label',row.key+'照合済み');
      const f={line,input,checked,key:row.key,flag:row.uncertain||!valid(row.text)};
      checked.hidden=!f.flag;checked.onchange=changed;
      input.oninput=()=>{f.flag=true;checked.hidden=false;checked.checked=false;changed()};
      fields.push(f);
    }
  }
  requireOK(fields.length===120&&new Set(fields.map(f=>f.key)).size===120,'組番の欠損または重複');
  el('Review').hidden=false;checkForm();
}
async function load(){
  const files=Array.from(el('Files').files);
  reset();
  const id=token;
  try{
    requireOK(files.length===2,'左右のスクショを2枚まとめて選択してください。');
    if(!offline){
      requireOK(current&&!demo&&v5pre(current)&&current.date===jst()&&!v15raceState(current),'当日の締切前レースを選択してください。');
      target=v5key(current);
    }
    el('Read').disabled=true;
    for(const [i,file] of files.entries()){
      status((i+1)+'枚目を端末内で読取中…');
      requireOK(file.size<=15*1024*1024&&/^image\/(png|jpeg|webp)$/.test(file.type),'15MB以内のPNG、JPEG、WebPを選択してください。');
      const bitmap=await createImageBitmap(file);
      try{
        if(id!==token)return;
        const p=scan(bitmap);
        requireOK(!pictures[p.side],'同じ側の画像が2枚あります。左右を1枚ずつ選択してください。');
        pictures[p.side]=p;
      }finally{bitmap.close()}
    }
    show();status('読み取り候補です。画像と数字を照合してください。');
  }catch(e){if(id===token){reset();status(e.message)}}
  finally{if(id===token)el('Read').disabled=false}
}
async function save(record){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('sol-odds-ocr-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('snapshots',{autoIncrement:true});
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('snapshots',record?'readwrite':'readonly'),s=tx.objectStore('snapshots');
      const req=record?s.add(record):s.getAll();
      tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error);
    });
  }finally{db.close()}
}
async function apply(){
  if(active||!checkForm())return;
  const id=token,text=fields.map(f=>f.key+' '+f.input.value).join('\n');
  el('Text').value=text;
  if(offline){
    el('Text').focus();el('Text').select();el('Text').setSelectionRange(0,text.length);
    try{await navigator.clipboard.writeText(text);status('120通りをコピーしました。')}
    catch{status('下の選択済みテキストをコピーしてください。')}
    return;
  }
  active=true;el('Apply').disabled=true;
  let applied=false;
  try{
    const map=solParseManualOdds(text,'trifecta'),at=Date.now();
    const observed=current.date+'T'+pictures[0].time.value+':00+09:00';
    const r=current;
    requireOK(Object.keys(map).length===120&&at<v5close(r),'締切または倍率を確認してください。');
    const existing=solManualMarket.trifecta;
    requireOK(!existing?.observedMs||existing.observedMs<=Date.parse(observed),'より新しい画像オッズが反映済みです。');
    requireOK(!existing?.observedMs||existing.observedMs!==Date.parse(observed)||fields.some(f=>existing.odds[f.key]!==map[f.key]),'同一時刻・同一倍率が既に反映されています。');
    ++oddsSeq;document.getElementById('getodds').disabled=false;
    odds=map;oddsOrigin='画像読取・利用者確認';oddsTime=observed;
    solManualMarket.trifecta={odds:map,observed,observedMs:Date.parse(observed),enteredAt:new Date(at).toISOString(),source:'ocr'};
    document.getElementById('solOddsType').value='trifecta';
    document.getElementById('oddsmanual').value=text;
    document.getElementById('oddsstatus').textContent='画像読取 120/120 ／ 更新 '+pictures[0].time.value+'（利用者確認）';
    applied=true;solRememberRace();analyze();
    const pred=last;
    requireOK(pred&&pred.odds===map&&pred.combinations?.length===120&&Date.now()<v5close(r),'新しい予想が成立しないため研究保存できません。');
    const snapshot={race:target,observed,enteredAt:at,close:v5close(r),source:'screenshot-user-confirmed',
      observedPrecision:'minute',odds:map,model:pred.model,calculatedAt:pred.calculated_at,
      combinations:pred.combinations.map(({key,p})=>({key,p,ev:p*map[key]}))};
    await save(snapshot);
    if(token===id){reset();status('120通りを反映し、倍率・予想確率・期待倍率を端末に保存しました。')}
  }catch(e){if(token===id)status((applied?'倍率は反映済み。予想保存に失敗しました。':'')+e.message)}
  finally{active=false;if(pictures.length===2)checkForm()}
}
el('Read').onclick=()=>el('Files').click();
el('Files').onchange=load;el('Clear').onclick=reset;el('Only').onchange=checkForm;
el('Confirm').onchange=checkForm;el('Apply').onclick=apply;
el('Export').onclick=async()=>{
  try{
    const rows=await save();
    requireOK(rows.length,'保存済みの画像読取記録はありません。');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(rows)],{type:'application/json'}));
    a.download='SOL_ocr_history.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }catch(e){status(e.message)}
};
window.solOcrReset=reset;
})();
