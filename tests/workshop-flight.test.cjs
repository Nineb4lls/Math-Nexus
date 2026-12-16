const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

const ctx=vm.createContext({byId:()=>({focus(){}}),requestAnimationFrame:()=>1});
for(const file of ['questoes-planeta1','planetas','modelos','adesivos','asteroide','raster','superficies','sistema','espaco','hangar','oficina']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',file+'.js'),'utf8'),ctx);
}
const {StarJourney,ShipWorkshop,SolarChart,WORKSHOP_INDEX:station,IDENTITY3,
  HANGAR_BERTH,HANGAR_IDLE_OPEN,stationEye,stationProjection,hangarInView,vdot}=vm.runInContext(
  '({StarJourney,ShipWorkshop,SolarChart,WORKSHOP_INDEX,IDENTITY3,HANGAR_BERTH,HANGAR_IDLE_OPEN,stationEye,stationProjection,hangarInView,vdot})',ctx);

function setup(w,h,clock=0){
  const scene=Object.assign(Object.create(StarJourney.prototype),{
    w,h,portrait:w/h<.9,mode:'home',active:station,current:station,clock,orbitalTime:clock,
    orbit:{yaw:0,pitch:0},mapRotation:IDENTITY3,reduced:{matches:false},chart:new SolarChart(w,h),
    resize(){},render(){}
  });
  scene.syncView();
  return scene;
}
function transit(scene,phase,equipped){
  const shop=Object.assign(Object.create(ShipWorkshop.prototype),{
    scene,phase,equipped,dialog:{setAttribute(){}},sound:{setView(){},setProgress(){},setDoorMotion(){}}
  });
  shop.startTransit();
  return p=>{
    shop.elapsed=p*shop.duration;
    shop.drawTransit(p);
    return {...scene.workshopShip,gate:scene.workshopGate};
  };
}
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

test('workshop entry and launch meet the same hovering pose without reversing the same arc',()=>{
  const scene=setup(1440,800),enter=transit(scene,'in'),leave=transit(scene,'out');
  const orbit=enter(0),dock=stationEye(scene.stationPose(),HANGAR_BERTH);
  assert.ok(distance(orbit.center,leave(1).center)<1e-8);
  assert.ok(distance(orbit.rotation,leave(1).rotation)<1e-8);
  assert.equal(orbit.thrust,leave(1).thrust);
  assert.ok(distance(enter(1).center,dock)<1e-8);
  assert.ok(distance(leave(0).center,dock)<1e-8);
  assert.ok(distance(enter(.3).center,leave(.7).center)>.1);
  assert.equal(enter(0).gate,HANGAR_IDLE_OPEN);
  assert.equal(enter(1).gate,0);
  assert.equal(leave(0).gate,0);
  assert.equal(leave(1).gate,HANGAR_IDLE_OPEN);
});

test('both flights turn smoothly, stay in frame and stay centered through the open shutter',()=>{
  for(const dims of [[1440,800,0],[390,844,8],[844,390,2]]){
    const scene=setup(...dims),pose=scene.stationPose();
    for(const phase of ['in','out']){
      const at=transit(scene,phase);
      let last=at(0),crossed=false;
      for(let i=1;i<=180;i++){
        const ship=at(i/180),{x,y,k}=stationProjection(scene,ship.center);
        assert.ok(Math.min(x,scene.w-x)>.26*k && y>0 && y<scene.h);
        assert.ok(distance(ship.center,last.center)<.07);
        // A small rotation step also catches sudden wing inversions near vertical.
        assert.ok(distance(ship.rotation,last.rotation)<.14);
        const offset=ship.center.map((v,j)=>(v-pose.center[j])/pose.size);
        const depth=vdot(offset,pose.rotation.slice(6));
        if(Math.abs(depth-.922)<.30){
          crossed=true;
          assert.equal(ship.gate,1);
          // Allow small attitude corrections, keeping tilt below five degrees.
          assert.ok(vdot(ship.rotation.slice(3,6),pose.rotation.slice(3,6))>Math.cos(5*Math.PI/180));
          assert.ok(Math.abs(vdot(offset,pose.rotation.slice(0,3)))<.006);
        }
        last=ship;
      }
      assert.ok(crossed);
    }
  }
});

test('turning the asteroid only requires realignment for a hidden or cropped approach',()=>{
  const scene=setup(1450,790);
  assert.ok(hangarInView(scene,scene.stationPose()));
  scene.orbit={yaw:.4,pitch:0};
  assert.ok(hangarInView(scene,scene.stationPose()));
  scene.orbit={yaw:.8,pitch:.6};
  assert.ok(!hangarInView(scene,scene.stationPose()));
  scene.orbit={yaw:Math.PI,pitch:0};
  assert.ok(!hangarInView(scene,scene.stationPose()));
});

test('shuttle keeps trimming and adjusting power while the gate is in view',()=>{
  const scene=setup(1440,800);
  for(const phase of ['in','out']){
    const at=transit(scene,phase);
    const sample=t=>at(phase==='in'?t:1-t);
    let previous=sample(.61),minHeat=1,maxHeat=0;
    for(let i=1;i<=8;i++){
      const ship=sample(.61+i*.04);
      // Catch a frozen orientation even when the craft is still translating.
      assert.ok(distance(previous.rotation,ship.rotation)>.004);
      minHeat=Math.min(minHeat,ship.heat);maxHeat=Math.max(maxHeat,ship.heat);
      previous=ship;
    }
    assert.ok(maxHeat-minHeat>.20);
    assert.equal(sample(1).thrust,0);
    assert.equal(sample(0).heat,0);
    const depth=ship=>vdot(ship.center,ship.bayPlane)+ship.bayPlane[3];
    assert.ok(depth(sample(.61))<0&&depth(sample(.81))>0);
  }
});

test('the visible shuttle keeps gliding and turning while the shutter moves',()=>{
  const timing=vm.runInContext('HANGAR_TIMING',ctx);
  for(const dims of [[1440,800],[390,844],[844,390]]){
    const scene=setup(...dims);
    for(const phase of ['in','out']){
      const at=transit(scene,phase);
      // Sample from closed to open for either direction of flight.
      const gate=t=>at(phase==='in'?1-t*timing.in.close:t*timing.out.open);
      const depth=s=>vdot(s.center,s.bayPlane)+s.bayPlane[3];
      const half=gate(.5),open=gate(1);
      assert.ok(depth(gate(0))>depth(half)&&depth(half)>depth(open)+.015);
      const a=stationProjection(scene,half.center),b=stationProjection(scene,open.center);
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>1,'visible travel even on a small screen');
      assert.ok(distance(half.rotation,open.rotation)>.025,'change of attitude during travel');
    }
  }
});

test('the software renderer shades the hull under the lintel but leaves the nozzles lit',()=>{
  const {OrbitRaster,MATERIAL,HANGAR_LIGHT_DEPTHS}=vm.runInContext('({OrbitRaster,MATERIAL,HANGAR_LIGHT_DEPTHS})',ctx);
  const raster=new OrbitRaster({getContext:()=>({})},[]);
  Object.assign(raster,{w:4,h:4,f:4,frame:{data:new Uint8ClampedArray(64)},depth:new Float32Array(16),chartFill:0});
  function brightness(inside,gloss){
    const vertices=[[-1,-1],[1,-1],[0,1]].flatMap(([x,y])=>[x,y,0,0,1,0,0,0,.45,.55,.65,gloss]);
    raster.depth.fill(0);raster.frame.data.fill(0);
    raster.draw({kind:MATERIAL.ship,mesh:{vertices,indices:[0,1,2]},orientation:IDENTITY3,
      center:[0,0,-3],light:[0,0,1],size:1,alpha:1,thrust:.2,bayPlane:[0,0,-1,inside-3]},true);
    return raster.frame.data[4*(2*4+2)+1];
  }
  const shaded=brightness(.29,.5);
  assert.ok(shaded>0&&shaded<brightness(-.1,.5));
  for(const depth of HANGAR_LIGHT_DEPTHS)assert.ok(brightness(depth,.5)>shaded);
  assert.equal(brightness(.29,2),brightness(-.1,2));
});

