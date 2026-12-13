'use strict';
const {randomInt,randomUUID}=require('node:crypto');
const {lessonRewards}=require('../dist/progresso.js');
const {finalQuestions}=require('./final.cjs');
const PLANETS=['soma','subtracao','multiplicacao','divisao','nucleo','final'];
class ApiError extends Error {constructor(status,message){super(message);this.status=status;}}
function requireValue(condition,status,message){if(!condition)throw new ApiError(status,message);}
const key=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
function validateBank(bank){
  requireValue(bank?.published===true&&key(bank.version)&&Array.isArray(bank.questions)&&[150,300].includes(bank.questions.length),503,'Banco de questões ainda não disponível.');
  const ids=new Set();
  const groups=Array.from({length:15},()=>[]);
  for(const q of bank.questions){
    requireValue(key(q.id)&&!ids.has(q.id)&&key(q.version)&&Number.isInteger(q.position)&&q.position>=1&&q.position<=15,503,'Banco de questões inválido.');
    requireValue(q.difficulty===['easy','medium','hard'][Math.floor((q.position-1)/5)]&&typeof q.prompt==='string'&&q.prompt.length>0&&q.prompt.length<=4000&&Array.isArray(q.choices)&&q.choices.length>=2&&q.choices.length<=6,503,'Banco de questões inválido.');
    const choices=q.choices.map(c=>c.id);
    requireValue(new Set(choices).size===choices.length&&q.choices.every(c=>key(c.id)&&typeof c.text==='string'&&c.text.length<=1000)&&choices.includes(q.answerId),503,'Alternativas inválidas.');
    ids.add(q.id);groups[q.position-1].push(q);
  }
  requireValue(groups.every(g=>g.length===bank.questions.length/15),503,'Quantidade de variantes inconsistente.');
  return groups;
}
const {lunarOperations}=require('./lunar-operations.cjs');
const MOON_ID='lua-soma';
const MOONS={
  'lua-economia':{field:'moonSavings',parent:'nucleo',title:'Lua da Economia'},
  [MOON_ID]:{field:'moon',parent:'soma',title:'Lua dos Números'},
  'lua-media':{field:'moonMedium',parent:'multiplicacao',title:'Adição e subtração · Lua 1',difficulty:'medium'},
  'lua-dificil':{field:'moonHard',parent:'multiplicacao',title:'Adição e subtração · Lua 2',difficulty:'hard'}
};
function moonSpec(id){return typeof id==='string'&&Object.hasOwn(MOONS,id)?MOONS[id]:null;}
function canPlayMoon(record,spec,role){
  return role==='admin'||record?.planets?.[spec.parent]?.completed===true;
}
function mixedMoon(record,bank,pick,parent){
  const groups=validateBank(bank);
  const main=record.planets?.[parent];
  const current=main?.attempts?.[main.currentId];
  const seen=new Set([...(current?.questions||[]),...(current?.practicePool||[])].map(q=>q.id));
  function draw(offset,count){
    const slots=groups.slice(offset,offset+5);
    return Array.from({length:count},()=>{
      const [group]=slots.splice(pick(slots.length),1);
      const fresh=group.filter(q=>!seen.has(q.id));
      const pool=fresh.length?fresh:group;
      return structuredClone(pool[pick(pool.length)]);
    });
  }
  const questions=[...draw(5,3),...draw(10,4)];
  questions.forEach((q,i)=>{q.position=i+1;});
  return questions;
}
function startMoon(record,spec,bank,retry,now,pick,role){
  requireValue(!retry,409,'O desafio lunar tem uma única tentativa.');
  record??={planets:{}};
  requireValue(canPlayMoon(record,spec,role),403,'Conclua o desafio principal deste planeta primeiro.');
  if(record[spec.field])return record;
  if(spec.parent==='nucleo')requireValue(bank?.questions?.every(q=>q.art?.type==='real'),503,'Banco de Calcular para economizar indisponível.');
  const questions=spec.difficulty?lunarOperations(spec.difficulty,pick):mixedMoon(record,bank,pick,spec.parent);
  record[spec.field]={id:randomUUID(),number:1,title:spec.title,bankVersion:spec.difficulty?'lua-ops-v1':bank.version,
    questions,responses:[],startedAt:now,result:null};
  return record;
}
function startAttempt(record,planetId,bank,{retry=false,previousAttemptId=null}={},now=Date.now(),pick=randomInt,role=null){
  const spec=moonSpec(planetId);
  if(spec)return startMoon(record,spec,bank,retry,now,pick,role);
  requireValue(PLANETS.includes(planetId),400,'Planeta inválido.');
  record=record||{planets:{}};record.planets??={};
  const index=PLANETS.indexOf(planetId);
  requireValue(role==='admin'||PLANETS.slice(0,index).every(id=>record.planets[id]?.completed===true),403,'Conclua o planeta anterior.');
  const planet=record.planets[planetId]||{completed:false,attempts:{},currentId:null};
  const current=planet.attempts?.[planet.currentId];
  if(current&&!retry){
    if(planetId!=='final'&&!current.result&&!current.practicePool)attachPractice(current,bank,planetId,pick);
    return record;
  }
  if(retry){
    requireValue(key(previousAttemptId),400,'Tentativa anterior inválida.');
    if(current?.previousId===previousAttemptId)return record;
    requireValue(current?.id===previousAttemptId&&current.result?.passed===false&&!planet.completed,409,'Esta tentativa não pode ser reiniciada.');
  }
  const final=planetId==='final';
  const groups=final?null:validateBank(bank);
  const questions=final?finalQuestions(pick,current):groups.map((g,i)=>{const pool=g.filter(q=>q.id!==current?.questions[i]?.id);return structuredClone(pool[pick(pool.length)]);});
  const attempt={id:randomUUID(),number:(current?.number||0)+1,previousId:current?.id||null,bankVersion:final?'final-v2':bank.version,title:final?'Desafio final':bank.title||planetId,questions,responses:[],result:null,startedAt:now};
  if(!final)attachPractice(attempt,bank,planetId,pick,groups);
  planet.attempts??={};planet.attempts[attempt.id]=attempt;planet.currentId=attempt.id;record.planets[planetId]=planet;
  return record;
}
function attachPractice(attempt,bank,planetId,pick,groups){
  if(bank.questions.length!==300&&!(planetId!=='soma'&&bank.version==='base-v1'))return;
  groups??=validateBank(bank);
  attempt.practicePool=groups.map((group,i)=>{
    const others=group.filter(q=>q.id!==attempt.questions[i].id);
    return structuredClone(others[pick(others.length)]);
  });
  if(attempt.responses?.at(-1)?.correct===false)attempt.pendingPractice=true;
}
const videoMinimumMs={soma:[84000],subtracao:[162000],multiplicacao:[178000,152000],divisao:[177000,138000],nucleo:[165000,172500]};
videoMinimumMs.final=Object.values(videoMinimumMs).flat();

