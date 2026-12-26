// Official cancellation notices are positive evidence; unavailable pages never imply cancellation.
// Source for the confirmed historical correction: https://www.boatrace.jp/owpc/pc/race/index?hd=20261225
// 2026-12-26: official race index and Mikuni venue site confirm full-day weather postponement.
const confirmed = new Map([['2026-12-25',new Map([[24,5],[15,9]])],['2026-12-26',new Map([[10,1]])]]);
const clean = html => html.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').replace(/\s+/g,'').normalize('NFKC');
function parse(html){
  const out=new Map();
  // A single venue's table row/group must contain both its explicit status and a venue link.
  const groups=[...html.matchAll(/<tbody\b[^>]*>[\s\S]*?<\/tbody>/gi),...html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)];
  for(const [group] of groups){
    const ids=new Set([...group.matchAll(/(?:[?&]|&amp;)jcd=(\d{1,2})(?=[&"'\s#]|$)/gi)].map(m=>Number(m[1])).filter(n=>n>=1&&n<=24));
    if(ids.size!==1)continue;
    const t=clean(group), match=/(1[0-2]|[1-9])R以降(?:発売)?中止/.exec(t);
    const postponed=[...group.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].some(m=>clean(m[1])==='中止順延');
    const from=match?Number(match[1]):(/全(?:レース|R)(?:発売)?中止|開催中止/.test(t)||postponed)?1:null;
    if(from!==null){const id=[...ids][0];out.set(id,Math.min(out.get(id)??13,from));}
  }
  return out;
}
async function notices(day){
  const url='https://www.boatrace.jp/owpc/pc/race/index?hd='+day.replaceAll('-','');
  try{
    const r=await fetch(url,{signal:AbortSignal.timeout(4000),redirect:'error',headers:{Accept:'text/html','Cache-Control':'no-cache'}});
    if(r.ok&&(r.headers.get('content-type')||'').includes('text/html')){
      const html=await r.text(), date=day.split('-').map(Number);
      if(html.length<2500000&&clean(html).includes(date[1]+'月'+date[2]+'日のレース情報')){
        const old=confirmed.get(day)||new Map();
        for(const [id,from] of parse(html))old.set(id,Math.min(old.get(id)??13,from));
        if(old.size)confirmed.set(day,old);
      }
    }
  }catch(e){/* retain only previously confirmed notices */}
  return confirmed.get(day)||new Map();
}
function apply(data,day,marks=confirmed.get(day)||new Map()){
  for(const [id,venue] of Object.entries(data?.programs?.stadiums||{})){
    for(const [key,r] of Object.entries(venue.races||{})){
      const from=marks.get(Number(r.stadium_number??id)),n=Number(r.race_number??key);
      if(r.date?.slice(0,10)!==day||!from||n<from||n>12)continue;
      // Official cancellation overrides a stale program, but never a posted winning payout.
      if(r.result?.payouts?.trifecta?.some?.(p=>Number(p.amount)>0))continue;
      r.result={...r.result,remarks:[r.result?.remarks,'公式開催情報：中止'].filter(Boolean).join(' '),payouts:{},racers:{}};
    }
  }
  return data;
}
module.exports={parse,notices,apply};
