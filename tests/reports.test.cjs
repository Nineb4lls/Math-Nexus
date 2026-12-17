'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {report}=require('../server/reports.cjs');
const {reportsHandler}=require('../server/reports-handler.cjs');
const {builtInBank}=require('../server/planet-banks.cjs');
const {startAttempt,submitAnswer,completeLessonVideo}=require('../server/learning.cjs');
const now=Date.now()-60000,people={p:{role:'teacher',classId:'a',classIds:['unsafe']},x:{role:'student',classId:'a'},y:{role:'student',classId:'b'},z:{role:'student',classId:'a'},admin:{role:'admin'}};
let record=startAttempt(null,'soma',builtInBank('soma'),{},now);
for(let n=0;n<2;n++){
  const planet=record.planets.soma,attempt=planet.attempts[planet.currentId];
  for(const [i,q] of attempt.questions.entries()){submitAnswer(record,{planetId:'soma',attemptId:attempt.id,questionId:q.id,choiceId:i<10+n?q.answerId:q.choices.find(c=>c.id!==q.answerId).id,activeMs:500,requestId:attempt.id+':'+q.id},now+n*100+1+i);
    if(attempt.videoDue)completeLessonVideo(record,{planetId:'soma',attemptId:attempt.id,checkpoint:attempt.videoDue},attempt.videoDueAt+84000);
    if(attempt.pendingPractice){const extra=attempt.practicePool[i];submitAnswer(record,{planetId:"soma",attemptId:attempt.id,questionId:extra.id,choiceId:extra.answerId,activeMs:100,requestId:attempt.id+":"+extra.id},now+n*100+2+i);}
  }
  if(n===0)record=startAttempt(record,'soma',builtInBank('soma'),{retry:true,previousAttemptId:attempt.id},now+100);
}
const db={directory:async path=>path==='classes'?{a:{grade:'3º Ano'},b:{grade:'4'},unsafe:{grade:'5'}}:path==='authorized_users/p'?{classIds:['b']}:people[path.split('/')[1]],roster:async()=>people,get:async path=>path==='students/x'?record:null};
const url=c=>new URL('https://x/?classId='+c+'&periodPreset=all');
test('scopes both routes and ignores self-editable secondary assignments',async()=>{
  for(const [uid,c,target] of [['x','a',null],['p','all',null],['p','unsafe',null],['p','a','y']])await assert.rejects(report(db,{uid},url(c),target),{status:403});
  assert.equal((await report(db,{uid:'p'},url('b'),'y')).detail.student.uid,'y');
  assert.equal((await report(db,{uid:'admin'},url('all'))).report.students.length,3);
});
test('reports count enrollment, retries and stored historical questions',async()=>{
  const {report:r}=await report(db,{uid:'p'},url('a'));
  assert.deepEqual(r.kpis,{participatingStudents:1,totalEnrolledStudents:2,completedAttempts:2,averageAccuracyPercent:73,studentsCompletedPlanet:1,newCompletionsInPeriod:1});
  assert.equal(r.weeklyEvolution.at(-1).studentsEvaluated,1);
  assert.equal(r.attemptProgression.completedAfterRetry,1);
  assert.equal(r.difficultyBreakdown.reduce((n,d)=>n+d.total,0),30);
  const {detail}=await report(db,{uid:'p'},url('a'),'x');
  assert.equal(detail.attempts.length,2);assert.equal(detail.attempts[0].activeMs,7900);assert.ok(detail.attempts[0].items[0].art);
});
test('content is restored from stored IDs on retries without counting practice twice',async()=>{
  const before=structuredClone(record);
  const {report:r}=await report(db,{uid:'p'},url('a'));
  assert.equal(r.skillsMapped,true);
  assert.equal(r.skillsBreakdown.length,15);
  assert.equal(r.skillsBreakdown.reduce((n,s)=>n+s.total,0),30);
  assert.equal(r.skillsBreakdown.reduce((n,s)=>n+s.correct,0),21);
  assert.equal(r.skillsBreakdown[0].correct,0);
  assert.equal(r.skillsBreakdown[0].needsAttention,true);
  assert.ok(r.skillsBreakdown.every(s=>s.studentCount===1&&s.isLowSample&&s.reviewSuggestion));
  const {detail}=await report(db,{uid:'p'},url('a'),'x');
  for(const a of detail.attempts){
    assert.equal(a.skillBreakdown.length,15);
    assert.equal(a.items[0].skillLabel,'Contagem de dezenas');
    const error=a.items.find(i=>!i.isCorrect);
    assert.equal(error.reinforcement.skillKey,error.skillKey);
    assert.equal(error.reinforcement.skillLabel,error.skillLabel);
    assert.equal(error.reinforcement.isCorrect,true);
    assert.equal(a.skillBreakdown.find(s=>s.skillKey===error.skillKey).correct,0);
  }
  assert.deepEqual(record,before);
});

