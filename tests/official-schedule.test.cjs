const test=require('node:test');
const assert=require('node:assert/strict');
const {parse}=require('../lib/official-schedule.cjs');
const day='2026-12-26';
const times=['16:28','16:49','17:15','18:03','18:23','18:43','19:03','19:23','19:43','20:03','20:23','20:45'];
const fixture=(values=times,date='20261226',venue=24)=>'<table><tr><th>レース</th>'+values.map((_,i)=>'<th><a href="/owpc/pc/race/racelist?hd='+date+'&amp;jcd='+venue+'&amp;rno='+(i+1)+'">'+(i+1)+'R</a></th>').join('')+'</tr><tr><th>締切予定時刻</th>'+values.map(t=>'<td><span>'+t+'</span></td>').join('')+'</tr></table>';
test('reads official changed times by race number',()=>{const out=parse(fixture(),day,24);assert.equal(out[4],'18:03');assert.equal(out[6],'18:43');assert.equal(out[7],'19:03');assert.equal(out[12],'20:45');});
test('rejects mismatched day and venue and invalid times',()=>{assert.equal(parse(fixture(times,'20261225'),day,24),null);assert.equal(parse(fixture(times,'20261226',23),day,24),null);assert.equal(parse(fixture(times.map((x,i)=>i===3?'29:10':x)),day,24),null);});
test('does not infer a deadline for cancelled or blank cells',()=>{const out=parse(fixture(times.map((x,i)=>i===6?'中止':i===7?'-':x)),day,24);assert.equal(out[7],undefined);assert.equal(out[8],undefined);assert.equal(out[6],'18:43');});
test('does not accept a table with mismatched race-number headers',()=>{assert.equal(parse(fixture().replace('>2R<','>3R<'),day,24),null);});

test('relative race links and empty extra label cells preserve identity',()=>{
 const html=fixture().replaceAll('/owpc/pc/race/racelist?','?').replaceAll('&amp;','&#38;').replace('レース</th>','レース</th><td>&nbsp;</td>').replace('締切予定時刻</th>','締切予定時刻</th><td></td>');
 assert.equal(parse(html,day,24)[7],'19:03');
 assert.equal(parse(html,day,23),null);
});
test('ambiguous extra nonempty label cells rejected',()=>{assert.equal(parse(fixture().replace('レース</th>','レース</th><td>別情報</td>'),day,24),null);});

test('official requests have bounded longer timeout and retry cooldown',()=>{
 const {timeoutMs,retryDelayMs}=require('../lib/official-schedule.cjs');
 assert.equal(timeoutMs,12000);assert.equal(retryDelayMs,30000);
});
