const test = require('node:test');
const assert = require('node:assert/strict');
const odds = require('../api/odds.js');
const config = require('../vercel.json');

test('official odds diagnostic and normal odds share a function', async t => {
  const route = config.rewrites.find(r => r.source === '/api/official-odds-probe');
  const target = new URL(route.destination, 'https://example.org');
  assert.equal(target.pathname, '/api/odds');
  const date = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Tokyo'}).format(new Date());
  const query = {date, venue:'1', race:'2', type:'trio', ...Object.fromEntries(target.searchParams)};
  const secret = 'x'.repeat(32);
  const oldProbe = process.env.ODDS_PROBE_SECRET;
  delete process.env.ODDS_PROBE_SECRET;
  const previous = process.env.CRON_SECRET;
  t.after(() => {
    if (oldProbe === undefined) delete process.env.ODDS_PROBE_SECRET;
    else process.env.ODDS_PROBE_SECRET = oldProbe;
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  });
  const fetch = t.mock.method(global, 'fetch', async url => {
    if (url.endsWith('.csv')) return new Response('レース日,レース場,レース回,取得日時,3連単_1-2-3\n'+date+',1,2,10:00,12.3');
    assert.match(url, /\/odds3f\?rno=2&jcd=01&hd=/);
    return new Response('<td class="oddsPoint">', {headers:{'Content-Type':'text/html'}});
  });
  async function request(q, authorization, method='GET') {
    const res = {
      setHeader(key,value){this[key]=value},
      status(code){this.code=code;return this},
      json(body){this.body=body}
    };
    await odds({method,query:q,headers:{authorization}},res);
    return res;
  }
  delete process.env.CRON_SECRET;
  assert.equal((await request(query,'Bearer undefined')).code,401);
  process.env.ODDS_PROBE_SECRET = 'short';
  assert.equal((await request(query,'Bearer short')).code,401);
  process.env.ODDS_PROBE_SECRET = 'z'.repeat(32);
  const diagnostic = 'Bearer '+process.env.ODDS_PROBE_SECRET;
  assert.equal((await request(query,diagnostic,'POST')).code,405);
  process.env.CRON_SECRET = secret;
  const res = {setHeader(){},status(code){this.code=code;return this},json(){}};
  await require('../api/cloud-daily.js')({method:'GET',headers:{authorization:diagnostic}},res);
  assert.equal(res.code,401);
  const auth = 'Bearer '+secret;
  assert.equal((await request(query)).code,401);
  assert.equal((await request(query,'Bearer '+'y'.repeat(32))).code,401);
  assert.equal((await request(query,auth,'POST')).code,405);
  for (const invalid of [{date:'2000-01-01'},{venue:'25'},{race:'13'},{type:'other'}])
    assert.equal((await request({...query,...invalid},auth)).code,400);
  assert.equal(fetch.mock.callCount(),0);
  const probe = await request(query,auth);
  assert.equal(probe.code,200);
  assert.equal(probe.body.available,true);
  assert.equal(probe['Cache-Control'],'private, no-store');
  delete process.env.CRON_SECRET;
  assert.equal((await request(query,diagnostic)).body.available,true);
  delete process.env.ODDS_PROBE_SECRET;
  assert.equal((await request(query,diagnostic)).code,401);
  const normal = await request({date,venue:'1',race:'2'});
  assert.deepEqual(normal.body.odds,{'1-2-3':12.3});
});

test('scheduled check requires cron auth and checks one upcoming race without forwarding secrets', async t => {
  const path = '/api/daily-odds-check';
  assert.ok(config.crons.every(c => c.path!==path), 'automatic diagnostic schedule is retired');
  const url = new URL(config.rewrites.find(r=>r.source===path).destination,'https://example.org');
  assert.equal(url.pathname,'/api/odds');
  const query = Object.fromEntries(url.searchParams);
  const before = process.env;
  t.after(()=>{process.env=before});
  process.env = {...before,SOL_ARCHIVE_EMAIL:'',CRON_SECRET:'a'.repeat(32),ODDS_PROBE_SECRET:'b'.repeat(32)};
  const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
  t.mock.method(Date,'now',()=>Date.parse(date+'T10:10:00+09:00'));
  let races = ['11:00','09:00','10:20'].map((time,i)=>({
    date,closed_at:date+' '+time+':00',stadium_number:14,race_number:i+1
  }));
  const fetch = t.mock.method(global,'fetch',async (url,options)=>{
    assert.equal(options.headers?.Authorization,undefined);
    if(url.endsWith('today.json'))return Response.json({programs:{stadiums:{14:{races}}}});
    assert.match(url,/odds3t\?rno=3&jcd=14&hd=/);
    return new Response('Access denied',{status:403});
  });
  const logs = t.mock.method(console,'info',()=>{});
  async function call(secret) {
    const res={setHeader(){},status(code){this.code=code;return this},json(data){this.data=data}};
    await odds({method:'GET',query,headers:{authorization:'Bearer '+secret}},res);
    return res;
  }
  assert.equal((await call('')).code,401);
  assert.equal((await call(process.env.ODDS_PROBE_SECRET)).code,401);
  assert.equal(fetch.mock.callCount(),0);
  const result=await call(process.env.CRON_SECRET);
  assert.equal(result.data.httpStatus,403);
  assert.equal(result.data.available,false);
  assert.equal(fetch.mock.callCount(),2);
  assert.match(logs.mock.calls[0].arguments.join(' '),/Daily odds check.*403/);
  races=[];
  assert.equal((await call(process.env.CRON_SECRET)).data.reason,'no-upcoming-race-data');
  assert.equal(fetch.mock.callCount(),3);
});

test('private odds archive stores only summary fields and handles storage errors',async t=>{
  const save=require('../lib/odds-history.cjs');
  const original=process.env;
  t.after(()=>{process.env=original});
  const url='https://abcdefghijklmnopqrst.supabase.co';
  process.env={...original,SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',
    SOL_ARCHIVE_EMAIL:'test@example.invalid',SOL_ARCHIVE_PASSWORD:'test'};
  const requests=[];
  t.mock.method(global,'fetch',async (path,options)=>{
    requests.push({path,options});
    if(path.includes('/auth/'))return Response.json({access_token:'mock-token'});
    return new Response('',{status:requests.length===2?200:403});
  });
  assert.equal(await save({venue:14,race:3,httpStatus:403,available:false,url:'excluded',error:'excluded'}),true);
  const {path,options}=requests[1];
  const {checkedAt,...row}=JSON.parse(options.body);
  assert.equal(path,url+'/storage/v1/object/sol-boat-backup/odds-check-v1-'+checkedAt.replace(/[:.]/g,'-')+'.json');
  assert.equal(options.headers.Authorization,'Bearer mock-token');
  assert.equal(options.headers['x-upsert'],'false');
  assert.deepEqual(row,{venue:14,race:3,httpStatus:403,available:false});
  assert.equal(await save({available:false,reason:'no-upcoming-race-data'}),false);
});
