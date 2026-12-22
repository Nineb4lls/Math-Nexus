const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../dist');
const progress=fs.readFileSync(path.join(root,'progresso.js'),'utf8'),game=fs.readFileSync(path.join(root,'jogo.js'),'utf8');
const world=(id,count)=>({id,nome:id,questionVersion:'one',perguntas:Array.from({length:count},(_,i)=>['Q'+i,[1,2,3,4],2,'Dica','Explicação'])});
const worlds=[world('numeros',15),world('subtracao',3)];
const answers=(count,right)=>Array.from({length:count},(_,i)=>({choiceIndex:i<right?1:0,correct:i<right}));
class Element{
  constructor(){this.children=[];this.events={};this.attrs={};this.dataset={};this.style={};this.hidden=false;this.disabled=false;this.textContent='';this.classes=new Set();this.classList={add:n=>this.classes.add(n),remove:n=>this.classes.delete(n),contains:n=>this.classes.has(n)};}
  get firstElementChild(){return this.children[0];}
  append(...items){this.children.push(...items);}replaceChildren(...items){this.children=items;}
  addEventListener(n,fn,capture=false){(this.events[n]??=[]).push({fn,capture});}
  emit(n,props={}){let stop=false;const e={type:n,preventDefault(){},stopImmediatePropagation(){stop=true;},...props};for(const listener of [...this.events[n]||[]].sort((a,b)=>Number(b.capture)-Number(a.capture))){listener.fn(e);if(stop)break;}}
  setAttribute(k,v){this.attrs[k]=v;}querySelector(s){return this.children.find(e=>'.'+e.className===s);}
  pause(){}focus(){this.focused=true;}before(){}after(){}close(){this.open=false;}showModal(){this.open=true;}setPointerCapture(){}
}
function setup(storage=new Map(),options={}){
  const nodes=new Proxy({}, {get:(o,k)=>o[k]??(o[k]=new Element())}),shown=[],travel=[];
  nodes['activity-track'].append(new Element());
  const ctx=vm.createContext({MathNexusConnection:options.nexus||null,updateNexusClock(){},WORLDS:options.worlds||worlds,WORKSHOP_INDEX:worlds.length,total:worlds.length,ACTIVITY_CONTENT:{},
    localStorage:{getItem:k=>storage.get(k)??null,setItem(k,v){if(options.failWrite)throw Error('full');storage.set(k,v);}},
    byId:id=>nodes[id],activityText:String,document:{getElementById:id=>nodes[id],createElement:()=>new Element(),querySelector:()=>nodes.scroll},
    cancelAnimationFrame(){},ActivityPresentation:class{show(){return {unit:''};}hide(){}},soundButton:{},sound:{setView(){}},
    answerResult:{reset(){},show:k=>shown.push(k)},home(){},launch:(a,b)=>travel.push([a,b]),showGalaxy(){},announce(){}});
  nodes['planet-video'].querySelector=selector=>nodes[selector];
  nodes.video.pause=nodes[".video-second"].pause=()=>{};
  vm.runInContext(fs.readFileSync(path.join(root,'ovni.js'),'utf8'),ctx);
  vm.runInContext(fs.readFileSync(path.join(root,'videoaula.js'),'utf8'),ctx);
  vm.runInContext('const planetVideo=new PlanetVideo();',ctx);
  vm.runInContext(progress,ctx);
  vm.runInContext(game.slice(game.indexOf('const storageKey='),game.indexOf('let lastPlanet=')),ctx);
  vm.runInContext('let active=0,view="home",quiz=null,activityPresentation=null;globalThis.state=()=>({solved,completed,responses,attempts,quiz});',ctx);
  vm.runInContext(game.slice(game.indexOf('function positionLessonActions('),game.indexOf('document.addEventListener("keydown"')),ctx);
  return {ctx,nodes,shown,travel,storage,state:()=>ctx.state(),open(){ctx.openLesson();},submit(index){nodes.answers.children[index].emit('click');nodes['confirm-answer'].emit('click');},next(){nodes.next.emit('click');},review(){nodes['review-lesson'].emit('click');}};
}
function finishLesson(app,right){app.open();for(let i=0;i<15;i++){app.submit(i<right?1:0);app.next();}}

function readingControls(app){
  const {nodes,ctx}=app;
  nodes.quiz.style.setProperty=(name,value)=>{nodes.quiz.style[name]=value;};
  nodes.quiz.classList.toggle=(name,active)=>active?nodes.quiz.classes.add(name):nodes.quiz.classes.delete(name);
  vm.runInContext(fs.readFileSync(path.join(root,'leitura.js'),'utf8'),ctx);
  return {smaller:nodes['text-smaller'],larger:nodes['text-larger'],scale:()=>nodes.quiz.style['--reading-scale']};
}
test('reading size is bounded and announced, with no voice reader or global zoom',()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.doesNotMatch(html,/id="(?:read-question|voice-status|question-audio)"/);
  const app=setup(),{smaller,larger,scale}=readingControls(app);
  assert.equal(scale(),'1');
  for(let i=0;i<8;i++)larger.emit('click');
  assert.equal(scale(),'1.5');assert.equal(larger.disabled,true);
  assert.match(app.nodes['text-size-status'].textContent,/150%/);
  assert.ok(app.nodes.quiz.classList.contains('large-text'));
  for(let i=0;i<8;i++)smaller.emit('click');
  assert.equal(scale(),'0.9');assert.equal(smaller.disabled,true);
  assert.equal(larger.disabled,false);assert.ok(!app.nodes.quiz.classList.contains('large-text'));
  larger.emit('click');assert.equal(scale(),'1');assert.equal(smaller.disabled,false);
  assert.equal(app.storage.size,0);
});
test('resizing preserves the selected option, feedback and current size between questions',()=>{
  const app=setup(),{larger,scale}=readingControls(app);
  app.open();
  const selected=app.nodes.answers.children[1];
  selected.emit('click');
  larger.emit('click');
  assert.equal(app.state().quiz.selected.button,selected);
  assert.equal(app.nodes['confirm-answer'].disabled,false);
  app.nodes['confirm-answer'].emit('click');
  const message=app.nodes.feedback.textContent;
  larger.emit('click');
  assert.equal(app.nodes.feedback.textContent,message);
  assert.equal(app.state().solved[0],1);
  app.next();assert.equal(scale(),'1.2');
  assert.equal(app.state().quiz.step,1);
  assert.equal(readingControls(setup()).scale(),'1');
});

