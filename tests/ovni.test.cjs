'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=['modelos.js','ovni.js','asas-ovni.js','adesivos.js'].map(f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8')).join('\n');
function preview(){
  let now=0;
  const reduced={matches:false};
  const api=vm.runInNewContext(source+'\n({ovniGeometry,submitOvni,IDENTITY3,VERTEX_SIZE,OVNI_OPTIONS,positionOvniBlades,closestBladePose,ShipDecals,OvniBladeEditor})',{
    performance:{now:()=>now},matchMedia:()=>reduced,MATERIAL:{ship:1},mix:(a,b,t)=>a+(b-a)*t,limit:(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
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
  // Editing returns to the mesh's fixed frame for decal placement.
  assert.deepEqual(frame(ship),start);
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

test('as combinações do catálogo geram superfícies válidas na oficina e em voo',()=>{
  const {ovniGeometry,OVNI_OPTIONS,VERTEX_SIZE}=preview();
  // Cycle all categories together, covering every option in both detail levels.
  const count=Math.max(...Object.values(OVNI_OPTIONS).map(items=>items.length));
  for(let i=0;i<count;i++){
    const kit={bodyColor:'#152449',rimColor:'#8be3de',glassColor:'#d138bc',glowColor:'#ff6600',markColor:'#446688'};
    for(const [key,items] of Object.entries(OVNI_OPTIONS))kit[key]=items[i%items.length].id;
    for(const polished of [false,true]){
      const {hull,belt,zones,glow}=ovniGeometry(polished,'azul',kit);
      assert.deepEqual([...glow],[1,.4,0]);
      for(const {vertices,indices} of [hull,belt]){
        const n=vertices.length/VERTEX_SIZE;
        assert.ok(n>0&&n<65536&&Number.isInteger(n));
        assert.ok(vertices.every(Number.isFinite));
        assert.ok(indices.length%3===0&&indices.every(j=>j<n));
      }
      assert.equal(zones.some(z=>z.part==='blade'),kit.blades!=='none');
      assert.ok(zones.some(z=>z.part==='cockpit'));
      assert.ok(zones.every((z,i)=>z.start%3===0&&z.start<hull.indices.length&&(!i||z.start>=zones[i-1].start)));
    }
  }
});
test('o adesivo acompanha o casco e não gira com a faixa de luzes',()=>{
  const {ovniGeometry,frame,renderer}=preview();
  const model=ovniGeometry(false,'solar',{disc:'saturn',lights:'arc'});
  model.decals=[{mesh:{},image:{}}];
  renderer.ship=model;
  renderer.decalPreview={mesh:{},image:{}};
  const [body,band,decal,previewDecal]=frame(model);
  assert.notDeepEqual(body.orientation,band.orientation);
  assert.equal(decal.orientation,body.orientation);
  assert.equal(previewDecal.orientation,body.orientation);
  assert.equal(decal.decal,model.decals[0].image);
});

test('mover uma asa mantém as outras duas e o casco intactos nos dois níveis de detalhe',()=>{
  const {ovniGeometry,positionOvniBlades}=preview();
  for(const polished of [false,true]){
    const mesh=ovniGeometry(polished,'eclipse',{disc:'titan',blades:'flechaEco'});
    const v=mesh.hull.vertices,initial=v.slice(),wing=mesh.blades.wing2;
    const zone=mesh.zones.filter(z=>z.part==='blade');
    assert.deepEqual(Array.from(zone,z=>z.blade),['wing1','wing2','wing3']);
    const pose={orbit:47,reach:59,tilt:37,direction:-13,roll:-86,size:15};
    const changed=positionOvniBlades(mesh,{wing2:pose});
    assert.equal(changed.length,1);assert.equal(changed[0],wing);
    const start=wing.offset,end=start+wing.source.length;
    assert.deepEqual(v.subarray(0,start),initial.subarray(0,start));
    assert.deepEqual(v.subarray(end),initial.subarray(end));
    assert.notDeepEqual(v.subarray(start,end),initial.subarray(start,end));
    assert.equal(positionOvniBlades(mesh,{wing2:pose}).length,0);
    const loaded=ovniGeometry(polished,'eclipse',{disc:'titan',blades:'flechaEco',bladePoses:{wing2:pose}});
    assert.deepEqual(v,loaded.hull.vertices);
    positionOvniBlades(mesh,{wing1:{size:50,roll:180},wing3:{tilt:85,reach:-100}});
    assert.ok(v.every(Number.isFinite));
    positionOvniBlades(mesh,{});
    assert.deepEqual(v,initial);
  }
});
test('o arraste encontra a posição no disco mesmo ao atravessar o limite de 180 graus',()=>{
  const {ovniGeometry,positionOvniBlades,closestBladePose}=preview();
  const pose={orbit:174,reach:0,tilt:20,roll:-30};
  const mesh=ovniGeometry(false,'solar',{blades:'flecha',bladePoses:{wing3:pose}});
  const before={...mesh.blades.wing3};
  const project=([x,y,z])=>({x:500+240*x/(1-.1*z),y:300+210*z/(1-.1*z),z:z-10});
  positionOvniBlades(mesh,{wing3:{...pose,orbit:-163,reach:45}});
  const p=project(mesh.blades.wing3.grip);
  const result=closestBladePose(before,pose,project,p.x,p.y);
  assert.equal(result.orbit,-163);assert.equal(result.reach,45);
});
test('restaurar uma asa e desfazer um arraste preservam as outras poses e o modelo anterior',()=>{
  const {OvniBladeEditor}=preview();
  const initial={blades:'arco',bladePoses:{wing2:{tilt:30}}};
  const shop={draft:{model:'ovni',ovniKit:initial},phase:'edit',panel:{dataset:{category:'blades'}},
    dialog:{classList:{contains:()=>false}},history:[],remember(){this.history.push({...this.draft});},queueFit(){}};
  const edit=Object.assign(Object.create(OvniBladeEditor.prototype),{shop,id:'wing1',syncValues(){}});
  const drag={};
  for(let i=0;i<10;i++)edit.update({orbit:i,reach:i*6},drag);
  assert.equal(shop.history.length,1);assert.equal(shop.history[0].ovniKit,initial);
  assert.equal(initial.bladePoses.wing1,undefined);
  edit.update({},null,true);
  assert.deepEqual({...shop.draft.ovniKit.bladePoses},{wing2:{tilt:30}});
  shop.draft=shop.history.pop();
  assert.equal(edit.pose.orbit,9);assert.equal(edit.pose.reach,54);
  shop.draft=shop.history.pop();assert.equal(shop.draft.ovniKit,initial);
});
test('adesivo da asa segue o encaixe selecionado e continua na mesma asa após o giro',()=>{
  const {ovniGeometry,positionOvniBlades,ShipDecals,VERTEX_SIZE}=preview();
  const model=ovniGeometry(false,'solar',{blades:'delta'});
  const wing=model.blades.wing2,zone=model.zones.findIndex(z=>z.blade==='wing2');
  const hit=()=>{
    const start=wing.offset+VERTEX_SIZE*42,v=model.hull.vertices;
    return {part:'blade',zone,point:[...v.slice(start,start+3)],normal:[...v.slice(start+3,start+6)]};
  };
  const sticker={id:'fire',angle:0,scale:100,flip:false,...ShipDecals.anchor(model,{},hit())};
  assert.equal(sticker.part,'wing2');
  const before=ShipDecals.patch(model,{},sticker);
  positionOvniBlades(model,{wing2:{orbit:60,tilt:40,roll:120}});
  const after=ShipDecals.patch(model,{},sticker);
  assert.notDeepEqual(after.mesh.vertices,before.mesh.vertices);
  assert.equal(after.contains(hit()),true);
});
