const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
function checkDocument(source){
  assert.equal((source.match(/<!doctype\b/gi)||[]).length,1,'single doctype');
  for(const tag of ['html','head','body']){
    assert.equal((source.match(new RegExp('<'+tag+'\\b','gi'))||[]).length,1,'single opening '+tag);
    assert.equal((source.match(new RegExp('</'+tag+'\\s*>','gi'))||[]).length,1,'single closing '+tag);
  }
  assert.match(source,/<\/body>\s*<\/html>\s*$/i,'no content after document end');
  const scripts=[...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  assert.ok(scripts.length>0,'at least one script');
  assert.equal(scripts.length,(source.match(/<script\b/gi)||[]).length,'script opening count');
  assert.equal(scripts.length,(source.match(/<\/script\s*>/gi)||[]).length,'script closing count');
  for(const [i,s] of scripts.entries()){
    if(s[1].trim()==='src="/odds-screen.js"'){
      assert.equal(i,scripts.length-2);
      assert.equal(s[2].trim(),'');
      new vm.Script(fs.readFileSync(path.join(__dirname,'..','odds-screen.js'),'utf8'));
      continue;
    }
    if(s[1].trim()==='src="/omura-comment-history.js"'){
      assert.equal(s[2].trim(),'','external script must not contain inline code');
      assert.equal(i,scripts.length-1,'archive script must load after application scripts');
      new vm.Script(fs.readFileSync(path.join(__dirname,'..','omura-comment-history.js'),'utf8'),{filename:'omura-comment-history.js'});
      continue;
    }
    assert.equal(s[1].trim(),'','unexpected script attributes: update validator deliberately for external or module scripts');
    new vm.Script(s[2],{filename:'index.html:inline-script-'+(i+1)});
  }
  const markup=source.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,'');
  const ids=[...markup.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
  assert.equal(new Set(ids).size,ids.length,'duplicate element id');
  for(const id of ['solNav','v29login','fullHistCheck','pdbModelCheck','v49refresh','v49day','v49chart','v49venues']){
    assert.ok(ids.includes(id),'missing required control: '+id);
  }
  const nav=markup.match(/<nav id="solNav"[\s\S]*?<\/nav>/);
  assert.ok(nav,'navigation missing');
  for(const target of ['race','analysis','review','history','research','storage','players']){
    assert.equal([...nav[0].matchAll(new RegExp('data-sol-target="'+target+'"','g'))].length,1,'navigation target '+target);
  }
  assert.doesNotMatch(nav[0],/data-sol-target="comments"/,'comments must be secondary navigation');
  for(const id of ['solPredictionOverview','v58comments','solCommentsBack','v58slit','v5purchase','solJumpST','solJumpArchive','solJumpFull','solJumpStorage']){
    assert.ok(ids.includes(id),'missing navigation control: '+id);
  }
}
test('application HTML structure and inline JavaScript syntax',()=>checkDocument(html));
test('guard rejects duplicated HTML tail like PR 40 corruption',()=>{
  const duplicate=html.replace('</script></body></html>','</script></body></html></script></body></html>');
  assert.notEqual(duplicate,html);
  assert.throws(()=>checkDocument(duplicate),/single closing (?:html|body)/);
});
test('guard rejects broken inline JavaScript',()=>{
  const broken=html.replace('<script>','<script>\nconst = ;\n');
  assert.notEqual(broken,html);
  assert.throws(()=>checkDocument(broken),SyntaxError);
});
test('guard rejects duplicate control ids',()=>{
  const duplicate=html.replace('</body>','<div id="solNav"></div></body>');
  assert.throws(()=>checkDocument(duplicate),/duplicate element id/);
});

test('guard rejects unexpected external script',()=>{
  assert.throws(()=>checkDocument(html.replace('src="/omura-comment-history.js"','src="/unknown.js"')),/unexpected script attributes/);
});

test('research-only slit candidate remains bounded and handles partial or missing data',()=>{
 const source=html.slice(html.indexOf('function v58slitInput('),html.indexOf('function v59slitMarker('));
 const r={date:'2026-12-16',racers:Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{average_start_timing:.15}]))};
 let display=Array.from({length:6},(_,i)=>({lane:i+1,course:i+1,st:i===0?.08:.15,method:'履歴推定',n:10}));
 const sandbox={v58rows:()=>display.map(x=>({...x})).reverse(),num:x=>x==null?null:Number(x),clamp:(x,a,b)=>Math.max(a,Math.min(b,x))};
 vm.createContext(sandbox);vm.runInContext(source,sandbox);
 const call=()=>Array.from(sandbox.v58slitCandidate(r,null,{})),zero=Array(6).fill(0),z=call();
 assert.ok(z[0]>0);assert.ok(z.slice(1).every(x=>x<0));assert.ok(z.every(x=>Math.abs(x)<=.12));assert.ok(Math.abs(z.reduce((a,b)=>a+b,0))<1e-10);
 assert.equal(sandbox.v58slitInput(r,null,{}).mode,'full');
 assert.deepEqual(Array.from(sandbox.v58slitCandidate(r,null,null)),zero);
 display[5].method='公表平均';const p=call();assert.ok(p[0]>0&&p[0]<z[0]);assert.equal(p[5],0);assert.ok(Math.abs(p.reduce((a,b)=>a+b,0))<1e-10);
 assert.equal(sandbox.v58slitInput(r,null,{}).mode,'partial');
 display[0].course=null;assert.deepEqual(call(),zero);assert.equal(sandbox.v58slitInput(r,null,{}).reason,'展示進入未確認');
 display[0].course=1;display[0].st=.15;assert.deepEqual(call(),zero);
 display[1].method=display[2].method=display[3].method='公表平均';assert.deepEqual(call(),zero);
 assert.equal(sandbox.v58slitCheck([],[],null,null).use,false);
});
test('relative ST research is isolated from regular prediction and fixed research',()=>{
 const start=html.indexOf('// Research-only relative ST functions;'),end=html.indexOf('function v59slitMarker(',start);
 const audit=html.indexOf('<script>\n// Read-only retrospective audit'),tail=html.indexOf('<script src="/omura-comment-history.js"></script>',audit);
 assert.ok(start>=0&&end>start&&audit>end&&tail>audit);
 const trialStart=html.indexOf('function solInsideDraw('),trialEnd=html.indexOf('function v61draw(',trialStart);
 assert.ok(trialStart>end&&trialEnd>trialStart&&trialEnd<audit);
 const ordinary=html.slice(0,start)+html.slice(end,trialStart)+html.slice(trialEnd,audit)+html.slice(tail);
 assert.doesNotMatch(ordinary,/v58slit(?:Input|Candidate|Check|Live|Status)\b|solSlitAudit/);
 assert.match(html,/function slitAuditGroups\(/);
 assert.match(html,/function v9predict\(r,w\)/);
 assert.doesNotMatch(html,/function v58slitLive\(/);
});


test('Omura live comments use verified day, identity, motor and pre-close observation',()=>{
 const start=html.indexOf('function omuraLiveComments('),end=html.indexOf('async function pull(force=false)',start);
 assert.ok(start>=0&&end>start);
 const sandbox={v5close:r=>Date.parse(r.closed_at)};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const r={date:'2026-12-15',closed_at:'2026-12-15T20:00:00+09:00',racers:{1:{motor_number:57}}};
 const row={date:r.date,venue:24,player:'1234',name:'架空 太郎',motor:57,score:7,comment:'架空のコメント'};
 const data={observed:'2026-12-15T19:00:00+09:00',rows:[row]};
 const run=d=>JSON.parse(JSON.stringify(sandbox.omuraLiveComments(d,r,['1234'],['架空太郎'],Date.parse('2026-12-15T19:30:00+09:00'))));
 assert.deepEqual(run(data).comments,[{id:'1234',name:'架空太郎',comment:'架空のコメント'}]);
 for(const bad of [{...row,motor:58},{...row,player:'9999'},{...row,name:'別人'},{...row,comment:'未掲載'}])assert.deepEqual(run({...data,rows:[bad]}).comments,[]);
 assert.equal(run({...data,rows:[{...row,date:'2026-12-14'}]}).dateVerified,false);
 assert.equal(run({...data,observed:'2026-12-15T20:01:00+09:00'}).dateVerified,false);
 assert.deepEqual(run({...data,rows:[row,row]}).comments,[]);
 assert.match(html,/const supported=new Set\(\[6,7,10,13,14,19,20,21,23,24\]\)/);
 assert.match(html,/v===24\?'\/api\/omura-comment-history\?date='/);
});


test('Omura outcome audit excludes late observations, other days, mismatched identity and abnormal results',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..','omura-comment-history.js'),'utf8');
 const start=src.indexOf('function omuraOutcomeRows('),end=src.indexOf('// End pure Omura outcome helpers.',start);
 assert.ok(start>=0&&end>start);
 const vStart=src.indexOf('const day=s=>'),vEnd=src.indexOf('const key=x=>',vStart);
 const sandbox={v5close:r=>Date.parse(r.closed_at+'+09:00'),order:()=>[0,1,2]};
 vm.createContext(sandbox);vm.runInContext(src.slice(vStart,vEnd)+src.slice(start,end),sandbox);
 const date='2026-12-15',now=Date.parse(date+'T21:00:00+09:00'),r={date,stadium_number:24,race_number:11,closed_at:date+'T20:00:00',racers:{},result:{racers:{}},preview:{racers:{}}};
 for(let i=1;i<=6;i++){r.racers[i]={number:String(1230+i),name:'架空'+i,motor_number:i};r.result.racers[i]={place_number:i,course_number:i,start_timing:i===2?null:.15};r.preview.racers[i]={exhibition_time:6.75}}
 const row=(i,extra={})=>({date,venue:24,player:String(1230+i),name:'架空'+i,motor:i,score:4,comment:'架空のコメント',cycle:null,observed:date+'T19:00:00+09:00',...extra});
 const h=[row(1,{score:3}),row(1,{score:5,observed:date+'T19:30:00+09:00'}),row(1,{score:7,observed:date+'T20:00:00+09:00'}),row(2),row(3,{motor:99}),row(4,{name:'別人'}),row(5,{date:'2026-12-14',observed:'2026-12-14T19:00:00+09:00'}),row(6,{observed:date+'T20:01:00+09:00'})];
 const a=sandbox.omuraOutcomeRows(h,[r,r,{...r,race_number:10,stadium_number:23}],now);
 assert.equal(a.stats.races,1);assert.equal(a.stats.eligible,1);assert.equal(a.stats.matched,2);assert.equal(a.stats.missing,4);
 assert.equal(a.lanes[0].score,5);assert.equal(a.lanes[1].st,null);
 const g=sandbox.omuraOutcomeSummary(a.lanes);
 assert.equal(g[4].win,1);assert.equal(g[3].top2,1);assert.equal(g[3].stN,0);
 assert.equal(sandbox.omuraOutcomeSummary(a.lanes,2)[4].n,0);
 const abnormal=sandbox.omuraOutcomeRows(h,[{...r,result:{...r.result,remarks:'返還'}}],now);
 assert.equal(abnormal.stats.excluded,1);assert.equal(abnormal.lanes.length,0);
 assert.equal(sandbox.omuraOutcomeRows(h,[r],Date.parse(date+'T19:59:00+09:00')).stats.unconfirmed,1);
 assert.equal(sandbox.omuraOutcomeRows([row(1),row(1,{score:6})],[r],now).lanes.length,0);
});


test('Omura research fetches race results, not the local comment collector',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..','omura-comment-history.js'),'utf8');
 assert.match(src,/async function getComments\(auto=false\)/);
 assert.doesNotMatch(src,/async function get\(/);
 assert.match(src,/v7list\(await window\.get\(d,null,abort\.signal\)\)/);
 assert.match(src,/e\('Get'\)\.onclick=\(\)=>getComments\(\)/);
 assert.match(src,/failed\.push\(d\+'：'\+String\(err/);
 assert.match(html,/async function get\(d,onProgress=null,signal=null\)/);
});


test('Omura provisional live rating is bounded and excludes stale, manual and mismatched inputs',()=>{
 const start=html.indexOf('function omuraScoreCandidate('),end=html.indexOf('function omuraLiveAdjustment(',start);
 assert.ok(start>=0&&end>start);
 const sandbox={v5close:r=>Date.parse(r.closed_at+'+09:00')};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const date='2026-12-15',now=Date.parse(date+'T19:30:00+09:00'),r={date,stadium_number:24,closed_at:date+'T20:00:00',racers:{1:{number:1234,name:'架空 太郎',motor_number:57}}};
 const row={player:'1234',name:'架空太郎',motor:57,score:7},record={date,observed:date+'T19:20:00+09:00',scores:{1:row}};
 const call=(rr=r,e={},rec=record,t=now)=>sandbox.omuraScoreCandidate(rr,1,e,rec,t);
 assert.equal(call().value,.06);assert.equal(call(r,{}, {...record,scores:{1:{...row,score:1}}}).value,-.06);
 assert.equal(call(r,{}, {...record,scores:{1:{...row,score:4}}}).value,0);
 for(const e of [{commentRating:0},{commentRating:2},{iki:1},{nobi:0},{mawari:-1}])assert.equal(call(r,e),null);
 assert.equal(call({...r,stadium_number:23}),null);
 assert.equal(call(r,{}, {...record,date:'2026-12-14'}),null);
 assert.equal(call(r,{}, {...record,observed:date+'T18:59:00+09:00'}),null);
 assert.equal(call(r,{}, {...record,observed:date+'T19:31:00+09:00'}),null);
 assert.equal(call(r,{}, {...record,scores:{1:{...row,motor:58}}}),null);
 assert.equal(call(r,{},record,Date.parse(date+'T20:00:00+09:00')),null);
 assert.match(html,/if\(manual\)\{let deep=.*?const official=omuraLiveAdjustment\(r,i,e\)/);
 assert.match(html,/function v9predict\(r,w\)\{let adj=v9adjust\(r,null,false\)/);
 assert.match(html,/id="omuraScorePilot"/);
});


test('Omura paired audit freezes valid pre-close observations and scores same-race outcomes',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..','omura-comment-history.js'),'utf8');
 const start=src.indexOf('function omuraPairVector('),end=src.indexOf('// End pure Omura paired audit helpers.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={day:s=>/^\d{4}-\d{2}-\d{2}$/.test(s),v5close:r=>Date.parse(r.closed_at+'+09:00'),v5result:()=>({status:'settled',resultKind:'ordinary',refundNotice:false,win:'1-2-3'}),order:()=>[0,1,2]};
 vm.createContext(sandbox);vm.runInContext(src.slice(start,end),sandbox);
 const date='2026-12-15',close=date+'T20:00:00',time=date+'T19:55:00+09:00',a=Array(6).fill(1/6),scores=Array.from({length:6},(_,i)=>({score:i===0?7:4,value:i===0?.06:0,observed:date+'T19:50:00+09:00'}));
 const w=a.map((p,i)=>p*Math.exp(scores[i].value)),b=w.map(v=>v/w.reduce((s,x)=>s+x,0));
 const x={date,race:12,close,time,model:'trained',ids:['1234','2345','3456','4567','5678','6789'],motors:[1,2,3,4,5,6],scores,a,b,outcome:null};
 assert.equal(sandbox.omuraPairValid(x),true);
 assert.equal(sandbox.omuraPairValid({...x,time:date+'T19:52:00+09:00'}),false);
 assert.equal(sandbox.omuraPairValid({...x,time:date+'T20:00:00+09:00'}),false);
 assert.equal(sandbox.omuraPairValid({...x,b:a}),false);
 assert.equal(sandbox.omuraPairValid({...x,scores:scores.map(s=>({...s,observed:date+'T19:56:00+09:00'}))}),false);
 const r={date,stadium_number:24,race_number:12,closed_at:close,racers:{},result:{racers:{}}};
 for(let i=1;i<=6;i++){r.racers[i]={number:x.ids[i-1],motor_number:i};r.result.racers[i]={place_number:i}}
 const now=Date.parse(date+'T20:30:00+09:00'),o=sandbox.omuraPairOutcome(x,r,now);
 assert.equal(o.winner,1);
 assert.equal(sandbox.omuraPairOutcome(x,{...r,stadium_number:23},now),null);
 assert.equal(sandbox.omuraPairOutcome(x,r,Date.parse(time)),null);
 assert.equal(sandbox.omuraPairOutcome(x,{...r,result:{...r.result,remarks:'欠場'}},now).status,'excluded');
 const g=sandbox.omuraPairStats([{...x,outcome:o},x]);
 assert.equal(g.n,1);assert.equal(g.pending,1);assert.equal(g.better,1);assert.ok(g.b.loss<g.a.loss);assert.ok(g.b.brier<g.a.brier);
 assert.match(src,/if\(rows\.some\(y=>pairKey\(y\)===pairKey\(x\)\)\)return/);
 assert.match(html,/adj\.map\(\(v,i\)=>v-officialCapture\[i\]\.value\)/);
});


test('Manual race inputs restore only explicit same-race same-entrant fields',()=>{
 const start=html.indexOf('function solManualIdentity('),end=html.indexOf('function solManualStore(',start);
 assert.ok(start>=0&&end>start);
 const sandbox={v5key:r=>[r.date,r.stadium_number,r.race_number].join('/')};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const date='2026-12-15',r={date,stadium_number:24,race_number:12,racers:{}};
 for(let i=1;i<=6;i++)r.racers[i]={number:1230+i,motor_number:i};
 const identity=sandbox.solManualIdentity(r),fields={ex1:'6.75',v9deep1:'0',v9rating2:'',v9comment3:'手入力',v14slow:'3',bad:'x'};
 const store={date,races:{[sandbox.v5key(r)]:{identity,fields}}};
 const got=sandbox.solManualMatch(r,store);
 assert.equal(got.ex1,'6.75');assert.equal(got.v9deep1,'0');assert.equal(got.v9rating2,'');assert.equal(got.v9comment3,'手入力');assert.equal(got.v14slow,'3');assert.equal(got.bad,undefined);assert.equal(got.st1,undefined);
 assert.equal(Object.keys(sandbox.solManualMatch({...r,race_number:11},store)).length,0);
 assert.equal(Object.keys(sandbox.solManualMatch({...r,date:'2026-12-16'},store)).length,0);
 assert.equal(Object.keys(sandbox.solManualMatch({...r,racers:{...r.racers,1:{number:1231,motor_number:99}}},store)).length,0);
 assert.equal(sandbox.solManualIdentity({...r,racers:{...r.racers,1:r.racers[2]}}),null);
 assert.match(html,/inp\.value=Object\.hasOwn\(savedInputs,key\+i\)\?savedInputs\[key\+i\]:num\(value\)/);
 assert.match(html,/solManualWrite\(current,inp\.id,inp\.value\)/);
 assert.match(html,/if\(Object\.hasOwn\(solManualFields\(r\),'v9comment'\+i\)/);
 assert.match(html,/if\(solManualDirty\)return solManualMemory/);
 assert.match(html,/solManualIdentities\.get\(k\)!==identity/);
 assert.match(html,/id="solManualReset"/);
});


test('Omura paired cloud restore is additive and preserves conflicting local predictions and outcomes',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..','omura-comment-history.js'),'utf8');
 const start=src.indexOf('function omuraPairVector('),end=src.indexOf('// End pure Omura paired audit helpers.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={day:s=>/^\d{4}-\d{2}-\d{2}$/.test(s),v5close:r=>Date.parse(r.closed_at+'+09:00')};
 vm.createContext(sandbox);vm.runInContext(src.slice(start,end),sandbox);
 const date='2026-12-15',close=date+'T20:00:00',time=date+'T19:55:00+09:00',a=Array(6).fill(1/6),scores=Array.from({length:6},()=>({score:4,value:0,observed:date+'T19:50:00+09:00'}));
 const x={date,race:12,close,time,model:'trained',ids:['1234','2345','3456','4567','5678','6789'],motors:[1,2,3,4,5,6],scores,a,b:a.slice(),outcome:null};
 const o={status:'settled',winner:1,checked:date+'T20:30:00+09:00'};
 assert.equal(sandbox.omuraPairValid(x),true);
 let m=sandbox.omuraPairMerge([x],[x,{...x,race:11}]);assert.equal(m.rows.length,2);assert.equal(m.added,1);assert.equal(m.settled,0);assert.equal(m.conflicts.length,0);
 m=sandbox.omuraPairMerge([x],[{...x,outcome:o}]);assert.equal(m.settled,1);assert.equal(m.rows[0].outcome.winner,1);assert.equal(x.outcome,null);
 m=sandbox.omuraPairMerge([{...x,outcome:o}],[x]);assert.equal(m.rows[0].outcome.winner,1);
 m=sandbox.omuraPairMerge([x],[{...x,time:date+'T19:56:00+09:00',outcome:o}]);assert.equal(m.conflicts.length,1);assert.equal(m.rows[0].time,time);assert.equal(m.rows[0].outcome,null);
 m=sandbox.omuraPairMerge([{...x,outcome:o}],[{...x,outcome:{...o,winner:2}}]);assert.equal(m.conflicts.length,1);assert.equal(m.rows[0].outcome.winner,1);
 assert.throws(()=>sandbox.omuraPairMerge([x],[{...x,a:[1]}]));
 assert.match(src,/await pairCloudRead\(name,session\);pairVerified\.add\(name\)/);
 assert.match(src,/v30hash\(bytes\)!==m\[1\]/);
 assert.match(src,/v30put\('omura-rating-pair-v1',record\)/);
 assert.match(src,/id="omhPairCloudAuto"/);
});


test('inside-course trial accounts for all ranks and remains separate from ordinary forecast',()=>{
 const start=html.indexOf('function v61conditional('),end=html.indexOf('function v61draw(',start);
 assert.ok(start>=0&&end>start);
 const elements=new Map(),make=()=>({textContent:'',children:[],append(x){this.children.push(x)}});
 const sandbox={v5valid:k=>typeof k==='string'&&/^[1-6]-[1-6]-[1-6]$/.test(k)&&new Set(k.split('-')).size===3,
  $:id=>{if(!elements.has(id))elements.set(id,make());return elements.get(id)},document:{createElement:make},
  td:(row,v)=>row.append(v),v5pct:v=>String(v),demo:false,v58slitInput:()=>({mode:null})};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const comb=[];for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++)if(new Set([i,j,k]).size===3)comb.push({key:[i,j,k].join('-'),p:1/120});
 const q={p:Array(6).fill(1/6),comb},a=sandbox.solInsideDistribution(q,3);
 assert.equal(a.lane,3);assert.ok(Math.abs(a.mass.reduce((a,b)=>a+b,0)-1)<1e-10);
 for(let i=0;i<3;i++)assert.ok(Math.abs(a.mass[i]-1/6)<1e-10);
 assert.ok(Math.abs(a.mass[3]-.5)<1e-10);assert.ok(Math.abs(a.conditional[2]-.6)<1e-10);
 assert.equal(sandbox.solInsideDistribution(q,7),null);
 assert.equal(sandbox.solInsideDistribution({...q,comb:comb.slice(1)},3),null);
 const rows=[3,2,1,4,5,6].map((lane,i)=>({lane,course:i+1,st:.15,method:'公表平均',n:0}));
 sandbox.solInsideDraw({},null,[],[],q,rows,null);
 assert.match(elements.get('solInsideStatus').textContent,/展示1コース＝3号艇/);
 assert.match(elements.get('solInsideStatus').textContent,/補正試験なし/);
 assert.equal(elements.get('solInsideRows').children.length,5);
 assert.match(html,/solInsideDraw\(r,e,w,adj,q,rows,model\)/);
 const live=html.slice(html.indexOf('function analyze()'),html.indexOf('function v9predict('));
 assert.doesNotMatch(live,/solInsideDistribution|v58slitCandidate/);
});


test('inside loss descriptive audit partitions slit formations and winner techniques',()=>{
 const start=html.indexOf('// Descriptive inside-course study;'),end=html.indexOf('// End inside-loss descriptive helpers.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={num:x=>x==null?null:Number(x),techniques:['逃げ','差し','まくり','まくり差し','抜き','恵まれ']};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const z=sandbox.insideLossMake(),courses=[3,2,1,4,5,6],results=courses.map(course_number=>({course_number}));
 const make=(two,outer)=>courses.map((course,i)=>({lane:i+1,course,method:'履歴推定',n:5,st:(course===2&&two||course===4&&outer)?0.13:0.15}));
 sandbox.insideLossCollect(z,make(false,false),results,[2,3,1,4,5,6],1);
 sandbox.insideLossCollect(z,make(true,false),results,[3,1,2,4,5,6],2);
 sandbox.insideLossCollect(z,make(false,true),results,[2,4,5,1,3,6],3);
 sandbox.insideLossCollect(z,make(true,true),results,[1,2,3,4,5,6],4);
 assert.deepEqual(Array.from(z.groups,g=>g.n),[1,1,1,1]);
 assert.deepEqual(Array.from(z.total.places),[1,1,1,1]);
 assert.equal(z.total.tech[1][0],1);assert.equal(z.total.tech[2][2],1);assert.equal(z.total.tech[3][1],1);
 const invalid=make(false,false);invalid[0].n=4;
 sandbox.insideLossCollect(z,invalid,results,[2,3,1,4,5,6],1);
 sandbox.insideLossCollect(z,make(false,false),[results[2],results[1],results[0],...results.slice(3)],[2,3,1,4,5,6],1);
 sandbox.insideLossCollect(z,make(false,false),results,[1,1,2,3,4,5],1);
 assert.equal(z.excluded.history,1);assert.equal(z.excluded.change,1);assert.equal(z.excluded.result,1);
 sandbox.insideLossCollect(z,make(false,false),results,[1,2,3,4,5,6],1);
 assert.equal(z.total.tech[6][1],1);
 assert.match(sandbox.insideLossReport(z).join('\n'),/イン艇敗戦時の着順/);
 assert.match(html,/insideLossCollect\(insideLoss,display,results,places,tech\)/);
 assert.match(html,/insideText=insideLossReport\(insideLoss\)\.join/);
});

test('inside rank holdout fits only earlier dates and safely backs off sparse strata',()=>{
 const start=html.indexOf('// Inside rank holdout:'),end=html.indexOf('// End inside rank holdout helpers.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={num:x=>x==null?null:Number(x),v7date:(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const z=sandbox.insideRankMake('2026-12-10'),a={lane:3,slit:'0',joint:'0/0/1/0'},b={lane:3,slit:'3',joint:'3/0/1/0'},rare={lane:3,slit:'2',joint:'2/0/1/0'};
 for(let i=0;i<60;i++)sandbox.insideRankStep(z,'2026-12-08',a,1);
 for(let i=0;i<60;i++)sandbox.insideRankStep(z,'2026-12-09',b,4);
 const snapshot=JSON.stringify([z.total,[...z.slit],[...z.joint]]);
 sandbox.insideRankStep(z,'2026-12-10',a,1);
 sandbox.insideRankStep(z,'2026-12-10',b,5);
 assert.equal(z.n,2);assert.equal(z.slitUsed,2);assert.equal(z.jointUsed,2);
 assert.ok(z.scores[1].loss<z.scores[0].loss);
 assert.ok(z.scores[2].loss<z.scores[1].loss);
 const before=z.scores.map(x=>x.loss);
 sandbox.insideRankStep(z,'2026-12-11',rare,2);
 const delta=z.scores.map((x,i)=>x.loss-before[i]);
 assert.ok(delta.every(v=>Math.abs(v-delta[0])<1e-10));
 assert.equal(z.slitUsed,2);assert.equal(z.jointUsed,2);
 assert.equal(JSON.stringify([z.total,[...z.slit],[...z.joint]]),snapshot);
 assert.deepEqual(Array.from(z.actual),[1,1,0,1]);
 assert.throws(()=>sandbox.insideRankStep(z,'2026-12-09',a,1),/時系列/);
 const courses=[3,2,1,4,5,6],rows=courses.map((course,i)=>({lane:i+1,course,method:'履歴推定',n:5,st:course===4?0.13:0.15}));
 const r={preview:{racers:Object.fromEntries(courses.map((_,i)=>[i+1,{exhibition_time:i===2?6.7:6.8+i/100}]))},racers:{3:{motor_top_2_percent:35,rank_number:2}}};
 const f=sandbox.insideRankFeatures(r,rows);
 assert.equal(f.lane,3);assert.equal(f.slit,'2');assert.equal(f.joint,'2/0/1/0');
 assert.equal(sandbox.insideRankFeatures({...r,result:{racers:{3:{place_number:6}}}},rows).joint,f.joint);
 assert.equal(sandbox.insideRankFeatures({racers:{}},rows).joint,null);
 assert.equal(sandbox.insideRankFeatures(r,rows.map((v,i)=>i===0?{...v,n:4}:v)),null);
 assert.match(sandbox.insideRankReport(z,'2026-12-01','2026-12-15').join('\n'),/未学習評価 3R/);
 assert.match(html,/id="solFastInsideHoldout"/);
 assert.match(html,/id="solFastInsideReport"/);
});


test('frozen inside-rank trial reproduces holdout estimates and refuses invalid observations',()=>{
 const start=html.indexOf('// Inside rank holdout:'),end=html.indexOf('function rankTrialDraw()',start);
 assert.ok(start>=0&&end>start);
 const store=new Map(),date=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
 const sandbox={num:x=>x==null?null:Number(x),v7date:date,v5close:r=>typeof r.closed_at==='string'?Date.parse(r.closed_at+'+09:00'):NaN,
 localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},order:r=>r.order,v5result:r=>r.summary};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const a={lane:3,slit:'0',joint:'0/0/1/0'},b={lane:3,slit:'3',joint:'3/0/1/0'};
 const startDay='2025-12-15',cut=date(startDay,243),z=sandbox.insideRankMake(cut);
 for(let i=0;i<60;i++)sandbox.insideRankStep(z,date(cut,-2),a,1);
 for(let i=0;i<60;i++)sandbox.insideRankStep(z,date(cut,-1),b,4);
 const saved='2026-12-15T12:00:00Z',m={version:1,start:startDay,cut,saved,total:Array.from(z.total),slit:Array.from(z.slit),joint:Array.from(z.joint)};
 assert.ok(sandbox.rankModelValid(m));
 assert.equal(sandbox.rankModelValid({...m,total:[61,0,0,60]}),false);
 assert.equal(sandbox.rankModelValid({...m,cut:date(cut,1)}),false);
 const q=sandbox.rankPredict(m,a);assert.equal(q.level,'C');
 sandbox.insideRankStep(z,cut,a,1);
 for(let k=0;k<3;k++){assert.ok(Math.abs(z.scores[k].loss+Math.log(q.p[k][0]))<1e-10);assert.ok(Math.abs(q.p[k].reduce((s,v)=>s+v,0)-1)<1e-10)}
 assert.equal(sandbox.rankPredict(m,{...a,joint:null}).level,'B');
 assert.equal(sandbox.rankPredict(m,{...a,slit:'2',joint:'2/0/1/0'}).level,'A');
 const x={date:'2026-12-16',venue:24,race:12,close:'2026-12-16T20:00:00',time:'2026-12-16T10:55:00Z',modelSaved:saved,lane:3,ids:['1234','2345','3456','4567','5678','6789'],level:q.level,p:q.p,actual:null};
 assert.ok(sandbox.rankTrialValid(x));
 assert.equal(sandbox.rankTrialValid({...x,time:'2026-12-16T11:00:00Z'}),false);
 assert.equal(sandbox.rankTrialValid({...x,time:'2026-12-16T10:52:00Z'}),false);
 assert.equal(sandbox.rankTrialValid({...x,modelSaved:'2026-12-17T00:00:00Z'}),false);
 assert.equal(sandbox.rankTrialValid({...x,ids:Array(6).fill('1234')}),false);
 assert.equal(sandbox.rankTrialValid({...x,p:[[1,0,0,0],q.p[1],q.p[2]]}),false);
 sandbox.rankTrialWrite([x]);assert.equal(sandbox.rankTrialRead().length,1);
 sandbox.rankTrialWrite([x,x]);assert.throws(()=>sandbox.rankTrialRead(),/形式不一致/);
 const places=[1,2,4,3,5,6],r={date:x.date,stadium_number:24,race_number:12,closed_at:x.close,racers:Object.fromEntries(x.ids.map((number,i)=>[i+1,{number}])),result:{racers:Object.fromEntries(places.map((place_number,i)=>[i+1,{place_number,number:x.ids[i]}]))},order:[0,1,3],summary:{resultKind:'ordinary',win:'1-2-4'}};
 const now=Date.parse('2026-12-16T11:30:00Z');
 assert.equal(sandbox.rankTrialOutcome(x,r,now),4);
 assert.equal(sandbox.rankTrialOutcome(x,r,Date.parse(x.time)),null);
 assert.equal(sandbox.rankTrialOutcome(x,{...r,summary:{resultKind:'refund-finished',win:'1-2-4'}},now),null);
 assert.equal(sandbox.rankTrialOutcome(x,{...r,summary:{resultKind:'ordinary',win:'1-3-4'}},now),null);
 assert.equal(sandbox.rankTrialOutcome(x,{...r,racers:{...r.racers,3:{number:'9999'}}},now),null);
 assert.match(html,/初回予測は保存済み・上書きしません/);
 assert.match(html,/id="solInsideCapture"/);
 assert.match(html,/id="solFastFreezeInside"/);
});


test('inside rank cloud merge preserves first observation and refuses conflicting outcomes or models',()=>{
 const start=html.indexOf('const rankCloudLabel='),end=html.indexOf('// End rank cloud merge helpers.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={rankTrialValid:x=>!!x&&typeof x.date==='string'&&Array.isArray(x.p)};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const x={date:'2026-12-16',venue:24,race:1,close:'2026-12-16T10:00:00',time:'2026-12-16T00:55:00Z',modelSaved:'2026-12-15T12:00:00Z',lane:1,ids:['1234','2345','3456','4567','5678','6789'],level:'C',p:Array.from({length:3},()=>[.6,.2,.1,.1]),actual:null};
 let m=sandbox.rankCloudMerge([x],[x,{...x,race:2}]);assert.equal(m.added,1);assert.equal(m.rows.length,2);
 m=sandbox.rankCloudMerge([x],[{...x,actual:3}]);assert.equal(m.settled,1);assert.equal(m.rows[0].actual,3);assert.equal(x.actual,null);
 m=sandbox.rankCloudMerge([{...x,actual:3}],[x]);assert.equal(m.rows[0].actual,3);
 m=sandbox.rankCloudMerge([x],[{...x,time:'2026-12-16T00:56:00Z',actual:3}]);assert.equal(m.conflicts.length,1);assert.equal(m.rows[0].actual,null);
 m=sandbox.rankCloudMerge([{...x,actual:3}],[{...x,actual:4}]);assert.equal(m.conflicts.length,1);assert.equal(m.rows[0].actual,3);
 const a={version:1,saved:'first'},b={version:1,saved:'second'};
 assert.equal(sandbox.rankCloudModelChoice(null,[a,a]).restore,true);
 assert.equal(sandbox.rankCloudModelChoice(null,[a,b]).model,null);
 assert.equal(sandbox.rankCloudModelChoice(a,[b]).model,a);
 assert.equal(sandbox.rankCloudModelChoice(a,[b]).conflict,true);
 assert.match(html,/await rankCloudRead\(name,session\);rankCloudSeen\.add\(name\)/);
 assert.match(html,/await v30hash\(bytes\)!==match\[1\]/);
 assert.match(html,/id="solFastRankCloudAuto"/);
});


test('automatic rank settlement selects only elapsed observations and rotates pending dates',()=>{
 const start=html.indexOf('const rankSettleAttempts='),end=html.indexOf('// End rank auto-settlement helpers.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={v5close:r=>Date.parse(r.closed_at),rankTrialOutcome:(x,r,now)=>r.valid&&now>=Date.parse(x.close)?r.actual:null};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const now=Date.parse('2026-12-16T12:00:00Z'),x={date:'2026-12-16',venue:24,race:1,close:'2026-12-16T11:50:00Z',actual:null,p:[[.6,.2,.1,.1]]};
 const older={...x,date:'2026-12-15',close:'2026-12-15T11:50:00Z'},oldest={...x,date:'2026-12-14',close:'2026-12-14T11:50:00Z'},recent={...x,date:'2026-12-16',race:2,close:'2026-12-16T11:59:00Z'};
 const rows=[x,older,oldest,recent,{...x,date:'2026-12-13',actual:1}];
 assert.deepEqual(Array.from(sandbox.rankSettleDates(rows,now,true,new Map())),['2026-12-14','2026-12-15']);
 assert.deepEqual(Array.from(sandbox.rankSettleDates(rows,now,true,new Map([['2026-12-14',now],['2026-12-15',now]]))),['2026-12-16','2026-12-14']);
 assert.equal(sandbox.rankSettleDates([recent],now,true,new Map()).length,0);
 assert.equal(sandbox.rankSettleDates([recent],now,false,new Map()).length,1);
 const r={date:x.date,stadium_number:24,race_number:1,actual:4,valid:true};
 const result=sandbox.rankSettleUpdates([x],[r],x.date,now);
 assert.equal(result.length,1);assert.equal(result[0].actual,4);assert.equal(x.actual,null);assert.equal(result[0].p,x.p);
 assert.equal(sandbox.rankSettleUpdates([x],[r,r],x.date,now).length,0);
 assert.equal(sandbox.rankSettleUpdates([x],[{...r,valid:false}],x.date,now).length,0);
 assert.equal(sandbox.rankSettleUpdates([{...x,actual:2}],[r],x.date,now).length,0);
 assert.match(html,/rankCloudMerge\(rankTrialRead\(\),updates\)/);
 assert.match(html,/setInterval\(rankSettleTick,30000\)/);
});


test('rank research dashboard counts only settled observations and groups dates',()=>{
 const start=html.indexOf('function rankDashStats(rows)'),end=html.indexOf('// End rank dashboard statistics.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={};vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const p=[[.6,.2,.1,.1],[.5,.2,.2,.1],[.4,.3,.2,.1]],a={date:'2026-12-16',level:'C',actual:2,p},b={...a,date:'2026-12-17',level:'B',actual:null},c={...a,level:'A',actual:5};
 const z=sandbox.rankDashStats([a,b,c]);assert.equal(z.count,3);assert.equal(z.n,2);assert.equal(z.levels.C,1);
 assert.deepEqual(Array.from(z.actual),[0,1,0,1]);assert.ok(Math.abs(z.scores[0].loss+Math.log(.2)+Math.log(.1))<1e-12);
 assert.ok(Math.abs(z.scores[2].mean[1]-.6)<1e-12);assert.equal(sandbox.rankDashStats([b]).n,0);
 const days=sandbox.rankDashDays([b,c,a]);assert.equal(days[0].date,a.date);assert.equal(days[0].n,2);assert.equal(days[1].n,0);
});
test('rank missing-input audit partitions base omissions and allows overlapping joint omissions',()=>{
 const start=html.indexOf('function rankMissingMake()'),end=html.indexOf('// End rank missing audit helpers.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={num:v=>v==null?null:Number(v)};vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const rows=Array.from({length:6},(_,i)=>({lane:i+1,course:i+1,method:'履歴推定',n:5,st:.15})),badST=rows.map((v,i)=>i? v:{...v,n:4}),badCourse=rows.map(v=>({...v,course:null})),both=badST.map(v=>({...v,course:null}));
 const z=sandbox.rankMissingMake();sandbox.rankMissingCollect(z,{},badST,null,{});sandbox.rankMissingCollect(z,{},badCourse,null,{});sandbox.rankMissingCollect(z,{},both,null,null);sandbox.rankMissingCollect(z,{},rows,{lane:1,joint:null},{});sandbox.rankMissingCollect(z,{},rows,{lane:1,joint:'ok'},{});assert.equal(z.total,5);assert.equal(z.eligible,2);assert.equal(z.st,1);assert.equal(z.course,1);assert.equal(z.both,1);assert.equal(z.noProfile,1);assert.equal(z.joint,1);assert.equal(z.ex,1);assert.equal(z.motor,1);assert.equal(z.grade,1);
});


test('ST history coverage uses strictly prior days and expires each fixed window independently',()=>{
 const start=html.indexOf('function rankCoverageMake()'),end=html.indexOf('// End rank history coverage helpers.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={v7date:(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const w=sandbox.rankCoverageMake(),ids=['1','2','3','4','5','6'];
 const old=new Map(ids.map(id=>[id,5])),recent=new Map(ids.slice(0,5).map(id=>[id,5]));
 sandbox.rankCoveragePush(w,'2026-12-01',100,old);
 sandbox.rankCoveragePush(w,'2026-12-08',50,recent);
 sandbox.rankCoveragePush(w,'2026-12-09',50,new Map());
 sandbox.rankCoverageExpire(w,'2026-12-10');
 sandbox.rankCoverageDay(w);
 sandbox.rankCoverageCollect(w,ids,true);
 assert.equal(w[0].full,0);assert.equal(w[0].histogram[5],1);
 assert.equal(w[1].full,1);assert.equal(w[1].courseFull,1);
 sandbox.rankCoveragePush(w,'2026-12-10',50,new Map([['6',5]]));
 sandbox.rankCoverageExpire(w,'2026-12-11');
 sandbox.rankCoverageCollect(w,ids,false);
 assert.equal(w[0].full,1);assert.equal(w[0].courseFull,0);
 assert.equal(w[1].full,2);
 assert.equal(w[1].courseFull,1);
 assert.equal(w[0].total,2);
 assert.match(sandbox.rankCoverageText(w,'2026-12-10','2026-12-12',0),/90日/);
 const empty=sandbox.rankCoverageMake();sandbox.rankCoverageCollect(empty,ids,true);assert.equal(empty[0].unavailable,1);assert.equal(empty[0].full,0);
});


test('ST window audit compares matched samples and preserves prior-only rolling statistics',()=>{
 const start=html.indexOf('function rankSTBand(x)'),end=html.indexOf('// End rank ST error audit helpers.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={v7date:(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10),num:x=>x==null?null:Number(x)};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const ids=['1','2','3','4','5','6'],history=new Map(ids.map((id,i)=>[id,Array.from({length:5},()=>({st:.10+i*.02,f:0,ex:null}))]));
 const daily=sandbox.rankSTDaily(history),z=sandbox.rankSTMake();
 sandbox.rankSTPush(z,'2026-12-01',daily);sandbox.rankSTExpire(z,'2026-12-10');
 assert.equal(z.windows[0].players.size,0);assert.equal(z.windows[1].players.size,6);
 sandbox.rankSTPush(z,'2026-12-09',daily);
 const r={racers:Object.fromEntries(ids.map((number,i)=>[i+1,{number}]))},input=Object.fromEntries(ids.map((_,i)=>[i+1,{flying_count:0,start_timing:null}]));
 const actual=ids.map((_,i)=>.10+i*.02),display=actual.map(st=>({st,method:'履歴推定',n:5})),coverage=z.windows.map(()=>({races:100,days:2}));
 sandbox.rankSTCollect(z,coverage,r,input,display,actual);
 assert.equal(z.common,1);assert.equal(z.parityBad,0);assert.ok(z.windows.every(w=>w.common.abs<1e-12));
 assert.equal(z.windows[0].common.hit,1);assert.equal(z.windows[0].common.pairs,15);
 sandbox.rankSTCollect(z,coverage,r,input,display,[null,...actual.slice(1)]);
 assert.equal(z.normal,1);assert.equal(z.common,1);
 const g={n:0,abs:0,signed:0,sq:0,pairs:0,agreement:0,unique:0,hit:0,ties:0};
 sandbox.rankSTScore(g,Array(6).fill(.15),actual);assert.equal(g.agreement,7.5);assert.equal(g.ties,1);
 sandbox.rankSTExpire(z,'2026-12-17');assert.equal(z.windows[0].players.size,0);
 assert.match(sandbox.rankSTReport(z,'2026-12-10','2026-12-17'),/5方式共通標本/);
});


test('ST stability groups matched absolute errors without selecting individual racers',()=>{
 const start=html.indexOf('function rankSTStabilityMake()'),end=html.indexOf('// End ST stability statistics.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={v7date:(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const z=sandbox.rankSTStabilityMake(),ids=['1','2','3','4','5','6'],a=Array(6).fill(.15);
 const p=[.20,.19,.21,.20,.17].map(v=>Array(6).fill(v));
 sandbox.rankSTStabilityCollect(z,'2026-12-16',ids,p,a);
 sandbox.rankSTStabilityCollect(z,'2026-12-17',ids,p,a);
 assert.equal(z.n,12);assert.equal(z.months.size,1);assert.equal(z.weeks.size,1);assert.equal(z.players.size,6);
 const s=sandbox.rankSTStabilitySummary(z.players,2);
 assert.equal(s[0].lower,6);assert.equal(s[1].higher,6);assert.equal(s[2].equal,6);assert.ok(Math.abs(s[3].median+.03)<1e-10);
 assert.equal(sandbox.rankSTStabilitySummary(z.players,3)[0].median,null);
 sandbox.rankSTStabilityCollect(z,'2026-12-17',['1','1','3','4','5','6'],p,a);assert.equal(z.skipped,1);assert.equal(z.n,12);
});


test('ST history strata count valid observations and pair public averages only on same boats',()=>{
 const start=html.indexOf('function rankSTStrataMake()'),end=html.indexOf('// End ST strata statistics.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={num:x=>x==null?null:Number(x)};vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const z=sandbox.rankSTStrataMake(),g=z.count[0];
 sandbox.rankSTStrataAdd(g,[null,.15,.18,.19,.20],.15,.20);
 sandbox.rankSTStrataAdd(g,[null,.16,.17,.18,.19],.15,null);
 assert.equal(g.n,2);assert.equal(g.metrics[0].n,0);assert.equal(g.metrics[1].n,2);assert.equal(g.metrics[1].paired,1);assert.ok(Math.abs(g.metrics[1].publicAbs-.05)<1e-10);
 const queue=[{date:'2026-12-01',daily:new Map([['1',[]]])},{date:'2026-12-15',daily:new Map([['2',[]]])}];
 assert.equal(sandbox.rankSTStrataAge(queue,'1','2026-12-16'),3);assert.equal(sandbox.rankSTStrataAge(queue,'2','2026-12-16'),0);assert.equal(sandbox.rankSTStrataAge(queue,'3','2026-12-16'),5);
 const a=new Float64Array(27);a[0]=5;a[1]=.75;a[26]=.1125;
 assert.equal(sandbox.rankSTStrataSD(a),0);assert.equal(sandbox.rankSTStrataSD(null),4);
});


test('ST public baseline audit retains matched denominators and fixed fallback ordering',()=>{
 const start=html.indexOf('function rankSTBaselineMake()'),end=html.indexOf('// End ST public baseline statistics.',start);
 assert.ok(start>=0&&end>start);
 const sandbox={rankSTAcc:()=>({n:0,abs:0}),rankSTScore:(g,p,a)=>{g.n++;g.abs+=p.reduce((s,v,i)=>s+Math.abs(v-a[i]),0)}};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 const avg=Array(6).fill(.16),a=Array(6).fill(.15),p=[Array(6).fill(.17),Array(6).fill(.18),Array(6).fill(.19),Array(6).fill(.20),Array(6).fill(.21)];
 p[0][0]=null;p[1][0]=null;
 const v=sandbox.rankSTBaselineVectors(p,avg);
 assert.equal(v[0][0],.16);assert.equal(v[1][0],.16);assert.equal(v[2][0],.19);assert.equal(v[3][1],.17);
 const z=sandbox.rankSTBaselineMake();sandbox.rankSTBaselineCollect(z,p,avg,a,'2026-12-01','2026-12-10');
 assert.equal(z.eligible,1);assert.equal(z.missingShort.n,1);assert.equal(z.period[0].n,1);assert.ok(z.all.stats.every(g=>g.n===1));
 sandbox.rankSTBaselineCollect(z,p,[null,...avg.slice(1)],a,'2026-12-11','2026-12-10');assert.equal(z.excluded,1);assert.equal(z.all.n,1);
});

test('mobile workspace retains original control IDs and retires automatic odds requests',()=>{
 const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'');
 const ids=['solRaceInput','solExtraInput','solOddsWorkspace','solPredictionOverview','solCompactPrediction'];
 const positions=ids.map(id=>markup.indexOf('id="'+id+'"'));
 assert.ok(positions.every((p,i)=>p>=0&&(!i||p>positions[i-1])));
 assert.match(markup,/<details id="ocrPanel" open>/);
 assert.match(markup,/<button id="getodds" type="button" hidden>/);
 const nav=markup.match(/<nav id="solNav"[\s\S]*?<\/nav>/)[0];
 assert.equal([...nav.matchAll(/<button\b[^>]*>/g)].filter(m=>! /\bhidden\b/.test(m[0])).length,5);
 const start=html.indexOf('function solMorningOddsAuto('),end=html.indexOf('function v8payouts(',start);
 assert.ok(start>=0&&end>start);
 assert.doesNotMatch(html.slice(start,end),/fetchOdds\s*\(/);
 const config=JSON.parse(fs.readFileSync(path.join(__dirname,'..','vercel.json'),'utf8'));
 assert.ok(config.crons.every(c=>c.path!=='/api/daily-odds-check'));
});

test('slit diagram is visible in the prediction workspace before picks',()=>{
 const overview=html.match(/<section data-sol-tab="analysis" id="solPredictionOverview">[\s\S]*?<\/section>/)[0];
 assert.match(overview,/<div id="v58slit"><\/div>/);
 assert.match(overview,/<p id="v58summary"/);
 assert.doesNotMatch(overview,/<summary>スタート・スリット・展開の詳細<\/summary>/);
 assert.match(html,/\['solJumpSlit','solPredictionOverview'\]/);
 assert.match(html,/\['solCompactPrediction','solOddsWorkspace','solPredictionOverview'\]\.includes\(s.id\)/);
});

 
test('official exhibition preserves Tokuyama 5R entry order and signed F times',()=>{
 const {extract,parseST}=require('../lib/official-exhibition.cjs');
 // Synthetic HTML reproducing the six values from the supplied 2026-12-17 screenshot.
 const fixture=[[1,'F.05'],[3,'.01'],[4,'F.02'],[6,'F.16'],[2,'.03'],[5,'.08']];
 const markup=rows=>rows.map(([lane,st])=>'<div class="table1_boatImage1"><span class="table1_boatImage1Number">'+lane+'</span><span class="table1_boatImage1Time">'+st+'</span></div>').join('');
 const rows=extract(markup(fixture));
 assert.deepEqual(rows,[[1,1,-.05],[3,2,.01],[4,3,-.02],[6,4,-.16],[2,5,.03],[5,6,.08]].map(([lane,course,st])=>({lane,course,st})));
 assert.equal(parseST('.00'),0);assert.equal(parseST('0.08'),.08);assert.equal(parseST(''),null);
 assert.equal(extract(markup(fixture.slice(0,5))),null);
 assert.equal(extract(markup([...fixture.slice(0,5),[1,'.08']])),null);
 assert.equal(extract(markup([...fixture.slice(0,5),[5,'未発表']])),null);
 const normal=extract(markup([1,2,3,4,5,6].map(i=>[i,'.10'])));
 assert.deepEqual(normal.map(x=>x.lane),[1,2,3,4,5,6]);
 const input=Object.fromEntries(rows.map(x=>[x.lane,{course_number:x.course,start_timing:x.st}]));
 const start=html.indexOf('function v9courses('),end=html.indexOf('function v9courseText(',start);
 const sb={num:x=>x==null?null:Number(x)};vm.createContext(sb);vm.runInContext(html.slice(start,end),sb);
 const entry=sb.v9courses({},input);
 assert.equal(entry.known,6);
 assert.deepEqual(Object.entries(entry.out).sort((a,b)=>a[1]-b[1]).map(x=>Number(x[0])),[1,3,4,6,2,5]);
 assert.match(html,/fetch\('\/api\/races\?mode=official-exhibition&'\+params/);
 const applyStart=html.indexOf('function solExKey(r)'),applyEnd=html.indexOf('function solOfficialExDraw(',applyStart);
 assert.ok(applyStart>0&&applyEnd>applyStart);
 const fields=new Map(),race={preview:{racers:{}}};let recalcs=0;
 const app={solManualFields:()=>({}),$:id=>{if(!fields.has(id))fields.set(id,{value:''});return fields.get(id)},v9render:()=>{},v14draw:()=>{},analyze:()=>{recalcs++}};
 vm.createContext(app);vm.runInContext(html.slice(applyStart,applyEnd),app);
 assert.equal(app.solExApplyOfficial(race,{rows}),true);
 for(const a of rows){
  assert.equal(race.preview.racers[a.lane].course_number,a.course);
  assert.equal(race.preview.racers[a.lane].start_timing,a.st);
  assert.equal(fields.get('course'+a.lane).value,String(a.course));
  assert.equal(fields.get('st'+a.lane).value,String(a.st));
 }
 assert.equal(recalcs,1);
});

test('exhibition marker renders negative ST to the right of zero without changing normal axis',()=>{
 const start=html.indexOf('function v59slitMarker('),end=html.indexOf('function v61conditional(',start);
 const node=()=>({style:{},dataset:{},setAttribute(){},append(){},namespaceURI:'svg'});
 const sb={document:{createElementNS:node}};vm.createContext(sb);vm.runInContext(html.slice(start,end),sb);
 const left=el=>Number(el.style.cssText.match(/left:([^%]+)%/)[1]);
 const zero=left(sb.v59slitMarker(1,0,.3,-.16));
 assert.ok(left(sb.v59slitMarker(6,-.16,.3,-.16))>zero);
 assert.ok(left(sb.v59slitMarker(3,.01,.3,-.16))<zero);
 assert.equal(sb.v59slitMarker(6,-.16,.3),null);
 assert.equal(left(sb.v59slitMarker(1,0,.3)),100);
});

test('alternate exhibition source requires six valid unique courses and labels provenance',()=>{
 const start=html.indexOf('function solExFallback('),end=html.indexOf('async function solOfficialExRefresh(',start);
 const draws=[],sb={num:x=>x==null||x===''?null:Number(x),solOfficialExData:null,solOfficialExDraw:(data,label)=>draws.push({data,label})};
 vm.createContext(sb);vm.runInContext(html.slice(start,end),sb);
 const entries=[[1,1,-.05],[3,2,.01],[4,3,-.02],[6,4,-.16],[2,5,.03],[5,6,0]];
 const race={preview:{racers:Object.fromEntries(entries.map(([lane,course,st])=>[lane,{course_number:course,start_timing:st}]))}};
 const plain=x=>JSON.parse(JSON.stringify(x));
 assert.deepEqual(plain(sb.solExFallback(race)).rows,entries.map(([lane,course,st])=>({lane,course,st})));
 sb.solExUnavailable(race,'HTTP 502');assert.match(draws.at(-1).label,/非公式APIの展示/);
 const bad=structuredClone(race);bad.preview.racers[5].start_timing=null;
 assert.equal(sb.solExFallback(bad),null);sb.solExUnavailable(bad,'HTTP 502');assert.equal(draws.at(-1).data,null);
 bad.preview.racers[5].start_timing=0;bad.preview.racers[5].course_number=1;assert.equal(sb.solExFallback(bad),null);
 sb.solOfficialExData={rows:[]};sb.solExUnavailable(race,'HTTP 502');assert.match(draws.at(-1).label,/前回取得した公式展示/);
});


test('pattern analysis deduplicates permutations and calculates equal-stake returns',()=>{
 const start=html.indexOf('// SOL pattern analysis helpers start'),end=html.indexOf('// SOL pattern analysis helpers end',start);
 assert.ok(start>=0&&end>start);
 const ctx=vm.createContext({});vm.runInContext(html.slice(start,end),ctx);
 const keys=['4-56-1456','5-14-1456','3-14-1456'].map(ctx.solPatternKeys);
 assert.deepEqual(keys.map(x=>x.length),[4,4,6]);assert.equal(new Set(keys.flat()).size,14);
 const comb=ctx.solPatternKeys('123456-123456-123456').map(key=>({key,p:1/120}));
 const odds=Object.fromEntries(keys[0].map(k=>[k,120]));
 const v=ctx.solPatternEstimate(keys[0],comb,odds);
 assert.ok(Math.abs(v.prob-4/120)<1e-9);assert.equal(v.expected,1);
 assert.equal(ctx.solPatternEstimate(keys[0],comb,{}).expected,null);
 assert.equal(ctx.solPatternEstimate(keys[0],comb.slice(1),odds).prob,null);
 const hit={status:'settled',resultKind:'ordinary',win:'4-5-1',amount:800},miss={...hit,win:'1-2-3'};
 const r=ctx.solPatternHistory({'2026-12-01/1/1':hit,'2026-12-01/01/01':hit,'2026-12-02/1/2':miss,'2026-12-03/1/1':hit,'2026-12-02/2/1':hit,'2026-12-02/1/3':{...hit,refundNotice:true}},'2026-12-03',1,keys[0]);
 assert.equal(r.n,2);assert.equal(r.rate,.5);assert.equal(r.roi,1);
 const rows=Array.from({length:6},(_,i)=>({lane:i+1,course:i+1,method:'履歴推定',n:10,st:i===3?.10:.16}));
 assert.ok(ctx.solPatternWarnings(rows).some(x=>x.includes('4号艇捲り警戒：強警報')));
 for(const [gap,level] of [[.05,'強警報'],[.049,'警報'],[.03,'警報'],[.029,'注意'],[.02,'注意'],[.019,'警報なし'],[-.014,'警報なし'],[NaN,'判定保留']])assert.equal(ctx.solPatternWarningLevel(gap),level);
 assert.ok(ctx.solPatternWarnings(rows.map(x=>x.lane===4?{...x,n:4}:x)).some(x=>x.includes('4号艇捲り警戒：履歴不足')));
 assert.ok(ctx.solPatternWarnings(rows.slice(1)).some(x=>x.includes('保留')));
});


test('attack factor statistics separate F status and course technique outcomes',()=>{
 const start=html.indexOf('// Attack factors helpers start'),end=html.indexOf('// Attack factors helpers end',start);
 assert.ok(start>=0&&end>start);
 const ctx=vm.createContext({});vm.runInContext(html.slice(start,end),ctx);
 const make=(tech,winner,f,st)=>({racers:Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{number:100+i,flying_count:i===2?f:0}])),result:{technique_number:tech,racers:Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{number:100+i,course_number:i+1,place_number:i===winner?1:i<winner?i+2:i+1,start_timing:i===2?st:.15}]))}});
 const s=ctx.solAttackStats([make(3,3,0,.10),make(4,4,1,.20),make(null,0,1,.25)],[102,103,104]);
 assert.equal(s[0].n,2);assert.equal(s[0].outerMakuri,1);assert.equal(s[0].outerMakurizashi,1);
 assert.equal(s[0].f0n,1);assert.equal(s[0].f1n,2);assert.ok(Math.abs(s[0].f1sum-.45)<1e-9);
 assert.equal(s[1].makuri,1);assert.equal(s[2].makurizashi,1);
 assert.equal(ctx.solAttackNumber(null),null);
});


test('attack research separates historical predictors, winning techniques and missing observations',()=>{
 const ctx=vm.createContext({});
 for(const [start,end] of [['// SOL pattern analysis helpers start','// SOL pattern analysis helpers end'],['// Attack factors helpers start','// Attack factors helpers end'],['// Attack research helpers start','// Attack research helpers end']]){
  const a=html.indexOf(start),b=html.indexOf(end,a);assert.ok(a>=0&&b>a);vm.runInContext(html.slice(a,b),ctx);
 }
 const make=(day,tech,winner)=>({raw:{date:day,stadium_number:1,race_number:1,racers:Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{number:100+i,flying_count:i===2?1:0,average_start_timing:i===2?.18:.13,motor_top_2_percent:i===3?45:30}])),preview:{wind_direction_number:13,wind_speed:4,racers:Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{course_number:i+1,tilt_adjustment:i===3?.5:0,exhibition_time:i===3?6.65:6.75}]))},result:{technique_number:tech,racers:Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{number:100+i,course_number:i+1,place_number:i===winner?1:i<winner?i+2:i+1,start_timing:.14}]))}}});
 const r=ctx.solAttackResearchRace(make('2026-12-02',3,3),'2026-12-02');
 assert.equal(r.winner,3);assert.equal(r.tech,3);
 const h=new Map(),groups=ctx.solAttackResearchGroups(r,h,'2026-09-03');
 assert.ok(groups.includes('3号艇F保有：あり'));assert.ok(groups.includes('4号艇チルト＋0.5以上：あり'));assert.ok(groups.includes('風向：向かい風'));
 assert.ok(groups.includes('3号艇F時ST遅化0.03秒以上：不明'));
 assert.ok(groups.includes('複合 F・平均ST差・チルト：111'));
 assert.equal(h.size,0);
 ctx.solAttackResearchUpdate(h,r,'2026-09-03');assert.equal(h.size,6);
 assert.equal(ctx.solAttackResearchPrior(h,'103','2026-09-03',4).n,1);
 assert.equal(ctx.solAttackResearchPrior(h,'103','2026-12-03',4).n,0);
 const m=new Map();ctx.solAttackResearchAdd(m,'all',r);
 ctx.solAttackResearchAdd(m,'all',ctx.solAttackResearchRace(make('2026-12-03',null,4),'2026-12-03'));
 assert.equal(m.get('all').n,2);assert.equal(m.get('all').known,1);assert.equal(m.get('all').win4,1);assert.equal(m.get('all').win5,0);
 assert.equal(ctx.solAttackResearchRace(make('2026-12-02',3,3),'2026-12-03'),null);
 assert.match(html,/for\(const r of batch\)solAttackResearchUpdate\(history,r,cut\)/);
});


