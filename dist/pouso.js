"use strict";
const LESSON_LANDING_SECONDS=4.65;
function lessonLandingPose(landing,body){
  const normal=unit([-.18,-.94,-.29]),size=body.r*.115;
  const end=normal.map(v=>v*(body.r*(1+(landing.surface||0))+size*.94));
  const hover=end.map((v,i)=>v+normal[i]*body.r*.30);
  const lifted=hover.map((v,i)=>v+normal[i]*body.r*.17);
  const t=landing.t,start=landing.offset;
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
  return {pos:{x:body.x+offset[0],y:body.y+offset[1],z:body.z+offset[2]},
    rotation:blendRotation(landing.rotation,[...forward,...up,...vcross(forward,up)],align),
    size:mix(landing.size,size,align),gear:smootherstep((t-1.65)/.85),thrust:.16*(1-smootherstep(t/2.1))};
}

function planetScreenSphere(scene,body,cam){
  const p=scene.project(body,cam);
  if(!p||p.depth<=body.r)return null;
  const perspective=1-body.r*body.r/(p.depth*p.depth);
  return {x:scene.w/2+(p.x-scene.w/2)/perspective,y:scene.h/2+(p.y-scene.h/2)/perspective,
    r:body.r*p.k/Math.sqrt(perspective)};
}