for(const adjustments of [
  {},
  {wingFlip:1,wingRoll:-50,wingBank:-100,wingSweep:100,span:100},
  {wingFlip:1,wingRoll:50,wingBank:100,wingSweep:-100,span:100},
  {wingX:-100,wingY:100,wingCurve:100,wingWidth:100,span:100,motorX:-100,motorY:-100,powerSize:100,finSize:100,finY:100,finX:-100},
  {wingX:100,wingY:-100,wingCurve:-100,wingWidth:-100,span:100,motorX:100,motorY:100,powerSize:100,finSize:100,finY:100,finX:100}
])test('hangar clearance '+JSON.stringify(adjustments),()=>{
  const scene=setup(1440,800),pose=scene.stationPose();
  const {shuttleGeometry,shipOutfit,VERTEX_SIZE}=vm.runInContext('({shuttleGeometry,shipOutfit,VERTEX_SIZE})',ctx);
  const edges=[];
  // Each part uses its own profile. Include all three wings and all engines.
  const finChoices=["reta","sp727","sp753","sp764","vela","lince","gemini","auroraV","tesoura","andorinha","coroa","tridente","leque"];
  let sequence=0;
  for(const [wings,engine] of [['delta','duplo'],['flecha','triplo'],['arco','central'],['sp764','sp604'],['sp717','sp602'],['sp760','sp622'],['sp749','sp559'],['sp775','eclipse2'],['sp778','vetor2'],['sp727','orbita2'],['delta','delta3'],['arco','arco3'],['flecha','prisma3'],['flechaRaio','duplo'],['flechaFalcao','duplo'],['flechaJato','duplo'],['flechaEco','duplo'],['arcoLua','duplo'],['arcoOnda','duplo'],['arcoConcha','duplo'],['arcoSatelite','duplo']]){
    const {vertices}=shuttleGeometry(true,shipOutfit({wings,engine,fin:finChoices[sequence++%finChoices.length],...adjustments})).hull;
    for(let i=0;i<vertices.length;i+=VERTEX_SIZE){
      const x=vertices[i],y=vertices[i+1],z=vertices[i+2];
      if(Math.abs(z)>1.1||y>.58||y<-.32)edges.push([x,y,z]);
    }
  }
  const axes=[0,3,6].map(j=>pose.rotation.slice(j,j+3));
  for(const phase of ['in','out']){
    const at=transit(scene,phase,adjustments);
    for(let i=0;i<=90;i++){
      const ship=at(phase==='in' ? .60+i/225 : .40-i/225);
      const offsets=ship.center.map((v,j)=>(v-pose.center[j])/pose.size);
      const basis=axes.map(axis=>[vdot(offsets,axis),...[0,3,6].map(j=>
        vdot(ship.rotation.slice(j,j+3),axis)*ship.size/pose.size)]);
      const coord=(axis,v)=>axis[0]+axis[1]*v[0]+axis[2]*v[1]+axis[3]*v[2];
      for(const v of edges){
        const z=coord(basis[2],v);
        if(z>1)continue;
        assert.ok(z>.265,'back wall');
        const x=Math.abs(coord(basis[0],v)),y=coord(basis[1],v);
        if(z>=.909&&z<=.934)assert.ok(y<-.145+.385*ship.gate,'shutter');
        if((z>=.609&&z<=.644)||(z>=.790&&z<=.825)){
          assert.ok(x<.31&&y>-.112&&y<(x<.124 ? .157 : .171),'rail or overhead light');
        }
        if(x>=.279&&y>=.035&&y<=.070){
          assert.ok(![.56,.72,.86].some(start=>z>=start&&z<=start+.031),'side light');
        }
      }
    }
  }
});

test('new styles produce finite meshes and a solid aft cap on both detail levels',()=>{
  const {shipOutfit,shuttleGeometry,SHIP_OPTIONS,VERTEX_SIZE}=vm.runInContext('({shipOutfit,shuttleGeometry,SHIP_OPTIONS,VERTEX_SIZE})',ctx);
  for(const detailed of [false,true])for(let i=0;i<18;i++){
    const options=Object.fromEntries(Object.entries(SHIP_OPTIONS).map(([key,list])=>[key,list[i%list.length].id]));
    const {hull,exhaust}=shuttleGeometry(detailed,shipOutfit(options));
    assert.ok(hull.indices.every(j=>j<hull.vertices.length/VERTEX_SIZE));
    assert.ok(hull.vertices.every(Number.isFinite)&&exhaust.vertices.every(Number.isFinite));
    const arc=detailed?56:32;
    for(let j=0;j<=arc;j++){
      const v=hull.vertices,k=j*VERTEX_SIZE;
      assert.ok(Math.abs(v[k]+1.03)<1e-5&&Math.abs(v[k+1]+.045)<1e-5&&v[k+2]===0);
      assert.equal(v[k+3],-1);
      const edge=k+(arc+1)*VERTEX_SIZE,body=edge+(arc+1)*VERTEX_SIZE;
      assert.deepEqual(v.slice(edge,edge+3),v.slice(body,body+3));
    }
  }
});

test('retired meshes resolve to supported options without losing colour and size',()=>{
  const {shipOutfit}=vm.runInContext('({shipOutfit})',ctx);
  const o=shipOutfit({wings:'sp757',fin:'sp749',nose:'sp28',engine:'sp610',cockpit:'sp488',paint:'jade',span:63});
  assert.deepEqual([o.wings,o.fin,o.nose,o.engine,o.cockpit,o.paint,o.span,o.wingFlip],
    ['sp778','sp753','sp7','sp622','sp486','jade',63,0]);
});
test('every pair stays mirrored during flipping and three-axis rotation',()=>{
  const {shipOutfit,shuttleGeometry,SHIP_OPTIONS,VERTEX_SIZE}=vm.runInContext('({shipOutfit,shuttleGeometry,SHIP_OPTIONS,VERTEX_SIZE})',ctx);
  for(const {id:wings} of SHIP_OPTIONS.wings)for(const wingFlip of [0,1]){
    const {hull,zones}=shuttleGeometry(false,shipOutfit({wings,wingFlip,wingWidth:70,wingCurve:65,wingSweep:61,wingBank:-53,wingRoll:40}));
    const pairs=zones.flatMap(({part,start},i)=>part==='wings'?[hull.indices.slice(start,zones[i+1].start)]:[]);
    assert.equal(pairs.length,2);
    assert.equal(pairs[0].length,pairs[1].length);
    const v=hull.vertices;
    const offset=p=>Math.min(...p)*VERTEX_SIZE;
    const a=offset(pairs[0]),b=offset(pairs[1]);
    for(let j=0;j<=(Math.max(...pairs[0])-Math.min(...pairs[0]))*VERTEX_SIZE;j+=VERTEX_SIZE){
      assert.ok(Math.abs(v[a+j]-v[b+j])<1e-6&&Math.abs(v[a+j+1]-v[b+j+1])<1e-6&&Math.abs(v[a+j+2]+v[b+j+2])<1e-6,wings);
    }
  }
});

test('contact rims stay inside the actual hull across the wardrobe and travel limits',()=>{
  const {SHIP_OPTIONS,shipOutfit,shuttleGeometry,VERTEX_SIZE}=vm.runInContext(
    '({SHIP_OPTIONS,shipOutfit,shuttleGeometry,VERTEX_SIZE})',ctx);
  for(const detailed of [false,true])for(const sign of [-1,1]){
    const step=detailed?3:1,stride=(detailed?57:33)*VERTEX_SIZE;
    for(let i=0;i<SHIP_OPTIONS.wings.length;i++){
      const choices=Object.fromEntries(Object.entries(SHIP_OPTIONS).map(([key,list])=>[key,list[i%list.length].id]));
      const max=sign*100;
      const outfit=shipOutfit({...choices,wingX:max,wingY:-max,wingSweep:max,wingBank:-max,
        wingRoll:i*20-90,wingFlip:i%2,span:max,glassSize:max,glassX:max,glassY:max,
        motorX:-max,motorY:max,powerSize:max,noseSize:max,finSize:max,finX:-max,finY:max});
      const {hull,zones}=shuttleGeometry(detailed,outfit),v=hull.vertices;
      assert.ok(v.length/VERTEX_SIZE<65536);
      const skin=[];
      for(let row=2;row<=2+8*step;row++){
        const k=row*stride,opposite=k+(stride-VERTEX_SIZE)/2;
        skin.push([v[k],(v[k+1]+v[opposite+1])/2,v[k+(stride-VERTEX_SIZE)/4+2],(v[k+1]-v[opposite+1])/2]);
      }
      function inside(index){
        const k=index*VERTEX_SIZE,x=v[k],i=skin.findIndex(r=>r[0]>=x);
        if(i<=0)return false;
        const a=skin[i-1],b=skin[i],t=(x-a[0])/(b[0]-a[0]);
        const at=j=>a[j]+(b[j]-a[j])*t;
        return Math.hypot((v[k+1]-at(1))/at(3),v[k+2]/at(2))<.96;
      }
      for(const [j,{part,start}] of zones.entries()){
        if(!part||part==='nose')continue; // Nose shares the end ring, tested separately below.
        const end=zones[j+1]?.start??hull.indices.length;
        const roots=new Set(hull.indices.slice(start,end).filter(inside));
        assert.ok(roots.size>=3,part+' '+choices[part]+' needs an embedded rim');
      }
    }
  }
});