test('class skills respect planet, answer date, distinct students and pending answers',async()=>{
  const query=url('a');
  query.searchParams.set('planetId','divisao');
  query.searchParams.set('periodPreset','7d');
  const stored=correct=>{
    const questions=['intervalos-em-minutos','a-hora-de-terminar','a-hora-de-comecar','ordem-dos-compromissos']
      .map((skill,i)=>({id:'stored-'+i,position:i+1,skill,difficulty:'medium',choices:[]}));
    const responses=[false,correct,true].map((value,i)=>({
      questionId:questions[i].id,correct:value,answeredAt:i===0?now-10*86400000:now
    }));
    const attempt={id:'a1',number:1,startedAt:now-12*86400000,questions,responses,
      practicePool:[null,{id:'follow',choices:[],story:'Uma viagem de ônibus.'}]};
    return {planets:{...record.planets,divisao:{attempts:{a1:attempt}}}};
  };
  const service={...db,get:async path=>stored(path==='students/x')};
  const {report:r}=await report(service,{uid:'p'},query);
  assert.equal(r.skillsMapped,true);
  assert.equal(r.skillsBreakdown.length,2);
  const [end,start]=r.skillsBreakdown;
  assert.equal(end.skillLabel,'Cálculo do horário de término');
  assert.equal(end.percent,50);
  assert.equal(end.total,2);
  assert.equal(end.studentCount,2);
  assert.equal(end.incorrectStudentCount,1);
  assert.equal(end.isLowSample,false);
  assert.equal(start.percent,100);
  assert.equal(start.needsAttention,false);
  const {detail}=await report(service,{uid:'p'},query,'z');
  const follow=detail.attempts.find(a=>a.planetId==='divisao').items[1].reinforcement;
  assert.equal(follow.skillLabel,end.skillLabel);
  assert.equal(follow.isCorrect,null);
  assert.equal(follow.story,'Uma viagem de ônibus.');
});

test('empty and unrecognized answers never manufacture a content difficulty',async()=>{
  const {report:empty}=await report(db,{uid:'p'},url('b'));
  assert.equal(empty.skillsMapped,false);
  assert.deepEqual(empty.skillsBreakdown,[]);
  const old=structuredClone(record);
  for(const attempt of Object.values(old.planets.soma.attempts)){
    for(const q of [...attempt.questions,...attempt.practicePool])q.id='unknown-'+q.id;
    for(const r of attempt.responses)r.questionId='unknown-'+r.questionId;
  }
  const {report:r}=await report({...db,get:async()=>old},{uid:'p'},url('a'));
  assert.equal(r.skillsMapped,false);
  assert.deepEqual(r.skillsBreakdown,[]);
  assert.notEqual(r.skillsStatusMessage,empty.skillsStatusMessage);
  assert.equal(r.difficultyBreakdown.reduce((n,d)=>n+d.total,0),60);
});

test('all 75 published slots and all 32 final questions resolve to classroom topics',()=>{
  const {questionSkill}=require('../server/report-skills.cjs');
  const {finalBanks}=require('./final-banks.cjs');
  const keys=new Set();
  for(const bank of ['soma','mapas','adsub','tempo','real']){
    for(let p=1;p<=15;p++){
      const first=questionSkill({id:bank+'-p'+p+'-v1'});
      assert.ok(first.skillLabel);
      assert.deepEqual(first,questionSkill({id:bank+'-p'+p+'-v20'}));
      keys.add(first.skillKey);
    }
  }
  assert.equal(keys.size,75);
  for(const q of builtInBank('subtracao').questions)assert.equal(questionSkill(q).skillKey,q.skill);
  assert.equal(questionSkill({skill:'quanto-falta-para-comprar-'}).skillKey,'quanto-falta-para-comprar');
  assert.equal(questionSkill({id:'divisao-p1-v1'},'base-v1').skillLabel,'Divisão em partes iguais');
  assert.equal(questionSkill({id:'final-q17',version:'other'}).skillLabel,null);
  const {planets:{final:planet}}=startAttempt(null,'final',finalBanks(),{},now,n=>n-1,'admin');
  const final=planet.attempts[planet.currentId].questions;
  assert.equal(final.length,32);
  assert.ok(final.every(q=>keys.has(questionSkill(q).skillKey)));
  assert.ok(final.every(q=>!q.id.startsWith('final-q')));
  // Historical, generated attempts retain their old mapping.
  assert.equal(questionSkill({id:'soma-p5-v20'},'final-v2').skillKey,'leitura-do-abaco');
  assert.equal(questionSkill({id:'final-q30'},'final-v2').skillLabel,'Cálculo de troco');
});