test('approval uses exact 70% and requires every question',()=>{
  const {ctx}=setup();
  for(const [count,right,passed] of [[10,6,false],[10,7,true],[15,10,false],[15,11,true],[3,2,false],[3,3,true]])assert.equal(ctx.lessonResult(world('x',count),answers(count,right)).passed,passed);
  assert.equal(ctx.lessonResult(world('x',10),answers(7,7)).passed,false);
  assert.equal(ctx.lessonResult(world('x',15),answers(15,10)).required,11);
});
test('v3 saved answers are regraded without trusting old completion or correctness flags',()=>{
  const {ctx}=setup(),record={v:3,versions:['one','one'],solved:[15,3],completed:[true,true],responses:[answers(15,10),answers(3,3)]};
  record.responses[0][14].correct=true;
  const result=ctx.readJourneyProgress(JSON.stringify(record),worlds);
  assert.equal(result.completed[0],false);assert.equal(result.completed[1],true);assert.equal(result.responses[0][14].correct,false);
  assert.equal(result.solved[0],15);
});
test('unknown, incomplete and changed question records cannot establish a passing grade',()=>{
  const {ctx}=setup();
  const old={v:2,versions:['one','one'],solved:[15,3],completed:[true,true]};
  assert.equal(ctx.readJourneyProgress(JSON.stringify(old),worlds).completed[0],false);
  const changed={v:4,versions:['old','one'],solved:[15,0],responses:[answers(15,15),[]],attempts:[1,0]};
  assert.equal(ctx.readJourneyProgress(JSON.stringify(changed),worlds).solved[0],0);
  changed.versions[0]='one';changed.responses[0][4]=null;
  assert.equal(ctx.readJourneyProgress(JSON.stringify(changed),worlds).solved[0],4);
});
test('each question keeps only its first answer within the lesson attempt',()=>{
  const app=setup();app.open();app.submit(0);app.submit(1);
  assert.equal(app.state().responses[0][0].choiceIndex,0);assert.equal(app.shown.length,1);
  assert.ok(app.nodes.answers.children.every(b=>b.disabled));assert.equal(app.nodes['confirm-answer'].hidden,true);
  const reload=setup(app.storage);reload.open();assert.equal(reload.state().quiz.step,1);
});
test('10/15 fails, stays locked, and an explicit retry clears the whole lesson',()=>{
  const app=setup();finishLesson(app,10);
  assert.equal(app.state().quiz.screen,'result');assert.equal(app.nodes['lesson-result'].dataset.state,'incomplete');
  assert.equal(app.nodes['lesson-result-score'].textContent,'66%');assert.equal(app.ctx.firstIncomplete(),0);
  assert.equal(app.nodes['lesson-result-points'].textContent,'0');
  assert.equal(app.nodes['lesson-result-credits'].textContent,'0');
  assert.equal(app.ctx.galaxyProgress(app.state(),worlds)[0],14);assert.equal(app.travel.length,0);
  assert.equal(app.ctx.remember(1,1,{choiceIndex:1,correct:true},0),false);
  const reload=setup(app.storage);reload.open();assert.equal(reload.state().quiz.screen,'result');
  app.next();assert.equal(app.state().attempts[0],1);assert.equal(app.state().quiz.step,0);
  assert.equal(app.state().solved[0],0);assert.ok(app.state().responses[0].every(r=>r===null));
  assert.equal(app.nodes['lesson-result'].hidden,true);assert.equal(app.nodes['activity-content'].hidden,false);
  const retryReload=setup(app.storage);retryReload.open();assert.equal(retryReload.state().attempts[0],1);assert.equal(retryReload.state().quiz.step,0);
});
test('11/15 passes, unlocks the next planet, and cannot be retried as a failed lesson',()=>{
  const app=setup();finishLesson(app,11);
  assert.equal(app.nodes['lesson-result'].dataset.state,'complete');assert.equal(app.nodes['lesson-result-score'].textContent,'73%');
  assert.equal(app.nodes['lesson-result-points'].textContent,'+73');
  assert.equal(app.nodes['lesson-result-credits'].textContent,'+36');
  assert.equal(app.state().completed[0],true);assert.equal(app.ctx.firstIncomplete(),1);
  assert.equal(app.ctx.restartLesson(0,0),false);app.next();assert.equal(JSON.stringify(app.travel),'[[0,1]]');
  const reload=setup(app.storage);reload.open();assert.equal(reload.state().completed[0],true);assert.equal(reload.state().quiz.screen,'result');
});
test('review of a failed attempt is read-only and returns to its result',()=>{
  const app=setup();finishLesson(app,0);const before=app.storage.get('math-nexus.espacial.v1');app.review();app.submit(1);
  assert.equal(app.state().quiz.review,true);assert.ok(app.nodes.answers.children.every(b=>b.disabled));
  for(let i=0;i<15;i++)app.next();
  assert.equal(app.state().quiz.screen,'result');assert.equal(app.storage.get('math-nexus.espacial.v1'),before);
});
test('a stale tab cannot insert an old answer into a restarted attempt',()=>{
  const stale=setup(),peer=setup(stale.storage);stale.open();finishLesson(peer,0);peer.next();
  stale.submit(1);
  assert.equal(stale.state().attempts[0],1);assert.equal(stale.state().solved[0],0);assert.equal(stale.state().quiz.step,0);
  assert.ok(stale.state().responses[0].every(r=>r===null));assert.equal(stale.shown.length,0);
  stale.submit(1);assert.equal(stale.state().solved[0],1);
});
test('an older stored attempt does not resurrect answers after a local retry',()=>{
  const app=setup();finishLesson(app,0);const old=app.storage.get('math-nexus.espacial.v1');app.next();app.submit(1);
  app.ctx.mergeSavedProgress(app.ctx.readJourneyProgress(old,worlds));
  assert.equal(app.state().attempts[0],1);assert.equal(app.state().solved[0],1);assert.equal(app.state().responses[0][1],null);
});
test('a stale tab respects the first saved answer in the same attempt',()=>{
  const a=setup(),b=setup(a.storage);a.open();b.open();b.submit(0);a.submit(1);
  assert.equal(a.state().responses[0][0].choiceIndex,0);assert.equal(a.shown.length,0);assert.equal(a.state().quiz.answered,true);
});
test('a stale result cannot restart the newer attempt twice',()=>{
  const a=setup();finishLesson(a,0);const b=setup(a.storage);b.open();a.next();a.submit(1);b.next();
  assert.equal(b.state().attempts[0],1);assert.equal(b.state().solved[0],1);assert.equal(b.state().quiz.screen,'questions');
  assert.equal(b.state().quiz.step,1);
});
test('storage failures preserve grading and retries for the current session',()=>{
  const app=setup(new Map(),{failWrite:true});finishLesson(app,0);app.next();app.submit(1);app.submit(0);
  assert.equal(app.state().attempts[0],1);assert.equal(app.state().responses[0][0].choiceIndex,1);
  assert.equal(app.nodes['storage-notice'].hidden,false);
});
test('dragging a planet does not activate it; a fresh click and keyboard click do',()=>{
  const zone=new Element(),door=new Element();let activations=0;
  zone.addEventListener('click',()=>activations++);
  const ctx=vm.createContext({document:{getElementById:()=>zone},limit:(n,a,b)=>Math.max(a,Math.min(b,n))});
  const space=fs.readFileSync(path.join(root,'espaco.js'),'utf8'),method=space.slice(space.indexOf('  enableOrbit(){'),space.indexOf('  setMapRotation('));
  vm.runInContext('class OrbitHarness{'+method+'};globalThis.OrbitHarness=OrbitHarness;',ctx);
  const scene=new ctx.OrbitHarness();Object.assign(scene,{hangarDoor:door,mode:'home',orbit:{toYaw:0,toPitch:0},reduced:{matches:false}});scene.enableOrbit();
  const pointer={isPrimary:true,button:0,pointerId:1,clientX:100,clientY:100,pointerType:'mouse'};
  zone.emit('pointerdown',pointer);zone.emit('pointermove',{...pointer,clientX:120});zone.emit('pointerup',pointer);zone.emit('click',{detail:1});assert.equal(activations,0);
  assert.notEqual(scene.orbit.toYaw,0);zone.emit('pointerdown',pointer);zone.emit('pointerup',pointer);zone.emit('click',{detail:1});assert.equal(activations,1);
  zone.emit('click',{detail:0});assert.equal(activations,2);
});

