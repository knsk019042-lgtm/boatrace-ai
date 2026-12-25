'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),site=path.join(root,'guest-site');
test('guest build emits only explicitly allowed static files',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'guest-build-'));
 try{
  fs.mkdirSync(path.join(tmp,'guest-site'));
  fs.copyFileSync(path.join(site,'build.cjs'),path.join(tmp,'guest-site','build.cjs'));
  for(const f of ['guest.html','guest-admin.html','guest-admin.js','guest-odds-screen.js','index.html'])fs.copyFileSync(path.join(root,f),path.join(tmp,f));
  fs.writeFileSync(path.join(tmp,'owner-secret-fixture.js'),'private-owner-fixture');
  cp.execFileSync(process.execPath,[path.join(tmp,'guest-site','build.cjs')]);
  const out=path.join(tmp,'guest-site','public');
  assert.deepEqual(fs.readdirSync(out).sort(),['guest-admin.html','guest-admin.js','guest-odds-screen.js','guest.html','index.html']);
  assert.match(fs.readFileSync(path.join(out,'index.html'),'utf8'),/招待URL/);
  assert.notEqual(fs.readFileSync(path.join(out,'index.html'),'utf8'),fs.readFileSync(path.join(tmp,'index.html'),'utf8'));
  fs.writeFileSync(path.join(out,'unexpected.js'),'private');
  assert.throws(()=>cp.execFileSync(process.execPath,[path.join(tmp,'guest-site','build.cjs')],{stdio:'pipe'}));
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
});
test('guest API has only two endpoints and no cron configuration',()=>{
 assert.deepEqual(fs.readdirSync(path.join(site,'api')).sort(),['cloud-config.js','races.js']);
 const cfg=JSON.parse(fs.readFileSync(path.join(site,'vercel.json'),'utf8'));
 assert.equal(cfg.outputDirectory,'public');
 assert.equal(cfg.buildCommand,'node build.cjs');
 assert.equal(cfg.crons,undefined);assert.equal(cfg.rewrites,undefined);assert.equal(cfg.routes,undefined);
});
test('guest API rejects non-GET, historical dates and extra data modes',async()=>{
 const handler=require('../guest-site/api/races.js');
 for(const req of [{method:'POST',query:{}},{method:'GET',query:{date:'2020-01-01'}},{method:'GET',query:{mode:'official-exhibition'}}, {method:'GET',query:{mode:'research'}}]){
  let status;
  const res={status(n){status=n;return this},json(x){return x},setHeader(){}};
  await handler(req,res);assert.ok([400,405].includes(status));
 }
});