function finishFinal(planet,a,now){
  if(a.result||a.videoDue||a.responses.length!==a.questions.length)return;
  const correct=a.responses.filter(r=>r.correct).length,total=a.questions.length;
  const passed=correct>=Math.ceil(total*.7);
  a.result={correct,total,passed,percent:correct*100/total,activeMs:a.responses.reduce((sum,r)=>sum+r.activeMs,0)};
  a.finishedAt=now;planet.completed=passed;
}

function completeLessonVideo(record,{planetId='soma',attemptId,checkpoint,part},now=Date.now()){
  requireValue(key(planetId)&&Object.hasOwn(videoMinimumMs,planetId),400,'Planeta sem videoaula.');
  const times=videoMinimumMs[planetId];
  const selected=part===undefined&&times.length===1?1:part;
  requireValue(Number.isInteger(selected)&&selected>=1&&selected<=times.length,400,'Escolha uma parte válida.');
  const planet=record?.planets?.[planetId],attempt=planet?.attempts?.[planet.currentId];
  if(planetId==='final'){
    requireValue(attempt&&attempt.id===attemptId,409,'Reabra o desafio final.');
    const watched=planet.watched||[];
    if(watched.includes(selected))return record;
    const due=attempt.videoDue||0;
    requireValue(!attempt.result&&checkpoint===due&&(!due||selected===due),409,'Confira a aula da matéria indicada.');
    const since=due?attempt.videoDueAt:attempt.startedAt;
    requireValue(now-since>=times[selected-1],409,'Conclua a videoaula para continuar.');
    planet.watched=[...watched,selected];
    attempt.videoDue=0;
    finishFinal(planet,attempt,now);
    return record;
  }
  requireValue(attempt&&attempt.id===attemptId&&Number.isInteger(checkpoint)&&checkpoint>=3,409,'Tentativa inválida.');
  if(attempt.videoCleared===checkpoint&&!attempt.videoDue)return record;
  requireValue(attempt.videoDue===checkpoint&&now-attempt.videoDueAt>=times[selected-1],409,'Conclua a videoaula para continuar.');
  attempt.videoCleared=checkpoint;
  attempt.videoDue=0;
  delete attempt.wrongStreak;
  return record;
}

