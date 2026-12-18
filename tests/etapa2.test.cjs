'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');

function system(dom={}){
  const ctx=vm.createContext({...dom,PLANET_ONE_QUESTIONS:[{choices:[1],correct:0}],IDENTITY3:[1,0,0,0,1,0,0,0,1],PLANET_ONE_VERSION:'test',TAU:2*Math.PI,
    limit:(x,a,b)=>Math.min(b,Math.max(a,x)),mix:(a,b,t)=>a+(b-a)*t});
  for(const filename of ['planetas','sistema','galaxia','etapa2']){
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',filename+'.js'),'utf8'),ctx,{filename});
  }
  return vm.runInContext(`({
    first:WORLDS,second:SECOND_SYSTEM_WORLDS,selectSolarSystem,galaxyStageStates,TransferRoute,
    StagePractice,practiceRound,clearPassage,SolarChart,snapshot:()=>({bodies:DESTINATIONS,orbits:ORBITS,dock:WORKSHOP_INDEX,sun:SOL})
  })`,ctx);
}

test('Etapa 2 has three chapters, six independent moons, one final and a separate workshop',()=>{
  const {first,second,selectSolarSystem,snapshot}=system();
  assert.deepEqual(Array.from(second,w=>w.moons.length),[2,2,2,0]);
  assert.equal(second.at(-1).final,true);
  const ids=second.flatMap(w=>[w.id,...w.moons.map(m=>m.id)]);
  assert.equal(new Set(ids).size,10);
  for(const w of second){
    assert.equal(first[w.textureIndex].id,w.surface);
    assert.ok(!first.some(p=>p.id===w.id));
    let edge=w.radius;
    for(const m of w.moons){
      assert.ok(m.orbit-m.radius>edge);
      edge=m.orbit+m.radius;
    }
  }
  const before=snapshot();
  for(let i=0;i<3;i++){
    assert.equal(selectSolarSystem(second),true);
    assert.equal(selectSolarSystem(second),false);
    const {dock,bodies,orbits,sun}=snapshot();
    assert.equal(dock,4);assert.equal(bodies.length,5);assert.equal(bodies[dock].id,'oficina');
    assert.equal(orbits.flatMap(o=>o.moons).length,6);assert.equal(sun.blue,true);
    selectSolarSystem(first);
    assert.equal(snapshot().dock,6);assert.equal(snapshot().bodies[5].id,'final');
    assert.deepEqual(snapshot().bodies,before.bodies);
    assert.deepEqual(snapshot().orbits,before.orbits);
    assert.ok(!snapshot().sun.blue);
  }
});

test('Only completing stage one or admin access permits entry. Training cannot unlock stage three',()=>{
  const {first,second,galaxyStageStates}=system();
  const stages=[{worlds:first},{worlds:second,training:true},{worlds:[]}];
  const progress=first.map(w=>w.perguntas.length);
  const read=s=>s===stages[0]?progress:[3,3,3,6];
  let states=galaxyStageStates(stages,read);
  assert.equal(states[1].unlocked,true);assert.equal(states[1].done,false);
  assert.equal(states[2].unlocked,false);
  progress[5]--;
  states=galaxyStageStates(stages,read);
  assert.equal(states[1].unlocked,false);
  assert.equal(galaxyStageStates(stages,read,true)[1].unlocked,true);
});

test('Flights to all four planets and the workshop avoid the star, planets and moving moons',()=>{
  const {second,selectSolarSystem,snapshot,TransferRoute,clearPassage}=system();
  selectSolarSystem(second);
  const n=snapshot().bodies.length;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    if(i===j)continue;
    const t=13*i+25*j;
    const route=new TransferRoute(i,j,t,t+6.72);
    assert.ok(route.length>0);
    for(let k=1;k<route.points.length;k++){
      assert.ok(clearPassage(route.points[k-1],route.points[k],route.disks));
    }
  }
});

test('Ten playable visits have four distinct answers per item. The final draws two topics from each chapter',()=>{
  const {second,practiceRound}=system();
  let seed=924;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<100;i++){
    for(const site of second.flatMap(w=>[w,...w.moons])){
      const round=practiceRound(site,second,rand);
      assert.ok(round.length);
      for(const q of round){
        assert.ok(q.alt&&q.art&&q.prompt);
        assert.equal(new Set(q.choices.map(String)).size,4,q.kind);
        assert.equal(q.choices.filter(choice=>choice===q.answer).length,1);
        assert.ok(!/NaN|undefined/.test(q.art));
      }
      if(site.final){
        assert.equal(new Set(round.map(q=>q.kind)).size,6);
        for(const chapter of second.slice(0,3))assert.equal(round.filter(q=>chapter.activities.includes(q.kind)).length,2);
      }
    }
  }
});