test('wrong answers hide the solution, including when reviewed',()=>{const app=setup();app.open();app.submit(0);assert.equal(app.nodes.feedback.textContent,'Resposta incorreta.');app.ctx.question();assert.equal(app.nodes.feedback.textContent,'Resposta incorreta.');});

test('passed result places travel in header and return in footer',()=>{const app=setup();finishLesson(app,11);assert.equal(app.nodes['lesson-header-actions'].children.at(-1),app.nodes.next);assert.equal(app.nodes['lesson-footer-actions'].children.at(-1),app.nodes['close-quiz']);app.review();assert.equal(app.nodes['lesson-header-actions'].children.at(-1),app.nodes['close-quiz']);});

test('integrated game waits for server correction and never writes academic progress locally',async()=>{
  const {NexusClient,applyNexusJourney}=require('../dist/nexus-client.js');
  const originals=worlds.map(w=>({...w}));let submitted=0,release;
  const makeJourney=()=>({planets:Object.fromEntries(worlds.map(w=>[w.id,{completed:false,attempt:{id:w.id+'-a1',number:1,questions:Array.from({length:15},(_,i)=>({id:'q'+i,version:'v1',position:i+1,difficulty:['easy','medium','hard'][Math.floor(i/5)],prompt:'Questão',choices:[{id:'a',text:'1'},{id:'b',text:'2'}]})),responses:w.id===worlds[0].id&&submitted?[{questionId:'q0',choiceId:'a',correct:false}]:[]}}]))});
  const nexus=new NexusClient({fetcher:async(url)=>{
    if(url.endsWith('/answers')){await new Promise(r=>release=r);submitted++;}
    return {ok:true,json:async()=>makeJourney()};
  }});
  nexus.session={csrfToken:'test'};nexus.journey=makeJourney();
  nexus.refresh=()=>nexus.state=applyNexusJourney(nexus.journey,worlds,{});nexus.refresh();
  try{
    const storage=new Map(),app=setup(storage,{nexus});
    await app.ctx.prepareNexusLesson();
    const task=app.ctx.answer('1',app.nodes.answers.children[0]);
    assert.equal(app.state().solved[0],0);assert.equal(app.nodes['confirm-answer'].disabled,true);
    release();await task;
    assert.equal(app.state().solved[0],1);assert.equal(app.state().responses[0][0].correct,false);
    assert.equal(storage.size,0);assert.deepEqual(app.shown,['wrong']);
    assert.equal(app.nodes.feedback.textContent,'Resposta incorreta.');
  }finally{for(const [i,w] of worlds.entries()){delete w.serverManaged;delete w.serverResult;Object.assign(w,originals[i]);}}
});

test('perfect lesson shows its gains again on review without changing progress',()=>{
  const app=setup();finishLesson(app,15);
  const snapshot=app.storage.get('math-nexus.espacial.v1');
  for(const view of [app,setup(app.storage)]){
    if(view!==app)view.open();
    assert.equal(view.nodes['lesson-result-score'].textContent,'100%');
    assert.equal(view.nodes['lesson-result-points'].textContent,'+150');
    assert.equal(view.nodes['lesson-result-credits'].textContent,'+60');
  }
  assert.equal(app.storage.get('math-nexus.espacial.v1'),snapshot);
});

test('return celebrates a new approval once and restores the right flag from saved answers',()=>{
  for(const score of [10,11,14,15]){
    const app=setup();let bursts=0;
    app.ctx.scene={celebrateConquest(){bursts++;}};
    finishLesson(app,score);
    assert.equal(bursts,0);
    app.nodes['close-quiz'].emit('click');
    assert.equal(bursts,Number(score>=11));
    app.open();app.review();app.nodes.quiz.emit('cancel');
    assert.equal(bursts,Number(score>=11));
    const reload=setup(app.storage);
    assert.equal(vm.runInContext('perfect(0)',reload.ctx),score===15);
  }
});

test('perfect retry earns gold, but direct travel skips the planet celebration',()=>{
  const app=setup();let bursts=0;
  app.ctx.scene={celebrateConquest(){bursts++;}};
  finishLesson(app,8);app.next();
  for(let i=0;i<15;i++){app.submit(1);app.next();}
  assert.equal(vm.runInContext('perfect(0)',app.ctx),true);app.next();
  assert.equal(bursts,0);assert.equal(app.travel.length,1);
});

