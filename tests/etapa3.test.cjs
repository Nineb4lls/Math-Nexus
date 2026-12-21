'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const read=name=>fs.readFileSync(path.join(__dirname,'../dist',name+'.js'),'utf8');
function system(ctx=vm.createContext({})){
  for(const name of ['questoes-planeta1','planetas','modelos','sistema','progresso','galaxia','etapa2']){
    vm.runInContext(read(name),ctx,{filename:name});
  }
  vm.runInContext('const limit=(x,a,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;',ctx);
  return vm.runInContext('({first:WORLDS,second:SECOND_SYSTEM_WORLDS,third:THIRD_SYSTEM_WORLDS,selectSolarSystem,galaxyStageStates,'+
    'SolarChart,TransferRoute,clearPassage,snapshot:()=>({worlds:DESTINATIONS,orbits:ORBITS,sun:SOL,dock:WORKSHOP_INDEX})})',ctx);
}

test('Etapa 3 has four regular planets, five moons and one final, apart from the workshop',()=>{
  const {first,second,third,selectSolarSystem,snapshot}=system();
  assert.deepEqual(Array.from(third,w=>w.moons.length),[1,1,2,1,0]);
  assert.equal(third.filter(w=>w.final).length,1);
  assert.equal(third.at(-1).final,true);
  const ids=worlds=>worlds.flatMap(w=>[w.id,...(w.moons||[]).map(m=>m.id)]);
  const old=new Set(ids([...first,...second]));
  assert.equal(new Set(ids(third)).size,10);
  assert.ok(ids(third).every(id=>id&&!old.has(id)));
  for(const w of third){
    assert.equal(first[w.textureIndex].id,w.surface);
    assert.equal(w.palette.length,9);
    let outside=w.radius*(w.rings?1.74:1.075);
    for(const m of w.moons){
      assert.ok(m.orbit-m.radius>outside);
      outside=m.orbit+m.radius;
    }
  }
  for(const worlds of [third,second,third,first,third]){
    assert.ok(selectSolarSystem(worlds));
    const state=snapshot();
    assert.equal(state.dock,worlds.length);
    assert.equal(state.worlds[state.dock].id,'oficina');
    assert.ok(state.orbits.every((orb,i)=>orb.moons.length===(worlds[i]?.moons?.length||0)));
    assert.equal(state.sun.name??'Sol',worlds===third?'Íris':worlds===second?'Aurora':'Sol');
    assert.equal(!!state.sun.red,worlds===third);
    if(worlds===third){
      // The shared star texture is golden. Check its red tint at the rim and center.
      const p=state.sun.palette;
      for(const [r,g,b] of [[250,111,26],[253,182,63],[255,225,129]]){
        const [red,green,blue]=[0,1,2].map(i=>Math.min(255,p[i]*r+p[i+3]*g+p[i+6]*b));
        assert.ok(red>1.8*Math.max(green,blue));
      }
    }
    assert.equal(!!state.sun.blue,worlds===second);
  }
});

test('Connected completion of Etapa 2, including its final but not optional moons, opens system three',()=>{
  const {first,second,third,galaxyStageStates}=system();
  const completed=new Set();
  const training={connected:true,status:id=>completed.has(id)?'complete':'pending'};
  const stages=[{worlds:first},{worlds:second,training},{worlds:third,preview:{}}];
  const progress=first.map(w=>w.perguntas.length);
  const read=stage=>{
    assert.notEqual(stage,stages[2],'The map has no question count or saved progress');
    return stage===stages[0]?progress:second.map(()=>0);
  };
  const check=admin=>galaxyStageStates(stages,read,admin)[2];
  for(const world of second){
    assert.equal(check().unlocked,false);
    completed.add(world.id);
  }
  assert.deepEqual({...check()},{unlocked:true,done:false,started:false,total:5,completed:0});
  training.connected=false;
  assert.equal(check().unlocked,false);
  training.connected=true;
  progress[0]=0;
  assert.equal(check().unlocked,false);
  completed.clear();
  assert.equal(check(true).unlocked,true);
  assert.equal(check(true).done,false);
});

test('All 30 routes in the third system clear the star, rings and moving moons',()=>{
  const {third,selectSolarSystem,snapshot,TransferRoute,clearPassage}=system();
  selectSolarSystem(third);
  const count=snapshot().worlds.length;
  assert.equal(count,6);
  for(let i=0;i<count;i++)for(let j=0;j<count;j++){
    if(i===j)continue;
    const t=13*i+25*j,route=new TransferRoute(i,j,t,t+6.72);
    assert.ok(route.length>0);
    for(let k=1;k<route.points.length;k++){
      assert.ok(clearPassage(route.points[k-1],route.points[k],route.disks),i+' -> '+j);
    }
  }
});

