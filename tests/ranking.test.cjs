const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {totalPoints,syncRewards,standings,classScope,streamRanking}=require('../server/ranking.cjs');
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
  assert.ok(!watchers.has('students/b/credits'));
  watchers.get('students/a/credits')(36);
  watchers.get('students/b/rankingPoints')(150);
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(messages.at(-1).rows[0],{name:'Bia',mine:false,points:150,position:1});
  assert.equal(messages.at(-1).rows[1].credits,36);
  watchers.get('students/a/credits')(96);
  await new Promise(r=>setImmediate(r));
  assert.equal(messages.at(-1).rows[1].credits,96);
  res.emit('close');await stream;assert.equal(watchers.size,0);
});

test('credits use the exact fraction, floor once, and cap perfect challenges at 60',()=>{
  const {lessonRewards}=require('../dist/progresso.js');
  assert.equal(lessonRewards({correct:7,total:10,passed:true}).credits,35);
  assert.equal(lessonRewards({correct:7,total:10,passed:false}).credits,0);
  for(const [correct,credits] of [[10,0],[11,36],[12,40],[13,43],[14,46],[15,60]]){
    const result=lessonRewards({correct,total:15,passed:correct>=11});
    assert.equal(result.credits,credits);
  }
  assert.deepEqual(lessonRewards({correct:15,passed:true},2),{points:100,credits:60});
  assert.deepEqual(lessonRewards({correct:13,passed:true},1,1),{points:85,credits:43});
});
test('old results count once per planet and pending practice does not pay',()=>{
  const planets={a:planet(attempt(9,1),attempt(11,2),attempt(15,3)),b:planet(attempt(15,1)),
    c:planet({...attempt(14,1),pendingPractice:true}),d:planet(attempt(10,1))};
  const updated=syncRewards({planets,rankingPoints:223});
  assert.equal(updated.credits,96);
  assert.equal(updated.rankingPoints,223);
  assert.deepEqual(syncRewards(updated),updated);
});

test('first connection restores the student balance for approvals earned before credits',async()=>{
  const record={rankingPoints:80,planets:{soma:planet(attempt(12,1))}};
  const services={directory:async()=>({classId:'c'}),roster:async()=>({s:{role:'student',classId:'c',name:'Ana'}}),
    get:async path=>record[path.split('/').pop()]??null,
    transaction:async(path,update)=>{assert.equal(path,'students/s');Object.assign(record,update(record));},
    watch(path,cb){cb(record[path.split('/').pop()]);return ()=>{};}};
  const messages=[];
  const res=Object.assign(new EventEmitter(),{setHeader(){},flushHeaders(){},write(s){
    const data=JSON.parse(s);if(data.rows){messages.push(data.rows);this.emit('close');}
  },end(){}});
  await streamRanking(services,{uid:'s',role:'student',classId:'c'},null,res);
  assert.equal(record.credits,40);
  assert.equal(messages[0][0].credits,40);
});

const {studentRanking}=require('../server/ranking.cjs');
function school(){
  const classes={a:{grade:'3º ano',name:'3º Ano C'},b:{grade:'3',name:'B'},c:{grade:'4º ano',name:'A'},d:{grade:'5',name:'C'},excluded:{grade:'6',name:'A'}};
  const scores={mine:90,friend:90,b:105,c:140,d:130,teacher:999,excluded:400};
  const viewer={uid:'mine',role:'student',classId:'a'};
  const people={};
  for(const uid of Object.keys(scores)){
    const classId=['mine','friend','teacher'].includes(uid)?'a':uid;
    people[uid]={role:uid==='teacher'?'teacher':'student',classId,name:uid+' Santos Silva'};
  }
  const services={directory:async p=>p==='classes'?classes:people.mine,roster:async()=>people,
    get:async path=>{assert.match(path,/^students\/[a-z]+\/rankingPoints$/);return scores[path.split('/')[1]];}};
  return {services,viewer,people,scores};
}
test('ranking geral usa matrícula, agrega turmas e anos, preserva empates e abrevia os colegas',async()=>{
  const {services,viewer}=school();
  for(const [scope,label,count,position] of [['class','3º ano C',2,1],['grade','3º ano',3,2],['school','Escola',5,4]]){
    const result=await studentRanking(services,viewer,scope);
    assert.equal(result.label,label);assert.equal(result.count,count);
    assert.equal(result.rows.find(r=>r.mine).position,position);
    assert.equal(result.rows.find(r=>!r.mine).name.endsWith(' S. S.'),true);
    assert.ok(result.rows.every(r=>!r.uid&&!r.credits&&!r.classId));
  }
});
test('ranking geral limita a lista ao pódio e vizinhos, sem classificar quem não pontuou',async()=>{
  const {services,viewer,people,scores}=school();
  for(const id of ['e','f','g','h','i','j']){
    people[id]={role:'student',name:id,classId:'b'};scores[id]=101;
  }
  const board=await studentRanking(services,viewer,'school');
  assert.equal(board.rows.length,5);
  assert.equal(board.rows.at(-1).mine,true);
  assert.equal(board.rows[3].gap,true);
  scores.mine=0;
  const empty=await studentRanking(services,viewer,'school');
  assert.equal(empty.rows.length,4);assert.equal(empty.rows.at(-1).position,null);
});
test('ranking geral rejeita acesso de equipe, grupo inválido e matrícula divergente',async()=>{
  const {services,viewer}=school();
  for(const role of ['teacher','admin'])await assert.rejects(studentRanking(services,{...viewer,role},'school'),e=>e.status===403);
  await assert.rejects(studentRanking(services,viewer,'other'),e=>e.status===400);
  await assert.rejects(studentRanking(services,{...viewer,classId:'b'},'school'),e=>e.status===403);
});

