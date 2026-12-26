const exhibition = require('../lib/official-exhibition.cjs');
const cancellations = require('../lib/official-cancellations.cjs');
const schedule = require('../lib/official-schedule.cjs');
module.exports = async function handler(req, res) {
  if (req.query?.mode === 'official-exhibition') return exhibition(req, res);
  if (req.method !== 'GET') return res.status(405).json({error:'GET only'});
  const d = req.query.date;
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d>today || Number.isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0,10)!==d) return res.status(400).json({error:'Invalid date'});
  if(req.query?.mode==='official-schedule') {
    if(d!==today)return res.status(400).json({error:'Current date only'});
    return schedule.handler(req,res,d);
  }
  const base='https://boatraceopenapi.github.io';
  const dated=`/v1/${d.slice(0,4)}/${d.replaceAll('-','')}.json`;
  const oldYear=Number(d.slice(0,4))<Number(today.slice(0,4))-1;
  const paths=d===today?['/api/v1/today.json','/api'+dated]:oldYear?['/api-archive'+dated,'/api'+dated]:['/api'+dated,'/api-archive'+dated,'/api-mirror'+dated];
  for(const path of paths){
    try{
      const upstream=await fetch(base+path,{signal:AbortSignal.timeout(6500),redirect:'error'});
      if(!upstream.ok) continue;
      const data=await upstream.json();
      const stadiums=data?.programs?.stadiums;
      if(!stadiums || typeof stadiums!=='object') continue;
      const races=Object.values(stadiums).flatMap(v=>Object.values(v.races||{}));
      if(!races.length||!races.every(r=>typeof r.date==='string'&&r.date.slice(0,10)===d)) continue;
      res.setHeader('Cache-Control','no-store');
      if(d===today) await cancellations.notices(d);
      return res.status(200).json(cancellations.apply(data,d));
    }catch(e){ /* fall back only to the fixed upstream host */ }
  }
  return res.status(502).json({error:'Upstream data unavailable for selected date'});
};
