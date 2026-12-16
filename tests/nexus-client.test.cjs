const test=require('node:test'),assert=require('node:assert/strict');
const {NexusClient,applyNexusJourney}=require('../dist/nexus-client.js');
function fixture(correct=0,count=0){
  const questions=Array.from({length:15},(_,i)=>({id:'q'+i,version:'v1',position:i+1,difficulty:['easy','medium','hard'][Math.floor(i/5)],prompt:'Questão '+i,choices:[{id:'a',text:'1'},{id:'b',text:'2'}]}));
  return {planets:{soma:{completed:count===15&&correct>=11,attempt:{id:'a1',number:1,title:'Números',questions,responses:questions.slice(0,count).map((q,i)=>({questionId:q.id,choiceId:'a',correct:i<correct,explanation:'Solução'})),...(count===15?{result:{correct,passed:correct>=11}}:{})}}}};
}
const worlds=()=>[{id:'soma',nome:'Números'}];
test('imports 15 ordered questions without importing answer keys; only confirmed answers expose feedback',()=>{
  const journey=fixture(1,2),w=worlds();journey.planets.soma.attempt.questions[0].correctAnswer='2';
  const state=applyNexusJourney(journey,w,{});
  assert.equal(state.solved[0],2);assert.equal(w[0].perguntas[0][2],null);
  assert.equal(w[0].perguntas[0][4],'Solução');assert.equal(w[0].perguntas[1][4],'');
  assert.equal(state.completed[0],false);
});
test('rejects wrong ordering, missing positions and duplicate questions atomically',()=>{
  for(const mutate of [j=>j.planets.soma.attempt.questions.pop(),j=>j.planets.soma.attempt.questions[0].difficulty='hard',j=>j.planets.soma.attempt.questions[1].id='q0']){
    const j=fixture(),w=worlds();mutate(j);assert.throws(()=>applyNexusJourney(j,w,{}));assert.equal(w[0].serverManaged,undefined);
  }
});
test('approval boundary and final result must agree with server responses',()=>{
  for(const n of [10,11,15]){const w=worlds();applyNexusJourney(fixture(n,15),w,{});assert.equal(w[0].serverResult.passed,n>=11);}
  const j=fixture(10,15);j.planets.soma.attempt.result.passed=true;assert.throws(()=>applyNexusJourney(j,worlds(),{}));
});
test('server identity required before loading progress; sends code by POST',async()=>{
  const calls=[],c=new NexusClient({fetcher:async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>url.endsWith('exchange')?{student:{uid:'u1'},csrfToken:'csrf'}:fixture()};}});
  await c.connect('one-use-code');assert.equal(c.session.student.uid,'u1');
  assert.equal(calls[0].url,'/api/math/session/exchange');assert.equal(calls[0].options.body,JSON.stringify({code:'one-use-code'}));
  assert.equal(calls[1].url,'/api/math/journey');assert.equal(calls[1].options.cache,'no-store');
});
test('failed authentication never produces a session or loads a local fallback',async()=>{
  const c=new NexusClient({fetcher:async()=>({ok:false,status:401})});
  await assert.rejects(c.connect('bad'),/Entre novamente/);assert.equal(c.session,null);assert.equal(c.journey,null);
});
test('clock excludes hidden and outside time, preserves question time on return',()=>{
  let now=0;const c=new NexusClient({now:()=>now});
  c.track('q1',true);now=100;c.track('q1',false);now=10000;c.track('q1',true);now=10200;c.track('q1',false);
  assert.equal(c.elapsed,300);c.track('q2',true);assert.equal(c.elapsed,0);
});
test('lost response retry keeps original choice, request id and active time',async()=>{
  const calls=[];let now=0;
  const c=new NexusClient({now:()=>now,fetcher:async(url,o)=>{calls.push(JSON.parse(o.body));if(calls.length===1)throw Error('offline');return {ok:true,json:async()=>fixture(1,1)};}});
  c.session={csrfToken:'csrf'};c.journey=fixture();c.track('a1:q0',true);now=250;
  await assert.rejects(c.answer('soma','q0','a'),/offline/);now=9000;
  await c.answer('soma','q0','b');assert.deepEqual(calls[0],calls[1]);assert.equal(calls[1].activeMs,250);assert.equal(c.pending,null);
});
test('new attempt explicitly names previous attempt for idempotent retry',async()=>{
  let sent;const c=new NexusClient({fetcher:async(url,o)=>{sent=JSON.parse(o.body);return {ok:true,json:async()=>fixture()};}});
  c.journey=fixture(10,15);await c.attempt('soma',true);assert.deepEqual(sent,{planetId:'soma',retry:true,previousAttemptId:'a1'});
});
module.exports={fixture};

test('lesson results use confirmed challenge rewards with practice penalties',()=>{
  const journey=fixture(13,15), w=worlds();
  journey.credits=103;
  Object.assign(journey.planets.soma.attempt.result,{points:85,credits:43});
  applyNexusJourney(journey,w,{});
  assert.equal(w[0].serverResult.points,85);
  assert.equal(w[0].serverResult.credits,43);
});

test('OVNI events use the session and retry failures without treating a failed request as seen',async()=>{
  const client=new NexusClient();
  client.journey=fixture();
  let calls=0;
  client.request=async(path,body)=>{
    assert.equal(path,'/ovni-visit');
    if(++calls===1)throw new Error('rede');
    return {first:body.event==='preview'};
  };
  await assert.rejects(client.firstOvniVisit('preview'),/rede/);
  assert.equal(await client.firstOvniVisit('preview'),true);
  assert.equal(await client.firstOvniVisit('preview'),false);
  assert.equal(await client.firstOvniVisit('reveal'),false);
  assert.equal(calls,3);
  const other=new NexusClient();
  other.journey=structuredClone(client.journey);
  other.request=()=>assert.fail('already recorded on another device');
  assert.equal(await other.firstOvniVisit('preview'),false);
  assert.equal(await other.firstOvniVisit('reveal'),false);
});