test('attack research CSV preserves counts, denominators, missing rates and scope',()=>{
 const a=html.indexOf('// Attack research CSV helper start'),b=html.indexOf('// Attack research CSV helper end',a);assert.ok(a>=0&&b>a);
 const ctx=vm.createContext({});vm.runInContext(html.slice(a,b),ctx);
 const meta={start:'2025-12-18',end:'2026-12-17',days:362,span:365,warmDays:90,eligible:3,excluded:1,dup:0};
 const g={n:3,known:2,win4:1,win5:0,patterns:[1,0,0]},missing={n:1,known:0,win4:0,win5:0,patterns:[0,0,0]};
 const csv=ctx.solAttackResearchCsv(meta,new Map([['全対象',g],['条件"不明',missing]]),new Map([['01／全対象',g]]));
 assert.ok(csv.startsWith('\uFEFF'));assert.equal(csv.trimEnd().split('\r\n').length,4);
 assert.ok(csv.includes('"条件""不明"'));assert.ok(csv.includes('"場別","01","全対象"'));
 assert.ok(csv.includes('"3","2","1","50","0","0","1","33.33333333"'));
 assert.ok(csv.includes('"1","0","0","","0",""'));
 assert.match(html,/id="solAttackResearchCSV" disabled/);
 assert.match(html,/solAttackResearchExport=null;\$\('solAttackResearchCSV'\)\.disabled=true/);
});


