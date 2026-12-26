const test=require('node:test');
const assert=require('node:assert/strict');
const {parse,apply}=require('../lib/official-cancellations.cjs');
test('explicit full-day postponement is limited to the linked venue',()=>{
 const html='<table><tbody><tr><td><a href="/?jcd=10&amp;hd=20261226">三国</a></td><td>中止<br>順延</td></tr></tbody><tbody><tr><td><a href="/?jcd=12&amp;hd=20261226">住之江</a></td><td>発売中</td></tr></tbody></table>';
 assert.deepEqual([...parse(html)],[[10,1]]);
 assert.equal(parse('<tr><td><a href="/?jcd=10">三国</a></td><td>順延の可能性</td></tr>').size,0);
 assert.equal(parse('<tr><td>中止順延</td></tr>').size,0);
});
test('Dec 26 Mikuni full-day cancellation preserves paid races and other dates',()=>{
 const date='2026-12-26';
 const race=(venue,n,day=date)=>({stadium_number:venue,race_number:n,date:day,result:{remarks:''}});
 const races=Object.fromEntries(Array.from({length:12},(_,i)=>[i+1,race(10,i+1)]));
 const other=race(12,1);
 apply({programs:{stadiums:{10:{races},12:{races:{1:other}}}}},date);
 assert.equal(Object.values(races).filter(r=>r.result.remarks.includes('中止')).length,12);
 assert.equal(other.result.remarks,'');
 const next=race(10,1,'2026-12-27');
 apply({programs:{stadiums:{10:{races:{1:next}}}}},'2026-12-27');
 assert.equal(next.result.remarks,'');
 const paid=race(10,1);paid.result.payouts={trifecta:[{amount:1000}]};
 apply({programs:{stadiums:{10:{races:{1:paid}}}}},date);
 assert.equal(paid.result.remarks,'');
});