test('aula opcional no planeta certo, retorno obrigatório após erros intercalados e retomada do reforço',async()=>{
  const {NexusClient,applyNexusJourney}=require('../dist/nexus-client.js');

  const makeAttempt=id=>({id:id+'-a1',number:1,responses:[],questions:Array.from({length:15},(_,i)=>({
    id:id+'-q'+i,version:'v1',position:i+1,difficulty:['easy','medium','hard'][Math.floor(i/5)],prompt:'Questão',choices:[{id:'a',text:'1'},{id:'b',text:'2'}]
  }))});
  for(const [id,part] of [['soma'],['subtracao'],['multiplicacao',1],['multiplicacao',2],['divisao',1],['divisao',2]]){
    const isTime=id==='divisao',prefix=isTime?'assets/videoaula-tempo-':'assets/videoaula-operacoes-';
    const index=id==='soma'?0:1;
    const ws=[world('soma',15),world(index?id:'subtracao',15)];
    const client=new NexusClient(),calls=[];
    client.session={student:{role:'admin'}};
    client.journey={planets:Object.fromEntries(ws.map(w=>[w.id,{completed:false,attempt:makeAttempt(w.id)}]))};
    const attempt=client.journey.planets[id].attempt;
    client.refresh=()=>client.state=applyNexusJourney(client.journey,ws,{});
    client.request=async(path,body)=>{
      calls.push({path,...body});
      attempt.videoDue=0;return client.journey;
    };
    client.refresh();
    const {ctx,nodes,state}=setup(new Map(),{nexus:client,worlds:ws});
    const dialog=nodes['planet-video'],action=nodes['.video-action'];let player=nodes.video;
    vm.runInContext('active='+index+';openLesson(true)',ctx);
    assert.equal(dialog.open,true);assert.equal(action.disabled,false);
    assert.equal(player.src,part?prefix+'1.mp4':index?'assets/videoaula-mapas.mp4':'assets/videoaula-numeros.mp4');
    assert.equal(nodes['#planet-video-title'].textContent,isTime?'Videoaula · Medidas de tempo':part?'Videoaula · Adição e subtração':index?'Videoaula · Mapas e figuras':'Videoaula · Planeta dos Números');
    await action.onclick();assert.equal(dialog.open,false);
    assert.equal(state().quiz.step,0);
    attempt.responses=attempt.questions.slice(0,3).map(q=>({questionId:q.id,choiceId:'a',correct:false}));
    attempt.practice={...attempt.questions[2],id:'reforco-3'};
    attempt.videoDue=5;
    ctx.mergeSavedProgress(client.refresh());
    ctx.question();
    assert.equal(action.disabled,true);assert.equal(dialog.open,true);
    await action.onclick();assert.equal(calls.length,0);
    const tabs=nodes['.video-parts'];
    assert.equal(tabs.hidden,!part);
    if(part){
      assert.equal(tabs.children.length,2);
      assert.deepEqual(tabs.children.map(b=>b.firstElementChild.textContent),isTime?['Leitura de relógios','Intervalos de tempo']:['Contas sem reagrupamento','Contas com reagrupamento']);
      for(const [i,v] of [player,nodes['.video-second']].entries()){
        tabs.children[i].onclick();
        assert.equal(v.hidden,false);
        assert.equal(v.src,prefix+(i+1)+'.mp4');
        v.duration=isTime?(i?138.93:177.68):(i?153:179);v.played={length:1,start:()=>0,end:()=>100};
        v.currentTime=130;v.emit('seeking');assert.equal(v.currentTime,100);
        v.emit('ended');assert.equal(action.disabled,true);
      }
      tabs.children[part-1].onclick();
      if(part===2)player=nodes['.video-second'];
    }else player.duration=163;
    player.played={length:1,start:()=>0,end:()=>41};
    player.emit('ended');assert.equal(action.disabled,true);
    player.played.end=()=>player.duration;
    player.emit('ended');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(action.disabled,false);
    if(!part)assert.equal(calls.length,1);
    if(part){tabs.children[2-part].onclick();assert.equal(action.disabled,false);}
    await action.onclick();
    assert.deepEqual(calls,[{path:'/lesson-video',planetId:id,attemptId:attempt.id,checkpoint:5,part:part||1}]);
    assert.equal(dialog.open,false);assert.equal(state().quiz.step,2);
    assert.equal(state().quiz.practice.id,'reforco-3');
  }
});

test('ao reabrir o planeta, apresenta só aulas ainda pendentes e permite entrar direto quando todas foram vistas',async()=>{
  for(const [id,watched] of [['soma',[1]],['subtracao',[1]],['multiplicacao',[1]],['divisao',[1,2]],['nucleo',[2]]]){
    const attempt={id:'a1',number:1,watched,questions:[]};
    const nexus={session:{student:{role:'student'}},journey:{planets:{[id]:{attempt}}},
      state:{completed:[false],solved:[0],responses:[[]],attempts:[1]},track(){}};
    const {ctx,nodes,state}=setup(new Map(),{worlds:[world(id,15)],nexus});
    ctx.openLesson(true);
    const hasRemaining=id==='multiplicacao'||id==='nucleo';
    assert.equal(Boolean(nodes['planet-video'].open),hasRemaining);
    if(hasRemaining){
      const tabs=nodes['.video-parts'].children;
      const next=watched[0]===1?1:0;
      assert.equal(tabs[next].attrs['aria-pressed'],'true');
      await nodes['.video-action'].onclick();
    }
    assert.equal(state().quiz.step,0);
    assert.equal(nodes.answers.children.length,4);
  }
});

test('a lua permite pular o vídeo e concluir sem reforço ou segunda tentativa',async()=>{
  const {NexusClient,applyNexusJourney}=require('../dist/nexus-client.js');
  const ws=[world('soma',15)],client=new NexusClient();
  const moon={id:'lunar',number:1,title:'Lua dos Números',responses:[],questions:Array.from({length:7},(_,i)=>({
    id:'q'+i,version:'v1',position:i+1,difficulty:i<3?'medium':'hard',prompt:'Quanto?',choices:[{id:'a',text:'1'},{id:'b',text:'2'}]
  }))};
  client.session={student:{role:'student'}};
  client.journey={moon,planets:{soma:{attempt:null,completed:false}}};
  client.refresh=()=>client.state=applyNexusJourney(client.journey,ws,{});
  client.request=async(path,body)=>{
    assert.equal(body.planetId,'lua-soma');
    if(path==='/answers'){
      assert.equal(body.attemptId,moon.id);
      moon.responses.push({questionId:body.questionId,choiceId:body.choiceId,correct:false});
      if(moon.responses.length===7)moon.result={correct:0,total:7,points:0,credits:0};
    }else assert.equal(path,'/attempts');
    return client.journey;
  };
  client.refresh();
  const app=setup(new Map(),{nexus:client,worlds:ws}),{ctx,nodes}=app;
  await ctx.openMoonLesson();
  assert.equal(nodes['planet-video'].open,true);
  assert.equal(nodes['.video-action'].disabled,false);
  await nodes['.video-action'].onclick();
  for(let i=0;i<7;i++){
    assert.equal(app.state().quiz.step,i);
    await ctx.answer('1',nodes.answers.children[0]);
    assert.equal(nodes['planet-video'].open,false);
    app.next();
  }
  assert.equal(nodes['lesson-result-count'].textContent,'0 de 7 acertos');
  assert.equal(nodes.next.textContent,'Concluir');
  assert.equal(app.state().solved[0],0);
  app.review();assert.equal(app.state().quiz.answered,true);
});

