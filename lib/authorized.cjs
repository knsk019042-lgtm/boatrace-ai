const {timingSafeEqual}=require('node:crypto');
function authorized(header,secret){
  if(typeof secret!=='string'||secret.length<32||typeof header!=='string')return false;
  const a=Buffer.from(header),b=Buffer.from('Bearer '+secret);
  return a.length===b.length&&timingSafeEqual(a,b);
}
module.exports=authorized;