test('The third system fits both wide and portrait screens',()=>{
  const {third,selectSolarSystem,SolarChart}=system();
  selectSolarSystem(third);
  for(const [w,h] of [[320,568],[390,844],[768,1024],[1366,768],[1920,1080]]){
    const chart=new SolarChart(w,h),cam=chart.overview;
    assert.equal(chart.mapRoll,w<h?Math.PI/2:0);
    for(const q of chart.unitRing){
      const p=chart.world({x:q.x*chart.layout.extent,y:q.y*chart.layout.extent});
      const k=cam.f/(p.z-cam.z),x=w/2+(p.x-cam.x)*k,y=h/2+(p.y-cam.y)*k;
      assert.ok(x>=chart.gutter-.001&&x<=w-chart.gutter+.001);
      assert.ok(y>=chart.top-.001&&y<=chart.bottom+.001);
    }
  }
});

function previewApp(role){
  class Element{
    constructor(){
      this.children=[];this.dataset={};this.attrs={};this.events={};
      this.classList={toggle(){},add(){},remove(){}};
      this.style={setProperty(){},removeProperty(){}};
    }
    get firstElementChild(){return this.children[0];}
    append(...parts){this.children.push(...parts);}
    replaceChildren(...parts){this.children=parts;}
    addEventListener(event,fn){this.events[event]=fn;}
    click(){this.events.click();}
    setAttribute(k,v){this.attrs[k]=v;}
    removeAttribute(k){delete this.attrs[k];}
    toggleAttribute(){}
    querySelector(){return this.badge??=new Element();}
    focus(){}
  }
  const all=new Map(),node=id=>{
    if(!all.has(id))all.set(id,new Element());
    return all.get(id);
  };
  class Observer{observe(){}}
  const client={session:{student:{role}},journey:{planets:{},stageTwo:{},credits:212},moonAttempt(){return null;},request(){assert.fail('Map sent a request');}};
  const ctx=vm.createContext({
    document:{getElementById:node,createElement:()=>new Element(),fonts:{ready:Promise.resolve()},querySelectorAll:()=>[],addEventListener(){}},
    window:{addEventListener(){}},ResizeObserver:Observer,MutationObserver:Observer,clearTimeout(){},
    MathNexusConnection:client,AnswerResult:class{},PlanetVideo:class{},JourneyAudio:class{setView(){}},
    GalaxyExterior:class{setSystemStates(){} setVisible(value){this.visible=value;} beginJump(done){done(true);}},
    ShipWorkshop:class{enter(){this.entered=true;}},
    StarJourney:class{
      constructor(i){this.current=i;this.reduced={matches:true};}
      changeSystem(i){this.current=i;}
      setView(){}
      fly(from,to,done){done();}
      landForLesson(){assert.fail('Map started a lesson');}
    }
  });
  const {first,second}=system(ctx);
  client.state=vm.runInContext('emptyJourneyProgress(WORLDS)',ctx);
  if(role==='student'){
    client.state.completed.fill(true);
    first.forEach((w,i)=>client.state.solved[i]=w.perguntas.length);
    for(const w of second)client.journey.stageTwo[w.id]={answered:1,result:{passed:true}};
  }
  const before=JSON.stringify(client);
  vm.runInContext(read('jogo'),ctx);
  const game=vm.runInContext('({galaxy,stages,showGalaxy,map,scene:()=>scene,quiz:()=>quiz,workshop:()=>oficina})',ctx);
  return {node,game,client,check(){assert.equal(game.quiz(),null);assert.equal(JSON.stringify(client),before);}};
}

for(const role of ['student','admin'])test('All ten connected activities are available to the '+role+' in system three',()=>{
  const {game,node,check}=previewApp(role);
  const open=()=>game.galaxy.buttons[2].click();
  open();
  assert.equal(node('universo').dataset.system,'3');
  assert.equal(node('universo').dataset.view,'map');
  assert.equal(node('sun-name').textContent,'Íris');
  assert.equal(node('leitura-detalhe').textContent,'0 de 5 planetas concluídos');
  assert.equal(node('leitura-progresso').hidden,false);
  const training=game.stages[2].training;
  assert.equal(training.stage,3);
  assert.deepEqual(Array.from(training.worlds,w=>training.bankRoundSize(w.id)),[15,15,15,15,32]);
  assert.equal(training.bankRoundSize('e2-reta'),0);
  assert.equal(training.bankRoundSize('e2-final'),0);
  assert.ok(training.targets.every(t=>training.bankRoundSize(t.id)===7));
  const planets=node('destinos').children;
  assert.equal(planets.length,6);
  const scene=game.scene();
  assert.equal(scene.moonTargets.length,5);
  const titles=['Adicionando muitas vezes','Distribuir ou agrupar, vamos tentar?','Comidas, bebidas e medidas','Jogando dados','Desafio final'];
  for(const [i,button] of planets.entries()){
    assert.equal(button.dataset.locked,'false');
    button.click();
    assert.equal(node('universo').dataset.view,'home');
    assert.equal(node('reset-challenge').hidden,i===5||role!=='admin');
    if(i===5){
      node('orbitar').click();
      assert.ok(game.workshop().entered);
      break;
    }
    assert.equal(node('lesson-status-text').textContent,'Pendente');
    assert.equal(node('title-name').textContent,titles[i]);
    assert.equal(scene.isConquered(i),false);
    assert.equal(scene.isPerfect(i),false);
    for(const moon of scene.moonTargets.filter(target=>target.world===i)){
      assert.match(moon.button.title,/7 questões · Uma tentativa/);
      assert.ok(moon.satellite.label);
      assert.equal(scene.moonResult(moon.satellite),null);
    }
    assert.match(node('orbitar').attrs['aria-label'],/Abrir aula/);
    check();game.map();
  }
  const leave=()=>game.showGalaxy(null,{park:false});
  leave();game.galaxy.buttons[1].click();
  assert.equal(node('sun-name').textContent,'Aurora');
  assert.equal(scene.moonTargets.length,6);
  leave();game.galaxy.buttons[0].click();
  assert.equal(node('sun-name').textContent,'Sol');
  assert.equal(scene.moonTargets.length,4);
  leave();open();
  assert.equal(scene.moonTargets.length,5);
  assert.equal(scene.current,4);
  check();
});

