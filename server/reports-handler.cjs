'use strict';
const {report}=require('./reports.cjs');
const {ApiError,key}=require('./learning.cjs');
const PORTAL='https://www.nexuscnd.com.br';
function reportsHandler(getServices){
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Origin');
    const origin=req.headers.origin;
    if(origin===PORTAL){
      res.setHeader('Access-Control-Allow-Origin',PORTAL);
      res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers','Authorization, Accept');
    }
    try{
      if(origin&&origin!==PORTAL)throw new ApiError(403,'Origem não permitida.');
      if(req.method==='OPTIONS'){res.statusCode=204;res.end();return;}
      if(req.method!=='GET')throw new ApiError(405,'Use GET.');
      const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
      if(!token||token.length>8192)throw new ApiError(401,'Entre novamente no Nexus.');
      const services=getServices();
      let claims;
      try{claims=await services.auth.verifyIdToken(token,true);}catch{throw new ApiError(401,'Sessão inválida. Entre novamente no Nexus.');}
      if(!key(claims.uid))throw new ApiError(403,'Conta incompatível.');
      const url=new URL(req.url,'https://local.invalid');
      const match=url.pathname.match(/^\/api\/math\/reports\/student\/([A-Za-z0-9_-]{1,128})\/?$/);
      if(!match&&!/^\/api\/math\/reports\/overview\/?$/.test(url.pathname))throw new ApiError(404,'Relatório não encontrado.');
      const data=await report(services,claims,url,match?.[1]);
      res.status(200).json(data);
    }catch(e){res.status(e instanceof ApiError?e.status:500).json({error:e instanceof ApiError?e.message:'Não foi possível consultar os dados do relatório.'});}
  };
}
module.exports={reportsHandler};