// Existing checkpoints include follow-ups. Restore answer order before counting.
function errorsSinceVideo(responses,practice,cleared){
  const followUps=new Map(practice.map(r=>[r.parentQuestionId,r]));
  const history=[];
  for(const r of responses){
    history.push(r);
    if(followUps.has(r.questionId))history.push(followUps.get(r.questionId));
  }
  return history.slice(cleared).filter(r=>!r.correct).length;
}

function submitAnswer(record,body,now=Date.now(),role=null){
  const {planetId,attemptId,questionId,choiceId,activeMs,requestId}=body;
  const lunar=moonSpec(planetId);
  if(lunar)requireValue(canPlayMoon(record,lunar,role),403,'Conclua o desafio principal deste planeta primeiro.');
  requireValue((lunar||PLANETS.includes(planetId))&&key(attemptId)&&key(questionId)&&key(choiceId)&&Number.isSafeInteger(activeMs)&&activeMs>=0&&activeMs<=86400000,400,'Resposta inválida.');
  requireValue(requestId===attemptId+':'+questionId,400,'Identificador inválido.');
  const planet=record?.planets?.[planetId],attempt=lunar?record?.[lunar.field]:planet?.attempts?.[attemptId];
  requireValue(attempt&&(lunar?attempt.id:planet.currentId)===attemptId,409,'A tentativa mudou. Reabra o desafio.');
  const responses=attempt.responses||[], practice=attempt.practiceResponses||[];
  const existing=[...responses,...practice].find(r=>r.questionId===questionId);
  if(existing){requireValue(existing.choiceId===choiceId,409,'A resposta já foi registrada.');return record;}
  requireValue(!attempt.videoDue,409,'Assista à videoaula antes de continuar.');
  const isPractice=Boolean(attempt.pendingPractice);
  const q=isPractice?attempt.practicePool[responses.length-1]:attempt.questions[responses.length];
  requireValue(!attempt.result&&q?.id===questionId&&q.choices.some(c=>c.id===choiceId),409,'Responda à questão atual.');
  const response={questionId,choiceId,correct:choiceId===q.answerId,activeMs,answeredAt:now};
  if(isPractice){
    response.parentQuestionId=attempt.questions[responses.length-1].id;
    practice.push(response);attempt.practiceResponses=practice;delete attempt.pendingPractice;
  }else{
    responses.push(response);attempt.responses=responses;
    if(attempt.practicePool&&!response.correct)attempt.pendingPractice=true;
  }
  if(lunar){
    if(responses.length===7){
      const correct=responses.filter(r=>r.correct).length;
      const bonus=correct===7?1.5:1;
      attempt.result={correct,total:7,percent:correct*100/7,points:correct*10*bonus,
        credits:Math.floor(correct*5*bonus),activeMs:responses.reduce((sum,r)=>sum+r.activeMs,0)};
      attempt.finishedAt=now;
    }
    return record;
  }
  if(planetId==='final'){
    const errors=responses.filter((r,i)=>!r.correct&&attempt.questions[i].part===q.part).length;
    if(!response.correct&&errors>=2&&!planet.watched?.includes(q.part)){
      attempt.videoDue=q.part;attempt.videoDueAt=now;
    }
    finishFinal(planet,attempt,now);
    return record;
  }
  if(responses.length===15&&!attempt.pendingPractice){const correct=responses.filter(r=>r.correct).length;attempt.result={correct,passed:correct>=11,percent:correct/15*100,total:15,activeMs:[...responses,...practice].reduce((sum,r)=>sum+r.activeMs,0)};attempt.finishedAt=now;planet.completed=attempt.result.passed;}
  if(!response.correct&&!attempt.result&&Object.hasOwn(videoMinimumMs,planetId)&&
     !(planetId==="multiplicacao"&&attempt.title==="Multiplicação")&&
     !(planetId==="divisao"&&attempt.title==="Divisão")&&
     errorsSinceVideo(responses,practice,attempt.videoCleared||0)>=3){
    attempt.videoDue=responses.length+practice.length;
    attempt.videoDueAt=now;
  }
  return record;
}
function publicQuestion(q){
  return {id:q.id,...(q.part?{part:q.part}:{}),version:q.version,position:q.position,difficulty:q.difficulty,...(q.art?{art:q.art}:{}),story:q.story||'',prompt:q.prompt,choices:q.choices.map(c=>({id:c.id,text:c.text}))};
}
// Derive both totals from the same first approval. Replays and retries never add twice.
function journeyRewards(record){
  const byAttempt=new Map();
  let points=0,credits=0;
  for(const {field} of Object.values(MOONS)){
    const result=record?.[field]?.result;
    points+=result?.points??0;credits+=result?.credits??0;
  }
  for(const [planetId,planet] of Object.entries(record?.planets||{})){
    const approved=Object.values(planet.attempts||{}).filter(a=>a.result?.passed&&!a.pendingPractice)
      .sort((a,b)=>a.number-b.number)[0];
    if(!approved)continue;
    const errors=(approved.practiceResponses||[]).filter(r=>r.correct===false).length;
    const reward=lessonRewards(approved.result,approved.number,errors,planetId);
    byAttempt.set(approved,reward);
    points+=reward.points;
    credits+=reward.credits;
  }
  return {points,credits,byAttempt};
}
function publicJourney(record,role=null){
  const {credits,byAttempt}=journeyRewards(record);
  const publicMoon=(m,title)=>m?{id:m.id,number:1,title,questions:m.questions.map(publicQuestion),
    responses:(m.responses||[]).map(({questionId,choiceId,correct})=>({questionId,choiceId,correct})),
    result:m.result||null}:null;
  const extras={};
  for(const spec of Object.values(MOONS)){
    if(record?.[spec.field]&&canPlayMoon(record,spec,role))extras[spec.field]=publicMoon(record[spec.field],spec.title);
  }
  return {...extras,credits,outfit:record?.outfit??null,planets:Object.fromEntries(PLANETS.map(id=>{
    const p=record?.planets?.[id],a=p?.attempts?.[p.currentId];
    return [id,{completed:p?.completed===true,attempt:a?{
      id:a.id,number:a.number,title:a.title,...(id==='final'?{watched:p.watched||[]}:{}),videoDue:a.videoDue||0,
      practice:a.pendingPractice?publicQuestion(a.practicePool[a.responses.length-1]):null,
      lastPractice:(a.practiceResponses||[]).at(-1)||null,
      questions:a.questions.map(publicQuestion),
      responses:(a.responses||[]).map((r,i)=>({questionId:r.questionId,choiceId:r.choiceId,correct:r.correct,...(r.correct&&typeof a.questions[i].explanation==='string'?{explanation:a.questions[i].explanation}:{})})),
      result:a.result?{...a.result,...(byAttempt.get(a)||{points:0,credits:0})}:null
    }:null}];
  }))};
}
module.exports={moonSpec,PLANETS,ApiError,requireValue,key,validateBank,startAttempt,submitAnswer,completeLessonVideo,journeyRewards,publicJourney};
