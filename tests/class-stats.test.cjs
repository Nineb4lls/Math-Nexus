'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname,'../dist',name+'.js'),'utf8');

test('o painel da equipe pausa apenas a cena visível e retoma ao fechar o diálogo', () => {
  const game=read('jogo');
  const watch=game.slice(game.indexOf('function watchClassStats('),game.indexOf('const destinations='));
  for(const visible of [true,false]){
    let changed;
    const log=[];
    const record=name=>({setPaused:value=>log.push([name,value])});
    const root={classList:{toggle:(name,value)=>log.push([name,value])}};
    const dialog={open:false},exterior={visible,...record('galaxy')};
    const watchClassStats=vm.runInNewContext(watch+'\nwatchClassStats',{
      scene:visible?undefined:record('map'),sound:record('sound'),
      MutationObserver:class{
        constructor(fn){changed=fn;}
        observe(node,options){assert.equal(node,dialog);assert.equal(options.attributeFilter[0],'open');}
      }
    });
    watchClassStats(dialog,root,exterior);
    assert.deepEqual(log,[]);
    for(const open of [true,false]){
      dialog.open=open;changed();
      assert.deepEqual(log.splice(0),[['class-stats-active',open],[visible?'galaxy':'map',open],['sound',open]]);
    }
  }
});

test('mapa mantém a rotação e não avança o relógio durante o ranking', () => {
  const noop=()=>{};
  const proto=vm.runInNewContext(read('espaco')+'\nStarJourney.prototype',{
    document:{hidden:false},window:{devicePixelRatio:1},requestAnimationFrame:noop,cancelAnimationFrame:noop,
    mul3:noop,rotX:noop,rotY:noop,rotZ:noop
  });
  const frames=[],steps=[];
  const scene=Object.assign(Object.create(proto),{
    lastTime:120,displayDensity:1,planets:{ready:true,adapt:noop},
    mapRotation:[1,2,3],clock:35,orbitalTime:5,
    resize:noop,render(){frames.push([this.paused,this.orbitalTime]);},
    update(dt){steps.push(dt);this.orbitalTime+=dt;}
  });
  scene.setPaused(true);
  scene.tick(4000);scene.tick(10500);
  assert.deepEqual(steps,[]);
  assert.deepEqual(frames,[[true,5]]);
  scene.setPaused(false);
  scene.tick(22000);scene.tick(22050);
  assert.deepEqual(steps,[0,.05]);
  assert.deepEqual(scene.mapRotation,[1,2,3]);
  assert.equal(scene.orbitalTime,5.05);
});

test('galáxia para o desenho sem reiniciar a manobra, inclusive após redimensionar', () => {
  const stop=[],start=[];
  const context=vm.createContext({document:{hidden:false},cancelAnimationFrame:id=>stop.push(id),
    requestAnimationFrame:fn=>start.push(fn)});
  const volume=vm.runInContext(read('galaxia-volume')+'\nGalacticVolume.prototype',context);
  const exterior=vm.runInContext(read('nave-galactica')+'\nGalaxyExterior.prototype',context);
  const sky=Object.assign(Object.create(exterior),{
    volume:Object.assign(Object.create(volume),{visible:true,elapsed:3,pending:{time:4}}),
    visible:true,frame:44,parkingTime:.5,lastDraw:50
  });
  sky.setPaused(true);sky.requestDraw();sky.render(15000);
  assert.equal(sky.volume.pending,null);
  assert.deepEqual(stop,[44]);assert.deepEqual(start,[]);
  sky.setPaused(false);
  assert.equal(sky.lastDraw,0);assert.equal(sky.parkingTime,.5);
  assert.equal(sky.volume.elapsed,3);assert.equal(sky.volume.visible,true);
  assert.equal(start.length,1);
});

test('som respeita a preferência e a visibilidade ao sair do desempenho', () => {
  const document={hidden:false};
  const proto=vm.runInNewContext(read('som')+'\nJourneyAudio.prototype',{document});
  const changes=[];
  const audio=Object.assign(Object.create(proto),{enabled:true,started:true,
    pause:()=>changes.push('pause'),play:()=>changes.push('play')});
  audio.setPaused(true);audio.setPaused(false);
  assert.deepEqual(changes.splice(0),['pause','play']);
  audio.enabled=false;
  audio.setPaused(true);audio.setPaused(false);
  assert.deepEqual(changes.splice(0),['pause']);
  document.hidden=true;audio.enabled=true;
  audio.setPaused(true);audio.setPaused(false);
  assert.ok(!changes.includes('play'));
});

test('a busca por nome mantém o resumo da turma e a troca de turma limpa a pesquisa', () => {
  const document={createElement:()=>({classList:{toggle(){}},dataset:{},insertCell:()=>({append(){}})})};
  const mount=vm.runInNewContext(read('ranking')+'\nmountClassBoard',{document});
  const fields={input:{value:'',addEventListener(type,fn){this[type]=fn;}},
    tbody:{replaceChildren(...rows){this.count=rows.length;}},select:{value:'a'}};
  const find=selector=>fields[selector]??={};
  const board=mount({querySelector:find},String);
  board.update([{name:'José',points:80,position:1},{name:'Ana',points:0}],80,1);
  assert.equal(find('[data-scored]').textContent,'1 de 2 · 50%');
  assert.equal(find('[data-average]').textContent,'40');
  fields.input.value='jose';fields.input.input();
  assert.equal(fields.tbody.count,1);
  assert.equal(find('[data-total]').textContent,'80');
  fields.input.value='ausente';fields.input.input();
  assert.equal(find('table').hidden,true);
  fields.select.value='b';board.clear();board.update([],0,0);
  assert.equal(fields.input.value,'');
  assert.equal(find('[data-count]').textContent,'Turma sem estudantes');
  assert.equal(find('[data-total]').textContent,'0');
});
