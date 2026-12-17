const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
function element(){
  return {classList:{add(){},remove(){}},setAttribute(){},pause(){},after(){},replaceChildren(){},
    append(child){this.firstElementChild=child;},addEventListener(name,callback){this[name]=callback;},
    querySelector:element,showModal(){this.open=true;},close(){this.open=false;}};
}
for(const planet of ['multiplicacao','divisao','nucleo','final']){
  test(planet+' apenas a aula indicada desbloqueia o botão',async()=>{
    const ctx={document:{createElement:element,getElementById:element},nexus:null};
    const player=vm.runInNewContext(fs.readFileSync(require.resolve('../dist/videoaula.js'),'utf8')+';new PlanetVideo()',ctx);
    for(const due of planet==='final'?[7,8]:[1,2]){
      let saved=0;
      player.show(planet,true,()=>{},{due,onWatched:i=>{saved=i;}});
      player.select(due===1?1:0);
      assert.equal(player.buttons.filter(b=>!b.hidden).length,1);
      const video=player.players[due-1];
      assert.equal(player.player,video);
      video.duration=180;
      video.played={length:1,start:()=>0,end:()=>125};
      video.ended();
      assert.equal(saved,0);
      assert.ok(player.action.disabled);
      video.played.end=()=>180;
      video.ended();
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(saved,due);
      assert.equal(player.action.disabled,false);
      await player.action.onclick();
      assert.equal(player.dialog.open,false);
    }
  });
}

test('pular a aula obrigatória de uma matéria informa a parte certa sem registrar exibição',async()=>{
  for(const planet of ['soma','multiplicacao','final']){
    const ctx={document:{createElement:element,getElementById:element},nexus:null};
    const modal=vm.runInNewContext(fs.readFileSync(require.resolve('../dist/videoaula.js'),'utf8')+';new PlanetVideo()',ctx);
    const due=planet==='soma'?0:planet==='final'?8:2;
    const calls=[],watched=[];
    modal.show(planet,true,(part,skip)=>calls.push({part,skip}),{due,canSkip:true,...(due?{onWatched:i=>watched.push(i)}:{})});
    assert.equal(modal.action.textContent,'Pular vídeo');assert.equal(modal.action.disabled,false);
    await modal.action.onclick();
    assert.deepEqual(calls,[{part:due||1,skip:true}]);assert.deepEqual(watched,[]);
    assert.equal(modal.dialog.open,false);
    modal.show(planet,true,()=>calls.push(false),{due});
    await modal.action.onclick();assert.equal(calls.length,1);assert.equal(modal.action.disabled,true);
  }
});

test('aula única só registra a exibição completa e grava antes de continuar',async()=>{
  for(const planet of ['soma','subtracao']){
    for(const required of [false,true]){
      const ctx={document:{createElement:element,getElementById:element},nexus:null};
      const modal=vm.runInNewContext(fs.readFileSync(require.resolve('../dist/videoaula.js'),'utf8')+';new PlanetVideo()',ctx);
      const saved=[];
      modal.show(planet,required,()=>{},{due:required?1:0,onWatched:part=>saved.push(part)});
      assert.equal(modal.group.hidden,true);
      const v=modal.player;
      v.duration=180;
      v.played={length:1,start:()=>0,end:()=>90};
      v.ended();
      assert.deepEqual(saved,[]);
      assert.equal(modal.action.disabled,required);
      v.played.end=()=>180;
      v.ended();
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(modal.action.disabled,false);
      assert.equal(modal.failedSave,false);
      v.ended();assert.deepEqual(saved,[1]);
      await modal.action.onclick();
      assert.equal(modal.dialog.open,false);
    }
  }
});

test('a segunda aula continua disponível e uma aula já vista pode ser revista por escolha',async()=>{
  const ctx={document:{createElement:element,getElementById:element},nexus:null};
  const modal=vm.runInNewContext(fs.readFileSync(require.resolve('../dist/videoaula.js'),'utf8')+';new PlanetVideo()',ctx);
  const saved=[];
  modal.show('divisao',false,()=>{},{watched:[1],onWatched:i=>saved.push(i)});
  assert.equal(modal.player,modal.players[1]);
  assert.ok(modal.buttons[0].firstElementChild.textContent.startsWith('✓'));
  modal.select(0);
  const v=modal.player;
  v.duration=180;v.played={length:1,start:()=>0,end:()=>180};
  v.ended();assert.deepEqual(saved,[]);
  await modal.action.onclick();
  modal.show('divisao',true,()=>{},{due:2,watched:[1],onWatched:i=>saved.push(i)});
  modal.select(0);assert.equal(modal.player,modal.players[1]);
  assert.equal(modal.action.disabled,true);
  Object.assign(modal.player,{duration:180,played:v.played});
  modal.player.ended();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(saved,[2]);assert.equal(modal.action.disabled,false);
});
