const crypto=require('node:crypto');
const {isDeepStrictEqual:same}=require('node:util');
const {getServices}=require('../server/firebase.cjs');
const {validateBank}=require('../server/learning.cjs');
const bank=require('../server/numeros-300.json');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(process.env.VERCEL_ENV!=='production'||req.method!=='POST'||Date.now()>1797258617406||crypto.createHash('sha256').update(req.headers['x-publish-key']||'').digest('hex')!=='ed8cc42e42719caa2c21856c9217ec9becc349c405c452a4ef75baa28070961f')return res.status(404).end();
 let stage='validate';
 try{
  validateBank(bank);
  const db=getServices(),path='banks/soma';
  stage='read';
  const old=await db.get(path);
  if(!same(old,bank)){
   if(old && !['numeros-c1-300-revisao','base-v1'].includes(old.version) && old.questions?.length!==150)return res.status(409).json({version:old.version,count:old.questions?.length});
   stage='replace';
   await db.transaction(path,current=>{if(!same(current,old)&&!same(current,bank))throw Error('conflict'); return bank});
  }
  stage='verify';
  const saved=await db.get(path);
  return res.status(same(saved,bank)?200:500).json({stage,oldCount:old?.questions?.length??0,version:saved?.version,count:saved?.questions?.length,exact:same(saved,bank)});
 }catch(e){return res.status(500).json({stage,code:e.code||'failed'})}
};