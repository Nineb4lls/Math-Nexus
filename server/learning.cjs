'use strict';
const {randomInt,randomUUID}=require('node:crypto');
const {lessonRewards,requiredLessonAnswers}=require('../dist/progresso.js');
const {secondLessons}=require('../dist/videoaula.js');
const {SHIP_BONUS,SHIP_PRICES,shipOutfit,shipOrder,withoutPendingOvni,readDecals,restoreOvniKit}=require('../dist/modelos.js');
const {finalQuestions}=require('./final.cjs');
const FINAL_PLANETS=['soma','subtracao','multiplicacao','divisao','nucleo'];
const PLANETS=[...FINAL_PLANETS,'final'];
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
// Keep scored snapshots intact. Never reuse a replaced ID for a stale tab's submission.
function refreshNumbers(attempt,bank,pick,lunar=false){
  if(!attempt||attempt.result||bank?.version!=='numeros-contexto-v3'||attempt.bankVersion===bank.version)return;
  const answered=attempt.responses?.length||0;
  const groups=validateBank(bank);
  const used=new Set([...attempt.questions,...(attempt.practicePool||[])].map(q=>q.id));
  const draw=(group,i)=>{
    const pool=group.filter(q=>!used.has(q.id));
    const q=structuredClone(pool[pick(pool.length)]);
    used.add(q.id);
    q.position=i+1;
    return q;
  };
  const moonSlots=[groups.slice(5,10),groups.slice(10)];
  for(let i=0;i<attempt.questions.length;i++){
    if(i>=answered){
      let group=groups[i];
      if(lunar){
        const slots=moonSlots[i<3?0:1];
        group=slots.splice(pick(slots.length),1)[0];
      }
      attempt.questions[i]=draw(group,i);
    }
    if(!lunar&&attempt.practicePool&&(i>=answered||(attempt.pendingPractice&&i===answered-1)))
      attempt.practicePool[i]=draw(groups[i],i);
  }
  attempt.bankVersion=bank.version;
}
function moonRewards(correct){
  const bonus=correct===7?1.5:1;
  return {points:correct*10*bonus,credits:Math.floor(correct*5*bonus)};
}
function startMoon(record,spec,bank,retry,now,pick,role){
  requireValue(!retry,409,'O desafio lunar tem uma única tentativa.');
  record??={planets:{}};
  requireValue(canPlayMoon(record,spec,role),403,'Conclua o desafio principal deste planeta primeiro.');
  if(spec.parent==='soma')refreshNumbers(record[spec.field],bank,pick,true);
  if(record[spec.field])return record;
  if(spec.parent==='nucleo')requireValue(bank?.questions?.every(q=>q.art?.type==='real'),503,'Banco de Calcular para economizar indisponível.');
  const questions=spec.difficulty?lunarOperations(spec.difficulty,pick):mixedMoon(record,bank,pick,spec.parent);
  record[spec.field]={id:randomUUID(),number:1,title:spec.title,bankVersion:spec.difficulty?'lua-ops-v1':bank.version,
    questions,responses:[],startedAt:now,result:null};
  return record;
}
// A new final draws one candidate per skill before grouping by video.
// Classify using the original position, never the position in the final.
function drawFinal(banks,previous,pick){
  const exclude=new Set(previous?.questions.map(q=>q.id));
  const lessons=FINAL_PLANETS.flatMap(id=>{
    const bank=banks?.[id],groups=validateBank(bank);
    requireValue(!Object.hasOwn(topics,id)||bySubject(id,bank),503,'Conteúdo do planeta indisponível.');
    const parts=videoMinimumMs[id].map(()=>[]);
    for(const group of groups){
      const pool=group.filter(q=>!exclude.has(q.id));
      if(!pool.length)continue;
      const q=pool[pick(pool.length)];
      const part=parts.length===1?1:lessonPart(id,q);
      parts[part-1].push(q);
    }
    return parts;
  });
  const questions=finalQuestions(lessons,pick);
  requireValue(questions&&new Set(questions.map(q=>q.id)).size===questions.length,503,'Não foi possível montar o desafio com os bancos disponíveis.');
  return questions;
}

