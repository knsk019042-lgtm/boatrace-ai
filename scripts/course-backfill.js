"use strict";
// Bounded historical research data collection; no active forecasts or purchases.
const PREVIEW="https://boatrace-ai-git-course-research-v31-knsk019042-8293.vercel.app";
function allowedBase(value){
 if(value!==PREVIEW&&value!==PREVIEW+"/")throw Error("Use the designated Vercel preview origin only");
 return PREVIEW;
}
function yesterday(now=new Date()){
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
 return new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
}
function monthList(now=new Date()){
 const last=yesterday(now).slice(0,7),out=[];
 for(let d=new Date('2020-01-01T00:00:00Z');d.toISOString().slice(0,7)<=last;d.setUTCMonth(d.getUTCMonth()+1))out.push(d.toISOString().slice(0,7));
 return out;
}
function missingDates(body,month){
 if(body?.ok!==true||body.mode!=="inventory-both"||body.month!==month||!Array.isArray(body.missing)||body.missing.length>31)throw Error("Invalid inventory response");
 const d=body.missing;
 if(!Array.isArray(body.blocked)||body.blocked.some(x=>d.includes(x)))throw Error("Invalid blocked dates");
 if(new Set(d).size!==d.length||d.some(x=>typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x)||!x.startsWith(month+"-")||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x))throw Error("Invalid missing dates");
 return d.slice().sort();
}
function targetedWindow(from,to,latest){
 if(!from&&!to)return null;
 const valid=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!valid(from)||!valid(to)||from<'2020-01-01'||from>to||to>latest||Date.parse(to)-Date.parse(from)>365*86400000)throw Error("Invalid targeted archive range (maximum 366 days, through yesterday)");
 return {from,to};
}
async function execute({base,secret,bypass,limit=12,minutes=18,from="",to="",request=fetch,clock=()=>Date.now(),pause=ms=>new Promise(r=>setTimeout(r,ms)),log=console.log}){
 base=allowedBase(base);
 if(typeof secret!=="string"||secret.length<32)throw Error("Archive authorization is not configured");
 if(typeof bypass!=="string"||bypass.length!==32)throw Error("Preview automation authorization is not configured");
 if(!Number.isInteger(limit)||limit<1||limit>24||!Number.isInteger(minutes)||minutes<2||minutes>20)throw Error("Invalid batch limits");
 const start=clock(),deadline=start+minutes*60000,months=monthList(new Date(start)),latest=yesterday(new Date(start)),summary={attempted:0,verified:0,failed:[],unresolved:0,monthsScanned:0,blocked:[],halted:null};
 const target=targetedWindow(from,to,latest);
 if(target)summary.target=target;
 const expired=()=>clock()+75000>deadline;
 async function call(params){
  const query=Object.entries(params).map(([k,v])=>encodeURIComponent(k)+"="+encodeURIComponent(v)).join("&");
  const response=await request(base+"/api/cloud-daily?"+query,{method:"GET",headers:{Authorization:"Bearer "+secret,"x-vercel-protection-bypass":bypass,Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(75000)});
  if(!response.ok){const e=Error("HTTP "+response.status);e.status=response.status;throw e}
  return response.json();
 }
 const fatal=e=>[401,403,429,503].includes(e.status);
 const inventories=new Map();
 async function inventory(month){
  if(!inventories.has(month)){
   const body=await call({mode:"inventory-both",month}),dates=missingDates(body,month);
   summary.blocked.push(...body.blocked);
   if(dates.some(d=>d>latest||d<'2020-01-01'))throw Error("Date outside archive window");
   inventories.set(month,dates);summary.monthsScanned++;
  }
  return inventories.get(month);
 }
 async function save(day){
   summary.attempted++;
   try{
    const r=await call({mode:"fill-missing",date:day});
    if(r?.ok!==true||r.day!==day||r.rawSaved!==true||r.research?.verified!==true)throw Error("Verification not confirmed");
    summary.verified++;if(r.research.complete!==true)summary.unresolved++;
    log(day+" verified; research completeness: "+(r.research.complete===true?"complete":"partial"));
   }catch(e){
    summary.failed.push(day);log(day+" not verified");
    if(fatal(e)){summary.halted="Authorization, rate limit or configuration error";return}
   }
   await pause(1000);
 }
 if(!months.length||expired())return summary;
 if(target){
  outer:for(const month of months.filter(m=>m>=target.from.slice(0,7)&&m<=target.to.slice(0,7))){
   if(expired()||summary.attempted>=limit)break;
   let missing;
   try{missing=await inventory(month)}
   catch(e){summary.halted="Inventory unavailable: "+month;break}
   for(const day of missing.filter(d=>d>=target.from&&d<=target.to)){
    if(expired()||summary.attempted>=limit)break outer;
    await save(day);
    if(summary.halted)break outer;
   }
  }
  return summary;
 }
 // Preserve yesterday first, then backfill the oldest missing date.
 const latestMonth=latest.slice(0,7);
 let recent;
 try{recent=await inventory(latestMonth)}
 catch(e){summary.halted="Inventory unavailable: "+latestMonth;return summary}
 if(recent.includes(latest)&&!expired()){
  await save(latest);
  if(summary.halted)return summary;
 }
 outer:for(const month of months){
  if(expired()||summary.attempted>=limit)break;
  let missing;
  try{missing=await inventory(month)}
  catch(e){summary.halted="Inventory unavailable: "+month;break}
  for(const day of missing){
   if(day===latest)continue;
   if(expired()||summary.attempted>=limit)break outer;
   await save(day);
   if(summary.halted)break outer;
  }
 }
 return summary;
}
if(require.main===module){
 execute({base:process.env.SOL_ARCHIVE_BASE_URL,secret:process.env.SOL_ARCHIVE_CRON_SECRET,bypass:process.env.VERCEL_AUTOMATION_BYPASS_SECRET,limit:Number(process.env.SOL_BACKFILL_LIMIT||12)})
 .then(x=>{console.log(JSON.stringify(x));if(x.halted||x.failed.length)process.exitCode=1})
 .catch(()=>{console.error("Backfill stopped: check configured origin, credentials, and limits.");process.exitCode=1});
}
module.exports={allowedBase,yesterday,monthList,missingDates,targetedWindow,execute};
