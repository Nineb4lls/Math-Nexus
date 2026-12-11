const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../dist');
function setup(){
  const ctx=vm.createContext({});
  for(const file of ['questoes-planeta1.js','planetas.js','modelos.js','sistema.js','pouso.js','espaco.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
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
        landing.t=step*2.95/300;const p=lessonLandingPose(landing,body);
        const distance=Math.hypot(p.pos.x-body.x,p.pos.y-body.y,p.pos.z-body.z)/body.r;
        minimum=Math.min(minimum,distance);
        if(previous)maxStep=Math.max(maxStep,Math.hypot(p.pos.x-previous.x,p.pos.y-previous.y,p.pos.z-previous.z)/body.r);
        previous=p.pos;
      }
      const end=lessonLandingPose(landing,body),p=scene.project(end.pos,scene.camera),sphere=planetScreenSphere(scene,body,scene.camera);
      result.push({w,h,i,minimum,maxStep,scale:end.size/body.r,screenRatio:2.5*end.size*p.k/(2*sphere.r),thrust:end.thrust});
    }return result;
  })()`,ctx);
  for(const p of paths){assert.ok(p.minimum>1,JSON.stringify(p));assert.ok(p.maxStep<.05,JSON.stringify(p));assert.ok(Math.abs(p.scale-.09)<1e-9);assert.ok(p.screenRatio>.08&&p.screenRatio<.18,JSON.stringify(p));assert.equal(p.thrust,0);}
});
test('touchdown callback runs once, only after landing, and reduced motion skips the wait',()=>{
  const ctx=setup();
  const result=vm.runInContext(`(()=>{
    const scene=Object.create(StarJourney.prototype),body={x:0,y:0,z:20,r:1};let done=0;
    Object.assign(scene,{worlds:[body],active:0,lastShip:{pos:{x:-1,y:-2,z:19},rotation:IDENTITY3,size:SHIP_SCALE},reduced:{matches:false}});
    scene.landForLesson(()=>done++);scene.landForLesson(()=>done+=100);
    const before=done;scene.finishLessonLanding();scene.finishLessonLanding();const after=done;
    scene.reduced.matches=true;scene.landForLesson(()=>done++);
    return {before,after,reduced:done,docked:!!scene.lessonDocked,pending:!!scene.lessonLanding};
  })()`,ctx);
  assert.equal(result.before,0);assert.equal(result.after,1);assert.equal(result.reduced,2);assert.equal(result.docked,true);assert.equal(result.pending,false);
});
