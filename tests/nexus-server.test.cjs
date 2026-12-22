const test=require('node:test'),assert=require('node:assert/strict');
const {startAttempt,submitAnswer,completeLessonVideo,publicJourney,validateBank}=require('../server/learning.cjs');
const {createHandler,hash,challenge,COOKIE}=require('../server/handler.cjs');
const {SHIP_OPTIONS,SHIP_PRICES,SHIP_BONUS,DECAL_DESIGNS,DECAL_LIMIT,shipOutfit,shipOrder,shipPrice}=require('../dist/modelos.js');
const {randomBytes}=require('node:crypto');
const bank=()=>({version:'v1',published:true,title:'Números',questions:Array.from({length:150},(_,i)=>({id:'q'+i,version:'v1',position:Math.floor(i/10)+1,difficulty:['easy','medium','hard'][Math.floor(i/50)],prompt:'Pergunta',choices:[{id:'yes',text:'1'},{id:'no',text:'2'}],answerId:'yes',explanation:'Solução secreta',skill:'numbers'}))});
const {finalBanks,installBanks}=require('./final-banks.cjs');
function watchIfDue(record){
  const p=record.planets.soma,a=p.attempts[p.currentId];
  if(a.videoDue)completeLessonVideo(record,{planetId:'soma',attemptId:a.id,checkpoint:a.videoDue},a.videoDueAt+84000);
}
function answer(record,index,right=true){const a=record.planets.soma.attempts[record.planets.soma.currentId],q=a.questions[index];return {planetId:'soma',attemptId:a.id,questionId:q.id,choiceId:right?'yes':'no',requestId:a.id+':'+q.id,activeMs:100};}
test('150 variants produce 5 easy, 5 medium and 5 hard with stable resume',()=>{
  const record=startAttempt(null,'soma',bank()),a=record.planets.soma.attempts[record.planets.soma.currentId];
  assert.equal(a.questions.length,15);assert.deepEqual(a.questions.map(q=>q.difficulty),[...Array(5).fill('easy'),...Array(5).fill('medium'),...Array(5).fill('hard')]);
  assert.deepEqual(startAttempt(structuredClone(record),'soma',bank()),record);
});
test('failed retry keeps history, changes every variant, and is idempotent',()=>{
  let record=startAttempt(null,'soma',bank());const previous=record.planets.soma.currentId;
  for(let i=0;i<15;i++){watchIfDue(record);record=submitAnswer(record,answer(record,i,i%3!==0));}
  const first=structuredClone(record.planets.soma.attempts[previous]);
  record=startAttempt(record,'soma',bank(),{retry:true,previousAttemptId:previous});
  const second=record.planets.soma.attempts[record.planets.soma.currentId];
  assert.ok(second.questions.every((q,i)=>q.id!==first.questions[i].id));assert.deepEqual(record.planets.soma.attempts[previous],first);
  const again=startAttempt(structuredClone(record),'soma',bank(),{retry:true,previousAttemptId:previous});assert.deepEqual(again,record);
});
test('11/15 unlocks next planet; 10/15 does not; answers cannot be changed',()=>{
  for(const correct of [10,11]){
    let record=startAttempt(null,'soma',bank());const first=answer(record,0);
    record=submitAnswer(record,first);assert.deepEqual(submitAnswer(structuredClone(record),first),record);
    assert.throws(()=>submitAnswer(record,{...first,choiceId:'no'}));
    for(let i=1;i<15;i++){watchIfDue(record);record=submitAnswer(record,answer(record,i,i%3!==1||i>=(15-correct)*3));}
    assert.equal(record.planets.soma.completed,correct>=11);
    if(correct===10)assert.throws(()=>startAttempt(record,'subtracao',bank()));else assert.ok(startAttempt(record,'subtracao',bank()).planets.subtracao);
  }
});
test('rejects skipped positions and stale attempt; public response never includes key or wrong solution',()=>{
  let record=startAttempt(null,'soma',bank());assert.throws(()=>submitAnswer(record,answer(record,1)));
  assert.throws(()=>submitAnswer(record,{...answer(record,0),attemptId:'stale'}));
  record=submitAnswer(record,answer(record,0,false));const json=JSON.stringify(publicJourney(record));
  assert.equal(json.includes('answerId'),false);assert.equal(json.includes('Solução secreta'),false);
  assert.throws(()=>validateBank({...bank(),questions:bank().questions.slice(1)}));
});
function setup({studentAnswerKey=false}={}){
  let time=1000000,queue=Promise.resolve();const data=new Map(),users={alice:{disabled:false},bob:{disabled:false}},calls=[];
  const services={
    auth:{verifyIdToken:async value=>{if(!users[value])throw Error('bad');return {uid:value,auth_time:0};},getUser:async uid=>users[uid]},
    profile:async uid=>({uid,classId:'class1',role:users[uid].role||'student'}),
    get:async p=>structuredClone(data.get(p)??null),set:async(p,v)=>data.set(p,structuredClone(v)),
    transaction(p,fn){const run=queue.then(()=>{const result=fn(structuredClone(data.get(p)??null));data.set(p,structuredClone(result));return structuredClone(result);});queue=run.catch(()=>{});return run;}
  };
  const handler=createHandler({getServices:()=>services,now:()=>time,studentAnswerKey});
  async function request(route,body,headers={},method=body===undefined?'GET':'POST'){
    const response={headers:{},setHeader(k,v){this.headers[k]=v;},end(v){this.body=v?JSON.parse(v):null;}};
    await handler({url:'/api/math'+route,method,body,headers:{origin:'https://math-nexus-ten.vercel.app','content-type':'application/json',...headers}},response);calls.push(response);return response;
  }
  async function login(uid='alice'){
    const verifier=randomBytes(32).toString('base64url');
    const launch=await request('/launch',{challenge:challenge(verifier)},{origin:'https://www.nexuscnd.com.br',authorization:'Bearer '+uid});
    assert.equal(launch.statusCode,200);
    const result=await request('/session/exchange',{code:launch.body.code,verifier});assert.equal(result.statusCode,200);
    return {code:launch.body.code,verifier,cookie:result.headers['Set-Cookie'].split(';')[0],csrf:result.body.csrfToken};
  }
  return {data,users,request,login,setTime:n=>time=n};
}
test('launch grant requires matching PKCE, expires, and can be consumed once',async()=>{
  const s=setup(),verifier=randomBytes(32).toString('base64url');
  const launch=await s.request('/launch',{challenge:challenge(verifier)},{origin:'https://www.nexuscnd.com.br',authorization:'Bearer alice'});
  assert.equal((await s.request('/session/exchange',{code:launch.body.code,verifier:randomBytes(32).toString('base64url')})).statusCode,401);
  assert.equal((await s.request('/session/exchange',{code:launch.body.code,verifier})).statusCode,200);
  assert.equal((await s.request('/session/exchange',{code:launch.body.code,verifier})).statusCode,401);
  const another=await s.request('/launch',{challenge:challenge(verifier)},{origin:'https://www.nexuscnd.com.br',authorization:'Bearer alice'});s.setTime(1060001);
  assert.equal((await s.request('/session/exchange',{code:another.body.code,verifier})).statusCode,401);
});
test('origin, CSRF and real identity enforced; two students have isolated progress',async()=>{
  const s=setup();s.data.set('banks/soma',bank());const a=await s.login(),b=await s.login('bob');
  const headers={cookie:a.cookie,'x-math-csrf':a.csrf};
  assert.equal((await s.request('/attempts',{planetId:'soma',retry:false},{cookie:a.cookie})).statusCode,403);
  assert.equal((await s.request('/attempts',{planetId:'soma',retry:false},{...headers,origin:'https://evil.invalid'})).statusCode,403);
  assert.equal((await s.request('/launch',{challenge:challenge(a.verifier)},{origin:'https://www.nexuscnd.com.br',authorization:'Bearer fake'})).statusCode,401);
  const start=await s.request('/attempts',{planetId:'soma',retry:false,uid:'bob'},headers);assert.equal(start.statusCode,200);
  const attempt=start.body.planets.soma.attempt,q=attempt.questions[0],body={planetId:'soma',attemptId:attempt.id,questionId:q.id,choiceId:'yes',requestId:attempt.id+':'+q.id,activeMs:23};
  const [one,two]=await Promise.all([s.request('/answers',body,headers),s.request('/answers',body,headers)]);
  assert.equal(one.statusCode,200);assert.equal(two.statusCode,200);assert.equal(two.body.planets.soma.attempt.responses.length,1);
  assert.equal((await s.request('/journey',undefined,{cookie:b.cookie})).body.planets.soma.attempt,null);
  assert.equal((await s.request('/answers',body,{cookie:b.cookie,'x-math-csrf':b.csrf})).statusCode,409);
});
test('session expiry, revocation and logout never delete learning records',async()=>{
  const s=setup(),a=await s.login(),h={cookie:a.cookie,'x-math-csrf':a.csrf};s.data.set('banks/soma',bank());
  await s.request('/attempts',{planetId:'soma',retry:false},h);const saved=structuredClone(s.data.get('students/alice'));
  s.setTime(1000000+8*3600000+1);assert.equal((await s.request('/journey',undefined,h)).statusCode,401);assert.deepEqual(s.data.get('students/alice'),saved);
  s.setTime(1000000);s.users.alice.disabled=true;assert.equal((await s.request('/journey',undefined,h)).statusCode,401);s.users.alice.disabled=false;
  assert.equal((await s.request('/logout',{},h)).statusCode,200);assert.equal((await s.request('/journey',undefined,h)).statusCode,401);assert.deepEqual(s.data.get('students/alice'),saved);
});
test('launch throttles by authenticated user and database failures return no internal details',async()=>{
  const s=setup(),body={challenge:challenge(randomBytes(32).toString('base64url'))},h={origin:'https://www.nexuscnd.com.br',authorization:'Bearer alice'};
  for(let i=0;i<20;i++)assert.equal((await s.request('/launch',body,h)).statusCode,200);
  assert.equal((await s.request('/launch',body,h)).statusCode,429);
});

test('ship and lesson survive reopening and stay isolated across user switches without a database bank',async()=>{
  const s=setup();
  async function headers(uid){const login=await s.login(uid);return {cookie:login.cookie,'x-math-csrf':login.csrf};}
  const a=await headers('alice'),outfit={paint:'menta',wings:'arco',engine:'central'};
  assert.equal((await s.request('/outfit',outfit,a)).statusCode,200);
  const start=await s.request('/attempts',{planetId:'soma',retry:false},a);
  assert.equal(start.statusCode,200);
  const attempt=start.body.planets.soma.attempt,q=attempt.questions[0];
  const answer=await s.request('/answers',{planetId:'soma',attemptId:attempt.id,questionId:q.id,choiceId:q.choices[0].id,requestId:attempt.id+':'+q.id,activeMs:50},a);
  assert.equal(answer.statusCode,200);
  const b=(await s.request('/journey',undefined,await headers('bob'))).body;
  assert.equal(b.outfit,null);assert.equal(b.planets.soma.attempt,null);
  const again=(await s.request('/journey',undefined,await headers('alice'))).body;
  assert.deepEqual(again.outfit,outfit);
  assert.equal(again.planets.soma.attempt.id,attempt.id);
  assert.equal(again.planets.soma.attempt.responses[0].questionId,q.id);
});

test('every bundled planet supplies its published number of playable variants at each of fifteen positions',()=>{
  const {builtInBank}=require('../server/planet-banks.cjs');
  for(const planet of require('../server/learning.cjs').PLANETS.filter(id=>id!=='final')){
    for(const group of validateBank(builtInBank(planet))){
      assert.equal(new Set(group.map(q=>q.id)).size,['soma','subtracao'].includes(planet)?20:10);
      for(const q of group)assert.equal(new Set(q.choices.map(c=>c.text)).size,4);
    }
  }
});

test('embedded journey uses a memory token without cookies, resumes and preserves progress',async()=>{
  const s=setup();s.data.set('banks/soma',bank());
  async function open(){
    const verifier=randomBytes(32).toString('base64url');
    const launch=await s.request('/launch',{challenge:challenge(verifier)},{origin:'https://www.nexuscnd.com.br',authorization:'Bearer alice'});
    const session=await s.request('/session/exchange',{code:launch.body.code,verifier,embedded:true});
    assert.equal(session.statusCode,200);assert.equal(session.headers['Set-Cookie'],undefined);
    assert.ok(session.body.frameToken);
    return {authorization:'Bearer '+session.body.frameToken,'x-math-csrf':session.body.csrfToken};
  }
  const headers=await open();
  assert.equal((await s.request('/attempts',{planetId:'soma',retry:false},{authorization:headers.authorization})).statusCode,403);
  const attempt=(await s.request('/attempts',{planetId:'soma',retry:false},headers)).body.planets.soma.attempt;
  const q=attempt.questions[0];
  const answer=await s.request('/answers',{planetId:'soma',attemptId:attempt.id,questionId:q.id,choiceId:'yes',activeMs:100,requestId:attempt.id+':'+q.id},headers);
  assert.equal(answer.statusCode,200);
  const resumed=await s.request('/journey',undefined,await open());
  assert.equal(resumed.body.planets.soma.attempt.responses[0].questionId,q.id);
});
test('apenas o administrador pode começar fora de ordem e apagar o próprio planeta',async()=>{
  const s=setup();
  const login=await s.login('alice'),headers={cookie:login.cookie,'x-math-csrf':login.csrf};
  const planetId='nucleo',start={planetId,retry:false,role:'admin'};
  for(const role of ['student','teacher']){
    s.users.alice.role=role;
    assert.equal((await s.request('/attempts',start,headers)).statusCode,403);
    assert.equal((await s.request('/reset-challenge',{planetId,attemptId:'fake',role:'admin'},headers)).statusCode,403);
  }
  s.users.alice.role='admin';
  const first=await s.request('/attempts',{planetId:'soma',retry:false},headers);
  const last=await s.request('/attempts',start,headers);
  assert.equal(last.statusCode,200);
  const attemptId=last.body.planets.nucleo.attempt.id;
  const neighbor=structuredClone(s.data.get('students/alice'));
  s.data.set('students/bob',structuredClone(neighbor));
  const result=await s.request('/reset-challenge',{planetId,attemptId,uid:'bob'},headers);
  assert.equal(result.statusCode,200);
  assert.equal(result.body.planets.nucleo.attempt,null);
  assert.deepEqual(result.body.planets.soma,first.body.planets.soma);
  assert.deepEqual(s.data.get('students/bob'),neighbor);
  const next=await s.request('/attempts',start,headers);
  assert.notEqual(next.body.planets.nucleo.attempt.id,attemptId);
  assert.equal((await s.request('/reset-challenge',{planetId,attemptId},headers)).statusCode,409);
});

test('cada erro gera um único reforço da mesma posição, até a última questão',()=>{
  const bank=require('../server/numeros-300.json');
  const record=startAttempt(null,'soma',bank);
  const attempt=record.planets.soma.attempts[record.planets.soma.currentId];
  function send(q,right){
    const choice=right?q.answerId:q.choices.find(c=>c.id!==q.answerId).id;
    const body={planetId:'soma',attemptId:attempt.id,questionId:q.id,choiceId:choice,requestId:attempt.id+':'+q.id,activeMs:100};
    submitAnswer(record,body);submitAnswer(record,body);
  }
  for(const [index,q] of attempt.questions.entries()){
    send(q,false);
    const state=publicJourney(record).planets.soma.attempt,extra=attempt.practicePool[index];
    assert.equal(state.practice.position,q.position);assert.notEqual(extra.id,q.id);
    assert.equal(state.practice.answerId,undefined);assert.equal(attempt.result,null);
    if(index<14)assert.throws(()=>send(attempt.questions[index+1],true),{status:409});
    watchIfDue(record);send(extra,true);assert.equal(publicJourney(record).planets.soma.attempt.practice,null);
  }
  assert.equal(attempt.practiceResponses.length,15);assert.equal(attempt.responses.length,15);
  assert.equal(attempt.result.correct,0);assert.equal(attempt.result.passed,false);
  assert.equal(attempt.result.activeMs,3000);
});
test('erro no reforço entra na contagem do vídeo e não cria outro reforço',()=>{
  const rec=startAttempt(null,'soma',require('../server/numeros-300.json'));
  const a=rec.planets.soma.attempts[rec.planets.soma.currentId];
  const wrong=q=>submitAnswer(rec,{planetId:'soma',attemptId:a.id,questionId:q.id,choiceId:q.choices.find(c=>c.id!==q.answerId).id,requestId:a.id+':'+q.id,activeMs:99});
  wrong(a.questions[0]);wrong(a.practicePool[0]);assert.ok(!a.pendingPractice);
  assert.equal(a.videoDue,2);
  assert.throws(()=>wrong(a.questions[1]),{status:409});
  watchIfDue(rec);wrong(a.questions[1]);assert.equal(a.videoDue,0);assert.ok(a.pendingPractice);
});
test('ADM retoma a questão 2 errada, faz o reforço na posição 2 e segue para a 3',async()=>{
  const s=setup();s.users.alice.role='admin';
  const login=await s.login('alice'),headers={cookie:login.cookie,'x-math-csrf':login.csrf};
  const planetId='soma';
  const open=()=>s.request('/attempts',{planetId,retry:false},headers);
  let attempt=(await open()).body.planets.soma.attempt;
  const bank=require('../server/numeros-300.json'),get=id=>bank.questions.find(q=>q.id===id);
  async function answerItem(q,right){
    const choiceId=right?get(q.id).answerId:q.choices.find(c=>c.id!==get(q.id).answerId).id;
    const reply=await s.request('/answers',{planetId,attemptId:attempt.id,questionId:q.id,choiceId,requestId:attempt.id+':'+q.id,activeMs:123},headers);
    assert.equal(reply.statusCode,200);return reply.body.planets.soma.attempt;
  }
  await answerItem(attempt.questions[0],true);
  attempt=await answerItem(attempt.questions[1],false);
  assert.equal(attempt.practice.position,2);
  assert.notEqual(attempt.practice.id,attempt.questions[1].id);
  // A pre-update attempt keeps its original questions and answers on reopening.
  const stored=s.data.get('students/alice').planets.soma.attempts[attempt.id];
  delete stored.practicePool;delete stored.pendingPractice;
  attempt=(await open()).body.planets.soma.attempt;
  assert.equal(attempt.practice.position,2);
  attempt=await answerItem(attempt.practice,false);
  assert.equal(attempt.practice,null);assert.equal(attempt.responses.length,2);
  assert.equal(attempt.videoDue,3);
  s.setTime(1084000);
  assert.equal((await s.request('/lesson-video',{planetId,attemptId:attempt.id,checkpoint:3},headers)).statusCode,200);
  attempt=await answerItem(attempt.questions[2],true);
  assert.equal(attempt.responses.length,3);
});

