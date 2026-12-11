"use strict";
// Shared server-side research archive format; no active forecast or purchase integration.
function compactRace(r,day){
  const z=r?.result;
  if(r?.date!==day||!z||(z.refunds!==undefined&&(!Array.isArray(z.refunds)||z.refunds.length))||/同着|返還|不成立|中止/.test(z.remarks||""))return null;
  const v=Number(r.stadium_number),race=Number(r.race_number);
  if(!Number.isInteger(v)||v<1||v>24||!Number.isInteger(race)||race<1||race>12)return null;
  const boats=[];
  for(let i=1;i<=6;i++){
    const a=r.racers?.[i],b=z.racers?.[i],id=String(b?.number??a?.number??"");
    if(!/^\d{4}$/.test(id)||a?.number!=null&&String(a.number)!==id||!Number.isInteger(b?.course_number)||b.course_number<1||b.course_number>6||!Number.isInteger(b?.place_number)||b.place_number<1||b.place_number>6)return null;
    boats.push({id,c:b.course_number,p:b.place_number,st:typeof b.start_timing==="number"&&b.start_timing>=0&&b.start_timing<=1?b.start_timing:null});
  }
  if(["id","c","p"].some(k=>new Set(boats.map(b=>b[k])).size!==6))return null;
  const t=Number.isInteger(z.technique_number)&&z.technique_number>=1&&z.technique_number<=6?z.technique_number:null;
  const order=boats.slice().sort((a,b)=>a.p-b.p).map(b=>b.c);
  const legacy=z.refunds===undefined;
  if(legacy){const trifecta=z.payouts?.trifecta,expected=[1,2,3].map(p=>boats.find(b=>b.p===p)).map(b=>Object.values(z.racers).findIndex(x=>x.course_number===b.c)+1).join("-");if(t===null||!Array.isArray(trifecta)||trifecta.length!==1||trifecta[0]?.combination!==expected||!(Number(trifecta[0]?.amount)>0))return null;}
  return {v,race,t,legacy,boats:boats.sort((a,b)=>a.c-b.c),order};
}
function diagnoseRace(r,day){
 const z=r?.result,labels={7:"妨害失格",8:"エンスト失格",9:"転覆失格",10:"落水失格",11:"沈没失格",12:"不完走失格",13:"失格",14:"フライング",15:"出遅れ",16:"欠場"};
 if(Array.isArray(z?.refunds)&&z.refunds.length)return {excluded:true,why:"返還"};
 const remark=String(z?.remarks||"").match(/同着|返還|中止|不成立/);
 if(remark)return {excluded:true,why:remark[0]};
 if(/中止|順延/.test(r.day_number_source||""))return {excluded:true,why:"中止・順延"};
 if(!z)return {why:"結果なし"};
 if(!z.racers)return {why:"選手結果なし"};
 const reasons=[],abnormal=[],ids=[],courses=[],places=[];
 if(z.refunds!==undefined&&!Array.isArray(z.refunds))reasons.push("返還情報の形式不明");
 for(let i=1;i<=6;i++){
  const a=r.racers?.[i],b=z.racers?.[i];if(!b){reasons.push(i+"号艇:結果なし");continue}
  const id=String(b.number??a?.number??"");
  if(!/^\d{4}$/.test(id)||a?.number!=null&&String(a.number)!==id)reasons.push(i+"号艇:登録番号不一致");else ids.push(id);
  if(Object.hasOwn(labels,b.place_number)&&Number.isInteger(b.place_number)){abnormal.push(labels[b.place_number]);continue}
  if(!Number.isInteger(b.place_number)||b.place_number<1||b.place_number>6)reasons.push(i+"号艇:着順="+String(b.place_number??"欠損"));else places.push(b.place_number);
  if(!Number.isInteger(b.course_number)||b.course_number<1||b.course_number>6)reasons.push(i+"号艇:進入="+String(b.course_number??"欠損"));else courses.push(b.course_number);
 }
 if(abnormal.length)return {excluded:true,why:[...new Set(abnormal)].join("・")};
 if(new Set(ids).size!==ids.length)reasons.push("登録番号重複");
 if(new Set(courses).size!==courses.length)reasons.push("進入コース重複");
 if(new Set(places).size!==places.length)reasons.push("着順重複");
 if(reasons.length)return {why:reasons.join("、")};
 if(!Number.isInteger(z.technique_number)||z.technique_number<1||z.technique_number>6)return {why:"決まり手不明"};
 if(z.refunds===undefined)return {why:"旧形式:払戻と着順の照合不一致"};
 return {why:"その他の検証不一致"};
}
function pack(data,day){const s=data?.programs?.stadiums;if(!s||typeof s!=="object")throw Error("統合API形式ではありません");const rs=Object.values(s).flatMap(v=>Object.values(v.races||{}));if(!rs.length||rs.length>288||rs.some(r=>r.date!==day))throw Error("日付・件数不一致");const map=new Map(),seen=new Set(),issues=[],excludedReasons={};let excluded=0;for(const r of rs){const k=Number(r.stadium_number)+"/"+Number(r.race_number);if(seen.has(k))throw Error("重複レース");seen.add(k);const x=compactRace(r,day);if(x)map.set(k,x);if(x?.t!=null)continue;const d=diagnoseRace(r,day);if(d.excluded){excluded++;excludedReasons[d.why]=(excludedReasons[d.why]||0)+1;continue}issues.push({key:k,why:d.why});}return {day,rows:[...map.values()],sourceCount:rs.length,excluded,excludedReasons,issues,diagnosticVersion:2,complete:issues.length===0}}

module.exports={compactRace,diagnoseRace,pack};
