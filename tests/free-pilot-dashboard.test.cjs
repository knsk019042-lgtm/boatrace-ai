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

test('payout audit displays both groups and individual settled results, and clears on missing report',()=>{
 const nodes=new Map(),node=()=>({textContent:'',children:[],replaceChildren(){this.children=[];this.textContent='';},append(x){this.children.push(x)}});
 const $=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
 const source=html.slice(html.indexOf('function solFreePilotPayoutDraw('),html.indexOf('function solFreePilotDraw('));
 const draw=vm.runInNewContext(source+'\nsolFreePilotPayoutDraw',{$,document:{createElement:node},v5pct:x=>(100*x).toFixed(1)+'%',v5money:x=>x+'円',venues:['','桐生'],td:(tr,v)=>tr.append(v)});
 draw({version:1,hole:{races:1,bins:[0,0,0,1,0]},other:{races:2,bins:[2,0,0,0,0]},hole_rows:[{venue:1,race:2,win:'1-2-3',amount:10000}]});
 assert.ok($('solFreePilotPayout').children.some(x=>x.textContent.includes('万舟発生率：対象 100.0%／対象外 0.0%')));
 assert.deepEqual($('solFreePilotPayoutRows').children[0].children,['桐生 2R','1-2-3','10000円']);
 draw(undefined);assert.equal($('solFreePilotPayoutRows').children.length,0);assert.equal($('solFreePilotPayout').textContent,'配当検証データ未取得');
});
