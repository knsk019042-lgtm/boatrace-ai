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

test('coverage separates confirmed cancellation from actual observations',()=>{
 const start=html.indexOf('function solFreeCoverageHeadline('),end=html.indexOf('function solFreeCoverageDraw(',start);
 assert.ok(start>=0&&end>start);
 const headline=vm.runInNewContext(html.slice(start,end)+'\nsolFreeCoverageHeadline',{v5pct:v=>(v*100).toFixed(1)+'%'});
 const summary={target_count:180,observed_count:158,cancelled_count:12,cancelled_observed_count:2,normal_races:153,future_count:0,missing_count:11,pending_count:0,excluded_count:16};
 assert.match(headline(summary),/予定 180R・中止 12R・中止除く 168R・記録 156R/);
 assert.match(headline(summary),/その他除外 4R/);
 assert.match(headline({...summary,cancelled_count:undefined}),/対象 180R/);
});

test('coverage rate excludes future races and confirmed cancellations',()=>{
 const start=html.indexOf('function solFreeCoverageHeadline('),end=html.indexOf('function solFreeCoverageDraw(',start);
 const headline=vm.runInNewContext(html.slice(start,end)+'\nsolFreeCoverageHeadline',{v5pct:v=>(v*100).toFixed(1)+'%'});
 const s={target_count:156,observed_count:42,cancelled_count:12,cancelled_observed_count:0,normal_races:29,future_count:98,missing_count:4,pending_count:13,excluded_count:12};
 assert.match(headline(s),/91\.3%/);
 assert.match(headline(s),/42\/46R/);
 assert.match(headline({...s,observed_count:0,missing_count:0,future_count:144}),/判定済み記録率 —/);
 assert.match(headline({...s,observed_count:44,cancelled_observed_count:2}),/42\/46R/);
});