test('server grants once on approval, keeps balances separate and recalculates an admin reset',async()=>{
  const s=setup(),a=await s.login(),b=await s.login('bob');
  const headers={cookie:a.cookie,'x-math-csrf':a.csrf};
  let earned=0,time=1000000;
  for (const [planetId,correct,points,credits] of [['soma',11,73,36],['subtracao',15,150,60]]){
    s.data.set('banks/'+planetId,bank());
    const start=await s.request('/attempts',{planetId,retry:false},headers);
    const attempt=start.body.planets[planetId].attempt;
    for(const [i,q] of attempt.questions.entries()){
      const wrong=i%3===0&&i/3<15-correct;
      const body={planetId,attemptId:attempt.id,questionId:q.id,choiceId:wrong?'no':'yes',
        activeMs:80,requestId:attempt.id+':'+q.id,points:999,credits:999};
      const response=await s.request('/answers',body,headers);
      assert.equal(response.statusCode,200);
      const checkpoint=response.body.planets[planetId].attempt.videoDue;
      if(checkpoint){
        s.setTime(time+=84000);
        assert.equal((await s.request('/lesson-video',{planetId,attemptId:attempt.id,checkpoint},headers)).statusCode,200);
      }
      if(i<14){assert.equal(response.body.credits,earned);continue;}
      earned+=credits;
      const result=response.body.planets[planetId].attempt.result;
      assert.equal(result.points,points);
      assert.equal(result.credits,credits);
      assert.equal(response.body.credits,earned);
      const replay=await s.request('/answers',body,headers);
      assert.equal(replay.body.credits,earned);
      assert.equal(s.data.get('students/alice').credits,earned);
    }
    assert.equal((await s.request('/journey',undefined,headers)).body.credits,earned);
  }
  assert.equal(s.data.get('students/alice').rankingPoints,223);
  assert.equal((await s.request('/journey',undefined,{cookie:b.cookie})).body.credits,0);
  s.users.alice.role='admin';
  const attemptId=s.data.get('students/alice').planets.subtracao.currentId;
  const reset=await s.request('/reset-challenge',{planetId:'subtracao',attemptId},headers);
  assert.equal(reset.body.credits,36);
  assert.equal(s.data.get('students/alice').credits,36);
  assert.equal(s.data.get('students/alice').rankingPoints,73);
});

test('last required practice must finish before either reward is earned',()=>{
  const record=startAttempt(null,'soma',require('../server/numeros-300.json'));
  const a=record.planets.soma.attempts[record.planets.soma.currentId];
  const submit=(q,correct)=>submitAnswer(record,{planetId:'soma',attemptId:a.id,questionId:q.id,
    choiceId:correct?q.answerId:q.choices.find(c=>c.id!==q.answerId).id,activeMs:100,requestId:a.id+':'+q.id});
  a.questions.forEach((q,i)=>submit(q,i<14));
  assert.equal(publicJourney(record).credits,0);
  assert.equal(publicJourney(record).planets.soma.attempt.result,null);
  submit(a.practicePool[14],false);
  assert.equal(a.videoDue,16);
  assert.equal(publicJourney(record).credits,0);
  assert.equal(a.result,null);
  watchIfDue(record);
  const state=publicJourney(record);
  assert.equal(state.credits,46);
  assert.equal(state.planets.soma.attempt.result.credits,46);
  assert.equal(state.planets.soma.attempt.result.points,91);
});

test('exige a aula única após dois erros, retoma o reforço e não cobra novamente',async()=>{
  const s=setup();s.users.alice.role='admin';
  const login=await s.login(),headers={cookie:login.cookie,'x-math-csrf':login.csrf};
  let time=1000000;
  for(const [planetId,duration] of [['soma',84000],['subtracao',162000]]){
    const open=async()=> (await s.request('/attempts',{planetId,retry:false},headers)).body.planets[planetId].attempt;
    let current=await open();
    const id=current.id;
    const stored=()=>s.data.get('students/alice').planets[planetId].attempts[id];
    const send=async(right,status=200)=>{
      const a=stored(),q=a.pendingPractice?a.practicePool[a.responses.length-1]:a.questions[a.responses.length];
      const choiceId=right?q.answerId:q.choices.find(c=>c.id!==q.answerId).id;
      const reply=await s.request('/answers',{planetId,attemptId:id,questionId:q.id,choiceId,requestId:id+':'+q.id,activeMs:90},headers);
      assert.equal(reply.statusCode,status);
      if(status===200)current=reply.body.planets[planetId].attempt;
    };
    const checkpoint=3;
    await send(false);await send(true);assert.equal(current.videoDue,0);
    await send(false);assert.equal(current.videoDue,checkpoint);
    const practiceId=current.practice.id;
    current=await open();assert.equal(current.videoDue,checkpoint);
    await send(true,409);
    const payload={planetId,attemptId:id,checkpoint};
    const clear=(body=payload)=>s.request('/lesson-video',body,headers);
    time+=duration-1;s.setTime(time);
    assert.equal((await clear()).statusCode,409);
    s.setTime(++time);
    assert.equal((await clear({...payload,part:undefined,planetId:planetId==='soma'?'subtracao':'soma'})).statusCode,409);
    assert.equal((await clear({...payload,checkpoint:checkpoint+1})).statusCode,409);
    if(planetId==='soma')delete payload.planetId; // A previously opened client.
    const done=await clear();
    assert.equal(done.statusCode,200);
    current=done.body.planets[planetId].attempt;
    assert.equal(current.videoDue,0);assert.equal(current.practice.id,practiceId);
    assert.equal((await clear()).statusCode,200);
    assert.deepEqual(current.watched,[1]);
    // Resume in the middle of the new pair of errors. Both follow-ups remain available.
    await send(true);await send(false);await send(true);
    current=await open();assert.equal(current.id,id);
    await send(false);assert.equal(current.videoDue,0);assert.ok(current.practice);
    await send(false);assert.equal(current.videoDue,0);assert.equal(current.practice,null);
    current=await open();assert.equal(current.videoDue,0);assert.deepEqual(current.watched,[1]);
  }
});

test('uma videoaula única assistida na entrada vale também na retomada e em nova tentativa',()=>{
  for(const [planetId,duration] of [['soma',84000],['subtracao',162000]]){
    const source=bank(),record={planets:planetId==='soma'?{}:{soma:{completed:true}}};
    startAttempt(record,planetId,source,{},1000);
    const planet=record.planets[planetId],firstId=planet.currentId;
    const watch={planetId,attemptId:firstId,checkpoint:0};
    assert.throws(()=>completeLessonVideo(record,watch,1000+duration-1),{status:409});
    assert.throws(()=>completeLessonVideo(record,{...watch,skip:true},1000+duration,'student'),{status:403});
    assert.throws(()=>completeLessonVideo(record,{...watch,skip:true},1000+duration,'teacher'),{status:409});
    for(let i=0;i<2;i++)completeLessonVideo(record,watch,1000+duration);
    for(let round=0;round<2;round++){
      if(round)startAttempt(record,planetId,source,{retry:true,previousAttemptId:firstId});
      const a=planet.attempts[planet.currentId];
      for(const q of a.questions){
        submitAnswer(record,{planetId,attemptId:a.id,questionId:q.id,choiceId:'no',activeMs:1,requestId:a.id+':'+q.id});
        assert.equal(publicJourney(record,'student').planets[planetId].attempt.videoDue,0);
      }
      assert.equal(a.result.correct,0);
      assert.deepEqual(publicJourney(record,'student').planets[planetId].attempt.watched,[1]);
    }
  }
});

test('retomar uma cobrança duplicada antiga libera a última questão e contabiliza o resultado uma vez',async()=>{
  const s=setup(),session=await s.login(),record=startAttempt(null,'soma',bank());
  const p=record.planets.soma,a=p.attempts[p.currentId];
  for(let i=0;i<15;i++){
    submitAnswer(record,answer(record,i,![0,1,12,14].includes(i)));
    if(i===1)watchIfDue(record);
  }
  // Old single-lesson records stored videoCleared but not watched.
  delete p.watched;assert.equal(a.videoCleared,2);
  a.videoDue=15;a.result=null;delete a.finishedAt;p.completed=false;
  s.data.set('students/alice',record);
  for(let visit=0;visit<2;visit++){
    const reply=await s.request('/journey',undefined,{cookie:session.cookie});
    assert.equal(reply.statusCode,200);
    const resumed=reply.body.planets.soma.attempt;
    assert.equal(resumed.videoDue,0);assert.deepEqual(resumed.watched,[1]);
    assert.equal(resumed.result.correct,11);assert.equal(resumed.result.passed,true);
    assert.equal(s.data.get('students/alice').rankingPoints,73);
    assert.equal(reply.body.credits,36);
  }
});

test('Desafio final preserva tentativas de 24 questões e usa 32 ao tentar de novo',()=>{
  const {applyNexusJourney}=require('../dist/nexus-client.js');
  const record=startAttempt(null,'final',finalBanks(),{},1000000,undefined,'admin');
  const planet=record.planets.final,a=planet.attempts[planet.currentId];
  a.questions=a.questions.slice(0,24).map((q,i)=>({...q,difficulty:['easy','easy','medium','hard'][i%4]}));
  a.bankVersion='final-v1';
  planet.watched=[1,2];
  const worlds=[{id:'final'}];
  const sync=()=>applyNexusJourney(publicJourney(record,'admin'),worlds,{});
  startAttempt(record,'final',null,{},1000001,undefined,'admin');
  sync();
  assert.equal(worlds[0].serverResult.total,24);
  assert.equal(worlds[0].serverResult.required,17);
  a.result={passed:false};
  startAttempt(record,'final',finalBanks(),{retry:true,previousAttemptId:a.id},1000002,undefined,'admin');
  sync();
  assert.equal(worlds[0].serverResult.total,32);
  assert.equal(worlds[0].serverResult.required,23);
  assert.deepEqual(planet.watched,[1,2]);
});

test('Planeta 3 usa o banco publicado no Firebase e preserva uma tentativa anterior',async()=>{
  const s=setup(),session=await s.login();
  const headers={cookie:session.cookie,'x-math-csrf':session.csrf};
  const planetId='multiplicacao',body={planetId,retry:false};
  const initial={planets:{soma:{completed:true},subtracao:{completed:true}}};
  s.data.set('students/alice',structuredClone(initial));
  const source={...bank(),title:'Adição e subtração',version:'firebase-test'};
  source.questions=source.questions.flatMap(q=>['a','b'].map(suffix=>({
    ...q,id:q.id+suffix,art:{type:'operacoes',model:'scale',left:'10 + 2',right:'8 + ?',alt:'Balança em equilíbrio.'}
  })));
  s.data.set('banks/'+planetId,source);
  const response=await s.request('/attempts',body,headers);
  assert.equal(response.statusCode,200);
  const attempt=response.body.planets[planetId].attempt;
  assert.ok(attempt.questions.every(q=>q.art.type==='operacoes'&&!q.answerId));
  assert.equal(s.data.get('students/alice').planets[planetId].attempts[attempt.id].bankVersion,'firebase-test');
  const first=s.data.get('students/alice').planets[planetId].attempts[attempt.id];
  const q=first.questions[0],wrong=q.choices.find(c=>c.id!==q.answerId);
  const responseAfterError=await s.request('/answers',{planetId,attemptId:attempt.id,questionId:q.id,
    choiceId:wrong.id,activeMs:200,requestId:attempt.id+':'+q.id},headers);
  const practice=responseAfterError.body.planets[planetId].attempt.practice;
  assert.equal(practice.art.type,'operacoes');
  assert.notEqual(practice.id,q.id);
  assert.equal(practice.answerId,undefined);
  const old=startAttempt(initial,planetId,require('../server/planet-banks.cjs').builtInBank(planetId));
  const before=structuredClone(old.planets[planetId]);
  s.data.set('students/alice',old);
  const resume=await s.request('/attempts',body,headers);
  assert.equal(resume.statusCode,200);
  assert.deepEqual(s.data.get('students/alice').planets[planetId],before);
});

test('Lua dos Números: tentativa única, crédito proporcional e progresso independente',async()=>{
  for(let hits=0;hits<=7;hits++){
    const s=setup(),session=await s.login(),headers={cookie:session.cookie,'x-math-csrf':session.csrf};
    const planetId='lua-soma',post=(url,body)=>s.request(url,body,headers);
    const open=()=>post('/attempts',{planetId,retry:false});
    assert.equal((await open()).statusCode,403);
    const initial=(await post('/attempts',{planetId:'soma',retry:false})).body.planets.soma;
    assert.equal((await open()).statusCode,403);
    const first=s.data.get('students/alice').planets.soma.attempts[initial.attempt.id];
    let main;
    for(const q of first.questions){
      const r=await post('/answers',{planetId:'soma',attemptId:first.id,questionId:q.id,choiceId:q.answerId,
        requestId:first.id+':'+q.id,activeMs:200});
      assert.equal(r.statusCode,200);main=r.body.planets.soma;
    }
    assert.equal(main.completed,true);
    assert.equal((await post('/attempts',{planetId:'subtracao',retry:false})).statusCode,200);
    const [one,two]=await Promise.all([open(),open()]);
    const a=one.body.moon;
    assert.equal(one.statusCode,200);
    assert.equal(two.body.moon.id,a.id);
    assert.deepEqual(a.questions.map(q=>q.difficulty),['medium','medium','medium','hard','hard','hard','hard']);
    assert.ok(a.questions.every(q=>!('answerId' in q)&&!main.attempt.questions.some(old=>old.id===q.id)));
    const stored=()=>s.data.get('students/alice');
    let payload;
    for(let i=0;i<7;i++){
      const q=stored().moon.questions[i];
      const choiceId=i<hits?q.answerId:q.choices.find(c=>c.id!==q.answerId).id;
      payload={planetId,attemptId:a.id,questionId:q.id,choiceId,requestId:a.id+':'+q.id,activeMs:100};
      const res=await post('/answers',payload);
      assert.equal(res.statusCode,200);
      assert.equal(res.body.moon.responses.length,i+1);
      assert.ok(!res.body.moon.videoDue&&!res.body.moon.practice);
      if(i===2)assert.equal((await open()).body.moon.responses.length,3);
      if(i<6)assert.ok(!res.body.moon.result);
    }
    assert.equal((await post('/answers',payload)).statusCode,200);
    assert.equal((await post('/attempts',{planetId,retry:true,previousAttemptId:a.id})).statusCode,409);
    const journey=(await open()).body;
    assert.equal(journey.moon.id,a.id);
    assert.equal(journey.moon.result.correct,hits);
    assert.equal(stored().rankingPoints,main.attempt.result.points+(hits===7?105:hits*10));
    assert.equal(journey.credits,main.attempt.result.credits+(hits===7?52:hits*5));
    assert.deepEqual(journey.planets.soma,main);
    assert.equal((await post('/answers',{...payload,planetId:'soma'})).statusCode,409);
  }
});

test('luas de operações exigem acesso ao planeta e respeitam o nível escolhido',async()=>{
  const s=setup(),session=await s.login(),headers={cookie:session.cookie,'x-math-csrf':session.csrf};
  const open=planetId=>s.request('/attempts',{planetId,retry:false},headers);
  assert.equal((await open('lua-media')).statusCode,403);
  assert.equal((await open('lua-dificil')).statusCode,403);
  s.data.set('students/alice',{planets:{soma:{completed:true},subtracao:{completed:true}}});
  for(const planetId of ['lua-media','lua-dificil'])assert.equal((await open(planetId)).statusCode,403);
  const record=s.data.get('students/alice');
  record.planets.multiplicacao={completed:true};
  for(const [id,field,level] of [['lua-media','moonMedium','medium'],['lua-dificil','moonHard','hard']]){
    const reply=await open(id),a=reply.body[field];
    assert.equal(reply.statusCode,200);
    assert.equal(a.questions.length,7);
    assert.doesNotMatch(a.title,/média|difícil/i);
    assert.ok(a.questions.every(q=>q.difficulty===level&&q.art.type==='operacoes'&&!q.answerId));
    assert.equal((await open(id)).body[field].id,a.id);
    assert.equal((await s.request('/attempts',{planetId:id,retry:true,previousAttemptId:a.id},headers)).statusCode,409);
    assert.equal((await s.request('/reset-challenge',{planetId:id,attemptId:a.id},headers)).statusCode,403);
  }
});

test('ADM reseta cada lua separadamente, sem apagar o planeta ou acumular prêmios',async()=>{
  const s=setup();s.users.alice.role='admin';
  const session=await s.login(),headers={cookie:session.cookie,'x-math-csrf':session.csrf};
  const post=(route,body)=>s.request(route,body,headers);
  const open=planetId=>post('/attempts',{planetId,retry:false});
  const main=(await open('soma')).body.planets.soma;
  const entries=[['lua-soma','moon'],['lua-media','moonMedium'],['lua-dificil','moonHard']];
  const stored=()=>s.data.get('students/alice');
  for(const [planetId,field] of entries){
    const a=(await open(planetId)).body[field];
    for(const [i,q] of stored()[field].questions.entries()){
      const choiceId=i<3?q.choices.find(c=>c.id!==q.answerId).id:q.answerId;
      const reply=await post('/answers',{planetId,attemptId:a.id,questionId:q.id,choiceId,activeMs:10,requestId:a.id+':'+q.id});
      assert.equal(reply.statusCode,200);assert.equal(reply.body[field].responses.length,i+1);
      assert.ok(!reply.body[field].videoDue);
    }
  }
  assert.equal(stored().rankingPoints,120);
  let count=3;
  for(const [planetId,field] of entries){
    const attemptId=stored()[field].id;
    const res=await post('/reset-challenge',{planetId,attemptId});
    assert.equal(res.statusCode,200);
    assert.equal(res.body[field],undefined);
    assert.deepEqual(res.body.planets.soma,main);
    count--;
    assert.equal(stored().rankingPoints,40*count);assert.equal(stored().credits,20*count);
    assert.notEqual((await open(planetId)).body[field].id,attemptId);
    assert.equal((await post('/reset-challenge',{planetId,attemptId})).statusCode,409);
  }
});