test('Each landing asks for the connected activity and never falls back to a local exercise',async()=>{
  const {game,node,client,check}=previewApp('student');
  const calls=[];
  client.request=async(path,body)=>{calls.push([path,body.planetId]);throw new Error('Banco indisponível.');};
  game.galaxy.buttons[2].click();
  const scene=game.scene(),training=game.stages[2].training;
  scene.landForLesson=done=>done();
  scene.takeOffFromLesson=done=>done();
  for(const [i,planet] of training.worlds.entries()){
    node('destinos').children[i].click();
    for(const site of [planet,...training.targets.filter(t=>t.world===i)]){
      (site.button||node('orbitar')).click();
      await new Promise(resolve=>setImmediate(resolve));
      assert.deepEqual(calls.splice(0),[['/training',site.id]]);
      assert.equal(node('storage-notice').textContent,'Banco indisponível.');
    }
    game.map();
  }
  check();
});

test('The third map restores planets and moons independently and excludes moons from completion',()=>{
  const {game,node,check}=previewApp('admin');
  const stage=game.stages[2].training;
  const attempt={roundId:'r3',number:1,answered:15,result:{passed:true,correct:15,total:15}};
  stage.restore({'e3-p1':attempt,'e3-p1-l1':{...attempt,roundId:'moon'},'e3-p2':attempt,'e2-reta':attempt});
  assert.deepEqual(Array.from(stage.results.keys()),['e3-p1','e3-p1-l1','e3-p2']);
  assert.deepEqual(Array.from(stage.resetOptions(0),a=>a.attemptId),['r3','moon']);
  game.galaxy.refresh(2);
  assert.equal(game.galaxy.states[2].completed,2);
  assert.equal(game.galaxy.states[2].done,false);
  game.galaxy.buttons[2].click();
  node('destinos').children[0].click();
  assert.equal(game.scene().isPerfect(0),true);
  assert.equal(node('lesson-status-text').textContent,'Completo');
  check();
});

test('Etapa 3 requires five completed destinations, regardless of optional moons',()=>{
  const {game}=previewApp('student'),stage=game.stages[2].training;
  const progress={};
  for(const world of stage.worlds){
    stage.restore(progress);game.galaxy.refresh(2);
    assert.equal(game.galaxy.states[2].done,false);
    progress[world.id]={roundId:world.id,answered:stage.bankRoundSize(world.id),result:{passed:true}};
  }
  stage.restore(progress);game.galaxy.refresh(2);
  assert.equal(game.galaxy.states[2].done,true);
});

test('The third final uses eight named topics, 32 questions and no legacy short round',()=>{
  const stage=previewApp('student').game.stages[2].training,site=stage.worlds.at(-1);
  const questions=Array.from({length:32},(_,i)=>({id:'q'+i,position:i+1,part:Math.floor(i/4)+1,
    difficulty:['easy','easy','medium','hard'][i%4],prompt:'Total?',choices:[{id:'a',text:'12'}],art:{alt:'Dados'}}));
  const open=items=>stage.createBankRound(site,{stage:3,id:site.id,roundId:'r',questions:items});
  const round=open(questions);
  assert.equal(round.final,true);
  assert.equal(round.extra,false);
  assert.equal(new Set(round.content.items.map(q=>q.topic)).size,8);
  assert.equal(round.content.items.at(-1).topic,'Tabelas e gráficos');
  assert.throws(()=>open(questions.slice(0,6).map(({part,...q})=>q)));
  assert.throws(()=>open(questions.slice(0,28)));
  assert.throws(()=>open(questions.map((q,i)=>i===31?{...q,part:7}:q)));
  assert.throws(()=>open(questions.map((q,i)=>i===31?{...q,difficulty:'easy'}:q)));
});