test('alunos com liberação, ADM e professor podem ocultar o gabarito sem alterar a escolha nem a revisão',async()=>{
  const {NexusClient,applyNexusJourney}=require('../dist/nexus-client.js');
  for(const [role,open] of [['teacher',false],['admin',false],['student',false],['dev',true],['student',true]]){
    const visible=role==='teacher'||role==='admin'||role==='student'&&open;
    const client=new NexusClient(),ws=[world('soma',15)];
    const questions=Array.from({length:15},(_,i)=>({
      id:'q'+i,version:'v1',position:i+1,difficulty:['easy','medium','hard'][Math.floor(i/5)],
      prompt:'Quanto?',choices:[{id:'a',text:'1'},{id:'b',text:'2'}],correctChoiceId:'b'
    }));
    const attempt={id:'a1',number:1,responses:[],questions};
    client.session={student:{role}};
    client.journey={canViewAnswerKey:open,planets:{soma:{attempt,completed:false}}};
    client.refresh=()=>client.state=applyNexusJourney(client.journey,ws,{});
    client.refresh();
    const {ctx,nodes,state}=setup(new Map(),{nexus:client,worlds:ws});
    ctx.openLesson(true);await nodes['.video-action'].onclick();
    const toggle=nodes['answer-key'],marks=()=>nodes.answers.children.map(b=>b.dataset.key);
    assert.equal(toggle.hidden,!visible);
    if(!visible){
      toggle.emit('click');assert.deepEqual(marks(),[undefined,undefined]);
      continue;
    }
    assert.deepEqual(marks(),['wrong','right']);
    assert.deepEqual(nodes.answers.children.map(b=>b.attrs['aria-description']),['Resposta incorreta','Resposta correta']);
    assert.equal(state().quiz.selected,null);
    nodes.answers.children[0].emit('click');
    toggle.emit('click');
    assert.equal(toggle.attrs['aria-pressed'],'false');
    assert.deepEqual(marks(),[undefined,undefined]);
    assert.equal(state().quiz.selected.button,nodes.answers.children[0]);
    toggle.emit('click');assert.deepEqual(marks(),['wrong','right']);
    attempt.responses.push({questionId:'q0',choiceId:'a',correct:false});
    ctx.mergeSavedProgress(client.refresh());state().quiz.review=true;ctx.question();
    assert.deepEqual(marks(),['wrong','right']);
    assert.equal(nodes.answers.children[0].attrs['aria-pressed'],'true');
    assert.ok(nodes.answers.children.every(b=>b.disabled));
    state().quiz.review=false;
    attempt.practice={...questions[0],id:'reforco',correctChoiceId:'a'};
    ctx.question();assert.deepEqual(marks(),['right','wrong']);
    if(role==='student'){
      client.journey.canViewAnswerKey=false;
      ctx.showAnswer({choiceIndex:0,correct:true});
      assert.equal(toggle.hidden,true);
      assert.deepEqual(marks(),[undefined,undefined]);
      assert.equal(nodes.answers.children[1].attrs['aria-description'],'');
      toggle.emit('click');assert.deepEqual(marks(),[undefined,undefined]);
    }
  }
});

function finalResult(role='student',passed=true,reduced=false){
  const final=world('final',32),correct=passed?23:22;
  final.serverManaged=true;
  final.serverResult={total:32,correct,finished:true,passed,required:23,points:passed?144:0,credits:passed?71:0};
  const state={completed:[true,passed],solved:[15,32],responses:[answers(15,15),answers(32,correct)],attempts:[0,0]};
  const nexus={session:{student:{role}},state,track(){},journey:{planets:{final:{attempt:{questions:final.perguntas.map(()=>({part:1}))}}}}};
  nexus.firstOvniVisit=async event=>{
    assert.equal(event,'reveal');
    const first=!nexus.journey.seen;
    nexus.journey.seen=true;
    return first;
  };
  const app=setup(new Map(),{nexus,worlds:[world('soma',15),final]});
  const {ctx,nodes}=app,events=[],frames=[];
  const dialog=nodes['ovni-recompensa'],stage=new Element(),canvas=new Element(),backup=new Element();
  let now=0,draw,resize;
  dialog.querySelector=()=>stage;
  dialog.showModal=()=>{assert.equal(nodes.quiz.open,false);events.push('reveal');dialog.open=true;};
  dialog.classList.remove=(...classes)=>classes.forEach(name=>dialog.classes.delete(name));
  Object.assign(stage,{clientWidth:240,clientHeight:120,querySelectorAll:()=>[canvas,backup]});
  canvas.getContext=()=>null;
  backup.getContext=()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:frame=>frames.push(frame.data.slice())
  });
  Object.assign(ctx,{devicePixelRatio:1,window:{devicePixelRatio:1},performance:{now:()=>now},
    matchMedia:()=>({matches:reduced,addEventListener(){},removeEventListener(){}}),
    ResizeObserver:class{constructor(fn){resize=fn;}observe(){}disconnect(){resize=null;}},
    requestAnimationFrame:fn=>{draw=fn;return 1;},cancelAnimationFrame(){draw=null;},
    scene:{current:1,setView:(...args)=>events.push(args),setPaused:value=>events.push(value?'pause':'resume')},
    labelSizes:null,nav(){},switchView:view=>events.push(view),refreshMapLabels(){},showGalaxy:i=>events.push(['galaxy',i])});
  vm.runInContext(game.slice(game.indexOf('function showSystemMap('),game.indexOf('function refreshMapLabels(')),ctx);
  // Use the game's 3D meshes and software renderer, even on machines without WebGL.
  for(const file of ['modelos','asteroide','raster','superficies','espaco']){
    vm.runInContext(fs.readFileSync(path.join(root,file+'.js'),'utf8'),ctx);
  }
  vm.runInContext('active=1;openLesson(true)',ctx);
  assert.ok(!dialog.open);assert.doesNotMatch(nodes.feedback.textContent,/OVNI/);
  return {...app,dialog,events,frames,stage,resize:()=>resize(),
    finish:()=>nodes.next.events.click[0].fn(),
    frame(ms){now=ms;const fn=draw;draw=null;fn?.(ms);},
    dismiss(value=''){dialog.returnValue=value;dialog.close();dialog.onclose();}};
}

