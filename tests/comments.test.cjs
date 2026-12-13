const test=require('node:test');
const assert=require('node:assert/strict');
const {extract}=require('../api/comments.js');
const ids=['1234','2345','3456','4567','5678','6789'],names=['架空太郎','架空次郎','架空三郎','架空四郎','架空五郎','架空六郎'];
const table=rows=>'<table><tr><th>登録番号・選手名</th><th>モーター評価</th><th>選手コメント</th><th>履歴</th></tr>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</table>';
const row=(...identity)=>[...identity,'普通','架空のコメントです。','履歴'];
test('Karatsu supports combined and split identity fields',()=>{
 for(const identity of [['1234/A1 架空太郎'],['1234','A1','架空 太郎'],['１２３４／Ａ１','架空太郎']]){
 assert.deepEqual(extract(table([row(...identity)]),23,ids,names),[{id:'1234',name:'架空太郎',comment:'架空のコメントです。'}]);
 }
});
test('Karatsu rejects incorrect identity, missing comments, conflicting duplicates',()=>{
 assert.deepEqual(extract(table([row('1234/A1 架空次郎'),row('9999/A1 架空太郎'),['1234/A1 架空太郎','普通','未掲載','履歴']]),23,ids,names),[]);
 assert.deepEqual(extract(table([row('1234/A1 架空太郎'),['1234/A1 架空太郎','普通','別のコメント','履歴']]),23,ids,names),[]);
});
test('Ashiya parsing unchanged',()=>{
 assert.deepEqual(extract(table([['1234','架空太郎','A1','架空のコメントです。']]),21,ids,names),[{id:'1234',name:'架空太郎',comment:'架空のコメントです。'}]);
});
