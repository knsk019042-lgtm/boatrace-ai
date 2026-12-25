'use strict';
const handler=require('../../api/races.js');
module.exports=async function(req,res){
  if(req.method!=='GET')return res.status(405).json({error:'GET only'});
  if(req.query?.mode)return res.status(400).json({error:'Unsupported mode'});
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(req.query?.date!==today)return res.status(400).json({error:'Current day only'});
  const status=res.status.bind(res);
  res.status=function(code){
    if(code===200)res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=15');
    return status(code);
  };
  return handler(req,res);
};