test('every canopy rim crosses the skin around its entire perimeter at both detail levels',()=>{
  const {SHIP_OPTIONS,shipOutfit,shuttleGeometry,VERTEX_SIZE}=vm.runInContext(
    '({SHIP_OPTIONS,shipOutfit,shuttleGeometry,VERTEX_SIZE})',ctx);
  for(const detailed of [false,true])for(const {id} of SHIP_OPTIONS.cockpit){
    const arc=detailed?56:32,cols=detailed?72:40,steps=detailed?3:1;
    for(const glassX of [-100,100])for(const glassY of [-100,100])for(const glassSize of [-100,100]){
      const {hull,zones}=shuttleGeometry(detailed,shipOutfit({cockpit:id,glassX,glassY,glassSize}));
      const v=hull.vertices,start=hull.indices[zones.find(z=>z.part==='cockpit').start];
      const skin=[];
      for(let r=2;r<=2+steps*8;r++){
        const i=r*(arc+1)*VERTEX_SIZE,opposite=i+arc/2*VERTEX_SIZE;
        skin.push([v[i],(v[i+1]+v[opposite+1])/2,v[i+arc/4*VERTEX_SIZE+2],(v[i+1]-v[opposite+1])/2]);
      }
      for(let c=0;c<=cols;c++)for(const row of [0,3]){
        const i=(start+row*(cols+1)+c)*VERTEX_SIZE,x=v[i],j=skin.findIndex(section=>section[0]>=x);
        assert.ok(j>0,id);
        const a=skin[j-1],b=skin[j],t=(x-a[0])/(b[0]-a[0]),at=k=>a[k]+t*(b[k]-a[k]);
        const radius=Math.hypot((v[i+1]-at(1))/at(3),v[i+2]/at(2));
        assert.ok(row===0?radius<.98:radius>1,id+' rim at '+c);
      }
    }
  }
});

test('all nose profiles share the hull seam and close on axis at every size',()=>{
  const {SHIP_OPTIONS,shuttleGeometry,VERTEX_SIZE}=vm.runInContext('({SHIP_OPTIONS,shuttleGeometry,VERTEX_SIZE})',ctx);
  for(const detailed of [false,true])for(const {id:nose} of SHIP_OPTIONS.nose){
    const arc=detailed?56:32;
    let last=0;
    for(const noseSize of [-100,0,100]){
      const {hull,zones}=shuttleGeometry(detailed,{nose,noseSize});
      const v=hull.vertices,f=hull.indices;
      const first=f[zones[0].start],end=f[zones[1].start];
      for(let c=0;c<=arc;c++){
        const a=(first+c)*VERTEX_SIZE,b=a-(arc+1)*VERTEX_SIZE;
        assert.deepEqual(v.slice(a,a+6),v.slice(b,b+6),nose);
        const tip=(end-arc-1+c)*VERTEX_SIZE;
        assert.equal(v[tip],v[(end-1)*VERTEX_SIZE]);
        assert.equal(v[tip+1],v[(end-1)*VERTEX_SIZE+1]);
        assert.ok(Math.abs(v[tip+2])<1e-7);
      }
      const length=v[(end-1)*VERTEX_SIZE]-v[first*VERTEX_SIZE];
      assert.ok(length>last,nose);
      last=length;
    }
  }
});

test('each drive has one aligned plume per outlet at both scales and detail levels',()=>{
  const {DRIVES,driveMount,shipOutfit,shuttleGeometry,VERTEX_SIZE}=vm.runInContext(
    '({DRIVES,driveMount,shipOutfit,shuttleGeometry,VERTEX_SIZE})',ctx);
  for(const detailed of [true,false])for(const powerSize of [-100,100])for(const engine of Object.keys(DRIVES)){
    const o=shipOutfit({engine,powerSize,motorX:powerSize,motorY:-powerSize});
    const {x,y,size,layout}=driveMount(o),{hull,exhaust}=shuttleGeometry(detailed,o);
    assert.ok(hull.vertices.length/VERTEX_SIZE<65536&&hull.vertices.every(Number.isFinite));
    const cols=detailed?48:24,ring=(cols+1)*VERTEX_SIZE;
    assert.equal(exhaust.vertices.length,layout.ports.length*11*ring);
    layout.ports.forEach(([z0,y0,,,reach],i)=>{
      const k=i*11*ring+10*ring,v=exhaust.vertices;
      assert.ok(Math.abs(v[k]-(x-reach+.016-1.5))<.0001,engine);
      assert.ok(Math.abs(v[k+1]-(y+size*y0))<.0001,engine);
      assert.ok(Math.abs(v[k+2]-size*z0)<.0001,engine);
      assert.equal(v[k+6],1);
    });
  }
});

test('width and bend preserve the root and adjust separate coordinates on both families',()=>{
  const {shipFit,shipOutfit,WING_PROFILES,wingFamily}=vm.runInContext('({shipFit,shipOutfit,WING_PROFILES,wingFamily})',ctx);
  for(const [wings,profile] of Object.entries(WING_PROFILES)){
    if(wingFamily(wings)==='outras')continue;
    const sample=(wingWidth,wingCurve)=>profile.map(shipFit(shipOutfit({wings,wingWidth,wingCurve})).wing);
    const a=sample(0,0),b=sample(100,0),c=sample(0,-100);
    assert.deepEqual(a[0],b[0]);assert.deepEqual(a[0],c[0]);
    assert.ok(b[4][2]-b[4][1]>a[4][2]-a[4][1]);
    assert.equal(b[4][3],a[4][3]);
    assert.ok(c.at(-1)[3]<a.at(-1)[3]-.3);
    assert.equal(c[4][2],a[4][2]);
  }
});

test('tail sets stay symmetric with separate seated roots and closed tips',()=>{
  const {SHIP_OPTIONS,shipOutfit,tailProfiles,tailCount,shuttleGeometry,VERTEX_SIZE}=vm.runInContext(
    '({SHIP_OPTIONS,shipOutfit,tailProfiles,tailCount,shuttleGeometry,VERTEX_SIZE})',ctx);
  for(const {id:fin} of SHIP_OPTIONS.fin)for(const finSize of [-100,100])for(const finY of [-100,100]){
    const outfit=shipOutfit({fin,finSize,finY,finX:-finY});
    const profiles=tailProfiles(outfit);
    assert.equal(profiles.length,tailCount(fin));
    for(const {side,sections} of profiles){
      const top=sections.at(-1);
      assert.equal(top[1],top[2]);
      assert.equal(top[3],0);
      assert.ok(top[0]>.35&&top[0]<.94);
      for(let j=1;j<sections.length;j++)assert.ok(sections[j][0]>sections[j-1][0]);
      if(side===1){
        const other=profiles.find(p=>p.side===-1);
        sections.forEach((row,j)=>assert.ok(Math.abs(row[4]+other.sections[j][4])<1e-7));
      }
    }
    const {hull,zones}=shuttleGeometry(false,outfit),v=hull.vertices;
    assert.ok(v.every(Number.isFinite));
    let k=hull.indices[zones.at(-1).start];
    for(const {sections} of profiles){
      k+=sections.length*21;
      for(let j=0;j<20;j++){
        const i=(k+j*4+2)*VERTEX_SIZE;
        assert.ok(v[i]>=-.931&&v[i]<=.611&&Math.abs(v[i+2])<.45,fin);
      }
      k+=80;
    }
    assert.equal(k*VERTEX_SIZE,v.length);
  }
});

test('painting each part only changes its own materials at both detail levels',()=>{
  const {shuttleGeometry,VERTEX_SIZE}=vm.runInContext('({shuttleGeometry,VERTEX_SIZE})',ctx);
  for(const detail of [false,true]){
    const {hull,zones}=shuttleGeometry(detail);
    for(const part of ['body','wings','engine','cockpit','nose','fin']){
      const painted=shuttleGeometry(detail,{[part+'Color']:'#ff0080'}).hull;
      let changed=false,zone=-1;
      for(let i=0;i<hull.indices.length;i++){
        while(zones[zone+1]?.start<=i)zone++;
        const j=hull.indices[i]*VERTEX_SIZE;
        for(let c=0;c<11;c++)if(hull.vertices[j+c]!==painted.vertices[j+c]){
          assert.ok(c>=8);
          assert.equal(zones[zone]?.part||'body',part);
          changed=true;
        }
      }
      assert.ok(changed,part);
    }
  }
});

function carouselBench(reduced=false){
  const node=()=>({
    dataset:{},style:{},listeners:{},attrs:{},scrollTop:40,
    addEventListener(type,fn){this.listeners[type]=fn;},
    setAttribute(name,value){this.attrs[name]=value;},
    setPointerCapture(){},animate(frames){return {frames,cancel(){this.cancelled=true;}};}
  });
  const controls=new Map(),byId=id=>{if(!controls.has(id))controls.set(id,node());return controls.get(id);};
  const sandbox=vm.createContext({byId,matchMedia:()=>({matches:false}),limit:(n,a,b)=>Math.max(a,Math.min(b,n)),
    wingFamily:()=>'',tailCount:()=>1,DRIVES:{central:{ports:[{}]}}});
  const Bench=vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/oficina.js'),'utf8')+'\nShipWorkshop',sandbox);
  const tabs=['paint','decals','wings','engine','cockpit','nose','fin'].map(part=>({part,field:node(),slide:node()}));
  const menu=node(),reel=node();reel.clientWidth=200;
  const shop=Object.assign(Object.create(Bench.prototype),{
    tabs,phase:'edit',scene:{reduced:{matches:reduced}},panel:node(),bench:{querySelector:node},
    draft:{engine:'central',wings:'delta',fin:'reta',finColor:'#aaaadd'},wingTools:node(),axes:{},
    showTails(){},showWings(){},showDrives(){},focusPart(part){this.view=part;},syncControls(){},preview(){}
  });
  shop.setupCarousel(menu,reel);shop.choose('paint');
  return {shop,byId,menu,reel};
}

