const test=require('node:test');
const assert=require('node:assert/strict');
const {parse,apply}=require('../lib/official-cancellations.cjs');
const day='2026-12-25';
test('explicit venue-specific cancellation notices only',()=>{
 const html='<table><tbody><tr><td><a href="/?jcd=24&amp;hd=20261225">大村</a></td><td>5R以降中止</td></tr></tbody><tbody><tr><td><a href="/?jcd=23&amp;hd=20261225">唐津</a></td><td>展示待ち</td></tr></tbody></table>';
 assert.deepEqual([...parse(html)],[[24,5]]);
 assert.equal(parse('<tr><td>5R以降中止</td></tr>').size,0);
});
test('known Dec 25 Omura correction covers 5-12 only; valid payouts preserved',()=>{
 const race=(stadium_number,race_number,date=day)=>({date,stadium_number,race_number,result:{remarks:''}});
 const races=Object.fromEntries(Array.from({length:12},(_,i)=>[i+1,race(24,i+1)]));
 const other=race(23,5);
 const data={programs:{stadiums:{24:{races},23:{races:{5:other}}}}};
 apply(data,day);
 assert.deepEqual(Object.values(races).filter(r=>/中止/.test(r.result.remarks)).map(r=>r.race_number),[5,6,7,8,9,10,11,12]);
 assert.equal(other.result.remarks,'');
 const paid=race(24,5);paid.result.payouts={trifecta:[{amount:1000}]};
 apply({programs:{stadiums:{24:{races:{5:paid}}}}},day);
 assert.equal(paid.result.remarks,'');
 const next=race(24,5,'2026-12-26');
 apply({programs:{stadiums:{24:{races:{5:next}}}}},'2026-12-26');
 assert.equal(next.result.remarks,'');
});
