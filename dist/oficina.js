"use strict";

const OUTFIT_KEY="math-nexus.espacial.nave.v1";

function equippedOutfit(){
  if(globalThis.MathNexusConnection)return shipOutfit(globalThis.MathNexusConnection.journey?.outfit);
  try{
    const saved=JSON.parse(localStorage.getItem(OUTFIT_KEY));
    return shipOutfit(saved?.v===1?saved.outfit:null);
  }catch{return shipOutfit();}
}

// From the orbital berth, curve around the rock, then follow the ramp into
// the bay. All points and clearances are in asteroid-local 3D coordinates.
function hangarCourse(scene,pose,park){
  const cam=scene.camera;
  const eye=[park.x-cam.x,cam.y-park.y,cam.z-park.z];
  const offset=eye.map((n,i)=>(n-pose.center[i])/pose.size);
  const start=[0,3,6].map(i=>vdot(offset,pose.rotation.slice(i,i+3)));
  const from=unit(start),to=unit(HANGAR_APPROACH),cosine=limit(vdot(from,to),-1,1);
  const across=cosine<-.99999||cosine>.99999?unit(vcross([0,1,0],to)):unit(from.map((v,i)=>v-to[i]*cosine));
  const arc=Math.acos(cosine),startRadius=Math.hypot(...start),endRadius=Math.hypot(...HANGAR_APPROACH);
  const points=[start];
  for(let i=1;i<36;i++){
    const t=i/36,angle=arc*(1-t)**2*(1+.6*t);
    const radius=mix(startRadius,endRadius,t)+.16*Math.sin(t*Math.PI)*Math.min(1,arc*2);
    points.push(to.map((n,k)=>radius*(n*Math.cos(angle)+across[k]*Math.sin(angle))));
  }
  points.push(HANGAR_APPROACH,HANGAR_RAMP,HANGAR_MOUTH,HANGAR_BERTH);
  const lengths=[0];
  for(let i=1;i<points.length;i++){
    lengths.push(lengths[i-1]+Math.hypot(...points[i].map((v,k)=>v-points[i-1][k])));
  }
  return fraction=>{
    const d=limit(fraction,0,1)*lengths[lengths.length-1];
    let i=1;
    while(i<lengths.length-1&&lengths[i]<d)i++;
    const t=(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1);
    return points[i-1].map((n,k)=>mix(n,points[i][k],t));
  };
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
    if(!hangarFacesViewer(pose)){
      // The alternate keyboard action also works after inspecting the far side.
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
    const inbound=this.phase==="in",travel=2.8,alignment=(inbound&&this.alignFrom) ? .65 : 0;
    this.duration=alignment+travel;
    const opening=travel*(inbound?.38:.12),closing=travel*(inbound?.12:.38);
    this.doorMoves=[
      {at:alignment,seconds:opening,from:inbound?HANGAR_IDLE_OPEN:0,to:1},
      {at:this.duration-closing,seconds:closing,from:1,to:inbound?0:HANGAR_IDLE_OPEN}
    ];
    this.elapsed=0;this.previousTime=null;
    this.sound.setView("hangar");this.sound.setProgress(0,this.duration);
    this.animate=now=>{
      if(document.hidden){this.previousTime=null;}
      else{
        if(this.previousTime!==null)this.elapsed+=Math.min(.25,(now-this.previousTime)/1000);
        this.previousTime=now;
        const progress=Math.min(1,this.elapsed/this.duration);
        if(progress>=1){this.finishTransit();return;}
        if(!this.course||now-this.lastDraw>=(this.scene.planets.ready?20:40)){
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
    const alignPortion=inbound&&this.alignFrom ? .65/this.duration : 0;
    scene.workshopTurn=alignPortion?blendRotation(this.alignFrom,IDENTITY3,ease(progress/alignPortion)):null;
    const fraction=inbound?limit((progress-alignPortion)/(1-alignPortion),0,1):1-progress;
    const t=ease((fraction-.035)/.88);
    if(!this.course){scene.resize();scene.syncView();}
    const pose=scene.stationPose(),berth=scene.berthPose(scene.restPoint(WORKSHOP_INDEX),1);
    const park=berth.pos,cam=scene.camera;
    let center=[park.x-cam.x,cam.y-park.y,cam.z-park.z],rotation=berth.rotation;
    if(t>0){
      if(!this.course)this.course=hangarCourse(scene,pose,park);
      center=stationEye(pose,this.course(t));
      const a=this.course(t-.012),b=this.course(t+.012);
      const forward=unit(apply3(pose.rotation,b.map((n,i)=>(n-a[i])*(inbound?1:-1))));
      const up=pose.rotation.slice(3,6);
      const wing=unit(vcross(forward,Math.abs(vdot(up,forward))>.98?pose.rotation.slice(0,3):up));
      rotation=blendRotation(berth.rotation,[...forward,...vcross(wing,forward),...wing],ease(t/.19));
    }
    const move=this.elapsed<this.doorMoves[1].at?this.doorMoves[0]:this.doorMoves[1];
    const doorTime=this.elapsed-move.at;
    scene.workshopGate=mix(move.from,move.to,ease(doorTime/move.seconds));
    this.sound.setDoorMotion(move,doorTime);
    const world={x:cam.x+center[0],y:cam.y-center[1],z:cam.z-center[2]};
    const thrust=mix(berth.thrust,.16,ease(t/.19))+.35*Math.sin(t*Math.PI);
    scene.workshopShip={center,size:SHIP_SCALE,rotation,thrust,light:scene.lightAt(world)};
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
      (this.door.hidden?byId("desafio"):this.door).focus({preventScroll:true});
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