test('carousel wraps both ways and keeps one category, option group and camera target in sync',()=>{
  const {shop,byId}=carouselBench(),initial={...shop.draft};
  const check=part=>{
    assert.equal(shop.panel.dataset.category,part);
    assert.deepEqual(shop.tabs.filter(t=>!t.field.hidden).map(t=>t.part),[part]);
    assert.deepEqual(shop.tabs.filter(t=>t.slide.attrs['aria-hidden']==='false').map(t=>t.part),[part]);
  };
  check('paint');assert.equal(shop.categoryMotion.length,0);
  byId('category-prev').onclick();check('fin');assert.equal(shop.view,'fin');
  const first=shop.categoryMotion;assert.equal(first[1].frames[0].transform,'translateX(-100%)');
  for(const tab of shop.tabs){
    byId('category-next').onclick();check(tab.part);
    assert.equal(shop.view,tab.part);assert.equal(shop.wingTools.hidden,tab.part!=='wings');
    assert.equal(shop.categoryMotion[1].frames[0].transform,'translateX(100%)');
  }
  assert.ok(first.every(a=>a.cancelled));
  shop.choose('cockpit');check('cockpit');
  assert.equal(byId('category-options').scrollTop,0);
  assert.deepEqual(shop.draft,initial);
});

test('a horizontal swipe moves one category while vertical drags and cancelled gestures do nothing',()=>{
  const {shop,reel}=carouselBench();
  const drag=(dx,dy,type='pointerup')=>{
    const e={isPrimary:true,button:0,pointerId:7,clientX:100,clientY:50};
    reel.onpointerdown(e);
    const end={...e,type,clientX:100+dx,clientY:50+dy};
    reel.onpointermove(end);reel['on'+type](end);
  };
  drag(-45,80);drag(-90,0,'pointercancel');drag(12,0);
  assert.equal(shop.currentTab.part,'paint');
  drag(-70,5);assert.equal(shop.currentTab.part,'decals');
  drag(60,2);assert.equal(shop.currentTab.part,'paint');
  shop.saving=true;drag(-60,0);assert.equal(shop.currentTab.part,'paint');
});

test('keyboard and wheel work without animations when reduced motion is requested',()=>{
  const {shop,menu}=carouselBench(true);
  menu.listeners.keydown({key:'ArrowRight',preventDefault(){}});
  assert.equal(shop.currentTab.part,'decals');
  const wheel={timeStamp:500,deltaX:0,deltaY:90,preventDefault(){}};
  menu.listeners.wheel(wheel);menu.listeners.wheel({...wheel,timeStamp:520});
  assert.equal(shop.currentTab.part,'wings');
  menu.listeners.wheel({...wheel,timeStamp:900,deltaX:-100,deltaY:0});
  assert.equal(shop.currentTab.part,'decals');assert.equal(shop.categoryMotion.length,0);
  menu.listeners.wheel({...wheel,timeStamp:1400,ctrlKey:true});
  assert.equal(shop.currentTab.part,'decals');
});

function checkoutBench({credits=60,unlimited=false,purchases={}}={}){
  const model=require('../dist/modelos.js');
  const node=()=>({
    dataset:{},classList:{toggle(){}},attributes:{},children:[],style:{setProperty(){}},prepend(...nodes){this.children.unshift(...nodes);},
    setAttribute(k,v){this.attributes[k]=v;},append(...nodes){this.children.push(...nodes);},
    replaceChildren(){this.children=[];},showModal(){this.open=true;},close(){this.open=false;}
  });
  const controls=new Map();
  const byId=id=>{if(!controls.has(id))controls.set(id,node());return controls.get(id);};
  const calls=[],workshop={unlimited,purchases,starter:model.SHIP_BONUS};
  const client={journey:{credits,workshop,planets:{soma:{completed:true}}},async request(route,body){
    calls.push({route,body});
    const {purchase,purchaseOnly,...outfit}=body;
    return {outfit:purchaseOnly?this.journey.outfit:outfit,
      credits:this.journey.credits-Object.values(purchase||{}).reduce((sum,n)=>sum+n,0),
      workshop:{...workshop,purchases:{...this.journey.workshop.purchases,...purchase}}};
  }};
  const sandbox=vm.createContext({...model,byId,document:{createElement:node,createTextNode:text=>({textContent:text})},MathNexusConnection:client,cancelAnimationFrame(){}});
  const Bench=vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/oficina.js'),'utf8')+'\nShipWorkshop',sandbox);
  const offers=model.SHIP_OPTIONS.wings.map(item=>({part:'wings',item,badge:node(),label:node(),input:node()}));
  for(const item of model.DECAL_DESIGNS){
    const button=node();
    offers.push({part:'decals',item,badge:node(),label:button,input:button});
  }
  const shop=Object.assign(Object.create(Bench.prototype),{
    phase:'edit',draft:model.shipOutfit(),equipped:model.shipOutfit(),history:[],panel:node(),offers,
    decals:{selected:-1},
    scene:{planets:{setShuttle(){}}},renderer:{setShuttle(){}},dialog:node(),checkout:byId('oficina-compra'),
    stopCamera(){},startTransit(){},refreshFit(){this.updateOrder();}
  });
  shop.showPrices();
  return {shop,byId,client,calls,node,sandbox,label:id=>offers.find(o=>o.item.id===id).label.title};
}
test('previewing, cancelling and switching parts only charge the final confirmed selection once',async()=>{
  const {shop,byId,client,calls,label}=checkoutBench({credits:700});
  assert.match(label('arco'),/Grátis/);assert.match(label('sp778'),/350 créditos/);
  Object.assign(shop.draft,{wings:'sp778',nose:'manta'});
  shop.updateOrder();
  assert.equal(byId('oficina-salvar').dataset.total,530);
  await shop.depart(true);
  assert.ok(shop.checkout.open);assert.equal(calls.length,0);
  assert.equal(byId('compra-itens').children.length,2);
  assert.match(byId('compra-saldo').textContent,/170 créditos/);
  shop.checkout.close();shop.draft.wings='sp764';
  await shop.depart(true);
  assert.equal(calls.length,0);
  const confirm=byId('compra-confirmar');
  await Promise.all([confirm.onclick(),confirm.onclick()]);
  assert.equal(calls.length,1);assert.equal(calls[0].route,'/outfit');
  assert.equal(calls[0].body.purchaseOnly,true);
  assert.deepEqual({...calls[0].body.purchase},{'wings:sp764':250,'nose:manta':180});
  assert.equal(client.journey.credits,270);assert.equal(client.journey.planets.soma.completed,true);
  assert.equal(shop.draft.wings,'sp764');assert.equal(shop.phase,'edit');assert.equal(shop.checkout.open,false);
  assert.equal(confirm.textContent,'Comprar');assert.match(byId('oficina-saldo').innerHTML,/270 créditos/);
  assert.match(label('sp764'),/Adquirida/);assert.equal(byId('oficina-salvar').dataset.total,0);
  assert.equal(byId('oficina-salvar').innerHTML,'Salvar e decolar');
  shop.draft.engine='eclipse2';
  await shop.depart(true);
  await confirm.onclick();
  assert.deepEqual({...calls[1].body.purchase},{'engine:eclipse2':210});
  assert.equal(shop.phase,'edit');assert.equal(shop.balance,60);
  shop.draft.bodyColor='#fe6200';
  await shop.depart(true);
  assert.equal(calls[2].body.purchase,undefined);
  assert.equal(shop.equipped.wings,'sp764');assert.equal(shop.equipped.engine,'eclipse2');
  assert.equal(shop.equipped.bodyColor,'#fe6200');assert.equal(shop.phase,'out');
  assert.equal(client.journey.credits,60);
});
test('leaving without saving after buying keeps the unlock and discards only the draft',async()=>{
  const {shop,byId,client,calls}=checkoutBench({credits:240});
  Object.assign(shop.draft,{engine:'eclipse2',wings:'arco',bodyColor:'#aabbcc'});
  await shop.depart(true);
  await byId('compra-confirmar').onclick();
  assert.equal(shop.phase,'edit');assert.equal(shop.draft.engine,'eclipse2');
  assert.equal(shop.draft.bodyColor,'#aabbcc');
  await shop.depart(false);
  assert.equal(shop.equipped.engine,'central');assert.equal(shop.equipped.wings,'delta');
  assert.equal(calls.length,1);
  assert.equal(client.journey.workshop.purchases['engine:eclipse2'],210);
  assert.equal(client.journey.credits,30);
});
test('after a lost purchase response the workshop stays open and checks ownership before retrying',async()=>{
  const {shop,byId,client,label}=checkoutBench({credits:386});
  shop.draft.wings='sp778';
  await shop.depart(true);
  let paid=false;
  client.request=async route=>{
    if(route==='/outfit')throw new Error('Falha na conexão');
    return paid?{credits:36,workshop:{purchases:{'wings:sp778':350}}}:client.journey;
  };
  const confirm=byId('compra-confirmar');
  await confirm.onclick();
  assert.equal(shop.checkout.open,true);assert.equal(confirm.disabled,false);
  assert.equal(confirm.textContent,'Comprar');assert.equal(byId('compra-erro').textContent,'Falha na conexão');
  paid=true;
  await confirm.onclick();
  assert.equal(shop.checkout.open,false);assert.equal(shop.phase,'edit');
  assert.equal(shop.balance,36);assert.match(label('sp778'),/Adquirida/);
});
test('insufficient credits show the shortfall and removing unowned parts keeps free changes and paint',async()=>{
  const {shop,byId,calls}=checkoutBench({credits:149});
  Object.assign(shop.draft,{wings:'flecha',engine:'triplo',bodyColor:'#ffeedd'});
  await shop.depart(true);
  assert.equal(byId('compra-confirmar').hidden,true);
  assert.match(byId('compra-saldo').textContent,/Falta 1 crédito\./);
  assert.equal(calls.length,0);
  shop.removeOrder();
  assert.equal(shop.draft.wings,'delta');assert.equal(shop.draft.engine,'triplo');
  assert.equal(shop.draft.bodyColor,'#ffeedd');assert.equal(shop.checkout.open,false);
  await shop.depart(true);
  assert.equal(calls.length,1);assert.equal(calls[0].body.purchase,undefined);
});
test('the checkout lists each decal only once and buying updates the badge without leaving the workshop',async()=>{
  const {shop,byId,calls,label}=checkoutBench({credits:400});
  assert.match(label('dragon'),/250 créditos/);
  shop.draft.decals=[{id:'dragon',angle:23},{id:'dragon',angle:77}];
  shop.draft.wings='flecha';
  await shop.depart(true);
  const rows=byId('compra-itens').children;
  assert.equal(rows.length,2);
  assert.equal(rows[1].children[0].textContent,'Adesivo · Dragão');
  assert.equal(rows[1].children[0].children[0].textContent,'Clássica e OVNI');
  assert.equal(rows[0].children[0].children.length,0);
  assert.match(byId('compra-total').innerHTML,/400 créditos/);
  assert.equal(calls.length,0);
  await byId('compra-confirmar').onclick();
  assert.deepEqual({...calls[0].body.purchase},{'wings:flecha':150,'decals:dragon':250});
  assert.equal(shop.phase,'edit');assert.equal(shop.balance,0);
  assert.match(label('dragon'),/Adquirido · Clássica e OVNI/);
  assert.equal(byId('oficina-salvar').innerHTML,'Salvar e decolar');
  assert.equal(shop.draft.decals.length,2);
});