test('attack holdout uses only training outcomes and preserves missing technique',()=>{
 const a=html.indexOf('// Attack holdout helpers start'),b=html.indexOf('// Attack holdout helpers end',a);
 assert.ok(a>=0&&b>a);
 const ctx=vm.createContext({});vm.runInContext(html.slice(a,b),ctx);
 const make=(date,y)=>({date,venue:1,race:1,conditions:['3号艇F保有：あり'],win:'4-5-1',tech:null,y:[y,null,y,0,0]});
 const rows=[make('2026-09-29',1),make('2026-09-30',0),make('2026-10-01',1)];
 const r=ctx.solAttackValidation(rows,'2026-10-01');
 assert.equal(r.train,2);assert.equal(r.test,1);
 assert.equal(r.predictions[0].ps[0][0],.5);assert.equal(r.predictions[0].ps[0][1],null);
 const changed=ctx.solAttackValidation([...rows.slice(0,2),make('2026-10-01',0)],'2026-10-01');
 assert.equal(JSON.stringify(r.predictions[0].ps),JSON.stringify(changed.predictions[0].ps));
 assert.equal(r.summary.find(s=>s.scope==='全国'&&s.model==='P0'&&s.event==='4捲り勝ち').brier,.25);
 assert.ok(ctx.solAttackValidationCsv(r,false).includes('2026-10-01'));
 assert.equal(ctx.solAttackValidation(rows.slice(0,2),'2026-10-01'),null);
});


