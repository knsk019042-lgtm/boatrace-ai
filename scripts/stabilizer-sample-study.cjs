// Descriptive research only. Run: node scripts/stabilizer-sample-study.cjs [optional normalized JSON array].
// Official race result and beforeinfo URLs: hd=YYYYMMDD, jcd=24, rno=1..8.
// "absent-display" means no stabilizer label on both complete pages, not an explicit negative.
// ST stored in hundredths of a second; boat numbers are not assumed to be entry courses.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const sample=[
 ['2025-12-26',1,'present',5,4,3,'まくり',[4289,4938,4791,4240,4501,4447],[12,10,16,10,13,12]],
 ['2025-12-26',2,'present',6,5,1,'逃げ',[4011,4927,4642,3611,4519,5193],[19,25,15,11,8,16]],
 ['2025-12-26',3,'present',6,5,1,'抜き',[3334,3435,4286,4478,5218,4183],[10,6,10,12,13,16]],
 ['2025-12-26',4,'present',6,5,1,'逃げ',[4243,4017,3618,5129,4758,5205],[25,22,23,50,40,40]],
 ['2025-12-27',1,'absent-display',3,2,3,'抜き',[4891,4183,4884,4627,5205,3334],[12,14,10,18,22,20]],
 ['2025-12-27',2,'absent-display',3,2,1,'逃げ',[5188,4243,4443,5213,3618,4773],[19,18,24,23,24,22]],
 ['2025-12-27',3,'absent-display',3,2,4,'まくり差し',[5013,5218,4764,4208,4286,5045],[18,14,31,15,18,34]],
 ['2025-12-27',4,'absent-display',3,2,2,'差し',[3611,4289,5129,4642,4536,4758],[23,16,24,22,25,25]],

 ['2025-12-26',5,'present',7,6,2,'差し',[4773,4373,5188,4845,4891,4123],[26,25,28,30,32,33]],
 ['2025-12-26',6,'present',6,5,2,'まくり',[4764,4884,4900,4289,3999,5281],[20,12,26,22,26,40]],
 ['2025-12-27',5,'absent-display',4,3,2,'差し',[4845,4011,3999,4927,4447,4478],[20,22,20,23,21,18]],
 ['2025-12-27',6,'absent-display',3,2,4,'まくり差し',[5281,4240,4519,4017,4791,4884],[20,20,16,22,27,24]],

 ['2025-12-26',7,'present',5,4,2,'差し',[4791,4536,4208,4443,5045,3611],[21,19,21,25,21,18]],
 ['2025-12-26',8,'present',5,4,3,'まくり',[4627,4447,4478,4011,5013,5129],[20,25,17,15,12,23]],
 ['2025-12-27',7,'absent-display',2,1,1,'逃げ',[5205,4501,5045,4123,4443,4938],[18,16,20,23,20,15]],
 ['2025-12-27',8,'absent-display',2,1,1,'逃げ',[4900,4758,5193,3334,5188,4208],[11,15,17,23,22,24]]
].map(([date,race,label,wind,wave,winner,method,ids,st])=>({date,race,venue:24,distance:1800,label,wind,wave,winner,method,settled:true,incident:date==='2025-12-26'&&race===4,boats:ids.map((id,i)=>({id,lane:i+1,st:st[i]}))}));
const mean=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
function study(rows){
 const seen=new Set(),groups={present:[], 'absent-display':[]},players=new Map();
 let excluded=0,unknown=0;
 for(const r of rows){
  const k=[r.date,r.venue,r.race].join('/');
  if(seen.has(k))throw Error('duplicate race: '+k);seen.add(k);
  if(!r.settled){excluded++;continue}
  if(!Object.hasOwn(groups,r.label)){unknown++;continue}
  if(!Array.isArray(r.boats)||r.boats.length!==6||new Set(r.boats.map(b=>b.id)).size!==6||new Set(r.boats.map(b=>b.lane)).size!==6||!r.boats.every(b=>Number.isInteger(b.id)&&Number.isInteger(b.lane)&&b.lane>=1&&b.lane<=6&&Number.isInteger(b.st)&&b.st>=0&&b.st<=100)||!r.boats.some(b=>b.lane===r.winner)){excluded++;continue}
  groups[r.label].push(r);
  for(const b of r.boats){const key=[r.venue,r.distance,b.id].join('/');if(!players.has(key))players.set(key,{present:[], 'absent-display':[]});players.get(key)[r.label].push(b.st);}
 }
 const summary=Object.fromEntries(Object.entries(groups).map(([k,rs])=>[k,{races:rs.length,boats:rs.length*6,meanSTSeconds:rs.length?mean(rs.flatMap(r=>r.boats.map(b=>b.st)))/100:null,boat1Wins:rs.filter(r=>r.winner===1).length,incidentRaces:rs.filter(r=>r.incident).length}]));
 const paired=[...players.entries()].filter(([,g])=>g.present.length&&g['absent-display'].length).map(([key,g])=>({key,nPresent:g.present.length,nAbsentDisplay:g['absent-display'].length,deltaSeconds:(mean(g.present)-mean(g['absent-display']))/100}));
 return {summary,excluded,unknown,paired,warning:'Descriptive only: weather, day and course not adjusted; no ability classifications or predictive use.'};
}
if(require.main===module){const rows=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')):sample;const result=study(rows);if(!process.argv[2]){assert.equal(result.summary.present.races,8);assert.equal(result.summary['absent-display'].boat1Wins,3);assert.equal(result.summary['absent-display'].races,8);assert.equal(result.summary.present.boat1Wins,3);assert.ok(result.paired.length>=12);assert.equal(study([{...sample[0],settled:false}]).excluded,1);assert.equal(study([{...sample[0],label:'unknown'}]).unknown,1);assert.throws(()=>study([sample[0],sample[0]]));}console.log(JSON.stringify(result,null,2));}
module.exports={study,sample};
