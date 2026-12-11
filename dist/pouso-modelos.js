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
function conquestFlagGeometry(time){
  const frame=Math.floor(((time*.32)%1+1)%1*64);if(conquestFlagFrames.has(frame))return conquestFlagFrames.get(frame);
  const phase=frame*TAU/64,mesh=new MeshBuilder();
  landingRod(mesh,[0,-.025,0],[0,.34,0],.006,[.72,.70,.56,.58]);
  const cloth=(x,y)=>[x,y,.027*(x/.235)*Math.sin(x*30-phase)+.008*(x/.235)*Math.sin(y*33+phase)];
  mesh.grid(7,20,(row,col)=>cloth(.008+.227*col/20,.328-.135*row/7),[.11,.50,.72,.08],{flip:true});
  // A small white pennant emblem is sewn onto the same moving cloth.
  mesh.grid(4,4,(row,col)=>{
    const x=.112+(col/4-.5)*.056,y=.262+(row/4-.5)*.055,p=cloth(x,y);p[2]+=.0012;return p;
  },[.91,.97,.98,.05]);
  const result=mesh.finish();conquestFlagFrames.set(frame,result);return result;
}
function conquestFlagAnchor(world){
  const base=mul3(rotZ(world.eixo),rotY((.5-world.rot)*TAU)),normal=unit([.18,.94,.29]);
  return [vdot(base.slice(0,3),normal),vdot(base.slice(3,6),normal),vdot(base.slice(6,9),normal)];
}
function submitConquestFlag(renderer,i,body,cam,rotation,light,time){
  const n=conquestFlagAnchor(WORLDS[i]),worldNormal=apply3(rotation,n);
  const field=renderer.topology[i].field,u=Math.atan2(n[0],n[2])/TAU+.5,v=.5-Math.asin(n[1])/Math.PI;
  const radius=body.r*(1+heightAt(field,u,v));
  const center=[body.x-cam.x+worldNormal[0]*radius,cam.y-body.y+worldNormal[1]*radius,cam.z-body.z+worldNormal[2]*radius];
  const tangent=unit(vcross(n,[0,0,1])),face=vcross(tangent,n);
  const orientation=mul3(rotation,[...tangent,...n,...face]);
  // The planet blocks direct sunlight on its night side; keep a faint ambient fill.
  const daylight=ease((vdot(worldNormal,light)+.10)/.35),shade=.24+.76*daylight;
  renderer.paintedModel(conquestFlagGeometry(time),center,orientation,light,body.r,shade);
}
