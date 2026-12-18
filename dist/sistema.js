"use strict";

// The chart and the flight planner share one physical orbital plane. The
// perspective camera can turn or zoom without moving the ship off its route.
const SHIP_SCALE=.205,SHIP_CLEARANCE=.40,DOCK_HEIGHT=.46;
const DEPART=.16,ARRIVE=.86;
const mixPoint=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)});
const planarDistance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
class OrbitalLayout {
  constructor(worlds,{starRadius=1.52,startAngle,period=300}={}){
    this.star={x:0,y:0,z:20,r:starRadius};
    this.starClearance=starRadius*1.6+SHIP_CLEARANCE+.08;
    const n=worlds.length;
    this.step=TAU/Math.max(1,n);this.omega=TAU/period;
    this.passSeconds=1.72*this.step/this.omega;
    this.maxRate=this.omega+1.5*this.step/this.passSeconds;
    this.maxAngularAcceleration=n>2?6*this.step/this.passSeconds**2:0;
    let outerEdge=this.starClearance+SHIP_CLEARANCE;
    this.orbits=worlds.map((world,i)=>{
      const r=world.radius,envelope=r*(world.hullFactor??(world.rings?1.74:1.075));
      const moons=world.moons||[];
      const reach=moons.reduce((edge,moon)=>Math.max(edge,moon.orbit+moon.radius),envelope);
      const a=outerEdge+2.12+reach;
      outerEdge=a+reach;
      // Alternate halves of the disk as the student advances through the catalogue.
      const slot=i%2===0?i/2:Math.ceil(n/2)+(i-1)/2;
      return {a,r,envelope,moons,reach,slot};
    });
    this.extent=this.orbits.reduce((edge,o)=>Math.max(edge,o.a+1.15*o.reach),starRadius);
    // Frame the two outer orbits across the wide axis on first opening.
    // A slight incline in their starting positions also shows foreground depth.
    this.startAngle=startAngle??Math.PI*.75;
    if(startAngle==null&&n>1){
      const inner=this.orbits[n-2],outer=this.orbits[n-1];
      const dx=outer.a*Math.cos(outer.slot*this.step)-inner.a*Math.cos(inner.slot*this.step);
      const dy=outer.a*Math.sin(outer.slot*this.step)-inner.a*Math.sin(inner.slot*this.step);
      this.startAngle=Math.PI-Math.atan2(dy,dx)-Math.PI/15;
    }
    this.passOrder=[];
    for(let count=n-1;count>0;count--){
      for(let i=0;i<count;i++)this.passOrder.push(i);
    }
  }
  angleAt(i,t){
    const n=this.orbits.length,base=this.startAngle+t*this.omega;
    if(n<=2)return base+this.orbits[i].slot*this.step;
    // One neighboring pair exchanges sectors at a time. Inner worlds pass more
    // often, and the rest of the disk stays populated during the exchange.
    const tick=t/this.passSeconds,run=Math.floor(tick/(n-1)),within=tick-run*(n-1);
    const sequence=this.passOrder,leader=sequence[((run%sequence.length)+sequence.length)%sequence.length];
    const orbit=this.orbits[i],ahead=(orbit.slot-this.orbits[leader].slot+n)%n;
    const moves=Math.floor(within),u=i===leader?within-moves:Math.min(1,Math.max(0,within-ahead+1));
    const smooth=u*u*(3-2*u),shift=i===leader?moves+smooth:-smooth;
    return base+this.step*(orbit.slot-run+shift);
  }
  pointAt(i,t,berth=false){
    const orbit=this.orbits[i],angle=this.angleAt(i,t);
    const radius=orbit.a-(berth?orbit.reach+SHIP_CLEARANCE+.37:0);
    return {x:radius*Math.cos(angle),y:radius*Math.sin(angle)};
  }
  moonPointAt(i,moon,t,parent=this.pointAt(i,t)){
    const node=this.startAngle+this.orbits[i].slot*this.step;
    const phase=moon.phase+TAU*t/moon.period;
    const along=moon.orbit*Math.cos(phase),across=moon.orbit*Math.sin(phase);
    const flat=across*Math.cos(moon.tilt),c=Math.cos(node),s=Math.sin(node);
    return {x:parent.x+c*along-s*flat,y:parent.y+s*along+c*flat,h:across*Math.sin(moon.tilt)};
  }
  sweptDisks(start,end){
    const origin={x:0,y:0},disks=[{a:origin,b:origin,r:this.starClearance}];
    const duration=end-start;
    // With bounded acceleration A, the entire trajectory stays within
    // A * dt² / 8 of its chord, including between the sampled positions.
    function sweep(position,radius,acceleration){
      const parts=Math.max(1,Math.ceil(Math.abs(duration)*Math.sqrt(acceleration/(8*.08))));
      const dt=duration/parts,margin=SHIP_CLEARANCE+.10+acceleration*dt*dt/8;
      let a=position(start);
      for(let j=1;j<=parts;j++){
        const b=position(start+j*dt);
        disks.push({a,b,r:radius+margin});a=b;
      }
    }
    for(let i=0;i<this.orbits.length;i++){
      const orbit=this.orbits[i];
      const acceleration=orbit.a*(this.maxRate**2+this.maxAngularAcceleration);
      sweep(t=>this.pointAt(i,t),orbit.envelope,acceleration);
      for(const moon of orbit.moons){
        sweep(t=>this.moonPointAt(i,moon,t),moon.radius,acceleration+moon.orbit*(TAU/moon.period)**2);
      }
    }
    return disks;
  }
}
let ORBIT_LAYOUT=new OrbitalLayout(DESTINATIONS);
let ORBITS=ORBIT_LAYOUT.orbits,SOL=ORBIT_LAYOUT.star;
function selectSolarSystem(worlds){
  if(DESTINATIONS[0]===worlds[0])return false;
  WORKSHOP_INDEX=worlds.length;
  DESTINATIONS=[...worlds,WORKSHOP_DESTINATION];
  ORBIT_LAYOUT=new OrbitalLayout(DESTINATIONS);
  ORBITS=ORBIT_LAYOUT.orbits;
  SOL=ORBIT_LAYOUT.star;
  ORBIT_LAYOUT.stage=worlds===THIRD_SYSTEM_WORLDS?3:worlds===SECOND_SYSTEM_WORLDS?2:1;
  SOL.blue=ORBIT_LAYOUT.stage===2;
  if(SOL.blue){
    SOL.name="Aurora";
    SOL.palette=[.12,.39,1, .09,.81,.18, 1,.08,0];
  }else if(ORBIT_LAYOUT.stage===3){
    SOL.name="Íris";
    SOL.violet=true;
    SOL.palette=[.70,.24,1, .22,.50,.12, .43,.38,.08];
  }
  return true;
}
const orbitalPoint=(i,t,berth=false)=>ORBIT_LAYOUT.pointAt(i,t,berth);
function cross2(a,b,c){return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);}
function pointSegment2(p,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,size=dx*dx+dy*dy;
  const t=size?limit(((p.x-a.x)*dx+(p.y-a.y)*dy)/size,0,1):0;
  return (p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2;
}
function segmentDistance2(a,b,c,d){
  if(cross2(a,b,c)*cross2(a,b,d)<0&&cross2(c,d,a)*cross2(c,d,b)<0)return 0;
  return Math.min(pointSegment2(a,c,d),pointSegment2(b,c,d),pointSegment2(c,a,b),pointSegment2(d,a,b));
}
function clearPassage(a,b,disks){
  return disks.every(d=>segmentDistance2(a,b,d.a,d.b)>=d.r*d.r);
}
function capsuleVertices(d){
  const n=40,r=d.r/Math.cos(Math.PI/n)+.002;
  const ends=planarDistance(d.a,d.b)<.00001?[d.a]:[d.a,d.b],samples=[];
  for(const center of ends)for(let j=0;j<n;j++){
    const angle=TAU*j/n;samples.push({x:center.x+r*Math.cos(angle),y:center.y+r*Math.sin(angle)});
  }
  samples.sort((a,b)=>a.x-b.x||a.y-b.y);
  function half(points){
    const hull=[];
    for(const p of points){
      while(hull.length>1&&cross2(hull[hull.length-2],hull[hull.length-1],p)<=1e-10)hull.pop();
      hull.push(p);
    }
    hull.pop();return hull;
  }
  return [...half(samples),...half(samples.reverse())];
}
class NoFlightPassage extends Error {}
function shortestPassage(start,end,disks){
  if(clearPassage(start,end,disks))return [start,end];
  const nodes=[start,end,...disks.flatMap(capsuleVertices)];
  const distance=new Float64Array(nodes.length).fill(Infinity),prev=new Int32Array(nodes.length).fill(-1);
  const closed=new Uint8Array(nodes.length);
  distance[0]=0;
  // A* on visible boundary vertices. Euclidean distance is an admissible
  // estimate. Circumscribed edges leave the full physical hull outside a body.
  for(;;){
    let best=Infinity,current=-1;
    for(let i=0;i<nodes.length;i++){
      if(closed[i]||!Number.isFinite(distance[i]))continue;
      const score=distance[i]+planarDistance(nodes[i],end);
      if(score<best){current=i;best=score;}
    }
    if(current===1)break;
    if(current<0)throw new NoFlightPassage("Não há passagem livre entre estes pontos.");
    closed[current]=1;
    for(let i=1;i<nodes.length;i++){
      if(closed[i])continue;
      const cost=distance[current]+planarDistance(nodes[current],nodes[i]);
      if(cost<distance[i]&&clearPassage(nodes[current],nodes[i],disks)){distance[i]=cost;prev[i]=current;}
    }
  }
  const points=[];
  for(let i=1;i!==-1;i=prev[i])points.push(nodes[i]);
  return points.reverse();
}
class FlightPath {
  constructor(start,end,disks){
    this.disks=disks;
    const obstacles=[];
    let pending=this.disks,points=[start,end];
    // Only build visibility vertices for bodies encountered by a candidate route.
    for(;;){
      const blocked=pending.filter(d=>points.some((p,j)=>j>0&&segmentDistance2(points[j-1],p,d.a,d.b)<d.r*d.r));
      if(!blocked.length)break;
      obstacles.push(...blocked);pending=pending.filter(d=>!blocked.includes(d));
      points=shortestPassage(start,end,obstacles);
    }
    this.points=points;
    this.distances=[0];
    for(let i=1;i<this.points.length;i++)this.distances.push(this.distances[i-1]+planarDistance(this.points[i-1],this.points[i]));
    this.length=this.distances[this.distances.length-1];
  }
  at(t){
    if(!this.length)return this.points[0];
    const d=limit(t,0,1)*this.length;
    let i=1;
    while(i<this.points.length-1&&this.distances[i]<d)i++;
    return mixPoint(this.points[i-1],this.points[i],(d-this.distances[i-1])/(this.distances[i]-this.distances[i-1]));
  }
}

class ArrivalPath extends FlightPath {
  constructor(start,end,disks){
    super(start,end,disks);
    this.berthClearance=Math.max(0,Math.min(2,...disks.map(d=>Math.sqrt(pointSegment2(end,d.a,d.b))-d.r)));
    this.bends=[];
    for(let i=1;i<this.points.length-1;i++){
      const [a,b,c]=this.points.slice(i-1,i+2);
      const before=this.distances[i]-this.distances[i-1],after=this.distances[i+1]-this.distances[i];
      if(before<1e-6||after<1e-6)continue;
      const dx=(c.x-b.x)/after-(b.x-a.x)/before,dy=(c.y-b.y)/after-(b.y-a.y)/before;
      // The quartic deviates by at most 3/16 of span times the tangent change.
      // The 0.06 rounding allowance fits inside the extra margin around every body.
      const span=Math.min(before*.5,after*.5,3.5,.32/Math.max(.001,Math.hypot(dx,dy)));
      this.bends.push({at:this.distances[i],span,dx,dy});
    }
  }
  at(t){
    const point=super.at(t),distance=limit(t,0,1)*this.length;
    for(const bend of this.bends){
      const offset=distance-bend.at;
      if(offset<=-bend.span)break;
      if(offset>=bend.span)continue;
      const u=(offset+bend.span)/(2*bend.span);
      const rounding=2*bend.span*u**3*(1-u*.5)-Math.max(0,offset);
      point.x+=bend.dx*rounding;point.y+=bend.dy*rounding;
      break;
    }
    return point;
  }
  capture(point,berth){
    // Both points must be inside the same obstacle-free disk before matching the moving berth.
    const end=this.points[this.points.length-1];
    const reach=Math.max(planarDistance(point,end),planarDistance(berth,end));
    if(reach>=this.berthClearance)return point;
    return mixPoint(point,berth,ease(1-reach/this.berthClearance));
  }
}

class TransferRoute extends FlightPath {
  constructor(from,to,departure,arrival,layout=ORBIT_LAYOUT){
    super(layout.pointAt(from,departure,true),layout.pointAt(to,arrival,true),layout.sweptDisks(departure,arrival));
  }
}
class SolarChart {
  constructor(w,h,layout=ORBIT_LAYOUT){
    const portrait=w/h<.9;
    this.layout=layout;
    this.w=w;this.h=h;this.centerY=h*(portrait?.56:.54);
    // Keep the more densely populated moon orbits readable on phones.
    const vertical=portrait&&layout.stage>=2;
    this.mapRoll=vertical?Math.PI/2:0;
    this.incline=vertical?limit(.92*w/h,.43,.82):portrait?.86:limit(h/w*.81+.02,.33,.65);
    // Reserve space for the vertical counters even when the orbital disk rotates.
    this.gutter=portrait?Math.min(w*.145,Math.max(56,w*.09)):Math.min(w*.134,300);
    this.top=Math.max(h*(portrait?.17:.093),Math.min(82,h*.15));
    this.bottom=h-(portrait?Math.max(68,h*.08):Math.max(48,h*.067));
    this.unitRing=Array.from({length:145},(_,j)=>({x:Math.cos(TAU*j/144),y:Math.sin(TAU*j/144)}));
    this.fitOverview(IDENTITY3);
  }
  fitOverview(rotation){
    if(this.fittedRotation===rotation)return;
    this.fittedRotation=rotation;
    this.frame(0,1,0,0,0,rotation);
    const D=125,w=this.w,h=this.h,centerY=this.centerY;
    let scale=Infinity;
    const bound=this.layout.extent;
    for(const q of this.unitRing){
      const p=this.world({x:bound*q.x,y:bound*q.y}),perspective=D/(D+p.z-SOL.z);
      const midY=h*.5+(centerY-h*.5)*perspective;
      if(Math.abs(p.x)>.01)scale=Math.min(scale,(w*.5-this.gutter)/Math.abs(p.x*perspective));
      if(p.y>.01)scale=Math.min(scale,(this.bottom-midY)/(p.y*perspective));
      if(p.y<-.01)scale=Math.min(scale,(midY-this.top)/(-p.y*perspective));
    }
    this.scale=scale;
    this.overview={x:0,y:(h*.5-centerY)/scale,z:SOL.z-D,f:D*scale,map:1};
  }
  frame(focus,map,t,reference,flyby=0,rotation=IDENTITY3){
    let twist=1.125-this.layout.angleAt(focus,t);
    const ref=reference??0;twist=ref+Math.atan2(Math.sin(twist-ref),Math.cos(twist-ref));
    const angle=twist*(1-map),roll=mix(-.10,this.mapRoll,map),incl=mix(mix(.64,this.incline,map),.85,flyby*map);
    const c=Math.cos(roll),s=Math.sin(roll),depth=Math.sqrt(1-incl*incl),a=Math.cos(angle),b=Math.sin(angle);
    this.ux=c*a-s*incl*b;this.uy=s*a+c*incl*b;this.uz=depth*b;
    this.vx=-c*b-s*incl*a;this.vy=-s*b+c*incl*a;this.vz=depth*a;
    this.nx=-s*depth;this.ny=c*depth;this.nz=-incl;
    if(rotation!==IDENTITY3){
      // Trackball and mesh rotations use eye coordinates (up and toward the viewer).
      const turn=(x,y,z)=>{
        const v=apply3(rotation,[x,-y,-z]);return [v[0],-v[1],-v[2]];
      };
      [this.ux,this.uy,this.uz]=turn(this.ux,this.uy,this.uz);
      [this.vx,this.vy,this.vz]=turn(this.vx,this.vy,this.vz);
      [this.nx,this.ny,this.nz]=turn(this.nx,this.ny,this.nz);
    }
  }
  world(p,h=0){
    return {x:p.x*this.ux+p.y*this.vx+h*this.nx,y:p.x*this.uy+p.y*this.vy+h*this.ny,z:SOL.z+p.x*this.uz+p.y*this.vz+h*this.nz};
  }
  entryPoint(){
    // Put the gateway just outside the lower left of this particular viewport.
    // Inverting the chart basis retains a finite depth even on a tall screen.
    const cam=this.overview;
    const distance=(SOL.z-cam.z)*.33,pixel=distance/cam.f;
    const x=cam.x-.525*this.w*pixel,y=cam.y+.485*this.h*pixel,z=cam.z+distance-SOL.z;
    return {x:x*this.ux+y*this.uy+z*this.uz,y:x*this.vx+y*this.vy+z*this.vz,h:x*this.nx+y*this.ny+z*this.nz};
  }
}