test('a última escolha do estudante prevalece quando a conexão demora',async()=>{
  const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
  const elem=()=>({dataset:{},classList:{toggle(){}},children:[],append(v){this.children.push(v)},
    insertCell(){const cell=elem();this.append(cell);return cell;},replaceChildren(...a){this.children=a;},
    setAttribute(k,v){this[k]=v;},addEventListener(k,cb){this[k]=cb;}});
  const ctx=vm.createContext({document:{createElement:elem}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/ranking.js'),'utf8'),ctx);
  const buttons=['class','grade','school','progress'].map(scope=>({...elem(),dataset:{scope}}));
  const status=elem(),retry=elem(),table=elem(),body=elem(),pending={};
  table.querySelector=()=>body;
  const journey=elem(),title=elem(),scroll=elem();
  const section={open:true,querySelectorAll:()=>buttons,querySelector:s=>({'h2':title,'[data-journey]':journey,'.stats-scroll':scroll,'.board-info':status,'.board-retry':retry,table})[s],
    closest:()=>section,getBoundingClientRect:()=>({bottom:300})};
  const client={request:path=>new Promise((resolve,reject)=>{pending[path.split('=')[1]]={resolve,reject};})};
  ctx.mountGeneralBoard(client,section,new Intl.NumberFormat('pt-BR'));
  const schoolClick=buttons[2].click(),gradeClick=buttons[1].click();
  pending.grade.resolve({scope:'grade',label:'3º ano',count:1,rows:[{name:'Edu',room:'3º ano C',position:1,points:100,mine:true}]});
  await gradeClick;
  pending.school.resolve({scope:'school',count:0,rows:[]});await schoolClick;
  assert.match(status.textContent,/3º ano/);assert.equal(body.children.length,1);
  assert.deepEqual(buttons.map(b=>b['aria-pressed']),['false','true','false','false']);
  await buttons[3].click();assert.equal(journey.hidden,false);assert.equal(table.hidden,true);assert.equal(pending.progress,undefined);
  const classClick=buttons[0].click();pending.class.reject(Error());await classClick;
  assert.equal(table.hidden,true);assert.equal(retry.hidden,false);
  const retryClick=retry.click();pending.class.resolve({scope:'class',label:'3º ano C',count:0,rows:[]});await retryClick;
  assert.match(status.textContent,/3º ano C/);assert.equal(retry.hidden,true);
});

test('final rewards scale once, double only on the first perfect run and leave regular planets unchanged',()=>{
  const {publicJourney}=require('../server/learning.cjs');
  for(const [correct,total,number,points,credits] of [
    [22,32,1,0,0],[23,32,1,144,71],[24,32,1,150,75],[31,32,1,194,96],
    [32,32,1,400,200],[32,32,2,200,100],[24,24,1,400,200],[18,24,2,150,75]
  ]){
    const current={id:'run',number,questions:[],responses:[],result:{correct,total,passed:correct>=Math.ceil(total*.7)}};
    const final={currentId:'run',attempts:{run:current}};
    const saved=syncRewards({planets:{final}});
    assert.equal(saved.rankingPoints,points);
    assert.equal(saved.credits,credits);
    assert.deepEqual(syncRewards(saved),saved);
    const result=publicJourney(saved).planets.final.attempt.result;
    assert.equal(result.points,points);
    assert.equal(result.credits,credits);
    const mixed=syncRewards({planets:{final,soma:planet(attempt(15,1))}});
    assert.equal(mixed.rankingPoints,points+150);
    assert.equal(mixed.credits,credits+60);
  }
});