// Check the same rules before fetching the five banks and again inside
// the student transaction, since another tab may have started a round.
function attemptState(record,planetId,{retry=false,previousAttemptId=null},role){
  const index=PLANETS.indexOf(planetId);
  requireValue(index>=0,400,'Planeta inválido.');
  requireValue(role==='admin'||PLANETS.slice(0,index).every(id=>record?.planets?.[id]?.completed===true),403,'Conclua o planeta anterior.');
  const planet=record?.planets?.[planetId]||{completed:false,attempts:{},currentId:null};
  const current=planet.attempts?.[planet.currentId];
  if(retry){
    requireValue(key(previousAttemptId),400,'Tentativa anterior inválida.');
    if(current?.previousId===previousAttemptId)return {planet,current,resume:true};
    requireValue(current?.id===previousAttemptId&&current.result?.passed===false&&!planet.completed,409,'Esta tentativa não pode ser reiniciada.');
  }
  return {planet,current,resume:!!current&&!retry};
}
function startAttempt(record,planetId,bank,options={},now=Date.now(),pick=randomInt,role=null){
  const spec=moonSpec(planetId);
  if(spec)return startMoon(record,spec,bank,options.retry,now,pick,role);
  const {planet,current,resume}=attemptState(record,planetId,options,role);
  if(resume){
    if(options.retry)return record;
    if(planetId==='soma')refreshNumbers(current,bank,pick);
    if(planetId!=='final'&&!current.result&&!current.practicePool)attachPractice(current,bank,planetId,pick);
    return record;
  }
  record=record||{planets:{}};record.planets??={};
  const final=planetId==='final';
  const groups=final?null:validateBank(bank);
  const questions=final?drawFinal(bank,current,pick):groups.map((g,i)=>{const pool=g.filter(q=>q.id!==current?.questions[i]?.id);return structuredClone(pool[pick(pool.length)]);});
  const attempt={id:randomUUID(),number:(current?.number||0)+1,previousId:current?.id||null,bankVersion:final?'final-v3':bank.version,title:final?'Desafio final':bank.title||planetId,questions,responses:[],result:null,startedAt:now};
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
const singleVideoPlanets=Object.keys(videoMinimumMs).filter(id=>videoMinimumMs[id].length===1);

// Older one-video attempts saved only the position at which the gate was cleared.
// A staff skip releases the current attempt, but never earns viewing credit.
function watchedSingle(planet){
  return planet.watched?.includes(1)||Object.values(planet.attempts||{}).some(a=>a.videoCleared>0&&!a.skippedParts?.includes(1));
}

// An older client could leave a second gate open, even after the last answer.
function clearRepeatedVideos(record,now){
  let changed=false;
  for(const id of singleVideoPlanets){
    const planet=record?.planets?.[id],a=planet?.attempts?.[planet.currentId];
    if(!a?.videoDue||!watchedSingle(planet))continue;
    planet.watched=[1];
    a.videoDue=0;
    finishSubjectAttempt(planet,a,now);
    changed=true;
  }
  return changed;
}

// Published banks group variants by skill. Older snapshots may only carry position.
const topics={
  multiplicacao:{split:9,
    first:new Set(['fatos-basicos', 'equivalencia', 'reta-numerica', 'jogos-de-calculo', 'dinheiro-equivalente', 'somar-sem-troca', 'subtrair-sem-troca', 'estrategias-mentais', 'escolha-da-operacao']),
    second:new Set(['uma-troca', 'duas-trocas', 'problema-duas-etapas', 'comparar-precos', 'medidas-e-pistas', 'metas-e-diferencas'])},
  divisao:{split:7,
    first:new Set(['leitura-do-relogio-digital', 'horas-e-meias-horas', 'minutos-e-segundos-no-mostrador', 'unidades-no-dia-a-dia', 'do-dia-ao-milenio', 'horarios-no-formato-de-24-horas', 'trocas-entre-unidades']),
    second:new Set(['intervalos-em-minutos', 'a-hora-de-terminar', 'ordem-dos-compromissos', 'duracao-entre-duas-horas', 'a-hora-de-comecar', 'atividades-em-etapas', 'comparacao-de-trajetos', 'pausas-e-tempo-em-atividade'])},
  nucleo:{split:7,
    first:new Set(['leitura-de-valores-em-reais', 'contagem-de-moedas', 'soma-de-cedulas', 'trocas-por-valores-iguais', 'comparacao-de-quantias', 'reais-e-centavos-juntos', 'o-valor-que-falta-na-troca']),
    second:new Set(['quanto-falta-para-comprar-', 'compras-na-feira', 'troco-no-caixa', 'pedidos-com-itens-repetidos', 'o-preco-escondido', 'economias-em-dupla', 'escolhas-na-cantina', 'planejamento-de-gastos'])},
};
function bySubject(id,a){
  return id==='final'||(Object.hasOwn(topics,id)&&
    !(id==='multiplicacao'&&a.title==='Multiplicação')&&
    !(id==='divisao'&&a.title==='Divisão')&&
    !(id==='nucleo'&&a.title==='Desafio final'));
}
function lessonPart(id,q){
  if(id==='final')return q.part;
  if(id==='nucleo'&&q.skill==='economias-em-dupla')return q.prompt.includes('empatar')?1:2;
  const {first,second,split}=topics[id];
  if(first.has(q.skill))return 1;
  if(second.has(q.skill))return 2;
  return q.position<=split?1:2;
}
function requiredPart(id,planet,a){
  if(a.result)return 0;
  const errors=new Set();
  const questions=new Map([...a.questions,...(a.practicePool||[])].map(q=>[q.id,q]));
  for(const r of answerHistory(a.responses||[],a.practiceResponses||[]).slice(a.videoCleared||0)){
    if(r.correct)continue;
    const part=lessonPart(id,questions.get(r.questionId));
    if(planet.watched?.includes(part)||a.skippedParts?.includes(part))continue;
    if(errors.has(part))return part;
    errors.add(part);
  }
  return 0;
}
function finishSubjectAttempt(planet,a,now){
  if(a.pendingPractice)return;
  if(a.result||a.videoDue||a.responses?.length!==a.questions.length)return;
  const correct=a.responses.filter(r=>r.correct).length,total=a.questions.length;
  const passed=correct>=requiredLessonAnswers(total);
  a.result={correct,total,passed,percent:correct*100/total,activeMs:[...a.responses,...(a.practiceResponses||[])].reduce((sum,r)=>sum+r.activeMs,0)};
  a.finishedAt=now;planet.completed=passed;
}

const canGuideLesson=role=>role==='admin'||role==='teacher';

function completeLessonVideo(record,{planetId='soma',attemptId,checkpoint,part,skip=false},now=Date.now(),role=null){
  requireValue(typeof skip==='boolean',400,'Opção de vídeo inválida.');
  requireValue(!skip||canGuideLesson(role),403,'Apenas professores e administradores podem pular a aula obrigatória.');
  requireValue(key(planetId)&&Object.hasOwn(videoMinimumMs,planetId),400,'Planeta sem videoaula.');
  const times=videoMinimumMs[planetId];
  const selected=part===undefined&&times.length===1?1:part;
  requireValue(Number.isInteger(selected)&&selected>=1&&selected<=times.length,400,'Escolha uma parte válida.');
  const planet=record?.planets?.[planetId],attempt=planet?.attempts?.[planet.currentId];
  if(attempt&&bySubject(planetId,attempt)){
    requireValue(attempt.id===attemptId,409,'Reabra o desafio.');
    const watched=planet.watched||[];
    const due=requiredPart(planetId,planet,attempt);
    if(!due&&!skip&&watched.includes(selected))return record;
    if(!due&&skip&&checkpoint===selected&&attempt.skippedParts?.includes(selected))return record;
    requireValue(!attempt.result&&checkpoint===due&&(!due||selected===due),409,'Confira a aula da matéria indicada.');
    if(skip){
      requireValue(due>0,409,'Não há aula obrigatória pendente.');
      // Dismiss only this subject for this attempt. It was not watched.
      attempt.skippedParts=[...(attempt.skippedParts||[]),selected];
    }else{
      const since=due?(attempt.videoDueAt??answerHistory(attempt.responses,attempt.practiceResponses||[]).at(-1).answeredAt):attempt.startedAt;
      requireValue(now-since>=times[selected-1],409,'Conclua a videoaula para continuar.');
      planet.watched=[...watched,selected];
    }
    attempt.videoDue=requiredPart(planetId,planet,attempt);
    if(attempt.videoDue)attempt.videoDueAt=now;
    finishSubjectAttempt(planet,attempt,now);
    return record;
  }
  requireValue(attempt&&attempt.id===attemptId&&Number.isInteger(checkpoint),409,'Tentativa inválida.');
  // Single lessons keep their original answer-count checkpoint for open tabs.
  // A full viewing at entry (checkpoint 0) earns the same credit as a required one.
  if(times.length===1&&checkpoint===0){
    requireValue(!skip&&!attempt.videoDue,409,'Não há aula opcional disponível.');
    if(watchedSingle(planet))return record;
    requireValue(!attempt.result&&now-attempt.startedAt>=times[0],409,'Conclua a videoaula para continuar.');
    planet.watched=[1];
    return record;
  }
  requireValue(checkpoint>=2,409,'Tentativa inválida.');
  if(attempt.videoCleared===checkpoint&&!attempt.videoDue)return record;
  requireValue(attempt.videoDue===checkpoint&&(skip||now-attempt.videoDueAt>=times[selected-1]),409,'Conclua a videoaula para continuar.');
  if(times.length===1){
    if(skip)attempt.skippedParts=[1];
    else planet.watched=[1];
  }
  attempt.videoCleared=checkpoint;
  attempt.videoDue=0;
  delete attempt.wrongStreak;
  finishSubjectAttempt(planet,attempt,now);
  return record;
}

// Existing checkpoints include follow-ups. Restore answer order before counting.
function answerHistory(responses,practice){
  const followUps=new Map(practice.map(r=>[r.parentQuestionId,r]));
  const history=[];
  for(const r of responses){
    history.push(r);
    if(followUps.has(r.questionId))history.push(followUps.get(r.questionId));
  }
  return history;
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
  const targeted=!lunar&&bySubject(planetId,attempt);
  requireValue(!(targeted?requiredPart(planetId,planet,attempt):attempt.videoDue),409,'Assista à videoaula antes de continuar.');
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
      attempt.result={correct,total:7,percent:correct*100/7,...moonRewards(correct),
        activeMs:responses.reduce((sum,r)=>sum+r.activeMs,0)};
      attempt.finishedAt=now;
    }
    return record;
  }
  if(targeted){
    attempt.videoDue=requiredPart(planetId,planet,attempt);
    if(attempt.videoDue)attempt.videoDueAt=now;
    finishSubjectAttempt(planet,attempt,now);
    return record;
  }
  if(!response.correct&&!attempt.videoCleared&&Object.hasOwn(videoMinimumMs,planetId)&&
     !(singleVideoPlanets.includes(planetId)&&watchedSingle(planet))&&
     !(planetId==="multiplicacao"&&attempt.title==="Multiplicação")&&
     !(planetId==="divisao"&&attempt.title==="Divisão")&&
     answerHistory(responses,practice).filter(r=>!r.correct).length>=2){
    attempt.videoDue=responses.length+practice.length;
    attempt.videoDueAt=now;
  }
  finishSubjectAttempt(planet,attempt,now);
  return record;
}
// Bank order also determines the order of the missions in each final.
function trainingSystem(number,field,missions,moons){
  return {number,field,seen:field+'Seen',final:'e'+number+'-final',
    banks:Object.freeze(Object.keys(missions)),missions,moons:new Map(moons)};
}
const SECOND_STAGE=trainingSystem(2,'stageTwo',{'e2-reta':3,'e2-formas':2,'e2-medidas':2},[
  ['e2-saltos',{parent:'e2-reta',mission:2,title:'Cálculos na reta'}],
  ['e2-sequencia',{parent:'e2-reta',mission:3,title:'Sequências numéricas'}],
  ['e2-solidos',{parent:'e2-formas',mission:1,title:'Sólidos e planificações'}],
  ['e2-planas',{parent:'e2-formas',mission:2,title:'Figuras planas'}],
  ['e2-comprimento',{parent:'e2-medidas',mission:1,title:'Medidas de comprimento'}],
  ['e2-malha',{parent:'e2-medidas',mission:2,title:'Área e perímetro'}]
]);
const THIRD_STAGE=trainingSystem(3,'stageThree',{'e3-p1':2,'e3-p2':2,'e3-p3':2,'e3-p4':2},[
  ['e3-p1-l1',{parent:'e3-p1',mission:2,title:'Problemas de multiplicação'}],
  ['e3-p2-l1',{parent:'e3-p2',mission:2,title:'Partes e problemas de divisão'}],
  ['e3-p3-l1',{parent:'e3-p3',mission:1,title:'Medidas de massa'}],
  ['e3-p3-l2',{parent:'e3-p3',mission:2,title:'Medidas de capacidade'}],
  ['e3-p4-l1',{parent:'e3-p4',mission:2,title:'Tabelas e gráficos'}]
]);
const TRAINING_STAGES=[SECOND_STAGE,THIRD_STAGE];
function trainingStage(id){
  return TRAINING_STAGES.find(stage=>stage.banks.includes(id)||stage.moons.has(id)||stage.final===id);
}
function trainingSources(id){
  const stage=trainingStage(id);
  requireValue(stage,400,'Desafio inválido.');
  return id===stage.final?stage.banks:[stage.moons.get(id)?.parent??id];
}
function trainingChoice(pool,seen,pick,counts){
  const fresh=pool.filter(q=>!seen.has(q.id));
  let candidates=fresh.length?fresh:pool;
  // Several missions have only two skills per level. Spread the draws across them.
  if(counts){
    const uses=q=>counts.get(q.skill)||0;
    const least=Math.min(...candidates.map(uses));
    candidates=candidates.filter(q=>uses(q)===least);
  }
  if(fresh.length)return candidates[pick(candidates.length)];
  return candidates.reduce((a,b)=>seen.get(a.id)<seen.get(b.id)?a:b);
}
function trainingMoonQuestions(groups,mission,seen,pick){
  function draw(offset,count){
    const pool=groups.slice(offset,offset+5).flat().filter(q=>q.mission===mission);
    requireValue(pool.length>=count,503,'Questões insuficientes para esta lua.');
    const counts=new Map();
    return Array.from({length:count},()=>{
      const q=trainingChoice(pool,seen,pick,counts);
      pool.splice(pool.indexOf(q),1);
      counts.set(q.skill,(counts.get(q.skill)||0)+1);
      return q;
    });
  }
  return [...draw(5,3),...draw(10,4)];
}
function trainingGroups(banks,source,stage){
  const bank=banks[source];
  requireValue(bank?.planetId===source&&bank.stage===stage.number&&bank.questions?.length===300,503,'Banco de questões indisponível.');
  const groups=validateBank(bank);
  requireValue(bank.questions.every(q=>q.id.startsWith(source+'-')&&q.choices.length===4&&q.art?.type==='tempo'&&Array.isArray(q.art.items)),503,'Questões indisponíveis.');
  return groups;
}
// Each published mission supplies four items, just as each video does in stage one.
// Select one candidate per original slot so variants of a skill never appear together.
function trainingFinal(stage,banks,seen,pick){
  const lessons=stage.banks.flatMap(source=>{
    const groups=trainingGroups(banks,source,stage);
    const missions=Array.from({length:stage.missions[source]},()=>[]);
    for(const group of groups){
      const {mission,skill}=group[0];
      requireValue(Number.isInteger(mission)&&missions[mission-1]&&skill&&
        group.every(q=>q.mission===mission&&q.skill===skill),503,'Conteúdo do desafio final indisponível.');
      missions[mission-1].push(trainingChoice(group,seen,pick));
    }
    return missions;
  });
  const questions=finalQuestions(lessons,pick),total=lessons.length*4;
  requireValue(questions?.length===total&&new Set(questions.map(q=>q.id)).size===total,
    503,'Não foi possível montar o desafio final da Etapa '+stage.number+'.');
  return questions;
}
function trainingRound(banks,id,history=[],pick=randomInt){
  const stage=trainingStage(id);
  requireValue(stage,400,'Desafio inválido.');
  const seen=new Map(history.map((key,i)=>[key,i]));
  let questions,title;
  if(id===stage.final){
    title='Desafio final';
    questions=trainingFinal(stage,banks,seen,pick);
  }else{
    const moon=stage.moons.get(id),source=moon?.parent??id;
    const groups=trainingGroups(banks,source,stage);
    title=moon?.title??banks[source].title;
    questions=moon?trainingMoonQuestions(groups,moon.mission,seen,pick)
      :groups.map(group=>trainingChoice(group,seen,pick));
  }
  for(const q of questions){
    seen.delete(q.id);
    seen.set(q.id,seen.size);
  }
  return {title,questions,seen:[...seen.keys()].slice(-300*stage.banks.length)};
}
function requireTraining(record,id,role){
  const stage=trainingStage(id);
  requireValue(stage,400,'Desafio inválido.');
  if(role==='admin')return stage;
  requireValue(PLANETS.every(key=>record?.planets?.[key]?.completed===true),403,'Conclua a primeira etapa.');
  if(stage===THIRD_STAGE){
    const required=[...SECOND_STAGE.banks,SECOND_STAGE.final];
    requireValue(required.every(key=>record?.stageTwo?.[key]?.result?.passed===true),403,'Conclua a segunda etapa.');
  }
  return stage;
}
function trainingState(record,{planetId:id,retry=false,previousRoundId},role){
  const stage=requireTraining(record,id,role);
  const current=record?.[stage.field]?.[id];
  requireValue(typeof retry==='boolean',400,'Tentativa inválida.');
  if(!retry)return current;
  requireValue(!stage.moons.has(id),409,'O desafio lunar tem uma única tentativa.');
  requireValue(key(previousRoundId),400,'Tentativa anterior inválida.');
  if(current?.previousId===previousRoundId)return current;
  requireValue(current?.roundId===previousRoundId&&current.result?.passed===false,409,'Esta tentativa não pode ser reiniciada.');
  return null;
}
function startTraining(record,body,role,banks,now,pick=randomInt){
  if(trainingState(record,body,role))return record;
  record??={};
  const id=body.planetId,stage=trainingStage(id);
  const attempts=record[stage.field]??={},previous=attempts[id];
  const {title,questions,seen}=trainingRound(banks,id,record[stage.seen],pick);
  record[stage.seen]=seen;
  // Only a failed planet attempt can be replaced. Keep the assigned questions
  // stable for resuming, grading and review, even if a bank is updated.
  attempts[id]={roundId:randomUUID(),number:(previous?.number||0)+1,previousId:previous?.roundId??null,
    ...(stage===SECOND_STAGE&&previous?.watched?.length?{watched:previous.watched}:{}),
    title,questions,startedAt:now,responses:[]};
  return record;
}
function trainingVideoState(id,attempt){
  if(!Object.hasOwn(secondLessons,id))return {};
  const watched=attempt.watched||[],errors=new Set();
  if(!attempt.result){
    // Responses are appended in assignment order. The final uses global parts,
    // while each moon has a single video and planets use the bank's mission.
    for(const [i,r] of (attempt.responses||[]).entries()){
      if(r.correct)continue;
      const q=attempt.questions[i];
      const part=id===SECOND_STAGE.final?q.part:SECOND_STAGE.moons.has(id)?1:q.mission;
      if(!Number.isInteger(part)||!secondLessons[id].parts[part-1]||
         watched.includes(part)||attempt.skippedParts?.includes(part))continue;
      if(errors.has(part))return {watched,videoDue:part};
      errors.add(part);
    }
  }
  return {watched,videoDue:0};
}
function completeTrainingVideo(record,{planetId:id,roundId,part,checkpoint,skip=false},role,now){
  const stage=requireTraining(record,id,role);
  requireValue(stage===SECOND_STAGE&&Number.isInteger(part)&&secondLessons[id].parts[part-1]&&typeof skip==='boolean',400,'Aula inválida.');
  requireValue(!skip||canGuideLesson(role),403,'Apenas professores e administradores podem pular a aula obrigatória.');
  const attempt=record?.[stage.field]?.[id];
  requireValue(attempt&&attempt.roundId===roundId,409,'A tentativa mudou. Reabra o desafio.');
  const {watched,videoDue}=trainingVideoState(id,attempt);
  if(skip?attempt.skippedParts?.includes(part):watched.includes(part))return record;
  requireValue(!attempt.result&&checkpoint===videoDue&&(!videoDue||videoDue===part),409,'Confira a aula da matéria indicada.');
  if(skip){
    requireValue(videoDue,409,'Não há aula obrigatória pendente.');
    (attempt.skippedParts??=[]).push(part);
  }else{
    const since=videoDue?(attempt.videoDueAt??attempt.responses.at(-1).answeredAt):attempt.startedAt;
    requireValue(now-since>=secondLessons[id].parts[part-1].minimumMs,409,'Conclua a videoaula para continuar.');
    attempt.watched=[...watched,part];
  }
  finishTraining(stage,id,attempt,now);
  return record;
}
function submitTraining(record,{planetId:id,roundId,questionId,choiceId,activeMs=0},role,now){
  const stage=requireTraining(record,id,role);
  const attempt=record?.[stage.field]?.[id];
  requireValue(attempt&&attempt.roundId===roundId,409,'A tentativa mudou. Reabra o desafio.');
  requireValue(key(questionId)&&key(choiceId)&&Number.isSafeInteger(activeMs)&&activeMs>=0&&activeMs<=86400000,400,'Resposta inválida.');
  const responses=attempt.responses??=[];
  const saved=responses.find(r=>r.questionId===questionId);
  if(saved){
    requireValue(saved.choiceId===choiceId,409,'A resposta já foi registrada.');
    return record;
  }
  requireValue(!trainingVideoState(id,attempt).videoDue,409,'Assista à videoaula antes de continuar.');
  const q=attempt.questions[responses.length];
  requireValue(!attempt.result&&q?.id===questionId,409,'Responda à questão atual.');
  requireValue(q.choices.some(c=>c.id===choiceId),400,'Alternativa inválida.');
  responses.push({questionId,choiceId,correct:q.answerId===choiceId,answeredAt:now,activeMs});
  finishTraining(stage,id,attempt,now);
  return record;
}
function finishTraining(stage,id,attempt,now){
  if(trainingVideoState(id,attempt).videoDue){
    attempt.videoDueAt=now;
    return;
  }
  const responses=attempt.responses||[];
  const total=attempt.questions.length;
  if(!attempt.result&&responses.length===total){
    const correct=responses.filter(r=>r.correct).length,moon=stage.moons.has(id);
    const required=moon?0:requiredLessonAnswers(total),passed=correct>=required;
    const reward=moon?moonRewards(correct):lessonRewards({correct,total,passed},attempt.number,0,id===stage.final?'final':id);
    attempt.result={correct,total,required,passed,percent:100*correct/total,...reward,
      activeMs:responses.reduce((sum,r)=>sum+r.activeMs,0)};
    attempt.finishedAt=now;
  }
}
function trainingProgress(record,stage){
  return Object.fromEntries(Object.entries(record?.[stage.field]||{}).filter(([id])=>trainingStage(id)===stage).map(([id,a])=>[
    id,{roundId:a.roundId,number:a.number,answered:a.responses?.length||0,total:a.questions.length,result:a.result??null}
  ]));
}
function trainingLesson(record,id,role){
  const stage=trainingStage(id),a=record[stage.field][id];
  return {id,stage:stage.number,title:a.title,roundId:a.roundId,number:a.number,[stage.field]:trainingProgress(record,stage),
    ...trainingVideoState(id,a),
    questions:a.questions.map((q,i)=>({...publicQuestion(q,canGuideLesson(role)),position:i+1})),
    responses:(a.responses||[]).map(({choiceId,correct})=>({choiceId,correct})),result:a.result??null,
    credits:journeyRewards(record).credits};
}
function publicQuestion(q,showKey){
  return {id:q.id,...(q.part?{part:q.part}:{}),version:q.version,position:q.position,difficulty:q.difficulty,...(q.art?{art:q.art}:{}),story:q.story||'',prompt:q.prompt,choices:q.choices.map(c=>({id:c.id,text:c.text})),
    ...(showKey?{correctChoiceId:q.answerId}:{})};
}
// Keep receipts from the short-lived color catalog. Ignoring them when
// deriving the balance restores the credits exactly once, even on retries.
function colorPurchase(key){
  return key.startsWith('ovniPaint:')||key.startsWith('glow:');
}
function hasColorPurchases(record){
  return Object.keys(record?.workshop?.purchases||{}).some(colorPurchase);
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
  // Each site can have at most one paid outcome. Reopening and review never add another.
  for(const stage of TRAINING_STAGES){
    for(const [id,a] of Object.entries(record?.[stage.field]||{})){
      if(trainingStage(id)!==stage||!a.result?.passed)continue;
      points+=a.result.points;
      credits+=a.result.credits;
    }
  }
  // Other purchases retain the actual amount paid, even after price changes.
  const spent=Object.entries(record?.workshop?.purchases||{}).reduce(
    (sum,[key,price])=>colorPurchase(key)?sum:sum+price,0);
  return {points,credits:Math.max(0,credits-spent),byAttempt};
}
function workshopFor(record,role){
  const unlimited=role==='teacher'||role==='admin';
  const starter={...SHIP_BONUS,...record?.workshop?.starter};
  // Preserve an existing student's design as their one bonus in each category.
  // The first save freezes these choices before we replace the old outfit.
  if(!record?.workshop&&record?.outfit&&!unlimited){
    const saved=shipOutfit(record.outfit);
    for(const part of Object.keys(starter)){
      if(SHIP_PRICES[part][saved[part]]>0)starter[part]=saved[part];
    }
  }
  const purchases={...record?.workshop?.purchases};
  // Honor designs already on a student's ship while they were free. Only
  // inspect the previously stored outfit, never the proposed one.
  if(!unlimited&&record?.outfit?.decals){
    for(const {id} of readDecals(record.outfit.decals)||[])purchases['decals:'+id]??=0;
  }
  // The first system includes the final challenge. Its optional moons never gate the reward.
  const ovniUnlocked=role==='admin'||role==='dev'||PLANETS.every(id=>record?.planets?.[id]?.completed===true);
  return {unlimited,starter,purchases,ovniUnlocked};
}
function outfitFor(record,workshop){
  let outfit=record?.outfit??null;
  const restored=restoreOvniKit(outfit?.ovniKit);
  if(restored!==outfit?.ovniKit)outfit={...outfit,ovniKit:restored};
  if(outfit?.model==='ovni'&&!workshop.ovniUnlocked){
    const classic={...outfit};delete classic.model;
    return classic;
  }
  return outfit;
}
// Test builds could be saved before the OVNI had prices. Keep that design as
// a preview in the bay, without spending credits or granting permanent items.
function publicEquipment(record,role){
  const workshop=workshopFor(record,role);
  const outfit=outfitFor(record,workshop);
  if(!workshop.unlimited&&(outfit?.ovniKit||outfit?.ovniPaint)){
    const {ovniPaint,ovniKit}=outfit;
    const pending=shipOrder({model:'ovni',ovniPaint,ovniKit},workshop);
    if(Object.keys(pending).length){
      if(workshop.ovniUnlocked)workshop.ovniPreview={ovniPaint,ovniKit};
      return {workshop,outfit:withoutPendingOvni(outfit,pending)};
    }
  }
  return {workshop,outfit};
}
function lessonVideoState(id,planet,a){
  if(bySubject(id,a))return {watched:planet.watched||[],videoDue:requiredPart(id,planet,a)};
  // Older clients interpret a "watched" array as a list of selectable subjects.
  // Keep the single-video checkpoint format until that lesson has been seen.
  if(singleVideoPlanets.includes(id)&&watchedSingle(planet))return {watched:[1],videoDue:0};
  return {videoDue:a.videoDue||0};
}
function publicJourney(record,role=null,studentAnswerKey=false){
  const {credits,byAttempt}=journeyRewards(record);
  // Showing a key grants no staff actions, including skipping a required lesson.
  const canViewAnswerKey=canGuideLesson(role)||(role==='student'&&studentAnswerKey===true);
  const question=q=>publicQuestion(q,canViewAnswerKey);
  const publicMoon=(m,title)=>m?{id:m.id,number:1,title,questions:m.questions.map(question),
    responses:(m.responses||[]).map(({questionId,choiceId,correct})=>({questionId,choiceId,correct})),
    result:m.result||null}:null;
  const extras={};
  for(const stage of TRAINING_STAGES){
    if(record?.[stage.field])extras[stage.field]=trainingProgress(record,stage);
  }
  if(role==='student'&&record?.ovniVisits){
    extras.ovniVisits={preview:record.ovniVisits.preview===true,reveal:record.ovniVisits.reveal===true};
  }
  for(const spec of Object.values(MOONS)){
    if(record?.[spec.field]&&canPlayMoon(record,spec,role))extras[spec.field]=publicMoon(record[spec.field],spec.title);
  }
  const {workshop,outfit}=publicEquipment(record,role);
  return {...extras,credits,workshop,outfit,...(canViewAnswerKey?{canViewAnswerKey:true}:{}),
    ...(canGuideLesson(role)?{canSkipVideo:true}:{}),planets:Object.fromEntries(PLANETS.map(id=>{
    const p=record?.planets?.[id],a=p?.attempts?.[p.currentId];
    return [id,{completed:p?.completed===true,attempt:a?{
      id:a.id,number:a.number,title:a.title,...lessonVideoState(id,p,a),
      practice:a.pendingPractice?question(a.practicePool[a.responses.length-1]):null,
      lastPractice:(a.practiceResponses||[]).at(-1)||null,
      questions:a.questions.map(question),
      responses:(a.responses||[]).map((r,i)=>({questionId:r.questionId,choiceId:r.choiceId,correct:r.correct,...(r.correct&&typeof a.questions[i].explanation==='string'?{explanation:a.questions[i].explanation}:{})})),
      result:a.result?{...a.result,...(byAttempt.get(a)||{points:0,credits:0})}:null
    }:null}];
  }))};
}
module.exports={trainingRound,trainingStage,trainingSources,trainingState,startTraining,submitTraining,trainingLesson,trainingProgress,trainingVideoState,completeTrainingVideo,moonSpec,PLANETS,FINAL_PLANETS,attemptState,ApiError,requireValue,key,validateBank,startAttempt,submitAnswer,completeLessonVideo,clearRepeatedVideos,journeyRewards,hasColorPurchases,workshopFor,outfitFor,publicEquipment,publicJourney};