test('live exhibition refresh preserves official ST, manual fields and rejects other race identities',()=>{
 const start=html.indexOf("function solExKey(r)"),end=html.indexOf("function solOfficialExDraw(",start);
 assert.ok(start>0&&end>start);
 const rows=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{course_number:i+1,start_timing:.18,exhibition_time:6.8,tilt_adjustment:0}]));
 const r={date:'2026-12-19',key:'24/1',identity:'same',close:100,preview:{racers:{}}};
 const fresh={...r,preview:{racers:rows}};
 const inputs=new Map(),manual={ex1:'6.91'};let recalcs=0;
 const sandbox={current:r,demo:false,jst:()=>r.date,v5pre:()=>true,v5key:x=>x.key,v5close:x=>x.close,solManualIdentity:x=>x.identity,solManualFields:()=>manual,$:id=>{if(!inputs.has(id))inputs.set(id,{value:'',textContent:''});return inputs.get(id)},v9render:()=>{},v14draw:()=>{},analyze:()=>{recalcs++},solExUnavailable:()=>{},solOfficialExKey:'',solOfficialExData:null};
 vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
 sandbox.$('ex1').value='6.91';
 assert.equal(sandbox.solExPublicUpdate([{...fresh,identity:'other'}]),false);
 assert.equal(sandbox.solExPublicUpdate([fresh]),true);
 assert.equal(sandbox.$('ex1').value,'6.91');
 assert.equal(sandbox.$('ex2').value,'6.8');
 assert.equal(sandbox.$('st2').value,'0.18');
 assert.equal(recalcs,1);
 const official={rows:Array.from({length:6},(_,i)=>({lane:i+1,course:i+1,st:.11}))};
 sandbox.solOfficialExKey=sandbox.solExKey(r);sandbox.solOfficialExData=official;
 sandbox.solExApplyOfficial(r,official);
 assert.equal(sandbox.$('st2').value,'0.11');
 sandbox.solExPublicUpdate([fresh]);
 assert.equal(sandbox.$('st2').value,'0.11');
 assert.equal(sandbox.solExPublicUpdate([{...fresh,preview:{racers:{}}}]),false);
 assert.equal(sandbox.$('ex2').value,'6.8');
});