test('keeping unlocked items removes only pending designs and retains the selected owned copy',async()=>{
  const {shop,byId,calls}=checkoutBench({credits:30,purchases:{'decals:fire':72}});
  const keep={id:'fire',angle:32};
  shop.draft.decals=[{id:'bolt'},keep,{id:'bolt'}];
  shop.decals.selected=1;
  shop.draft.wings='sp778';
  await shop.depart(true);
  assert.equal(byId('compra-confirmar').hidden,true);
  assert.match(byId('compra-saldo').textContent,/Faltam 495 créditos/);
  shop.removeOrder();
  assert.equal(shop.draft.wings,'delta');assert.equal(shop.decals.selected,0);
  assert.deepEqual(shop.draft.decals,[keep]);assert.equal(shop.history.at(-1).decals.length,3);
  assert.equal(byId('oficina-salvar').dataset.total,0);
  shop.draft.decals=[{id:'dragon'}];shop.removeOrder();
  assert.equal(shop.draft.decals,undefined);assert.equal(shop.decals.selected,-1);
  assert.equal(calls.length,0);
});

test('staff see the price without a purchase prompt and students can leave a paid preview for free',async()=>{
  const staff=checkoutBench({unlimited:true,credits:0});
  staff.shop.draft.decals=[{id:'dragon'}];
  staff.shop.draft.wings='sp778';staff.shop.updateOrder();
  assert.match(staff.label('sp778'),/350 créditos/);
  assert.match(staff.label('dragon'),/250 créditos/);
  assert.equal(staff.byId('oficina-salvar').dataset.total,0);
  await staff.shop.depart(true);
  assert.equal(staff.calls.length,1);assert.equal(staff.calls[0].body.purchase,undefined);
  const student=checkoutBench();
  student.shop.draft.wings='sp778';
  await student.shop.depart(false);
  assert.equal(student.calls.length,0);assert.equal(student.shop.equipped.wings,'delta');
});

function paintBench(){
  const {workshopCamera,shuttleGeometry,shipOutfit}=vm.runInContext('({workshopCamera,shuttleGeometry,shipOutfit})',ctx);
  const width=1100,height=690,left=14,top=22;
  const shop=Object.assign(Object.create(ShipWorkshop.prototype),{
    phase:'edit',paintTarget:'all',draft:shipOutfit(),history:[],yaw:-.46,pitch:.42,
    panel:{dataset:{category:'paint'}},dialog:{classList:{contains:()=>false}},
    renderer:{ship:shuttleGeometry()},camera:workshopCamera(-.46,.42,width,height),
    bench:{clientWidth:width,clientHeight:height,getBoundingClientRect:()=>({left,top,width,height})},
    syncControls(){},refreshFit(){}
  });
  const point=part=>{
    const {x,y}=shop.projectGrip(part,1,shop.draft);
    return {clientX:left+x,clientY:top+y};
  };
  return {shop,point};
}

test('phone preview keeps the ship below the options and above the category selector',t=>{
  ctx.window={devicePixelRatio:1};ctx.matchMedia=()=>({matches:true});
  t.after(()=>{delete ctx.window;delete ctx.matchMedia;});
  const {shop}=paintBench();
  shop.pins=[];
  Object.assign(shop.renderer,{ready:true,resize(){},begin(){},workshop(){},shuttle(){},finish(){}});
  for(const [w,h] of [[320,568],[390,844],[600,800]]){
    Object.assign(shop.bench,{clientWidth:w,clientHeight:h});
    const angles={paint:[-.46,.58],wings:[.27,.82],engine:[-1.23,.29],cockpit:[.28,.54],nose:[.86,.36],fin:[-.78,.39]};
    for(const [category,[yaw,pitch]] of Object.entries(angles)){
      shop.panel.dataset.category=category;shop.yaw=yaw;shop.pitch=pitch;
      shop.preview();
      const top=80+h*(category==='wings'?.27:.31),bottom=h-(category==='wings'?196:150);
      for(const part of ['engine','cockpit','nose','fin','wings']){
        const {y}=shop.projectGrip(part,1,shop.draft);
        assert.ok(y>top && y<bottom,`${w}x${h} ${category} ${part} at ${y}`);
      }
    }
  }
});

test('one brush color paints successive mesh hits, including the body, without touching adjacent parts',()=>{
  const {shop,point}=paintBench();
  shop.choosePaintTool('brush');
  shop.applyColor('#3b86ce');
  assert.equal(shop.pickPart({clientX:30,clientY:30}),null);
  for(const part of ['body','wings','engine','cockpit','nose','fin']){
    const before={...shop.draft};
    const picked=shop.pickPart(point(part));
    assert.equal(picked,part);
    shop.choosePaintPart(picked);
    assert.equal(shop.paintTarget,part+'Color');
    assert.equal(shop.activeColor,'#3b86ce');
    assert.deepEqual({...shop.draft},{...before,[part+'Color']:'#3b86ce'});
    assert.equal(shop.panel.dataset.category,'paint');
  }
  assert.equal(shop.history.length,6);
});

test('choosing a brush color first waits for a hit and the bucket fills all parts in one undo step',()=>{
  const {shop}=paintBench();
  const keys=Object.keys(vm.runInContext('SHIP_TINTS',ctx));
  shop.choosePaintTool('brush');
  shop.applyColor('#194afa');
  shop.choosePaintPart(null);
  assert.equal(shop.history.length,0);
  assert.ok(keys.every(k=>shop.draft[k]===undefined));
  shop.choosePaintPart('nose');
  assert.equal(shop.draft.noseColor,'#194afa');
  assert.equal(shop.activeColor,'#194afa');
  const mixed={...shop.draft};
  shop.choosePaintTool('bucket');
  assert.ok(keys.every(k=>shop.draft[k]==='#194afa'));
  shop.applyColor('#194afa');
  assert.equal(shop.history.length,2);
  assert.deepEqual({...shop.history.pop()},mixed);
});

test('changing brush colors leaves the previous stroke intact and keeps each new hit undoable',()=>{
  const {shop}=paintBench();
  shop.choosePaintTool('brush');
  shop.choosePaintPart('wings');
  assert.equal(shop.history.length,0);
  shop.applyColor('#50d6b6');
  shop.choosePaintPart('fin');
  shop.applyColor('#ad12cf');
  assert.equal(shop.draft.wingsColor,'#50d6b6');
  assert.equal(shop.draft.finColor,'#50d6b6');
  assert.equal(shop.history.length,2);
  shop.choosePaintPart('body');
  shop.choosePaintPart('body');
  shop.choosePaintPart(null);
  shop.choosePaintPart('engine');
  assert.equal(shop.draft.bodyColor,'#ad12cf');
  assert.equal(shop.draft.engineColor,'#ad12cf');
  assert.equal(shop.history.length,4);
  shop.draft=shop.history.pop();
  assert.equal(shop.draft.engineColor,undefined);
  assert.equal(shop.draft.bodyColor,'#ad12cf');
  shop.choosePaintPart('nose');
  assert.equal(shop.draft.noseColor,'#ad12cf');
});

