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
 const ordinary=html.slice(0,start)+html.slice(end,audit)+html.slice(tail);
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
