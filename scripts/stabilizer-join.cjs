// Research only: join reviewed official labels to locally downloaded OpenAPI daily files.
// No network access, predictions, or automatic classification of missing labels.
const int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
const dateOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const key=(d,v,r)=>[d,v,r].join('/');
const official=(d,v,r,type)=>'https://www.boatrace.jp/owpc/pc/race/'+type+'?hd='+d.replaceAll('-','')+'&jcd='+String(v).padStart(2,'0')+'&rno='+r;
const st=v=>typeof v==='number'&&Number.isFinite(v)&&v>=-1&&v<=1?Math.round(v*100):null;
const num=(v,a,b)=>int(v,a,b)?v:null;
function merge(days,labels){
 const lm=new Map(),seen=new Set(),rows=[],diagnostics={total:0,unsettled:0,identityMismatch:0,invalidST:0,unknownLabel:0,missingWeather:0,missingCourse:0,incident:0,matchedLabels:0,unusedLabels:0};
 for(const x of labels){
  if(!dateOK(x.date)||!int(x.venue,1,24)||!int(x.race,1,12)||!['present','absent-display'].includes(x.label)||x.resultUrl!==official(x.date,x.venue,x.race,'raceresult')||(x.label==='absent-display'&&x.previewUrl!==official(x.date,x.venue,x.race,'beforeinfo'))||!dateOK(x.reviewedOn))throw Error('invalid reviewed label');
  const k=key(x.date,x.venue,x.race);if(lm.has(k))throw Error('duplicate label '+k);lm.set(k,x);
 }
 for(const data of days){
  if(!data?.programs?.stadiums||typeof data.programs.stadiums!=='object')throw Error('invalid daily input');
  for(const [v,venue] of Object.entries(data.programs.stadiums))for(const [n,r] of Object.entries(venue.races||{})){
   if(!dateOK(r.date)||!int(r.stadium_number,1,24)||!int(r.race_number,1,12)||r.stadium_number!==Number(v)||r.race_number!==Number(n))throw Error('invalid race key');
   const k=key(r.date,r.stadium_number,r.race_number);if(seen.has(k))throw Error('duplicate race '+k);seen.add(k);diagnostics.total++;
   const a=r.result||{},b=r.preview||{},p=Array.from({length:6},(_,i)=>a.racers?.[i+1]);
   const ranks=p.map(x=>x?.place_number);
   if(/中止|不成立|同着|返還/.test(a.remarks||'')||(a.refunds||[]).length||![1,2,3].every(n=>ranks.filter(x=>x===n).length===1)){diagnostics.unsettled++;continue}
   if(p.some((x,i)=>!int(x?.number,1,99999)||x.entry_number!==i+1||r.racers?.[i+1]?.number!==x.number)||new Set(p.map(x=>x.number)).size!==6){diagnostics.identityMismatch++;continue}
   const starts=p.map(x=>st(x.start_timing));if(starts.some(x=>x===null||x<0)){diagnostics.invalidST++;continue}
   const label=lm.get(k),distance=num(r.distance,1,3000);
   const wind=num(a.wind_speed,0,50),wave=num(a.wave_height,0,100),dir=num(a.wind_direction_number,1,16);
   const courses=p.map(x=>num(x.course_number,1,6)),courseOK=courses.every(x=>x!==null)&&new Set(courses).size===6;
   const incident=ranks.some(x=>!int(x,1,6));
   if(!label)diagnostics.unknownLabel++;else diagnostics.matchedLabels++;
   if(wind===null||wave===null||dir===null||distance===null)diagnostics.missingWeather++;
   if(!courseOK)diagnostics.missingCourse++;if(incident)diagnostics.incident++;
   rows.push({date:r.date,venue:r.stadium_number,race:r.race_number,distance,label:label?.label||'unknown',evidence:label||null,wind,wave,windDirection:dir===null?null:String(dir),winner:ranks.indexOf(1)+1,winningCourse:courseOK?courses[ranks.indexOf(1)]:null,method:a.technique_number??null,settled:true,incident,boats:p.map((x,i)=>({id:x.number,lane:i+1,course:courseOK?courses[i]:null,st:starts[i],exhibitionST:st(b.racers?.[i+1]?.start_timing),exhibitionCourse:num(b.racers?.[i+1]?.course_number,1,6),rank:ranks[i]??null,grade:r.racers?.[i+1]?.rank_number??null}))});
  }
 }
 diagnostics.unusedLabels=[...lm.keys()].filter(k=>!rows.some(r=>key(r.date,r.venue,r.race)===k)).length;
 return {diagnostics,rows};
}
module.exports={merge,official};
if(require.main===module){
 const fs=require('node:fs');const args=process.argv.slice(2);
 if(args.length<2)throw Error('Usage: node scripts/stabilizer-join.cjs labels.json day1.json [day2.json ...]');
 const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
 console.log(JSON.stringify(merge(args.slice(1).map(read),read(args[0])),null,2));
}
