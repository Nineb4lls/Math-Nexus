"use strict";
// Small solid meshes share the scene's lighting, depth buffer and software fallback.
function landingRod(mesh,a,b,r,paint){
  const direction=unit(b.map((v,i)=>v-a[i])),side=unit(vcross(direction,Math.abs(direction[1])>.9?[1,0,0]:[0,1,0])),other=vcross(direction,side);
  mesh.grid(1,8,(row,col)=>{
    const angle=col*TAU/8,n=side.map((v,i)=>v*Math.cos(angle)+other[i]*Math.sin(angle));
    const point=a.map((v,i)=>mix(v,b[i],row)+r*n[i]);point.normal=n;return point;
  },paint,{wrap:true});
}
const landingGearFrames=new Map();
function landingGearGeometry(amount,compression=0){
  const deployment=Math.round(limit(amount,0,1)*40),squash=Math.round(limit(compression,0,.12)*200),step=deployment*32+squash;if(landingGearFrames.has(step))return landingGearFrames.get(step);
  const u=deployment/40,c=squash/200,mesh=new MeshBuilder();
  for(const [x,z] of [[.67,0],[-.65,-.38],[-.65,.38]]){
    const side=z===0?0:Math.sign(z),hip=[x,-.19,z],knee=[x+(.08*(x>0?1:-1))*u,-.23-.20*u+c*.5,z+side*.10*u];
    const foot=[x+(.13*(x>0?1:-1))*u,-.25-.39*u+c,z+side*.18*u];
    landingRod(mesh,hip,knee,.035,[.19,.24,.28,.55]);landingRod(mesh,knee,foot,.022,[.68,.73,.75,.72]);
    mesh.grid(6,10,(row,col)=>{
      const phi=-Math.PI/2+row*Math.PI/6,theta=col*TAU/10;
      const n=[Math.cos(phi)*Math.cos(theta),Math.sin(phi),Math.cos(phi)*Math.sin(theta)];
      const point=[foot[0]+.115*n[0],foot[1]+.035*n[1],foot[2]+.085*n[2]];point.normal=unit([n[0]/.115,n[1]/.035,n[2]/.085]);return point;
    },[.16,.20,.23,.32],{wrap:true,flip:true});
  }
  const result=mesh.finish();landingGearFrames.set(step,result);return result;
}
const conquestFlagFrames=new Map();
function conquestFlagGeometry(time,gold=false){
  const frame=Math.floor(((time*.32)%1+1)%1*64),key=frame+(gold?64:0);
  if(conquestFlagFrames.has(key))return conquestFlagFrames.get(key);
  const phase=frame*TAU/64,mesh=new MeshBuilder();
  landingRod(mesh,[0,-.025,0],[0,.34,0],.006,gold?[1,.75,.25,.72]:[.72,.70,.56,.58]);
  const cloth=(x,y)=>[x,y,.027*(x/.235)*Math.sin(x*30-phase)+.008*(x/.235)*Math.sin(y*33+phase)];
  // Emissive gold keeps its colour on the night side. The highlight travels with the folds.
  const silk=(row,col)=>{
    const fold=.5+.5*Math.cos(col*.34-phase+row*.09);
    const gleam=fold**9;
    return [.95+.10*fold,.57+.22*fold+.15*gleam,.045+.12*fold+.42*gleam,1.6];
  };
  mesh.grid(7,20,(row,col)=>cloth(.008+.227*col/20,.328-.135*row/7),gold?silk:[.11,.50,.72,.08],{flip:true});
  // A small white pennant emblem is sewn onto the same moving cloth.
  mesh.grid(4,4,(row,col)=>{
    const x=.112+(col/4-.5)*.056,y=.262+(row/4-.5)*.055,p=cloth(x,y);p[2]+=.0012;return p;
  },gold?[1,1,1,1.6]:[.91,.97,.98,.05]);
  const result=mesh.finish();conquestFlagFrames.set(key,result);return result;
}
function conquestFlagAnchor(world,base=mul3(rotZ(world.eixo),rotY((.5-world.rot)*TAU))){
  const normal=unit([.18,.94,.29]);
  return [vdot(base.slice(0,3),normal),vdot(base.slice(3,6),normal),vdot(base.slice(6,9),normal)];
}
function surfaceRadius(field,n){
  return 1+heightAt(field,Math.atan2(n[0],n[2])/TAU+.5,.5-Math.asin(limit(n[1],-1,1))/Math.PI);
}
function submitConquestFlag(renderer,i,body,cam,rotation,light,time,gold=false,base){
  const n=conquestFlagAnchor(WORLDS[i],base),worldNormal=apply3(rotation,n);
  const radius=body.r*surfaceRadius(renderer.topology[i].field,n);
  const center=[body.x-cam.x+worldNormal[0]*radius,cam.y-body.y+worldNormal[1]*radius,cam.z-body.z+worldNormal[2]*radius];
  const front=base?[base[2],base[5],base[8]]:[0,0,1];
  const tangent=unit(vcross(n,front)),face=vcross(tangent,n);
  const orientation=mul3(rotation,[...tangent,...n,...face]);
  const daylight=ease((vdot(worldNormal,light)+.10)/.35);
  renderer.paintedModel(conquestFlagGeometry(time,gold),center,orientation,light,body.r,gold?1:.24+.76*daylight);
  if(gold){
    const offset=apply3(orientation,[.12,.26,0]);
    renderer.glow(center.map((v,k)=>v+offset[k]*body.r),.245*body.r,[1,.74,.17],.32);
  }
}