test('switching from bucket to brush retains the selected color without filling the ship again',()=>{
  const {shop}=paintBench();
  shop.applyColor('#5aaaff');
  shop.choosePaintTool('brush');
  assert.equal(shop.activeColor,'#5aaaff');
  shop.applyColor('#ffbc40');
  shop.choosePaintPart('cockpit');
  shop.choosePaintTool('brush');
  shop.choosePaintPart('nose');
  assert.equal(shop.draft.cockpitColor,'#ffbc40');
  assert.equal(shop.draft.noseColor,'#ffbc40');
  assert.equal(shop.draft.wingsColor,'#5aaaff');
  assert.equal(shop.history.length,3);
});

test('brush ignores camera drags, cancellations and preview mode, but accepts a tap with slight movement',()=>{
  const {shop,point}=paintBench(),listeners={};
  const original=ctx.byId;
  ctx.byId=()=>({addEventListener(type,fn){listeners[type]=fn},setPointerCapture(){}});
  try{shop.enableRotation()}finally{ctx.byId=original}
  shop.choosePaintTool('brush');
  shop.applyColor('#fe6200');
  const start=point('wings');
  const send=(type,dx=0)=>listeners[type]({type,pointerId:1,isPrimary:true,button:0,...start,clientX:start.clientX+dx});
  const yaw=shop.yaw;
  send('pointerdown');send('pointermove',42);
  assert.notEqual(shop.yaw,yaw);
  send('pointermove');send('pointerup');
  send('pointerdown');send('pointercancel');send('pointerup');
  send('pointerdown');send('lostpointercapture');send('pointerup');
  shop.dialog.classList.contains=()=>true;
  send('pointerdown');send('pointerup');
  assert.equal(shop.history.length,0);
  shop.dialog.classList.contains=()=>false;
  send('pointerdown');send('pointermove',2);send('pointerup',2);
  assert.equal(shop.history.length,1);
  assert.equal(shop.draft.wingsColor,'#fe6200');
  Object.assign(start,point('fin'));
  send('pointerdown');send('pointerup');
  assert.equal(shop.draft.finColor,'#fe6200');
  assert.equal(shop.history.length,2);
});

function decalBench(){
  const api=vm.runInContext('({ShipDecals,DecalEditor,DECAL_DESIGNS,shipOutfit,shuttleGeometry,workshopCamera,OrbitRenderer,OrbitRaster,BAY_SHIP,VERTEX_SIZE})',ctx);
  const {shop}=paintBench();
  shop.panel.dataset.category='decals';
  shop.camera=api.workshopCamera(-.27,.39,1280,720);
  shop.camera.focal=720*1.34*.93;
  const eye=shop.camera.eye;
  shop.camera.eye=p=>{const q=eye(p);q[0]+=1280*.16*5.35/shop.camera.focal;return q;};
  shop.bench={clientWidth:1280,clientHeight:720,getBoundingClientRect:()=>({left:0,top:0,width:1280,height:720})};
  const model=shop.renderer.ship;
  const hit=(clientX,clientY)=>shop.pickSurface({clientX,clientY});
  const anchor=(x,y)=>api.ShipDecals.anchor(model,shop.draft,hit(x,y));
  const fire={id:'fire',scale:100,flip:false,angle:0};
  return {...api,shop,model,hit,anchor,fire};
}

test('decals fit the tapped area, follow just one wing and never project onto the engines',()=>{
  const {shop,model,anchor,hit,fire,ShipDecals,VERTEX_SIZE,shuttleGeometry,shipOutfit,DECAL_DESIGNS}=decalBench();
  assert.equal(hit(650,370).part,'engine');
  assert.equal(anchor(650,370),null);assert.equal(anchor(22,130),null);
  const body=anchor(850,340),wing=anchor(900,435),fin=anchor(729,222);
  assert.equal(body.part,'body');assert.equal(wing.part,'rightWing');assert.equal(fin.part,'fin');
  assert.equal(anchor(900,215).part,'cockpit');assert.equal(anchor(1075,340).part,'nose');
  const fit=location=>ShipDecals.patch(model,shop.draft,{...fire,...location});
  assert.ok(fit(body).width>fit(wing).width&&fit(wing).width>fit(fin).width);
  assert.ok(fit(anchor(800,460)).width<fit(wing).width);
  for(const d of DECAL_DESIGNS){
    const decal={...fire,...wing,id:d.id,angle:30,flip:true};
    const outfit=shipOutfit({wingBank:70,span:36,wingRoll:20,wingFlip:1});
    for(const close of [true,false]){
      const current=shuttleGeometry(close,outfit);
      const {mesh}=ShipDecals.patch(current,outfit,decal);
      const {vertices:v,indices:f}=current.hull;
      const start=current.zones.filter(z=>z.part==='wings')[1].start;
      const end=current.zones.find(z=>z.part==='engine').start;
      const xyz=(data,i)=>data.subarray(i,i+3).join(',');
      const right=new Set(Array.from(f.slice(start,end),i=>xyz(v,i*VERTEX_SIZE)));
      assert.ok(mesh.indices.length>0);
      for(let i=0;i<mesh.vertices.length;i+=VERTEX_SIZE)assert.ok(right.has(xyz(mesh.vertices,i)));
    }
  }
});

test('a tap between stripes selects the upper decal, including after rotation, without catching other parts',()=>{
  const {shop,model,hit,anchor,fire,ShipDecals}=decalBench();
  const location=anchor(850,340),center=hit(850,340);
  for(const angle of [0,45,90]){
    model.decals=['dragon','double'].map(id=>ShipDecals.patch(model,shop.draft,{...fire,...location,id,angle}));
    assert.equal(ShipDecals.find(model,center),1);
    assert.equal(ShipDecals.find(model,hit(900,435)),-1);
    assert.equal(ShipDecals.find(model,hit(650,370)),-1);
    model.decals.pop();
    assert.equal(ShipDecals.find(model,center),0);
  }
});

function decalControls(t){
  const {shop,ShipDecals,DecalEditor,OrbitRenderer,fire,BAY_SHIP}=decalBench();
  const original=ShipDecals.artwork,byId=ctx.byId,raf=ctx.requestAnimationFrame;
  t.after(()=>{ShipDecals.artwork=original;ctx.requestAnimationFrame=raf;});
  const image={},handlers={},frames=[];
  ShipDecals.artwork=()=>image;
  ctx.requestAnimationFrame=cb=>frames.push(cb);
  const draw=()=>frames.splice(0).forEach(cb=>cb(0));
  const renderer=shop.renderer=Object.create(OrbitRenderer.prototype);
  renderer.setShuttle(shop.draft);
  shop.bench.classList={toggle(){},remove(){}};
  shop.refreshFit=()=>renderer.setShuttle(shop.draft);
  shop.preview=()=>{
    const c=shop.camera;
    renderer.begin(1280,720,c.focal,0);
    renderer.shuttle(c.eye(BAY_SHIP.position),BAY_SHIP.size,c.orientation,0,c.light,true);
  };
  const editor=shop.decals=Object.assign(Object.create(DecalEditor.prototype),{
    shop,selected:-1,brush:{...fire},sync(){},hint:{}
  });
  ctx.byId=()=>({addEventListener(name,fn){handlers[name]=fn},setPointerCapture(){}});
  try{shop.enableRotation()}finally{ctx.byId=byId}
  const send=(type,clientX=850,clientY=340,extra={})=>handlers[type]({
    type,clientX,clientY,pointerId:1,button:0,isPrimary:true,pointerType:'mouse',...extra
  });
  return {shop,renderer,editor,send,draw};
}

test('only the latest hover is projected each frame and only the click adds a decal',t=>{
  const {shop,renderer,editor,send,draw}=decalControls(t);
  editor.rotateTo(37);
  send('pointermove',900,435);send('pointermove');draw();
  assert.equal(renderer.decalPreview.part,'body');
  assert.equal(renderer.solid.length,2);
  assert.ok(renderer.solid[1].alpha>0&&renderer.solid[1].alpha<1);
  assert.equal(renderer.outfit.decals,undefined);
  assert.equal(renderer.ship.decals.length,0);
  assert.equal(shop.history.length,0);
  send('pointermove',900,435);draw();
  const preview=renderer.decalPreview;
  assert.equal(preview.part,'rightWing');
  assert.equal(shop.draft.decals,undefined);
  send('pointerdown',900,435);
  assert.equal(shop.draft.decals,undefined);
  send('pointerup',900,435);draw();
  assert.equal(renderer.decalPreview,null);
  assert.deepEqual(renderer.ship.decals[0].mesh.vertices,preview.mesh.vertices);
  assert.equal(renderer.solid[1].alpha,1);
  assert.equal(shop.draft.decals[0].angle,37);
  send('pointermove',900,435);draw();
  assert.equal(renderer.decalPreview,null);
  send('pointerdown',900,435);send('pointerup',900,435);draw();
  assert.equal(shop.draft.decals.length,1);
  assert.equal(shop.history.length,1);
});

