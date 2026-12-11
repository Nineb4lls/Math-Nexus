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