test('only Concluir etapa after passing the entire first system as a student reveals the OVNI',async()=>{
  for(const role of ['teacher','admin']){
    const staff=finalResult(role);
    await staff.finish();assert.deepEqual(staff.events,[['galaxy',1]]);
  }
  const failed=finalResult('student',false);
  assert.equal(failed.nodes.next.textContent,'Tentar aula novamente');
  failed.ctx.closeQuiz(true);assert.deepEqual(failed.events,[]);
  const back=finalResult();
  back.nodes['close-quiz'].emit('click');assert.deepEqual(back.events,[]);
  const review=finalResult();
  review.review();assert.equal(review.state().quiz.review,true);assert.deepEqual(review.events,[]);
});

test('the solar map appears before the OVNI banks and approaches, then resumes without changing the score',async()=>{
  const app=finalResult(),{dialog,nodes,events,frames}=app;
  assert.equal(nodes.next.textContent,'Concluir etapa');
  assert.equal(nodes['lesson-result-points'].textContent,'+144');
  const before=JSON.stringify(app.state().responses);
  await app.finish();await app.finish();
  assert.deepEqual(events,['map',['map',1,true],'pause','reveal']);
  assert.ok(nodes.universo.classes.has('ovni-reveal'));
  app.frame(0);app.frame(350);assert.equal(frames.length,0);
  app.frame(600);const far=dialog.renderer.solid[0].center;
  app.frame(1330);const turn=dialog.renderer.solid[0].center;
  assert.ok(far[0]>0&&turn[0]<0);assert.ok(!dialog.classes.has('arrived'));
  app.frame(2160);app.frame(3150);
  const pixels=frame=>frame.reduce((n,v,i)=>n+Number(i%4===3&&v>64),0);
  assert.ok(pixels(frames[0])>0);
  assert.ok(pixels(frames[2])>pixels(frames[1])&&pixels(frames[1])>pixels(frames[0]));
  assert.notDeepEqual(frames[3],frames[2]);
  assert.ok(dialog.classes.has('arrived'));
  app.dismiss();app.frame(4000);
  assert.equal(frames.length,4);assert.equal(events.at(-1),'resume');
  assert.ok(!nodes.universo.classes.has('ovni-reveal')&&nodes['mapa-title'].focused);
  assert.deepEqual(app.travel,[]);assert.equal(JSON.stringify(app.state().responses),before);
  // Re-enter the same completed challenge. Only the regular map should appear.
  events.length=0;
  vm.runInContext('view="home";openLesson(true)',app.ctx);
  await app.finish();
  assert.deepEqual(events,['map',['map',1,true]]);
  assert.equal(dialog.open,false);
});

test('double clicking Concluir etapa cannot request a second reveal while the first is pending',async()=>{
  const app=finalResult();
  let requests=0,resolve;
  app.ctx.MathNexusConnection.firstOvniVisit=()=>new Promise(done=>{requests++;resolve=done;});
  const pending=app.finish();await app.finish();app.review();
  assert.equal(requests,1);assert.equal(app.nodes.next.disabled,true);
  assert.equal(app.state().quiz.screen,'result');assert.deepEqual(app.events,[]);
  resolve(false);await pending;
  assert.equal(app.nodes.next.disabled,false);
  assert.deepEqual(app.events,['map',['map',1,true]]);
});

test('reduced motion shows the OVNI immediately, redraws on resize and offers the workshop flight',async()=>{
  const app=finalResult('student',true,true);
  await app.finish();
  app.frame(0);assert.ok(app.dialog.classes.has('arrived'));
  app.frame(1000);assert.equal(app.frames.length,1);
  app.stage.clientWidth=180;app.resize();app.frame(1100);
  assert.equal(app.dialog.renderer.w,180);assert.equal(app.frames.length,2);
  app.dismiss('workshop');
  assert.equal(app.events.at(-1),'resume');assert.deepEqual(app.travel,[[1,2]]);
});

function trainingLesson(role,moon){
  const state={solved:[4,0],responses:[answers(4,3),[]],completed:[false,false],attempts:[1,0]};
  const nexus={session:{student:{role}},state,journey:{planets:{}}};
  const app=setup(new Map(),{nexus});
  app.ctx.PLANET_ONE_QUESTIONS=[];
  for(const file of ['atividades.js','atividades-ilustracoes.js','etapa2.js']){
    vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),app.ctx);
  }
  app.ctx.trainingWorlds=moon?[{moons:[moon]}]:[];
  vm.runInContext('training=new StagePractice(trainingWorlds,()=>{});',app.ctx);
  app.ctx.openTraining({id:'e2-local',nome:'Treino local',activities:['comprimento','perimetro','area']},()=>app.exited=true);
  return app;
}

test('Stage two reuses the lesson screen and restricts answer markers to teachers and admins',()=>{
  for(const role of ['teacher','admin','student']){
    const app=trainingLesson(role),{nodes}=app;
    assert.equal(nodes.quiz.open,true);
    assert.equal(nodes['activity-breadcrumb'].textContent,'· Etapa 2 · Treino local');
    assert.equal(nodes['quiz-progress'].textContent,'Questão 1 de 3');
    assert.equal(nodes['activity-track'].attrs['aria-valuemax'],'3');
    assert.match(nodes['activity-diagram'].innerHTML,/<svg /);
    assert.ok(nodes['activity-figure'].attrs['aria-label']);
    const options=nodes.answers.children;
    assert.deepEqual(options.map(b=>b.firstElementChild.textContent),['A','B','C','D']);
    assert.equal(nodes['confirm-answer'].disabled,true);
    const [,choices,key]=app.state().quiz.round.perguntas[0];
    assert.equal(nodes['answer-key'].hidden,role==='student');
    options.forEach((b,i)=>assert.equal(b.dataset.key,role==='student'?undefined:choices[i]===key?'right':'wrong'));
    nodes['answer-key'].emit('click');
    assert.ok(options.every(b=>!b.dataset.key));
    nodes.quiz.emit('cancel');
    assert.equal(app.exited,true);
    assert.equal(nodes.quiz.open,false);
  }
});

