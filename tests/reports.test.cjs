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
test('routes accept portal preflight and require credentials',async()=>{
  const handle=reportsHandler(()=>{throw Error('unexpected');});
  for(const [method,code] of [['OPTIONS',204],['GET',401]]){
    const headers={};const response={setHeader(k,v){headers[k]=v;},status(n){this.statusCode=n;return this;},end(){},json(){}};
    await handle({method,headers:{origin:'https://www.nexuscnd.com.br'}},response);
    assert.equal(response.statusCode,code);assert.equal(headers['Access-Control-Allow-Origin'],'https://www.nexuscnd.com.br');
  }
});