test('as ilustrações e os gabaritos das duas luas acompanham os valores sorteados',()=>{
  const {lunarOperations}=require('../server/lunar-operations.cjs');
  for(const level of ['medium','hard'])for(let seed=0;seed<120;seed++){
    let x=seed;
    const qs=lunarOperations(level,n=>((x=(x*1664525+1013904223)>>>0)%n));
    const [sum,diff,cards,four,five,six,seven]=qs.map(q=>q.art);
    const values=a=>a.list.map(c=>c[2]);
    const [a,b,c]=values(cards);
    const balance=art=>{
      const [l,sign,r]=art.left.split(' ');
      return Number(l)+(sign==='+'?1:-1)*Number(r)-parseInt(art.right);
    };
    const answers=[Number(sum.a)+Number(sum.b),diff.a-diff.b];
    if(level==='medium')answers.push(a+b,balance(four),five.labels[0]+27-19,
      values(six)[0]-values(six)[1],values(seven)[0]-values(seven)[1]);
    else answers.push(a+b-c,four.labels[2]+178-96,
      five.scores[0]+five.scores[1]-five.scores[2]-five.scores[3],six.goal-six.a-six.b,balance(seven));
    for(const [i,q] of qs.entries()){
      assert.equal(new Set(q.choices.map(c=>c.text)).size,4);
      assert.equal(Number(q.choices.find(c=>c.id===q.answerId).text),answers[i]);
    }
  }
});

test('somente o ADM acessa luas antes de concluir o planeta, inclusive em tentativas antigas',async()=>{
  for(const role of ['student','teacher']){
    const s=setup();s.users.alice.role=role;
    const session=await s.login(),headers={cookie:session.cookie,'x-math-csrf':session.csrf};
    const record=startAttempt(null,'lua-media',null,{},Date.now(),undefined,'admin');
    const a=record.moonMedium,q=a.questions[0];
    a.title='Adição e subtração · Média';
    record.planets.multiplicacao={completed:false};
    s.data.set('students/alice',record);
    const get=async()=> (await s.request('/journey',undefined,headers)).body;
    assert.equal((await get()).moonMedium,undefined);
    assert.equal((await s.request('/attempts',{planetId:'lua-media',retry:false},headers)).statusCode,403);
    assert.equal((await s.request('/answers',{planetId:'lua-media',attemptId:a.id,questionId:q.id,
      choiceId:q.answerId,activeMs:100,requestId:a.id+':'+q.id},headers)).statusCode,403);
    record.planets.multiplicacao.completed=true;
    const restored=(await get()).moonMedium;
    assert.equal(restored.id,a.id);
    assert.equal(restored.title,'Adição e subtração · Lua 1');
  }
});

function economyBank(){
  const data=bank();
  data.questions=data.questions.map(q=>({...q,art:{type:'real',rows:[{label:'Pagamento',money:[100,50]}]}}));
  return data;
}

test('Lua da Economia exige conclusão, sorteia 3 médias e 4 difíceis e aceita reset só do ADM',async()=>{
  for(const role of ['student','admin']){
    const s=setup();s.users.alice.role=role;
    const session=await s.login(),headers={cookie:session.cookie,'x-math-csrf':session.csrf};
    const post=(url,body)=>s.request(url,body,headers);
    const planetId='lua-economia',open=()=>post('/attempts',{planetId,retry:false});
    const data=economyBank();
    s.data.set('banks/nucleo',data);
    if(role==='student'){
      assert.equal((await open()).statusCode,403);
      const record=startAttempt(null,'nucleo',data,{},Date.now(),undefined,'admin');
      record.planets.nucleo.completed=true;
      s.data.set('students/alice',record);
    }
    const reply=await open(),a=reply.body.moonSavings;
    assert.equal(reply.statusCode,200);
    assert.deepEqual(a.questions.map(q=>q.difficulty),['medium','medium','medium','hard','hard','hard','hard']);
    const main=reply.body.planets.nucleo.attempt;
    assert.ok(a.questions.every(q=>q.art.type==='real'&&!q.answerId&&!main?.questions.some(old=>old.id===q.id)));
    const stored=()=>s.data.get('students/alice');
    for(const q of stored().moonSavings.questions){
      const r=await post('/answers',{planetId,attemptId:a.id,questionId:q.id,choiceId:q.answerId,activeMs:10,requestId:a.id+':'+q.id});
      assert.equal(r.statusCode,200);
    }
    assert.equal((await open()).body.moonSavings.id,a.id);
    assert.equal(stored().rankingPoints,105);assert.equal(stored().credits,52);
    const reset=await post('/reset-challenge',{planetId,attemptId:a.id});
    assert.equal(reset.statusCode,role==='admin'?200:403);
    assert.equal(stored().credits,role==='admin'?0:52);
  }
});

test('final: existing attempts resume without banks, retries fetch the latest published questions once',async()=>{
  const s=setup(),banks=installBanks(s.data);
  const record={planets:Object.fromEntries(Object.keys(banks).map(id=>[id,{completed:true}]))};
  s.data.set('students/alice',record);
  const login=await s.login(),headers={cookie:login.cookie,'x-math-csrf':login.csrf};
  const open=previousAttemptId=>s.request('/attempts',{planetId:'final',retry:!!previousAttemptId,previousAttemptId},headers);
  const saved=()=>s.data.get('students/alice').planets.final;
  const original=structuredClone(banks);
  const first=(await open()).body.planets.final.attempt;
  assert.equal(saved().attempts[first.id].bankVersion,'final-v3');
  assert.doesNotMatch(JSON.stringify(first),/answerId|correctChoiceId|Comentário/);
  assert.deepEqual(banks,original);
  const all=new Map(Object.values(banks).flatMap(bank=>bank.questions.map(q=>[q.id,q])));
  const previous=new Set(first.questions.map(q=>q.id));
  for(const [i,q] of saved().attempts[first.id].questions.entries()){
    const source=all.get(q.id);
    assert.deepEqual(q,{...source,position:i+1,part:1+Math.floor(i/4)});
    assert.equal(first.questions[i].story,source.story);
  }
  for(const id of Object.keys(banks))s.data.delete('banks/'+id);
  assert.deepEqual((await open()).body.planets.final.attempt,first);
  saved().attempts[first.id].result={passed:false,correct:0};
  const history=structuredClone(saved().attempts[first.id]);
  assert.equal((await open(first.id)).statusCode,503);
  assert.equal(saved().currentId,first.id);
  for(const bank of Object.values(banks)){
    for(const q of bank.questions)q.story='Revisão '+q.id;
  }
  installBanks(s.data,banks);
  const [a,b]=await Promise.all([open(first.id),open(first.id)]);
  assert.equal(a.statusCode,200);assert.equal(b.statusCode,200);
  const retry=a.body.planets.final.attempt;
  assert.deepEqual(b.body.planets.final.attempt,retry);
  assert.equal(retry.number,2);
  assert.ok(retry.questions.every(q=>!previous.has(q.id)&&q.story==='Revisão '+q.id));
  assert.deepEqual(saved().attempts[first.id],history);
  assert.equal(Object.keys(saved().attempts).length,2);
});

