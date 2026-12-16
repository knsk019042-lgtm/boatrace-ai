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
