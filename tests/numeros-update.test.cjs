const test=require('node:test'),assert=require('node:assert/strict');
const {startAttempt,submitAnswer,publicJourney}=require('../server/learning.cjs');
const bank=require('../server/numeros-300.json');
const old=structuredClone(bank);
old.version='numeros-c1-300-revisao';
for(const q of old.questions){q.version='v1';q.prompt='Anterior';}
const start=(record,id,source)=>startAttempt(record,id,source,{},100,()=>0,'admin');
test('Resume Números with fresh pending questions, preserving grades and pending practice',()=>{
 const record=start(null,'soma',old),p=record.planets.soma,a=p.attempts[p.currentId],q=a.questions[0];
 const oldNext=a.questions[1],oldPractice=a.practicePool[0];
 submitAnswer(record,{planetId:'soma',attemptId:a.id,questionId:q.id,choiceId:q.choices.find(c=>c.id!==q.answerId).id,activeMs:100,requestId:a.id+':'+q.id});
 const snapshot=structuredClone(a.responses);
 start(record,'soma',bank);
 assert.deepEqual(a.responses,snapshot);
 assert.equal(a.questions[0],q);
 assert.notEqual(oldNext.id,a.questions[1].id);
 assert.notEqual(oldPractice.id,a.practicePool[0].id);
 assert.ok([...a.questions.slice(1),...a.practicePool].every(q=>q.version==='contexto-v3'));
 assert.equal(publicJourney(record).planets.soma.attempt.practice.version,'contexto-v3');
 const migrated=structuredClone(record);
 start(record,'soma',bank);
 assert.deepEqual(record,migrated);
});
test('A completed attempt stays intact and the moon keeps its difficulty mix',()=>{
 const record=start(null,'soma',old),p=record.planets.soma;
 p.attempts[p.currentId].result={passed:true};p.completed=true;
 const saved=structuredClone(p);
 start(record,'soma',bank);assert.deepEqual(p,saved);
 start(record,'lua-soma',old);start(record,'lua-soma',bank);
 assert.ok(record.moon.questions.every((q,i)=>q.position===i+1&&q.version==='contexto-v3'&&q.difficulty===(i<3?'medium':'hard')));
});
