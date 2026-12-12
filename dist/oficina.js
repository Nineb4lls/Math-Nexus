"use strict";

const OUTFIT_KEY="math-nexus.espacial.nave.v1";

function equippedOutfit(){
  if(globalThis.MathNexusConnection)return shipOutfit(globalThis.MathNexusConnection.journey?.outfit);
  try{
    const saved=JSON.parse(localStorage.getItem(OUTFIT_KEY));
    return shipOutfit(saved?.v===1?saved.outfit:null);
  }catch{return shipOutfit();}
}

const HANGAR_TIMING={
  in:{seconds:3.25,open:.38,close:.12},
  out:{seconds:3.10,open:.14,close:.38}
};

// Work in the asteroid frame. The turn and the glide overlap, so there is
// no stop or change of tangent where the pilot lines up with the ramp.
function hangarCourse(scene,pose,berth,inbound){
  const cam=scene.camera,park=berth.pos;
  const eye=[park.x-cam.x,cam.y-park.y,cam.z-park.z];
  const offset=eye.map((n,i)=>(n-pose.center[i])/pose.size);
  const start=[0,3,6].map(i=>vdot(offset,pose.rotation.slice(i,i+3)));
  const [x,y,z]=start,dy=y-HANGAR_APPROACH[1];
  const room=scene.portrait ? .29 : 1;
  const width=room*(inbound ? .31 : .49)/Math.max(.84,Math.hypot(x,dy));
  const clearance=room*(inbound ? .23 : .37)+.62*Math.max(0,HANGAR_APPROACH[2]-z);
  const turnEnd=inbound ? .68 : .66,glideStart=inbound ? .38 : .36;
  const aligned=mul3(pose.rotation,rotY(inbound?Math.PI/2:-Math.PI/2));
  // Signed distance inside the portal, in asteroid radii, for both renderers.
  const inward=pose.rotation.slice(6,9).map(n=>-n/pose.size);
  const bayPlane=[...inward,HANGAR_MOUTH[2]-vdot(inward,pose.center)];
  const gateClear=1-(inbound ? HANGAR_TIMING.in.close : HANGAR_TIMING.out.open);
  const pulse=t=>t<=0||t>=1?0:16*t*t*(1-t)*(1-t);
  // u=1 is when the shutter starts closing (or finishes opening on launch).
  // Carry a little forward travel through the door motion in both directions.
  function point(u){
    const t=limit(u/turnEnd,0,1),turn=smootherstep(t),arc=pulse(t);
    const approach=smootherstep((u-glideStart)/(1-glideStart));
    const coast=smootherstep((u-glideStart)/(1/gateClear-glideStart));
    const glide=mix(approach,coast,.46);
    const depth=mix(z,HANGAR_APPROACH[2],turn)+clearance*arc
      +(HANGAR_BERTH[2]-HANGAR_APPROACH[2])*glide;
    const height=mix(HANGAR_BERTH[1],HANGAR_RAMP[1],smootherstep((depth-HANGAR_MOUTH[2]-.25)/.62));
    return [
      x*(1-turn)-dy*width*arc,
      mix(y,height,turn)+x*width*arc+(inbound ? .072 : .105)*pulse(u/.22),
      depth
    ];
  }
  return time=>{
    const doorTime=inbound ? time : 1-time;
    const u=doorTime/gateClear;
    const center=stationEye(pose,point(u));
    // Carry the roll reference through the steep part of the arc. Crossing
    // the direction of flight with a fixed up vector can flip both wings.
    const attitude=blendRotation(berth.rotation,aligned,ease(u/turnEnd));
    const direction=inbound ? 1 : -1,lead=direction*.026;
    const a=point(u+lead-.055),b=point(u+lead+.055);
    const velocity=apply3(pose.rotation,b.map((n,i)=>(n-a[i])*direction/.11));
    const steer=ease(u/.17)*(1-ease((u-.47)/.19))/Math.hypot(3.2,...velocity);
    const pitch=.88*steer*vdot(velocity,attitude.slice(3,6));
    const yaw=-.46*steer*vdot(velocity,attitude.slice(6,9));
    const bank=direction*(.34*pulse((u-.03)/.41)-.19*pulse((u-.36)/.30));
    const rotation=mul3(attitude,mul3(rotY(yaw),mul3(rotZ(pitch),rotX(bank))));
    const thrust=mix(berth.thrust,.11,ease(u/.25))+
      (inbound?.48*pulse(u/.62):.78*pulse((u-.14)/.79));
    const ship={center,rotation,thrust,heat:0};
    if(doorTime<=.49)return ship;
    const trim=pulse((doorTime-.49)/.32);
    const counter=pulse((doorTime-.64)/.31);
    const settle=pulse((doorTime-.80)/.20);
    // The swept tips pass the side lamps first on launch, limiting the bank.
    const roll=direction*((inbound ? .074 : .033)*trim-.070*counter+.043*settle);
    // Let the nose follow the bank. Dip under braking, lift early on launch.
    const heading=.063*pulse((doorTime-.55)/.31)-.053*pulse((doorTime-.72)/.28);
    const flare=.042*pulse((doorTime-.52)/.32);
    const rise=inbound ? flare-.040*pulse((doorTime-.68)/.29)+.021*settle
                       : .052*pulse((doorTime-.70)/.30)-flare;
    const correction=mul3(rotY(heading),mul3(rotZ(rise),rotX(roll)));
    ship.rotation=mul3(rotation,correction);
    // Pivot near the engine mounts to clear the ceiling lights and floor rails.
    const shift=apply3(rotation,[0,.22*Math.sin(rise)+.002*(trim-settle),-.09*Math.sin(heading)]);
    ship.center=center.map((v,i)=>v+pose.size*shift[i]);
    ship.heat=inbound ? .50*trim+.25*counter+.09*settle : .56*trim+.34*counter+.16*settle;
    ship.thrust=thrust*(1-ease((doorTime-.82)/.18))+.16*trim+.06*counter;
    ship.bayPlane=bayPlane;
    return ship;
  };
}

