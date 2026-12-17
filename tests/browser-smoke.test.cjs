const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const origin='http://localhost:41823';
const tabs=['race','analysis','history','research','storage'];
for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
  test('isolated browser smoke '+viewport.width+'px', {timeout:60000},async()=>{
    const browser=await chromium.launch({headless:true});
    try{
      const context=await browser.newContext({viewport,locale:'ja-JP',timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
      const errors=[];
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin===origin&&url.pathname==='/'&&req.isNavigationRequest()){
          return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});
        }
        // No actual APIs, credentials, production storage or external requests.
        return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'isolated browser test'}),headers:{'access-control-allow-origin':'*'}});
      });
      const page=await context.newPage();
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(origin+'/',{waitUntil:'load'});
      await page.locator('#solNav').waitFor({state:'visible'});
      assert.match(await page.title(),/SOL BOAT AI/);
      assert.equal(await page.locator('main > section[data-sol-tab="race"]').first().isVisible(),true);
      const primary=page.locator('#solNav [data-sol-target]:visible');
      assert.equal(await primary.count(),5);
      for(const tab of tabs){
        const button=page.locator('#solNav [data-sol-target="'+tab+'"]');
        await button.click();
        assert.equal(await button.getAttribute('aria-pressed'),'true');
        assert.equal(await page.locator('#solNav [aria-pressed="true"]').count(),1);
        const sections=await page.locator('main > section[data-sol-tab]').evaluateAll(nodes=>nodes.map(n=>({id:n.id,tab:n.dataset.solTab,hidden:n.hidden,visible:n.getClientRects().length>0})));
        assert.ok(sections.some(s=>s.tab===tab&&s.visible),'selected section visible: '+tab);
        for(const s of sections){
          const prediction=['solCompactPrediction','solOddsWorkspace','solPredictionOverview'].includes(s.id);
          const expected=tab==='race'?(s.tab==='race'||s.tab==='comments'||prediction):s.tab===tab&&!prediction;
          assert.equal(s.hidden,!expected,'hidden state: '+s.id+'/'+s.tab);
          assert.equal(s.visible,expected,'visibility: '+s.id+'/'+s.tab);
        }
      }
      await page.locator('#solNav [data-sol-target="race"]').click();
      assert.equal(await page.locator('#solCompactPrediction').isVisible(),true);
      assert.equal(await page.locator('#v58slitNote').isVisible(),true,'slit is visible by default');
      assert.equal(await page.locator('#ocrPanel').evaluate(el=>el.open),true);
      assert.equal(await page.locator('#getodds').isVisible(),false);
      for(const [button,target] of [['solJumpInput','solRaceInput'],['solJumpExtra','solExtraInput'],['solJumpOdds','solOddsWorkspace'],['solJumpSlit','solPredictionOverview'],['solJumpPrediction','solCompactPrediction']]){
        await page.locator('#'+button).click();
        assert.equal(await page.locator('#'+target).isVisible(),true,'prediction shortcut '+button);
        assert.equal(await page.locator('#solNav [data-sol-target="race"]').getAttribute('aria-pressed'),'true');
      }
      assert.equal(await page.locator('#v58slit').count(),1);
      assert.equal(await page.locator('#solNav [data-sol-target="comments"]').count(),0);
      await page.locator('#v58comments').locator('xpath=ancestor::details[1]').evaluate(el=>{el.open=true});
      await page.locator('#v58comments').click();
      assert.equal(await page.locator('#solCommentsBack').isVisible(),true);
      assert.equal(await page.locator('#solNav [data-sol-target="race"]').getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('#v58slitNote').isVisible(),true);
      await page.locator('#solCommentsBack').click();
      assert.equal(await page.locator('#v58slitNote').isVisible(),false);
      await page.locator('#solOpenPlayers').click();
      assert.equal(await page.locator('#playerDB').isVisible(),true);
      assert.equal(await page.locator('#solNav [data-sol-target="analysis"]').getAttribute('aria-pressed'),'true');
      await page.locator('#solNav [data-sol-target="analysis"]').click();
      await page.locator('#solAnalysisSlit').click();
      assert.equal(await page.locator('#v58slitNote').isVisible(),true);
      await page.locator('#solNav [data-sol-target="history"]').click();
      await page.locator('#v58record').click();
      assert.equal(await page.locator('#v5purchase').isVisible(),true);
      assert.equal(await page.locator('#solNav [data-sol-target="history"]').getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('#v58slitNote').isVisible(),false);
      await page.locator('#solNav [data-sol-target="research"]').click();
      for(const [button,target] of [['solJumpST','slitResearchRun'],['solJumpArchive','v23collect'],['solJumpFull','fullHistTrain']]){
        await page.locator('#'+button).click();
        assert.equal(await page.locator('#'+target).isVisible(),true,'research shortcut '+button);
      }
      await page.locator('#solJumpStorage').click();
      assert.equal(await page.locator('#solNav [data-sol-target="storage"]').getAttribute('aria-pressed'),'true');
      await page.locator('#solNav [data-sol-target="storage"]').click();
      const login=page.locator('#v29login');
      const parents=login.locator('xpath=ancestor::details');
      for(let i=0;i<await parents.count();i++)await parents.nth(i).evaluate(el=>{el.open=true});
      await login.waitFor({state:'visible'});
      assert.equal(await login.isEnabled(),true);
      assert.equal(await page.locator('#v49refresh').isDisabled(),true);
      assert.equal(await page.locator('#v48read').isDisabled(),true);
      assert.equal(await page.locator('#v50read').isDisabled(),true);
      const diagnostic=await page.evaluate(()=>{
        const day=v7date(jst(),-1),race=(n,result)=>({date:day,stadium_number:2,race_number:n,result});
        const settled={racers:{1:{place_number:1},2:{place_number:2},3:{place_number:3}}};
        const data={programs:{stadiums:{2:{races:{1:race(1,settled),2:race(2,{...settled,refunds:[4]}),3:race(3,{remarks:'中止'}),4:race(4,{}),5:race(5,{...settled,remarks:'同着'})}}}}};
        return v50inspect(data,day);
      });
      assert.equal(diagnostic.total,5);
      assert.equal(diagnostic.ordinary,1);
      assert.equal(diagnostic.cancelled,1);
      assert.deepEqual(diagnostic.blocked.map(r=>r.race),[2,4,5]);
      assert.ok(diagnostic.blocked[0].reasons.includes('返還情報あり'));
      assert.ok(diagnostic.blocked[1].reasons.includes('1〜3着情報が不足または不整合'));
      assert.ok(diagnostic.blocked[2].reasons.includes('同着情報あり'));
      const partial=await page.evaluate(async()=>{
        const day=v7date(jst(),-1);
        const racers=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{name:'架空'+(i+1),number:9001+i}]));
        const settled={racers:{1:{place_number:1},2:{place_number:2},3:{place_number:3}}};
        const race=(n,result)=>({date:day,stadium_number:2,race_number:n,racers,preview:{},result});
        const archive=(races)=>({programs:{stadiums:{2:{races:Object.fromEntries(races.map(r=>[r.race_number,r]))}}}});
        const first=v51prepare(archive([race(1,settled),race(2,{...settled,refunds:[4]}),race(3,{remarks:'中止'}),race(4,{})]),day,'a'.repeat(64));
        const next=v51prepare(archive([race(1,settled),race(2,{...settled,refunds:[4]}),race(3,{remarks:'中止'}),race(4,settled)]),day,'b'.repeat(64));
        const db=await v21db();
        const a=await v51saveDay(db,first),b=await v51saveDay(db,next),c=await v51saveDay(db,next);
        const saved=await v51readDay(db,day);
        let conflict=false;
        try{await v51saveDay(db,v51prepare(archive([race(1,{racers:{1:{place_number:2},2:{place_number:1},3:{place_number:3}}}),race(4,settled)]),day,'c'.repeat(64)));}catch(e){conflict=true;}
        const after=await v51readDay(db,day);
        const legacy=v51merge({date:day,rows:first.rows},next);
        return {firstRows:first.rows.length,firstExcluded:first.excluded.map(x=>x.race),adds:[a.added,b.added,c.added],repeatSkipped:c.skipped,rows:saved.rows.map(x=>x.raw.race_number),excluded:saved.dailyImportV1.excluded.map(x=>x.race),partial:saved.dailyImportV1.partial,conflict,unchanged:JSON.stringify(saved)===JSON.stringify(after),legacySkipped:legacy.skipped};
      });
      assert.deepEqual(partial,{firstRows:1,firstExcluded:[2,3,4],adds:[1,1,0],repeatSkipped:true,rows:[1,4],excluded:[2,3],partial:true,conflict:true,unchanged:true,legacySkipped:true});
      const daily=await page.evaluate(()=>{
        const map=new Map(),today=jst(),start=v7date(today,-2),metrics=[{loss:3},{loss:4},{loss:5}];
        v52record(map,{date:start,status:'settled'},metrics);
        v52record(map,{date:start,status:'settled'},metrics);
        v52record(map,{date:today,status:'pending'});
        v52record(map,{date:today,status:'excluded'});
        v52draw(map,start,today);
        const data=v52series(map,start,today);
        const rows=document.querySelectorAll('#v52rows tr').length;
        const points=document.querySelectorAll('#v52chart circle').length;
        return {means:data.map(r=>r.mean),counts:data.map(r=>[r.n,r.pending,r.excluded]),rows,points};
      });
      assert.deepEqual(daily,{means:[[3,4,5],null,null],counts:[[2,0,0],[0,0,0],[0,1,1]],rows:3,points:3});
      assert.equal(await page.locator('#v53auto').isDisabled(),true);
      assert.equal(await page.locator('#v53auto').isChecked(),false);
      const autoConditions=await page.evaluate(()=>{
        const base={enabled:true,visible:true,session:true,busy:false,now:3600000,last:0};
        return [v53due(base),v53due({...base,enabled:false}),v53due({...base,visible:false}),v53due({...base,session:false}),v53due({...base,busy:true}),v53due({...base,now:3599999}),v53due({...base,last:1})];
      });
      assert.deepEqual(autoConditions,[true,false,false,false,false,false,false]);
      const autoRuns=await page.evaluate(async()=>{
        const original=v40import,oldSession=v29session,oldLast=v53last,oldRunning=v53running,oldBusy=v21busy,oldCloudBusy=v29busy;
        const control=document.getElementById('v53auto'),calls=[];
        try{
          v40import=async auto=>{calls.push(auto);};
          v29session={expires:Date.now()+60000};v53last=0;v53running=false;v21busy=false;v29busy=false;
          control.checked=true;
          await v53tick();await v53tick();
          control.checked=false;v53last=0;await v53tick();
          control.checked=true;v29session.expires=0;await v53tick();
          return calls;
        }finally{
          control.checked=false;v40import=original;v29session=oldSession;v53last=oldLast;v53running=oldRunning;v21busy=oldBusy;v29busy=oldCloudBusy;v29buttons();
        }
      });
      assert.deepEqual(autoRuns,[true]);
      const preferenceAudit=await page.evaluate(()=>{
        const map=new Map(),store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
        const initial=v54prefRead(store),saved=v54prefWrite(store,true),enabled=v54prefRead(store);
        v54prefWrite(store,false);
        const disabled=v54prefRead(store);
        const blocked={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
        const day=v7date(jst(),-1),entry={date:day,sourceHash:'a'.repeat(64),rows:[{}],excluded:[{venue:2,race:3,reasons:['返還情報あり']}],total:2};
        const audit=v54audit(entry);
        let rejected=false;try{v54audit({...entry,total:4})}catch(e){rejected=true}
        return {initial,saved,enabled,disabled,blockedRead:v54prefRead(blocked),blockedWrite:v54prefWrite(blocked,true),kind:audit.kind,included:audit.included,excluded:audit.excluded,hash:audit.sourceHash,rejected};
      });
      assert.deepEqual(preferenceAudit,{initial:false,saved:true,enabled:true,disabled:false,blockedRead:false,blockedWrite:false,kind:'daily-import-exclusions-v1',included:1,excluded:[{venue:2,race:3,reasons:['返還情報あり']}],hash:'a'.repeat(64),rejected:true});
      await page.evaluate(()=>{v54prefWrite(localStorage,true);});
      await page.reload({waitUntil:'load'});
      assert.equal(await page.locator('#v53auto').isChecked(),true);
      assert.equal(await page.locator('#v53auto').isDisabled(),true);
      await page.evaluate(()=>{v54prefWrite(localStorage,false);document.getElementById('v53auto').checked=false;});
      await page.locator('#solNav [data-sol-target="storage"]').click();
      for(let i=0;i<await parents.count();i++)await parents.nth(i).evaluate(el=>{el.open=true});
      await login.click();
      assert.match(await page.locator('#v29status').textContent(),/メールアドレスとパスワード/);
      const health=await page.evaluate(()=>{
        const empty={files:0,quality:[],lanes:0,courses:0,referenceFiles:0,coverage:{reason:'原本なし'},versions:[]};
        const good={files:1,quality:[{name:'配信元更新時刻',missing:1,invalid:0},{name:'風速',missing:0,invalid:0}],lanes:0,courses:0,referenceFiles:1,coverage:{totals:{missing:0,outside:0}},versions:[{current:true,counts:{pending:0,unverified:0}}]};
        const bad={...good,quality:[{name:'風速',missing:1,invalid:0}],coverage:{totals:{missing:2,outside:1}},versions:[{current:false,counts:{pending:0,unverified:0}}]};
        const diagnostics=[{archive:{status:'verified'}}],states=(x,d,c)=>v55health(x,d,c).map(r=>r.state);
        const pending={...good,versions:[{current:true,counts:{pending:1,unverified:0}}]};
        const rows=v55health(bad,[{archive:{status:'source_unavailable'}}],true);
        v55draw(rows);
        const rendered=document.getElementById('v55health').textContent;
        document.getElementById('v55health').replaceChildren();
        return {empty:states(empty,[],true),today:states(empty,[],false),good:states(good,diagnostics,true),bad:rows.map(r=>r.state),pending:states(pending,diagnostics,true),rendered:rendered.includes('要確認｜収集診断')&&rendered.includes('取得不能 1回')};
      });
      assert.deepEqual(health,{empty:['未確認','未確認','未確認','未確認','未確認','未確認','未確認'],today:['未確認','未確認','未確認','未確認','対象外','対象外','対象外'],good:['確認済','確認済','未確認','確認済','確認済','確認済','確認済'],bad:['確認済','要確認','未確認','要確認','確認済','要確認','要確認'],pending:['確認済','確認済','未確認','確認済','確認済','確認済','要確認'],rendered:true});
      const missing=await page.evaluate(()=>{
        const day=v7date(jst(),-1),racers=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{number:9001+i,name:'架空'}]));
        const settled={racers:{1:{place_number:1},2:{place_number:2},3:{place_number:3}}};
        const race=(n,result)=>({date:day,stadium_number:2,race_number:n,racers,result});
        const archive=rs=>({programs:{stadiums:{2:{races:Object.fromEntries(rs.map(r=>[r.race_number,r]))}}}});
        const ref=archive([race(1,settled),race(2,settled),race(3,{remarks:'中止'}),race(4,{})]);
        const obs={kind:'research-observation-v1',day,observedAt:day+'T03:00:00Z',rows:[{stadium:2,race:1,scheduledClose:day+'T03:10:00Z',boats:Array.from({length:6},(_,i)=>({lane:i+1,number:9001+i}))}]};
        const d=(reason,ids)=>({kind:'research-selection-diagnostic-v1',day,observedAt:day+'T03:00:00Z',attempts:[],archive:{status:reason==='eligible'?'verified':'no_eligible',races:reason==='eligible'?ids.length:0},selection:{total:ids.length,counts:{[reason]:ids.length},byVenue:{2:{[reason]:ids}}}});
        const out=v56missing(day,[obs,obs],[ref],[d('missing_preview',[2]),d('eligible',[2])],true);
        v56draw(out);
        const rendered=document.getElementById('v56rows').children.length;
        v56clear('確認前');
        const conflict=archive([race(1,settled)]);
        return {listed:out.listed,unknown:out.unknown,eligible:out.eligible,normal:out.normal,rows:out.rows.map(r=>[r.race,r.n,r.result]),rendered,cleared:document.getElementById('v56rows').children.length,conflict:v56missing(day,[],[ref,conflict],[],true).reason,none:v56missing(day,[],[],[],true).reason,today:v56missing(day,[],[],[],false).reason};
      });
      assert.deepEqual(missing,{listed:4,unknown:2,eligible:1,normal:1,rows:[[2,2,'通常着順記録あり'],[3,0,'除外記録あり'],[4,0,'結果未確認']],rendered:3,cleared:0,conflict:'日次原本間で掲載レース不一致',none:'比較用の日次原本なし',today:'当日分は翌日以降に確認'});
      const explanation=await page.evaluate(()=>{
        const racers=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{name:'架空'+(i+1),national_win_rate:i===3?7:5,local_win_rate:5,motor_top_2_percent:33,average_start_timing:.17}]));
        const e=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{course_number:i+1,exhibition_time:6.8,start_timing:.15,flying_count:0,tilt_adjustment:0}]));
        const r={date:jst(),racers,preview:{racers:e}},w=Array(18).fill(0);w[1]=1;
        const adj=Array(6).fill(0),q=probabilities(feature(r,e),w,adj),before=JSON.stringify(q);
        const a=v57explain(r,e,w,adj,q.p);
        const incomplete={...racers,6:{...racers[6],national_win_rate:null}};
        const b=v57explain({...r,racers:incomplete},e,w,adj,q.p);
        const noOdds=v57market(q.comb,{}),partial=v57market(q.comb,{[q.comb[0].key]:100});
        const all=Object.fromEntries(q.comb.map(c=>[c.key,100]));
        const full=v57market(q.comb,all);
        const record=k=>({revision:19,diagnostic:{topPicks:{trifecta:k}}});
        const day=v7date(jst(),-1);
        const h=v57history({[day+'/2/1']:record('1-2-3'),[day+'/2/2']:record('1-3-2'),[jst()+'/2/3']:record('1-2-3')},jst());
        return {focus:a.focus,rows:a.rows.length,common:a.common,missingFocus:b.focus,missingCommon:b.common,unchanged:before===JSON.stringify(q),noOdds,partial,fullCoverage:full.coverage,fullMass:Math.abs(full.mass-1)<1e-8,history:h};
      });
      assert.deepEqual(explanation,{focus:4,rows:6,common:9,missingFocus:null,missingCommon:8,unchanged:true,noOdds:{coverage:0,high:0,mass:null},partial:{coverage:1,high:1,mass:null},fullCoverage:120,fullMass:true,history:{n:2,inner:2,top:['1-2-3',1]}});
      const compact=await page.evaluate(()=>{
        const racers=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{name:'架空'+(i+1),national_win_rate:i===3?7:5,local_win_rate:5,motor_top_2_percent:33,average_start_timing:.17}]));
        const e=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{course_number:i+1,exhibition_time:null,start_timing:null,flying_count:0,tilt_adjustment:0}]));
        const r={date:jst(),racers,preview:{racers:e}},w=Array(18).fill(0);w[1]=1;
        const adj=Array(6).fill(0),q=probabilities(feature(r,e),w,adj),before=JSON.stringify(q);
        v57draw(r,e,w,adj,q,{});
        const rows=[...document.querySelectorAll('#v57boats > details')];
        const result={n:rows.length,first:rows[0]?.dataset.lane,closed:rows.every(x=>!x.open),focus:rows[0]?.querySelector('summary')?.textContent.includes('注目'),missing:rows[0]?.textContent.includes('展示 未取得／'),status:document.getElementById('v57status').textContent.includes('情報不足・暫定'),unchanged:before===JSON.stringify(q)};
        rows[0]?.querySelector('summary')?.click();result.opens=rows[0]?.open;
        v57clear();result.cleared=document.getElementById('v57boats').children.length===0;
        return result;
      });
      assert.deepEqual(compact,{n:6,first:'4',closed:true,focus:true,missing:true,status:true,unchanged:true,opens:true,cleared:true});
      const reviewST=await page.evaluate(()=>{
        const racers=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{number:9001+i,name:'架空'+(i+1),average_start_timing:i===5?null:.12+i*.01}]));
        const e=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{course_number:i===0?2:i===1?1:i+1}]));
        const r={date:jst(),racers,preview:{racers:e}};
        const rows=v58rows(r,e,null,null);
        const unknown=v58rows(r,{},null,null);
        const record=document.getElementById('v5purchase');
        return {lanes:rows.map(x=>x.lane),missing:rows.find(x=>x.lane===6).st,method:rows[0].method,unknown:unknown.every(x=>x.course===null),recordTab:record.closest('section').dataset.solTab,unique:document.querySelectorAll('#v5purchase').length};
      });
      assert.deepEqual(reviewST,{lanes:[2,1,3,4,5,6],missing:null,method:'公表平均',unknown:true,recordTab:'review',unique:1});
      const slitMarkers=await page.evaluate(()=>{
        const fast=v59slitMarker(1,0,.3),slow=v59slitMarker(6,.3,.3),mid=v59slitMarker(4,.15,.3);
        return {fast:fast.style.left,slow:slow.style.left,mid:mid.style.left,transform:mid.style.transform,missing:v59slitMarker(2,null,.3)===null,bow:fast.querySelector('path').getAttribute('d').startsWith('M32 9'),color:slow.querySelector('path').getAttribute('fill')};
      });
      assert.deepEqual(slitMarkers,{fast:'100%',slow:'0%',mid:'50%',transform:'translateX(-100%)',missing:true,bow:true,color:'#16a34a'});
      const conditionalRanks=await page.evaluate(()=>{
        const q=probabilities(Array.from({length:6},()=>Array(W0.length).fill(0)),W0);
        const a=v61conditional(q),bad=v61conditional({...q,comb:q.comb.slice(1)});
        return {favorite:a.favorite,tied:a.tied,count:a.items.length,mass:Math.abs(a.mass-5/6)<1e-8,excluded:a.items.every(c=>!c.key.startsWith('1-')),condition:a.items.every(c=>Math.abs(c.conditional*a.mass-c.p)<1e-10),bad:bad===null,duplicate:v61conditional({...q,comb:[q.comb[1],...q.comb.slice(1)]})===null};
      });
      assert.deepEqual(conditionalRanks,{favorite:1,tied:true,count:3,mass:true,excluded:true,condition:true,bad:true,duplicate:true});
      const favoriteAudit=await page.evaluate(()=>{
        const close='2026-12-13 12:00:00',time='2026-12-13T02:50:00Z',recorded='2026-12-13T03:15:00Z';
        const p={revision:19,time,close,diagnostic:{top:1,p:[.6,.1,.1,.1,.05,.05]}};
        const r={status:'settled',resultKind:'ordinary',close,recorded,win:'2-1-3'};
        const keys=Array.from({length:7},(_,i)=>'2026-12-13/1/'+(i+1)),[a,b,c,d,e,f,g]=keys;
        const out=v62audit([...keys,a],{[a]:p,[b]:p,[c]:{...p,time:'2026-12-13T03:00:00Z'},[d]:p,[e]:p,[f]:{...p,diagnostic:{...p.diagnostic,top:2}},[g]:p},{[a]:r,[b]:{...r,win:'1-2-3'},[c]:r,[d]:{...r,refundNotice:true},[f]:r,[g]:{...r,recorded:time}});
        return {n:out.n,excluded:out.excluded,pending:out.pending,actual:out.actual,mean:Math.abs(out.sum/out.n-.4)<1e-9,brier:Math.abs(out.brier/out.n-.26)<1e-9,bin:out.bins[2].n};
      });
      assert.deepEqual(favoriteAudit,{n:2,excluded:4,pending:1,actual:1,mean:true,brier:true,bin:2});
      const distributionAudit=await page.evaluate(()=>{
        const q=probabilities(Array.from({length:6},()=>Array(W0.length).fill(0)),W0),a=v63snapshot(q);
        const p={diagnostic:{top:a.favorite},conditionalAudit:a},prob=a.mass,k='2026-12-13/1/1',r={win:a.items[0].key};
        const row={k,p,r,prob,y:1};
        const out=v63audit([row,{...row,y:0},{...row,p:{diagnostic:p.diagnostic}},{...row,p:{...p,conditionalAudit:{...a,mass:0}}}]);
        return {n:out.n,hit:out.hit,missing:out.missing,invalid:out.invalid,favoriteWon:out.favoriteWon,days:out.days.length,venues:out.venues.length,sum:Math.abs(out.sum-a.items.reduce((s,c)=>s+c.conditional,0))<1e-9};
      });
      assert.deepEqual(distributionAudit,{n:1,hit:1,missing:1,invalid:1,favoriteWon:1,days:1,venues:1,sum:true});
      const storageAudit=await page.evaluate(()=>{
        const q=probabilities(Array.from({length:6},()=>Array(W0.length).fill(0)),W0);
        const p={revision:19,time:'2026-12-13T02:50:00Z',close:'2026-12-13 12:00:00',diagnostic:{top:1,p:q.p},conditionalAudit:v63snapshot(q)};
        const {conditionalAudit,...old}=p;
        const keys=Array.from({length:7},(_,i)=>'2026-12-13/1/'+(i+1)),[a,b,c,d,e,f,g]=keys;
        return v64storage([...keys,a],{[a]:p,[b]:old,[c]:{...p,conditionalAudit:null},[d]:{...p,conditionalAudit:{...conditionalAudit,mass:0}},[e]:p,[g]:{revision:18}},{[a]:{status:'settled'},[f]:{status:'settled',resultKind:'ordinary'}});
      });
      assert.deepEqual(storageAudit,{saved:5,legacy:1,unavailable:1,invalid:1,valid:2,pending:1,without:1,other:1});
      const venueCoverage=await page.evaluate(()=>{
        const day='2026-12-13',race=(v,n)=>({date:day,stadium_number:v,race_number:n});
        const data={programs:{stadiums:{1:{races:{1:race(1,1),2:race(1,2)}},24:{races:{1:race(24,1)}}}}};
        const p={revision:19},out=v65coverage(data,day,{[day+'/1/1']:p,[day+'/24/1']:p,[day+'/2/1']:p},{[day+'/1/2']:{status:'settled',resultKind:'ordinary'}});
        let rejected=false;try{v65coverage({},day,{},{});}catch(e){rejected=true;}
        return {count:out.rows.length,total:out.total,rejected};
      });
      assert.deepEqual(venueCoverage,{count:24,total:{listed:3,saved:2,missing:1,settled:1,outside:1},rejected:true});
      const gapDiagnostics=await page.evaluate(()=>{
        const day='2026-12-13',racers=Object.fromEntries(Array.from({length:6},(_,i)=>[i+1,{name:'test'}]));
        const race=(n,extra={})=>({date:day,stadium_number:1,race_number:n,closed_at:day+' 12:00:00',racers,...extra});
        const list=[race(1),race(2,{closed_at:day+' 14:00:00'}),race(3,{closed_at:day+' 14:00:00',racers:{}}),race(4,{result:{remarks:'中止'}}),race(5,{closed_at:null}),race(6),race(7,{closed_at:day+' 14:00:00'})];
        const data={programs:{stadiums:{1:{races:Object.fromEntries(list.map(r=>[r.race_number,r]))}}}};
        const a=v66diagnose(data,day,{[day+'/1/6']:{revision:19}},{[day+'/1/7']:{status:'settled'}},Date.parse(day+'T04:00:00Z'));
        return {counts:a.counts,rows:a.rows.length};
      });
      assert.deepEqual(gapDiagnostics,{counts:{excluded:1,closed:2,unknown:1,future:1,info:1},rows:6});
      const collectionLog=await page.evaluate(()=>{
        const rows=Array.from({length:400},(_,i)=>({stage:'skip',detail:String(i)}));
        const next=v67append(rows,{stage:'apiOk',detail:'last'});
        return {length:next.length,first:next[0].detail,last:next.at(-1).detail,summary:v67summarize([...next,{stage:'saveFail'},{stage:'learnOk'},{stage:'unknown'}])};
      });
      assert.deepEqual(collectionLog,{length:400,first:'1',last:'last',summary:{apiOk:1,apiFail:0,learnOk:1,learnFail:0,saveOk:0,saveFail:1,skip:399}});
      const skipSummary=await page.evaluate(()=>v68skipSummary([{stage:'skip',detail:'処理中'},{stage:'skip',detail:'処理中'},{stage:'skip',detail:'画面非表示'},{stage:'skip',detail:'取得中'},{stage:'skip',detail:'unknown'},{stage:'apiOk',detail:'処理中'}]));
      assert.deepEqual(skipSummary,{'処理中':2,'画面非表示':1,'取得中':1,'手動取得中':0,'当日以外':0,'取得中に日付変更':0,'その他・不明':1});
      const graph=page.locator('#v49refresh');
      const graphParents=graph.locator('xpath=ancestor::details');
      for(let i=0;i<await graphParents.count();i++)await graphParents.nth(i).evaluate(el=>{el.open=true});
      const graphFold=graph.locator('xpath=ancestor::details[1]');
      const summary=graphFold.locator(':scope > summary');
      await summary.click();
      assert.equal(await graph.isVisible(),false);
      await summary.click();
      assert.equal(await graph.isVisible(),true);
      await page.locator('#solNav [data-sol-target="race"]').click();
      assert.equal(await page.locator('#demo').isVisible(),false,'sample is absent from the prediction workspace');
      assert.equal(await page.locator('#load').textContent(),'レース情報取得');
      await page.locator('#solNav [data-sol-target="research"]').click();
      await page.locator('#demo').locator('xpath=ancestor::details[1]').locator(':scope > summary').click();
      assert.equal(await page.locator('#demo').isVisible(),true);
      await page.locator('#demo').click();
      assert.equal(await page.locator('#solNav [data-sol-target="race"]').getAttribute('aria-pressed'),'true');
      await page.waitForFunction(()=>document.getElementById('status').textContent.includes('架空データ'));
      assert.equal(await page.locator('#venue').inputValue(),'3');
      assert.equal(await page.locator('#race').inputValue(),'12');
      assert.match(await page.locator('#solSelection').textContent(),/江戸川/);
      await page.locator('#solJumpSlit').click();
      assert.equal(await page.locator('#v58slit').isVisible(),true);
      assert.equal(await page.locator('#v58slit [data-slit-axis]').count(),6);
      await page.locator('#solSlitRecalculate').click();
      assert.equal(await page.locator('#v58slit [data-slit-axis]').count(),6);
      await page.locator('#solSlitToPrediction').click();
      await page.locator('#solCompactTri .sol-compact-pick').first().waitFor({state:'visible'});
      assert.equal(await page.locator('#solCompactTri .sol-compact-pick').count(),4);
      assert.equal(await page.locator('#solCompactPair .sol-compact-pick').count(),2);
      assert.equal(await page.locator('#solCompactTrio .sol-compact-pick').count(),1);
      assert.ok(await page.locator('#solCompactHole .sol-compact-pick').count()<=6);
      const oddsStudy=await page.evaluate(()=>{
        const q={comb:['2-1-3','2-1-4','2-1-5','2-1-6','2-3-4','2-3-5','2-3-6'].map(key=>({key,p:.02}))};
        const full=Object.fromEntries(q.comb.map(x=>[x.key,60]));
        return {missing:solCompactHoleStudy(q,1,new Set(),{}).length,full:solCompactHoleStudy(q,1,new Set(),full).length,exacta:solParseManualOdds('1-2 4.5','exacta'),trio:solParseManualOdds('3=2=1 3.2','trio')};
      });
      assert.deepEqual(oddsStudy,{missing:3,full:6,exacta:{'1-2':4.5},trio:{'1-2-3':3.2}});
      const morningOdds=await page.evaluate(()=>{
        const day='2026-12-16',r={date:day,closed_at:day+' 15:00:00'};
        const ms=h=>Date.parse(day+'T'+h+':00:00+09:00'),snap=(h,odds)=>({observedMs:ms(h),odds});
        const old={trifecta:snap('08',{'1-2-3':12}),exacta:snap('08',{'1-2':4})};
        const fresh={trifecta:snap('09',{'1-2-3':15}),trio:snap('16',{'1-2-3':5})};
        const m=solOddsMerge(r,old,fresh,ms('10'));
        const retained=solOddsMerge(r,m,{},ms('11'));
        const closed=solOddsMerge(r,m,{},ms('15'));
        return {trifecta:m.trifecta?.odds['1-2-3'],exacta:m.exacta?.odds['1-2'],future:!!m.trio,retained:retained.trifecta?.odds['1-2-3'],closed:Object.keys(closed).length};
      });
      assert.deepEqual(morningOdds,{trifecta:15,exacta:4,future:false,retained:15,closed:0});
      assert.match(await page.locator('#solCompactPair').textContent(),/未算出/);
      assert.match(await page.locator('#solCompactPast').textContent(),/従来方式・3連単5点/);
      assert.deepEqual(errors,[],'uncaught browser errors');
      await context.close();
    }finally{await browser.close();}
  });
}

