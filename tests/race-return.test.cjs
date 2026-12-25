const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const html=fs.readFileSync(process.env.RETURN_TEST_HTML||path.join(__dirname,'..','index.html'),'utf8');
test('同じタブでの復帰・最新取得・締切・出走変更',{timeout:50000},async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},timezoneId:'Asia/Tokyo'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  const day='2026-12-17';
  await p.clock.setFixedTime(new Date(day+'T08:10:00+09:00'));
  let time=6.81,changed=false,partial=false;
  function race(v,n){
   const r={date:day,stadium_number:v,race_number:n,closed_at:day+(n===2?' 08:35:00':' 09:00:00'),racers:{},preview:{racers:{}}};
   for(let i=1;i<=6;i++){
    r.racers[i]={name:'試験'+i,number:4000+i,motor_number:i+(changed&&i===2?20:0)};
    r.preview.racers[i]={course_number:i,exhibition_time:time,start_timing:.12};
   }
   return r;
  }
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.pathname==='/')return route.fulfill({body:html,contentType:'text/html; charset=utf-8'});
   if(u.pathname==='/odds-screen.js')return route.fulfill({path:path.join(__dirname,'..','odds-screen.js')});
   if(u.pathname==='/api/races'&&u.searchParams.get('date')===day)
    return route.fulfill({json:{programs:{stadiums:{1:{races:{1:race(1,1)}},14:{races:partial?{1:race(14,1)}:{1:race(14,1),2:race(14,2)}}}}}});
   return route.fulfill({status:503,body:'{}'});
  });
  const inputs=()=>p.evaluate(()=>[$('venue').value,$('race').value,$('course1')?.value,$('course2')?.value,$('v14slow').value,$('ex3')?.value,$('oddsmanual').value,odds['1-2-3']]);
  const ready=()=>p.waitForFunction(()=>!!document.getElementById('course1')&&!document.getElementById('load').disabled,null,{timeout:6000});
  await p.goto('http://localhost:41821/');await ready();
  await p.selectOption('#venue','14');await p.selectOption('#race','2');
  await p.evaluate(()=>{
   for(const [id,value] of [['course1','2'],['course2','1'],['v14slow','6'],['oddsmanual','1-2-3 11.5']]){
    $(id).value=value;$(id).dispatchEvent(new Event(id==='v14slow'?'change':'input',{bubbles:true}));
   }
   $('applyodds').click();
  });
  const expected=['14','2','2','1','6','6.81','1-2-3 11.5',11.5];
  assert.deepEqual(await inputs(),expected);
  await p.selectOption('#race','1');
  assert.equal(await p.inputValue('#oddsmanual'),'');
  assert.equal(await p.evaluate(()=>odds['1-2-3']),undefined);
  await p.evaluate(()=>{$('oddsmanual').value='1-2-3 22.5';$('oddsmanual').dispatchEvent(new Event('input',{bubbles:true}));$('applyodds').click()});
  await p.selectOption('#venue','1');
  assert.equal(await p.inputValue('#oddsmanual'),'');
  await p.selectOption('#venue','14');await p.selectOption('#race','2');
  assert.deepEqual(await inputs(),expected);
  await p.selectOption('#race','1');
  assert.equal(await p.evaluate(()=>odds['1-2-3']),22.5);
  await p.selectOption('#race','2');
  assert.deepEqual(await inputs(),expected);
  await p.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));document.dispatchEvent(new Event('visibilitychange'))});
  await p.reload();await ready();
  assert.deepEqual(await inputs(),expected);
  time=6.94;expected[5]='6.94';
  await p.evaluate(()=>{$('v14slow').value='0';$('v14slow').dispatchEvent(new Event('change'));$('v6refresh').click()});
  expected[4]='0';await ready();
  assert.deepEqual(await inputs(),expected);
  assert.match(await p.textContent('#v14formation'),/0対6/);
  partial=true;await p.evaluate(()=>$('load').click());await ready();
  assert.deepEqual(await inputs(),expected);
  partial=false;changed=true;await p.evaluate(()=>$('load').click());await ready();
  assert.deepEqual(await inputs(),['14','2','1','2','','6.94','',undefined]);
  await p.clock.setFixedTime(new Date(day+'T08:35:00+09:00'));
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  assert.equal(await p.inputValue('#race'),'1');
  assert.equal(await p.locator('#course1').count(),1);
  assert.equal(await p.inputValue('#oddsmanual'),'');
  assert.equal(await p.evaluate(()=>odds['1-2-3']),undefined);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
