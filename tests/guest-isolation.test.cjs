const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const guest=read('guest.html'),admin=read('guest-admin.js'),ocr=read('guest-odds-screen.js'),edge=read('supabase/functions/sol-guest-access/index.ts');
test('guest, admin, OCR and Edge JavaScript compile',()=>{
 for(const src of [admin,ocr,edge,...Array.from(guest.matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1])])new vm.Script(src);
});
test('guest OCR has no persistent storage, export or network',()=>{
 assert.doesNotMatch(ocr.replace(/^\s*\/\/.*$/gm,''),/\b(indexedDB|localStorage|sessionStorage|fetch|clipboard|XMLHttpRequest|solManualMarket)\b/g);
 assert.match(guest,/src="\/guest-odds-screen\.js"/);
 assert.doesNotMatch(guest,/id="ocrExport"|src="\/odds-screen\.js"/);
});
test('guest browser never receives owner key or accesses admin RPC',()=>{
 assert.doesNotMatch(guest,/SERVICE_ROLE_KEY|action:\s*['"](issue|list|revoke)['"]|\/auth\/v1|\/storage\/v1|\/rest\/v1/);
 assert.match(guest,/action:'open',token,device/);
 assert.match(guest,/device_mismatch/);
 assert.match(guest,/user-select:none/);
 assert.match(guest,/@media print/);
});