test('mobile odds history uses cloud login and clears on logout',async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage({viewport:{width:360,height:780}});
    const cloud='https://abcdefghijklmnopqrst.supabase.co';
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization, apikey, content-type'};
    const name='odds-check-v1-2026-12-16T01-10-00-000Z.json';
    const reads=[];
    await page.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.method()==='OPTIONS')return route.fulfill({headers});
      if(url.origin===origin&&url.pathname==='/')return route.fulfill({body:html,contentType:'text/html'});
      if(url.pathname==='/api/cloud-config')return route.fulfill({json:{url:cloud,key:'sb_publishable_test'}});
      if(url.origin===cloud){
        if(url.pathname==='/auth/v1/token')return route.fulfill({headers,json:{user:{id:'test'},access_token:'mock',expires_in:3600}});
        if(url.pathname==='/auth/v1/logout')return route.fulfill({headers,json:{}});
        if(url.pathname.startsWith('/storage/')){
          reads.push(req.headers().authorization);
          if(url.pathname.includes('/list/'))return route.fulfill({headers,json:[{name},{name:'other.json'}]});
          if(url.pathname.endsWith('/'+name))return route.fulfill({headers,json:{checkedAt:'2026-12-16T01:10:00.000Z',venue:14,race:3,httpStatus:403,available:false}});
        }
      }
      return route.fulfill({status:503,headers,json:{}});
    });
    await page.goto(origin+'/#odds-history');
    await page.locator('#v29email').fill('test@example.invalid',{timeout:5000});
    assert.equal(reads.length,0);
    await page.locator('#v29password').fill('test');
    await page.locator('#v29login').click();
    await page.locator('#oddsHistory').filter({hasText:'アクセス拒否'}).waitFor({timeout:5000});
    assert.deepEqual(reads,['Bearer mock','Bearer mock']);
    await page.locator('#v29logout').click();
    await page.locator('#oddsHistory').filter({hasText:'ログイン'}).waitFor({timeout:5000});
  }finally{await browser.close()}
});
