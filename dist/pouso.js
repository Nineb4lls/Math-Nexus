"use strict";
const LESSON_LANDING_SECONDS=5.4;
function lessonLandingPose(landing,body){
  const normal=unit([-.18,-.94,-.29]),size=body.r*.115;
  const end=normal.map(v=>v*(body.r*(1+(landing.surface||0))+size*.64));
  const hover=end.map((v,i)=>v+normal[i]*body.r*.30);
  const lifted=hover.map((v,i)=>v+normal[i]*body.r*.17);
  const t=landing.t,start=landing.offset;
  const impact=Math.max(0,t-4.3);
  const suspension=t<4.3?0:.045*(1-Math.exp(-impact*9))+.065*Math.exp(-impact*5)*Math.pow(Math.sin(impact*8),2);
  let offset;
  if(t<1.65){
    const u=smootherstep(t/1.65),v=1-u;
    const a=[start[0],Math.min(start[1],-body.r*1.48),start[2]];
    const b=hover.map((n,i)=>n+normal[i]*body.r*.18);
    offset=start.map((n,i)=>v*v*v*n+3*v*v*u*a[i]+3*v*u*u*b[i]+u*u*u*hover[i]);
  }else if(t<2.25){
    const u=smootherstep((t-1.65)/.60);offset=hover.map((v,i)=>mix(v,lifted[i],u));
  }else{
    const u=smootherstep((t-2.25)/2.05);offset=lifted.map((v,i)=>mix(v,end[i],u));
  }
  const up=[normal[0],-normal[1],-normal[2]],forward=unit([1-up[0]*up[0],-up[0]*up[1],-up[0]*up[2]]);
  const align=smootherstep(t/1.65);
  // Gentle lateral corrections fade out before the feet touch the surface.
  const flight=Math.sin(Math.PI*limit((t-1.1)/3.2,0,1));
  const sway=.025*flight*Math.sin((t-1.1)*3.3);
  offset=offset.map((v,i)=>v+forward[i]*body.r*sway-normal[i]*size*suspension);
  const attitude=mul3([...forward,...up,...vcross(forward,up)],mul3(rotZ(.065*flight*Math.sin((t-1.1)*3.3)),rotX(.035*flight*Math.sin((t-1.1)*2.4))));
  return {pos:{x:body.x+offset[0],y:body.y+offset[1],z:body.z+offset[2]},
    rotation:blendRotation(landing.rotation,attitude,align),
    size:mix(landing.size,size,align),suspension,gear:smootherstep((t-1.65)/.85),thrust:.16*(1-smootherstep(t/2.1))};
}

function planetScreenSphere(scene,body,cam){
  const p=scene.project(body,cam);
  if(!p||p.depth<=body.r)return null;
  const perspective=1-body.r*body.r/(p.depth*p.depth);
  return {x:scene.w/2+(p.x-scene.w/2)/perspective,y:scene.h/2+(p.y-scene.h/2)/perspective,
    r:body.r*p.k/Math.sqrt(perspective)};
}


// Save the ship in planet-local coordinates, like the conquest flag.
function anchorLandingPose(pose,body,rotation){
  const inverse=[rotation[0],rotation[3],rotation[6],rotation[1],rotation[4],rotation[7],rotation[2],rotation[5],rotation[8]];
  return {...pose,local:apply3(inverse,[(pose.pos.x-body.x)/body.r,(body.y-pose.pos.y)/body.r,(body.z-pose.pos.z)/body.r]),attitude:mul3(inverse,pose.rotation),scale:pose.size/body.r};
}
function dockedLandingPose(anchor,body,rotation){
  const offset=apply3(rotation,anchor.local);
  return {...anchor,pos:{x:body.x+offset[0]*body.r,y:body.y-offset[1]*body.r,z:body.z-offset[2]*body.r},rotation:mul3(rotation,anchor.attitude),size:anchor.scale*body.r};
}

const LESSON_TAKEOFF_SECONDS=3.2;
function lessonTakeoffPose(takeoff,body,target){
  const t=takeoff.t,start=takeoff.start,origin=takeoff.body||body,offset=[start.pos.x-origin.x,start.pos.y-origin.y,start.pos.z-origin.z],normal=unit(offset);
  let position,rotation=start.rotation,size=start.size;
  if(t<1){const lift=smootherstep(t)*body.r*.45;position=offset.map((v,i)=>v+normal[i]*lift);}
  else {
    const u=smootherstep((t-1)/2.2),dest=[target.pos.x-body.x,target.pos.y-body.y,target.pos.z-body.z],end=unit(dest);
    const cosine=limit(vdot(normal,end),-1,1),angle=Math.acos(cosine);
    let tangent=unit(end.map((v,i)=>v-normal[i]*cosine));
    if(Math.abs(cosine)>.9999)tangent=unit(vcross(normal,Math.abs(normal[1])>.9?[1,0,0]:[0,1,0]));
    const radius=mix(Math.hypot(...offset)+body.r*.45,Math.hypot(...dest),u);
    position=normal.map((v,i)=>(v*Math.cos(angle*u)+tangent[i]*Math.sin(angle*u))*radius);
    rotation=blendRotation(start.rotation,target.rotation,u);size=mix(start.size,target.size,u);
  }
  return {pos:{x:body.x+position[0],y:body.y+position[1],z:body.z+position[2]},rotation,size,gear:1-smootherstep((t-.45)/1.25),suspension:mix(start.suspension||0,0,smootherstep(t/.35)),thrust:.25*smootherstep(t/.6)*(1-.6*smootherstep((t-2.5)/.7))};
}

const MOON_APPROACH=2.9;
const MOON_LANDING_SECONDS=MOON_APPROACH+LESSON_LANDING_SECONDS-1.65;

// Cross the foreground first, then brake above the moving target. The last
// part shares the hover, gear deployment and suspension of the planet landing.
function moonLandingPose(flight,body){
  const t=flight.t,normal=unit([-.18,-.94,-.29]);
  const pose=lessonLandingPose({...flight,t:1.65+Math.max(0,t-MOON_APPROACH)},body);
  if(t>=MOON_APPROACH)return pose;
  const u=smootherstep(t/MOON_APPROACH),v=1-u;
  const end=[pose.pos.x-body.x,pose.pos.y-body.y,pose.pos.z-body.z];
  const start=flight.offset;
  const z=Math.min(start[2],-body.r*2);
  // Quintic Bézier with a long, near-camera transit and an upright approach.
  const a=[start[0],start[1]-.18,z-.45],b=[start[0]*.52,start[1]*.6-.25,z-.7];
  const c=[end[0],end[1]-.10,z-.45],d=end.map((n,i)=>n+normal[i]*.09);
  const offset=start.map((n,i)=>v**5*n+5*u*v**4*a[i]+10*u*u*v**3*b[i]+10*u**3*v*v*c[i]+5*u**4*v*d[i]+u**5*end[i]);
  const bank=.21*Math.sin(Math.PI*u)*Math.sin(2*Math.PI*u);
  pose.pos={x:body.x+offset[0],y:body.y+offset[1],z:body.z+offset[2]};
  pose.rotation=mul3(blendRotation(flight.rotation,pose.rotation,u),rotX(bank));
  pose.size=mix(flight.size,pose.size,u);
  pose.thrust+=.23*(1-u);
  return pose;
}