test('The portrait layout fits the second system on a phone without rotating the first system',()=>{
  const {first,second,selectSolarSystem,SolarChart}=system();
  selectSolarSystem(second);
  assert.equal(new SolarChart(1366,768).mapRoll,0);
  for(const [w,h] of [[320,568],[390,800],[768,1024]]){
    const chart=new SolarChart(w,h),cam=chart.overview;
    assert.equal(chart.mapRoll,Math.PI/2);
    for(const q of chart.unitRing){
      const p=chart.world({x:q.x*chart.layout.extent,y:q.y*chart.layout.extent});
      const k=cam.f/(p.z-cam.z),x=w/2+(p.x-cam.x)*k,y=h/2+(p.y-cam.y)*k;
      assert.ok(x>=chart.gutter-.001&&x<=w-chart.gutter+.001);
      assert.ok(y>=chart.top-.001&&y<=chart.bottom+.001);
    }
  }
  selectSolarSystem(first);
  assert.equal(new SolarChart(390,800).mapRoll,0);
});

function practiceScene(){
  const element=()=>({
    dataset:{},children:[],
    addEventListener(type,listener){this[type]=listener;},
    setAttribute(){},removeAttribute(){},append(node){this.children.push(node);}
  });
  const nodes={},byId=id=>nodes[id]??=element();
  const {second,StagePractice}=system({document:{createElement:element},byId});
  const visits=[],training=new StagePractice(second,t=>visits.push(t.id));
  return {second,training,visits,byId,element};
}

test('Only the six moon targets are added to the scene. There is no second activity menu',()=>{
  const {second,visits,byId}=practiceScene();
  const html=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');
  assert.doesNotMatch(html,/id="treinos?"/);
  assert.match(html,/id="quiz"/);
  assert.ok(second.every(w=>!w.prefixo.includes('Capítulo')));
  for(const button of byId('universo').children){
    assert.equal(button.className,'moon-extra');
    button.click();
  }
  assert.deepEqual(visits,Array.from(second.flatMap(w=>w.moons),m=>m.id));
});

test('Stage two uses the same map and home states, separately for each planet and optional moon',()=>{
  const {second,training,byId,element}=practiceScene();
  const game=fs.readFileSync(path.join(__dirname,'../dist/jogo.js'),'utf8');
  const hitButtons=[...second.map(element),element()];
  hitButtons.forEach(b=>{b.querySelector=()=>b.badge??=element();});
  const scene={current:3};
  const ui=vm.runInNewContext(
    game.slice(game.indexOf('const lessonStates='),game.indexOf('function home(i,'))+
    game.slice(game.indexOf('function refreshMapLabels('),game.indexOf('function launch('))+
    '({updatePlanetStatus,refreshMapLabels})',{
      scene,hitButtons,byId,training,adminAccess:false,lastAccessible:()=>3,WORKSHOP_INDEX:4,
      DESTINATIONS:[...second,{nome:'Oficina'}],ORBITS:[...second,{moons:[]}]
    });
  const check=label=>{
    ui.updatePlanetStatus(0);ui.refreshMapLabels();
    assert.equal(byId('lesson-status-text').textContent,label);
    assert.equal(byId('reset-challenge').hidden,true);
    assert.deepEqual(hitButtons.map(b=>b.badge.textContent),[label,'Pendente','Pendente','Você está aqui','']);
  };
  function answer(round,step=0){
    const [,choices,key]=round.perguntas[step];
    assert.equal(training.submit(round,step,choices.indexOf(key)).correct,true);
  }
  const planet=second[0],moon=planet.moons[0];
  answer(training.createRound(moon));check('Pendente');
  assert.equal(training.status(moon.id),'complete');
  const round=training.createRound(planet);
  answer(round);check('Incompleto');
  for(let i=1;i<planet.activities.length;i++)answer(round,i);
  check('Completo');
  assert.equal(training.status(planet.moons[1].id),'pending');
  assert.deepEqual(Array.from(training.resetOptions(0),item=>item.planetId),[planet.id,moon.id]);
  assert.equal(training.resetOptions(1).length,0);
  answer(training.createRound(planet));check('Completo');
  training.results.delete(planet.id);check('Pendente');
  assert.equal(training.status(moon.id),'complete');
});

