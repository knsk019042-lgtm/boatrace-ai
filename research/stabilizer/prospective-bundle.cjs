// Research-only durable day bundles. No database, network, or production writes.
// The caller may commit the returned file into the isolated research branch.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const policy='stabilizer-prospective-pilot-v1';
const key=r=>[r.date,r.venue,r.race].join('/');
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d&&d>='2027-01-01';
function pack(selection,report){
 const day=selection?.day;
 if(!validDay(day)||selection.policy!==policy||report?.day!==day||report?.kind!=='stabilizer-prospective-v1')throw Error('invalid prospective day or policy');
 if(!Array.isArray(selection.selected)||selection.selected.length>12||!Array.isArray(selection.ledger)||!Array.isArray(report.ledger)||!Array.isArray(report.observations))throw Error('invalid report shape');
 const chosen=selection.selected.map(key);
 if(new Set(chosen).size!==chosen.length||selection.selected.some(r=>r.date!==day||!Number.isInteger(r.venue)||r.venue<1||r.venue>24||!Number.isInteger(r.race)||r.race<1||r.race>12))throw Error('invalid selected identity');
 const ledgerKeys=selection.ledger.map(r=>r.key),intakeKeys=report.ledger.map(r=>r.key);
 if(selection.archiveRaceCount!==ledgerKeys.length||new Set(ledgerKeys).size!==ledgerKeys.length||new Set(intakeKeys).size!==intakeKeys.length||ledgerKeys.length!==intakeKeys.length||[...ledgerKeys].sort().join('|')!==[...intakeKeys].sort().join('|'))throw Error('day ledger mismatch');
 if(selection.ledger.filter(r=>r.state==='selected').map(r=>r.key).sort().join('|')!==[...chosen].sort().join('|'))throw Error('selected ledger mismatch');
 if(!report.acquisition||!Array.isArray(report.acquisition.requested)||report.acquisition.requested.map(key).join('|')!==chosen.join('|')||!Array.isArray(report.acquisition.noticeEvidence))throw Error('acquisition selection mismatch');
 const allowed=new Set(chosen);
 const evidenceKeys=report.acquisition.noticeEvidence.map(key);
 if(new Set(evidenceKeys).size!==evidenceKeys.length||evidenceKeys.some(k=>!allowed.has(k)))throw Error('unexpected or duplicate official evidence');
 if(!report.inputHashes||!['archive','evidence'].every(k=>/^[a-f0-9]{64}$/.test(report.inputHashes[k]||'')))throw Error('missing input hashes');
 const obs=report.observations.filter(r=>allowed.has(key(r)));
 if(new Set(obs.map(key)).size!==obs.length||obs.some(r=>r.date!==day||!Array.isArray(r.boats)||r.boats.length!==6))throw Error('invalid selected observations');
 const payload={kind:'stabilizer-prospective-bundle-v1',day,policy,selection,acquisition:report.acquisition,inputHashes:report.inputHashes,diagnostics:report.diagnostics,ledger:report.ledger,observations:obs,warning:'Only sampled race observations retained. Archive ledger is not official schedule coverage. Candidate labels and numeric source verification limits remain. Research only.'};
 return {sha256:hash(JSON.stringify(payload)),payload};
}
function save(root,bundle){
 const {payload,sha256}=bundle;
 if(!validDay(payload?.day)||payload.policy!==policy||sha256!==hash(JSON.stringify(payload)))throw Error('invalid bundle or checksum');
 const dir=path.join(root,policy,payload.day.slice(0,4),payload.day.slice(5,7));
 fs.mkdirSync(dir,{recursive:true});
 const file=path.join(dir,payload.day+'.json'),body=JSON.stringify(bundle,null,2)+'\n';
 // Create a complete temp file and atomically link to the final path (no replacement).
 const temp=path.join(dir,'.'+payload.day+'-'+crypto.randomUUID()+'.tmp');
 fs.writeFileSync(temp,body,{flag:'wx'});
 try{
  try{fs.linkSync(temp,file);return {state:'created',file,sha256};}
  catch(e){if(e.code!=='EEXIST')throw e;if(fs.readFileSync(file,'utf8')===body)return {state:'already-identical',file,sha256};throw Error('existing day differs: explicit reconciliation required');}
 }finally{fs.unlinkSync(temp);}
}
function selfTest(){
 const os=require('node:os'),day='2027-01-02',r={date:day,venue:1,race:1},k=key(r);
 const s={policy,day,selected:[r],archiveRaceCount:1,ledger:[{key:k,state:'selected'}]};
 const t={kind:'stabilizer-prospective-v1',day,inputHashes:{archive:'a'.repeat(64),evidence:'b'.repeat(64)},ledger:[{key:k}],observations:[{...r,boats:Array.from({length:6},(_,i)=>({lane:i+1}))}],acquisition:{requested:[r],noticeEvidence:[]}};
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'stabilizer-bundle-'));
 try{
  const b=pack(s,t),a=save(root,b);assert.equal(a.state,'created');
  assert.equal(save(root,b).state,'already-identical');
  const revised=structuredClone(t);revised.inputHashes.archive='c'.repeat(64);assert.throws(()=>save(root,pack(s,revised)),/reconciliation/);
  assert.equal(JSON.parse(fs.readFileSync(a.file,'utf8')).sha256,b.sha256);
  assert.throws(()=>pack({...s,day:'2026-12-26'},t));
  assert.throws(()=>pack(s,{...t,ledger:[]}));
  assert.throws(()=>pack(s,{...t,acquisition:{requested:[],noticeEvidence:[]}}));
  assert.throws(()=>save(root,{...b,sha256:'0'.repeat(64)}));
  console.log('Bundle self-test: immutable create, identical retry, conflict, checksum and cohort/ledger/selection guards passed');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
}
module.exports={pack,save,selfTest};
if(require.main===module&&process.argv[2]==='--self-test')selfTest();
