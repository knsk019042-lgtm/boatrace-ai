'use strict';
// Lossless array representation, for trusted offline test snapshots only.
const packGroups=(groups,fn)=>groups.map(([id,rows])=>[id,rows.map(fn)]);
const unpackGroups=(groups,fn)=>groups.map(([id,rows])=>[id,rows.map(x=>fn(x,id))]);
function pack(s){
 if(s.version!=='research-model-state-v1')throw Error('invalid version');
 const ctx=x=>[x.k,x.st,x.dn,x.p.w,x.p.d,x.p.h,x.actual.w,x.actual.d,x.actual.h];
 return {...s,version:'research-model-packed-v1',habit:{...s.habit,prof:{...s.habit.prof,players:packGroups(s.habit.prof.players,x=>[x.c,x.p,x.st,x.ex,x.f])}},context:{...s.context,players:packGroups(s.context.players,ctx)},displayPlayers:s.displayPlayers===null?null:packGroups(s.displayPlayers,ctx),recent:s.recent.map(([k,r])=>[k,r.date,r.close,r.items.map(x=>[x.id,x.st,x.place])])};
}
function unpack(s){
 if(s.version!=='research-model-packed-v1')throw Error('invalid version');
 const ctx=(a,id)=>{const [date,v]=a[0].split('/');return {k:a[0],id,date,v:Number(v),dn:a[2],st:a[1],p:{w:a[3],d:a[4],h:a[5]},actual:{w:a[6],d:a[7],h:a[8]}}};
 return {...s,version:'research-model-state-v1',habit:{...s.habit,prof:{...s.habit.prof,players:unpackGroups(s.habit.prof.players,a=>({c:a[0],p:a[1],st:a[2],ex:a[3],f:a[4]}))}},context:{...s.context,players:unpackGroups(s.context.players,ctx)},displayPlayers:s.displayPlayers===null?null:unpackGroups(s.displayPlayers,ctx),recent:s.recent.map(([k,date,close,items])=>[k,{date,close,items:items.map(a=>({id:a[0],st:a[1],place:a[2]}))}])};
}
module.exports={pack,unpack};