test('equal error rates prioritize more affected students and use the exact 70% boundary',()=>{
  const {SkillTotals}=require('../server/report-skills.cjs');
  const totals=new SkillTotals();
  function answer(skillKey,student,isCorrect){
    totals.add({skillKey,skillLabel:skillKey,isAnswered:true,isCorrect},student);
  }
  for(let i=0;i<10;i++)answer('C','x',i<7);
  for(let i=0;i<6;i++)answer('A','x',i<3);
  for(const uid of ['x','z']){
    answer('B',uid,false);
    answer('B',uid,true);
  }
  const rows=totals.rows();
  assert.deepEqual(rows.map(s=>s.skillKey),['B','A','C']);
  assert.equal(rows[0].incorrectStudentCount,2);
  assert.equal(rows[2].needsAttention,false);
});

test('historical Subtração attempts and practice stay separate from Mapas e figuras',async()=>{
  const {questionSkill}=require('../server/report-skills.cjs');
  const questions=Array.from({length:15},(_,i)=>({
    id:'subtracao-p'+(i+1)+'-v1',position:i+1,difficulty:['easy','medium','hard'][Math.floor(i/5)],choices:[]
  }));
  const old={id:'old',number:1,title:'Subtração',bankVersion:'base-v1',startedAt:now,questions,
    responses:questions.map((q,i)=>({questionId:q.id,correct:i<11,answeredAt:now+1})),
    practicePool:questions.map(q=>({...q,id:q.id.replace('v1','v2')}))};
  const stored={planets:{subtracao:{attempts:{old}}}};
  const service={...db,get:async path=>path==='students/x'?stored:null};
  const query=url('a');query.searchParams.set('planetId','subtracao');
  const {report:r}=await report(service,{uid:'p'},query);
  assert.equal(r.skillsBreakdown.length,6);
  assert.equal(r.skillsBreakdown.reduce((n,s)=>n+s.total,0),15);
  assert.equal(r.skillsBreakdown[0].skillLabel,'Subtrações sucessivas');
  assert.equal(r.skillsBreakdown[0].correct,1);
  assert.equal(r.skillsBreakdown[0].total,5);
  assert.equal(r.skillsBreakdown[0].incorrectStudentCount,1);
  assert.equal(r.skillsBreakdown[0].studentCount,1);
  const {detail}=await report(service,{uid:'p'},query,'x');
  assert.equal(detail.attempts[0].planetLabel,'Subtração');
  assert.equal(detail.attempts[0].items[14].reinforcement.skillLabel,'Subtrações sucessivas');
  assert.equal(questionSkill({id:'subtracao-p1-v1'},'base-v1').skillKey,'subtracao-retirada');
  assert.equal(questionSkill({id:'mapas-p1-v1'},'mapas-c2-v1').skillKey,'posicao-relativa');
  assert.equal(questionSkill({id:'subtracao-p16-v1'},'base-v1').skillKey,null);
});

test('routes accept portal preflight and require credentials',async()=>{
  const handle=reportsHandler(()=>{throw Error('unexpected');});
  for(const [method,code] of [['OPTIONS',204],['GET',401]]){
    const headers={};const response={setHeader(k,v){headers[k]=v;},status(n){this.statusCode=n;return this;},end(){},json(){}};
    await handle({method,headers:{origin:'https://www.nexuscnd.com.br'}},response);
    assert.equal(response.statusCode,code);assert.equal(headers['Access-Control-Allow-Origin'],'https://www.nexuscnd.com.br');
  }
});