test('leaving the ship, engines, pointer cancellation, camera drags and touch cannot leave a ghost or a stamp',t=>{
  const {shop,renderer,send,draw}=decalControls(t);
  for(const destination of [['pointermove',650,370],['pointermove',12,15],['pointerleave']]){
    send('pointermove');draw();assert.ok(renderer.decalPreview);
    send(...destination);draw();assert.equal(renderer.decalPreview,null);
  }
  send('pointermove');send('pointerleave');draw();
  send('pointermove',850,340,{pointerType:'touch'});draw();
  assert.equal(renderer.decalPreview,null);
  send('pointermove');draw();send('pointerdown');send('pointercancel');draw();
  send('pointermove');draw();send('pointerdown');send('pointermove',920,340);send('pointerup',920,340);draw();
  shop.dialog.classList.contains=()=>true;send('pointermove');draw();
  assert.equal(renderer.decalPreview,null);
  assert.equal(shop.draft.decals,undefined);
  assert.equal(shop.history.length,0);
});

test('free rotation keeps the attachment and groups a slider drag or a wheel gesture into one undo',t=>{
  const {shop,editor,send,draw}=decalControls(t);
  send('pointerdown');send('pointerup');draw();
  const original=shop.draft.decals[0];
  for(const angle of [9,37,116,287,359])editor.rotateTo(angle);
  draw();
  assert.deepEqual({...shop.draft.decals[0]},{...original,angle:359});
  assert.equal(shop.history.length,2);
  assert.equal(shop.history.at(-1).decals[0].angle,0);
  let prevented=0;
  const wheel=(timeStamp,x=850)=>send('wheel',x,340,{deltaY:100,timeStamp,preventDefault(){prevented++}});
  wheel(100);assert.equal(shop.draft.decals[0].angle,0);
  wheel(150);wheel(160,1075);draw();
  assert.equal(prevented,2);
  assert.equal(shop.draft.decals[0].angle,1);
  assert.equal(shop.history.length,3);
  assert.equal(shop.history.at(-1).decals[0].angle,359);
  wheel(800);draw();
  assert.equal(shop.history.length,4);
  assert.equal(shop.history.at(-1).decals[0].angle,1);
});

test('editing, dragging and removing individual decals leave previous undo snapshots intact',()=>{
  const {shop,fire,DecalEditor}=decalBench();
  const editor=Object.assign(Object.create(DecalEditor.prototype),{
    shop,brush:{...fire,id:'bolt',color:'#ffe203'},selected:-1,colors:new Map(),hint:{},sync(msg){this.message=msg;}
  });
  shop.renderer.setShuttle=()=>{};
  const drop=(clientX,clientY,index=-1)=>editor.drop(index,{clientX,clientY});
  drop(650,370);assert.match(editor.message,/propulsores/);assert.equal(shop.history.length,0);
  drop(850,340);drop(900,435);
  const before=shop.draft.decals;
  editor.edit('color','#aabbcc');editor.rotateTo(23);editor.edit('more');editor.edit('flip');
  drop(900,215,1);
  assert.equal(shop.draft.decals[1].part,'cockpit');assert.equal(shop.draft.decals[1].angle,23);
  assert.equal(shop.draft.decals[1].scale,120);assert.equal(shop.draft.decals[1].flip,true);
  assert.equal(shop.draft.decals[1].color,'#aabbcc');
  assert.equal(before[1].part,'rightWing');assert.equal(before[1].color,'#ffe203');
  drop(650,370,1);assert.equal(shop.draft.decals[1].part,'cockpit');
  editor.edit('remove');assert.equal(shop.draft.decals.length,1);
  assert.equal(shop.history.at(-1).decals.length,2);
  editor.select(0);editor.edit('remove');assert.equal(shop.draft.decals,undefined);
});

test('both flight meshes carry decals and the software depth buffer masks hidden paint',t=>{
  const {anchor,fire,OrbitRenderer,OrbitRaster,ShipDecals,shop,BAY_SHIP}=decalBench();
  const renderer=Object.create(OrbitRenderer.prototype);
  const original=ShipDecals.artwork,texture={};
  t.after(()=>{ShipDecals.artwork=original;});
  ShipDecals.artwork=()=>texture;
  const decal={...fire,...anchor(850,340)};
  renderer.setShuttle({decals:[decal]});
  assert.equal(renderer.ship.decals.length,1);assert.equal(renderer.distantShip.decals.length,1);
  const old=renderer.ship.hull;
  renderer.setShuttle({decals:[{...decal,angle:30}]});
  assert.equal(renderer.ship.hull,old);
  renderer.ready=true;renderer.begin(1280,720,shop.camera.focal,0);
  renderer.shuttle(shop.camera.eye(BAY_SHIP.position),BAY_SHIP.size,shop.camera.orientation,0,shop.camera.light);
  assert.equal(renderer.solid[1].decal,texture);
  const pixels=ShipDecals.texels;
  t.after(()=>{ShipDecals.texels=pixels;});
  ShipDecals.texels=()=>({w:1,h:1,pixels:[0,0,0,255]});
  const raster=Object.assign(new OrbitRaster({getContext:()=>({})},[]),{
    w:640,h:360,f:shop.camera.focal/2,chartFill:0,
    frame:{data:new Uint8ClampedArray(640*360*4)},depth:new Float32Array(640*360)
  });
  raster.draw(renderer.solid[0],true);
  const prev=raster.frame.data.slice(),depth=raster.depth.slice();
  raster.draw(renderer.solid[1],true);
  assert.ok(raster.frame.data.some((v,i)=>v!==prev[i]));
  assert.deepEqual(raster.depth,depth);
  renderer.setShuttle({});assert.equal(renderer.ship.decals.length,0);
});

test('removing pending OVNI purchases leaves the purchased design, owned decals and classic fittings intact',async()=>{
  const {shop,byId}=checkoutBench({credits:10,purchases:{'decals:fire':200,'disc:prism':210,'canopy:crystal':250,'accessory:fan':180}});
  const own={id:'fire'},classic={id:'dragon'};
  Object.assign(shop.draft,{model:'ovni',wings:'flecha',decals:[classic],ovniKit:{
    disc:'prism',canopy:'crystal',drive:'prisma3',accessory:'fan',decals:[{id:'bolt'},own]
  }});
  shop.decals.selected=1;
  await shop.depart(true);
  assert.equal(byId('compra-confirmar').hidden,true);
  assert.match(byId('compra-saldo').textContent,/Faltam 515 créditos/);
  shop.removeOrder();
  assert.equal(shop.decals.selected,0);
  assert.equal(shop.draft.ovniKit.decals[0],own);
  assert.equal(shop.draft.ovniKit.drive,undefined);
  assert.equal(shop.draft.ovniKit.disc,'prism');
  assert.equal(shop.draft.ovniKit.canopy,'crystal');
  assert.equal(shop.draft.ovniKit.accessory,'fan');
  assert.equal(shop.draft.wings,'flecha');
  assert.equal(shop.draft.decals[0],classic);
  assert.equal(shop.history.at(-1).ovniKit.drive,'prisma3');
  assert.equal(shop.history.at(-1).ovniKit.decals.length,2);
});

test('OVNI models show prices and ownership while all lamp colors are plain controls',()=>{
  const {OVNI_OPTIONS,OVNI_GLOWS,shipPrice}=require('../dist/modelos.js');
  for(const unlimited of [false,true]){
    const {shop,node}=checkoutBench({unlimited,purchases:{'accessory:fan':180}});
    shop.draft.model='ovni';
    shop.paintTarget='all';
    const start=shop.offers.length;
    for(const part of Object.keys(OVNI_OPTIONS))shop.setupDiscTab({part,field:node()},node());
    assert.equal(shop.lamps.children.length,OVNI_GLOWS.length+1);
    for(const control of shop.lamps.children){
      assert.doesNotMatch(control.attributes['aria-label'],/créditos|Comprado/);
      assert.equal(control.children.length,0);
    }
    shop.showPrices();
    const offers=shop.offers.slice(start);
    assert.equal(offers.filter(o=>o.part==='accessory').length,18);
    for(const {part,item,label,input} of offers){
      const price=shipPrice(part,item.id,shop.workshop);
      const expected=item.id==='fan'&&!unlimited?'Comprado':price?price+' créditos':'Padrão';
      assert.ok(label.title.includes(expected),label.title);
      assert.ok(input.attributes['aria-label'].includes(expected));
    }
    assert.equal(offers.some(o=>o.part==='glow'||o.part==='ovniPaint'),false);
    assert.match(offers.find(o=>o.item.id==='sp480').label.title,/Clássica e OVNI/);
    assert.doesNotMatch(offers.find(o=>o.item.id==='crystal').label.title,/Clássica e OVNI/);
    assert.equal(shop.workshop.unlimited,unlimited);
  }
});

