'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=['modelos.js','ovni.js'].map(f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8')).join('\n');
function preview(){
  let now=0;
  const reduced={matches:false};
  const api=vm.runInNewContext(source+'\n({ovniGeometry,submitOvni,IDENTITY3,VERTEX_SIZE})',{
    performance:{now:()=>now},matchMedia:()=>reduced,MATERIAL:{ship:1},mix:(a,b,t)=>a+(b-a)*t
  });
  const renderer={glow(){this.transparent.push({});}};
  const command={orientation:api.IDENTITY3,center:[0,.1,-5],size:1,thrust:.25};
  const frame=(model,gear=0)=>{
    now+=50;renderer.solid=[];renderer.transparent=[];
    api.submitOvni(renderer,model,command,.3,gear,0,0,null);
    return renderer.solid;
  };
  return {...api,frame,reduced,renderer};
}
test('a pintura fica parada ao redesenhar e o teste de voo retoma o giro',()=>{
  const {frame,renderer,ovniGeometry}=preview(),ship=ovniGeometry(false,'solar');
  renderer.ovniPaused=true;
  const start=frame(ship),edit=frame(ship);
  assert.deepEqual(edit,start);
  renderer.ovniPaused=false;
  const flight=frame(ship);
  for(const i of [0,1])assert.notDeepEqual(flight[i].orientation,start[i].orientation);
  renderer.ovniPaused=true;
  assert.deepEqual(frame(ship),flight);
});
test('as duas versões do OVNI usam índices válidos e 16 luzes na faixa',()=>{
  const {ovniGeometry,VERTEX_SIZE}=preview();
  for(const polished of [false,true]){
    const {hull,belt,foot,lights}=ovniGeometry(polished,'solar');
    assert.equal(lights.length,16);
    for(const {vertices,indices} of [hull,belt,foot]){
      const count=vertices.length/VERTEX_SIZE;
      assert.ok(Number.isInteger(count)&&count>0&&count<=65536);
      assert.ok(vertices.every(Number.isFinite));
      assert.ok(indices.length>0&&indices.length%3===0&&indices.every(i=>i<count));
    }
  }
});
test('o casco e a faixa giram em sentidos opostos e o trem de pouso fica estável',()=>{
  const {ovniGeometry,frame,reduced}=preview(),ship=ovniGeometry(false,'solar');
  const first=frame(ship),second=frame(ship);
  assert.equal(first.length,2);
  const delta=i=>second[i].orientation[6]-first[i].orientation[6];
  assert.ok(delta(0)*delta(1)<0);
  const docked=frame(ship,1),later=frame(ship,1);
  assert.equal(docked.length,5);
  for(const i of [0,2,3,4]){
    assert.deepEqual(later[i].orientation,docked[i].orientation);
    assert.deepEqual(later[i].center,docked[i].center);
  }
  assert.notDeepEqual(later[1].orientation,docked[1].orientation);
  reduced.matches=true;
  const still=frame(ship);
  assert.deepEqual(still[0].orientation,later[0].orientation);
  assert.deepEqual(still[1].orientation,later[1].orientation);
});