test('warning history separates levels, missing payouts and scope',()=>{
 const ctx=vm.createContext({});
 for(const [a,b] of [['// SOL pattern analysis helpers start','// SOL pattern analysis helpers end'],['// Warning history helpers start','// Warning history helpers end']]){
  const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);vm.runInContext(html.slice(i,j),ctx);
 }
 const rows=Array.from({length:6},(_,i)=>({lane:i+1,course:i+1,method:'履歴推定',n:10,st:i===3?.09:.16}));
 const map=new Map(),r={win:'4-5-1',winner:3,tech:3},pay={status:'settled',resultKind:'ordinary',win:r.win,amount:800};
 ctx.solWarningHistoryAdd(map,'全国',rows,r,pay);
 ctx.solWarningHistoryAdd(map,'全国',rows,{win:'1-2-3',winner:0,tech:1},null);
 const g=map.get('全国|4|強警報');assert.equal(g.n,2);assert.equal(g.hit,1);assert.equal(g.attack,1);assert.equal(g.payN,1);assert.equal(g.stake,400);assert.equal(g.paid,800);
 ctx.solWarningHistoryAdd(map,'24',rows.slice(1),r,pay);assert.equal(map.get('24|4|判定保留').n,1);
 assert.equal(map.get('全国|3|警報なし').n,2);
});


test('warning payout backfill checks date, race, all six entrants, result and duplicate keys',()=>{
 const i=html.indexOf('// Warning history helpers start'),j=html.indexOf('// Warning history helpers end',i);assert.ok(i>=0&&j>i);
 const ctx=vm.createContext({v5result:x=>x.pay});vm.runInContext(html.slice(i,j),ctx);
 const r={date:'2026-12-18',venue:24,race:1,win:'4-5-1',boats:Array.from({length:6},(_,i)=>({id:String(100+i)}))};
 const pay={status:'settled',resultKind:'ordinary',win:r.win,amount:800};
 const raw={date:r.date,stadium_number:24,race_number:1,racers:Object.fromEntries(r.boats.map((b,i)=>[i+1,{number:+b.id}])),pay};
 assert.equal(ctx.solWarningMatchPayout(r,raw),pay);assert.equal(ctx.solWarningPayoutValid(pay,r.win),true);
 assert.equal(ctx.solWarningMatchPayout(r,{...raw,race_number:2}),null);
 assert.equal(ctx.solWarningMatchPayout(r,{...raw,pay:{...pay,win:'1-2-3'}}),null);
 assert.equal(ctx.solWarningMatchPayout(r,{...raw,racers:{...raw.racers,1:{number:999}}}),null);
 assert.equal(ctx.solWarningPayoutValid({...pay,refundNotice:true},r.win),false);
 assert.equal(ctx.solWarningPayoutMap([raw,raw],r.date).size,0);
 assert.equal(ctx.solWarningPayoutMap([raw],r.date).get('24/1'),raw);
 assert.match(html,/id="solWarningHistoryPayout"/);assert.match(html,/id="solWarningHistoryStop" disabled/);
 assert.match(html,/payouts:\{trifecta:r\.result\?\.payouts\?\.trifecta\}/);
});


test('warning diagnostics classifies holds and expires prior history',()=>{
 const i=html.indexOf('// Warning diagnostics helpers start'),j=html.indexOf('// Warning diagnostics helpers end',i);assert.ok(i>=0&&j>i);
 const ctx=vm.createContext({});vm.runInContext(html.slice(i,j),ctx);
 const rows=Array.from({length:6},(_,i)=>({lane:i+1,course:i+1,n:5,method:'履歴推定',st:.15}));
 assert.equal(ctx.solWarningDiagReason(rows,4,true),'判定可能');
 assert.equal(ctx.solWarningDiagReason(rows.slice(1),4,true),'展示進入不完全');
 assert.equal(ctx.solWarningDiagReason(rows,4,false),'共通履歴不足');
 assert.equal(ctx.solWarningDiagReason(rows.map(x=>x.lane===4?{...x,n:4}:x),4,true),'対象艇のST履歴不足');
 assert.equal(ctx.solWarningDiagReason(rows.map(x=>x.lane===3?{...x,n:4}:x),4,true),'内側艇のST履歴不足');
 assert.equal(ctx.solWarningDiagReason(rows.map(x=>[3,4].includes(x.lane)?{...x,n:4}:x),4,true),'両艇のST履歴不足');
 assert.equal(ctx.solWarningDiagReason(rows.map(x=>x.lane===4?{...x,method:'公表平均'}:x),4,true),'履歴推定不可');
 assert.equal(ctx.solWarningDiagReason(rows.map(x=>({...x,course:x.lane===4?5:x.lane===5?4:x.course})),4,true),'比較対象の進入が非隣接');
 const w=ctx.solWarningDiagWindow(14),boats=rows.map(x=>({id:String(x.lane)}));
 ctx.solWarningDiagPush(w,{date:'2026-12-01',races:25,counts:new Map([['3',3],['4',3]])});
 assert.equal(ctx.solWarningDiagCandidate(w,rows,4,boats),false);
 ctx.solWarningDiagPush(w,{date:'2026-12-02',races:25,counts:new Map([['3',2],['4',2]])});
 assert.equal(ctx.solWarningDiagCandidate(w,rows,4,boats),true);
 ctx.solWarningDiagTrim(w,'2026-12-02');
 assert.equal(ctx.solWarningDiagCandidate(w,rows,4,boats),false);
 assert.match(html,/id="solWarningDiagRun"/);
 assert.match(html,/SOL_warning_diagnostics_/);
});


