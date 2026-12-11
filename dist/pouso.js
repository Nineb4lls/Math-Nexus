"use strict";

// World-space approach: no screen-sized sprite or camera zoom. The final hull
// spans about 12% of the planet diameter, on both portrait and desktop screens.
function lessonLandingPose(landing,body){
  const normal=unit([-.18,-.94,-.29]),size=body.r*.09;
  const end=normal.map(v=>v*(body.r+size*.52));
  const start=landing.offset;
  const a=[start[0],Math.min(start[1],-body.r*1.48),start[2]];
  const b=end.map((v,i)=>v+normal[i]*body.r*.42);
  const u=smootherstep(Math.min(1,landing.t/2.7)),v=1-u;
  const offset=start.map((n,i)=>v*v*v*n+3*v*v*u*a[i]+3*v*u*u*b[i]+u*u*u*end[i]);
  const up=[normal[0],-normal[1],-normal[2]];
  const forward=unit([1-up[0]*up[0],-up[0]*up[1],-up[0]*up[2]]);
  const rotation=blendRotation(landing.rotation,[...forward,...up,...vcross(forward,up)],smootherstep(u));
  return {pos:{x:body.x+offset[0],y:body.y+offset[1],z:body.z+offset[2]},rotation,
    size:mix(landing.size,size,smootherstep(u)),thrust:.18*(1-smootherstep(u/.78))};
}

function planetScreenSphere(scene,body,cam){
  const p=scene.project(body,cam);
  if(!p||p.depth<=body.r)return null;
  const perspective=1-body.r*body.r/(p.depth*p.depth);
  return {x:scene.w/2+(p.x-scene.w/2)/perspective,y:scene.h/2+(p.y-scene.h/2)/perspective,
    r:body.r*p.k/Math.sqrt(perspective)};
}

function drawConquestFlag(c,sphere,time,reveal=1,small=false){
  const {x,y,r}=sphere,height=small?Math.min(25,r*.75):r*.32;
  if(height<5)return null;
  const footX=x+r*.19,footY=y-r*Math.sqrt(1-.19*.19)+r*.012;
  const h=height*ease(reveal),width=height*.70,cloth=height*.40;
  if(h<1)return null;
  c.save();c.translate(footX,footY);c.rotate(.10);
  c.fillStyle="#172a3c55";c.beginPath();c.ellipse(0,1,height*.12,height*.035,0,0,TAU);c.fill();
  const pole=c.createLinearGradient(-1.5,0,1.5,0);
  pole.addColorStop(0,"#6f8490");pole.addColorStop(.5,"#f4e6b9");pole.addColorStop(1,"#9aa9a9");
  c.strokeStyle=pole;c.lineWidth=Math.max(1.4,height*.035);c.lineCap="round";
  c.beginPath();c.moveTo(0,0);c.lineTo(0,-h);c.stroke();
  const wave=Math.sin(time*2.1)*cloth*.075,top=-h+height*.035;
  const fabric=c.createLinearGradient(0,top,width,top+cloth);
  fabric.addColorStop(0,"#68c6de");fabric.addColorStop(.5,"#368eb6");fabric.addColorStop(1,"#1c5b87");
  c.fillStyle=fabric;c.beginPath();c.moveTo(1,top);
  c.bezierCurveTo(width*.35,top-cloth*.13,width*.65,top+wave,width,top+wave);
  c.lineTo(width,top+cloth+wave);
  c.bezierCurveTo(width*.65,top+cloth+wave,width*.35,top+cloth*.87,1,top+cloth);c.closePath();c.fill();
  c.strokeStyle="#e8fbff";c.lineWidth=Math.max(1.1,height*.027);
  c.beginPath();c.moveTo(width*.27,top+cloth*.47);c.lineTo(width*.39,top+cloth*.65);c.lineTo(width*.65,top+cloth*.29);c.stroke();
  c.fillStyle="#fff2ca";c.beginPath();c.arc(0,-h,Math.max(1.3,height*.025),0,TAU);c.fill();c.restore();
  return {x:footX-3,y:footY-height-4,w:width+height*.15+6,h:height+8};
}
