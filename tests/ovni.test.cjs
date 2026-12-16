'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=['modelos.js','ovni.js','acessorios-ovni.js','adesivos.js'].map(f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8')).join('\n');
function preview(){
  let now=0;
  const reduced={matches:false};
  const api=vm.runInNewContext(source+'\n({ovniGeometry,submitOvni,IDENTITY3,VERTEX_SIZE,OVNI_OPTIONS,positionOvniMounts,closestMountPose,ShipDecals,OvniAccessoryEditor})',{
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
      assert.equal(zones.some(z=>z.part==='accessory'),kit.accessory!=='none');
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

test('mover uma peça mantém as outras duas e o casco intactos nos dois níveis de detalhe',()=>{
  const {ovniGeometry,positionOvniMounts}=preview();
  for(const polished of [false,true]){
    const mesh=ovniGeometry(polished,'eclipse',{disc:'titan',accessory:'amethyst'});
    const v=mesh.hull.vertices,initial=v.slice(),slot=mesh.mounts.slot2;
    const zone=mesh.zones.filter(z=>z.part==='accessory');
    assert.deepEqual(Array.from(zone,z=>z.mount),['slot1','slot2','slot3']);
    const pose={orbit:47,reach:59,tilt:37,direction:-13,roll:-86,size:15};
    const changed=positionOvniMounts(mesh,{slot2:pose});
    assert.equal(changed.length,1);assert.equal(changed[0],slot);
    const start=slot.offset,end=start+slot.source.length;
    assert.deepEqual(v.subarray(0,start),initial.subarray(0,start));
    assert.deepEqual(v.subarray(end),initial.subarray(end));
    assert.notDeepEqual(v.subarray(start,end),initial.subarray(start,end));
    assert.equal(positionOvniMounts(mesh,{slot2:pose}).length,0);
    const loaded=ovniGeometry(polished,'eclipse',{disc:'titan',accessory:'amethyst',mountPoses:{slot2:pose}});
    assert.deepEqual(v,loaded.hull.vertices);
    positionOvniMounts(mesh,{slot1:{size:50,roll:180},slot3:{tilt:55,reach:-100}});
    assert.ok(v.every(Number.isFinite));
    positionOvniMounts(mesh,{});
    assert.deepEqual(v,initial);
  }
});
test('o arraste encontra a posição no disco mesmo ao atravessar o limite de 180 graus',()=>{
  const {ovniGeometry,positionOvniMounts,closestMountPose}=preview();
  const pose={orbit:174,reach:0,tilt:20,roll:-30};
  const mesh=ovniGeometry(false,'solar',{accessory:'cluster',mountPoses:{slot3:pose}});
  const before={...mesh.mounts.slot3};
  const project=([x,y,z])=>({x:500+240*x/(1-.1*z),y:300+210*z/(1-.1*z),z:z-10});
  positionOvniMounts(mesh,{slot3:{...pose,orbit:-163,reach:45}});
  const p=project(mesh.mounts.slot3.grip);
  const result=closestMountPose(before,pose,project,p.x,p.y);
  assert.equal(result.orbit,-163);assert.equal(result.reach,45);
});
test('restaurar uma peça e desfazer um arraste preservam as outras poses e o modelo anterior',()=>{
  const {OvniAccessoryEditor}=preview();
  const initial={accessory:'orb',mountPoses:{slot2:{tilt:30}}};
  const shop={draft:{model:'ovni',ovniKit:initial},phase:'edit',panel:{dataset:{category:'accessory'}},
    dialog:{classList:{contains:()=>false}},history:[],remember(){this.history.push({...this.draft});},queueFit(){}};
  const edit=Object.assign(Object.create(OvniAccessoryEditor.prototype),{shop,id:'slot1',syncValues(){}});
  const drag={};
  for(let i=0;i<10;i++)edit.update({orbit:i,reach:i*6},drag);
  assert.equal(shop.history.length,1);assert.equal(shop.history[0].ovniKit,initial);
  assert.equal(initial.mountPoses.slot1,undefined);
  edit.update({},null,true);
  assert.deepEqual({...shop.draft.ovniKit.mountPoses},{slot2:{tilt:30}});
  shop.draft=shop.history.pop();
  assert.equal(edit.pose.orbit,9);assert.equal(edit.pose.reach,54);
  shop.draft=shop.history.pop();assert.equal(shop.draft.ovniKit,initial);
});
test('adesivo da peça segue o encaixe selecionado e continua na mesma peça após o giro',()=>{
  const {ovniGeometry,positionOvniMounts,ShipDecals,VERTEX_SIZE}=preview();
  const model=ovniGeometry(false,'solar',{accessory:'fan'});
  const slot=model.mounts.slot2,zone=model.zones.findIndex(z=>z.mount==='slot2');
  const hit=()=>{
    const start=slot.offset+slot.fixed+VERTEX_SIZE*42,v=model.hull.vertices;
    return {part:'accessory',zone,point:[...v.slice(start,start+3)],normal:[...v.slice(start+3,start+6)]};
  };
  const sticker={id:'fire',angle:0,scale:100,flip:false,...ShipDecals.anchor(model,{},hit())};
  assert.equal(sticker.part,'slot2');
  const before=ShipDecals.patch(model,{},sticker);
  positionOvniMounts(model,{slot2:{orbit:60,tilt:40,roll:120}});
  const after=ShipDecals.patch(model,{},sticker);
  assert.notDeepEqual(after.mesh.vertices,before.mesh.vertices);
  assert.equal(after.contains(hit()),true);
});

test('cada disco forma uma superfície contínua entre a cabine e a faixa de luzes',()=>{
  const {ovniGeometry,OVNI_OPTIONS,VERTEX_SIZE:S}=preview();
  for(const polished of [false,true]){
    const shapes=new Set();
    for(const [i,{id:disc}] of OVNI_OPTIONS.disc.entries()){
      const canopy=OVNI_OPTIONS.canopy[i%OVNI_OPTIONS.canopy.length].id;
      const {hull:{vertices:v,indices:idx},zones}=ovniGeometry(polished,'eclipse',{disc,canopy,pattern:'clean'});
      const first=zones.filter(z=>z.part==='body')[1].start;
      const last=zones.find(z=>z.part==='mark').start;
      // Material seams split vertex IDs. Match by position, including the
      // wrap of the first and last longitude, before counting shared edges.
      const points=new Map(),edges=new Map(),seat=new Set(),bearing=new Set();
      const pos=k=>[v[k],v[k+1],v[k+2]].map(x=>Math.round(x*1e6)).join(',');
      const id=k=>{
        const key=pos(k);
        if(!points.has(key)){
          points.set(key,points.size);
          const r=Math.hypot(v[k],v[k+2]);
          if(Math.abs(r-.534)<1e-6&&Math.abs(v[k+1]-.314)<1e-6)seat.add(points.get(key));
          if(Math.abs(r-1.194)<1e-6&&Math.abs(v[k+1]-.012)<1e-6)bearing.add(points.get(key));
        }
        return points.get(key);
      };
      for(let n=first;n<last;n+=3){
        const tri=[id(idx[n]*S),id(idx[n+1]*S),id(idx[n+2]*S)];
        for(let j=0;j<3;j++){
          const a=tri[j],b=tri[(j+1)%3];
          assert.notEqual(a,b,disc);
          const key=Math.min(a,b)*65536+Math.max(a,b);
          edges.set(key,(edges.get(key)||0)+1);
        }
      }
      let inner=0,outer=0;
      for(const [key,count] of edges){
        const a=Math.floor(key/65536),b=key%65536;
        if(seat.has(a)&&seat.has(b)){inner++;assert.equal(count,1,disc);}
        else if(bearing.has(a)&&bearing.has(b)){outer++;assert.equal(count,1,disc);}
        else assert.equal(count,2,disc);
      }
      assert.ok(inner>=48&&inner===seat.size&&outer===bearing.size&&inner===outer,disc);
      const cabin=zones.find(z=>z.part==='cockpit').start;
      for(let n=cabin;n<idx.length;n++)seat.delete(points.get(pos(idx[n]*S)));
      assert.equal(seat.size,0,canopy);
      shapes.add([...points.keys()].sort().join('|'));
    }
    assert.equal(shapes.size,OVNI_OPTIONS.disc.length);
  }
});

test('a pintura acompanha o disco e não produz triângulos vazios nas curvas',()=>{
  const {ovniGeometry,OVNI_OPTIONS,VERTEX_SIZE:S}=preview();
  for(const {id:pattern} of OVNI_OPTIONS.pattern){
    if(pattern==='clean')continue;
    const {hull:{vertices:v,indices:idx},zones}=ovniGeometry(true,'solar',{
      disc:pattern==='rays'?'saturn':'vortex',pattern,canopy:'sp496',accessory:'jet',drive:'prisma3'
    });
    assert.ok(v.length/S<65536,pattern);
    const first=zones.find(z=>z.part==='mark').start,last=zones.find(z=>z.part==='accessory').start;
    assert.ok(last>first,pattern);
    for(let n=first;n<last;n+=3){
      const a=idx[n]*S,b=idx[n+1]*S,c=idx[n+2]*S;
      const x=v[b]-v[a],y=v[b+1]-v[a+1],z=v[b+2]-v[a+2];
      const u=v[c]-v[a],w=v[c+1]-v[a+1],t=v[c+2]-v[a+2];
      assert.ok(Math.hypot(y*t-z*w,z*u-x*t,x*w-y*u)>1e-10,pattern);
    }
  }
});

test('trocar o conjunto de três peças por duas limpa só a posição e o adesivo que perderam o encaixe',()=>{
  const {OVNI_OPTIONS,trimAccessory,readOvniKit}=require('../dist/modelos.js');
  assert.equal(OVNI_OPTIONS.blades,undefined);
  const stamp={id:'fire',p:[500,500,500],n:[0,1000,0],scale:100,angle:0,flip:false};
  const kit={accessory:'amethyst',mountPoses:{slot1:{roll:10},slot3:{size:50}},
    decals:['body','slot1','slot3'].map(part=>({...stamp,part}))};
  assert.deepEqual(readOvniKit(kit),kit);
  kit.accessory='orb';
  assert.equal(readOvniKit(kit),null);
  trimAccessory(kit);
  assert.deepEqual(kit.mountPoses,{slot1:{roll:10}});
  assert.deepEqual(kit.decals.map(d=>d.part),['body','slot1']);
  assert.deepEqual(readOvniKit(kit),kit);
  kit.accessory='none';trimAccessory(kit);
  assert.deepEqual(kit,{accessory:'none',decals:[{...stamp,part:'body'}]});
});
test('as bases seguem o relevo de todos os discos ao mover, girar e redimensionar as peças',()=>{
  const {ovniGeometry,OVNI_OPTIONS,positionOvniMounts,VERTEX_SIZE:S}=preview();
  for(const [n,{id:disc}] of OVNI_OPTIONS.disc.entries()){
    const accessory=['amethyst','orb','fan','cluster','radar','twinFan','moonstone','satellite','triFan'][n];
    const model=ovniGeometry(false,'eclipse',{disc,accessory});
    assert.equal(Object.keys(model.mounts).length,n%3===0?3:2);
    const {vertices:v}=model.hull;
    for(const reach of [-100,0,100]){
      const pose={orbit:reach+37,reach,tilt:40,roll:75,direction:15,size:reach===0?50:-20};
      positionOvniMounts(model,{slot1:pose});
      const m=model.mounts.slot1;
      let samples=0;
      for(let i=0;i<m.fixed;i+=S){
        if(m.source[i+1]>=0)continue;
        const j=m.offset+i;
        const depth=m.height(v[j],v[j+2])-v[j+1];
        assert.ok(depth>.01&&depth<.05,disc);
        samples++;
      }
      assert.ok(samples>=12);
      assert.ok(m.grip.every(Number.isFinite));
    }
  }
});
test('rotores e sensores ficam imóveis na edição e animam em voo sem mudar o ajuste',()=>{
  const {ovniGeometry,OVNI_OPTIONS,frame,renderer,reduced,VERTEX_SIZE:S}=preview();
  for(const {id:accessory,family} of OVNI_OPTIONS.accessory){
    if(!family||family==='crystals')continue;
    const model=ovniGeometry(false,'solar',{accessory,mountPoses:{slot2:{tilt:15,orbit:32}}});
    const {vertices,indices}=model.movingParts[0];
    assert.ok(vertices.every(Number.isFinite)&&indices.every(i=>i<vertices.length/S));
    const parts=()=>frame(model).filter(x=>x.mesh===model.movingParts[0]);
    const orientations=()=>parts().map(p=>p.orientation);
    renderer.ovniPaused=true;
    const fixed=orientations();
    assert.equal(fixed.length,accessory==='triFan'?6:accessory==='twinFan'?4:2);
    assert.deepEqual(orientations(),fixed);
    renderer.ovniPaused=false;
    assert.notDeepEqual(orientations(),orientations());
    reduced.matches=true;
    assert.deepEqual(orientations(),orientations());
    reduced.matches=false;
    renderer.ovniPaused=true;
    assert.deepEqual(orientations(),fixed);
  }
});

test('a oficina expande o conjunto antigo e edita, remove e repete uma unidade por vez',()=>{
  const {OvniAccessoryEditor}=preview();
  const initial={accessory:'orb',mountPoses:{slot2:{tilt:15}},decals:[{part:'slot1'},{part:'slot2'},{part:'body'}]};
  const shop={draft:{model:'ovni',ovniKit:initial},phase:'edit',panel:{dataset:{category:'accessory'}},
    dialog:{classList:{contains:()=>false}},history:[],remember(){this.history.push({...this.draft});},
    stopCamera(){},refreshFit(){},queueFit(){},decals:{}};
  const edit=Object.assign(Object.create(OvniAccessoryEditor.prototype),{shop,id:'slot1',syncValues(){}});
  const types=()=>Array.from(edit.ids,id=>edit.parts[id].type);
  const point=[0,739,0];
  edit.add('fan',point);
  assert.deepEqual(types(),['orb','orb','fan']);
  assert.equal(shop.history[0].ovniKit,initial);
  assert.equal(shop.draft.ovniKit.accessory,undefined);
  edit.add('diamond',[960,205,0]);
  edit.add('fan',[0,-250,830]);
  assert.deepEqual(types(),['orb','orb','fan','diamond','fan']);
  const drag={};
  edit.update({at:[1,-245,830]},drag);
  edit.update({at:[23,-243,830]},drag);
  assert.equal(shop.history.length,4);
  edit.update({size:25,tilt:10});
  edit.update({},null,true);
  assert.deepEqual({...edit.pose},{at:[23,-243,830]});
  edit.id='slot1';edit.remove();
  const kit=shop.draft.ovniKit;
  assert.deepEqual(types(),['orb','fan','diamond','fan']);
  assert.deepEqual(kit.mountPoses.slot2,{tilt:15});
  assert.deepEqual(kit.mountPoses.slot3.at,point);
  assert.deepEqual(kit.decals,[{part:'slot2'},{part:'body'}]);
  assert.equal(initial.decals.length,3);
  edit.add('radar',[0,177,950]);
  assert.equal(edit.id,'slot1');
  for(let i=0;i<6;i++)edit.add('jet',[i*100,200,-850]);
  assert.equal(edit.ids.length,9);
  assert.equal(edit.parts.slot2.type,'orb');
  assert.equal(edit.parts.slot4.type,'diamond');
  for(let i=0;i<9;i++)edit.remove();
  assert.equal(shop.draft.ovniKit.accessories,undefined);
  assert.equal(shop.draft.ovniKit.mountPoses,undefined);
  assert.deepEqual(shop.draft.ovniKit.decals,[{part:'body'}]);
});

test('os acessórios mistos se apoiam na cabine, na faixa e embaixo do casco em voo e na oficina',()=>{
  const {ovniGeometry,positionOvniMounts,frame,renderer}=preview();
  const accessories={slot1:{type:'fan'},slot2:{type:'amethyst'},slot4:{type:'orb'},slot9:{type:'fan'}};
  const mountPoses={slot1:{at:[0,739,0]},slot2:{at:[1216,-30,0]},slot4:{at:[0,-250,820]},slot9:{at:[900,190,90]}};
  for(const polished of [false,true]){
    const model=ovniGeometry(polished,'eclipse',{disc:'vortex',accessories,mountPoses});
    const {slot1,slot2,slot4,slot9}=model.mounts;
    assert.ok(slot1.root[1]>.70&&slot1.pivot[1]>slot1.root[1]);
    assert.ok(slot2.root[0]>1.2&&slot2.pivot[0]>slot2.root[0]);
    assert.ok(slot4.root[1]<-.12&&slot4.pivot[1]<slot4.root[1]);
    assert.equal(slot1.movingPart,slot9.movingPart);
    assert.equal(model.movingParts.length,2);
    renderer.ovniPaused=false;
    assert.equal(frame(model).filter(cmd=>model.movingParts.includes(cmd.mesh)).length,3);
    const changed=positionOvniMounts(model,{...mountPoses,slot9:{at:[0,196,-920],direction:120,tilt:30}});
    assert.equal(changed.length,1);
    assert.equal(changed[0],slot9);
    assert.ok(slot9.root[2]<-.85);
    assert.ok(model.hull.vertices.every(Number.isFinite));
  }
});

test('nove turbinas duplas cabem na malha de 16 bits e usam um único rotor compartilhado',()=>{
  const {ovniGeometry,VERTEX_SIZE:S,frame}=preview();
  const accessories={},mountPoses={};
  for(let i=0;i<9;i++){
    const key='slot'+(i+1),a=2*Math.PI*i/9;
    accessories[key]={type:'twinFan'};
    mountPoses[key]={at:[Math.round(930*Math.sin(a)),190,Math.round(930*Math.cos(a))]};
  }
  const model=ovniGeometry(true,'azul',{disc:'saturn',canopy:'sp496',pattern:'rays',drive:'prisma3',accessories,mountPoses});
  const {vertices,indices}=model.hull;
  assert.ok(vertices.length/S<65536&&vertices.every(Number.isFinite));
  assert.ok(indices.every(i=>i<vertices.length/S));
  assert.equal(model.movingParts.length,1);
  assert.equal(frame(model).filter(cmd=>cmd.mesh===model.movingParts[0]).length,18);
});

test('pontas e lentes selecionam o acessório em vez da superfície atrás dele',()=>{
  const workshop=fs.readFileSync(path.join(__dirname,'../dist/oficina.js'),'utf8');
  const {ShipWorkshop,ovniGeometry,apply3,IDENTITY3}=vm.runInNewContext(
    source+'\n'+workshop+'\n({ShipWorkshop,ovniGeometry,apply3,IDENTITY3})',{
      BAY_SHIP:{position:[0,0,0],size:1},mix:(a,b,t)=>a+(b-a)*t,
      limit:(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
    });
  const shop=Object.assign(Object.create(ShipWorkshop.prototype),{
    renderer:{},panel:{dataset:{category:'accessory'}},
    bench:{getBoundingClientRect:()=>({left:0,top:0,width:1280,height:720})},
    camera:{orientation:IDENTITY3,eye:([x,y,z])=>[x,y,z-6],focal:840}
  });
  for(const [type,local] of [['antenna',[0,.177,0]],['binocular',[.102,0,.127]],['satellite',[0,0,.185]]]){
    const model=shop.renderer.ship=ovniGeometry(false,'azul',{
      disc:'reactor',canopy:'beacon',accessories:{slot4:{type}},mountPoses:{slot4:{at:[0,240,930]}}
    });
    const m=model.mounts.slot4;
    const [x,y,z]=apply3(m.rotation,local).map((v,i)=>m.pivot[i]+v);
    const event={clientX:640+840*x/(6-z),clientY:360-840*y/(6-z)};
    for(const category of ['accessory','paint']){
      shop.panel.dataset.category=category;
      const hit=shop.pickSurface(event);
      assert.ok(hit?.insert,type);
      assert.equal(model.zones[hit.zone].mount,'slot4');
    }
    assert.notEqual(shop.pickSurface(event,true)?.part,'accessory');
    shop.panel.dataset.category='decals';
    assert.ok(!shop.pickSurface(event)?.insert);
  }
});

test('as três turbinas do Trio têm seus rotores e nove unidades cabem no mesmo OVNI',()=>{
  const {ovniGeometry,frame,VERTEX_SIZE:S}=preview();
  const accessories=Object.fromEntries(Array.from({length:9},(_,i)=>['slot'+(i+1),{type:'triFan'}]));
  const model=ovniGeometry(true,'eclipse',{disc:'stellar',canopy:'triad',drive:'triplo',pattern:'rays',accessories});
  assert.ok(model.hull.vertices.length/S<65536);
  assert.ok(model.hull.vertices.every(Number.isFinite));
  assert.equal(model.movingParts.length,1);
  const rotors=frame(model).filter(x=>x.mesh===model.movingParts[0]);
  assert.equal(rotors.length,27);
  assert.equal(new Set(rotors.slice(0,3).map(x=>x.center.join(','))).size,3);
});

test('arraste seguido de toque adiciona só uma peça por gesto, mesmo sem o clique do navegador',()=>{
  const {OvniAccessoryEditor}=preview(),added=[],events={};
  const button={dataset:{accessory:'satellite'},setPointerCapture(){},addEventListener(k,fn){events[k]=fn;}};
  const edit={editable:true,shop:{stopCamera(){},bench:{getBoundingClientRect:()=>({left:0,top:0})}},
    target:{classList:{toggle(){}},style:{}},atScreen:()=>[444,123,740],add:(type,at)=>added.push([type,at])};
  OvniAccessoryEditor.prototype.bindAdd.call(edit,button);
  const send=(type,x)=>events[type]({type,pointerId:3,isPrimary:true,button:0,clientX:x,clientY:40});
  send('pointerdown',4);send('pointermove',175);send('pointerup',175);send('lostpointercapture',175);
  button.onclick({detail:1,pointerType:'touch'});
  assert.deepEqual(added,[['satellite',[444,123,740]]]);
  send('pointerdown',4);send('pointerup',4);
  assert.equal(added.length,2);
  send('pointerdown',5);send('pointerup',5);button.onclick({detail:1,pointerType:'mouse'});
  assert.equal(added.length,3);
  send('pointerdown',6);send('pointercancel',6);
  assert.equal(added.length,3);
  button.onclick({detail:0,pointerType:''});
  assert.equal(added.length,4);
  assert.ok(added.slice(1).every(([type,at])=>type==='satellite'&&at===undefined));
});