test('final: banks keep original levels, skills, diagrams and the matching video, including shared savings',()=>{
  const {applyNexusJourney}=require('../dist/nexus-client.js');
  const banks=finalBanks(),parts=new Set();
  const source=new Map();
  for(const [i,bank] of Object.values(banks).entries()){
    for(const q of bank.questions){
      const part=i<2?i+1:i===2?(q.position<=9?3:4):i===3?(q.position<=7?5:6):
        (q.position<=7||q.prompt.includes('empatar')?7:8);
      source.set(q.id,{part,slot:i+'/'+q.position,question:q});
    }
  }
  let seed=507;
  const pick=n=>Math.floor(((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*n);
  for(let round=0;round<60;round++){
    const record=startAttempt(null,'final',banks,{},1,pick,'admin');
    const planet=record.planets.final,attempt=planet.attempts[planet.currentId];
    assert.equal(attempt.practicePool,undefined);
    assert.equal(new Set(attempt.questions.map(q=>source.get(q.id).slot)).size,32);
    for(const [i,q] of attempt.questions.entries()){
      const {part,question}=source.get(q.id);
      assert.equal(q.part,part);
      assert.equal(q.part,1+Math.floor(i/4));
      assert.equal(q.difficulty,question.difficulty);
      assert.deepEqual(q.art,question.art);
      if(q.skill==='economias-em-dupla')parts.add(part);
    }
    const journey=publicJourney(record,'student');
    applyNexusJourney(journey,[{id:'final'}],{});
    const questions=journey.planets.final.attempt.questions;
    questions[0].part=2;
    assert.throws(()=>applyNexusJourney(journey,[{id:'final'}],{}),/Questões inválidas/);
    questions[0].part=1;
    questions[0].difficulty=questions[0].difficulty==='easy'?'hard':'easy';
    assert.throws(()=>applyNexusJourney(journey,[{id:'final'}],{}),/Questões inválidas/);
  }
  assert.deepEqual(parts,new Set([7,8]));
});

test('final: unavailable or incompatible banks cannot silently substitute generated questions',()=>{
  for(const change of [
    banks=>{banks.divisao.published=false;},
    banks=>{banks.multiplicacao.title='Multiplicação';},
    banks=>{for(const q of banks.nucleo.questions)q.skill='compras-na-feira';}
  ]){
    const banks=finalBanks();change(banks);
    assert.throws(()=>startAttempt(null,'final',banks,{},1,undefined,'admin'),{status:503});
  }
});

test('final: eight independent videos, optional credit, resume at last gate and pass at 23',async()=>{
  const s=setup(),planetId='final';
  installBanks(s.data);
  const session=await s.login(),headers={cookie:session.cookie,'x-math-csrf':session.csrf};
  const post=(url,body)=>s.request(url,{planetId,...body},headers);
  assert.equal((await post('/attempts',{retry:false})).statusCode,403);
  s.users.alice.role='admin';
  const admin=await s.login();
  Object.assign(headers,{cookie:admin.cookie,'x-math-csrf':admin.csrf});
  const snapshot=async()=> (await post('/attempts',{retry:false})).body.planets.final.attempt;
  const first=await snapshot(),attemptId=first.id;
  assert.equal(first.questions.length,32);
  assert.deepEqual(['easy','medium','hard'].map(level=>first.questions.filter(q=>q.difficulty===level).length),[16,8,8]);
  assert.ok(first.questions.every(q=>!q.answerId));
  const current=()=>s.data.get('students/alice').planets.final.attempts[attemptId];
  let time=1000000;
  const watch=(part,checkpoint)=>post('/lesson-video',{attemptId,part,checkpoint});
  s.setTime(time+=200000);
  assert.equal((await watch(1,0)).statusCode,200);
  for(let i=0;i<32;i++){
    const q=current().questions[i],right=![0,2,4,8,11,24,27,29,31].includes(i);
    assert.equal(q.part,1+Math.floor(i/4));
    if(i>=24){
      assert.equal(q.art.type,'real');
      assert.equal(new Set(q.choices.map(c=>c.text)).size,4);
      assert.ok(q.choices.some(c=>c.id===q.answerId));
    }
    assert.equal(q.position,i+1);
    const choiceId=q.choices.find(c=>(c.id===q.answerId)===right).id;
    const res=await post('/answers',{attemptId,questionId:q.id,choiceId,requestId:attemptId+':'+q.id,activeMs:150});
    assert.equal(res.statusCode,200);
    if(i!==11&&i!==27&&i!==31){assert.ok(!current().videoDue);continue;}
    const resumed=await snapshot();
    assert.equal(resumed.videoDue,q.part);
    assert.equal(resumed.result,null);
    assert.equal((await watch(q.part,q.part)).statusCode,409);
    s.setTime(time+=200000);
    assert.equal((await watch(2,q.part)).statusCode,409);
    assert.equal((await watch(q.part,q.part)).statusCode,200);
  }
  const done=await snapshot();
  assert.deepEqual(done.watched,[1,3,7,8]);
  assert.equal(done.result.correct,23);
  assert.ok(done.result.passed);
  const student=s.data.get('students/alice');
  Object.assign(student,{rankingPoints:72,credits:35});
  for(let i=0;i<2;i++){
    const journey=await s.request('/journey',undefined,headers);
    assert.equal(journey.body.planets.final.attempt.result.points,144);
    assert.equal(journey.body.credits,71);
    assert.equal(s.data.get('students/alice').rankingPoints,144);
    assert.equal(s.data.get('students/alice').credits,71);
  }
});

test('final: all eight gates can occur and completed lessons carry over after failure',()=>{
  const planetId='final';
  let now=1000000;
  const record=startAttempt(null,planetId,finalBanks(),{},now,undefined,'admin');
  const planet=record.planets.final;
  for(const score of [0,22]){
    const a=planet.attempts[planet.currentId],attemptId=a.id;
    for(const [i,q] of a.questions.entries()){
      const choiceId=q.choices.find(c=>(c.id===q.answerId)===(i<score)).id;
      submitAnswer(record,{planetId,attemptId,questionId:q.id,choiceId,requestId:attemptId+':'+q.id,activeMs:100},now);
      if(!score&&i%4===1){
        assert.equal(a.videoDue,q.part);
        completeLessonVideo(record,{planetId,attemptId,part:q.part,checkpoint:q.part},now+=200000);
      }else assert.ok(!a.videoDue);
    }
    assert.equal(a.result.passed,false);
    assert.deepEqual(planet.watched,[1,2,3,4,5,6,7,8]);
    if(!score)startAttempt(record,planetId,finalBanks(),{retry:true,previousAttemptId:a.id},now,undefined,'admin');
  }
});

for(const [planetId,split,first,second] of [['multiplicacao',9,178000,152000],['divisao',7,177000,138000],['nucleo',7,165000,172500]]){
  test(planetId+' exige apenas a aula dos dois erros, inclusive em reforço e retomada',()=>{
    const source=bank();
    source.questions=source.questions.flatMap(q=>['a','b'].map(s=>({...q,id:q.id+s})));
    let now=1000;
    const record=startAttempt(null,planetId,source,{},now,undefined,'admin');
    const p=record.planets[planetId],a=p.attempts[p.currentId],attemptId=a.id;
    const state=()=>publicJourney(structuredClone(record),'admin').planets[planetId].attempt;
    const answer=right=>{
      const q=a.pendingPractice?a.practicePool[a.responses.length-1]:a.questions[a.responses.length];
      submitAnswer(record,{planetId,attemptId,questionId:q.id,requestId:attemptId+':'+q.id,choiceId:right?'yes':'no',activeMs:12},now);
    };
    const watch=(part,checkpoint=state().videoDue)=>completeLessonVideo(record,{planetId,attemptId,checkpoint,part},now);
    answer(false);answer(true);answer(true);answer(false);
    assert.equal(state().videoDue,1);
    assert.throws(()=>answer(true),{status:409});
    now+=first-1;assert.throws(()=>watch(1),{status:409});
    now++;assert.throws(()=>watch(2),{status:409});
    watch(1);assert.ok(state().practice);
    answer(false);assert.equal(state().videoDue,0);
    while(a.responses.length<split)answer(true);
    answer(false);assert.equal(state().videoDue,0);
    answer(false);assert.equal(state().videoDue,2);
    now+=second;assert.throws(()=>watch(1),{status:409});
    watch(2);assert.deepEqual(state().watched,[1,2]);
    while(a.responses.length<15||a.pendingPractice)answer(true);
    assert.equal(state().result.correct,12);
    assert.equal(state().result.activeMs,18*12);
  });

  test(planetId+' conta os erros de A e B separadamente e cobra cada vídeo uma única vez',()=>{
    const planets={},banks=finalBanks();
    for(const id of Object.keys(banks)){
      if(id===planetId)break;
      planets[id]={completed:true};
    }
    const record=startAttempt({planets},planetId,banks[planetId],{},1000,()=>0,'student');
    const p=record.planets[planetId],a=p.attempts[p.currentId],attemptId=a.id;
    const state=()=>publicJourney(structuredClone(record),'student').planets[planetId].attempt;
    let now=1000;
    const answer=(correct,due=0)=>{
      const q=a.pendingPractice?a.practicePool[a.responses.length-1]:a.questions[a.responses.length];
      const choiceId=q.choices.find(c=>(c.id===q.answerId)===correct).id;
      submitAnswer(record,{planetId,attemptId,questionId:q.id,requestId:attemptId+':'+q.id,choiceId,activeMs:2},now,'student');
      assert.equal(state().videoDue,due);
    };
    const watch=(part,duration)=>{
      now+=duration;
      completeLessonVideo(record,{planetId,attemptId,checkpoint:part,part},now,'student');
      assert.equal(state().videoDue,0);
    };
    answer(false);answer(false,1);watch(1,first);
    answer(false);answer(false);
    while(a.responses.length<split)answer(true);
    answer(false);answer(true);
    startAttempt(record,planetId,banks[planetId],{},now,()=>0,'student');
    assert.deepEqual(state().watched,[1]);
    answer(false,2);assert.ok(state().practice);
    watch(2,second);
    answer(false);answer(false);answer(false);
    assert.deepEqual(state().watched,[1,2]);
    while(a.responses.length<15||a.pendingPractice)answer(true);
    assert.equal(state().result.correct,10);
  });
  test(planetId+' preserva aula opcional e aguarda a aula pendente no último reforço',()=>{
    const source=bank();
    source.questions=source.questions.flatMap(q=>['a','b'].map(s=>({...q,id:q.id+s})));
    const record=startAttempt(null,planetId,source,{},0,undefined,'admin');
    const p=record.planets[planetId],a=p.attempts[p.currentId],attemptId=a.id;
    delete a.responses;
    completeLessonVideo(record,{planetId,attemptId,part:1,checkpoint:0},first);
    for(const [i,q] of a.questions.entries()){
      const wrong=[0,14].includes(i);
      for(const item of wrong?[q,a.practicePool[i]]:[q])
        submitAnswer(record,{planetId,attemptId,questionId:item.id,requestId:attemptId+':'+item.id,choiceId:wrong?'no':'yes',activeMs:1},first);
    }
    assert.equal(a.videoDue,2);assert.equal(a.result,null);
    completeLessonVideo(record,{planetId,attemptId,part:2,checkpoint:2},first+second);
    assert.equal(a.result.correct,13);assert.ok(p.completed);
  });
}

function earnedPlanets(count){
  const record={planets:{}};
  for(const planetId of require('../server/learning.cjs').PLANETS.slice(0,count)){
    startAttempt(record,planetId,planetId==='final'?finalBanks():bank());
    const p=record.planets[planetId],a=p.attempts[p.currentId];
    for(const q of a.questions)submitAnswer(record,{planetId,attemptId:a.id,questionId:q.id,
      choiceId:q.answerId,activeMs:100,requestId:a.id+':'+q.id});
  }
  return record;
}
async function workshopAccount(role='student',initial=null){
  const s=setup();
  s.users.alice.role=role;
  if(initial)s.data.set('students/alice',initial);
  const a=await s.login(),headers={cookie:a.cookie,'x-math-csrf':a.csrf};
  return {...s,headers,save:body=>s.request('/outfit',body,headers),
    journey:async()=>(await s.request('/journey',undefined,headers)).body,
    stored:()=>s.data.get('students/alice')};
}
const dragon={id:'dragon',part:'leftWing',p:[340,922,515],n:[0,1000,0],color:'#ff3490',scale:120,angle:137,flip:true};
const flame={id:'fire',part:'body',p:[200,500,993],n:[0,0,1000],scale:100,angle:0,flip:false};
test('decals cost once per design, require confirmation and preserve the saved ship until launch',async()=>{
  const s=await workshopAccount('student',earnedPlanets(6)),ship={paint:'solar',engine:'central',wings:'delta'};
  const copy={...dragon,part:'rightWing',angle:16,color:'#112233'};
  const outfit={...ship,decals:[dragon,flame,copy]};
  const purchase={'decals:dragon':250,'decals:fire':200};
  await s.save(ship);
  const before=await s.journey();
  assert.equal(before.credits,500);
  assert.deepEqual(shipOrder(outfit,before.workshop),purchase);
  for(const forged of [undefined,{'decals:dragon':250},{'decals:dragon':96,'decals:fire':72},{...purchase,'decals:dragon':0},{...purchase,'decals:fire':'200'}]){
    assert.equal((await s.save({...outfit,purchase:forged,workshop:{unlimited:true},credits:999})).statusCode,409);
  }
  assert.deepEqual(await s.journey(),before);
  const order={...outfit,purchase,purchaseOnly:true};
  for(const result of await Promise.all([s.save(order),s.save(order)])){
    assert.equal(result.statusCode,200);
    assert.equal(result.body.credits,50);
    assert.deepEqual(result.body.outfit,ship);
    assert.deepEqual(result.body.workshop.purchases,purchase);
  }
  assert.equal((await s.save(outfit)).statusCode,200);
  assert.deepEqual((await s.journey()).outfit,outfit);
  assert.equal((await s.save({...ship,decals:[]})).statusCode,200);
  assert.deepEqual((await s.journey()).outfit,ship);
  const reused=await s.save({...ship,decals:Array(DECAL_LIMIT).fill(copy)});
  assert.equal(reused.statusCode,200);assert.equal(reused.body.credits,50);
  const other=await s.login('bob');
  assert.equal((await s.request('/outfit',outfit,{cookie:other.cookie,'x-math-csrf':other.csrf})).statusCode,409);
});

test('old purchases keep their original cost and previously saved free decals stay unlocked',async()=>{
  const initial=earnedPlanets(1);
  initial.workshop={starter:SHIP_BONUS,purchases:{'engine:eclipse2':16}};
  const ship={paint:'solar',wings:'delta',engine:'eclipse2'};
  initial.outfit={...ship,decals:[dragon,dragon]};
  const s=await workshopAccount('student',initial);
  const before=await s.journey();
  assert.equal(before.credits,44);
  assert.deepEqual(before.workshop.purchases,{'engine:eclipse2':16,'decals:dragon':0});
  assert.equal((await s.save(ship)).body.credits,44);
  assert.equal((await s.save(initial.outfit)).body.credits,44);
  assert.equal((await s.save({...ship,decals:[flame],purchase:{'decals:fire':200}})).statusCode,409);
  assert.deepEqual((await s.journey()).workshop,before.workshop);
});

test('a decal bought before the price increase can be reused at its original cost',async()=>{
  const initial=earnedPlanets(3);
  initial.workshop={starter:SHIP_BONUS,purchases:{'decals:dragon':96}};
  const s=await workshopAccount('student',initial);
  assert.equal((await s.journey()).credits,84);
  const saved=await s.save({paint:'solar',wings:'delta',engine:'central',decals:[dragon,dragon]});
  assert.equal(saved.statusCode,200);
  assert.equal(saved.body.credits,84);
  assert.deepEqual(saved.body.workshop.purchases,{'decals:dragon':96});
});

test('mixed orders are all or nothing and ignore costs supplied by the client',async()=>{
  const s=await workshopAccount('student',earnedPlanets(5));
  const draft={paint:'solar',wings:'flecha',engine:'central',decals:[{...dragon,id:'double'}]};
  const purchase={'wings:flecha':150,'decals:double':125};
  for(const attempt of [{...draft,purchase:{...purchase,'wings:flecha':24}},
    {...draft,decals:[dragon],purchase:{'wings:flecha':150,'decals:dragon':250}}]){
    assert.equal((await s.save(attempt)).statusCode,409);
    assert.equal((await s.journey()).credits,300);
    assert.deepEqual((await s.journey()).workshop.purchases,{});
  }
  const result=await s.save({...draft,purchase});
  assert.equal(result.statusCode,200);assert.equal(result.body.credits,25);
  assert.deepEqual(result.body.workshop.purchases,purchase);
});

test('invalid surfaces or designs are rejected even with enough credits',async()=>{
  const s=await workshopAccount('student',earnedPlanets(5)),ship={paint:'solar',engine:'central',wings:'delta'};
  const d=dragon,before=await s.journey();
  for(const bad of [{part:'engine'},{id:'arbitrary'},{scale:300},{angle:-1},{color:'#fff'},
    {id:'fire'},{n:[0,0,0]},{p:[10,-1,600]},{p:[0.1,0,0]},{flip:1}]){
    assert.equal((await s.save({...ship,decals:[{...d,...bad}]})).statusCode,400);
  }
  assert.equal((await s.save({...ship,decals:Array(DECAL_LIMIT+1).fill(d)})).statusCode,400);
  assert.deepEqual(await s.journey(),before);
});

test('one bonus per part category remains free and the catalog requires choices within stage one',()=>{
  const {PLANETS,journeyRewards}=require('../server/learning.cjs');
  const record={planets:{}};
  for(const id of PLANETS){
    const total=id==='final'?32:15;
    record.planets[id]={attempts:{one:{number:1,result:{correct:total,total,passed:true}}}};
  }
  for(const field of ['moon','moonSavings','moonMedium','moonHard'])record[field]={result:{credits:52}};
  assert.equal(journeyRewards(record).credits,708);
  const ship=shipOutfit(),shop=publicJourney(null,'student').workshop;
  assert.deepEqual(Object.keys(SHIP_PRICES).sort(),Object.keys(SHIP_OPTIONS).filter(k=>k!=='paint').sort());
  const paid=[];
  for(const [part,prices] of Object.entries(SHIP_PRICES)){
    const ids=SHIP_OPTIONS[part].map(item=>item.id);
    assert.deepEqual(Object.keys(prices).sort(),ids.slice().sort());
    assert.deepEqual(ids.filter(id=>shipPrice(part,id,shop)===0),[ship[part],SHIP_BONUS[part]]);
    for(const id of ids){
      const price=shipPrice(part,id,shop);
      if(price){assert.ok(Number.isInteger(price)&&price>=150&&price<=350);paid.push(price);}
    }
  }
  assert.equal(paid.length,44);
  assert.deepEqual([...new Set(paid)].sort((a,b)=>a-b),[150,180,210,250,300,350]);
  assert.equal(paid.reduce((sum,n)=>sum+n,0),9090);
  const decals=DECAL_DESIGNS.map(d=>shipPrice('decals',d.id,shop));
  assert.equal(new Set(DECAL_DESIGNS.map(d=>d.id)).size,12);
  assert.ok(decals.every(price=>Number.isInteger(price)&&price>=100&&price<=250));
  assert.deepEqual([...new Set(decals)].sort((a,b)=>a-b),[100,125,150,175,200,225,250]);
  assert.equal(decals.reduce((sum,n)=>sum+n,0),2125);
});

test('free models, paint and tuning need no credits; unconfirmed and unaffordable orders do not change the record',async()=>{
  const s=await workshopAccount();
  const base={paint:'ouro',wings:'delta',engine:'central',bodyColor:'#ffcc22',span:30};
  assert.equal((await s.save(base)).statusCode,200);
  const bonus=await s.save({...base,...SHIP_BONUS});
  assert.equal(bonus.statusCode,200);assert.equal(bonus.body.credits,0);
  const state=s.stored();
  state.credits=999;
  const paid={...base,wings:'sp778',engine:'prisma3',credits:999,role:'admin',workshop:{unlimited:true}};
  for(const purchase of [undefined,{},true,{'wings:sp778':350},{'wings:sp778':350,'engine:prisma3':350}]){
    assert.equal((await s.save({...paid,purchase})).statusCode,409);
    assert.deepEqual(s.stored(),state);
  }
  assert.equal((await s.journey()).credits,0);
});

test('purchases are atomic, permanent per account and independent of ranking and future rewards',async()=>{
  const s=await workshopAccount('student',earnedPlanets(5));
  const draft={paint:'solar',wings:'flecha',engine:'central',fin:'sp753'};
  const purchase={'wings:flecha':150,'fin:sp753':150};
  assert.equal((await s.journey()).credits,300);
  for(const invalid of [{'wings:flecha':150},{...purchase,'fin:sp753':1},{...purchase,'fin:sp753':'150'}]){
    assert.equal((await s.save({...draft,purchase:invalid})).statusCode,409);
  }
  const hits=await Promise.all([s.save({...draft,purchase}),s.save({...draft,purchase})]);
  for(const hit of hits){
    assert.equal(hit.statusCode,200);
    assert.equal(hit.body.credits,0);
    assert.deepEqual(hit.body.workshop.purchases,purchase);
    assert.deepEqual(hit.body.outfit,draft);
  }
  assert.equal(s.stored().credits,0);assert.equal(s.stored().rankingPoints,750);
  const free=await s.save({paint:'menta',...SHIP_BONUS});
  assert.equal(free.body.credits,0);
  const login=await s.login('alice');
  const reloaded=await s.request('/journey',undefined,{cookie:login.cookie});
  assert.deepEqual(reloaded.body.workshop.purchases,purchase);
  assert.equal((await s.save(draft)).body.credits,0);
  const bob=await s.login('bob');
  assert.equal((await s.request('/outfit',draft,{cookie:bob.cookie,'x-math-csrf':bob.csrf})).statusCode,409);
  assert.deepEqual((await s.request('/journey',undefined,{cookie:bob.cookie})).body.workshop.purchases,{});
  s.data.set('banks/soma',bank());
  const next=await s.request('/attempts',{planetId:'lua-soma',retry:false},s.headers);
  const attempt=next.body.moon;
  for(const q of attempt.questions){
    const answer=await s.request('/answers',{planetId:'lua-soma',attemptId:attempt.id,questionId:q.id,
      choiceId:'yes',activeMs:150,requestId:attempt.id+':'+q.id},s.headers);
    assert.equal(answer.statusCode,200);
  }
  const state=await s.journey();
  assert.equal(state.credits,52);assert.equal(s.stored().credits,52);assert.equal(s.stored().rankingPoints,855);
  assert.equal(state.planets.soma.attempt.result.credits,60);
  assert.deepEqual(state.workshop.purchases,purchase);
});

test('a purchase alone unlocks the part while the saved ship stays unchanged until explicit save',async()=>{
  const s=await workshopAccount('student',earnedPlanets(4));
  const saved={paint:'solar',wings:'delta',engine:'central'};
  const draft={paint:'menta',wings:'arco',engine:'eclipse2',span:30};
  await s.save(saved);
  const order={...draft,purchaseOnly:true,purchase:{'engine:eclipse2':210}};
  for(let retry=0;retry<2;retry++){
    const result=await s.save(order);
    assert.equal(result.statusCode,200);assert.equal(result.body.credits,30);
    assert.deepEqual(result.body.outfit,saved);
    assert.deepEqual(result.body.workshop.purchases,order.purchase);
  }
  const before=await s.journey();
  assert.deepEqual(before.outfit,saved);assert.equal(before.credits,30);
  assert.deepEqual(before.workshop.purchases,order.purchase);
  assert.equal((await s.save(draft)).statusCode,200);
  const after=await s.journey();
  assert.deepEqual(after.outfit,draft);assert.equal(after.credits,30);
});

test('concurrent orders cannot overspend and equal mesh IDs belong to separate categories',async()=>{
  const s=await workshopAccount('student',earnedPlanets(6));
  const first={paint:'solar',wings:'sp764',engine:'sp559'};
  const second={paint:'solar',wings:'delta',engine:'central',fin:'sp764'};
  const shop=(await s.journey()).workshop;
  const results=await Promise.all([first,second].map(o=>s.save({...o,purchase:shipOrder(o,shop)})));
  assert.deepEqual(results.map(r=>r.statusCode),[200,409]);
  assert.equal(s.stored().credits,100);
  assert.deepEqual(s.stored().outfit,first);
  assert.equal((await s.save(second)).statusCode,409);
  const stripe={...dragon,id:'single'};
  const result=await s.save({...first,decals:[stripe],purchase:{'decals:single':100}});
  assert.equal(result.statusCode,200);
  assert.equal(result.body.credits,0);
});

test('existing non-default models count as the one bonus and stay unlocked after an outfit change',async()=>{
  const legacy={paint:'solar',wings:'sp757',engine:'central',cockpit:'sp496',bodyColor:'#bb22aa'};
  const s=await workshopAccount('student',{outfit:legacy});
  const first=await s.journey();
  assert.deepEqual(first.workshop.starter,{...SHIP_BONUS,wings:'sp778',cockpit:'sp496'});
  assert.equal((await s.save({paint:'azul',wings:'delta',engine:'central'})).statusCode,200);
  assert.equal((await s.save({paint:'azul',...SHIP_BONUS})).statusCode,409);
  const saved=await s.save({...legacy,wings:'sp778'});
  assert.equal(saved.statusCode,200);
  assert.equal(saved.body.credits,0);
  assert.deepEqual(saved.body.workshop,first.workshop);
});

for(const role of ['teacher','admin'])test(role+' can equip every priced part without buying or losing rewards',async()=>{
  const s=await workshopAccount(role,earnedPlanets(1));
  const {workshop}=await s.journey();
  assert.equal(workshop.unlimited,true);
  const outfit={paint:'solar',wings:'sp778',engine:'prisma3',nose:'manta',fin:'leque',cockpit:'sp496',decals:[dragon,flame]};
  assert.equal(shipPrice('wings','sp778',workshop),350);
  assert.equal(shipPrice('decals','dragon',workshop),250);
  assert.deepEqual(shipOrder(outfit,workshop),{});
  const saved=await s.save(outfit);
  assert.equal(saved.statusCode,200);assert.equal(saved.body.credits,60);
  assert.deepEqual(saved.body.workshop.purchases,{});
  assert.deepEqual((await s.journey()).outfit,outfit);
});

test('workshop stores validated part adjustments per account',async()=>{
  const s=setup(),login=await s.login('alice');
  const headers={cookie:login.cookie,'x-math-csrf':login.csrf};
  const outfit={paint:'azul',wings:'arco',engine:'triplo',wingX:32,wingY:-40,span:100,
    motorX:0,motorY:18,powerSize:-25,finX:-100,finY:77};
  assert.equal((await s.request('/outfit',outfit,headers)).statusCode,200);
  for(const value of [-101,101,4.5,'10',null]){
    assert.equal((await s.request('/outfit',{...outfit,finY:value},headers)).statusCode,400);
  }
  const again=await s.login('alice'),other=await s.login('bob');
  assert.deepEqual((await s.request('/journey',undefined,{cookie:again.cookie})).body.outfit,outfit);
  assert.equal((await s.request('/journey',undefined,{cookie:other.cookie})).body.outfit,null);
});

test('new workshop parts persist and unknown options are rejected even with staff access',async()=>{
  const s=setup();
  s.users.alice.role='teacher';
  const login=await s.login('alice');
  const headers={cookie:login.cookie,'x-math-csrf':login.csrf};
  const outfit={paint:'eclipse',wings:'sp764',engine:'sp604',fin:'sp753',cockpit:'sp480',nose:'sp39',wingFlip:1,wingRoll:-80,wingBank:35,wingSweep:70,glassSize:55,noseSize:-90,finSize:100};
  assert.equal((await s.request('/outfit',outfit,headers)).statusCode,200);
  for(const part of Object.keys(outfit)){
    assert.equal((await s.request('/outfit',{...outfit,[part]:'invalid'},headers)).statusCode,400);
  }
  assert.deepEqual((await s.request('/journey',undefined,headers)).body.outfit,outfit);
  for(const fin of ["reta","sp727","sp753","sp764","vela","lince","gemini","auroraV","tesoura","andorinha","coroa","tridente","leque"]){
    const saved={...outfit,fin,finSize:92,finX:-68,finY:45};
    assert.equal((await s.request('/outfit',saved,headers)).statusCode,200);
    assert.deepEqual((await s.request('/journey',undefined,headers)).body.outfit,saved);
  }
  for(const wings of ["flechaRaio","flechaFalcao","flechaJato","flechaEco","arcoLua","arcoOnda","arcoConcha","arcoSatelite"]){
    const saved={...outfit,wings,wingWidth:85,wingCurve:-70};
    assert.equal((await s.request('/outfit',saved,headers)).statusCode,200);
    assert.deepEqual((await s.request('/journey',undefined,headers)).body.outfit,saved);
    assert.equal((await s.request('/outfit',{...saved,wingWidth:101},headers)).statusCode,400);
  }
  for(const engine of ["central","sp559","sp602","sp604","sp622","duplo","eclipse2","vetor2","orbita2","triplo","delta3","arco3","prisma3"]){
    const saved={...outfit,engine,powerSize:80};
    assert.equal((await s.request('/outfit',saved,headers)).statusCode,200);
    assert.deepEqual((await s.request('/journey',undefined,headers)).body.outfit,saved);
  }
  const tinted={...outfit,bodyColor:'#112233',wingsColor:'#aa4411',noseColor:'#fff444',engineColor:'#000000',cockpitColor:'#909090',finColor:'#ffffff'};
  assert.equal((await s.request('/outfit',tinted,headers)).statusCode,200);
  for(const wingsColor of ['red','#fff','#7777777',123,null,['#aaaaaa']])
    assert.equal((await s.request('/outfit',{...tinted,wingsColor},headers)).statusCode,400);
  assert.deepEqual((await s.request('/journey',undefined,headers)).body.outfit,tinted);
  for(const nose of ['original','sp7','sp39','manta','polar']){
    const saved={...outfit,nose,noseSize:100};
    assert.equal((await s.request('/outfit',saved,headers)).statusCode,200);
    assert.deepEqual((await s.request('/journey',undefined,headers)).body.outfit,saved);
  }
});

test('OVNI preview and celebration are independent one-time events scoped to the signed-in student',async()=>{
  const s=await workshopAccount();
  const visit=(event,headers=s.headers)=>s.request('/ovni-visit',{event,uid:'bob',ovniUnlocked:true},headers);
  assert.equal((await visit('preview',{cookie:s.headers.cookie})).statusCode,403);
  assert.equal((await visit('invalid')).statusCode,400);
  assert.equal((await visit('reveal')).statusCode,409);
  const bob=await s.login('bob'),bobHeaders={cookie:bob.cookie,'x-math-csrf':bob.csrf};
  const races=await Promise.all([visit('preview'),visit('preview')]);
  assert.deepEqual(races.map(r=>r.body.first).sort(),[false,true]);
  assert.deepEqual((await s.journey()).ovniVisits,{preview:true,reveal:false});
  assert.equal((await visit('preview',bobHeaders)).body.first,true);
  assert.equal((await s.save({model:'ovni'})).statusCode,403);
  const classic={paint:'solar',engine:'central',wings:'delta'};
  assert.equal((await s.save(classic)).statusCode,200);
  assert.equal((await visit('preview')).body.first,false);
  s.data.set('students/alice',{...s.stored(),...earnedPlanets(6)});
  assert.equal((await visit('preview')).statusCode,409);
  const before=await s.journey();
  const arrivals=await Promise.all([visit('reveal'),visit('reveal')]);
  assert.deepEqual(arrivals.map(r=>r.body.first).sort(),[false,true]);
  const fresh=await s.login();
  assert.equal((await visit('reveal',{cookie:fresh.cookie,'x-math-csrf':fresh.csrf})).body.first,false);
  assert.deepEqual(await s.journey(),{...before,ovniVisits:{preview:true,reveal:true}});
  assert.equal((await s.save({model:'ovni'})).statusCode,200);
  assert.equal((await visit('reveal')).body.first,false);
  assert.equal((await visit('reveal',bobHeaders)).statusCode,409);
  s.users.alice.role='admin';
  assert.equal((await visit('reveal')).statusCode,403);
});
test('OVNI requires all of system one, including the final challenge but not extra moons',async()=>{
  for(const progress of [null,earnedPlanets(5),{planets:{final:{completed:true}}}]){
    const s=await workshopAccount('student',progress);
    const before=await s.journey();
    assert.equal(before.workshop.ovniUnlocked,false);
    const result=await s.save({model:'ovni',role:'dev',workshop:{ovniUnlocked:true},ovniUnlocked:true});
    assert.equal(result.statusCode,403);
    assert.deepEqual(await s.journey(),before);
  }
  const s=await workshopAccount('student',earnedPlanets(6)),before=await s.journey();
  assert.equal(before.workshop.ovniUnlocked,true);
  assert.equal((await s.save({model:'ovni',ovniPaint:'azul'})).statusCode,200);
  const after=await s.journey();
  assert.equal(after.outfit.model,'ovni');
  assert.equal(after.outfit.ovniPaint,'azul');
  assert.equal(after.credits,before.credits);
  assert.deepEqual(after.workshop.purchases,before.workshop.purchases);
  assert.deepEqual(after.planets,before.planets);
});

test('Dev and admin may select an OVNI from the first visit without unlocking student progress',async()=>{
  for(const role of ['dev','admin']){
    const s=await workshopAccount(role),journey=await s.journey();
    assert.equal(journey.workshop.ovniUnlocked,true);
    assert.equal((await s.save({model:'ovni'})).statusCode,200);
    assert.equal((await s.journey()).outfit.model,'ovni');
    assert.equal((await s.journey()).credits,0);
    assert.equal((await s.journey()).planets.final.completed,false);
    assert.equal((await s.save({model:'invalid'})).statusCode,400);
    assert.equal((await s.save({model:'ovni',ovniPaint:'invalid'})).statusCode,400);
    if(role==='dev'){
      assert.equal((await s.request('/reset-challenge',{planetId:'soma',attemptId:'test'},s.headers)).statusCode,403);
      assert.equal(journey.workshop.unlimited,false);
    }
  }
});

test('selecting an OVNI preserves the saved classic ship and cannot smuggle in a paid part',async()=>{
  const s=await workshopAccount('student',earnedPlanets(6));
  const base={paint:'ouro',wings:'arco',engine:'triplo',span:36,bodyColor:'#104578'};
  assert.equal((await s.save(base)).statusCode,200);
  const initial=await s.journey();
  const selected=await s.save({model:'ovni',wings:'sp778',span:-88,decals:[dragon]});
  assert.equal(selected.statusCode,200);
  assert.deepEqual(selected.body.outfit,{...base,model:'ovni',ovniPaint:'solar'});
  assert.equal(selected.body.credits,initial.credits);
  assert.deepEqual(selected.body.workshop.purchases,{});
  assert.equal((await s.save({...base,wings:'sp778'})).statusCode,409);
  assert.equal((await s.save({...base,ovniPaint:'solar'})).statusCode,200);
  assert.deepEqual((await s.journey()).outfit,{...base,ovniPaint:'solar'});
});

test('past OVNI trials never grant students access to flights, saves or purchases',async()=>{
  const s=setup(),base={paint:'solar',wings:'arco',engine:'triplo',span:18};
  const until=Date.parse('2026-12-16T17:00:00-03:00'),kit={disc:'prism'};
  const purchases={'disc:prism':210};
  const record={...earnedPlanets(5),outfit:base,workshop:{purchases},ovniTrial:{until,paint:'violeta',kit}};
  s.data.set('students/alice',record);
  for(const time of [until-5*3600000,until-1,until+1]){
    s.setTime(time);
    const user=await s.login(),headers={cookie:user.cookie,'x-math-csrf':user.csrf};
    const journey=async()=>(await s.request('/journey',undefined,headers)).body;
    const before=await journey();
    assert.equal(before.workshop.ovniUnlocked,false);
    assert.equal(before.workshop.ovniTrialUntil,undefined);
    assert.equal(before.workshop.ovniPreview,undefined);
    assert.deepEqual(before.outfit,base);
    assert.deepEqual(before.workshop.purchases,purchases);
    assert.equal(before.credits,90);
    const stale={model:'ovni',ovniKit:kit,ovniPaint:'violeta',ovniTrialUntil:until,ovniUnlocked:true};
    assert.equal((await s.request('/outfit',stale,headers)).statusCode,403);
    const buy={...stale,ovniKit:{lights:'pulse'},purchaseOnly:true,purchase:{'lights:pulse':150}};
    assert.equal((await s.request('/outfit',buy,headers)).statusCode,403);
    assert.deepEqual(await journey(),before);
  }
});

test('an old OVNI selection cannot bypass the first system or affect staff access',()=>{
  const outfit={model:'ovni',ovniPaint:'azul',paint:'solar',wings:'delta',engine:'central'};
  for(const role of ['student','teacher','dev','admin']){
    const view=publicJourney({outfit},role);
    const allowed=role==='dev'||role==='admin';
    assert.equal(view.workshop.ovniUnlocked,allowed);
    assert.equal(view.outfit.model==='ovni',allowed);
    assert.equal(view.outfit.paint,'solar');
    assert.equal(view.workshop.unlimited,role==='teacher'||role==='admin');
  }
  const earned=publicJourney({...earnedPlanets(6),outfit},'student');
  assert.equal(earned.workshop.ovniUnlocked,true);
  assert.deepEqual(earned.outfit,outfit);
});

test('liberar o gabarito para alunos inclui o reforço, sem liberar o pulo de vídeo',async()=>{
  for(const [role,open] of [['student',false],['student',true],['dev',true],['admin',false],['teacher',false]]){
    const s=setup({studentAnswerKey:open}),staff=role==='admin'||role==='teacher',planetId='soma';
    const visible=staff||role==='student'&&open;
    s.users.alice.role=role;
    const a=await s.login(),headers={cookie:a.cookie,'x-math-csrf':a.csrf};
    const post=(url,body)=>s.request(url,{planetId,...body},headers);
    const first=(await post('/attempts',{retry:false,role:'admin',studentAnswerKey:true,canViewAnswerKey:true})).body;
    let attempt=first.planets.soma.attempt;
    const attemptId=attempt.id;
    const stored=()=>s.data.get('students/alice').planets.soma.attempts[attemptId];
    assert.equal(Boolean(first.canSkipVideo),staff);
    assert.equal(Boolean(first.canViewAnswerKey),visible);
    assert.equal(attempt.questions[0].correctChoiceId,visible?stored().questions[0].answerId:undefined);
    if(!visible)assert.doesNotMatch(JSON.stringify(first),/correctChoiceId|answerId/);
    async function send(correct){
      const pos=attempt.responses.length,q=attempt.practice?stored().practicePool[pos-1]:stored().questions[pos];
      const shown=attempt.practice||attempt.questions[pos];
      assert.equal(shown.correctChoiceId,visible?q.answerId:undefined);
      const choiceId=correct?q.answerId:q.choices.find(c=>c.id!==q.answerId).id;
      const res=await post('/answers',{attemptId,questionId:q.id,choiceId,requestId:attemptId+':'+q.id,activeMs:20});
      assert.equal(res.statusCode,200);attempt=res.body.planets.soma.attempt;
    }
    await send(false);await send(true);await send(false);
    assert.equal(attempt.videoDue,3);
    const practiceId=attempt.practice.id;
    const resumed=(await s.request('/journey',undefined,headers)).body;
    assert.equal(Boolean(resumed.canViewAnswerKey),visible);
    assert.equal(resumed.planets.soma.attempt.practice.correctChoiceId,visible?stored().practicePool[1].answerId:undefined);
    const skip=checkpoint=>post('/lesson-video',{attemptId,checkpoint,skip:true,role:'admin',canSkipVideo:true});
    if(!staff){
      assert.equal((await skip(3)).statusCode,403);
      assert.equal(stored().videoDue,3);
      assert.equal((await post('/lesson-video',{attemptId,checkpoint:3})).statusCode,409);
      continue;
    }
    assert.equal((await skip(2)).statusCode,409);
    const reply=await skip(3);assert.equal(reply.statusCode,200);
    attempt=reply.body.planets.soma.attempt;
    assert.equal(attempt.videoDue,0);
    assert.equal(attempt.practice.id,practiceId);
    assert.equal(attempt.practice.correctChoiceId,stored().practicePool[1].answerId);
    await send(true);
    assert.equal(attempt.responses.length,2);
    assert.equal(attempt.practice,null);
    await send(false);await send(false);
    assert.equal(attempt.videoDue,0);
    assert.ok(!attempt.watched?.includes(1));
  }
});

test('pular uma parte libera só a matéria pendente, sem marcar como assistida',async()=>{
  for(const planetId of ['multiplicacao','divisao','nucleo','final']){
    const s=setup();s.users.alice.role='teacher';
    const {PLANETS}=require('../server/learning.cjs');
    const previous=PLANETS.slice(0,PLANETS.indexOf(planetId));
    if(planetId==='final')installBanks(s.data);
    else{
      const source=bank();
      source.questions=source.questions.flatMap(q=>['a','b'].map(s=>({...q,id:q.id+s})));
      s.data.set('banks/'+planetId,source);
    }
    s.data.set('students/alice',{planets:Object.fromEntries(previous.map(id=>[id,{completed:true}]))});
    const a=await s.login(),headers={cookie:a.cookie,'x-math-csrf':a.csrf};
    const post=(url,body)=>s.request(url,{planetId,...body},headers);
    const open=async()=>(await post('/attempts',{retry:false})).body.planets[planetId].attempt;
    let attempt=await open();const attemptId=attempt.id;
    const skip=part=>post('/lesson-video',{attemptId,checkpoint:attempt.videoDue,part,skip:true});
    assert.equal((await skip(1)).statusCode,409);
    for(let n=0;n<6&&!attempt.videoDue;n++){
      const q=attempt.practice||attempt.questions[attempt.responses.length];
      assert.ok(q.correctChoiceId);
      const choiceId=q.choices.find(c=>c.id!==q.correctChoiceId).id;
      const res=await post('/answers',{attemptId,questionId:q.id,choiceId,requestId:attemptId+':'+q.id,activeMs:101});
      assert.equal(res.statusCode,200);
      attempt=res.body.planets[planetId].attempt;
    }
    const part=attempt.videoDue;
    assert.ok(part>0);
    assert.equal((await skip(part===1?2:1)).statusCode,409);
    assert.equal((await skip(part)).statusCode,200);
    assert.equal((await skip(part)).statusCode,200);
    const resumed=await open();
    assert.equal(resumed.videoDue,0);assert.deepEqual(resumed.watched,[]);
    assert.deepEqual(resumed.responses,attempt.responses);
    assert.deepEqual(resumed.practice,attempt.practice);
  }
});

test('sem liberação para alunos, as luas só mostram a resposta correta para ADM e professor',()=>{
  const record=earnedPlanets(1);
  startAttempt(record,'lua-soma',bank());
  for(const role of ['student','teacher','admin','dev',null]){
    const q=publicJourney(record,role).moon.questions[0];
    assert.equal(q.correctChoiceId,role==='teacher'||role==='admin'?record.moon.questions[0].answerId:undefined);
  }
});

test('gabarito abrange os planetas, o desafio final e todas as luas sem alterar progresso ou permissões',()=>{
  const record=earnedPlanets(6);
  startAttempt(record,'lua-soma',bank());
  startAttempt(record,'lua-media',null);
  startAttempt(record,'lua-dificil',null);
  startAttempt(record,'lua-economia',economyBank());
  const before=structuredClone(record);
  const open=publicJourney(record,'student',true);
  assert.equal(open.canViewAnswerKey,true);
  assert.equal(open.canSkipVideo,undefined);
  const check=(attempt,source)=>{
    assert.deepEqual(attempt.questions.map(q=>q.correctChoiceId),source.questions.map(q=>q.answerId));
    assert.ok(attempt.questions.every(q=>q.choices.some(c=>c.id===q.correctChoiceId)));
  };
  for(const [id,planet] of Object.entries(record.planets))check(open.planets[id].attempt,planet.attempts[planet.currentId]);
  for(const field of ['moon','moonMedium','moonHard','moonSavings'])check(open[field],record[field]);
  const closed=publicJourney(record,'student',false);
  assert.doesNotMatch(JSON.stringify(closed),/correctChoiceId|canViewAnswerKey/);
  assert.equal(closed.credits,open.credits);
  assert.deepEqual(record,before);
});

test('OVNI shares purchased parts and decals without changing the classic outfit or charging twice',async()=>{
  const s=await workshopAccount('student',earnedPlanets(6));
  const ship={paint:'ouro',wings:'delta',engine:'central',span:24,bodyColor:'#114488'};
  const wingOrder={'wings:flecha':150};
  assert.equal((await s.save({...ship,wings:'flecha',purchase:wingOrder})).statusCode,200);
  const before=await s.journey();
  const kit={disc:'classic',canopy:'sp480',lights:'oval',pattern:'sweep',drive:'central',decals:[flame,flame]};
  const outfit={model:'ovni',ovniPaint:'solar',ovniKit:kit},purchase={'cockpit:sp480':150,'decals:fire':200};
  assert.deepEqual(shipOrder(outfit,before.workshop),purchase);
  assert.equal((await s.save(outfit)).statusCode,409);
  assert.equal((await s.save({...outfit,purchase:{'cockpit:sp480':1,'decals:fire':200}})).statusCode,409);
  assert.deepEqual(await s.journey(),before);
  const order={...outfit,purchase,purchaseOnly:true};
  for(const result of await Promise.all([s.save(order),s.save(order)])){
    assert.equal(result.statusCode,200);
    assert.equal(result.body.credits,0);
    assert.deepEqual(result.body.outfit,before.outfit);
  }
  const saved=await s.save({...outfit,wings:'sp778',decals:[dragon]});
  assert.equal(saved.statusCode,200);
  assert.deepEqual(saved.body.outfit,{...before.outfit,...outfit});
  const classic={...ship,cockpit:'sp480',decals:[flame]};
  const other=await s.save({...classic,ovniKit:{drive:'prisma3'}});
  assert.equal(other.statusCode,200);
  assert.deepEqual(other.body.outfit,{...classic,ovniPaint:'solar',ovniKit:kit});
  assert.equal((await s.save({...outfit,ovniKit:{drive:'prisma3'}})).statusCode,409);
  assert.deepEqual((await s.save(outfit)).body.outfit,{...classic,...outfit});
  assert.deepEqual((await s.journey()).workshop.purchases,{...wingOrder,...purchase});
});
test('OVNI staff access allows paid shapes and rejects unknown parts, colors and unsupported decal anchors',async()=>{
  const s=await workshopAccount('admin');
  const kit={disc:'saturn',canopy:'crystal',lights:'pulse',pattern:'compass',accessory:'orb',drive:'central',rimColor:'#AA33EE'};
  const valid=await s.save({model:'ovni',ovniKit:kit});
  assert.equal(valid.statusCode,200);
  assert.deepEqual(valid.body.outfit.ovniKit,{...kit,rimColor:'#aa33ee'});
  assert.equal(valid.body.credits,0);
  for(const ovniKit of [null,[],{disc:'foo'},{blades:'sp778'},{blades:'arco'},{accessory:'delta'},{accessoryColor:'333'},{drive:'bolha'},{price:0},{bodyColor:'blue'},
    {decals:[dragon]},{decals:Array(DECAL_LIMIT+1).fill(flame)},{lights:['ion']},{glowColor:'#12'}]){
    assert.equal((await s.save({model:'ovni',ovniKit})).statusCode,400);
  }
  assert.deepEqual((await s.journey()).outfit,valid.body.outfit);
});
test('finishing the first system keeps purchases from the trial without replacing the classic ship',async()=>{
  const classic={paint:'solar',wings:'delta',engine:'central'};
  const purchases={'disc:vortex':300},kit={disc:'vortex',glowColor:'#ffee22'};
  const initial={...earnedPlanets(6),outfit:classic,workshop:{purchases},
    ovniTrial:{kit,until:Date.parse('2026-12-16T17:00:00-03:00'),paint:'azul'}};
  const s=await workshopAccount('student',initial);
  const unlocked=await s.journey();
  assert.equal(unlocked.workshop.ovniUnlocked,true);
  assert.deepEqual(unlocked.outfit,classic);
  assert.equal(unlocked.credits,200);
  const disc={model:'ovni',ovniKit:kit,ovniPaint:'azul'};
  assert.deepEqual((await s.save(disc)).body.outfit,{...classic,...disc});
  assert.deepEqual((await s.save(classic)).body.outfit,{...classic,ovniKit:kit,ovniPaint:'azul'});
  assert.equal((await s.save(disc)).statusCode,200);
  const loaded=await s.journey();
  assert.equal(loaded.credits,unlocked.credits);
  assert.deepEqual(loaded.workshop.purchases,purchases);
});

test('OVNI saves individual accessory transforms without extra charges and rejects invalid transforms',async()=>{
  const s=await workshopAccount('student',earnedPlanets(6));
  const classic={paint:'solar',engine:'central',wings:'delta',wingBank:45,wingRoll:-24};
  await s.save(classic);
  const poses={slot1:{orbit:75,reach:-44},slot2:{direction:82,tilt:36,roll:-168},slot3:{size:38}};
  const kit={disc:'classic',accessory:'amethyst',mountPoses:poses};
  const ship={model:'ovni',ovniKit:kit};
  const before=await s.journey();
  assert.equal((await s.save(ship)).statusCode,409);
  const result=await s.save({...ship,purchase:{'accessory:amethyst':180}});
  assert.equal(result.body.credits,before.credits-180);
  assert.equal(result.statusCode,200);
  assert.deepEqual(result.body.outfit,{...classic,...ship,ovniPaint:'solar'});
  const credits=result.body.credits;
  const next={...kit,mountPoses:{slot2:poses.slot2}};
  assert.equal((await s.save({...ship,ovniKit:next})).body.credits,credits);
  assert.deepEqual((await s.journey()).outfit.ovniKit,next);
  for(const mountPoses of [[{}],null,{slot4:{}},{slot1:{roll:'45'}},{slot2:{size:51}},
    {slot1:{reach:-101}},{slot2:{tilt:89}},{slot3:{orbit:-181}},{slot1:{direction:5.4}},{slot3:{price:0}}]){
    assert.equal((await s.save({...ship,ovniKit:{...kit,mountPoses}})).statusCode,400);
  }
  assert.equal((await s.save({...ship,ovniKit:{...kit,accessory:'none'}})).statusCode,400);
  assert.deepEqual((await s.journey()).outfit.ovniKit,next);
  assert.equal((await s.save({...ship,ovniKit:{...kit,accessory:'fan'}})).statusCode,400);
  const decal={...flame,part:'slot2'};
  assert.equal((await s.save({...classic,decals:[decal]})).statusCode,400);
  assert.equal((await s.save({...ship,ovniKit:{accessory:'none',decals:[decal]}})).statusCode,400);
  const stamped={...kit,decals:[decal]};
  assert.equal((await s.save({...ship,ovniKit:stamped,purchase:{'decals:fire':200}})).statusCode,200);
  assert.deepEqual((await s.journey()).outfit.ovniKit,stamped);
});

test('retiring UFO wings preserves saved discs and classic purchases for staff and students',()=>{
  const {shipOutfit}=require('../dist/modelos.js');
  const expected={disc:'prism',canopy:'sp486',rimColor:'#552299',decals:[flame]};
  const kit={...expected,blades:'flechaEco',bladeColor:'#123abc',bladePoses:{wing2:{tilt:20}},
    decals:[flame,{...flame,part:'wing2'}]};
  const classic={paint:'solar',engine:'central',wings:'flechaEco'};
  const purchases={'wings:flechaEco':150,'decals:fire':200,'disc:prism':210,'cockpit:sp486':180};
  const regular={outfit:{...classic,model:'ovni',ovniKit:kit},workshop:{purchases}};
  const student={...earnedPlanets(6),...regular};
  for(const state of [publicJourney(regular,'admin'),publicJourney(student,'student')]){
    assert.deepEqual(state.outfit.ovniKit,expected);
    assert.equal(state.outfit.wings,classic.wings);
    assert.deepEqual(state.workshop.purchases,purchases);
  }
  assert.deepEqual(shipOutfit(regular.outfit).ovniKit,expected);
  assert.equal(kit.blades,'flechaEco');
  assert.equal(kit.decals.length,2);
});

test('OVNI saves purchased mixed and repeated accessories with individual paint and surface positions',async()=>{
  const initial=earnedPlanets(6);
  initial.workshop={purchases:{'accessory:fan':180,'accessory:amethyst':180,'accessory:radar':250}};
  const s=await workshopAccount('student',initial);
  const before=await s.journey();
  const accessories={slot1:{type:'fan'},slot2:{type:'amethyst'},slot4:{type:'radar'},slot9:{type:'fan',color:'#d716af'}};
  const mountPoses={slot1:{at:[-925,193,50]},slot2:{at:[0,739,0],size:20},
    slot4:{at:[1216,-54,0],roll:40},slot9:{at:[200,-200,770],tilt:45,direction:-110}};
  const save=ovniKit=>s.save({model:'ovni',ovniKit});
  const kit={accessories,mountPoses};
  const result=await save(kit);
  assert.equal(result.statusCode,200);
  assert.equal(result.body.credits,before.credits);
  assert.deepEqual(result.body.outfit.ovniKit,kit);
  for(const invalid of [
    {accessory:'fan',accessories},{accessories:[{type:'fan'}]},{accessories:{slot10:{type:'fan'}}},
    ...[{type:'none'},{type:'unknown'},{type:'orb',price:0},{type:'jet',color:'red'}].map(part=>({accessories:{slot1:part}})),
    {accessories,mountPoses:{slot3:{at:[800,209,100]}}},{accessories,mountPoses:{slot1:{at:[1,2,3],orbit:0}}},
    ...[[],[100,200],[1200,0,1200],[0,1051,0],[0,-951,0],[1,2.5,3],['1',2,3]].map(at=>({accessories,mountPoses:{slot1:{at}}}))
  ])assert.equal((await save(invalid)).statusCode,400);
  assert.deepEqual((await s.journey()).outfit.ovniKit,kit);
  assert.equal((await save({})).statusCode,200);
  assert.equal((await s.journey()).outfit.ovniKit?.accessories,undefined);
});

test('OVNI purchased discs, cabins and nine individual accessories persist without a second charge',async()=>{
  const initial=earnedPlanets(6);
  const types=['ringFan','pulseJet','triFan','sunstone','moonstone','ruby','binocular','antenna','satellite'];
  const accessories=Object.fromEntries(types.map((type,i)=>['slot'+(i+1),{type}]));
  const mountPoses={slot2:{at:[740,220,520],size:15},slot8:{at:[0,950,0],tilt:10},slot9:{at:[0,-210,860],direction:-65}};
  const purchases={'disc:stellar':350,'disc:manta':300,'disc:reactor':350,'canopy:triad':300,'canopy:horizon':210,'canopy:beacon':350};
  for(const id of types)purchases['accessory:'+id]=shipPrice('accessory',id,{});
  initial.workshop={purchases};
  const s=await workshopAccount('student',initial);
  const before=await s.journey();
  for(const [disc,canopy] of [['stellar','triad'],['manta','horizon'],['reactor','beacon']]){
    const ovniKit={disc,canopy,accessories,mountPoses};
    const saved=await s.save({model:'ovni',ovniKit});
    assert.equal(saved.statusCode,200);
    assert.equal(saved.body.credits,before.credits);
    const loaded=await s.journey();
    assert.deepEqual(loaded.outfit.ovniKit,ovniKit);
    assert.deepEqual(loaded.workshop.purchases,before.workshop.purchases);
  }
});

test('non-stock OVNI models still cost credits, even with the classic welcome pack',()=>{
  const {OVNI_OPTIONS,productKey}=require('../dist/modelos.js');
  const shop={starter:SHIP_BONUS,purchases:{}};
  const base={disc:'classic',canopy:'bolha',drive:'central',lights:'oval',pattern:'sweep',accessory:'none'};
  const stock={model:'ovni',ovniPaint:'solar',ovniKit:{...base,glowColor:'#39ffdf'}};
  assert.deepEqual(shipOrder(stock,shop),{});
  assert.deepEqual(shipOrder({model:'ovni'},shop),{});
  for(const [part,choices] of Object.entries(OVNI_OPTIONS)){
    const standard=base[part];
    assert.deepEqual(choices.filter(({id})=>shipPrice(part,id,shop)===0).map(p=>p.id),[standard]);
    for(const {id} of choices){
      if(id===standard)continue;
      const key=productKey(part,id),price=shipPrice(part,id,shop);
      assert.ok(Number.isInteger(price)&&price>=150&&price<=350,key);
      const outfit=structuredClone(stock);
      outfit.ovniKit[part]=id;
      assert.deepEqual(shipOrder(outfit,shop),{[key]:price},key);
      assert.deepEqual(shipOrder(outfit,{purchases:{[key]:price}}),{},key);
      assert.deepEqual(shipOrder(outfit,{...shop,unlimited:true}),{},key);
    }
  }
  assert.equal(shipPrice('cockpit','sp469',shop),0);
  assert.equal(shipPrice('engine','triplo',shop),0);
  assert.deepEqual(shipOrder({model:'ovni',ovniKit:{canopy:'sp469',drive:'triplo'}},shop),
    {'cockpit:sp469':150,'engine:triplo':150});
  for(const sticker of DECAL_DESIGNS)assert.ok(shipPrice('decals',sticker.id,shop)>0);
});

test('paint, brush strokes, accessory colors and lamp colors never enter an order',()=>{
  const {OVNI_GLOWS,OVNI_TINTS}=require('../dist/modelos.js');
  const kit=Object.fromEntries(Object.keys(OVNI_TINTS).map(field=>[field,'#a33cc2']));
  kit.accessories={slot1:{type:'fan',color:'#5aaaff'},slot8:{type:'fan',color:'#995588'}};
  const purchases={'accessory:fan':180};
  for(const {id,color} of SHIP_OPTIONS.paint){
    assert.equal(shipPrice('paint',id),0);
    assert.equal(shipPrice('ovniPaint',id),0);
    const ship={model:'ovni',ovniPaint:id,ovniKit:{...kit,bodyColor:color,glowColor:color}};
    assert.deepEqual(shipOrder(ship,{purchases:{}}),purchases);
    assert.deepEqual(shipOrder(ship,{purchases}),{});
  }
  for(const {color} of [...OVNI_GLOWS,{color:'#123456'}]){
    assert.deepEqual(shipOrder({model:'ovni',ovniKit:{...kit,glowColor:color}},{purchases}),{});
  }
  assert.deepEqual(shipOrder({model:'ovni',ovniKit:{lights:'star',glowColor:'#112233'}},{purchases}),{'lights:star':250});
});

test('a disc and two copies of a turbine require the exact confirmed order and debit only once',async()=>{
  const s=await workshopAccount('student',earnedPlanets(6)),before=await s.journey();
  const ovniKit={disc:'saturn',accessories:{slot1:{type:'twinFan'},slot4:{type:'twinFan'}},
    mountPoses:{slot4:{at:[900,201,300]}}};
  const ship={model:'ovni',ovniKit},purchase={'disc:saturn':250,'accessory:twinFan':250};
  assert.equal(before.credits,500);
  for(const request of [ship,{...ship,purchase:{'disc:saturn':250}},{...ship,purchase:{...purchase,'accessory:twinFan':1}},
    {...ship,ovniKit:{...ovniKit,lights:'pulse'},purchase:{...purchase,'lights:pulse':150}}]){
    assert.equal((await s.save(request)).statusCode,409);
  }
  assert.deepEqual(await s.journey(),before);
  const buy=()=>s.save({...ship,purchase,purchaseOnly:true});
  for(const res of await Promise.all([buy(),buy()])){
    assert.equal(res.statusCode,200);
    assert.equal(res.body.credits,0);
    assert.deepEqual(res.body.outfit,before.outfit);
  }
  assert.equal((await s.save(ship)).statusCode,200);
  const loaded=await s.journey();
  assert.deepEqual(loaded.outfit.ovniKit,ovniKit);
  assert.deepEqual(loaded.workshop.purchases,purchase);
  assert.equal((await s.save({model:'ovni',ovniKit:{accessory:'twinFan'}})).statusCode,200);
  assert.equal((await s.journey()).credits,0);
});

test('old OVNI builds keep unpaid preview items only in the workshop, with no automatic debit',()=>{
  const saved=earnedPlanets(6);
  const pose={at:[900,201,300]},purchases={'disc:prism':210,'accessory:fan':180};
  const paid={disc:'prism',accessories:{slot1:{type:'fan',color:'#aabbcc'}},mountPoses:{slot1:pose}};
  const kit={disc:'prism',canopy:'triad',accessories:{slot1:{type:'fan',color:'#aabbcc'},slot2:{type:'orb'}},
    mountPoses:{slot1:pose,slot2:{tilt:15}}};
  saved.outfit={model:'ovni',ovniPaint:'azul',ovniKit:kit};
  saved.workshop={purchases};
  const before=structuredClone(saved);
  const view=publicJourney(saved,'student');
  assert.deepEqual(view.outfit,{model:'ovni',ovniPaint:'azul',ovniKit:paid});
  assert.deepEqual(view.workshop.ovniPreview,{ovniPaint:'azul',ovniKit:kit});
  assert.deepEqual(view.workshop.purchases,purchases);
  assert.deepEqual(shipOrder(view.outfit,view.workshop),{});
  assert.equal(view.credits,110);
  assert.deepEqual(publicJourney(saved,'admin').outfit,saved.outfit);
  assert.deepEqual(saved,before);
});

test('the Dragon bought in either ship works on both with independent colors and positions',async()=>{
  const classic={paint:'menta',engine:'central',wings:'delta',decals:[dragon]};
  const disc={model:'ovni',ovniPaint:'ouro',ovniKit:{decals:[{...dragon,part:'body',angle:57,color:'#2211dd'}]}};
  const purchase={'decals:dragon':250};
  for(const [first,second] of [[classic,disc],[disc,classic]]){
    const s=await workshopAccount('student',earnedPlanets(6));
    const buy=await s.save({...first,purchase,purchaseOnly:true});
    assert.equal(buy.statusCode,200);
    assert.equal(buy.body.credits,250);
    assert.deepEqual(shipOrder(second,buy.body.workshop),{});
    for(const draft of [first,second,first]){
      const result=await s.save(draft);
      assert.equal(result.statusCode,200);
      assert.equal(result.body.credits,250);
    }
    const loaded=await s.journey();
    assert.deepEqual(loaded.outfit.decals,classic.decals);
    assert.deepEqual(loaded.outfit.ovniKit.decals,disc.ovniKit.decals);
    assert.deepEqual(loaded.workshop.purchases,purchase);
  }
});

test('every compatible design has one purchase key, unrelated models stay separate',()=>{
  const {OVNI_OPTIONS,OVNI_SHARED,productKey,sharedProduct}=require('../dist/modelos.js');
  for(const {id,price} of DECAL_DESIGNS){
    assert.ok(sharedProduct('decals',id));
    const classic={decals:[{id}]},disc={model:'ovni',ovniKit:{decals:[{id}]}};
    const purchase={['decals:'+id]:price};
    for(const draft of [classic,disc]){
      assert.deepEqual(shipOrder(draft,{purchases:{}}),purchase);
      assert.deepEqual(shipOrder(draft,{purchases:purchase}),{});
    }
  }
  for(const [ovni,part] of Object.entries(OVNI_SHARED)){
    for(const {id} of SHIP_OPTIONS[part]){
      assert.ok(OVNI_OPTIONS[ovni].some(item=>item.id===id));
      assert.ok(sharedProduct(part,id)&&sharedProduct(ovni,id));
      const key=productKey(part,id);
      assert.equal(productKey(ovni,id),key);
      const shop={purchases:{[key]:SHIP_PRICES[part][id]}};
      assert.deepEqual(shipOrder({[part]:id},shop),{});
      assert.deepEqual(shipOrder({model:'ovni',ovniKit:{[ovni]:id}},shop),{});
    }
  }
  assert.equal(sharedProduct('canopy','crystal'),false);
  assert.equal(sharedProduct('disc','manta'),false);
  assert.deepEqual(shipOrder({model:'ovni',ovniKit:{disc:'manta'}},{purchases:{'nose:manta':180}}),{'disc:manta':300});
});

test('old color receipts no longer reduce credits, including before the final, with no double refund',async()=>{
  const initial=earnedPlanets(5);
  const purchases={'ovniPaint:azul':150,'glow:blue':150};
  initial.workshop={purchases};initial.credits=0;
  const s=await workshopAccount('student',initial);
  for(const state of await Promise.all([s.journey(),s.journey()]))assert.equal(state.credits,300);
  assert.equal(s.stored().credits,300);
  const classic={paint:'azul',wings:'delta',engine:'central',decals:[dragon]};
  const bought=await s.save({...classic,purchase:{'decals:dragon':250}});
  assert.equal(bought.statusCode,200);
  assert.equal((await s.journey()).credits,50);
  assert.equal(s.stored().credits,50);
  assert.deepEqual(s.stored().workshop.purchases,{...purchases,'decals:dragon':250});
  const previous=earnedPlanets(6);
  previous.workshop={purchases:{'ovniPaint:custom':350,'decals:dragon':96}};
  previous.credits=54;
  const other=await workshopAccount('student',previous);
  assert.equal((await other.journey()).credits,404);
  assert.equal(other.stored().credits,404);
});

test('a student with no credits can save any colors without purchasing anything',async()=>{
  const initial=earnedPlanets(6);
  const purchases={'accessory:twinFan':250,'disc:saturn':250};
  initial.workshop={purchases};
  const s=await workshopAccount('student',initial);
  assert.equal((await s.journey()).credits,0);
  const ovniKit={disc:'saturn',accessories:{slot2:{type:'twinFan',color:'#fe0211'}},
    markColor:'#aabbcc',bodyColor:'#123456',glassColor:'#123987',glowColor:'#ffcbda'};
  const outfit={model:'ovni',ovniPaint:'eclipse',ovniKit};
  const saved=await s.save({...outfit,purchase:{'ovniPaint:eclipse':250,'glow:custom':300}});
  assert.equal(saved.statusCode,200);
  assert.equal(saved.body.credits,0);
  const loaded=await s.journey();
  assert.deepEqual(loaded.outfit,outfit);
  assert.deepEqual(loaded.workshop.purchases,purchases);
  assert.equal(loaded.workshop.ovniPreview,undefined);
});

for(const [planetId,title] of [['e2-reta','Ao infinito e além'],['e2-formas','Meu projeto de papel'],['e2-medidas','Ao redor e dentro das figuras']])
test('Etapa 2 draws only the '+planetId+' bank and saves the first answer separately from stage one',async()=>{
  const s=setup(),body={planetId},url='/training';
  const other=planetId==='e2-reta'?'e2-formas':'e2-reta';
  const fixture=bank();
  const approved={...fixture,stage:2,planetId,title,questions:Array.from({length:300},(_,i)=>({
    ...fixture.questions[Math.floor(i/2)],id:planetId+'-q'+i,story:'Na trilha.',art:{type:'tempo',items:[['t',32,24,'?',18,'#14213f']]},
    choices:['yes','no','other','fourth'].map((id,n)=>({id,text:String(n+1)}))
  }))};
  const headers=async uid=>{const a=await s.login(uid);return {cookie:a.cookie,'x-math-csrf':a.csrf};};
  const a=await headers('alice'),b=await headers('bob');
  s.data.set('banks/soma',fixture);
  assert.equal((await s.request(url,body,a)).statusCode,403);
  const planets=Object.fromEntries(['soma','subtracao','multiplicacao','divisao','nucleo','final'].map(id=>[id,{completed:true}]));
  const record={planets,credits:90,rankingPoints:250};
  s.data.set('students/alice',structuredClone(record));
  assert.equal((await s.request(url,{planetId:'soma'},a)).statusCode,400);
  assert.equal((await s.request(url,{planetId:'e2-unknown'},a)).statusCode,400);
  assert.equal((await s.request(url,body,a)).statusCode,503);
  s.data.set('banks/'+planetId,{...approved,stage:1});
  assert.equal((await s.request(url,body,a)).statusCode,503);
  s.data.set('banks/'+planetId,{...approved,planetId:other});
  assert.equal((await s.request(url,body,a)).statusCode,503);
  s.data.set('banks/'+planetId,approved);
  const {statusCode,body:round}=await s.request(url,body,a);
  assert.equal(statusCode,200);assert.equal(round.stage,2);assert.equal(round.id,body.planetId);
  assert.equal(round.questions.length,15);
  assert.doesNotMatch(JSON.stringify(round),/answerId|correctChoiceId|explanation|grading/);
  for(const [i,q] of round.questions.entries()){
    assert.equal(q.position,i+1);assert.equal(q.difficulty,['easy','medium','hard'][Math.floor(i/5)]);
    assert.ok(q.id.startsWith(planetId+'-'));assert.equal(q.story,'Na trilha.');assert.ok(q.art.items.length);
  }
  const send=(h,choiceId='yes',extra={})=>s.request('/training-answer',{...body,roundId:round.roundId,questionId:round.questions[0].id,choiceId,...extra},h);
  assert.equal((await send(b)).statusCode,403);
  assert.equal((await send(a,'invalid')).statusCode,400);
  assert.equal((await send(a,'yes',{questionId:'soma-p1-v1'})).statusCode,409);
  assert.equal((await send(a,'yes',{questionId:round.questions[1].id})).statusCode,409);
  assert.equal((await send(a,'yes',{planetId:other})).statusCode,409);
  assert.equal((await send(a,'no')).body.correct,false);
  assert.equal((await send(a,'no')).body.correct,false);
  assert.equal((await send(a)).statusCode,409);
  const next=(await s.request(url,body,await headers('alice'))).body;
  assert.deepEqual(next.questions,round.questions);
  assert.equal(next.roundId,round.roundId);
  assert.deepEqual(next.responses,[{choiceId:'no',correct:false}]);
  assert.equal((await s.request(url,{...body,retry:true,previousRoundId:round.roundId},a)).statusCode,409);
  s.users.bob.role='admin';
  assert.equal((await send(b)).statusCode,409);
  assert.ok((await s.request(url,body,b)).body.questions.every(q=>q.correctChoiceId==='yes'));
  s.users.alice.role='teacher';
  assert.ok((await s.request(url,body,a)).body.questions.every(q=>q.correctChoiceId==='yes'));
  const saved=s.data.get('students/alice');
  assert.deepEqual(saved.planets,record.planets);
  assert.equal(saved.rankingPoints,record.rankingPoints);assert.equal(saved.credits,record.credits);
  assert.notEqual(saved.stageTwo[planetId].roundId,s.data.get('students/bob').stageTwo[planetId].roundId);
  assert.deepEqual(s.data.get('banks/soma'),bank());
});

// Mission numbers mirror the published chapters. The test banks contain no book content.
function trainingBank(planetId,missions){
  const fixture=bank();
  return {...fixture,stage:2,planetId,questions:Array.from({length:300},(_,i)=>{
    const q=fixture.questions[Math.floor(i/2)];
    return {...q,id:planetId+'-q'+i,mission:missions[q.position-1],skill:'skill-'+q.position,
      art:{type:'tempo',items:[['t',32,24,'?',18,'#14213f']]},
      choices:['yes','no','other','fourth'].map((id,n)=>({id,text:String(n+1)}))};
  })};
}
for(const [parent,missions,moons] of [
  ['e2-reta',  [1,1,1,2,3, 1,2,2,3,3, 1,2,2,3,3],[['e2-saltos',2],['e2-sequencia',3]]],
  ['e2-formas',[1,1,1,2,2, 1,1,2,2,2, 1,1,2,2,2],[['e2-solidos',1],['e2-planas',2]]],
  ['e2-medidas',[1,1,1,1,2, 1,1,1,2,2, 1,1,2,2,2],[['e2-comprimento',1],['e2-malha',2]]]
])
test(parent+' moons share the parent bank, respect missions and preserve each assigned draw',async()=>{
  const s=setup(),approved=trainingBank(parent,missions),byId=new Map(approved.questions.map(q=>[q.id,q]));
  const user=await s.login('alice'),headers={cookie:user.cookie,'x-math-csrf':user.csrf};
  const open=planetId=>s.request('/training',{planetId},headers);
  const first=moons[0][0];
  assert.equal((await open(first)).statusCode,403);
  const planets=Object.fromEntries(['soma','subtracao','multiplicacao','divisao','nucleo','final'].map(id=>[id,{completed:true}]));
  const record={planets,credits:85,rankingPoints:470};
  s.data.set('students/alice',structuredClone(record));
  s.data.set('banks/'+first,approved);
  assert.equal((await open(first)).statusCode,503);
  s.data.set('banks/'+parent,{...approved,planetId:'unrelated'});
  assert.equal((await open(first)).statusCode,503);
  s.data.set('banks/'+parent,{...approved,questions:approved.questions.map(q=>({...q,mission:0}))});
  assert.equal((await open(first)).statusCode,503);
  s.data.set('banks/'+parent,approved);
  const main=await open(parent);
  assert.equal(main.statusCode,200);
  const seen=new Set(main.body.questions.map(q=>q.id));
  for(const [id,mission] of moons){
    const {statusCode,body:round}=await open(id);
    assert.equal(statusCode,200);
    assert.equal(round.id,id);
    assert.equal(round.questions.length,7);
    assert.doesNotMatch(JSON.stringify(round),/answerId|correctChoiceId|explanation|grading|seen/);
    for(const [i,q] of round.questions.entries()){
      const original=byId.get(q.id);
      assert.equal(original.mission,mission);
      assert.equal(q.difficulty,i<3?'medium':'hard');
      assert.equal(q.position,i+1);
      assert.equal(seen.has(q.id),false);
      seen.add(q.id);
    }
    for(const group of [round.questions.slice(0,3),round.questions.slice(3)]){
      assert.ok(new Set(group.map(q=>byId.get(q.id).skill)).size>=2);
    }
    const answer={planetId:id,roundId:round.roundId,questionId:round.questions[0].id,choiceId:'yes'};
    const send=payload=>s.request('/training-answer',payload,headers);
    assert.equal((await send({...answer,planetId:parent})).statusCode,409);
    assert.equal((await send({...answer,questionId:main.body.questions[0].id})).statusCode,409);
    assert.equal((await send(answer)).body.correct,true);
    assert.equal((await send({...answer,choiceId:'no'})).statusCode,409);
    const resumed=(await open(id)).body;
    assert.equal(resumed.roundId,round.roundId);
    assert.equal(resumed.responses.length,1);
    assert.deepEqual(resumed.questions,round.questions);
  }
  const again=await open(parent);
  assert.equal(again.body.questions.length,15);
  assert.deepEqual(again.body.questions,main.body.questions);
  s.users.alice.role='teacher';
  assert.ok((await open(first)).body.questions.every(q=>q.correctChoiceId==='yes'));
  assert.deepEqual(s.data.get('students/alice').planets,record.planets);
  assert.deepEqual(s.data.get('banks/'+parent),approved);
});

test('A moon exhausts each level before reusing older questions, including after a planet visit',()=>{
  const {trainingRound}=require('../server/learning.cjs');
  const approved=trainingBank('e2-reta',[1,1,1,2,3, 1,2,2,3,3, 1,2,2,3,3]);
  const banks={'e2-reta':approved};
  let previous=trainingRound(banks,'e2-reta',[],()=>0);
  const seen=new Set(previous.questions.map(q=>q.id));
  const eligible=approved.questions.filter(q=>q.mission===2&&q.difficulty!=='easy');
  for(let visit=0;visit<17;visit++){
    const lesson=trainingRound(banks,'e2-saltos',previous.seen,()=>0);
    assert.equal(new Set(lesson.questions.map(q=>q.id)).size,7);
    for(const q of lesson.questions){
      assert.ok(!previous.questions.some(last=>last.id===q.id));
      if(seen.has(q.id)){
        assert.ok(eligible.filter(x=>x.difficulty===q.difficulty).every(x=>seen.has(x.id)));
      }
      seen.add(q.id);
    }
    previous=lesson;
  }
  assert.ok(eligible.every(q=>seen.has(q.id)));
});

async function secondSystem(){
  const s=setup();
  for(const [id,missions] of [
    ['e2-reta',[1,1,1,2,3, 1,2,2,3,3, 1,2,2,3,3]],
    ['e2-formas',[1,1,1,2,2, 1,1,2,2,2, 1,1,2,2,2]],
    ['e2-medidas',[1,1,1,1,2, 1,1,1,2,2, 1,1,2,2,2]]
  ])s.data.set('banks/'+id,trainingBank(id,missions));
  const planets=Object.fromEntries(['soma','subtracao','multiplicacao','divisao','nucleo','final'].map(id=>[id,{completed:true}]));
  // Retain a first-system reward and an existing purchase throughout these tests.
  planets.soma.attempts={paid:{number:1,result:{passed:true,correct:12,total:15}}};
  s.data.set('students/alice',{planets,workshop:{purchases:{'wings:paid':7}},rankingPoints:80,credits:33});
  let headers;
  async function login(){
    const u=await s.login('alice');
    headers={cookie:u.cookie,'x-math-csrf':u.csrf};
  }
  await login();
  const request=(url,body)=>s.request(url,body,headers);
  const open=async(id,previousRoundId)=>{
    const r=await request('/training',{planetId:id,...(previousRoundId?{retry:true,previousRoundId}:{})});
    assert.equal(r.statusCode,200,JSON.stringify(r.body.error));
    return r.body;
  };
  const reply=(r,i,right=true)=>request('/training-answer',{planetId:r.id,roundId:r.roundId,questionId:r.questions[i].id,
    choiceId:right?'yes':'no',activeMs:91,correct:true,points:9999,credits:9999});
  let videoTime=1000000;
  const watch=(r,part,extra={})=>{
    s.setTime(videoTime+=201000);
    return request('/lesson-video',{planetId:r.id,roundId:r.roundId,part,checkpoint:part,...extra});
  };
  const finish=async(r,n)=>{
    let last;
    for(let i=r.responses.length;i<r.questions.length;i++){
      last=await reply(r,i,i<n);
      assert.equal(last.statusCode,200);
      if(last.body.videoDue){
        assert.equal(last.body.result,null);
        last=await watch(r,last.body.videoDue);
        assert.equal(last.statusCode,200);
      }
      if(i+1<r.questions.length)assert.equal(last.body.result,null);
    }
    return last.body.result;
  };
  return {s,login,request,open,reply,watch,finish,record:()=>s.data.get('students/alice')};
}

test('Etapa 2 separates nonconsecutive mistakes by mission and keeps the video due on resume',async()=>{
  const {open,reply,request,login,watch}=await secondSystem();
  const a=await open('e2-reta');
  for(let i=0;i<6;i++){
    const {body}=await reply(a,i,![0,3,4].includes(i));
    assert.equal(body.videoDue,0);
  }
  assert.equal((await reply(a,6,false)).body.videoDue,2);
  assert.equal((await reply(a,6,false)).body.videoDue,2);
  assert.equal((await reply(a,7)).statusCode,409);
  await login();
  assert.equal((await open(a.id)).videoDue,2);
  const save=extra=>request('/lesson-video',{planetId:a.id,roundId:a.roundId,part:2,checkpoint:2,...extra});
  assert.equal((await save({skip:true})).statusCode,403);
  assert.equal((await save({})).statusCode,409);
  assert.equal((await save({part:1})).statusCode,409);
  assert.equal((await save({roundId:'old'})).statusCode,409);
  assert.equal((await save({checkpoint:0})).statusCode,409);
  assert.equal((await save({part:4})).statusCode,400);
  assert.deepEqual((await watch(a,2)).body.watched,[2]);
  assert.deepEqual((await save({})).body.watched,[2]);
  assert.equal((await reply(a,7,false)).body.videoDue,0);
  assert.equal((await reply(a,8,false)).body.videoDue,3);
  assert.deepEqual((await watch(a,3)).body.watched,[2,3]);
  assert.equal((await reply(a,9)).statusCode,200);
  assert.equal((await reply(a,10,false)).body.videoDue,1);
  assert.deepEqual((await watch(a,1)).body.watched,[2,3,1]);
  assert.deepEqual((await open('e2-saltos')).watched,[]);
});

test('Etapa 2 only exempts the watched subject and keeps staff skips separate',async()=>{
  const {s,open,reply,watch,login}=await secondSystem();
  const a=await open('e2-formas');
  assert.deepEqual((await watch(a,1,{checkpoint:0})).body.watched,[1]);
  for(let i=0;i<5;i++)assert.equal((await reply(a,i,false)).body.videoDue,i===4?2:0);
  s.users.alice.role='teacher';await login();
  const skipped=await watch(a,2,{skip:true});
  assert.equal(skipped.statusCode,200);
  assert.deepEqual(skipped.body.watched,[1]);
  assert.equal(skipped.body.videoDue,0);
  assert.equal((await reply(a,5)).statusCode,200);
});

test('all six moons enforce their own lesson and only pay after a last-question video',async()=>{
  const {open,reply,record,watch,login}=await secondSystem();
  for(const id of ['e2-saltos','e2-sequencia','e2-solidos','e2-planas','e2-comprimento','e2-malha']){
    const a=await open(id),credits=record().credits;
    for(let i=0;i<6;i++)assert.equal((await reply(a,i,i!==0)).body.videoDue,0);
    const last=await reply(a,6,false);
    assert.equal(last.body.videoDue,1);
    assert.equal(last.body.result,null);
    assert.equal(record().credits,credits);
    await login();
    assert.equal((await open(id)).videoDue,1);
    assert.equal((await watch(a,2)).statusCode,400);
    const res=await watch(a,1);
    assert.equal(res.body.videoDue,0);
    assert.deepEqual([res.body.result.correct,res.body.result.activeMs],[5,637]);
    assert.equal(res.body.credits,credits+25);
    assert.equal((await watch(a,1)).body.credits,credits+25);
    assert.equal((await open(id)).videoDue,0);
  }
});

test('the second final matches all seven chapters independently, including repeated mission numbers',async()=>{
  const {open,reply,watch}=await secondSystem();
  const a=await open('e2-final');
  for(let i=0;i<28;i++){
    const {body}=await reply(a,i,i%4===1);
    const part=1+Math.floor(i/4);
    assert.equal(body.videoDue,i%4===2?part:0);
    if(body.videoDue)assert.equal((await watch(a,part)).body.videoDue,0);
  }
  assert.deepEqual((await open(a.id)).watched,[1,2,3,4,5,6,7]);
});

test('paid planets resume across sessions, score once and keep the first-system wallet and purchases',async()=>{
  const {open,login,request,reply,finish,record}=await secondSystem();
  const [a,b]=await Promise.all([open('e2-reta'),open('e2-reta')]);
  assert.equal(a.roundId,b.roundId);
  await reply(a,0);await login();
  const resumed=await open(a.id);
  assert.equal(resumed.responses.length,1);
  assert.deepEqual(resumed.questions,a.questions);
  const result=await finish(resumed,15);
  assert.deepEqual([result.points,result.credits,result.activeMs],[150,60,1365]);
  const last=await Promise.all([reply(a,14),reply(b,14)]);
  assert.ok(last.every(r=>r.body.result.points===150&&r.body.credits===93));
  assert.equal((await reply(a,14,false)).statusCode,409);
  assert.equal((await request('/training',{planetId:a.id,retry:true,previousRoundId:a.roundId})).statusCode,409);
  assert.equal((await open(a.id)).result.points,150);
  const journey=(await request('/journey')).body;
  assert.equal(journey.stageTwo[a.id].result.points,150);
  assert.equal(journey.credits,93);
  assert.doesNotMatch(JSON.stringify(journey.stageTwo),/questions|answerId|explanation|choices|correctChoiceId/);
  assert.deepEqual([record().rankingPoints,record().credits],[230,93]);
  const passed=await finish(await open('e2-formas'),11);
  assert.deepEqual([passed.points,passed.credits],[73,36]);
  assert.deepEqual([record().rankingPoints,record().credits],[303,129]);
});

test('70% minimum, a retry after failure and a late duplicate cannot grant a first-try bonus',async()=>{
  const {open,request,reply,finish,record}=await secondSystem();
  const first=await open('e2-medidas');
  const failed=await finish(first,10);
  assert.deepEqual([failed.passed,failed.points,failed.credits],[false,0,0]);
  assert.deepEqual([record().rankingPoints,record().credits],[80,33]);
  const second=await open(first.id,first.roundId);
  assert.equal(second.number,2);
  assert.equal((await open(first.id,first.roundId)).roundId,second.roundId);
  assert.ok(second.questions.every((q,i)=>q.id!==first.questions[i].id));
  assert.equal((await reply(first,0)).statusCode,409);
  const result=await finish(second,15);
  assert.deepEqual([result.points,result.credits],[100,60]);
  assert.equal((await request('/reset-challenge',{planetId:first.id,attemptId:second.roundId})).statusCode,403);
  assert.deepEqual([record().rankingPoints,record().credits],[180,93]);
});

test('all six moons pay by correct answers, even below 70%, with one perfect bonus and no retry',async()=>{
  const {open,request,finish,record,login,s}=await secondSystem();
  const ids=['e2-saltos','e2-sequencia','e2-solidos','e2-planas','e2-comprimento','e2-malha'];
  const scores=[0,1,3,5,6,7];
  for(const [index,id] of ids.entries()){
    const a=await open(id),correct=scores[index],result=await finish(a,correct);
    assert.deepEqual([result.points,result.credits],correct===7?[105,52]:[correct*10,correct*5]);
    await login();
    assert.equal((await open(id)).roundId,a.roundId);
    assert.equal((await request('/training',{planetId:id,retry:true,previousRoundId:a.roundId})).statusCode,409);
  }
  assert.deepEqual([record().rankingPoints,record().credits],[335,160]);
  s.users.alice.role='admin';
  const moon=await open('e2-malha');
  const reset=await request('/reset-challenge',{planetId:moon.id,attemptId:moon.roundId});
  assert.equal(reset.statusCode,200);
  assert.ok(!reset.body.stageTwo[moon.id]);
  assert.equal(reset.body.stageTwo['e2-planas'].result.correct,5);
  assert.deepEqual([record().rankingPoints,record().credits],[230,108]);
  const replay=await open(moon.id);
  assert.notEqual(replay.roundId,moon.roundId);
  assert.ok(replay.questions.every(q=>!moon.questions.some(prev=>prev.id===q.id)));
});

test('the second final draws four distinct skills per mission, passes at 20/28 and doubles only the first perfect attempt',async()=>{
  const parts=[['e2-reta',1],['e2-reta',2],['e2-reta',3],['e2-formas',1],['e2-formas',2],['e2-medidas',1],['e2-medidas',2]];
  for(const [first,points,credits] of [[28,400,200],[27,193,96],[20,143,71],[19,0,0]]){
    const {open,finish,record,reply,login}=await secondSystem();
    const a=await open('e2-final');
    assert.equal(a.questions.length,28);
    assert.equal(new Set(a.questions.map(q=>q.id)).size,28);
    assert.deepEqual(['easy','medium','hard'].map(d=>a.questions.filter(q=>q.difficulty===d).length),[14,7,7]);
    assert.doesNotMatch(JSON.stringify(a),/answerId|correctChoiceId|explanation|grading/);
    const slots=new Set();
    for(const [i,q] of record().stageTwo[a.id].questions.entries()){
      const part=Math.floor(i/4),[source,mission]=parts[part];
      assert.ok(q.id.startsWith(source+'-'));
      assert.equal(q.mission,mission);
      slots.add(source+'/'+q.skill);
      assert.equal(a.questions[i].position,i+1);
      assert.equal(a.questions[i].part,part+1);
      assert.deepEqual(a.questions[i].art,q.art);
    }
    assert.equal(slots.size,28);
    for(let i=0;i<7;i++)assert.equal((await reply(a,i)).statusCode,200);
    await login();
    const resumed=await open(a.id);
    assert.equal(resumed.responses.length,7);
    assert.deepEqual(resumed.questions,a.questions);
    const result=await finish(resumed,first);
    assert.equal(result.required,20);
    assert.deepEqual([result.points,result.credits],[points,credits]);
    assert.deepEqual([record().rankingPoints,record().credits],[80+points,33+credits]);
    const review=await open(a.id);
    assert.deepEqual(review.result,result);
    if(!result.passed){
      const next=await open(a.id,a.roundId);
      const excluded=new Set(a.questions.map(q=>q.id));
      assert.equal(next.questions.length,28);
      assert.ok(next.questions.every(q=>!excluded.has(q.id)));
      const second=await finish(next,28);
      assert.deepEqual([second.points,second.credits],[200,100]);
    }
  }
});

test('old six-item finals stay intact for resume and review, then use the new format on an eligible retry',async()=>{
  for(const score of [4,5]){
    const {open,record,finish,s,login}=await secondSystem();
    const questions=['e2-reta','e2-formas','e2-medidas'].flatMap(id=>{
      const bank=s.data.get('banks/'+id);
      return [bank.questions[0],bank.questions[100]];
    });
    record().stageTwo={'e2-final':{roundId:'legacy',number:1,title:'Desafio final',questions,startedAt:1,
      responses:[{questionId:questions[0].id,choiceId:'yes',correct:true,activeMs:20}]}};
    record().stageTwoSeen=questions.map(q=>q.id);
    const resumed=await open('e2-final');
    assert.equal(resumed.roundId,'legacy');assert.equal(resumed.questions.length,6);
    const result=await finish(resumed,score);
    assert.equal(result.required,5);
    await login();
    assert.deepEqual((await open('e2-final')).result,result);
    if(score===4)assert.equal((await open('e2-final','legacy')).questions.length,28);
    else assert.deepEqual([result.points,result.credits],[167,83]);
  }
});

test('a missing, mixed or incomplete mission cannot start a partial final or change the wallet',async()=>{
  for(const mutate of [
    b=>{b.questions[0].mission=2;},
    b=>{for(const q of b.questions)if(q.mission===3)q.mission=2;},
    b=>{b.questions[1].skill='other';},
    b=>{b.published=false;}
  ]){
    const {s,request,record}=await secondSystem();
    mutate(s.data.get('banks/e2-reta'));
    const saved=structuredClone(record());
    assert.equal((await request('/training',{planetId:'e2-final'})).statusCode,503);
    assert.deepEqual(record(),saved);
  }
});

test('Etapa 3 requires completion of both systems, and isolates the first bank and rewards',async()=>{
  const s=setup(),planetId='e3-p1',user=await s.login('alice');
  const auth={cookie:user.cookie,'x-math-csrf':user.csrf};
  const open=(id=planetId,extra={})=>s.request('/training',{planetId:id,...extra},auth);
  const record=()=>s.data.get('students/alice');
  const approved={...trainingBank(planetId,Array(15).fill(1)),stage:3,title:'Adicionando muitas vezes'};
  const path='banks/'+planetId;
  s.data.set(path,approved);
  assert.equal((await open()).statusCode,403);
  const planets=Object.fromEntries(['soma','subtracao','multiplicacao','divisao','nucleo','final'].map(id=>[id,{completed:true}]));
  s.data.set('students/alice',{planets,stageTwo:{},stageTwoSeen:['e2-reta-q1']});
  for(const key of ['e2-reta','e2-formas','e2-medidas','e2-final']){
    assert.equal((await open()).statusCode,403);
    record().stageTwo[key]={questions:[],roundId:key,number:1,result:{passed:true,points:100,credits:50}};
  }
  const before=structuredClone(record().stageTwo);
  for(const id of ['e3-p5','e3-p1-l2','e3-p3-l3','e3-final-l1','e3-unknown']){
    assert.equal((await open(id)).statusCode,400);
    assert.equal((await s.request('/training-answer',{planetId:id},auth)).statusCode,400);
  }
  for(const bad of [null,{...approved,stage:2},{...approved,planetId:'e2-reta'},{...approved,published:false}]){
    s.data.set(path,bad);
    assert.equal((await open()).statusCode,503);
    assert.equal(record().stageThree,undefined);
  }
  s.data.set(path,approved);
  const [a,b]=await Promise.all([open(),open()]);
  assert.equal(a.statusCode,200);
  const round=a.body;
  assert.equal(round.roundId,b.body.roundId);
  assert.equal(round.stage,3);assert.equal(round.questions.length,15);
  assert.equal(round.stageTwo,undefined);
  assert.doesNotMatch(JSON.stringify(round),/answerId|correctChoiceId|explanation|grading/);
  for(const [index,q] of round.questions.entries()){
    assert.ok(q.id.startsWith('e3-p1-'));
    assert.equal(q.difficulty,['easy','medium','hard'][Math.floor(index/5)]);
    assert.equal(q.position,index+1);
  }
  const submit=(i,choiceId='yes')=>s.request('/training-answer',{planetId,questionId:round.questions[i].id,
    choiceId,roundId:round.roundId,activeMs:300},auth);
  assert.equal((await submit(1)).statusCode,409);
  assert.equal((await submit(0)).body.stageThree[planetId].answered,1);
  assert.equal((await submit(0,'no')).statusCode,409);
  const saved=(await open()).body;
  assert.deepEqual(saved.questions,round.questions);
  assert.equal(saved.responses.length,1);
  for(let i=1;i<15;i++)assert.equal((await submit(i)).statusCode,200);
  const final=(await submit(14)).body;
  assert.equal(final.result.required,11);
  assert.equal(final.result.points,150);assert.equal(final.result.credits,60);
  assert.equal(final.credits,260);assert.equal(record().rankingPoints,550);
  const journey=(await s.request('/journey',undefined,auth)).body;
  assert.equal(journey.stageThree[planetId].result.passed,true);
  assert.equal(journey.stageThree[planetId].total,15);
  assert.equal((await open()).body.roundId,round.roundId);
  assert.equal((await open(planetId,{retry:true,previousRoundId:round.roundId})).statusCode,409);
  assert.deepEqual(record().stageTwo,before);assert.deepEqual(record().stageTwoSeen,['e2-reta-q1']);
  assert.deepEqual(record().planets,planets);
  assert.equal(record().stageThreeSeen.length,15);
  const reset=()=>s.request('/reset-challenge',{planetId,attemptId:round.roundId},auth);
  assert.equal((await reset()).statusCode,403);
  s.users.alice.role='admin';
  assert.equal((await reset()).statusCode,200);
  assert.equal(record().stageThree[planetId],undefined);
  assert.equal(record().rankingPoints,400);assert.equal(record().credits,200);
  assert.deepEqual(record().stageTwo,before);
});

test('Etapa 3 keeps retries, history and bonus separate from the second stage',async()=>{
  const s=setup(),planetId='e3-p1';
  s.users.bob.role='admin';
  const user=await s.login('bob'),headers={cookie:user.cookie,'x-math-csrf':user.csrf};
  s.data.set('banks/'+planetId,{...trainingBank(planetId,Array(15).fill(1)),stage:3,title:'Adicionando muitas vezes'});
  const open=extra=>s.request('/training',{planetId,...extra},headers);
  const first=(await open()).body;
  assert.ok(first.questions.every(q=>q.correctChoiceId==='yes'));
  async function finish(round,right){
    let reply;
    for(const [i,q] of round.questions.entries()){
      reply=await s.request('/training-answer',{planetId,roundId:round.roundId,questionId:q.id,choiceId:i<right?'yes':'no'},headers);
      assert.equal(reply.statusCode,200);
    }
    return reply.body.result;
  }
  const failed=await finish(first,10);
  assert.equal(failed.passed,false);assert.equal(failed.points+failed.credits,0);
  const second=(await open({retry:true,previousRoundId:first.roundId})).body;
  assert.equal(second.number,2);
  assert.ok(second.questions.every((q,i)=>q.id!==first.questions[i].id));
  const passed=await finish(second,15);
  assert.equal(passed.passed,true);assert.equal(passed.points,100);
  assert.equal(s.data.get('students/bob').stageTwo,undefined);
  assert.equal(s.data.get('students/bob').stageThreeSeen.length,30);
});

async function thirdSystem(){
  const session=await secondSystem(),{s,record}=session;
  record().stageTwo=Object.fromEntries(['e2-reta','e2-formas','e2-medidas','e2-final'].map(id=>
    [id,{number:1,roundId:id,questions:[],result:{passed:true,points:100,credits:50}}]));
  const distribution=[
    [1,1,1,1,1, 1,1,1,2,2, 2,2,2,2,2],
    [1,1,1,1,2, 2,1,1,2,2, 1,2,2,1,2],
    [1,1,1,2,2, 1,1,1,2,2, 1,1,2,2,2],
    [1,1,1,2,2, 1,1,1,2,2, 1,1,2,2,2]
  ];
  for(const [index,missions] of distribution.entries()){
    const id='e3-p'+(index+1);
    s.data.set('banks/'+id,{...trainingBank(id,missions),stage:3,title:id});
  }
  return session;
}

test('All new activities enforce stage access, serve their own planet and retain previous progress',async()=>{
  const {open,finish,request,record,login}=await thirdSystem();
  const previous=record().stageTwo,final=previous['e2-final'];
  delete previous['e2-final'];
  for(const id of ['e3-p2','e3-p3','e3-p4','e3-p1-l1','e3-p2-l1','e3-p3-l1','e3-p3-l2','e3-p4-l1','e3-final']){
    assert.equal((await request('/training',{planetId:id})).statusCode,403);
    assert.equal((await request('/training-answer',{planetId:id})).statusCode,403);
  }
  previous['e2-final']=final;
  const before=structuredClone(previous);
  for(const id of ['e3-p1','e3-p2','e3-p3','e3-p4']){
    const a=await open(id);
    assert.equal(a.questions.length,15);
    assert.ok(a.questions.every(q=>q.id.startsWith(id+'-')));
    assert.equal(a.stage,3);
    assert.doesNotMatch(JSON.stringify(a),/answerId|correctChoiceId|explanation/);
    const result=await finish(a,11);
    assert.deepEqual([result.required,result.passed,result.points,result.credits],[11,true,73,36]);
    await login();
    assert.equal((await open(id)).roundId,a.roundId);
  }
  assert.equal(record().stageThreeSeen.length,60);
  assert.deepEqual(record().stageTwo,before);
  assert.equal(Object.keys((await request('/journey')).body.stageThree).length,4);
});

test('Five optional moons select three medium and four hard questions, with one independent reward per moon',async()=>{
  const {open,reply,finish,request,record,login}=await thirdSystem();
  const planets={};
  for(const [p,l,mission] of [[1,1,2],[2,1,2],[3,1,1],[3,2,2],[4,1,2]]){
    const parent='e3-p'+p,id=parent+'-l'+l;
    planets[parent]??=await open(parent);
    const a=await open(id),prior=new Set(planets[parent].questions.map(q=>q.id));
    assert.deepEqual(a.questions.map(q=>q.difficulty),['medium','medium','medium','hard','hard','hard','hard']);
    assert.equal(new Set(a.questions.map(q=>q.id)).size,7);
    assert.ok(record().stageThree[id].questions.every(q=>q.id.startsWith(parent+'-')&&q.mission===mission&&!prior.has(q.id)));
    assert.equal((await reply(a,0)).statusCode,200);
    await login();
    const resumed=await open(id);
    assert.equal(resumed.responses.length,1);
    assert.deepEqual(resumed.questions,a.questions);
    const result=await finish(resumed,l===2?2:7);
    assert.deepEqual([result.passed,result.points,result.credits],l===2?[true,20,10]:[true,105,52]);
    assert.equal((await request('/training',{planetId:id,retry:true,previousRoundId:a.roundId})).statusCode,409);
    assert.equal((await open(parent)).responses.length,0);
  }
  assert.deepEqual([record().rankingPoints,record().credits],[920,451]);
});

test('The third final covers eight missions, passes at 23/32 and doubles the first perfect score only once',async()=>{
  for(const [score,points,credits] of [[22,0,0],[23,144,71],[32,400,200]]){
    const {open,reply,finish,request,login,record}=await thirdSystem();
    const a=await open('e3-final');
    assert.equal(a.questions.length,32);
    assert.doesNotMatch(JSON.stringify(a),/answerId|correctChoiceId|explanation/);
    assert.deepEqual(['easy','medium','hard'].map(d=>a.questions.filter(q=>q.difficulty===d).length),[16,8,8]);
    const skills=new Set();
    for(const [i,q] of record().stageThree[a.id].questions.entries()){
      const source='e3-p'+(1+Math.floor(i/8));
      assert.ok(q.id.startsWith(source+'-'));
      assert.equal(q.mission,1+Math.floor(i/4)%2);
      assert.equal(a.questions[i].part,1+Math.floor(i/4));
      skills.add(source+'/'+q.skill);
    }
    assert.equal(skills.size,32);
    await reply(a,0);await login();
    const resumed=await open(a.id);
    assert.deepEqual(resumed.questions,a.questions);
    assert.equal(resumed.responses.length,1);
    const result=await finish(resumed,score);
    assert.deepEqual([result.required,result.passed,result.points,result.credits],[23,score>=23,points,credits]);
    await reply(a,31,score===32);
    assert.deepEqual([record().rankingPoints,record().credits],[480+points,233+credits]);
    if(score===22){
      const retry=await open(a.id,a.roundId);
      assert.equal(retry.number,2);
      assert.ok(retry.questions.every(q=>!a.questions.some(old=>old.id===q.id)));
      const perfect=await finish(retry,32);
      assert.deepEqual([perfect.points,perfect.credits],[200,100]);
    }else{
      assert.equal((await request('/training',{planetId:a.id,retry:true,previousRoundId:a.roundId})).statusCode,409);
    }
  }
});

test('The third final rejects missing or mismatched banks without replacing an assigned attempt',async()=>{
  const {open,s,request,record}=await thirdSystem();
  const planet=await open('e3-p1'),bank=s.data.get('banks/e3-p4');
  for(const bad of [null,{...bank,stage:2},{...bank,published:false},{...bank,planetId:'e3-p2'}]){
    s.data.set('banks/e3-p4',bad);
    assert.equal((await request('/training',{planetId:'e3-final'})).statusCode,503);
    assert.equal(record().stageThree['e3-final'],undefined);
    assert.equal((await open('e3-p1')).roundId,planet.roundId);
  }
});