test('warning ST window comparison blends histories, separates missing truth and confusion counts',()=>{
 const ctx=vm.createContext({});
 for(const [a,b] of [['// SOL pattern analysis helpers start','// SOL pattern analysis helpers end'],['// Warning window validation helpers start','// Warning window validation helpers end']]){
  const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);vm.runInContext(html.slice(i,j),ctx);
 }
 const rows=Array.from({length:6},(_,i)=>({lane:i+1,course:i+1,n:5,method:'履歴推定',st:i===3?.10:.15}));
 const long=rows.map(x=>({...x,n:20,st:x.lane===4?.14:x.st}));
 const blend=ctx.solWarningWindowBlend(rows,long);
 assert.ok(Math.abs(ctx.solWarningWindowGap(blend,4)-.03)<1e-9);
 const short=rows.map(x=>x.lane===4?{...x,n:4}:x);
 assert.ok(Math.abs(ctx.solWarningWindowGap(ctx.solWarningWindowBlend(short,long),4)-.01)<1e-9);
 assert.equal(ctx.solWarningWindowGap(short,4),null);
 const boats=rows.map(x=>({st:x.st,entry:x.course,course:x.course}));
 const truth=ctx.solWarningWindowTruth({boats,winner:3,tech:3},4);
 assert.ok(Math.abs(truth.actual-.05)<1e-9);assert.equal(truth.attack,true);
 assert.equal(ctx.solWarningWindowTruth({boats:boats.map((b,i)=>i===3?{...b,entry:5}:b),winner:3,tech:null},4).actual,null);
 const map=new Map();
 ctx.solWarningWindowAdd(map,'x',.04,truth);
 ctx.solWarningWindowAdd(map,'x',null,truth);
 ctx.solWarningWindowAdd(map,'x',.04,{actual:null,attack:null});
 ctx.solWarningWindowAdd(map,'x',.04,{actual:0,attack:false});
 const g=map.get('x');assert.equal(g.total,4);assert.equal(g.valid,3);assert.equal(g.stN,2);assert.equal(g.lead.tp,1);assert.equal(g.lead.fp,1);assert.equal(g.attack.tp,1);assert.equal(g.attack.fp,1);assert.equal(ctx.solWarningWindowValues(g).length,24);
 assert.equal(ctx.solWarningWindowProfile([{races:100,prof:{players:new Map()}}]),null);
 const p=ctx.solWarningWindowProfile([{races:25,prof:{players:new Map([['1',[{c:1,p:1,st:.1}]]])}},{races:25,prof:{players:new Map([['1',[{c:1,p:4,st:.2}]]])}}]);
 assert.equal(p.players.get('1').length,2);assert.equal(p.base[1],.5);
 assert.match(html,/id="solWarningWindowRun"/);assert.match(html,/x\.date<d\)/);assert.match(html,/SOL_warning_st_windows_/);
});

test('E trial uses only prior archive days and compares separately from fixed models',async()=>{
 const days=['2026-10-19','2026-10-20','2026-12-12','2026-12-18','2026-12-19','2026-12-20'];
 const read=[],ctx=vm.createContext({
  jst:()=> '2026-12-19',v7date:(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10),
  v21db:async()=>({}),v23keys:async()=>days,
  v24day:async(db,d)=>{read.push(d);return Array.from({length:25},(_,i)=>({raw:{venue:1,race:i}}))},
  v24valid:()=>true,solAttackResearchRace:row=>row.raw,v7eligible:()=>true,
  v18profiles:batch=>({players:new Map([['1',batch.map(()=>({c:1,p:1,st:.15}))]])}),
  v58rows:(r,p,prof)=>Array.from({length:6},(_,i)=>({lane:i+1,course:i+1,n:prof?.players.get('1').length||0,method:prof?'履歴推定':'未取得',st:i===3?(prof?.players.get('1').length===50?.10:.14):.15})),
  setTimeout
 });
 for(const [a,b] of [['// Warning window validation helpers start','// Warning window validation helpers end'],['// Warning E trial helpers start','// Warning E trial helpers end']]){
  const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);vm.runInContext(html.slice(i,j),ctx);
 }
 const p=await ctx.solWarningEProfiles('2026-12-19');
 assert.deepEqual(read,['2026-10-20','2026-12-12','2026-12-18']);
 assert.equal(p.shortDays,2);assert.equal(p.longDays,3);
 const row=ctx.solWarningECompare({}, {},p).find(x=>x.lane===4);
 assert.ok(Math.abs(row.a-.05)<1e-9);
 assert.ok(row.e<row.a&&row.e>.01);
 assert.match(html,/if\(q&&current&&!demo\)solWarningEPanel\(warn\)/);
});


test('E/F strata compare common pairs and preserve unknown F and truth',()=>{
 const ctx=vm.createContext({});
 for(const [a,b] of [['// SOL pattern analysis helpers start','// SOL pattern analysis helpers end'],['// Warning F strata helpers start','// Warning F strata helpers end']]){
  const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);vm.runInContext(html.slice(i,j),ctx);
 }
 const r={venue:24,boats:[{f:0},{f:0},{f:1},{f:0},{f:2},{f:null}]};
 assert.equal(ctx.solWarningFGroup(r,3),'外側のみFあり');
 assert.equal(ctx.solWarningFGroup(r,4),'内側のみFあり');
 assert.equal(ctx.solWarningFGroup(r,5),'外側のみFあり');
 assert.equal(ctx.solWarningFGroup(r,6),'F情報不明');
 assert.equal(ctx.solWarningFGroup({boats:[{f:0},{f:0},{f:0}]},3),'両艇Fなし');
 assert.equal(ctx.solWarningFGroup({boats:[{f:0},{f:1},{f:2}]},3),'両艇Fあり');
 const map=new Map();
 ctx.solWarningFPair(map,r,4,null,.04,{actual:.03,attack:true});assert.equal(map.size,0);
 ctx.solWarningFPair(map,r,4,.05,.02,{actual:.03,attack:true});
 ctx.solWarningFPair(map,r,4,.05,.02,{actual:null,attack:null});
 const a=map.get('全国|4|内側のみFあり|A:7日|全段階'),e=map.get('全国|4|内側のみFあり|E:7日重視＋60日|全段階');
 assert.equal(a.n,2);assert.equal(e.n,2);assert.equal(a.stN,1);assert.equal(a.attackN,1);assert.equal(a.lead,1);
 assert.ok(Math.abs(e.abs-.01)<1e-9);assert.ok(Math.abs(a.abs-.02)<1e-9);
 assert.equal(map.get('24|4|内側のみFあり|A:7日|強警報').n,2);
 assert.equal(map.get('24|4|内側のみFあり|E:7日重視＋60日|注意').n,2);
 assert.equal(ctx.solWarningFValues(a).length,8);
 assert.match(html,/solWarningFPair\(fMap,r,lane,gaps\[0\],gaps\[4\],truth\)/);
 assert.match(html,/SOL_warning_e_f_strata_/);
});


test('racer F research separates course, F count, period and missing identity',()=>{
 const ctx=vm.createContext({solWarningWindowGood:x=>!!x&&x.n>=5});
 const a=html.indexOf('// Warning racer F helpers start'),b=html.indexOf('// Warning racer F helpers end',a);assert.ok(a>=0&&b>a);vm.runInContext(html.slice(a,b),ctx);
 const map=new Map(),r={boats:[{id:'1001',resultId:1001,course:3,entry:3,st:.15,f:0},{id:'1002',resultId:1002,course:4,entry:4,st:.10,f:2},{id:'1003',course:5,entry:5,st:.2,f:1}]};
 const e=[{lane:1,course:3,n:5,st:.14}];
 for(let i=0;i<10;i++)ctx.solWarningRacerFAdd(map,r,e,false);
 for(let i=0;i<10;i++)ctx.solWarningRacerFAdd(map,{boats:[{...r.boats[0],f:1,st:.19},...r.boats.slice(1)]},e,true);
 assert.equal(map.has('365日|1003|5|1'),false);
 assert.equal(map.get('365日|1002|4|2').n,20);
 assert.equal(map.has('直近60日|1001|3|0'),false);
 const g=map.get('365日|1001|3|1'),base=map.get('365日|1001|3|0'),v=ctx.solWarningRacerFValues(g,base,1);
 assert.equal(g.n,10);assert.equal(g.outerLead,10);assert.ok(Math.abs(v[9]-.04)<1e-9);assert.ok(Math.abs(v[5]+.05)<1e-9);
 assert.equal(ctx.solWarningRacerFValues(g,null,1)[9],null);
 assert.match(html,/id="solWarningRacerFCSV"/);assert.match(html,/SOL_warning_racer_f_st_/);
});

test('racer F residual trial fixes training coefficients before holdout and compares identical observations',()=>{
 const ctx=vm.createContext({solWarningWindowGood:x=>!!x&&x.n>=5});
 const a=html.indexOf('// Racer F trial helpers start'),b=html.indexOf('// Racer F trial helpers end',a);
 assert.ok(a>=0&&b>a);vm.runInContext(html.slice(a,b),ctx);
 const train=new Map([['365日|1001|3|0',{n:20}],['365日|1001|3|1',{n:30,eN:30,eBias:-1.8}],['365日|1001|3|2',{n:19,eN:19,eBias:-1}],['365日|1002|3|1',{n:40,eN:40,eBias:2}]]);
 const fixed=ctx.solRacerFTrialFit(train);
 assert.equal(fixed.size,1);assert.equal(fixed.get('1001|3|1'),.03);
 train.get('365日|1001|3|1').eBias=100;
 assert.equal(fixed.get('1001|3|1'),.03);
 const r={boats:[{id:'1001',resultId:1001,course:3,entry:3,st:.20,f:1},{id:'1002',resultId:1002,course:4,entry:4,st:.18,f:0},{id:'1003',resultId:999,course:5,entry:5,st:.2,f:1}]};
 const e=[{lane:1,course:3,n:10,st:.15},{lane:2,course:4,n:10,st:.16},{lane:3,course:5,n:10,st:.15}];
 const map=new Map();ctx.solRacerFTrialAdd(map,fixed,r,e);
 assert.equal(map.get('全対象').n,2);assert.equal(map.get('全対象').applied,1);
 assert.equal(map.get('F0').applied,0);assert.equal(map.get('F0').eAbs,map.get('F0').tAbs);
 assert.ok(Math.abs(ctx.solRacerFTrialValues(map.get('補正対象のみ'))[4]-.03)<1e-9);
 assert.equal(e[0].st,.15);
 assert.match(html,/if\(racerCorrections===null\)racerCorrections=solRacerFTrialFit\(racerFMap\)/);
 assert.ok(html.indexOf('if(d>=racerCut)solRacerFTrialAdd')<html.indexOf('    solWarningRacerFAdd(racerFMap'));
});

test('pooled racer F research matches courses and shrinks frozen residuals',()=>{
 const ctx=vm.createContext({});
 const a=html.indexOf('// Racer F pooled helpers start'),b=html.indexOf('// Racer F pooled helpers end',a);
 assert.ok(a>=0&&b>a);vm.runInContext(html.slice(a,b),ctx);
 const m=new Map();
 for(const c of [1,2]){
  m.set('365日|1001|'+c+'|0',{n:20,sum:c===1?2:4});
  m.set('365日|1001|'+c+'|1',{n:20,sum:c===1?2.4:4.4,eN:20,eBias:-.8});
  m.set('365日|1002|'+c+'|1',{n:40,sum:8,eN:40,eBias:0});
 }
 m.set('365日|1001|3|1',{n:50,sum:50,eN:50,eBias:50});
 const g=ctx.solRacerFPooledGroups(m).get('365日|1001|1');
 assert.equal(g.courses,2);assert.equal(g.n0,40);assert.equal(g.nf,40);
 assert.ok(Math.abs(ctx.solRacerFPooledValues(g)[3]-.02)<1e-9);
 assert.equal(ctx.solRacerFPooledEligible(g),true);
 const fixed=ctx.solRacerFPooledFit(m),v=fixed.get('1001|1|1');
 assert.ok(v>0&&v<=.03);assert.equal(fixed.has('1001|1|0'),false);
 m.get('365日|1001|1|1').eBias=100;
 assert.equal(fixed.get('1001|1|1'),v);
 assert.match(html,/if\(pooledCorrections===null\)pooledCorrections=solRacerFPooledFit\(racerFMap\)/);
 assert.ok(html.indexOf('if(d>=racerCut)solRacerFTrialAdd(pooledTrialMap')<html.indexOf('    solWarningRacerFAdd(racerFMap'));
 assert.match(html,/id="solRacerFPooledCSV"/);assert.match(html,/SOL_warning_racer_f_pooled_trial_/);
});

