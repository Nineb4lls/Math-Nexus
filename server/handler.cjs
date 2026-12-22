'use strict';
const {randomBytes,createHash,timingSafeEqual}=require('node:crypto');
const {trainingStage,trainingSources,trainingState,startTraining,submitTraining,trainingLesson,trainingProgress,trainingVideoState,completeTrainingVideo,moonSpec,PLANETS,FINAL_PLANETS,attemptState,ApiError,requireValue,key,startAttempt,submitAnswer,completeLessonVideo,clearRepeatedVideos,workshopFor,hasColorPurchases,publicEquipment,publicJourney}=require('./learning.cjs');
const {SHIP_OPTIONS,SHIP_AXES,SHIP_TINTS,SHIP_PRICES,shipOrder,readDecals,readOvniKit}=require('../dist/modelos.js');
const {builtInBank}=require('./planet-banks.cjs');
const {syncRewards,streamRanking,studentRanking}=require('./ranking.cjs');
const PORTAL='https://www.nexuscnd.com.br';
const COOKIE='__Host-math_session';
const token=()=>randomBytes(32).toString('base64url');
const hash=value=>createHash('sha256').update(value).digest('hex');
const challenge=value=>createHash('sha256').update(value).digest('base64url');
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const opaque=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
async function readBank(services,id,forFinal=false){
  const stored=await services.get('banks/'+id);
  // The original 150-item numbers bank was replaced by the published
  // 300-item edition bundled with the server. Use the same one as planet 1.
  const oldNumbers=id==='soma'&&stored?.questions?.length===150&&stored.questions.every(q=>q.id?.startsWith('soma-p'));
  if(oldNumbers||(!stored&&(!forFinal||id==='soma')))return builtInBank(id);
  return stored;
}
function saveOutfit(current,role,outfit,{purchase,purchaseOnly}){
  // Rebuild both the balance and order on each database transaction retry.
  const record=syncRewards(current);
  const workshop=workshopFor(current,role);
  const disc=outfit.model==='ovni';
  if(disc)requireValue(workshop.ovniUnlocked,403,'Conclua o primeiro sistema solar para usar o OVNI.');
  const items=shipOrder(outfit,workshop);
  for(const [key,price] of Object.entries(items)){
    requireValue(purchase?.[key]===price,409,'Confira os itens e confirme a compra.');
  }
  const total=Object.values(items).reduce((sum,price)=>sum+price,0);
  requireValue(record.credits>=total,409,'Saldo insuficiente. Revise os itens selecionados.');
  const purchases={...workshop.purchases,...items};
  // A purchase unlocks parts immediately. Keep the current ship until the pilot saves.
  if(purchaseOnly!==true){
    if(disc){
      // The classic fittings never come from a disc order, or vice versa.
      const paint=outfit.ovniPaint||'solar',kit=outfit.ovniKit;
      record.outfit={...record.outfit,model:'ovni',ovniPaint:paint};
      if(kit)record.outfit.ovniKit=kit;
      else delete record.outfit.ovniKit;
    }else{
      if(record.outfit?.ovniPaint)outfit={...outfit,ovniPaint:record.outfit.ovniPaint};
      if(record.outfit?.ovniKit)outfit={...outfit,ovniKit:record.outfit.ovniKit};
      record.outfit=outfit;
    }
  }
  return {...record,credits:record.credits-total,workshop:{starter:workshop.starter,purchases}};
}
function createHandler({getServices,origin='https://math-nexus-ten.vercel.app',now=Date.now,studentAnswerKey=false}){
  return async function handler(req,res){
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
    const route=new URL(req.url,'https://local.invalid').pathname;
    const launch=route==='/api/math/launch',incoming=req.headers.origin;
    if(launch&&incoming===PORTAL){res.setHeader('Access-Control-Allow-Origin',PORTAL);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');}
    const send=(status,value)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));};
    try{
      if(req.method==='OPTIONS'){requireValue(launch&&incoming===PORTAL,403,'Origem não permitida.');res.statusCode=204;res.end();return;}
      const methods={'/api/math/launch':'POST','/api/math/session/exchange':'POST','/api/math/session':'GET','/api/math/journey':'GET','/api/math/attempts':'POST','/api/math/answers':'POST','/api/math/logout':'POST'};
      methods['/api/math/ranking']='GET';methods['/api/math/reset-challenge']='POST';methods['/api/math/outfit']='POST';methods['/api/math/lesson-video']='POST';
      methods['/api/math/ovni-visit']='POST';
      methods['/api/math/training']='POST';methods['/api/math/training-answer']='POST';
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
      const sessionPath='security/sessions/'+hash(secret);
      const session=await services.get(sessionPath);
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
      if(route==='/api/math/ranking'){
        const query=new URL(req.url,'https://local.invalid').searchParams;
        if(query.has('scope')){
          requireValue(!query.has('classId'),400,'A turma é definida pela matrícula.');
          send(200,await studentRanking(services,student,query.get('scope')));return;
        }
        await streamRanking(services,student,query.get('classId'),res);return;
      }
      const journey=record=>publicJourney(record,student.role,studentAnswerKey);
      const path='students/'+session.uid;
      if(route==='/api/math/training'){
        const id=body.planetId,sources=trainingSources(id);
        const record=await services.get(path);
        if(trainingState(record,body,student.role)){
          send(200,trainingLesson(record,id,student.role));return;
        }
        const banks=Object.fromEntries(await Promise.all(sources.map(async key=>[key,await services.get('banks/'+key)])));
        // Recheck inside the transaction in case two tabs opened the same activity.
        const updated=await services.transaction(path,current=>{
          const next=startTraining(current,body,student.role,banks,now());
          next.student={uid:student.uid,classId:student.classId,role:student.role};
          return next;
        });
        send(200,trainingLesson(updated,id,student.role));return;
      }
      const trainingVideo=route==='/api/math/lesson-video'&&trainingStage(body.planetId);
      if(route==='/api/math/training-answer'||trainingVideo){
        const stage=trainingStage(body.planetId);
        requireValue(stage,400,'Desafio inválido.');
        const updated=await services.transaction(path,current=>{
          const save=trainingVideo?completeTrainingVideo:submitTraining;
          const next=save(current,body,student.role,now());
          return next[stage.field][body.planetId].result?syncRewards(next):next;
        });
        const attempt=updated[stage.field][body.planetId];
        const answer=trainingVideo?{}:{correct:attempt.responses.find(r=>r.questionId===body.questionId).correct};
        send(200,{...answer,...trainingVideoState(body.planetId,attempt),
          result:attempt.result??null,[stage.field]:trainingProgress(updated,stage),
          credits:updated.credits??0});return;
      }
      const resumeVideos=record=>clearRepeatedVideos(record,now())?syncRewards(record):record;
      if(route==='/api/math/ovni-visit'){
        const {event}=body;
        requireValue(student.role==='student',403,'Prévia e conquista exclusivas de alunos.');
        requireValue(event==='preview'||event==='reveal',400,'Evento do OVNI inválido.');
        let first;
        await services.transaction(path,current=>{
          const unlocked=workshopFor(current,student.role).ovniUnlocked;
          requireValue(unlocked===(event==='reveal'),409,'O acesso ao OVNI mudou. Reabra o Zenith.');
          // Re-evaluate on each transaction retry, including two devices arriving together.
          first=current?.ovniVisits?.[event]!==true;
          if(!first)return current;
          return {...current,ovniVisits:{...current?.ovniVisits,[event]:true}};
        });
        send(200,{first});return;
      }
      if(route==='/api/math/reset-challenge'){
        requireValue(student.role==='admin',403,'Apenas administradores podem resetar o próprio desafio.');
        const spec=moonSpec(body.planetId),stage=trainingStage(body.planetId);
        requireValue((stage||spec||PLANETS.includes(body.planetId))&&key(body.attemptId),400,'Desafio inválido.');
        const updated=await services.transaction(path,current=>{
          if(stage){
            const attempt=current?.[stage.field]?.[body.planetId];
            if(!attempt)return current;
            requireValue(attempt.roundId===body.attemptId,409,'A tentativa mudou. Reabra o desafio.');
            delete current[stage.field][body.planetId];
            return syncRewards(current);
          }
          if(spec){
            const a=current?.[spec.field];
            if(!a)return current;
            requireValue(a.id===body.attemptId,409,'A tentativa mudou. Reabra a lua.');
            delete current[spec.field];
            return syncRewards(current);
          }
          const planet=current?.planets?.[body.planetId];
          if(!planet)return current;
          requireValue(planet.currentId===body.attemptId,409,'A tentativa mudou. Reabra o planeta.');
          delete current.planets[body.planetId];
          return syncRewards(current);
        });
        send(200,journey(updated));return;
      }
      if(route==='/api/math/outfit'){
        requireValue(body.model===undefined||body.model==='classic'||body.model==='ovni',400,'Modelo de nave inválido.');
        const outfit={};
        if(body.model==='ovni'){
          outfit.model='ovni';
          if(body.ovniKit!==undefined){
            const kit=readOvniKit(body.ovniKit);
            requireValue(kit!==null,400,'Personalização do OVNI inválida.');
            if(Object.keys(kit).length)outfit.ovniKit=kit;
          }
        }
        if(body.ovniPaint!==undefined){
          requireValue(SHIP_OPTIONS.paint.some(p=>p.id===body.ovniPaint),400,'Pintura do OVNI inválida.');
          if(outfit.model==='ovni')outfit.ovniPaint=body.ovniPaint;
        }
        for(const part of ['paint',...Object.keys(SHIP_PRICES)]){
          if(body[part]===undefined&&(outfit.model==='ovni'||!['paint','wings','engine'].includes(part)))continue;
          requireValue(SHIP_OPTIONS[part].some(item=>item.id===body[part]),400,'Personalização inválida.');
          outfit[part]=body[part];
        }
        for(const key of Object.keys(SHIP_TINTS)){
          if(body[key]===undefined)continue;
          requireValue(typeof body[key]==="string"&&/^#[0-9a-f]{6}$/i.test(body[key]),400,'Cor inválida.');
          outfit[key]=body[key].toLowerCase();
        }
        for(const key of SHIP_AXES){
          if(body[key]===undefined)continue;
          requireValue(Number.isInteger(body[key])&&Math.abs(body[key])<=100&&(key!=='wingFlip'||body[key]===0||body[key]===1),400,'Ajuste da nave inválido.');
          outfit[key]=body[key];
        }
        if(body.decals!==undefined){
          const decals=readDecals(body.decals);
          requireValue(decals!==null,400,'Adesivos inválidos.');
          if(decals.length)outfit.decals=decals;
        }
        const updated=await services.transaction(path,current=>saveOutfit(current,student.role,outfit,body));
        const equipment=publicEquipment(updated,student.role);
        send(200,{...equipment,credits:updated.credits});return;
      }
      if(route==='/api/math/journey'){
        let record=await services.get(path);
        if(clearRepeatedVideos(record,now()))record=await services.transaction(path,resumeVideos);
        // The live ranking reads cached credits, including refunds for past paint purchases.
        if(record?.planets?.final?.completed||record?.stageTwo||record?.stageThree||hasColorPurchases(record)){
          const expected=syncRewards(record);
          if(record.rankingPoints!==expected.rankingPoints||record.credits!==expected.credits)
            record=await services.transaction(path,current=>current?syncRewards(current):current);
        }
        send(200,journey(record));return;
      }
      let updated;
      if(route==='/api/math/attempts'){
        requireValue(key(body.planetId)&&typeof body.retry==='boolean',400,'Tentativa inválida.');
        const spec=moonSpec(body.planetId),source=spec?.parent||body.planetId;
        requireValue(PLANETS.includes(source),400,'Planeta inválido.');
        let bank=null;
        if(source==='final'){
          const progress=await services.get(path);
          if(attemptState(progress,source,body,student.role).resume){
            send(200,journey(progress));return;
          }
          const entries=await Promise.all(FINAL_PLANETS.map(async id=>[id,await readBank(services,id,true)]));
          bank=Object.fromEntries(entries);
        }else if(!spec?.difficulty){
          bank=await readBank(services,source);
        }
        updated=await services.transaction(path,current=>{
          const record=startAttempt(resumeVideos(current),body.planetId,bank,body,now(),undefined,student.role);
          record.student={uid:student.uid,classId:student.classId,role:student.role};return record;
        });
      }else if(route==='/api/math/answers'){
        updated=await services.transaction(path,current=>{
          const record=submitAnswer(resumeVideos(current),body,now(),student.role);
          const spec=moonSpec(body.planetId);
          return (spec?record[spec.field].result:record.planets[body.planetId].attempts[body.attemptId].result?.passed) ? syncRewards(record) : record;
        });
      }else if(route==='/api/math/lesson-video'){
        updated=await services.transaction(path,current=>{
          const record=completeLessonVideo(current,body,now(),student.role);
          return record.planets[body.planetId]?.completed?syncRewards(record):record;
        });
      }
      send(200,journey(updated));
    }catch(error){
      // Never send token, Firebase internals, student data or exception traces.
      send(error instanceof ApiError?error.status:503,{error:error instanceof ApiError?error.message:'Serviço indisponível. Tente novamente.'});
    }
  };
}
module.exports={createHandler,hash,challenge,COOKIE};
