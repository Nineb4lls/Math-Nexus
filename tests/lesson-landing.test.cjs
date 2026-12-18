const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../dist');
function setup(){
  const ctx=vm.createContext({});
  for(const file of ['questoes-planeta1.js','planetas.js','modelos.js','sistema.js','pouso.js','pouso-modelos.js','espaco.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
  return ctx;
}
test('landing stays outside every planet and keeps a proportional hull in portrait and landscape',()=>{
  const ctx=setup();
  const paths=vm.runInContext(`(()=>{
    const result=[];
    for(const [w,h] of [[1536,742],[390,844],[844,390]])for(let i=0;i<WORLDS.length;i++){
      const scene=Object.create(StarJourney.prototype);
      Object.assign(scene,{w,h,portrait:w/h<.9,mode:'home',active:i,current:i,clock:0,orbitalTime:0,orbit:{yaw:0,pitch:0},mapRotation:IDENTITY3,reduced:{matches:false}});
      scene.chart=new SolarChart(w,h);scene.syncView();
      const body=scene.worlds[i],start=scene.berthPose(scene.restPoint(i),1);
      const landing={offset:[start.pos.x-body.x,start.pos.y-body.y,start.pos.z-body.z],rotation:start.rotation,size:SHIP_SCALE,t:0};
      let minimum=Infinity,previous=null,maxStep=0;
      for(let step=0;step<=300;step++){
        landing.t=step*LESSON_LANDING_SECONDS/300;const p=lessonLandingPose(landing,body);
        const distance=Math.hypot(p.pos.x-body.x,p.pos.y-body.y,p.pos.z-body.z)/body.r;
        minimum=Math.min(minimum,distance);
        if(previous)maxStep=Math.max(maxStep,Math.hypot(p.pos.x-previous.x,p.pos.y-previous.y,p.pos.z-previous.z)/body.r);
        previous=p.pos;
      }
      const end=lessonLandingPose(landing,body),p=scene.project(end.pos,scene.camera),sphere=planetScreenSphere(scene,body,scene.camera);
      result.push({w,h,i,minimum,maxStep,scale:end.size/body.r,screenRatio:2.5*end.size*p.k/(2*sphere.r),thrust:end.thrust});
    }return result;
  })()`,ctx);
  for(const p of paths){assert.ok(p.minimum>1,JSON.stringify(p));assert.ok(p.maxStep/(5.4/300)<5,JSON.stringify(p));assert.ok(Math.abs(p.scale-.115)<1e-9);assert.ok(p.screenRatio>.08&&p.screenRatio<.18,JSON.stringify(p));assert.equal(p.thrust,0);}
});
test('touchdown callback runs once, only after landing, and reduced motion skips the wait',()=>{
  const ctx=setup();
  const result=vm.runInContext(`(()=>{
    const scene=Object.create(StarJourney.prototype),body={x:0,y:0,z:20,r:1};let done=0;
    Object.assign(scene,{worlds:[body],active:0,clock:0,planetRotation:()=>IDENTITY3,mapAttitude:r=>r,lastShip:{pos:{x:-1,y:-2,z:19},rotation:IDENTITY3,size:SHIP_SCALE},reduced:{matches:false}});
    scene.landForLesson(()=>done++);scene.landForLesson(()=>done+=100);
    const before=done;scene.finishLessonLanding();scene.finishLessonLanding();const after=done;
    scene.reduced.matches=true;scene.landForLesson(()=>done++);
    return {before,after,reduced:done,docked:!!scene.lessonDocked,pending:!!scene.lessonLanding};
  })()`,ctx);
  assert.equal(result.before,0);assert.equal(result.after,1);assert.equal(result.reduced,2);assert.equal(result.docked,true);assert.equal(result.pending,false);
});

test('arrival lifts before the slow descent and deploys the tripod before touchdown',()=>{
  const ctx=setup();const r=vm.runInContext(`(()=>{
    const body={x:0,y:0,z:20,r:1},l={offset:[-1,-2,-1],rotation:IDENTITY3,size:.205};
    const at=t=>lessonLandingPose({...l,t},body);
    return {approach:at(1.65),lift:at(2.25),descent:at(3.3),end:at(4.3)};
  })()`,ctx);
  assert.ok(r.lift.pos.y<r.approach.pos.y);assert.ok(r.descent.pos.y>r.lift.pos.y);assert.ok(r.end.pos.y>r.descent.pos.y);
  assert.equal(r.approach.gear,0);assert.equal(r.end.gear,1);assert.ok(r.descent.gear===1);assert.equal(r.end.thrust,0);
});
test('flag geometry waves while the mast and surface anchor stay fixed',()=>{
  const ctx=setup();const result=vm.runInContext(`(()=>{
    const a=conquestFlagGeometry(0),b=conquestFlagGeometry(1),n=conquestFlagAnchor(WORLDS[0]);
    const rotated=apply3(rotX(1.2),n);
    return {samePole:Array.from(a.vertices.slice(0,18*12)).every((v,i)=>v===b.vertices[i]),moving:Array.from(a.vertices).some((v,i)=>v!==b.vertices[i]),finite:Array.from(b.vertices).every(Number.isFinite),radius:Math.hypot(...rotated),moved:Math.hypot(...rotated.map((v,i)=>v-n[i]))};
  })()`,ctx);
  assert.equal(result.samePole,true);assert.equal(result.moving,true);assert.equal(result.finite,true);assert.ok(Math.abs(result.radius-1)<1e-9);assert.ok(result.moved>.5);
});

test('touchdown suspension compresses then settles with planted feet',()=>{
const ctx=setup();const r=vm.runInContext(`(()=>{const body={x:0,y:0,z:0,r:1},l={offset:[-1,-2,-1],rotation:IDENTITY3,size:.205};return [4.3,4.5,5.4].map(t=>{const p=lessonLandingPose({...l,t},body);return {compression:p.suspension,foot:Math.hypot(p.pos.x,p.pos.y,p.pos.z)-p.size*(.64-p.suspension)};});})()`,ctx);
assert.equal(r[0].compression,0);assert.ok(r[1].compression>r[2].compression);assert.ok(r[2].compression>0);for(const p of r)assert.ok(Math.abs(p.foot-1)<1e-8);
});

test('parked ship follows the surface rotation without changing contact altitude',()=>{
 const ctx=setup();const r=vm.runInContext(`(()=>{const body={x:2,y:3,z:20,r:2},rotation=rotY(.8),p=lessonLandingPose({t:LESSON_LANDING_SECONDS,offset:[-1,-3,-1],rotation:IDENTITY3,size:.2},body),anchor=anchorLandingPose(p,body,rotation),same=dockedLandingPose(anchor,body,rotation),turned=dockedLandingPose(anchor,body,mul3(rotX(.6),rotation));return {p,same,turned,body};})()`,ctx);
 for(const k of ['x','y','z'])assert.ok(Math.abs(r.p.pos[k]-r.same.pos[k])<1e-9);
 const radius=p=>Math.hypot(p.x-r.body.x,p.y-r.body.y,p.z-r.body.z);assert.ok(Math.abs(radius(r.p.pos)-radius(r.turned.pos))<1e-9);assert.ok(Math.abs(r.p.pos.y-r.turned.pos.y)>.01);
});

test('takeoff lifts clear, retracts feet and reaches the flight berth from rotated surfaces',()=>{const ctx=setup();const results=vm.runInContext(`(()=>{const body={x:0,y:0,z:0,r:1},target={pos:{x:-1.5,y:-1.7,z:-.4},rotation:IDENTITY3,size:.205};return [0,1,2,3].map(angle=>{const n=apply3(rotX(angle),[0,-1,0]),start={pos:{x:n[0]*1.07,y:n[1]*1.07,z:n[2]*1.07},rotation:IDENTITY3,size:.115,suspension:.045},f={start,body};let minimum=Infinity;for(let i=0;i<=100;i++){const p=lessonTakeoffPose({...f,t:i*3.2/100},body,target);minimum=Math.min(minimum,Math.hypot(p.pos.x,p.pos.y,p.pos.z));}return {minimum,end:lessonTakeoffPose({...f,t:3.2},body,target),target};});})()`,ctx);for(const r of results){assert.ok(r.minimum>1);assert.equal(r.end.gear,0);for(const k of ['x','y','z'])assert.ok(Math.abs(r.end.pos[k]-r.target.pos[k])<1e-8);}});

test('perfect flag keeps the moving cloth and has its own luminous gold frames',()=>{
  const ctx=setup();
  const flag=vm.runInContext(`(()=>{
    const blue=conquestFlagGeometry(0),gold=conquestFlagGeometry(0,true),later=conquestFlagGeometry(.7,true);
    const colour=18*VERTEX_SIZE+8;
    return {cached:blue===conquestFlagGeometry(0,false)&&gold===conquestFlagGeometry(0,true),
      sameCloth:blue.vertices.every((v,k)=>k%VERTEX_SIZE>=8||v===gold.vertices[k]),
      blue:blue.vertices.slice(colour,colour+4),gold:gold.vertices.slice(colour,colour+4),
      moves:later.vertices[colour+1]!==gold.vertices[colour+1]};
  })()`,ctx);
  assert.ok(flag.cached&&flag.sameCloth&&flag.moves);
  assert.ok(flag.blue[2]>flag.blue[0]&&flag.gold[0]>flag.gold[1]&&flag.gold[1]>flag.gold[2]);
  assert.ok(flag.gold[3]>1.4);
});

test('each solid spark lifts from sampled terrain and reaches the moving hull in planet coordinates',()=>{
  const ctx=setup();
  const result=vm.runInContext(`(()=>{
    const field={pixels:Uint8Array.from({length:32},(_,i)=>90+i*2),w:8,h:4};
    const body={x:-2,y:1,z:11,r:1.12};
    const pose=lessonLandingPose({t:LESSON_LANDING_SECONDS,rotation:IDENTITY3,size:.2,offset:[0,0,0]},body);
    const dock=anchorLandingPose(pose,body,mul3(rotY(2),rotX(.33))),burst=conquestBurst(dock,field,generator(9));
    const rotation=mul3(rotY(-.6),rotX(.4)),ship=dockedLandingPose(dock,body,rotation);
    const paths=burst.particles.every(p=>{
      const start=sparkPosition(burst,p,0),mid=sparkPosition(burst,p,.5),end=apply3(rotation,sparkPosition(burst,p,1));
      const error=Math.hypot(body.x+body.r*end[0]-ship.pos.x,body.y-body.r*end[1]-ship.pos.y,body.z-body.r*end[2]-ship.pos.z);
      return Math.abs(Math.hypot(...start)-surfaceRadius(field,unit(start)))<1e-8&&Math.hypot(...mid)>1.1&&error<1e-8;
    });
    const models=[],lights=[];
    const renderer={paintedModel:(mesh,center,matrix,light,size)=>models.push({mesh,center,matrix,size}),glow:center=>lights.push(center)};
    const render=()=>submitConquestBurst(renderer,burst,body,{x:0,y:0,z:0},rotation,300);
    render();const before=models.length;burst.time=1.25;render();const during=models.length;burst.time=burst.duration;render();
    return {paths,before,during,after:models.length,
      solid:models.every(({mesh,center,matrix,size},i)=>mesh===conquestSparkGeometry()&&mesh.indices.length>0&&
        center===lights[i]&&size>0&&[...center,...matrix].every(Number.isFinite))};
  })()`,ctx);
  assert.ok(result.paths&&result.solid);
  assert.equal(result.before,0);assert.ok(result.during>1);assert.equal(result.after,result.during);
});

test('return restores touchdown after a long quiz, respects reduced motion and clears particles on exit',()=>{
  const ctx=setup();
  const result=vm.runInContext(`(()=>{
    const s=Object.create(StarJourney.prototype),body={x:0,y:0,z:20,r:1};
    Object.assign(s,{w:1200,mode:'home',worlds:[body],active:0,clock:38,orbitalTime:0,conquestSites:[],
      planets:{topology:[{field:null}]},orbit:{yaw:.74,pitch:.48},camera:{map:0},visibleMapRotation:IDENTITY3,
      lastShip:{pos:{x:-1,y:-2,z:19},rotation:IDENTITY3,size:SHIP_SCALE},reduced:{matches:false},
      syncView(){},pointer:{x:0,y:0},parallax:{x:0,y:0}});
    s.landForLesson(()=>{});s.finishLessonLanding();const dock=s.lessonDocked;
    s.clock+=260;s.celebrateConquest();
    const normal=apply3(s.surfaceRotation(0),unit(dock.local));
    const visible=normal[1]>.6&&normal[2]>.1&&dock===s.lessonDocked;
    const duration=s.conquestBurst.duration;s.update(duration+.01);const ended=!s.conquestBurst;
    s.celebrateConquest();s.takeOffFromLesson(()=>{});const left=!s.conquestBurst;
    s.lessonTakeoff=null;s.reduced.matches=true;s.celebrateConquest();
    return {visible,ended,left,reduced:!s.conquestBurst&&!!s.lessonDocked};
  })()`,ctx);
  assert.ok(result.visible&&result.ended&&result.left&&result.reduced);
});

test('white light starts at emission on the planet and only at hull contact on the ship',()=>{
  const result=vm.runInContext(`(()=>{
    const body={x:-1,y:0,z:12,r:1.12};
    const pose=lessonLandingPose({t:LESSON_LANDING_SECONDS,rotation:IDENTITY3,size:.2,offset:[0,0,0]},body);
    const dock=anchorLandingPose(pose,body,mul3(rotY(.63),rotX(.4)));
    const burst=conquestBurst(dock,null,generator(47));
    const lightsAt=time=>{burst.time=time;return conquestLights(burst);};
    const firstLaunch=Math.min(...burst.particles.map(p=>p.delay));
    const firstHit=Math.min(...burst.particles.map(p=>p.contact));
    const lastHit=Math.max(...burst.particles.map(p=>p.contact));
    const contacts=burst.particles.every(p=>{
      const point=sparkPosition(burst,p,(p.contact-p.delay)/p.flight);
      const distance=Math.hypot(...point.map((v,k)=>v-dock.local[k]))/dock.scale;
      return p.contact>p.delay&&p.contact<p.delay+p.flight&&distance>.3&&distance<1.1;
    });
    return {contacts,before:lightsAt(firstLaunch),launch:lightsAt(firstLaunch+.45),approach:lightsAt(firstHit-.001),
      overlap:lightsAt(firstHit+.35),late:lightsAt(lastHit),fade:lightsAt(lastHit+.43),done:lightsAt(burst.duration)};
  })()`,setup());
  assert.ok(result.contacts);
  assert.equal(result.before.planet,0);
  assert.ok(result.launch.planet>0&&result.launch.planet<1);
  assert.equal(result.approach.ship,0);
  assert.ok(result.overlap.planet>0&&result.overlap.ship>0&&result.overlap.ship<1);
  assert.equal(result.late.planet,0);
  assert.ok(result.late.ship>result.fade.ship&&result.fade.ship>0);
  assert.equal(result.done.planet,0);assert.equal(result.done.ship,0);
});

test('lunar flights clear the parent and moon in portrait and landscape',()=>{
  const ctx=setup();
  const rows=vm.runInContext(`(()=>{
    const rows=[];
    for(const [w,h] of [[1536,742],[390,844],[844,390]])for(const [active,index] of [[0,0],[2,0],[2,1],[4,0]]){
      const scene=Object.create(StarJourney.prototype);
      Object.assign(scene,{w,h,portrait:w/h<.9,mode:'home',active,current:active,clock:0,
        orbit:{yaw:0,pitch:0},mapRotation:IDENTITY3,reduced:{matches:false},moonTargets:[{world:active,satellite:ORBITS[active].moons[index],button:{style:{},classList:{toggle(){}}}}]});
      scene.chart=new SolarChart(w,h);
      for(let t=0;t<600;t+=13){
        scene.orbitalTime=t;scene.syncView();scene.placeMoonTarget(scene.camera);
        if(scene.moonTargets[0].button.hidden)continue;
        const parent=scene.worlds[active];scene.landForLesson(()=>{},null,ORBITS[active].moons[index]);
        const trip=scene.lessonLanding;
        for(let frame=0;frame<=60;frame++){
          trip.t=frame*MOON_LANDING_SECONDS/60;scene.syncView();
          const pose=moonLandingPose(trip,trip.moon),p=pose.pos,q=scene.project(p,scene.camera);
          const gap=b=>Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z)-b.r;
          if(!q||!(q.x>=0&&q.x<=w&&q.y>=0&&q.y<=h&&gap(parent)>pose.size&&gap(scene.lunarPosition)>pose.size*.54))
            throw Error('Invalid approach at '+[w,t,frame]);
        }
        scene.finishLessonLanding();scene.takeOffFromLesson(()=>{});
        rows.push(!!scene.lessonTakeoff.moon);
        scene.lessonTakeoff=null;scene.lastShip=null;
      }
    }
    return rows;
  })()`,ctx);
  assert.ok(rows.length>325&&rows.every(Boolean));
});

test('Each system has distinct lunar materials and one classic moon, separate from planet textures',()=>{
  const ctx=setup();
  const stages=vm.runInContext(`[WORLDS,SECOND_SYSTEM_WORLDS,THIRD_SYSTEM_WORLDS].map(worlds=>{
    selectSolarSystem(worlds);
    return ORBITS.flatMap(o=>o.moons.map(m=>moonSurface(m)));
  })`,ctx);
  const catalog=vm.runInContext('Array.from(MOON_SURFACES.values())',ctx);
  const first=vm.runInContext('WORLDS.length',ctx);
  const seen=new Set();
  for(const moons of stages){
    assert.equal(moons.filter(m=>m.id==='classica').length,1);
    assert.ok(moons.filter(m=>m.id!=='classica').length>=moons.length/2);
    assert.equal(new Set(moons.map(m=>m.textureIndex)).size,moons.length);
    for(const surface of moons){
      assert.ok(surface.airless);
      assert.equal(catalog[surface.textureIndex-first],surface);
      seen.add(surface.file);
    }
  }
  assert.equal(seen.size,catalog.length);
  for(const file of seen)for(const ending of ['.webp','-material.webp']){
    const data=fs.readFileSync(path.join(root,'assets',file+ending));
    assert.equal(data.toString('ascii',8,12),'WEBP');
  }
});

test('Lunar touchdowns sample the height field of the selected moon in either system',()=>{
  const rows=vm.runInContext(`(()=>{
    const rows=[],topology=Array.from({length:WORLDS.length+MOON_SURFACES.size},(_,i)=>({
      field:{w:1,h:1,pixels:[116+i]}
    }));
    for(const worlds of [WORLDS,SECOND_SYSTEM_WORLDS]){
      selectSolarSystem(worlds);
      for(const [active,orbit] of ORBITS.entries())for(const moon of orbit.moons){
        const scene=Object.create(StarJourney.prototype);
        Object.assign(scene,{w:1280,h:720,mode:'home',active,current:active,clock:0,orbitalTime:0,
          chart:new SolarChart(1280,720),orbit:{yaw:0,pitch:0},mapRotation:IDENTITY3,
          planets:{topology},reduced:{matches:false}});
        scene.syncView();scene.landForLesson(()=>{},null,moon);
        const field=topology[moonSurface(moon).textureIndex].field;
        rows.push([scene.lessonLanding.surface,heightAt(field,0,0)]);
      }
    }
    return rows;
  })()`,setup());
  assert.equal(rows.length,10);
  for(const [actual,expected] of rows)assert.ok(Math.abs(actual-expected)<1e-8);
});