test('long ST comparison uses common cohorts, registered identity and actual adjacent courses',()=>{
 const ctx=vm.createContext({solWarningWindowGood:x=>x.method==='履歴推定'&&x.n>=5});
 const i=html.indexOf('// Long ST validation helpers start'),j=html.indexOf('// Long ST validation helpers end',i);
 assert.ok(i>=0&&j>i);vm.runInContext(html.slice(i,j),ctx);
 const m=ctx.solLongSTMetrics();
 assert.equal(m.length,10);
 const boats=Array.from({length:6},(_,i)=>({id:String(i+1),resultId:i+1,course:i+1,entry:i+1,st:.15}));
 const base=boats.map((b,i)=>({lane:i+1,course:b.course,st:.15,n:0,method:'公表平均'}));
 const rows=Array.from({length:10},(_,i)=>base.map(b=>({...b,st:i===7&&b.lane===3?.10:.15,n:i?20:0,method:i?'履歴推定':'公表平均'})));
 ctx.solLongSTAccumulate(m,rows,boats);
 assert.equal(m[0].n,6);assert.equal(m[0].pairs,5);assert.equal(m[0].h,0);assert.equal(m[7].h,6);
 assert.ok(Math.abs(m[7].abs-.05)<1e-9);assert.ok(Math.abs(m[7].pairAbs-.10)<1e-9);
 boats[2].resultId=999;ctx.solLongSTAccumulate(m,rows,boats);
 assert.equal(m[0].n,11);assert.equal(m[0].pairs,8);
 rows[8][0].st=null;ctx.solLongSTAccumulate(m,rows,boats);
 assert.equal(m[0].n,15);assert.equal(m[0].pairs,10);
 assert.match(html,/const start=v7date\(end,-60\),warm=v7date\(start,-365\)/);
 assert.match(html,/id="solLongSTResearch"/);
});

test('personal ST learns individual exhibition baseline and response without forcing one-to-one movement',()=>{
 const ctx=vm.createContext({});
 const i=html.indexOf('// Personal exhibition ST helpers start'),j=html.indexOf('// Personal exhibition ST helpers end',i);
 assert.ok(i>=0&&j>i);vm.runInContext(html.slice(i,j),ctx);
 const make=(mx,my,slope)=>Array.from({length:80},(_,i)=>{const d=(i%5-2)*.04;return {ex:mx+d,st:my+slope*d,f:0}});
 const slow=ctx.solPersonalSTFitGroup(make(.20,.13,0)),fast=ctx.solPersonalSTFitGroup(make(.05,.15,.6));
 assert.ok(Math.abs(slow.mx-.20)<1e-9&&Math.abs(slow.my-.13)<1e-9);
 assert.ok(Math.abs(slow.slope)<1e-9&&fast.slope>.2&&fast.slope<.6);
 const a=ctx.solPersonalSTEstimate({all:slow,groups:[null,null,null]},.18,0);
 const b=ctx.solPersonalSTEstimate({all:fast,groups:[null,null,null]},.18,0);
 assert.ok(Math.abs(a.st-.13)<1e-9&&b.st>a.st);
 assert.equal(ctx.solPersonalSTEstimate({all:slow,groups:[]},null,0),null);
 assert.equal(ctx.solPersonalSTFitGroup(make(.2,.13,0).slice(0,19)),null);
 assert.equal(ctx.solPersonalSTF(3),2);
 assert.match(html,/solPersonalSTRows\(raw,preview,rows\[0\],personal\)/);
 assert.match(html,/solInsideDraw\(r,e,w,adj,q,rows,model\)/);
});


test('slit warning hole display is capped at four and never fills without active warnings',()=>{
 const start=html.indexOf('// SOL pattern analysis helpers start'),end=html.indexOf('// SOL pattern analysis helpers end',start);
 const ctx=vm.createContext({});vm.runInContext(html.slice(start,end),ctx);
 const rows=Array.from({length:6},(_,i)=>({lane:i+1,course:i+1,method:'履歴推定',n:10,st:i===3?.10:.16}));
 const q={comb:ctx.solPatternKeys('123456-123456-123456').map((key,i)=>({key,p:(i+1)/7260}))};
 const picks=ctx.solWarningHolePicks(q,1,new Set(),rows);
 assert.equal(picks.length,4);assert.ok(picks.every(x=>ctx.solPatternKeys('4-56-1456').includes(x.key)&&x.warningReason));
 assert.equal(ctx.solWarningHolePicks(q,1,new Set([picks[0].key]),rows).length,3);
 assert.equal(ctx.solWarningHolePicks(q,1,new Set(),rows.map(x=>({...x,st:.15}))).length,0);
 assert.equal(ctx.solWarningHolePicks(q,1,new Set(),rows.slice(1)).length,0);
 const multi=rows.map(x=>({...x,st:[.2,.2,.15,.10,.09,.15][x.lane-1]}));
 assert.equal(ctx.solWarningHolePicks(q,1,new Set(),multi).length,4);
});


test('warning hole audit uses only pre-close fixed snapshots and ordinary settled results',()=>{
 const start=html.indexOf('// SOL pattern analysis helpers start'),end=html.indexOf('// SOL pattern analysis helpers end',start);
 const ctx=vm.createContext({});vm.runInContext(html.slice(start,end),ctx);
 const rows=Array.from({length:6},(_,i)=>({lane:i+1,course:i+1,method:'履歴推定',n:10,st:i===3?.10:.16}));
 const q={comb:ctx.solPatternKeys('123456-123456-123456').map(key=>({key,p:1/120}))};
 const snap=ctx.solWarningHoleSnapshot(q,1,new Set(),rows,100000,200000);
 assert.equal(snap.picks.length,4);
 assert.equal(ctx.solWarningHoleSnapshot(q,1,new Set(),rows,200000,200000),null);
 assert.equal(ctx.solWarningHoleSnapshot(q,1,new Set(),rows,100000,600000),null);
 const hit={status:'settled',resultKind:'ordinary',win:snap.picks[0].key,amount:1600};
 const miss={...hit,win:'1-2-3'};
 const p={warningHoleAudit:snap};
 const empty={warningHoleAudit:ctx.solWarningHoleSnapshot(q,1,new Set(),rows.map(x=>({...x,st:.15})),100000,200000)};
 const a=ctx.solWarningHoleAudit({a:p,b:p,c:p,d:p,e:empty,f:{},g:{warningHoleAudit:{...snap,time:snap.close}}},{a:hit,b:miss,d:{...hit,refundNotice:true}});
 assert.equal(a.observed,5);assert.equal(a.empty,1);assert.equal(a.pending,1);assert.equal(a.excluded,1);
 assert.equal(a.all.races,2);assert.equal(a.all.hits,1);assert.equal(a.all.cost,800);assert.equal(a.all.paid,1600);
 assert.equal(a.by['4号艇捲り警報'].races,2);
});


test('Suminoe QC cohort research separates roster-only races and player course records',()=>{
 const start=html.indexOf('// QC roster research helpers start'),end=html.indexOf('// QC roster research helpers end',start);
 assert.ok(start>=0&&end>start);const ctx=vm.createContext({});vm.runInContext(html.slice(start,end),ctx);
 assert.equal(vm.runInContext('solQCRoster.size',ctx),59);assert.equal(vm.runInContext('solQCTop12.size',ctx),12);
 const ids=[4502,4433,4482,4050,4456,4961];
 const boats=ids.map((id,i)=>({id:String(id),course:i+1,place:i+1,st:.15,entry:i+1}));
 const raw={preview:{racers:Object.fromEntries(ids.map((id,i)=>[i+1,{start_timing:i===0?.10:.16}]))}};
 const map=new Map();ctx.solQCResearchAdd(map,{venue:12,boats,tech:1},raw);
 assert.equal(map.get('住之江QC名簿女子戦|1').win,1);assert.equal(map.get('全国QC名簿女子戦|2').top3,1);
 assert.ok(Math.abs(map.get('選手 遠藤エミ|1').gapSum-.05)<1e-9);
 ctx.solQCResearchAdd(map,{venue:12,boats:boats.map((b,i)=>i===5?{...b,id:'9999'}:b),tech:3},raw);
 assert.equal(map.get('住之江全対象|1').n,2);assert.equal(map.get('住之江QC名簿女子戦|1').n,1);
 ctx.solQCResearchAdd(map,{venue:24,boats,tech:1},raw);
 assert.equal(map.get('全国QC名簿女子戦|1').n,2);assert.equal(map.get('選手 遠藤エミ|1').n,2);
 const bad=boats.map((b,i)=>i===0?{...b,entry:2}:b);ctx.solQCResearchAdd(map,{venue:12,boats:bad,tech:null},raw);
 assert.equal(map.get('住之江QC名簿女子戦|1').gapN,1);assert.equal(map.get('住之江QC名簿女子戦|1').techN,1);
});


test('fan2510 gender cohort counts and F-specific female statistics',()=>{
 const start=html.indexOf('// QC roster research helpers start'),end=html.indexOf('// QC roster research helpers end',start);
 const ctx=vm.createContext({});vm.runInContext(html.slice(start,end),ctx);
 const counts=[0,0,0,0];for(let id=2538;id<=5444;id++)counts[ctx.solGender2510(id)]++;
 assert.deepEqual(counts,[1282,1347,278,0]);assert.equal(ctx.solGender2510(4502),2);assert.equal(ctx.solGender2510(2538),1);assert.equal(ctx.solGender2510(9999),0);
 const boats=[4502,4433,4482,4050,4456,4961].map((id,i)=>({id:String(id),course:i+1,place:i+1,st:.15,entry:i+1,f:i===0?1:0}));
 assert.equal(ctx.solGenderRace(boats),'女子6艇');assert.equal(ctx.solGenderRace(boats.map((b,i)=>i===0?{...b,id:'2538'}:b)),'男女混合');assert.equal(ctx.solGenderRace(boats.map((b,i)=>i===0?{...b,id:'9999'}:b)),'性別不明あり');
 const map=new Map();ctx.solQCResearchAdd(map,{venue:12,boats,tech:1},{preview:{racers:{1:{start_timing:.1}}}});
 assert.equal(map.get('住之江 女子6艇|1').win,1);assert.equal(map.get('住之江 女子個艇 女子6艇 Fあり|1').n,1);assert.equal(map.get('全国 女子個艇 Fなし|2').n,1);
});


test('women-only history accepts added historical roster, excludes mixed races, groups venue and year',()=>{
 const start=html.indexOf('// QC roster research helpers start'),end=html.indexOf('// QC roster research helpers end',start);const ctx=vm.createContext({});vm.runInContext(html.slice(start,end),ctx);
 const lines=Array.from({length:100},(_,i)=>{const a=Array(416).fill(' ');String(6000+i).split('').forEach((x,j)=>a[j]=x);a[48]='2';return a.join('')});
 const bytes=new Uint8Array(Buffer.from(lines.join('\r\n')+'\r\n','ascii'));const roster=ctx.solQCRosterParse(bytes);assert.equal(roster.size,100);assert.equal(roster.get(6000),2);
 assert.throws(()=>ctx.solQCRosterParse(new Uint8Array(Buffer.from(lines[0]))));
 const boats=Array.from({length:6},(_,i)=>({id:String(6000+i),course:i+1,place:i+1,st:.16,entry:i+1,f:i===0?1:0}));
 const lookup=id=>roster.get(Number(id))||ctx.solGender2510(id),map=new Map(),raw={preview:{racers:{1:{start_timing:.10}}}};
 ctx.solQCResearchAdd(map,{date:'2020-01-02',venue:3,boats,tech:1},raw,{womenOnly:true,lookup});
 assert.equal(map.get('全国 女子6艇|1').win,1);assert.equal(map.get('03場 女子6艇 Fあり|1').n,1);assert.equal(map.get('年別 2020 女子6艇|1').n,1);
 ctx.solQCResearchAdd(map,{date:'2020-01-03',venue:3,boats:boats.map((b,i)=>i===0?{...b,id:'2538'}:b),tech:1},raw,{womenOnly:true,lookup});assert.equal(map.get('全国 女子6艇|1').n,1);
});


test('women ST trial requires prior samples, learns F and venue with shrinkage and compares common pairs',()=>{
 const start=html.indexOf('// Women-only chronological ST helpers start'),end=html.indexOf('// Women-only chronological ST helpers end',start);
 const ctx=vm.createContext({solWarningWindowGood:x=>!!x&&x.method==='履歴推定'&&x.n>=5&&Number.isFinite(x.st)&&x.st>=0&&x.st<=1});vm.runInContext(html.slice(start,end),ctx);
 const fit=new Map();assert.equal(ctx.solWomenSTPredict(fit,12,'4502',3,'1+',.1),null);
 for(let i=0;i<150;i++)ctx.solWomenSTUpdate(fit,12,'other',3,'0',.10,.16);
 for(let i=0;i<60;i++)ctx.solWomenSTUpdate(fit,12,'4502',3,'1+',.10,.24);
 const p=ctx.solWomenSTPredict(fit,12,'4502',3,'1+',.10);assert.equal(p.length,3);assert.ok(p.every(x=>x>=0&&x<=.5));assert.ok(p[2]>p[0]);assert.equal(ctx.solWomenSTPredict(fit,12,'4502',3,'1+',-.01),null);
 const boats=Array.from({length:6},(_,i)=>({id:String(4000+i),resultId:4000+i,course:i+1,entry:i+1,st:i===2?.10:.16}));
 const base=boats.map((b,i)=>({lane:i+1,course:i+1,st:.16,n:10,method:'履歴推定'})),pred=boats.map(b=>[b.st,b.st,b.st]);
 const metrics=ctx.solWomenSTMetrics();ctx.solWomenSTAccumulate(metrics,boats,base,pred);
 assert.equal(metrics[0].n,6);assert.equal(metrics[0].pairs,3);assert.equal(metrics[0].fn,1);assert.equal(metrics[3].tp,1);assert.equal(metrics[3].abs,0);assert.equal(metrics[3].pairAbs,0);
 const partial=ctx.solWomenSTMetrics();ctx.solWomenSTAccumulate(partial,boats,base,pred.map((p,i)=>i===2?null:p));assert.equal(partial[0].n,5);assert.equal(partial[0].pairs,1);assert.equal(partial[3].pairs,1);
 const runner=html.slice(html.indexOf('async function solWomenSTRun()'),html.indexOf("$('solWomenSTRun').onclick="));assert.ok(runner.indexOf('solWomenSTAccumulate(')<runner.indexOf('solWomenSTUpdate(fit,'));assert.match(runner,/v7date\(d,-7\)/);
});


