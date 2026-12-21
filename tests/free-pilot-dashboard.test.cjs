const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const src=html.slice(html.indexOf('function solFreePilotValidate('),html.indexOf('function solFreePilotDraw('));
const validate=vm.runInNewContext(src+'\nsolFreePilotValidate');
const day='2026-12-22',base={race_day:day,published_at:day+'T05:00:00+09:00',report:{version:1,series:'free-server-compact-v1',summary:null}};
test('free pilot report accepts unobserved day, rejects malformed or impossible counts',()=>{
 assert.equal(validate([base]).length,1);
 assert.throws(()=>validate([base,base]),/形式不一致/);
 const s={race_day:day,target_count:4,observed_count:2,future_count:1,missing_count:1,pending_count:1,excluded_count:0,normal_races:1,normal_hits:1,normal_cost:400,normal_return:1200,hole_races:1,hole_hits:0,hole_cost:200,hole_return:0};
 assert.equal(validate([{...base,report:{...base.report,summary:s}}]).length,1);
 assert.throws(()=>validate([{...base,report:{...base.report,summary:{...s,normal_cost:0}}}]),/集計値不一致/);
});
test('free dashboard is separate and uses logged-in read-only API',()=>{
 for(const id of ['solFreePilotRefresh','solFreePilotMain','solFreePilotHole','solFreePilotRows'])assert.equal(html.split('id="'+id+'"').length,2,id);
 assert.ok(html.includes("v29request('/rest/v1/sol_free_pilot_daily?"));
 assert.ok(html.includes('solServerDailyClear();solFreePilotClear();'));
});