test('All six connected moons use seven questions and retain their own title and result',()=>{
  const {second,training}=practiceScene();
  for(const world of second){
    assert.equal(training.usesBank(world.id),true);
    for(const moon of world.moons){
      assert.equal(training.usesBank(moon.id),true);
      const questions=Array.from({length:7},(_,index)=>({
        id:world.id+'-q'+index,prompt:'Qual é a resposta?',art:{alt:'Desenho'},
        choices:[1,2,3,4].map(n=>({id:'c'+n,text:String(n)}))
      }));
      const lesson={stage:2,id:moon.id,roundId:'visit',questions};
      assert.throws(()=>training.createBankRound(moon,{...lesson,id:world.id}));
      assert.throws(()=>training.createBankRound(moon,{...lesson,questions:questions.slice(1)}));
      assert.throws(()=>training.createBankRound(world,{...lesson,id:world.id}));
      const round=training.createBankRound(moon,lesson);
      assert.equal(round.id,moon.id);
      assert.equal(round.nome,moon.label);
      assert.equal(round.content.title,moon.label);
      assert.equal(round.perguntas.length,7);
      questions.forEach((q,i)=>training.record(round,i,{choiceIndex:0,correct:true}));
      assert.equal(training.results.get(moon.id).total,7);
      assert.equal(training.status(world.id),'pending');
    }
  }
  assert.equal(training.results.size,6);
  assert.equal(training.usesBank('e2-unknown'),false);
});

test('the connected map restores individual results, legacy final scores and admin reset IDs',()=>{
  const {training,second}=practiceScene();
  const [planet,moon]=[second[0],second[0].moons[0]];
  training.connected=true;
  training.restore({
    [planet.id]:{roundId:'a',answered:15,total:15,number:1,result:{passed:false,correct:10,total:15}},
    [moon.id]:{roundId:'b',answered:7,total:7,number:1,result:{passed:true,correct:4,total:7}},
    [second[1].id]:{roundId:'c',answered:4,total:15,number:1},
    'e2-final':{roundId:'d',answered:6,total:6,number:1,result:{passed:true,correct:6,total:6}}
  });
  assert.deepEqual(Array.from(training.resetOptions(0),x=>x.attemptId),['a','b']);
  assert.equal(training.status(planet.id),'incomplete');
  assert.equal(training.status(moon.id),'complete');
  assert.equal(training.status(second[1].id),'incomplete');
  assert.equal(training.status(second[2].id),'pending');
  assert.equal(training.status('e2-final'),'complete');
  assert.equal(training.bankRoundSize('e2-final'),28);
  assert.equal(training.results.get('e2-final').total,6);
  const {galaxyStageStates}=system();
  const [state]=galaxyStageStates([{training,worlds:second}],()=>[15,4,0,6]);
  assert.equal(state.completed,1);
  training.restore();
  assert.equal(training.results.size,0);
});

test('the second final uses ordered topic blocks and restores legacy six-question visits',()=>{
  const {second,training}=practiceScene(),site=second.at(-1);
  const q=i=>({id:'q'+i,position:i+1,part:Math.floor(i/4)+1,difficulty:['easy','easy','medium','hard'][i%4],
    prompt:'Qual é o número?',choices:[{id:'a',text:'10'},{id:'b',text:'20'}],art:{alt:'Reta'}});
  const questions=Array.from({length:28},(_,i)=>q(i));
  const open=items=>training.createBankRound(site,{stage:2,id:site.id,roundId:'active',questions:items});
  const round=open(questions);
  assert.equal(new Set(round.content.items.map(it=>it.topic)).size,7);
  assert.equal(round.content.items[0].topic,'Ordem e localização dos números');
  assert.equal(round.content.items[27].topic,'Área e perímetro');
  assert.equal(round.extra,false);
  assert.throws(()=>open(questions.slice(1)));
  assert.throws(()=>open(questions.slice(0,6)));
  assert.throws(()=>open(questions.map((q,i)=>i===4?{...q,part:1}:q)));
  assert.throws(()=>open(questions.map((q,i)=>i===0?{...q,difficulty:'hard'}:q)));
  const legacy=open(questions.slice(0,6).map(({part,...item})=>item));
  assert.equal(legacy.perguntas.length,6);
  assert.equal(legacy.content.items[0].topic,undefined);
});
