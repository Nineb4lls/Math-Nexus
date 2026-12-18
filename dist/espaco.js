"use strict";
const limit=(n,min,max)=>Math.min(max,Math.max(min,n));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=limit(t,0,1);return t*t*(3-2*t);};
const smootherstep=t=>{t=limit(t,0,1);return t*t*t*(10+t*(-15+6*t));};
const blendPose=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t),f:mix(a.f,b.f,t),map:mix(a.map,b.map,t)});
const DOCKED_ATTITUDE=mul3(rotZ(.11),mul3(rotY(.32),rotX(.81)));
function imageAsset(file){
  const image=new Image();
  image.src=(window.MN_FILES||{})[file]||"assets/"+file;
  return image;
}
function generator(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}

class StarJourney {
  constructor(start,onLayout,onFlightProgress) {
    this.root=document.getElementById("space");
    this.skyCanvas=document.getElementById("ceu");this.topCanvas=document.getElementById("frente");
    this.sky=this.skyCanvas.getContext("2d",{alpha:false});this.top=this.topCanvas.getContext("2d");
    this.orbitalTime=0;
    this.conquestSites=[];this.moonFlags=new Map();this.conquestBurst=null;
    this.frameSeconds=0;
    const textures=WORLDS.map(w=>imageAsset(w.id+".webp")),materials=WORLDS.map(w=>imageAsset(w.id+"-material.webp"));
    for(const {file} of MOON_SURFACES.values()){
      textures.push(imageAsset(file+".webp"));materials.push(imageAsset(file+"-material.webp"));
    }
    textures.push(imageAsset("asteroide-rocha.webp"));materials.push(imageAsset("asteroide-relevo.webp"));
    this.hangarDoor=document.getElementById("porta-oficina");
    this.planets=new OrbitRenderer(document.getElementById("planetas"),document.getElementById("alternativo"),textures,materials,imageAsset("sol.webp"));
    this.onLayout=onLayout;this.onFlightProgress=onFlightProgress;
    this.mode="home";this.active=start;this.current=start;this.clock=0;this.tween=null;this.flight=null;this.departure=null;
    this.pointer={x:0,y:0};this.parallax={x:0,y:0};this.lastTime=0;
    this.orbit={yaw:0,pitch:0,toYaw:0,toPitch:0};this.lastShip=null;this.glints=this.makeGlints();
    this.mapRotation=IDENTITY3;this.mapReturn=null;this.mapDragging=false;
    this.reduced=matchMedia("(prefers-reduced-motion: reduce)");
    this.resize();
    new ResizeObserver(()=>this.resize()).observe(this.root);
    document.addEventListener("pointermove",e=>{
      if(this.paused||e.pointerType==="touch")return;
      this.pointer={x:limit(2*e.clientX/this.w-1,-1,1),y:limit(2*e.clientY/this.h-1,-1,1)};
    },{passive:true});
    document.addEventListener("pointerout",e=>{if(!this.paused&&!e.relatedTarget)this.pointer={x:0,y:0};});
    document.addEventListener("visibilitychange",()=>{this.lastTime=0;if(document.hidden)this.cancelMapGesture?.();});
    this.enableOrbit();
    this.enableMapOrbit();
    this.tick=this.tick.bind(this);this.frameId=requestAnimationFrame(this.tick);
  }
  changeSystem(start){
    this.chart=new SolarChart(this.w,this.h);
    this.orbitalTime=0;this.lastShip=null;this.current=start;
    this.mapRotation=IDENTITY3;this.mapHold=false;
    this.moonFlags.clear();this.conquestSites=[];
    this.orbit={yaw:0,pitch:0,toYaw:0,toPitch:0};
    this.setView("home",start,true);
  }
  enableOrbit(){
    const zone=document.getElementById("orbitar"),door=this.hangarDoor;let drag=null,blockedClick=null;
    const apply=(dx,dy)=>{
      if(this.departure||this.lessonLanding||this.lessonTakeoff)return;
      this.orbit.toYaw+=dx;this.orbit.toPitch=limit(this.orbit.toPitch+dy,-1.12,1.12);
      if(this.reduced.matches){this.orbit.yaw=this.orbit.toYaw;this.orbit.pitch=this.orbit.toPitch;}
    };
    for(const target of [zone,door]){
      target.addEventListener("pointerdown",e=>{
        if(!e.isPrimary||e.button!==0||this.mode!=="home"||this.workshopPhase)return;
        blockedClick=null;
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,turning:false};target.setPointerCapture(e.pointerId);
      });
      target.addEventListener("pointermove",e=>{
        if(drag?.id!==e.pointerId)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(!drag.turning&&Math.hypot(dx,dy)<(e.pointerType==="touch"?8:4))return;
        drag.turning=true;blockedClick=target;zone.classList.add("dragging");
        const gain=this.portrait?.010:.0067;apply(dx*gain,dy*gain);
        drag.x=e.clientX;drag.y=e.clientY;
      });
      const release=e=>{if(drag?.id===e.pointerId){if(e.type==="pointercancel")blockedClick=target;drag=null;zone.classList.remove("dragging");}};
      for(const event of ["pointerup","pointercancel","lostpointercapture"])target.addEventListener(event,release);
      target.addEventListener("click",e=>{
        if(blockedClick===target&&e.detail>0){e.preventDefault();e.stopImmediatePropagation();blockedClick=null;}
      },true);
    }
    zone.addEventListener("keydown",e=>{
      const directions={ArrowLeft:[-.24,0],ArrowRight:[.24,0],ArrowUp:[0,-.20],ArrowDown:[0,.20]};
      if(e.key==="Home"){e.preventDefault();apply(-this.orbit.toYaw,-this.orbit.toPitch);}
      else if(directions[e.key]){e.preventDefault();apply(...directions[e.key]);}
    });
  }
  setMapRotation(rotation){
    const atRest=3-(rotation[0]+rotation[4]+rotation[8])<1e-9;
    this.mapRotation=atRest?IDENTITY3:rotation;
  }
  restoreMapView(){
    if(this.mapRotation===IDENTITY3||this.mapReturn)return;
    if(this.reduced.matches)this.setMapRotation(IDENTITY3);
    else this.mapReturn={from:this.mapRotation,t:0};
  }
  enableMapOrbit(){
    const map=document.getElementById("mapa"),surface=document.getElementById("girar-sistema");
    let grip=null,blockedClick=null;
    // Inside the disk the pointer follows a sphere. The hyperbolic continuation
    // keeps movement continuous when the drag starts outside its rim.
    const ball=(x,y,g)=>{
      const u=(x-g.cx)/g.radius,v=(g.cy-y)/g.radius,d=u*u+v*v;
      return unit([u,v,d<.5?Math.sqrt(1-d):.5/Math.sqrt(d)]);
    };
    const finish=()=>{
      if(!grip)return;
      const id=grip.id;
      if(this.mapDragging)blockedClick={id,until:performance.now()+650};
      grip=null;this.mapDragging=false;map.classList.remove("dragging");
      if(map.hasPointerCapture(id))map.releasePointerCapture(id);
    };
    this.cancelMapGesture=finish;
    map.addEventListener("pointerdown",e=>{
      if(!e.isPrimary||e.button!==0||this.mode!=="map")return;
      blockedClick=null;
      finish();this.mapReturn=null;
      const rect=map.getBoundingClientRect();
      grip={id:e.pointerId,x:e.clientX,y:e.clientY,cx:rect.left+this.w/2,cy:rect.top+this.chart.centerY,
        radius:Math.max(85,Math.min(this.w*.42,this.h*.43)),original:this.mapRotation,threshold:e.pointerType==="touch"?8:5};
      grip.start=ball(e.clientX,e.clientY,grip);
      if(!e.target.closest(".planet-hit"))surface.focus({preventScroll:true});
    });
    window.addEventListener("pointermove",e=>{
      if(!grip||e.pointerId!==grip.id)return;
      if(!this.mapDragging){
        if(Math.hypot(e.clientX-grip.x,e.clientY-grip.y)<grip.threshold)return;
        this.mapDragging=true;map.setPointerCapture(e.pointerId);map.classList.add("dragging");
        surface.focus({preventScroll:true});
      }
      const end=ball(e.clientX,e.clientY,grip);
      const turn=quaternionRotation([...vcross(grip.start,end),1+vdot(grip.start,end)]);
      this.setMapRotation(mul3(turn,grip.original));
    });
    const release=e=>{if(grip&&grip.id===e.pointerId)finish();};
    window.addEventListener("pointerup",release);window.addEventListener("pointercancel",release);
    map.addEventListener("lostpointercapture",e=>{if(e.target===map)release(e);});
    window.addEventListener("blur",finish);
    map.addEventListener("click",e=>{
      if(blockedClick&&e.detail>0&&performance.now()<=blockedClick.until&&
          (e.pointerId==null||e.pointerId<=0||e.pointerId===blockedClick.id)){
        e.preventDefault();e.stopImmediatePropagation();blockedClick=null;
      }
    },true);
    map.addEventListener("keydown",e=>{
      if(e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.key==="Home"){e.preventDefault();finish();this.restoreMapView();return;}
      const step={ArrowLeft:[0,-.23],ArrowRight:[0,.23],ArrowUp:[-.20,0],ArrowDown:[.20,0]}[e.key];
      if(!step)return;
      e.preventDefault();finish();this.mapReturn=null;
      const turn=step[0]?rotX(step[0]):rotY(step[1]);
      this.setMapRotation(mul3(turn,this.mapRotation));
    });
  }
  setPaused(paused){
    if(Boolean(this.paused)===paused)return;
    this.paused=paused;this.lastTime=0;
    if(paused){
      cancelAnimationFrame(this.frameId);
      this.cancelMapGesture?.();
    }else{
      this.resize();
      this.frameId=requestAnimationFrame(this.tick);
    }
    // Repaint once at the current pose to remove or restore the shuttle.
    this.render();
  }
  resize() {
    if(this.paused)return;
    const box=this.root.getBoundingClientRect(),w=Math.max(1,box.width),h=Math.max(1,box.height);
    const density=window.devicePixelRatio||1, sameFrame=w===this.w&&h===this.h;
    if(sameFrame&&density===this.displayDensity)return;
    if(!sameFrame)this.cancelMapGesture?.();
    this.w=w;this.h=h;this.f=h*1.06;this.portrait=w/h<.9;
    this.displayDensity=density;
    this.dpr=Math.min(Math.max(1.20,density),3,Math.sqrt(Math.max(4100000,Math.min(8300000,w*h))/(w*h)),8192/Math.max(w,h));
    for(const c of [this.skyCanvas,this.topCanvas]){c.width=Math.round(w*this.dpr);c.height=Math.round(h*this.dpr);}
    this.planets.resize(w,h,density);
    this.blackStars=new BlackStarField(w,h,this.f,this.dpr,this.glints);
    if(sameFrame)return;
    this.chart=new SolarChart(w,h);
    this.syncView();
  }
  syncView(){
    const flight=this.flight,tween=this.tween,p=flight?.percent||0;
    let focus=this.active,amount=this.mode==="map"?1:0,reference;
    if(flight?.entry){
      focus=flight.to;amount=1;
    }else if(flight){
      focus=p<.65?flight.from:flight.to;
      amount=p<.22?mix(flight.startMap,1,ease(p/.22)):1-ease((p-.70)/.30);
      reference=p<.65?flight.fromTwist:flight.toTwist;
    }else if(tween){
      focus=tween.focus;
      amount=mix(tween.start,amount,ease(tween.t/tween.duration));reference=tween.twist;
    }
    const departure=this.departure,pass=departure?.flyby;
    if(pass){
      amount=pass.start.map*(1-smootherstep((departure.time-.20)/.62));
      reference=pass.twist;
    }
    this.viewMix=amount;this.frameFocus=focus;
    const flyby=flight&&!flight.entry?ease((p-.25)/.24):0;
    let mapRotation=this.mapRotation||IDENTITY3;
    if(flight){
      const start=flight.startRotation;
      mapRotation=start===IDENTITY3?IDENTITY3:blendRotation(start,IDENTITY3,ease((p-.03)/.25));
    }
    this.chart.fitOverview(mapRotation);
    this.visibleMapRotation=mapRotation===IDENTITY3?IDENTITY3:blendRotation(IDENTITY3,mapRotation,amount);
    this.chart.frame(focus,amount,this.orbitalTime,reference,flyby,this.visibleMapRotation);
    this.worlds=ORBITS.map((o,i)=>({...this.chart.world(orbitalPoint(i,this.orbitalTime)),r:o.r}));
    if(pass){this.camera=pass.camera(this,departure.time);return;}
    this.camera=flight?.entry?this.entryCamera(flight,p):flight?this.flightCamera(flight,p,amount,focus):blendPose(this.homeCamera(focus),this.chart.overview,amount);
    const trip=this.lessonLanding||this.lessonTakeoff||this.lessonDocked;
    if(trip?.moon){
      const body=trip.moon,f=this.camera.f,r=Math.min(this.h*.236,this.w*.30);
      const close={x:body.x,y:body.y-.10*this.h*body.r/r,z:body.z-body.r*Math.hypot(1,f/r),f,map:0};
      const t=this.lessonTakeoff?(1-trip.t/LESSON_TAKEOFF_SECONDS)*MOON_LANDING_SECONDS/MOON_APPROACH:trip.t/MOON_APPROACH;
      this.lunarZoom=smootherstep(t);
      this.lunarPosition=this.lunarFrame(trip,this.lunarZoom);
      this.camera=blendPose(this.camera,close,this.lunarZoom);
      // Keep the shuttle's initial climb inside the frame on wide screens.
      if(this.active===2)this.camera.y-=.32*Math.sin(Math.PI*this.lunarZoom);
    }
  }
  homeCamera(i) {
    const p=this.worlds[i],portrait=this.portrait,orbit=ORBITS[i],hasMoons=orbit.moons.length>0;
    const workshop=i===WORKSHOP_INDEX;
    const compact=hasMoons&&this.chart.layout.stage>=2;
    const narrowSystem=portrait&&compact;
    // Keep both lunar orbits clear of the long titles in the left column.
    const x=this.w*(portrait?(workshop?.58:.54):compact?.70:hasMoons?.675:.713);
    const y=narrowSystem?this.h*limit(.31+(this.h-570)*.00022,.31,.38):
      this.h*(portrait?(this.h<630?.335:.365):.53)+(hasMoons?this.h*.03:0);
    let radius=portrait?Math.min(this.w*.36,this.h*.195):Math.min(this.h*.378,this.w*.25);
    if(DESTINATIONS[i].rings)radius*=portrait?.78:.75;
    if(workshop)radius*=portrait?.81:.77;
    if(hasMoons){
      const span=portrait?.43:compact?.265:.30;
      radius=Math.min(radius,this.w*span*p.r/orbit.reach,this.h*.285);
    }
    if(narrowSystem)radius=Math.min(radius,this.h*limit(.08+(this.h-570)*.00009,.08,.118));
    const focal=this.h*(hasMoons?3.5:1.83),dz=p.r*Math.hypot(1,focal/radius),offset=(dz*dz-p.r*p.r)/dz;
    return {x:p.x-(x-this.w/2)*offset/focal,y:p.y-(y-this.h/2)*offset/focal,z:p.z-dz,f:focal,map:0};
  }
  makeGlints(){
    return ["#e2eaff","#a8d9ff","#ffdfb2"].map(color=>{
      const tile=document.createElement("canvas");tile.width=tile.height=36;
      const c=tile.getContext("2d"),glow=c.createRadialGradient(18,18,0,18,18,17);
      glow.addColorStop(0,"#ffffff");glow.addColorStop(.095,color);glow.addColorStop(.26,color+"5c");glow.addColorStop(1,color+"00");
      c.fillStyle=glow;c.fillRect(0,0,36,36);c.fillStyle=color+"75";
      c.fillRect(7,17.5,22,1);c.fillRect(17.5,7,1,22);return tile;
    });
  }
  project(world,cam) {
    const depth=world.z-cam.z;
    if(depth<.15)return null;
    const scale=cam.f/depth;
    return {x:this.w/2+(world.x-cam.x)*scale,y:this.h/2+(world.y-cam.y)*scale,k:scale,depth};
  }
  setView(mode,i=this.active,instant=false){
    if(this.lessonLanding){const cancel=this.lessonLanding.cancel;this.lessonLanding=null;cancel?.();}
    if(mode!=="home"||i!==this.active)this.lessonDocked=null;
    this.conquestBurst=null;
    const previous=this.active,start=this.viewMix??0,focus=mode==="map"?previous:i;
    this.cancelMapGesture?.();this.mapReturn=null;
    if(mode==="map"&&this.mode!=="map"){
      if(start<.001)this.setMapRotation(IDENTITY3);
      else this.restoreMapView();
    }
    if(mode!==this.mode||i!==previous){this.orbit.toYaw=0;this.orbit.toPitch=0;}
    if(instant&&!this.lessonDocked){this.orbit.yaw=0;this.orbit.pitch=0;}
    this.flight=null;this.mode=mode;this.active=i;
    const target=mode==="map"?1:0;
    this.tween=instant||this.reduced.matches||Math.abs(start-target)<.001?null:
      {focus,start,t:0,duration:1.08,twist:this.twistAt(focus,this.orbitalTime)};
    this.syncView();
  }
  twistAt(i,t){const a=1.125-this.chart.layout.angleAt(i,t);return Math.atan2(Math.sin(a),Math.cos(a));}
  moonBody(moon){
    const p=this.chart.layout.moonPointAt(this.active,moon,this.orbitalTime);
    return {...this.chart.world(p,p.h),r:moon.radius};
  }
  // Swing the view toward a far-side moon along its orbital sphere. Preserve
  // its distance to the parent while clearing the planet's limb for descent.
  lunarFrame(trip,amount){
    const p=this.worlds[this.active],from=trip.origin;
    if(!from||from.z<=p.z)return trip.moon;
    const x=from.x-p.x,y=from.y-p.y,z=from.z-p.z,r=Math.hypot(x,y,z);
    const angle=Math.asin(z/r)*(1-amount),k=r*Math.cos(angle)/Math.hypot(x,y);
    return {x:p.x+x*k,y:p.y+y*k,z:p.z+r*Math.sin(angle),r:from.r};
  }
  moonRotation(moon){
    return rotY(moon.phase+TAU*this.orbitalTime/moon.period);
  }
  landForLesson(done,cancel,satellite=null){
    if(this.lessonLanding)return;
    const lunar=!!satellite;
    const origin=lunar?this.moonBody(satellite):null;
    const body=lunar?this.lunarFrame({origin,moon:origin},1):this.worlds[this.active],berth=this.lastShip||{...this.berthPose(this.restPoint(this.active),1),size:SHIP_SCALE};
    this.lessonLanding={t:0,offset:[berth.pos.x-body.x,berth.pos.y-body.y,berth.pos.z-body.z],rotation:berth.rotation,size:berth.size,done,cancel};
    if(lunar)Object.assign(this.lessonLanding,{moon:body,origin,satellite});
    const rotation=lunar?this.moonRotation(satellite):this.surfaceRotation(this.active);
    const normal=unit([-.18,.94,.29]),local=[vdot(rotation.slice(0,3),normal),vdot(rotation.slice(3,6),normal),vdot(rotation.slice(6,9),normal)];
    const surfaceIndex=lunar?moonSurface(satellite).textureIndex:DESTINATIONS[this.active].textureIndex??this.active;
    this.lessonLanding.surface=surfaceRadius(this.planets?.topology[surfaceIndex]?.field,local)-1;
    this.lessonDocked=null;
    if(this.reduced.matches)this.finishLessonLanding();
  }
  finishLessonLanding(){
    const landing=this.lessonLanding;if(!landing)return;
    landing.t=landing.moon?MOON_LANDING_SECONDS:LESSON_LANDING_SECONDS;
    const body=landing.moon||this.worlds[this.active];
    const pose=landing.moon?moonLandingPose(landing,body):lessonLandingPose(landing,body);
    const rotation=landing.moon?this.moonRotation(landing.satellite):this.surfaceRotation(this.active);
    this.lessonDocked=anchorLandingPose(pose,body,rotation);
    this.lessonDocked.touchdownRotation=rotation;
    if(landing.moon)Object.assign(this.lessonDocked,{moon:body,satellite:landing.satellite,origin:landing.origin,t:landing.t,surface:landing.surface});
    this.lessonLanding=null;landing.done();
  }
  celebrateMoon(done){
    const dock=this.lessonDocked;
    if(!dock?.moon||this.reduced.matches){done();return;}
    this.moonFlags.set(dock.satellite,dock.touchdownRotation);
    const burst=conquestBurst(dock,this.planets.topology[moonSurface(dock.satellite).textureIndex].field);
    this.conquestBurst={...burst,moon:true,done};
  }
  celebrateConquest(){
    // A retry opened from a saved failed result may have skipped the landing sequence.
    if(!this.lessonDocked){this.landForLesson(()=>{});this.finishLessonLanding();}
    const dock=this.lessonDocked,i=this.active;
    // Recover the touchdown frame even if the globe turned for minutes behind the quiz.
    this.conquestSites[i]={rotation:dock.touchdownRotation,at:this.clock};
    // Leave space above the landing site for the navigation buttons on narrow screens.
    const narrow=this.portrait?0:limit((1460-this.w)/800,0,1);
    const yaw=-.46-.56*narrow,pitch=.22+narrow*(.34+.28*ease((690-this.w)/140));
    this.orbit={yaw,toYaw:yaw,pitch,toPitch:pitch};
    if(!this.reduced.matches)this.conquestBurst=conquestBurst(dock,this.planets.topology[i].field);
  }
  takeOffFromLesson(done){
    if(this.lessonTakeoff)return;
    this.conquestBurst=null;
    if(!this.lessonDocked||this.reduced.matches){this.lessonDocked=null;done();return;}
    const body=this.worlds[this.active];
    if(this.lessonDocked.moon){
      this.lessonTakeoff={t:0,satellite:this.lessonDocked.satellite,origin:this.lessonDocked.origin,moon:this.lessonDocked.moon,surface:this.lessonDocked.surface,done};
      this.lessonDocked=null;return;
    }
    this.lessonTakeoff={t:0,body:{...body},start:dockedLandingPose(this.lessonDocked,body,this.surfaceRotation(this.active)),done};
    this.lessonDocked=null;
  }
  surfaceRotation(i,group=this.mapAttitude(this.planetRotation(i))){
    const w=DESTINATIONS[i],site=this.conquestSites?.[i];
    const spin=site?mul3(site.rotation,rotY((this.clock-site.at)*w.spin)):mul3(rotZ(w.eixo),rotY((.5-w.rot)*TAU+this.clock*w.spin));
    return mul3(group,spin);
  }
  planetRotation(i){
    if(this.mode==="map"||i!==this.active)return IDENTITY3;
    const f=this.flight,weight=f?1-ease(f.percent/.26):1-this.camera.map;
    return mul3(rotY(this.orbit.yaw*weight),rotX(this.orbit.pitch*weight));
  }
  restPoint(i){
    return this.chart.world(orbitalPoint(i,this.orbitalTime,true),DOCK_HEIGHT);
  }
  berthPose(anchor,amount){
    const attitudeAtRest=this.planets?.ship?.belt?mul3(rotZ(.10),rotX(.21)):DOCKED_ATTITUDE;
    if(amount<=0||this.reduced.matches)return {pos:anchor,rotation:this.mapAttitude(attitudeAtRest),thrust:.20};
    // A station-keeping maneuver relative to the berth. Planet inspection and
    // pointer parallax belong to the rest of the scene, never to this pose.
    const t=this.clock,d=SHIP_SCALE*amount;
    const heave=Math.sin(t*.92),sway=Math.sin(t*.56+.35),surge=Math.sin(t*.69-.58);
    const pos={x:anchor.x+d*.085*sway,y:anchor.y-d*.14*heave,z:anchor.z-d*.39*surge};
    const yaw=.148*sway*amount,bank=.115*Math.sin(t*.81+.62)*amount,pitch=.04*Math.cos(t*.92)*amount;
    const attitude=mul3(rotZ(pitch),mul3(rotY(yaw),mul3(attitudeAtRest,rotX(bank))));
    return {pos,rotation:this.mapAttitude(attitude),thrust:.20+.047*amount*Math.cos(t*.92-.30)};
  }
  courseFraction(p){
    if(this.flight?.entry){
      const u=limit(p/APPROACH_DOCK,0,1);
      return 1-(1-u)**3*(1+1.5*u+1.5*u*u);
    }
    return ease((p-DEPART)/(ARRIVE-DEPART));
  }
  coursePoint(f,t,trackBerth=false){
    const point=f.route.at(t);
    if(!f.entry)return this.chart.world(point,DOCK_HEIGHT);
    const arc=16*t*t*(1-t)*(1-t)*Math.min(4.2,.051*f.route.length);
    const height=mix(f.entry.h,DOCK_HEIGHT,t)+arc;
    const course=trackBerth?f.route.capture(point,orbitalPoint(f.to,this.orbitalTime,true)):point;
    return this.chart.world(course,height);
  }
  shipPoint(f,p){
    if(f.entry)return p<APPROACH_DOCK&&!this.reduced.matches?this.coursePoint(f,this.courseFraction(p),true):this.restPoint(f.to);
    if(p<DEPART)return this.restPoint(f.from);
    if(p>=ARRIVE)return this.restPoint(f.to);
    return this.coursePoint(f,this.courseFraction(p));
  }
  depart(wake,onProgress,onEnd){
    if(this.departure)return;
    this.cancelMapGesture?.();this.mapReturn=null;this.lastTime=0;
    this.orbit.toYaw=this.orbit.yaw;this.orbit.toPitch=this.orbit.pitch;
    const reduced=this.reduced.matches;
    const flyby=reduced?null:new OrbitalFlyby(this);
    if(flyby)this.tween=null;
    const duration=reduced?.24:FLYBY_SECONDS;
    this.departure={time:0,duration,flyby,reduced,onProgress,onEnd};
    onProgress(0,this.departure.duration);
  }
  finishDeparture(skipped=false){
    const d=this.departure;
    if(!d)return;
    this.departure=null;d.onEnd(skipped||d.reduced);
  }
  arrive(to,onEnd,wake){
    this.setMapRotation(IDENTITY3);
    this.current=to;this.setView("map",to,true);
    this.mapReturn=null;this.mapHold=false;
    const entry=this.chart.entryPoint(),start=this.orbitalTime;
    const duration=this.reduced.matches?.34:APPROACH_SECONDS;
    let rate=this.reduced.matches?0:1;
    const plan=()=>{
      const dock=start+duration*APPROACH_DOCK*rate;
      return new ArrivalPath(entry,orbitalPoint(to,dock,true),this.chart.layout.sweptDisks(start,dock));
    };
    let route;
    try{route=plan();}catch(error){
      if(!(error instanceof NoFlightPassage)||!rate)throw error;
      rate=0;route=plan();
    }
    this.mode="arrival";
    if(this.blackStars)this.blackStars.previous=null;
    this.flight={from:to,to,entry,route,start,rate,duration,t:0,percent:0,startMap:1,startRotation:IDENTITY3,onEnd,wake};
    this.onFlightProgress(0,duration);
    this.syncView();
  }
  fly(from,to,onEnd){
    const duration=this.reduced.matches?.35:9.6,rate=this.reduced.matches?0:1,start=this.orbitalTime;
    const route=new TransferRoute(from,to,start+duration*DEPART*rate,start+duration*ARRIVE*rate);
    const startMap=this.viewMix,rotation=this.lastShip?.rotation||this.mapAttitude(DOCKED_ATTITUDE);
    const startRotation=startMap>.001?(this.mapRotation||IDENTITY3):IDENTITY3;
    this.cancelMapGesture?.();this.mapReturn=null;this.tween=null;this.mode="flight";this.active=from;
    this.flight={from,to,t:0,percent:0,duration,start,rate,route,onEnd,startMap,rotation,startRotation,
      fromTwist:this.twistAt(from,start),toTwist:this.twistAt(to,start+duration*rate)};
    this.onFlightProgress(0,duration);
    this.syncView();
  }
  finishFlight(skipped=false){
    if(!this.flight)return;
    const f=this.flight;this.orbitalTime=f.start+f.duration*f.rate;
    this.flight=null;this.mode=f.entry?"map":"home";this.active=f.to;this.orbit={yaw:0,pitch:0,toYaw:0,toPitch:0};
    this.syncView();this.onFlightProgress(100,f.duration);f.onEnd(skipped);
  }
  entryCamera(f,p){
    const wide=this.chart.overview;
    if(this.reduced.matches||p>=.86)return wide;
    const ship=this.shipPoint(f,p),pin=this.project(ship,wide);
    const gate=this.project(this.chart.world(f.entry,f.entry.h),wide);
    const u=p/.86,coast=(1-u)**3,sweep=u*coast;
    // Pull back on the rendered line of sight. Interpolating optical scale in log
    // space keeps the hull's apparent size continuous as the orbits come into view.
    const near=wide.f*SHIP_SCALE/limit(Math.min(this.w,this.h)*.069,22,65);
    const release=smootherstep(u)+.40*sweep;
    const depth=near*(pin.depth/near)**release;
    const x=pin.x+(-.025*this.w-gate.x)*coast+.21*this.w*sweep;
    const y=pin.y+(.985*this.h-gate.y)*coast-.29*this.h*sweep;
    return {x:ship.x-(x-this.w/2)*depth/wide.f,y:ship.y-(y-this.h/2)*depth/wide.f,
      z:ship.z-depth,f:wide.f,map:1};
  }
  flightCamera(f,p,amount,focus){
    const home=this.homeCamera(focus),overview=this.chart.overview;
    if(this.reduced.matches)return home;
    const ship=this.shipPoint(f,p),k=Math.max(this.chart.scale*2.8,Math.min(this.w,this.h)*(this.portrait?.235:.168)),d=27;
    const track={x:ship.x*.96,y:ship.y*.96-this.h*.025/k,z:ship.z-d,f:d*k,map:.83};
    const follow=ease((p-.25)/.25);
    const cam=blendPose(home,blendPose(overview,track,follow),amount);
    const spot=this.project(ship,cam);
    if(spot&&p>.2&&p<.92){
      cam.x+=(spot.x-limit(spot.x,this.w*.10,this.w*.90))/spot.k;
      cam.y+=(spot.y-limit(spot.y,this.h*.12,this.h*.83))/spot.k;
    }
    return cam;
  }
  update(dt){
    this.frameSeconds=dt;
    const motion=this.reduced.matches?0:1;
    if(!this.lessonLanding&&!this.lessonTakeoff)this.clock+=dt*motion;
    if(this.conquestBurst){
      const burst=this.conquestBurst;
      burst.time+=dt;
      if(!motion||!this.lessonDocked||burst.time>=burst.duration){
        this.conquestBurst=null;
        burst.done?.();
      }
    }
    if(this.lessonTakeoff){
      this.lessonTakeoff.t+=dt;
      if(this.reduced.matches||this.lessonTakeoff.t>=LESSON_TAKEOFF_SECONDS){const done=this.lessonTakeoff.done;this.lessonTakeoff=null;done();}
    }
    if(this.lessonLanding){
      this.lessonLanding.t+=dt;
      if(this.reduced.matches||this.lessonLanding.t>=(this.lessonLanding.moon?MOON_LANDING_SECONDS:LESSON_LANDING_SECONDS))this.finishLessonLanding();
    }
    const smoothing=1-Math.exp(-dt*4.2);
    this.parallax.x=mix(this.parallax.x,this.pointer.x*motion,smoothing);
    this.parallax.y=mix(this.parallax.y,this.pointer.y*motion,smoothing);
    const turn=this.reduced.matches?1:1-Math.exp(-dt*13);
    this.orbit.yaw=mix(this.orbit.yaw,this.orbit.toYaw,turn);this.orbit.pitch=mix(this.orbit.pitch,this.orbit.toPitch,turn);
    if(this.mapReturn){
      this.mapReturn.t=this.reduced.matches?1:Math.min(1,this.mapReturn.t+dt/.38);
      this.setMapRotation(blendRotation(this.mapReturn.from,IDENTITY3,ease(this.mapReturn.t)));
      if(this.mapReturn.t>=1)this.mapReturn=null;
    }
    const departure=this.departure;
    if(departure){
      if(!departure.reduced&&this.reduced.matches){this.finishDeparture(true);return;}
      departure.time=Math.min(departure.duration,departure.time+dt);
      departure.onProgress(departure.time,departure.duration);
      if(departure.time===departure.duration){this.finishDeparture();return;}
    }
    if(this.flight){
      const f=this.flight;f.t+=dt;f.percent=limit(f.t/f.duration,0,1);
      this.orbitalTime=f.start+Math.min(f.t,f.duration)*f.rate;
      if(f.percent>=1){this.finishFlight();return;}
      this.onFlightProgress(Math.round(f.percent*100),f.duration);
    }else{
      if(departure?.flyby)this.orbitalTime+=dt*motion;
      else if(!departure&&!(this.lessonLanding||this.lessonTakeoff||this.lessonDocked)?.moon&&!this.workshopPhase&&!(this.mode==="map"&&this.mapHold&&!this.mapDragging))this.orbitalTime+=dt*motion*((this.lessonLanding||this.lessonTakeoff)?.25:1);
      if(this.tween){this.tween.t+=dt;if(this.tween.t>=this.tween.duration)this.tween=null;}
    }
    this.syncView();
  }
  drawSky(cam){
    this.sky.setTransform(this.dpr,0,0,this.dpr,0,0);
    const pass=this.departure?.flyby;
    if(pass){
      // Keep the stars on a distant plane while the chart rotates into the shot.
      const t=this.departure.time,zoom=ease(t/1.18),start=pass.sky;
      const body=this.worlds[this.current];
      const x=mix(start.x,.22*(cam.x-body.x),zoom);
      const y=mix(start.y,.22*(cam.y-body.y),zoom);
      this.blackStars.draw(this.sky,{x,y,z:mix(start.z,2.6,zoom)},this);
    }else{
      const z=cam.z<0?cam.z*(1-cam.map)*.45:cam.z*.48;
      this.blackStars.draw(this.sky,{...cam,z},this);
    }
  }
  drawOrbits(cam){
    const c=this.sky,alpha=ease((cam.map-.025)/.65);
    if(alpha<.002)return;
    c.save();c.lineWidth=this.portrait?1.05:1.25;
    for(let i=0;i<ORBITS.length;i++){
      const a=ORBITS[i].a;c.beginPath();let pen=false;
      for(const q of this.chart.unitRing){
        const pt=this.project(this.chart.world({x:a*q.x,y:a*q.y}),cam);
        if(!pt){pen=false;continue;}
        if(pen)c.lineTo(pt.x,pt.y);else c.moveTo(pt.x,pt.y);pen=true;
      }
      c.globalAlpha=alpha;c.strokeStyle=i===this.current?(SOL.violet?"rgba(201,151,255,.70)":SOL.blue?"rgba(107,225,255,.66)":"rgba(224,186,105,.51)"):"rgba(153,181,201,.35)";c.stroke();
    }
    if(cam.map>.55){
      const strength=ease((cam.map-.55)/.45);
      c.lineWidth=1;c.strokeStyle="#b9ccd9";
      for(const [i,orbit] of ORBITS.entries()){
        const parent=orbitalPoint(i,this.orbitalTime);
        for(const moon of orbit.moons){
          // A short local arc distinguishes a satellite from the stars on the map.
          for(let band=0;band<3;band++){
            c.beginPath();let pen=false;
            for(let j=0;j<=6;j++){
              const lag=(3-band-j/6)*moon.period*.065;
              const q=this.chart.layout.moonPointAt(i,moon,this.orbitalTime-lag,parent);
              const pt=this.project(this.chart.world(q,q.h),cam);
              if(!pt){pen=false;continue;}
              if(pen)c.lineTo(pt.x,pt.y);else c.moveTo(pt.x,pt.y);pen=true;
            }
            c.globalAlpha=strength*(.095+band*.11);c.stroke();
          }
        }
      }
    }
    c.restore();
  }
  drawDestinationPulse(point,extent){
    const {t,duration}=this.flight,still=this.reduced.matches;
    const fade=still ? 1 : ease(t/.30)*ease((duration-t)/.85);
    if(fade<.002)return;
    const wave=still ? .4 : (1-Math.cos(TAU*t/2.6))*.5;
    const gap=limit(extent*.16,3.5,12);
    const radius=extent+gap*(1+1.45*wave),softness=limit(extent*.11,3,6);
    const c=this.sky;
    const glow=c.createRadialGradient(point.x,point.y,radius-softness,point.x,point.y,radius+softness);
    glow.addColorStop(0,"rgba(255,209,86,0)");
    glow.addColorStop(.35,"rgba(255,209,86,.18)");
    glow.addColorStop(.5,"rgba(255,220,118,.80)");
    glow.addColorStop(.65,"rgba(255,209,86,.18)");
    glow.addColorStop(1,"rgba(255,209,86,0)");
    c.save();c.globalAlpha=fade*(.88-.32*wave);c.strokeStyle=glow;c.lineWidth=2*softness;
    c.beginPath();c.arc(point.x,point.y,radius,0,TAU);c.stroke();c.restore();
  }
  drawCorona(cam,alpha){
    const p=this.project(SOL,cam);if(!p||p.depth<SOL.r)return;
    const r=SOL.r*p.k,reach=3.35*r;
    if(cam.map<.035&&(p.x+r<0||p.x-r>this.w||p.y+r<0||p.y-r>this.h))return;
    if(p.x+reach<0||p.x-reach>this.w||p.y+reach<0||p.y-reach>this.h)return;
    const c=this.sky,glow=c.createRadialGradient(p.x,p.y,0,p.x,p.y,reach);
    if(SOL.violet){
      glow.addColorStop(0,"#fff3ff");glow.addColorStop(.28,"#f2bcffdf");
      glow.addColorStop(.34,"#db8bff9a");glow.addColorStop(.46,"#b361ff50");
      glow.addColorStop(.66,"#8d55f91d");glow.addColorStop(1,"#864af500");
    }else if(SOL.blue){
      glow.addColorStop(0,"#e1ffff");glow.addColorStop(.28,"#8beaffda");
      glow.addColorStop(.34,"#45ccff92");glow.addColorStop(.46,"#398cff43");
      glow.addColorStop(.66,"#527aff14");glow.addColorStop(1,"#4659fb00");
    }else{
      glow.addColorStop(0,"rgba(255,201,77,.63)");glow.addColorStop(.28,"rgba(255,176,44,.56)");
      glow.addColorStop(.34,"rgba(255,156,36,.36)");glow.addColorStop(.46,"rgba(255,122,27,.14)");
      glow.addColorStop(.66,"rgba(255,119,39,.048)");glow.addColorStop(1,"rgba(255,119,39,0)");
    }
    c.save();c.globalAlpha=alpha;c.fillStyle=glow;c.fillRect(p.x-reach,p.y-reach,reach*2,reach*2);c.restore();
  }
  mapAttitude(attitude){
    return this.visibleMapRotation===IDENTITY3?attitude:mul3(this.visibleMapRotation,attitude);
  }
  submitShip(cam,still=false,shipGlow=0){
    if(this.lessonTakeoff){
      const target={...this.berthPose(this.restPoint(this.active),1),size:SHIP_SCALE};
      const trip=this.lessonTakeoff,m=trip.moon;
      const pose=m?moonLandingPose({...target,t:MOON_LANDING_SECONDS*(1-trip.t/LESSON_TAKEOFF_SECONDS),
        offset:[target.pos.x-m.x,target.pos.y-m.y,target.pos.z-m.z],surface:trip.surface},m)
        :lessonTakeoffPose(trip,this.worlds[this.active],target),pos=pose.pos;
      this.planets.shuttle([pos.x-cam.x,cam.y-pos.y,cam.z-pos.z],pose.size,pose.rotation,pose.thrust,this.lightAt(pos),still,0,pose.gear,pose.suspension);
      this.lastShip=pose;return null;
    }
    const landing=this.lessonLanding||this.lessonDocked;
    if(landing){
      const body=landing.moon||this.worlds[this.active],pose=landing.moon?moonLandingPose(landing,body):this.lessonLanding?lessonLandingPose(landing,body):dockedLandingPose(landing,body,this.surfaceRotation(this.active)),pos=pose.pos;
      this.planets.shuttle([pos.x-cam.x,cam.y-pos.y,cam.z-pos.z],pose.size,pose.rotation,pose.thrust,this.lightAt(pos),still,0,pose.gear,pose.suspension,shipGlow);
      this.lastShip=pose;return null;
    }
    const f=this.flight,p=f?f.percent:0;
    const idx=this.mode==="map"?this.current:this.active;
    const t=f?this.courseFraction(p):0;
    const anchor=f?this.shipPoint(f,p):this.restPoint(idx);
    // Ease out before joining the transfer route and back in after arrival.
    const hover=f?.entry?0:f?(1-f.startMap)*(1-ease(p/DEPART))+ease((p-ARRIVE)/(1-ARRIVE)):1-this.viewMix;
    const d=this.departure,drift=d&&!d.reduced?1-ease(d.time/JUMP_ALIGN):1;
    const berth=this.berthPose(anchor,hover*drift);
    let pos=berth.pos,rotation=berth.rotation;
    if(f&&!(f.entry&&this.reduced.matches)){
      const delta=f.entry?Math.min(.12,3.2/f.route.length):Math.min(.07,.30/f.route.length);
      const a=this.coursePoint(f,Math.max(0,t-delta)),b=this.coursePoint(f,Math.min(1,t+delta));
      const forward=unit([b.x-a.x,a.y-b.y,a.z-b.z]);
      const wing=unit(vcross(forward,[0,1,0])),up=vcross(wing,forward);
      if(f.entry){
        const before=f.route.at(Math.max(0,t-delta)),middle=f.route.at(t),after=f.route.at(Math.min(1,t+2*delta));
        const dot=(middle.x-before.x)*(after.x-middle.x)+(middle.y-before.y)*(after.y-middle.y);
        const turn=Math.atan2(cross2(before,middle,after),dot);
        const bank=.46*Math.tanh(1.2*turn)-1.16*p*(1-p)**3;
        const course=mul3([...forward,...up,...wing],rotX(bank));
        rotation=blendRotation(JUMP_REAR_ATTITUDE,course,smootherstep(p/.36));
        rotation=blendRotation(rotation,berth.rotation,smootherstep((p-.68)/.29));
      }else{
        const course=mul3([...forward,...up,...wing],rotX(.26+.58*Math.sin(t*TAU+.22)));
        rotation=blendRotation(f.rotation,course,ease((p-.04)/.23));
        rotation=blendRotation(rotation,berth.rotation,ease((p-.78)/.20));
      }
    }
    const boost=f?.entry?(this.reduced.matches?0:.77*(1-ease(p/APPROACH_DOCK))):
      f?1.06*Math.sin(p*Math.PI)*(1+.035*Math.sin(this.clock*13)):0;
    const exitBurn=f?.entry&&!this.reduced.matches?1.12*Math.exp(-f.t/.68):0;
    let throttle=berth.thrust+boost+exitBurn,heat=.38*exitBurn;
    if(d&&!d.reduced){
      const pose=d.flyby.pose(this,berth,d.time);
      pos=pose.pos;rotation=pose.rotation;throttle=pose.thrust;heat=pose.heat;
    }
    this.lastShip={pos,rotation,size:SHIP_SCALE};
    // The tail is out of frame. Don't carry geometry through the near plane.
    if(d?.flyby&&d.time>FLYBY_PASS+.34)return null;
    this.planets.shuttle([pos.x-cam.x,cam.y-pos.y,cam.z-pos.z],SHIP_SCALE,rotation,throttle,this.lightAt(pos),still,heat);
    return null;
  }
  lightAt(p){return unit([SOL.x-p.x,p.y-SOL.y,p.z-SOL.z]);}
  stationPose(cam=this.camera){return asteroidPose(this,cam);}
  placeMoonTarget(cam){
    if(!this.moonTargets)return;
    const enabled=this.mode==="home"&&!this.tween&&!this.departure&&!this.lessonLanding&&!this.lessonTakeoff&&!this.lessonDocked?.moon;
    const body=this.worlds[this.active],planet=enabled&&planetScreenSphere(this,body,cam);
    const visible=[];
    for(const {button,world,satellite} of this.moonTargets){
      if(!planet||world!==this.active||this.canPlayMoon?.(world)===false){button.hidden=true;continue;}
      const moon=this.moonBody(satellite),p=planetScreenSphere(this,moon,cam);
      button.hidden=!p||(moon.z>body.z&&Math.hypot(p.x-planet.x,p.y-planet.y)<planet.r+p.r*.6);
      if(button.hidden)continue;
      button.style.left=p.x+"px";button.style.top=p.y+"px";
      button.style.width=button.style.height=Math.max(44,2*p.r)+"px";
      visible.push({button,p,z:moon.z});
    }
    visible.sort((a,b)=>a.z-b.z);
    visible.forEach(({button,p},i)=>{
      button.style.zIndex=String(3-i);
      if(i&&Math.hypot(p.x-visible[0].p.x,p.y-visible[0].p.y)<visible[0].p.r)button.hidden=true;
    });
  }
  placePlanetTarget(cam){
    const zone=document.getElementById("orbitar");
    const workshop=this.active===WORKSHOP_INDEX;
    zone.hidden=workshop&&Boolean(this.workshopPhase);
    if(this.mode!=="home")return;
    const world=this.worlds[this.active],p=this.project(world,cam);
    if(!p||p.depth<=world.r)return;
    const perspective=1-world.r*world.r/(p.depth*p.depth);
    const x=this.w/2+(p.x-this.w/2)/perspective,y=this.h/2+(p.y-this.h/2)/perspective;
    const radius=world.r*p.k/Math.sqrt(perspective)*(workshop?1.10:DESTINATIONS[this.active].rings?1.75:1.025);
    zone.style.left=x.toFixed(1)+"px";zone.style.top=y.toFixed(1)+"px";
    zone.style.width=zone.style.height=Math.max(44,2*radius).toFixed(1)+"px";
  }
  placeHangarDoor(pose){
    const door=this.hangarDoor;
    if(!pose||!hangarFacesViewer(pose)){
      door.hidden=true;return;
    }
    // Project the opening and the foot of its ramp into the same view as the mesh.
    const corners=[[-.35,.205,.99],[.35,.205,.99],[-.35,-.14,.99],[.35,-.14,.99],[-.25,-.26,1.55],[.25,-.26,1.55]];
    const points=corners.map(p=>stationProjection(this,stationEye(pose,p)));
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    const w=Math.max(44,right-left),h=Math.max(44,bottom-top);
    door.style.left=Math.round((left+right-w)/2)+"px";door.style.top=Math.round((top+bottom-h)/2)+"px";
    door.style.width=Math.round(w)+"px";door.style.height=Math.round(h)+"px";door.hidden=false;
  }
  render(){
    const overview=this.mode==="map"||this.mode==="arrival";
    const parallax=overview?0:1;
    const skyCamera={...this.camera,x:this.camera.x+(.13*this.parallax.x+.020*Math.sin(this.clock*.32)+.10*Math.sin(this.orbit.yaw))*parallax,
      y:this.camera.y+(.085*this.parallax.y+.015*Math.sin(this.clock*.25)+.085*Math.sin(this.orbit.pitch))*parallax};
    this.drawSky(skyCamera);
    // The foreground camera only picks up parallax between departure and arrival.
    const progress=this.flight?.percent||0;
    const sway=ease(progress/DEPART)*ease((1-progress)/(1-ARRIVE));
    let cam=sway ? blendPose(this.camera,skyCamera,sway) : this.camera;
    if(this.rankZoom){
      const i=this.current,body=this.worlds[i],small=this.w<=720||this.w<this.h;
      const radius=small?Math.min(this.w*.52,this.h*.32):Math.min(this.w*.224,this.h*.367);
      const f=this.h*3.5,dz=body.r*Math.hypot(1,f/radius),offset=(dz*dz-body.r*body.r)/dz;
      const close={x:body.x-this.w*(small?.1:.22)*offset/f,y:body.y-this.h*(small?.05:.03)*offset/f,z:body.z-dz,f,map:0};
      cam=blendPose(cam,close,this.rankZoom);
      // Keep the foreground shuttle attached to the live berth during handoff.
      this.rankAnchor=this.project(this.restPoint(i),cam);
    }
    const points=this.worlds.map(world=>this.project(world,cam));
    const departure=this.departure;
    const sunAlpha=departure?.flyby?1-ease(departure.time/.42):1;
    this.drawOrbits(cam);this.drawCorona(cam,sunAlpha);
    const lunarBurst=this.conquestBurst?.moon;
    const lights=this.conquestBurst?conquestLights(this.conquestBurst):null;
    this.planets.begin(this.w,this.h,cam.f,cam.map);
    const sun=this.project(SOL,cam);
    if(sunAlpha>.003&&sun&&sun.depth>SOL.r*.85&&sun.x+sun.k*SOL.r*1.4>0&&sun.x-sun.k*SOL.r*1.4<this.w&&sun.y+sun.k*SOL.r*1.4>0&&sun.y-sun.k*SOL.r*1.4<this.h)
      this.planets.star([SOL.x-cam.x,cam.y-SOL.y,cam.z-SOL.z],SOL.r,this.mapAttitude(rotY(this.clock*.034)),sunAlpha,SOL.palette);

    let exterior=null;
    const labelObstacles=[];
    const inView=(p,extent)=>p&&p.x+extent>=0&&p.x-extent<=this.w&&p.y+extent>=0&&p.y-extent<=this.h;
    for(let i=0;i<this.worlds.length;i++){
      let alpha=this.flight?ease(this.camera.map/.14):this.camera.map;
      if(i===this.active||this.flight&&(i===this.flight.from||i===this.flight.to))alpha=1;
      if(alpha<.003)continue;
      for(const moon of ORBITS[i].moons){
        const p=this.chart.layout.moonPointAt(i,moon,this.orbitalTime);
        const trip=this.lessonLanding||this.lessonDocked||this.lessonTakeoff;
        const lunar=moon===trip?.satellite;
        const m=lunar?this.lunarPosition:this.chart.world(p,p.h);
        const opacity=trip?.moon&&!lunar?alpha*(1-this.lunarZoom):alpha;
        if(opacity<.003)continue;
        const screen=this.project(m,cam);
        if(!screen)continue;
        const radius=screen.k*moon.radius;
        if(!inView(screen,radius*1.06))continue;
        const attitude=this.mapAttitude(rotY(moon.phase+TAU*this.orbitalTime/moon.period));
        const result=this.moonResult?.(moon),surface=moonSurface(moon);
        this.planets.planet(surface.textureIndex,[m.x-cam.x,cam.y-m.y,cam.z-m.z],moon.radius,radius,attitude,IDENTITY3,opacity,this.lightAt(m),surface,lunar&&lunarBurst?lights.planet:0);
        if(result&&opacity>.99&&radius>7){
          const body={...m,r:moon.radius};
          if(!this.moonFlags.has(moon))this.moonFlags.set(moon,this.moonRotation(moon));
          submitConquestFlag(this.planets,surface.textureIndex,body,cam,attitude,this.lightAt(m),
            this.reduced.matches?0:this.clock,result.correct===result.total,this.moonFlags.get(moon));
          if(lunar&&lunarBurst)submitConquestBurst(this.planets,this.conquestBurst,body,cam,attitude,radius);
        }
        if(overview){
          const edge=radius+3;
          labelObstacles.push({x:screen.x-edge,y:screen.y-edge,w:2*edge,h:2*edge});
        }
      }
      const pt=points[i],r=pt&&this.worlds[i].r*pt.k;
      const extent=r*(DESTINATIONS[i].hullFactor??(DESTINATIONS[i].rings?1.74:1.12));
      if(!inView(pt,extent))continue;
      // Use the body's projection but paint behind the 3D surfaces and the ship.
      if(this.flight?.to===i&&pt.depth>ORBITS[i].envelope)this.drawDestinationPulse(pt,extent);
      if(i===WORKSHOP_INDEX){
        const pose=this.stationPose(cam);
        this.planets.asteroid(pose,this.workshopGate??HANGAR_IDLE_OPEN,alpha);
        if(this.mode==="home"&&this.active===i&&!this.tween&&!this.workshopPhase)exterior=pose;
        continue;
      }
      const body=this.worlds[i],group=this.mapAttitude(this.planetRotation(i));
      const rotation=this.surfaceRotation(i,group);
      const ring=mul3(group,RING_ORIENTATION);
      const sunlight=this.lightAt(body);
      const light=this.rankZoom&&i===this.current
        ?unit(sunlight.map((v,j)=>mix(v,[-.46,.77,.62][j],this.rankZoom))):sunlight;
      const textureIndex=DESTINATIONS[i].textureIndex??i;
      this.planets.planet(textureIndex,[body.x-cam.x,cam.y-body.y,cam.z-body.z],body.r,r,rotation,ring,alpha,light,DESTINATIONS[i],i===this.active&&!lunarBurst?lights?.planet:0);
      if(this.isConquered?.(i)){
        submitConquestFlag(this.planets,textureIndex,body,cam,rotation,light,this.reduced.matches?0:this.clock,
          this.isPerfect?.(i),this.conquestSites[i]?.rotation);
        if(i===this.active&&this.conquestBurst&&!lunarBurst)submitConquestBurst(this.planets,this.conquestBurst,body,cam,rotation,r);
      }
    }
    this.placeHangarDoor(exterior);this.placePlanetTarget(cam);this.placeMoonTarget(cam);
    // The rock can be cached in software at full resolution while the shuttle hovers.
    const orbit=this.orbit,still=exterior&&!departure&&!this.planets.ready&&this.planets.textures.at(-1).naturalWidth>0
      &&this.planets.materials.at(-1).naturalWidth>0&&Math.abs(orbit.toYaw-orbit.yaw)+Math.abs(orbit.toPitch-orbit.pitch)<.0004;
    if(this.workshopShip){
      const s=this.workshopShip;
      this.planets.shuttle(s.center,s.size,s.rotation,s.thrust,s.light,false,s.heat,0,0,0,s.bayPlane);
    }else if(!this.workshopPhase&&!this.rankShip&&!this.paused){
      this.submitShip(cam,!!still,lights?.ship);
    }
    const frame=still?[this.w,this.h,this.displayDensity,orbit.toYaw,orbit.toPitch,this.reduced.matches].join("|"):null;
    if(!this.reduced.matches||!frame||frame!==this.exteriorFrame||this.exteriorShip!==this.planets.ship)
      this.planets.finish(!!still,frame);
    this.exteriorFrame=frame;this.exteriorShip=this.planets.ship;
    const c=this.top;c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,this.w,this.h);
    if(this.flight){
      const pin=this.project(this.lastShip.pos,cam);
      if(this.flight.entry&&this.flight.wake&&!this.reduced.matches&&this.flight.t<JUMP_EXIT){
        this.flight.wake.paint(c,this.w,this.h,JUMP_SECONDS+this.flight.t,false);
      }
      if(pin&&pin.k*this.lastShip.size<8.5){
        const radius=pin.k*this.lastShip.size,size=Math.max(8,radius*2.15);
        c.save();c.globalAlpha=ease((8.5-radius)/3);c.strokeStyle="#a7eee5";c.lineWidth=1.35;
        for(const a of [-.7,2.44]){c.beginPath();c.arc(pin.x,pin.y,size,a,a+1.36);c.stroke();}c.restore();
      }
    }

    if(overview&&!departure){
      const m=points[this.current];
      if(m&&this.mode==="map"&&this.camera.map>.7&&!this.workshopPhase){
        const r=m.k*this.worlds[this.current].r,tip=m.y-r*(DESTINATIONS[this.current].rings?1.2:1.04)-7;
        const half=this.portrait?5.5:7.5;c.fillStyle="#ffca52";c.shadowColor="#ffc746";c.shadowBlur=9;
        c.beginPath();c.moveTo(m.x,tip);c.lineTo(m.x-half,tip-half*1.6);c.lineTo(m.x+half,tip-half*1.6);c.closePath();c.fill();c.shadowBlur=0;
      }
      const labels=this.flight?.entry?points.map(pt=>inView(pt,0)?pt:null):points;
      this.onLayout(labels,this.worlds,this.camera.map,inView(sun,0)?sun:null,labelObstacles);
    }
  }
  tick(now){
    if(this.paused)return;
    this.frameId=requestAnimationFrame(this.tick);
    if(document.hidden||this.inGalaxy||this.workshopPhase){this.lastTime=0;return;}
    if((window.devicePixelRatio||1)!==this.displayDensity)this.resize();
    const gap=this.planets.ready?(this.flight||this.departure||this.lessonLanding||this.conquestBurst||this.lessonTakeoff||this.tween||this.mapDragging||this.mapReturn?14:30):40;
    if(this.lastTime&&now-this.lastTime<gap)return;
    const elapsed=this.lastTime?now-this.lastTime:0,dt=Math.min(elapsed/1000,.24);this.lastTime=now;
    this.planets.adapt(elapsed);
    this.update(dt);if(!this.inGalaxy)this.render();
  }
}
