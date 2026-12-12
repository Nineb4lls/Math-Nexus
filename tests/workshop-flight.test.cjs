const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

const ctx=vm.createContext({byId:()=>({focus(){}}),requestAnimationFrame:()=>1});
for(const file of ['questoes-planeta1','planetas','modelos','asteroide','sistema','espaco','oficina']){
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
function transit(scene,phase){
  const shop=Object.assign(Object.create(ShipWorkshop.prototype),{
    scene,phase,dialog:{setAttribute(){}},sound:{setView(){},setProgress(){},setDoorMotion(){}}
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

test('both flights turn smoothly, stay in frame and clear the open shutter level',()=>{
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
          assert.ok(distance(ship.rotation.slice(3,6),pose.rotation.slice(3,6))<.001);
          assert.ok(Math.abs(vdot(offset,pose.rotation.slice(0,3)))<.001);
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