test('Stage two allows retries and reviews first answers without changing official progress',()=>{
  const app=trainingLesson('student'),{nodes}=app;
  const {round}=app.state().quiz;
  const [,first,key]=round.perguntas[0];
  const wrong=first.findIndex(choice=>choice!==key);
  app.submit(wrong);
  assert.equal(nodes.next.textContent,'Tentar de novo');
  assert.ok(!nodes.answers.children.some(b=>b.classes.has('right')));
  app.next();
  assert.equal(app.state().quiz.step,0);
  for(const [,choices,answer] of round.perguntas){
    app.submit(choices.indexOf(answer));
    app.next();
  }
  assert.deepEqual(app.shown,['wrong','right','right','right']);
  assert.equal(nodes['lesson-result-score'].textContent,'66%');
  assert.equal(nodes['lesson-result-count'].textContent,'2 de 3 acertos');
  assert.match(nodes.feedback.textContent,/Treino sem pontos/);
  app.review();
  assert.ok(nodes.answers.children[wrong].classes.has('wrong'));
  for(const button of nodes.answers.children)assert.equal(button.disabled,true);
  for(let i=0;i<round.perguntas.length;i++)app.next();
  assert.equal(nodes.next.textContent,'Concluir');
  app.next();
  assert.equal(app.exited,true);
  assert.equal(app.state().quiz,null);
  assert.deepEqual(app.state().solved,[4,0]);
  assert.deepEqual(app.state().responses,[answers(4,3),[]]);
  assert.equal(app.storage.size,0);
});

for(const site of [
  {id:'e2-reta',nome:'Ao infinito e além'},
  {id:'e2-formas',nome:'Meu projeto de papel'},
  {id:'e2-medidas',nome:'Ao redor e dentro das figuras'},
  {id:'e3-p1',nome:'Adicionando muitas vezes',stage:3,moons:[]},
  {id:'e3-p2',nome:'Distribuir ou agrupar, vamos tentar?',stage:3,moons:[]},
  {id:'e3-p3',nome:'Comidas, bebidas e medidas',stage:3,moons:[]},
  {id:'e3-p4',nome:'Jogando dados',stage:3,moons:[]},
  {id:'e3-p3-l2',label:'Medidas de capacidade',stage:3},
  {id:'e3-final',nome:'Desafio final',stage:3,final:true,moons:[]},
  {id:'e2-malha',label:'Área e perímetro'},
  {id:'e2-final',nome:'Desafio final',final:true}
])
test((site.nome||site.label)+' resumes, displays server rewards and never falls back on an error',async()=>{
  const size=site.label?7:site.final?(site.stage===3?32:28):15;
  const [points,credits]=site.label?[60,30]:site.final?(size===32?[194,96]:[193,96]):[93,46];
  const app=trainingLesson('student',site.label?site:null),{ctx,nodes}=app;
  nodes.quiz.emit('cancel');
  const stage=site.stage||2,field=stage===3?'stageThree':'stageTwo';
  if(stage===3){
    ctx.trainingWorlds=site.label?[{id:'e3-p3',moons:[site]}]:[site];
    vm.runInContext('training=new StagePractice(trainingWorlds,()=>{},{},3);',ctx);
  }
  nodes.universo.classList.toggle=(name,on)=>on?nodes.universo.classes.add(name):nodes.universo.classes.delete(name);
  ctx.document.createElementNS=()=>new Element();
  vm.runInContext(fs.readFileSync(path.join(root,'mapas.js'),'utf8'),ctx);
  const requests=[];
  const questions=Array.from({length:size},(_,i)=>({
    id:(site.label?(stage===3?'e3-p3':'e2-medidas'):site.id)+'-q'+i,story:'A sonda avançou.',prompt:'Qual é a marca?',
    ...(site.final?{position:i+1,part:Math.floor(i/4)+1,difficulty:['easy','easy','medium','hard'][i%4]}:{}),
    choices:['12','15','18','21'].map((text,i)=>({id:'c'+i,text})),
    art:{type:'tempo',w:420,h:130,alt:'Uma reta.',items:[['t',200,64,'?',20,'#17294D']]}
  }));
  let unavailable=true,exits=0,result=null;
  const responses=[];
  const progress=()=>({credits:29+(result?.credits||0),[field]:{[site.id]:{
    roundId:'visit',number:1,total:size,answered:responses.length,result
  }}});
  ctx.MathNexusConnection.request=async(path,body)=>{
    requests.push([path,body]);
    if(unavailable)throw new Error('Banco indisponível.');
    assert.equal(body.planetId,site.id);
    if(path==='/training')return {id:site.id,stage,roundId:'visit',number:1,questions,responses,result,...progress()};
    assert.equal(path,'/training-answer');
    assert.equal(body.questionId,questions[responses.length].id);
    const correct=body.choiceId==='c2';
    responses.push({choiceId:body.choiceId,correct});
    if(responses.length===size)result={correct:size-1,total:size,passed:true,points,credits};
    return {correct,result,...progress()};
  };
  await ctx.openTraining(site,()=>exits++);
  assert.equal(exits,1);assert.equal(nodes.quiz.open,false);assert.equal(app.state().quiz,null);
  unavailable=false;
  await ctx.openTraining(site,()=>exits++);
  assert.equal(nodes['quiz-progress'].textContent,'Questão 1 de '+size);
  assert.equal(nodes['activity-breadcrumb'].textContent,'· Etapa '+stage+' · '+(site.nome||site.label));
  assert.equal(nodes['activity-story'].textContent,questions[0].story);
  assert.equal(nodes.question.textContent,questions[0].prompt);
  assert.equal(nodes['activity-diagram'].children[0].attrs['aria-label'],'Uma reta.');
  assert.equal(nodes['answer-key'].hidden,true);
  assert.ok(app.state().quiz.round.perguntas.every(q=>q[2]===null));
  const submit=async i=>{const b=nodes.answers.children[i];b.emit('click');await ctx.answer(null,b);};
  unavailable=true;await submit(2);assert.equal(nodes['confirm-answer'].disabled,false);
  assert.equal(app.state().quiz.round.responses.length,0);
  unavailable=false;await submit(0);
  assert.equal(requests.at(-1)[1].questionId,questions[0].id);
  assert.equal(requests.at(-1)[1].choiceId,'c0');
  assert.equal(nodes.next.textContent,'Próximo desafio');
  nodes.quiz.emit('cancel');
  await ctx.openTraining(site,()=>exits++);
  assert.equal(nodes['quiz-progress'].textContent,'Questão 2 de '+size);
  for(let i=1;i<size;i++){
    if(site.final&&i===4)assert.equal(nodes['activity-title'].textContent,stage===3?'Problemas de multiplicação':'Cálculos na reta numérica');
    if(site.final&&i===size-1)assert.equal(nodes['activity-title'].textContent,stage===3?'Tabelas e gráficos':'Área e perímetro');
    await submit(2);app.next();
  }
  assert.equal(nodes['lesson-result-points'].textContent,'+'+points);
  assert.equal(nodes['lesson-result-credits'].textContent,'+'+credits);
  assert.equal(ctx.MathNexusConnection.journey.credits,29+credits);
  assert.equal(ctx.MathNexusConnection.journey[field][site.id].answered,size);
  assert.equal(nodes.feedback.textContent,'');
  assert.equal(nodes.next.textContent,'Concluir');
  app.next();
  await ctx.openTraining(site,()=>exits++);
  assert.equal(app.state().quiz.screen,'result');
  assert.equal(requests.filter(([p])=>p==='/training-answer').length,size+1);
  assert.equal(nodes['lesson-result-count'].textContent,(size-1)+' de '+size+' acertos');
  app.review();assert.ok(nodes.answers.children[0].classes.has('wrong'));
  assert.deepEqual(app.state().solved,[4,0]);assert.equal(app.storage.size,0);
});