test('OVNI checkout lists designs once, updates the balance and restores the original lamps',async()=>{
  const {shop,byId,client,calls}=checkoutBench({credits:1250});
  Object.assign(shop.draft,{model:'ovni',ovniPaint:'azul',ovniKit:{
    disc:'prism',canopy:'sp469',drive:'triplo',pattern:'rays',lights:'pulse',glowColor:'#ff4339',
    accessories:{slot1:{type:'fan'},slot2:{type:'fan',color:'#5aaaff'}}
  }});
  shop.changeDisc('glowColor','#39ffdf');
  assert.equal(shop.draft.ovniKit.glowColor,undefined);
  assert.equal(byId('oficina-salvar').dataset.total,1020);
  await shop.depart(true);
  assert.deepEqual(byId('compra-itens').children.map(el=>el.children[0].textContent).sort(),[
    'Disco · Prisma','Cabine · Cometa','Propulsores · Triplo','Grafismo · Raios',
    'Luzes · Pulso','Turbina · Hélice'
  ].sort());
  const shared=byId('compra-itens').children.map(row=>row.children[0]).filter(el=>el.children.length);
  assert.deepEqual(shared.map(el=>el.textContent).sort(),['Cabine · Cometa','Propulsores · Triplo']);
  assert.equal(byId('compra-retirar').hidden,false);
  assert.equal(calls.length,0);
  assert.match(byId('compra-saldo').textContent,/230 créditos/);
  await byId('compra-confirmar').onclick();
  assert.equal(calls.length,1);
  assert.equal(client.journey.credits,230);
  assert.equal(byId('oficina-salvar').dataset.total,0);
  assert.equal(byId('oficina-salvar').innerHTML,'Salvar e decolar');
});

test('removing unpaid OVNI choices preserves free colors and poses without keeping orphaned stickers',async()=>{
  const purchases={'accessory:fan':180,'decals:fire':200};
  const {shop,calls,byId}=checkoutBench({purchases});
  const kept={id:'fire',part:'slot1'},pose={at:[900,201,300]};
  Object.assign(shop.draft,{model:'ovni',ovniPaint:'azul',ovniKit:{
    disc:'stellar',bodyColor:'#5aaaff',glassColor:'#234567',glowColor:'#ff4339',
    accessories:{slot1:{type:'fan',color:'#123456'},slot3:{type:'ruby'}},
    mountPoses:{slot1:pose,slot3:{tilt:24}},decals:[kept,{id:'fire',part:'slot3'}]
  }});
  await shop.depart(true);
  shop.removeOrder();
  assert.equal(calls.length,0);
  assert.equal(shop.draft.ovniPaint,'azul');
  assert.deepEqual(structuredClone(shop.draft.ovniKit),{bodyColor:'#5aaaff',
    glassColor:'#234567',glowColor:'#ff4339',accessories:{slot1:{type:'fan',color:'#123456'}},
    mountPoses:{slot1:pose},decals:[kept]});
  assert.equal(shop.history.at(-1).ovniKit.accessories.slot1.color,'#123456');
  assert.equal(byId('oficina-salvar').dataset.total,0);
});

test('painting an OVNI with no balance only offers to save, even with a custom lamp color',async()=>{
  const {shop,calls,byId}=checkoutBench({credits:0});
  shop.draft.model='ovni';
  shop.paintDisc('all','#123abc');
  shop.paintDisc('glassColor','#fa8340');
  shop.changeDisc('glowColor','#cd3aff');
  assert.equal(byId('oficina-salvar').dataset.total,0);
  assert.equal(byId('oficina-salvar').innerHTML,'Salvar e decolar');
  await shop.depart(true);
  assert.equal(calls.length,1);
  assert.equal(calls[0].body.purchase,undefined);
  assert.equal(shop.equipped.ovniKit.bodyColor,'#123abc');
  assert.equal(shop.equipped.ovniKit.glassColor,'#fa8340');
  assert.equal(shop.equipped.ovniKit.glowColor,'#cd3aff');
});

function previewBench(){
  const app=checkoutBench(),{shop,byId,client,sandbox}=app;
  client.session={student:{role:'student'}};
  client.firstOvniVisit=()=>assert.fail('inspecting the OVNI should not consume a visit');
  const events={},zone=byId('oficina-giro');
  Object.assign(zone,{addEventListener:(name,fn)=>{events[name]=fn;},setPointerCapture(){},hasPointerCapture:()=>false});
  Object.assign(sandbox,{TAU:Math.PI*2,limit:(n,a,b)=>Math.max(a,Math.min(b,n)),requestAnimationFrame:()=>1});
  byId('nave-classica').focus=()=>{byId('nave-classica').focused=true;};
  byId('ovni-cadeado').toggleAttribute=()=>{};
  shop.bench={clientWidth:1200,clientHeight:750,classList:{remove(){}}};
  shop.scene.reduced={matches:true};
  shop.dialog.classList={contains:()=>false,remove(){},toggle(){}};
  shop.renderer.setShuttle=outfit=>{shop.display=outfit;};
  shop.tabs=[];shop.setupFleet();shop.enableRotation();
  shop.panel.dataset.category='paint';
  shop.useModelTabs=()=>{};
  shop.choose=part=>{shop.panel.dataset.category=part;shop.syncFleet();shop.updateOrder();};
  shop.preview=()=>{};
  return {...app,events};
}

test('a locked student can inspect the OVNI repeatedly, rotate it and return to the unchanged classic draft',async()=>{
  const {shop,byId,client,events,calls}=previewBench();
  shop.draft.wings='sp778';shop.history.push({...shop.equipped});
  shop.updateOrder();assert.equal(byId('oficina-salvar').dataset.total,350);
  shop.panel.dataset.category='wings';shop.yaw=1;shop.pitch=.62;
  const draft=structuredClone(shop.draft),original=structuredClone(shop.equipped);
  for(const seen of [false,true]){
    client.journey.ovniVisits={preview:seen};
    byId('nave-ovni').onclick();
    assert.equal(shop.display.model,'ovni');
    assert.equal(byId('nave-ovni').attributes['aria-pressed'],'true');
    assert.equal(byId('ovni-bloqueio').hidden,false);
    assert.ok(byId('category-options').inert&&byId('oficina-categorias').inert);
    assert.ok(!shop.panel.inert&&!byId('nave-classica').disabled);
    assert.ok(byId('oficina-salvar').disabled);
    assert.equal(byId('oficina-salvar').attributes['aria-label'],'Salvar e decolar');
    const {yaw,pitch}=shop;
    const pointer={button:0,isPrimary:true,pointerId:1,clientX:350,clientY:280};
    events.pointerdown(pointer);
    events.pointermove({...pointer,clientX:225,clientY:225});
    events.pointerup({...pointer,type:'pointerup'});
    assert.notEqual(shop.yaw,yaw);assert.notEqual(shop.pitch,pitch);
    const rotated=shop.yaw;
    events.keydown({key:'ArrowLeft',preventDefault(){}});
    assert.notEqual(shop.yaw,rotated);
    const disc=structuredClone(shop.draft);
    shop.selectCategory('disc');shop.applyColor('#123456');shop.changeDisc('disc','prism');
    assert.equal(shop.panel.dataset.category,'paint');assert.deepEqual(shop.draft,disc);
    await shop.depart(true);
    shop.checkout.open=true;await shop.buyParts({'disc:prism':210});shop.checkout.open=false;
    assert.deepEqual(calls,[]);assert.equal(shop.phase,'edit');
    byId('nave-classica').onclick();
    assert.equal(shop.display,shop.draft);assert.deepEqual(shop.draft,draft);
    assert.equal(shop.yaw,1);assert.equal(shop.pitch,.62);assert.equal(shop.panel.dataset.category,'wings');
    assert.ok(!byId('category-options').inert&&!byId('oficina-categorias').inert);
    assert.ok(byId('nave-classica').focused&&byId('ovni-bloqueio').hidden);
    assert.equal(byId('oficina-salvar').disabled,false);
    assert.equal(byId('oficina-salvar').dataset.total,350);
    assert.equal(shop.history.length,1);assert.deepEqual(shop.equipped,original);
  }
});

test('leaving a locked OVNI preview without saving departs with the equipped classic and no charges',async()=>{
  const {shop,byId,calls}=previewBench();
  shop.draft.wings='sp778';
  byId('nave-ovni').onclick();
  assert.equal(shop.display.model,'ovni');
  await shop.depart(false);
  assert.equal(shop.phase,'out');assert.equal(shop.saved,false);assert.ok(!shop.ovniInspection);
  assert.equal(shop.display,shop.equipped);assert.notEqual(shop.display.model,'ovni');
  assert.notEqual(shop.display.wings,'sp778');assert.deepEqual(calls,[]);
  assert.ok(!byId('category-options').inert&&!byId('oficina-categorias').inert);
});

test('an unlocked student can customize and save the OVNI after previously inspecting it',async()=>{
  const {shop,byId,client,calls}=previewBench();
  byId('nave-ovni').onclick();byId('nave-classica').onclick();
  client.journey.workshop.ovniUnlocked=true;shop.showPrices();
  byId('nave-ovni').onclick();
  assert.equal(shop.draft.model,'ovni');assert.ok(!shop.ovniInspection);
  assert.equal(byId('oficina-salvar').disabled,false);assert.equal(byId('ovni-bloqueio').hidden,true);
  assert.ok(!byId('category-options').inert&&!byId('oficina-categorias').inert);
  await shop.depart(true);
  assert.equal(calls.length,1);assert.equal(calls[0].body.model,'ovni');assert.equal(shop.phase,'out');
});
