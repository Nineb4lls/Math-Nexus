'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');

function system(){
  const ctx=vm.createContext({PLANET_ONE_QUESTIONS:[{choices:[1],correct:0}],IDENTITY3:[1,0,0,0,1,0,0,0,1],PLANET_ONE_VERSION:'test',TAU:2*Math.PI,
    limit:(x,a,b)=>Math.min(b,Math.max(a,x)),mix:(a,b,t)=>a+(b-a)*t});
  for(const filename of ['planetas','sistema','galaxia','etapa2']){
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',filename+'.js'),'utf8'),ctx,{filename});
  }
  return vm.runInContext(`({
    first:WORLDS,second:SECOND_SYSTEM_WORLDS,selectSolarSystem,galaxyStageStates,TransferRoute,
    practiceRound,clearPassage,SolarChart,snapshot:()=>({bodies:DESTINATIONS,orbits:ORBITS,dock:WORKSHOP_INDEX,sun:SOL})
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