// After the asteroid has been turned by hand the door may be visible
// while the outside of a turn is off screen. Check both arcs before moving.
function hangarInView(scene,pose){
  if(!hangarFacesViewer(pose))return false;
  if(Math.abs(scene.orbit.yaw)+Math.abs(scene.orbit.pitch)<.01)return true;
  const berth=scene.berthPose(scene.restPoint(WORKSHOP_INDEX),1);
  for(const inbound of [true,false]){
    const course=hangarCourse(scene,pose,berth,inbound);
    for(let i=1;i<16;i++){
      const {x,y,k}=stationProjection(scene,course(i/16).center);
      if(Math.min(x,scene.w-x)<.29*k||Math.min(y,scene.h-y)<.23*k)return false;
    }
  }
  return true;
}

class ShipWorkshop {
  constructor(scene,sound,announce,storageIssue){
    this.scene=scene;this.sound=sound;this.announce=announce;this.storageIssue=storageIssue;
    this.dialog=byId("oficina");this.door=byId("porta-oficina");
    this.bench=byId("bancada");
    this.equipped=equippedOutfit();scene.planets.setShuttle(this.equipped);
    this.makeControls();this.enableRotation();
    this.door.addEventListener("click",()=>this.enter());
    byId("oficina-salvar").addEventListener("click",()=>this.depart(true));
    byId("oficina-pular").addEventListener("click",()=>this.finishTransit(true));
    this.dialog.addEventListener("cancel",event=>{
      event.preventDefault();
      if(this.phase==="edit")this.depart(false);else this.finishTransit(true);
    });
    this.benchObserver=new ResizeObserver(()=>{if(this.phase==="edit")this.preview();});
    this.benchObserver.observe(this.bench);
    window.addEventListener("resize",()=>{this.course=null;});
    document.addEventListener("visibilitychange",()=>{this.previousTime=null;});
    window.addEventListener("storage",event=>{
      if(event.key!==OUTFIT_KEY&&event.key!==null)return;
      this.equipped=equippedOutfit();scene.planets.setShuttle(this.equipped);
    });
  }
  makeControls(){
    const boxes={paint:byId("tintas"),wings:byId("asas"),engine:byId("motores")};
    const panel=byId("oficina-opcoes"),categories=panel.querySelectorAll("button[data-category]");
    for(const button of categories)button.addEventListener("click",()=>{
      panel.dataset.category=button.dataset.category;
      for(const item of categories)item.setAttribute("aria-pressed",String(item===button));
    });
    for(const [part,items] of Object.entries(SHIP_OPTIONS)){
      for(const item of items){
        const label=document.createElement("label"),input=document.createElement("input"),card=document.createElement("span");
        input.type="radio";input.name="oficina-"+part;input.value=item.id;input.setAttribute("aria-label",item.name);
        label.title=item.name;card.setAttribute("aria-hidden","true");
        if(part==="paint"){
          card.className="amostra";card.style.setProperty("--cor",item.color);
        }else{
          card.className="peca";
          const art=document.createElement("img");art.src="assets/peca-"+item.id+".webp";art.alt="";art.draggable=false;
          card.append(art,document.createTextNode(item.name));
        }
        label.append(input,card);boxes[part].append(label);
        input.addEventListener("change",()=>{
          if(this.phase!=="edit"||this.saving||!input.checked)return;
          this.draft[part]=item.id;this.syncControls();
          this.renderer.setShuttle(this.draft);this.preview();
        });
      }
    }
  }
  syncControls(){
    for(const input of this.dialog.querySelectorAll('input[type="radio"]')){
      input.checked=this.draft[input.name.slice(8)]===input.value;
    }
    byId("nome-pintura").textContent=SHIP_OPTIONS.paint.find(item=>item.id===this.draft.paint).name;
  }
  setPhase(phase){
    this.phase=phase;this.scene.workshopPhase=phase;
    if(phase)this.dialog.dataset.stage=phase;else delete this.dialog.dataset.stage;
  }
  enter(){
    const scene=this.scene;
    if(this.phase||scene.mode!=="home"||scene.current!==WORKSHOP_INDEX)return;
    if(scene.tween)scene.setView("home",WORKSHOP_INDEX,true);
    this.alignFrom=null;
    const pose=scene.stationPose();
    if(!hangarInView(scene,pose)){
      // Turn the bay back into view before the shuttle starts to move.
      this.alignFrom=scene.planetRotation(WORKSHOP_INDEX);
      scene.workshopTurn=this.alignFrom;
      scene.orbit={yaw:0,pitch:0,toYaw:0,toPitch:0};
    }else{
      scene.orbit.toYaw=scene.orbit.yaw;scene.orbit.toPitch=scene.orbit.pitch;
    }
    this.draft={...this.equipped};this.saved=false;
    if(!this.renderer){
      const surface=imageAsset("oficina-materiais.png");
      this.renderer=new OrbitRenderer(byId("oficina-gl"),byId("oficina-2d"),[surface],[],scene.planets.starTexture);
      this.interior=bayGeometry();
      surface.addEventListener("load",()=>this.preview(),{once:true});
      for(const name of ["webglcontextlost","webglcontextrestored"]){
        byId("oficina-gl").addEventListener(name,()=>{if(this.phase==="edit")requestAnimationFrame(()=>this.preview());});
      }
    }
    this.renderer.setShuttle(this.equipped);
    this.setPhase("in");this.dialog.showModal();this.startTransit();
  }
  startTransit(){
    this.dialog.setAttribute("aria-labelledby","oficina-estado");
    byId("oficina-estado").textContent=this.phase==="in"?"Entrando no hangar…":"Saindo do hangar…";
    this.course=null;this.lastDraw=-Infinity;
    byId("oficina-pular").focus({preventScroll:true});
    if(this.scene.reduced.matches){this.finishTransit(true);return;}
    const inbound=this.phase==="in",timing=HANGAR_TIMING[this.phase];
    const travel=timing.seconds,alignment=inbound&&this.alignFrom ? .65 : 0;
    this.duration=alignment+travel;this.alignPortion=alignment/this.duration;
    const opening=travel*timing.open,closing=travel*timing.close;
    this.doorMoves=[
      {at:alignment,seconds:opening,from:inbound?HANGAR_IDLE_OPEN:0,to:1},
      {at:this.duration-closing,seconds:closing,from:1,to:inbound?0:HANGAR_IDLE_OPEN}
    ];
    this.elapsed=0;this.previousTime=null;
    this.sound.setView("hangar");this.sound.setProgress(0,this.duration);
    this.animate=now=>{
      if(this.scene.reduced.matches){this.finishTransit(true);return;}
      if(document.hidden){this.previousTime=null;}
      else{
        if(this.previousTime!==null)this.elapsed+=Math.min(.10,(now-this.previousTime)/1000);
        this.previousTime=now;
        const progress=Math.min(1,this.elapsed/this.duration);
        if(progress>=1){this.finishTransit();return;}
        if(this.scene.planets.ready||now-this.lastDraw>=32){
          this.drawTransit(progress);this.lastDraw=now;
        }
        this.sound.setProgress(progress,this.duration);
      }
      this.frame=requestAnimationFrame(this.animate);
    };
    this.frame=requestAnimationFrame(this.animate);
  }
  drawTransit(progress){
    const scene=this.scene,inbound=this.phase==="in";
    const align=this.alignPortion;
    if(!this.course||this.courseCamera!==scene.camera){
      scene.resize();scene.syncView();this.courseCamera=scene.camera;scene.workshopTurn=null;
      const berth=scene.berthPose(scene.restPoint(WORKSHOP_INDEX),1);
      this.course=hangarCourse(scene,scene.stationPose(),berth,inbound);
    }
    scene.workshopTurn=align?blendRotation(this.alignFrom,IDENTITY3,smootherstep(progress/align)):null;
    const cam=scene.camera,ship=this.course((progress-align)/(1-align));
    const move=this.elapsed<this.doorMoves[1].at?this.doorMoves[0]:this.doorMoves[1];
    const doorTime=this.elapsed-move.at;
    scene.workshopGate=mix(move.from,move.to,ease(doorTime/move.seconds));
    this.sound.setDoorMotion(move,doorTime);
    const [x,y,z]=ship.center;
    scene.workshopShip={...ship,size:SHIP_SCALE,light:scene.lightAt({x:cam.x+x,y:cam.y-y,z:cam.z-z})};
    scene.render();
  }
  finishTransit(skipped=false){
    if(this.phase!=="in"&&this.phase!=="out")return;
    cancelAnimationFrame(this.frame);this.course=null;this.scene.workshopShip=null;
    this.sound.finishDoor(skipped);
    if(this.phase==="in"){
      this.setPhase("edit");this.dialog.setAttribute("aria-labelledby","oficina-titulo");
      this.alignFrom=null;this.scene.workshopTurn=null;this.scene.workshopGate=0;this.scene.render();
      this.resetAngle();this.syncControls();this.sound.setView("quiz");
      this.preview();byId("oficina-titulo").focus({preventScroll:true});
    }else{
      this.dialog.close();this.setPhase(null);
      this.scene.workshopGate=null;this.scene.lastTime=0;this.scene.render();
      this.sound.setView("home");
      byId("orbitar").focus({preventScroll:true});
      this.announce(this.saved?"Nave personalizada. Você está na órbita da oficina.":"Você está na órbita da oficina.");
    }
  }
  async depart(save){
    if(this.phase!=="edit"||this.saving)return;
    const connection=globalThis.MathNexusConnection;
    if(save&&connection){
      const button=byId("oficina-salvar");
      this.saving=true;button.disabled=true;button.textContent="Salvando…";
      try{
        const result=await connection.request('/outfit',{...this.draft});
        connection.journey.outfit=result.outfit;
      }catch(error){
        byId("oficina-erro").textContent=error.message;this.syncControls();return;
      }finally{
        this.saving=false;button.disabled=false;button.textContent="Salvar e decolar";
      }
    }
    byId("oficina-erro").textContent="";
    this.stopCamera();
    this.saved=save;
    if(save){
      this.equipped={...this.draft};
      if(!connection)try{localStorage.setItem(OUTFIT_KEY,JSON.stringify({v:1,outfit:this.equipped}));}catch{this.storageIssue();}
      this.scene.planets.setShuttle(this.equipped);
    }
    this.renderer.setShuttle(this.equipped);
    this.setPhase("out");this.startTransit();
  }
  resetAngle(){this.yaw=-.46;this.pitch=.34;}
  enableRotation(){
    const zone=byId("oficina-giro");
    let grip=null,frame=0,move=null;
    const draw=now=>{
      frame=0;
      if(this.phase!=="edit")return;
      if(move){
        const t=limit((now-move.start)/240,0,1);
        this.yaw=mix(move.yaw,move.endYaw,ease(t));this.pitch=mix(move.pitch,move.endPitch,ease(t));
        if(t===1)move=null;
      }
      this.turning=Boolean(grip||move);this.preview();
      if(move)frame=requestAnimationFrame(draw);
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(draw);};
    this.stopCamera=()=>{
      cancelAnimationFrame(frame);frame=0;move=null;
      const id=grip?.id;grip=null;this.turning=false;
      if(id!==undefined&&zone.hasPointerCapture(id))zone.releasePointerCapture(id);
    };
    const turn=(yaw,pitch)=>{
      if(this.phase!=="edit")return;
      const endYaw=(move?.endYaw??this.yaw)+yaw,endPitch=limit((move?.endPitch??this.pitch)+pitch,.14,.83);
      if(this.scene.reduced.matches){this.yaw=endYaw;this.pitch=endPitch;this.preview();return;}
      move={start:performance.now(),yaw:this.yaw,pitch:this.pitch,endYaw,endPitch};schedule();
    };
    zone.addEventListener("pointerdown",e=>{
      if(this.phase!=="edit"||e.button!==0||!e.isPrimary)return;
      move=null;grip={id:e.pointerId,x:e.clientX,y:e.clientY};zone.setPointerCapture(e.pointerId);
    });
    zone.addEventListener("pointermove",e=>{
      if(grip?.id!==e.pointerId)return;
      const dx=e.clientX-grip.x,dy=e.clientY-grip.y;grip.x=e.clientX;grip.y=e.clientY;
      const gain=TAU/Math.max(540,this.bench.clientWidth*.88);
      this.yaw-=dx*gain;this.pitch=limit(this.pitch+dy*.0055,.14,.83);schedule();
    });
    const release=e=>{if(grip?.id===e.pointerId){grip=null;schedule();}};
    for(const name of ["pointerup","pointercancel","lostpointercapture"])zone.addEventListener(name,release);
    zone.addEventListener("keydown",e=>{
      const delta={ArrowLeft:[-.23,0],ArrowRight:[.23,0],ArrowUp:[0,.16],ArrowDown:[0,-.16]}[e.key];
      if(delta){e.preventDefault();turn(...delta);}
      else if(e.key==="Home"){e.preventDefault();this.stopCamera();this.resetAngle();this.preview();}
    });
  }
  preview(){
    if(this.phase!=="edit")return;
    const w=this.bench.clientWidth,h=this.bench.clientHeight;
    if(!w||!h)return;
    const density=window.devicePixelRatio||1,renderer=this.renderer;
    if(renderer.frameWidth!==w||renderer.frameHeight!==h||density!==this.density){
      renderer.resize(w,h,density);this.density=density;
    }
    const camera=workshopCamera(this.yaw,this.pitch,w,h),still=!this.turning;
    renderer.begin(w,h,camera.focal,-1);
    renderer.workshop(this.interior,camera);
    renderer.shuttle(camera.eye(BAY_SHIP.position),BAY_SHIP.size,camera.orientation,0,camera.light,still);
    const cache=still&&!renderer.ready?[w,h,this.yaw,this.pitch,renderer.shadowKey,renderer.textures[0].naturalWidth].join("/"):null;
    renderer.finish(still,cache);
  }
}