// A single closed mesh, with a bright rounded nose and a narrower trailing end.
let sparkMesh;
function conquestSparkGeometry(){
  if(sparkMesh)return sparkMesh;
  const mesh=new MeshBuilder();
  mesh.grid(6,8,(row,col)=>{
    const phi=(row/6-.5)*Math.PI,theta=col*TAU/8,h=Math.sin(phi);
    const radius=Math.cos(phi)*(.93+.24*h);
    const point=[radius*Math.cos(theta),h*(h<0?2.2:1.1),radius*Math.sin(theta)];
    point.normal=unit([point[0],h,point[2]]);return point;
  },row=>[.83+.17*ease(row/3),.91+.09*ease(row/3),1,1.6],{wrap:true,flip:true});
  return sparkMesh=mesh.finish();
}
const CONQUEST_LIGHT_SECONDS=.56;
function conquestBurst(dock,field,random=Math.random){
  const burst={time:0,duration:0,particles:[],up:unit(dock.local),target:Math.hypot(...dock.local),
    right:dock.attitude.slice(0,3),front:dock.attitude.slice(6,9)};
  for(let i=0;i<64;i++){
    const p={delay:(i+random())*.031,flight:1.18+random()*.66,size:.0055+random()*.009,
      angle:.37+random()*.92,bearing:((i*.618+random()*.24)%1)*Math.PI,bend:(random()-.5)*.97,lift:.18+random()*.18};
    p.start=surfaceRadius(field,sparkDirection(burst,p,0));
    p.contact=sparkContactTime(burst,p,dock);
    burst.duration=Math.max(burst.duration,p.delay+p.flight,p.contact+CONQUEST_LIGHT_SECONDS);
    burst.particles.push(p);
  }
  return burst;
}
function sparkDirection(burst,p,t){
  // Curve along the globe, then accelerate towards the ship without cutting through the planet.
  const theta=p.bearing+p.bend*Math.sin(Math.PI*t),angle=p.angle*(1-t*t);
  const x=Math.cos(theta)*Math.sin(angle),z=Math.sin(theta)*Math.sin(angle),y=Math.cos(angle);
  return burst.up.map((v,k)=>v*y+burst.right[k]*x+burst.front[k]*z);
}
function sparkPosition(burst,p,t){
  const radius=mix(p.start,burst.target,t)+4*p.lift*t*(1-t);
  return sparkDirection(burst,p,t).map(v=>v*radius);
}
// The flight ends at the ship's centre. Find the earlier contact with an
// ellipsoid fitted to the hull and canopy, once in the landing frame.
function sparkContactTime(burst,p,dock){
  let lo=0,hi=1;
  for(let j=0;j<8;j++){
    const t=(lo+hi)/2,d=sparkPosition(burst,p,t).map((v,k)=>(v-dock.local[k])/dock.scale);
    const x=vdot(d,burst.right)/1.04,y=vdot(d,burst.up)/.56,z=vdot(d,burst.front)/.46;
    if(x*x+y*y+z*z>1)lo=t;else hi=t;
  }
  return p.delay+hi*p.flight;
}
function conquestLights(burst){
  const pulse=age=>ease(age/.11)*ease((CONQUEST_LIGHT_SECONDS-age)/.42);
  let planet=0,ship=0;
  for(const p of burst.particles){
    planet+=pulse(burst.time-p.delay);
    ship+=pulse(burst.time-p.contact);
  }
  // Overlapping pulses blend into one glow with a soft upper limit.
  return {planet:1-Math.exp(-.18*planet),ship:1-Math.exp(-.21*ship)};
}
function submitConquestBurst(renderer,burst,body,cam,rotation,screenRadius){
  const origin=[body.x-cam.x,cam.y-body.y,cam.z-body.z],scale=body.r*limit(205/screenRadius,1,1.65);
  for(const p of burst.particles){
    const t=(burst.time-p.delay)/p.flight;
    if(t<=0||t>=1)continue;
    const point=sparkPosition(burst,p,t),offset=apply3(rotation,point);
    const center=origin.map((v,k)=>v+offset[k]*body.r);
    const next=sparkPosition(burst,p,Math.min(1,t+.006));
    const axis=unit(apply3(rotation,next.map((v,k)=>v-point[k])));
    const side=unit(vcross(axis,Math.abs(axis[2])>.9?[0,1,0]:[0,0,1]));
    const size=scale*p.size*ease(t/.12)*ease((1-t)/.075);
    renderer.paintedModel(conquestSparkGeometry(),center,[...side,...axis,...vcross(side,axis)],[0,0,1],size);
    renderer.glow(center,4.2*size,[.73,.82,.96],.49);
  }
}
