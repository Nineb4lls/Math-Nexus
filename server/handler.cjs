'use strict';
const {randomBytes,createHash,timingSafeEqual}=require('node:crypto');
const {PLANETS,ApiError,requireValue,key,startAttempt,submitAnswer,publicJourney}=require('./learning.cjs');
const {builtInBank}=require('./planet-banks.cjs');
const PORTAL='https://www.nexuscnd.com.br';
const COOKIE='__Host-math_session';
const token=()=>randomBytes(32).toString('base64url');
const hash=value=>createHash('sha256').update(value).digest('hex');
const challenge=value=>createHash('sha256').update(value).digest('base64url');
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const opaque=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
function trailingErrors(responses){
  let count=0;
  for(let i=responses.length-1;i>=0&&!responses[i].correct;i--)count++;
  return count;
}
function createHandler({getServices,origin='https://math-nexus-ten.vercel.app',now=Date.now}){
  return async function handler(req,res){
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
    const route=new URL(req.url,'https://local.invalid').pathname;
    const launch=route==='/api/math/launch',incoming=req.headers.origin;
    if(launch&&incoming===PORTAL){res.setHeader('Access-Control-Allow-Origin',PORTAL);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');}
    const send=(status,value)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));};
    try{
      if(req.method==='OPTIONS'){requireValue(launch&&incoming===PORTAL,403,'Origem não permitida.');res.statusCode=204;res.end();return;}
      const methods={'/api/math/launch':'POST','/api/math/session/exchange':'POST','/api/math/session':'GET','/api/math/journey':'GET','/api/math/attempts':'POST','/api/math/answers':'POST','/api/math/logout':'POST'};
      methods['/api/math/reset-challenge']='POST';methods['/api/math/outfit']='POST';methods['/api/math/lesson-video']='POST';
      requireValue(methods[route],404,'Rota não encontrada.');requireValue(req.method===methods[route],405,'Método não permitido.');
      if(req.method==='POST')requireValue(incoming===(launch?PORTAL:origin),403,'Origem não permitida.');
      else requireValue(!incoming||incoming===origin,403,'Origem não permitida.');
      let body={};
      if(req.method==='POST'){
        requireValue((req.headers['content-type']||'').split(';')[0]==='application/json',415,'Use JSON.');
        const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body??{});
        requireValue(Buffer.byteLength(raw)<=16384,413,'Requisição muito grande.');
        try{body=JSON.parse(raw);}catch{throw new ApiError(400,'JSON inválido.');}
        requireValue(body&&typeof body==='object'&&!Array.isArray(body),400,'Dados inválidos.');
      }
      const services=getServices();
      if(launch){
        const bearer=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
        requireValue(bearer&&bearer.length<8192&&opaque(body.challenge),400,'Autorização inválida.');
        let claims;try{claims=await services.auth.verifyIdToken(bearer,true);}catch{throw new ApiError(401,'Entre novamente pelo Nexus.');}
        requireValue(key(claims.uid),403,'Conta incompatível.');
        await services.profile(claims.uid,{email:claims.email,emailVerified:claims.email_verified});
        const time=now();
        await services.transaction('security/launchLimits/'+claims.uid,current=>{
          const limit=current&&time-current.start<60000?current:{start:time,count:0};
          requireValue(limit.count<20,429,'Aguarde um minuto antes de abrir novamente.');limit.count++;return limit;
        });
        const code=token();await services.set('security/launchCodes/'+hash(code),{uid:claims.uid,authTime:claims.auth_time*1000,challenge:body.challenge,expiresAt:time+60000,used:false});
        send(200,{code});return;
      }
      if(route==='/api/math/session/exchange'){
        requireValue(opaque(body.code)&&opaque(body.verifier),400,'Abra o Math pelo Nexus.');
        const grant=await services.transaction('security/launchCodes/'+hash(body.code),current=>{
          requireValue(current&&!current.used&&current.expiresAt>now()&&equal(current.challenge,challenge(body.verifier)),401,'Link expirado ou inválido. Abra o Math pelo Nexus.');
          return {...current,used:true};
        });
        const time=now(),secret=token(),csrfToken=token();
        const user=await services.auth.getUser(grant.uid);
        requireValue(!user.disabled&&(!user.tokensValidAfterTime||Date.parse(user.tokensValidAfterTime)<=grant.authTime),401,'Conta indisponível.');
        const student=await services.profile(grant.uid,user);
        const embedded=body.embedded===true;
        await services.set('security/sessions/'+hash(secret),{uid:grant.uid,csrfToken,embedded,createdAt:time,expiresAt:time+8*3600000});
        if(embedded){send(200,{student,csrfToken,frameToken:secret});return;}
        res.setHeader('Set-Cookie',`${COOKIE}=${secret}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=28800`);
        send(200,{student,csrfToken});return;
      }
      const bearer=req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
      const secret=bearer||(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
      requireValue(opaque(secret),401,'Entre novamente pelo Nexus.');
      const session=await services.get('security/sessions/'+hash(secret));
      requireValue(session&&session.expiresAt>now()&&(session.embedded===true)===Boolean(bearer),401,'Entre novamente pelo Nexus.');
      const user=await services.auth.getUser(session.uid);
      requireValue(!user.disabled&&(!user.tokensValidAfterTime||Date.parse(user.tokensValidAfterTime)<=session.createdAt),401,'Entre novamente pelo Nexus.');
      const student=await services.profile(session.uid,user);
      if(req.method==='POST')requireValue(equal(req.headers['x-math-csrf'],session.csrfToken),403,'Sessão inválida. Reabra o Math.');
      if(route==='/api/math/session'){send(200,{student,csrfToken:session.csrfToken});return;}
      if(route==='/api/math/logout'){
        await services.set('security/sessions/'+hash(secret),null);
        if(!session.embedded)res.setHeader('Set-Cookie',`${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`);
        send(200,{ok:true});return;
      }
      const path='students/'+session.uid;
      if(route==='/api/math/reset-challenge'){
        requireValue(student.role==='admin',403,'Apenas administradores podem resetar o próprio desafio.');
        requireValue(PLANETS.includes(body.planetId)&&key(body.attemptId),400,'Desafio inválido.');
        const updated=await services.transaction(path,current=>{
          const planet=current?.planets?.[body.planetId];
          if(!planet)return current;
          requireValue(planet.currentId===body.attemptId,409,'A tentativa mudou. Reabra o planeta.');
          delete current.planets[body.planetId];
          return current;
        });
        send(200,publicJourney(updated));return;
      }
      if(route==='/api/math/outfit'){
        const {paint,wings,engine}=body;
        requireValue(['solar','azul','menta','violeta','coral','grafite'].includes(paint)&&
          ['delta','flecha','arco'].includes(wings)&&['duplo','central','triplo'].includes(engine),400,'Personalização inválida.');
        const outfit={paint,wings,engine};
        await services.transaction(path,current=>({...current,outfit}));
        send(200,{outfit});return;
      }
      if(route==='/api/math/journey'){send(200,publicJourney(await services.get(path)));return;}
      let updated;
      if(route==='/api/math/attempts'){
        requireValue(key(body.planetId)&&typeof body.retry==='boolean',400,'Tentativa inválida.');
        requireValue(PLANETS.includes(body.planetId),400,'Planeta inválido.');
        const bank=await services.get('banks/'+body.planetId)??builtInBank(body.planetId);
        updated=await services.transaction(path,current=>{
          const record=startAttempt(current,body.planetId,bank,body,now(),undefined,student.role);
          record.student={uid:student.uid,classId:student.classId,role:student.role};return record;
        });
      }else if(route==='/api/math/answers'){
        updated=await services.transaction(path,current=>{
          const p=current?.planets?.soma,a=p?.attempts?.[p.currentId];
          const first=body.planetId==='soma'&&a?.id===body.attemptId;
          const count=a?.responses?.length||0;
          if(first&&a.videoDue&&!a.responses.some(r=>r.questionId===body.questionId))
            throw new ApiError(409,'Assista à videoaula antes de continuar.');
          const record=submitAnswer(current,body,now());
          if(first&&!a.result&&a.responses.length>count){
            a.wrongStreak=a.responses.at(-1).correct?0:(a.wrongStreak??trailingErrors(a.responses.slice(0,-1)))+1;
            if(a.wrongStreak>=3){a.videoDue=a.responses.length;a.videoDueAt=now();}
          }
          return record;
        });
      }else if(route==='/api/math/lesson-video'){
        updated=await services.transaction(path,current=>{
          const p=current?.planets?.soma,a=p?.attempts?.[p.currentId];
          requireValue(a&&a.id===body.attemptId&&Number.isInteger(body.checkpoint)&&body.checkpoint>=3,409,'Tentativa inválida.');
          if(a.videoCleared===body.checkpoint&&!a.videoDue)return current;
          requireValue(a.videoDue===body.checkpoint&&now()-a.videoDueAt>=84000,409,'Conclua a videoaula para continuar.');
          a.videoCleared=a.videoDue;a.videoDue=0;a.wrongStreak=0;return current;
        });
      }
      send(200,publicJourney(updated));
    }catch(error){
      // Never send token, Firebase internals, student data or exception traces.
      send(error instanceof ApiError?error.status:503,{error:error instanceof ApiError?error.message:'Serviço indisponível. Tente novamente.'});
    }
  };
}
module.exports={createHandler,hash,challenge,COOKIE};
