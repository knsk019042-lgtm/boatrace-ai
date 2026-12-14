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
