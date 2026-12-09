module.exports = function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET') return res.status(405).json({error:'GET only'});
  const url=(process.env.SUPABASE_URL||'').trim(),key=(process.env.SUPABASE_PUBLISHABLE_KEY||'').trim();
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return res.status(503).json({error:'Supabase URL or publishable key is not configured correctly'});
  return res.status(200).json({url:url.replace(/\/$/,''),key});
};