for(const [site,part,src] of [
  [{id:'e2-reta',nome:'Ao infinito e além'},3,'reta-3'],
  [{id:'e2-malha',label:'Área e perímetro'},1,'medidas-2']
])
test(site.id+' shows the assigned lesson, saves completion and resumes at the next question or result',async()=>{
  const app=trainingLesson('student',site.label?site:null),{ctx,nodes}=app;
  nodes.quiz.emit('cancel');
  nodes.universo.classList.toggle=()=>{};
  ctx.document.createElementNS=()=>new Element();
  vm.runInContext(fs.readFileSync(path.join(root,'mapas.js'),'utf8'),ctx);
  const size=site.label?7:15,answers=site.label?6:1;
  const questions=Array.from({length:size},(_,i)=>({
    id:'q'+i,story:'A nave avançou.',prompt:'Onde ela parou?',
    choices:['2','3','4','5'].map(text=>({id:'c'+text,text})),
    art:{type:'tempo',w:420,h:130,alt:'Reta.',items:[['t',200,64,'?',20,'#17294D']]}
  }));
  const responses=questions.slice(0,answers).map((_,i)=>({choiceId:'c2',correct:i!==0}));
  let scheduled,saves=0;
  ctx.setTimeout=(callback,delay)=>{assert.equal(delay,1900);scheduled=callback;};
  ctx.MathNexusConnection.request=async(path,body)=>{
    if(path==='/training')return {id:site.id,stage:2,roundId:'visit',number:1,questions,responses,watched:[],videoDue:0};
    if(path==='/training-answer')return {correct:false,result:null,watched:[],videoDue:part};
    assert.equal(path,'/lesson-video');
    assert.deepEqual({...body},{planetId:site.id,roundId:'visit',checkpoint:part,part});
    saves++;
    return {watched:[part],videoDue:0,result:site.label?{correct:5,total:7,passed:true,points:50,credits:25}:null};
  };
  await ctx.openTraining(site,()=>{});
  const b=nodes.answers.children[0];b.emit('click');await ctx.answer(null,b);
  assert.equal(app.state().quiz.answered,true);
  scheduled();
  const modal=vm.runInContext('planetVideo',ctx);
  assert.equal(modal.player.src,'assets/videoaula-'+src+'.mp4');
  assert.equal(modal.locked,true);
  assert.equal(modal.action.disabled,true);
  await modal.action.onclick();
  assert.equal(modal.dialog.open,true);
  Object.assign(modal.player,{duration:140,played:{length:1,start:()=>0,end:()=>140}});
  modal.player.emit('ended');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(saves,1);
  await modal.action.onclick();
  assert.equal(modal.dialog.open,false);
  if(site.label){
    assert.equal(app.state().quiz.screen,'result');
    assert.equal(nodes['lesson-result-credits'].textContent,'+25');
  }else{
    assert.equal(nodes['quiz-progress'].textContent,'Questão 3 de 15');
    nodes.answers.children[1].emit('click');
    nodes['final-videos'].emit('click');
    assert.equal(modal.dialog.open,true);
    await modal.action.onclick();
    assert.equal(nodes.answers.children[1].attrs['aria-pressed'],'true');
  }
});

test('a failed connected planet shows zero earnings and can retry only from the saved failed result',async()=>{
  const app=trainingLesson('student'),{ctx,nodes}=app;
  nodes.quiz.emit('cancel');
  nodes.universo.classList.toggle=()=>{};
  ctx.document.createElementNS=()=>new Element();
  vm.runInContext(fs.readFileSync(path.join(root,'mapas.js'),'utf8'),ctx);
  const site={id:'e2-reta',nome:'Ao infinito e além'};
  const questions=Array.from({length:15},(_,i)=>({
    id:'e2-reta-q'+i,story:'A nave avançou.',prompt:'Em que número parou?',
    choices:['2','3','4','5'].map(text=>({id:'c'+text,text})),
    art:{type:'tempo',w:420,h:130,alt:'Reta.',items:[['t',200,64,'?',20,'#17294D']]}
  }));
  ctx.MathNexusConnection.request=async(path,body)=>{
    assert.equal(path,'/training');
    if(body.retry){
      assert.equal(body.previousRoundId,'first');
      return {id:site.id,stage:2,roundId:'second',number:2,questions,responses:[]};
    }
    return {id:site.id,stage:2,roundId:'first',number:1,questions,
      responses:questions.map((_,i)=>({choiceId:'c2',correct:i<10})),
      result:{correct:10,total:15,required:11,passed:false,points:0,credits:0}};
  };
  await ctx.openTraining(site,()=>{});
  assert.equal(nodes['lesson-result-points'].textContent,'0');
  assert.equal(nodes['lesson-result-credits'].textContent,'0');
  assert.equal(nodes.next.textContent,'Tentar aula novamente');
  assert.match(nodes.feedback.textContent,/11 de 15/);
  app.next();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(app.state().quiz.round.roundId,'second');
  assert.equal(nodes['quiz-progress'].textContent,'Questão 1 de 15');
  assert.equal(nodes.next.disabled,false);
});