test('women E trial compares shared pairs and freezes tuning-only selection',()=>{
 const start=html.indexOf('// Women-only chronological ST helpers start'),end=html.indexOf('// Women-only chronological ST helpers end',start);
 const ctx=vm.createContext({solWarningWindowGood:x=>!!x&&x.method==='履歴推定'&&x.n>=5&&Number.isFinite(x.st)&&x.st>=0&&x.st<=1});vm.runInContext(html.slice(start,end),ctx);
 const groups=ctx.solWomenEConfigs().map(ctx.solWomenEGroup);assert.equal(groups.length,21);assert.equal(ctx.solWomenESelect(groups),null);
 const boats=Array.from({length:6},(_,i)=>({id:String(4000+i),resultId:4000+i,course:i+1,entry:i+1,st:i===2?.10:.16}));
 const base=boats.map((b,i)=>({lane:i+1,course:i+1,st:i===2?.12:.16,n:10,method:'履歴推定'})),pred=boats.map(b=>[b.st,b.st,b.st]);
 for(let i=0;i<100;i++)ctx.solWomenEAccumulate(groups,boats,base,pred);
 assert.ok(groups.every(g=>g.n===600&&g.pairs===300));assert.equal(groups[0].tp,100);assert.equal(groups[1].tp,100);
 const best=ctx.solWomenESelect(groups);assert.equal(best.id,'E固定');assert.ok([.25,.5,.75].includes(best.w));assert.ok([.02,.025,.03,.035,.04].includes(best.t));
 const runner=html.slice(html.indexOf('async function solWomenSTRun()'),html.indexOf('function solWomenERender('));assert.ok(runner.indexOf('chosen=solWomenESelect(tune)')<runner.indexOf("solWomenEAccumulate(getE('全国')"));assert.ok(runner.includes('if(tuning)solWomenEAccumulate(tune'));
});


test('fixed women D/E forward snapshots reject late and out-of-period observations',()=>{
 const a=html.indexOf('// Women-only chronological ST helpers start'),b=html.indexOf('// Women-only chronological ST helpers end',a),c=html.indexOf('// Women forward frozen helpers start'),d=html.indexOf('// Women forward frozen helpers end',c);
 const ctx=vm.createContext({solWarningWindowGood:x=>!!x&&x.method==='履歴推定'&&x.n>=5&&Number.isFinite(x.st)&&x.st>=0&&x.st<=1});vm.runInContext(html.slice(a,b)+'\n'+html.slice(c,d),ctx);
 const ids=Array.from({length:6},(_,i)=>String(4000+i)),courses=[1,2,3,4,5,6],base=courses.map(lane=>({lane,course:lane,st:.16,n:10,method:'履歴推定'})),pred=courses.map(c=>[.15,.15,c===3?.10:.16]);
 const snap=(day,now,close)=>ctx.solWomenForwardSnapshot(day,12,1,now,close,ids,courses,base,pred);
 assert.equal(snap('2026-12-20',100000,200000),null);assert.equal(snap('2027-01-20',100000,200000),null);assert.equal(snap('2026-12-21',200000,200000),null);assert.equal(snap('2026-12-21',100000,600000),null);
 const r=snap('2026-12-21',100000,200000);assert.ok(r);assert.equal(ctx.solWomenForwardEval({r}).pending,1);
 r.result={ids,courses,st:[.16,.16,.10,.16,.16,.16]};const out=ctx.solWomenForwardEval({r});assert.equal(out.settled,1);assert.equal(out.groups[0].n,6);assert.equal(out.groups[0].pairs,3);assert.equal(out.groups[1].tp,1);assert.equal(out.groups[2].t,.02);assert.equal(out.groups[2].w,.25);
 assert.equal(ctx.solWomenForwardEval({r:{...r,result:{excluded:true}}}).excluded,1);
});


test('women forward model saves through IndexedDB and preserves build errors',()=>{
 const a=html.indexOf('// Women forward durable storage helpers start'),b=html.indexOf('// Women forward durable storage helpers end',a),helpers=html.slice(a,b);assert.ok(a>=0&&b>a);
 assert.match(helpers,/indexedDB\.open\('sol-women-de-forward-storage',1\)/);assert.match(helpers,/tx\.oncomplete=resolve/);assert.match(helpers,/await solWomenForwardSave\(solWomenForwardValidate\(JSON\.parse\(legacy\)\)\)/);
 const draw=html.slice(html.indexOf('function solWomenForwardDraw('),html.indexOf('async function solWomenForwardBuild('));assert.match(draw,/if\(msg!==undefined\)solWomenForwardMessage=msg/);
 const build=html.slice(html.indexOf('async function solWomenForwardBuild('),html.indexOf('function solWomenForwardSettleRaw('));assert.match(build,/await solWomenForwardSave/);assert.match(build,/別の研究・履歴取得が実行中/);assert.match(build,/固定できません/);
 assert.ok(html.includes('await solWomenForwardCapture(day,rs,m)'));
});


test('racer ST error research computes distribution and prior-only exhibition bands',()=>{
 const a=html.indexOf('// Racer ST error distribution helpers start'),b=html.indexOf('// Racer ST error distribution helpers end',a),ctx=vm.createContext({solWomenSTValid:x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1});assert.ok(a>=0&&b>a);vm.runInContext(html.slice(a,b),ctx);
 assert.equal(ctx.solRacerErrorExBand(.1,{n:19,sum:3.8}),'不明');assert.equal(ctx.solRacerErrorExBand(.17,{n:20,sum:4}),'早い');assert.equal(ctx.solRacerErrorExBand(.23,{n:20,sum:4}),'遅い');assert.equal(ctx.solRacerErrorExBand(.2,{n:20,sum:4}),'通常');
 const g=ctx.solRacerErrorGroup();ctx.solRacerErrorAdd(g,.1,.2,.12);ctx.solRacerErrorAdd(g,.25,.2,.19);const v=ctx.solRacerErrorValues(g);assert.equal(v[0],2);assert.ok(Math.abs(v[3]-.075)<1e-9);assert.ok(Math.abs(v[4]+.025)<1e-9);assert.equal(v[7],.1);assert.equal(v[8],1);assert.equal(v[9],.5);assert.equal(v[10],.5);assert.equal(v[11],.5);
 const m=new Map(),d=new Map([['4502',{n:20,sum:4}]]);ctx.solRacerErrorMergeEx(m,d,1);assert.equal(m.get('4502').n,20);ctx.solRacerErrorMergeEx(m,d,-1);assert.equal(m.size,0);
 const run=html.slice(html.indexOf('async function solRacerErrorRun()'),html.indexOf("$('solRacerErrorRun').onclick"));assert.ok(run.indexOf('solRacerErrorExBand(ex,exTotals.get(b.id))')<run.indexOf('solRacerErrorMergeEx(exTotals,daily,1)'));assert.match(run,/v7date\(d,-365\)/);assert.match(run,/v7date\(d,-7\)/);
});


test('racer form research classifies prior ST speed and stability without target day results',()=>{
 const a=html.indexOf('// Racer form exhibition research helpers start'),b=html.indexOf('// Racer form exhibition research helpers end',a),ctx=vm.createContext({});assert.ok(a>=0&&b>a);vm.runInContext(html.slice(a,b),ctx);
 const prior={n:100,st:17,exN:100,ex:10};const recent=a=>a.map(st=>({st}));
 assert.equal(ctx.solFormState(prior,recent([.11,.09,.12,.10,.11])),'好調候補');assert.equal(ctx.solFormState(prior,recent([.17,.18,.16,.17,.16])),'非好調');assert.equal(ctx.solFormState(prior,recent([.01,.24,.01,.24,.01])),'非好調');assert.equal(ctx.solFormState(prior,recent([.1,.1,.1,.1])),'不明');assert.equal(ctx.solFormState({...prior,n:19},recent([.1,.1,.1,.1,.1])),'不明');
 const g=ctx.solFormGroup();ctx.solFormAdd(g,.12,.14,prior,true);const v=ctx.solFormValues(g);assert.equal(v[0],1);assert.ok(Math.abs(v[2]-.04)<1e-9);assert.ok(Math.abs(v[4]+.05)<1e-9);assert.equal(v[6],1);
 const m=new Map(),day=new Map([['4502',{n:2,st:.3,exN:2,ex:.2}]]);ctx.solFormMerge(m,day,1);assert.equal(m.get('4502').n,2);ctx.solFormMerge(m,day,-1);assert.equal(m.size,0);
 const run=html.slice(html.indexOf('async function solFormRun()'),html.indexOf("$('solFormRun').onclick"));assert.ok(run.indexOf('solFormState(prior,last)')<run.indexOf('solFormMerge(totals,dayMap,1)'));assert.ok(run.includes('x.date<d'));assert.ok(run.includes('v7date(d,-30)'));
});


test('ST form archive accepts valid result rows without payout but rejects refund and excluded rows',()=>{
 const a=html.indexOf('// Racer form exhibition research helpers start'),b=html.indexOf('// Racer form exhibition research helpers end',a),ctx=vm.createContext({});vm.runInContext(html.slice(a,b),ctx);
 assert.equal(ctx.solFormArchiveEligible({status:'waiting',refundNotice:false}),true);assert.equal(ctx.solFormArchiveEligible({status:'settled',refundNotice:false}),true);assert.equal(ctx.solFormArchiveEligible({status:'waiting',refundNotice:true}),false);assert.equal(ctx.solFormArchiveEligible({status:'excluded',refundNotice:false}),false);
 const run=html.slice(html.indexOf('async function solFormRun()'),html.indexOf("$('solFormRun').onclick"));assert.ok(run.includes('solAttackResearchRace(row,d)'));assert.ok(run.includes('solFormArchiveEligible(pay)'));assert.ok(run.includes('有効なST集計対象がありません'));assert.ok(run.includes('audit.withoutPayout++'));
});


test('ST state trial fits regularized residuals and scores common samples',()=>{
 const a=html.indexOf('// State ST research helpers start'),b=html.indexOf('// State ST research helpers end',a),ctx=vm.createContext({solWomenSTValid:x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1});assert.ok(a>=0&&b>a);vm.runInContext(html.slice(a,b),ctx);
 const m=ctx.solStateSTMatrix();for(let i=0;i<1000;i++){const x=Array(13).fill(0);x[0]=1;x[1]=i%2?1:-1;ctx.solStateSTTrain(m,x,.02*x[1]);}const fit=ctx.solStateSTFit(m,[0,1]);assert.ok(Math.abs(fit[0])<1e-9);assert.ok(fit[1]>.018&&fit[1]<.02);
 const groups=ctx.solStateSTMetric(),boats=[{course:1,st:.15},{course:2,st:.1}],pred=[Array(7).fill(.15),Array(7).fill(.12)];ctx.solStateSTScore(groups,boats,pred);assert.equal(groups[0].n,2);assert.equal(groups[0].pairs,1);assert.ok(Math.abs(groups[0].abs-.02)<1e-9);assert.ok(Math.abs(groups[0].pairAbs-.02)<1e-9);
 const run=html.slice(html.indexOf('async function solStateSTRun()'),html.indexOf("$('solStateSTRun').onclick"));assert.ok(run.includes('if(!evaluate){const residual='));assert.ok(run.indexOf('solStateSTFeatures(totals.get(b.id)')<run.indexOf('solStateSTMerge(totals,dayMap,1)'));assert.ok(run.includes('fits=solStateSTModels.map'));
});


test('G forward trial records only pre-close complete samples and evaluates shared outcomes',()=>{
 const a=html.indexOf('// G forward research helpers start'),b=html.indexOf('// G forward research helpers end',a),ctx=vm.createContext({solWomenSTValid:x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1,solStateSTLimit:x=>Math.max(0,Math.min(.5,x)),solWomenERate:g=>({precision:g.tp+g.fp?g.tp/(g.tp+g.fp):null,recall:g.tp+g.fn?g.tp/(g.tp+g.fn):null,f1:2*g.tp+g.fp+g.fn?2*g.tp/(2*g.tp+g.fp+g.fn):null})});assert.ok(a>=0&&b>a);vm.runInContext(html.slice(a,b),ctx);
 const ids=Array.from({length:6},(_,i)=>String(4000+i)),courses=[1,2,3,4,5,6],base=[.15,.15,.15,.15,.15,.15],g=[.15,.15,.10,.15,.15,.15];const snap=(day,now,close)=>ctx.solGForwardSnapshot(day,12,1,now,close,ids,courses,base,g);
 assert.equal(snap('2026-12-21',100000,200000),null);assert.equal(snap('2027-01-21',100000,200000),null);assert.equal(snap('2026-12-22',200000,200000),null);assert.equal(snap('2026-12-22',100000,600000),null);
 const r=snap('2026-12-22',100000,200000);assert.ok(r);assert.equal(ctx.solGForwardEval({r}).pending,1);r.result={ids,courses,st:g,winner:2,tech:3};const out=ctx.solGForwardEval({r});assert.equal(out.settled,1);assert.equal(out.groups[0].n,6);assert.equal(out.groups[1].pairs,5);assert.equal(out.groups[1].rankHit,1);assert.equal(out.groups[1].tp,1);assert.equal(out.groups[1].attackHit,1);assert.equal(out.groups[1].abs,0);assert.equal(ctx.solGForwardEval({r:{...r,result:{...r.result,courses:[2,1,3,4,5,6]}}}).excluded,1);
 const beta=Array(13).fill(0);beta[1]=.02;const x=Array(13).fill(0);x[1]=1;assert.ok(Math.abs(ctx.solGForwardPredict(beta,{base:.15,x})-.17)<1e-9);
 assert.ok(html.includes('solGForwardCapture(day,rs,m).catch'));assert.ok(html.includes('v23keys(solGForwardCut,v23min)'));
});

test('selected exhibition auto polling follows deadline and stops on complete data',()=>{
 const start=html.indexOf('function solExInterval('),end=html.indexOf('function solExAutoStatus(',start);
 assert.ok(start>=0&&end>start);
 const sb={solExCounts:r=>({ex:r.ex}),solExFallback:r=>r.fallback};
 vm.createContext(sb);vm.runInContext(html.slice(start,end),sb);
 for(const [minutes,ms] of [[16,0],[15,30000],[8,30000],[7,15000],[1,15000],[0,0],[-1,0]])assert.equal(sb.solExInterval(minutes*60000,0),ms);
 assert.equal(sb.solExInterval(NaN,0),0);
 assert.equal(sb.solExPublicComplete({ex:5},true),false);
 assert.equal(sb.solExPublicComplete({ex:6},false),false);
 assert.equal(sb.solExPublicComplete({ex:6,fallback:true},false),true);
 assert.equal(sb.solExPublicComplete({ex:6},true),true);
 assert.match(html,/id="solExAutoStatus"/);
 assert.match(html,/if\(current!==r\|\|solExKey\(current\)!==key\|\|!v5pre\(r\)\)return/);
});
