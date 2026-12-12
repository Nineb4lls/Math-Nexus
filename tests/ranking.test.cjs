const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {totalPoints,standings,classScope,streamRanking}=require('../server/ranking.cjs');
const attempt=(correct,number,wrong=0)=>({number,result:{correct,passed:correct>=11},practiceResponses:Array.from({length:wrong},()=>({correct:false}))});
const planet=(...attempts)=>({attempts});
test('only first approval per planet scores, bonus only first try',()=>{
  const planets={a:planet(attempt(9,1),attempt(15,2),attempt(15,3)),b:planet(attempt(15,1)),c:planet(attempt(12,1,1)),d:planet(attempt(10,1))};
  assert.equal(totalPoints({planets}),328);
  assert.equal(totalPoints({planets:{a:planet({...attempt(15,1),pendingPractice:true})}}),0);
});
test('shared positions and positive podium only',()=>{
  const members=['C','B','A','D'].map(name=>({uid:name,name}));
  assert.deepEqual(standings(members,new Map([['C',80],['B',100],['A',100],['D',0]]),'B').map(r=>[r.name,r.position,r.mine]),
    [['A',1,false],['B',1,true],['C',3,false],['D',null,false]]);
});
test('teacher filters use assigned eligible classes only', async()=>{
  const db={'usuarios/t':{classId:'a',classIds:['c']},classes:{a:{grade:'3º Ano',name:'3º Ano A'},b:{grade:'4',name:'B'},c:{grade:'5',name:'C'},x:{grade:'2',name:'X'}},'authorized_users/t':{classIds:{b:true,x:true}}};
  const svc={directory:async key=>db[key]};
  const teacher={role:'teacher',uid:'t',classId:'a'};
  assert.deepEqual((await classScope(svc,teacher)).map(c=>c.name),['3º ano A','4º ano B']);
  await assert.rejects(streamRanking(svc,teacher,'c',{}),e=>e.status===403);
  await assert.rejects(streamRanking(svc,{role:'student',classId:'a'},'b',{}),e=>e.status===403);
  assert.equal((await classScope(svc,{role:'admin'})).length,3);
});
test('live connection updates podium and unsubscribes when closed',async()=>{
  const watchers=new Map(), messages=[];
  const services={directory:async()=>({classId:'one'}),roster:async()=>({a:{role:'student',classId:'one',name:'Ana'},b:{role:'student',classId:'one',name:'Bia'}}),get:async()=>0,
    watch(path,cb){watchers.set(path,cb);cb(0);return ()=>watchers.delete(path)}};
  const res=Object.assign(new EventEmitter(),{setHeader(){},flushHeaders(){},write(s){messages.push(JSON.parse(s))},end(){}});
  const stream=streamRanking(services,{uid:'a',classId:'one',role:'student'},null,res);
  await new Promise(r=>setTimeout(r,10));
  watchers.get('students/b/rankingPoints')(150);
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(messages.at(-1).rows[0],{name:'Bia',mine:false,points:150,position:1});
  res.emit('close');await stream;assert.equal(watchers.size,0);
});
