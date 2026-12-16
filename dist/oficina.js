"use strict";

const OUTFIT_KEY="math-nexus.espacial.nave.v1";
const CREDIT_ICON='<svg class="bay-coin" viewBox="0 0 24 24" aria-hidden="true"><use href="#credits-icon"></use></svg>';
const orderTotal=items=>Object.values(items).reduce((sum,price)=>sum+price,0);
const creditLabel=n=>n+(n===1?" crédito":" créditos");

function equippedOutfit(){
  if(globalThis.MathNexusConnection){
    const journey=globalThis.MathNexusConnection.journey;
    const outfit=shipOutfit(journey?.outfit);
    if(!journey?.workshop?.ovniUnlocked)delete outfit.model;
    return outfit;
  }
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
    this.makeControls();this.setupFleet();this.enableRotation();
    this.accessoryEditor=new OvniAccessoryEditor(this);
    this.door.addEventListener("click",()=>this.enter());
    byId("oficina-salvar").addEventListener("click",()=>this.depart(true));
    this.checkout=byId("oficina-compra");
    this.checkout.addEventListener("cancel",event=>{if(this.saving)event.preventDefault();});
    byId("compra-voltar").onclick=()=>this.checkout.close();
    byId("compra-retirar").onclick=()=>this.removeOrder();
    const skip=byId("oficina-pular"),nav=byId("nav");
    skip.addEventListener("click",()=>this.finishTransit(true));
    this.dialog.addEventListener("cancel",event=>{
      event.preventDefault();
      if(this.phase==="edit")this.depart(false);else this.finishTransit(true);
    });
    this.layoutObserver=new ResizeObserver(()=>{
      if(this.phase==="edit"){this.clearDecalHover();this.preview();return;}
      if(this.phase!=="in"&&this.phase!=="out")return;
      // The header is inert under showModal(). Keep the live button inside the dialog.
      const {left,top,width,height}=nav.getBoundingClientRect();
      Object.assign(skip.style,{left:left+"px",top:top+"px",width:width+"px",height:height+"px"});
    });
    this.layoutObserver.observe(this.bench);
    this.layoutObserver.observe(byId("category-options"));
    this.layoutObserver.observe(byId("transito-palco"));
    this.layoutObserver.observe(nav);
    window.addEventListener("blur",()=>{if(this.clearDecalHover())this.preview();});
    window.addEventListener("resize",()=>{this.course=null;});
    document.addEventListener("visibilitychange",()=>{this.previousTime=null;});
    window.addEventListener("storage",event=>{
      if(event.key!==OUTFIT_KEY&&event.key!==null)return;
      this.equipped=equippedOutfit();scene.planets.setShuttle(this.equipped);
    });
  }
  setupFleet(){
    byId("nave-classica").onclick=()=>this.selectModel("classic");
    byId("nave-ovni").onclick=()=>this.selectModel("ovni");
    byId("ovni-voltar").onclick=()=>this.closeOvniPreview();
    this.classicTabs=this.tabs.filter(t=>!Object.hasOwn(OVNI_OPTIONS,t.part));
    this.discTabs=[this.classicTabs[0],...this.tabs.filter(t=>Object.hasOwn(OVNI_OPTIONS,t.part)),this.classicTabs[1]];
    this.tabs=this.classicTabs;
  }
  selectModel(model){
    if(this.saving||this.phase!=="edit"||this.previewVisit)return;
    if(model==="ovni"&&!this.ovniAllowed){
      const connection=globalThis.MathNexusConnection;
      if(connection?.session?.student?.role==="student")return this.openOvniPreview(connection);
      const tip=this.bench.querySelector(".bay-tip");
      tip.setAttribute("role","status");tip.dataset.locked="true";
      tip.textContent="Conclua o primeiro sistema solar para liberar o OVNI.";
      return;
    }
    byId("oficina-erro").textContent="";
    if(model===(this.draft.model||"classic")){this.choose(this.panel.dataset.category);return}
    this.stopCamera();this.remember();
    if(model==="ovni")this.draft.model=model;else delete this.draft.model;
    this.paintTarget="all";this.resetAngle();this.renderer.setShuttle(this.draft);this.choose("paint");
  }
  // A locked OVNI only changes the display renderer. The draft, undo history,
  // purchases and the ship in the solar system all stay with the classic ship.
  async openOvniPreview(connection){
    this.stopCamera();
    if(this.fitFrame){cancelAnimationFrame(this.fitFrame);this.fitFrame=0;this.refreshFit();}
    const visit=this.previewVisit={};
    const title=byId("ovni-previa-titulo");
    byId("oficina-erro").textContent="";
    byId("oficina-editor").inert=true;
    byId("oficina-salvar").disabled=true;
    this.dialog.dataset.ovniPeek="loading";
    this.dialog.setAttribute("aria-labelledby",title.id);
    title.textContent="Abrindo a prévia…";
    byId("ovni-voltar").focus({preventScroll:true});
    const lock=()=>{
      if(this.previewVisit!==visit)return;
      this.dialog.dataset.ovniPeek="locked";
      title.textContent="OVNI bloqueado";
    };
    try{
      const first=await connection.firstOvniVisit("preview");
      if(this.previewVisit!==visit)return;
      this.renderer.setShuttle({model:"ovni"});
      if(first){
        title.textContent="Prévia do OVNI · 5 segundos";
        this.dialog.dataset.ovniPeek="visible";
      }else lock();
      this.preview();
      if(first)visit.timer=setTimeout(lock,5000);
    }catch(error){
      if(this.previewVisit!==visit)return;
      this.closeOvniPreview();
      byId("oficina-erro").textContent=error.message;
    }
  }
  closeOvniPreview(){
    if(!this.previewVisit)return;
    clearTimeout(this.previewVisit.timer);
    this.previewVisit=null;
    delete this.dialog.dataset.ovniPeek;
    this.dialog.setAttribute("aria-labelledby","oficina-titulo");
    byId("oficina-editor").inert=false;
    byId("oficina-salvar").disabled=false;
    this.renderer.setShuttle(this.draft);
    this.syncFleet();this.preview();
    byId("nave-classica").focus({preventScroll:true});
  }
  drawOvniPreview(w,h){
    if(this.dialog.dataset.ovniPeek==="loading")return;
    const camera=workshopCamera(-.46,.39,w,h),renderer=this.renderer;
    const eye=camera.eye,[cx,cy,cz]=eye(BAY_SHIP.position);
    camera.focal=Math.min(w*1.23,h*1.19);
    // Reframe the entire hangar so the projected disc stays under the lock.
    const offset=-.13*BAY_SHIP.size-cz*h*.05/camera.focal;
    camera.eye=point=>{
      const [x,y,z]=eye(point);
      return [x-cx,y-cy+offset,z];
    };
    renderer.ovniPaused=true;
    renderer.begin(w,h,camera.focal,-1);
    renderer.workshop(this.interior,camera);
    renderer.shuttle(camera.eye(BAY_SHIP.position).map(n=>n*.52),BAY_SHIP.size*.52,camera.orientation,0,camera.light,true);
    renderer.finish(true);
  }
  syncFleet(){
    const disc=this.draft.model==="ovni";
    const locked=!this.ovniAllowed;
    if(!this.dialog.classList.contains("bay-clean"))byId("bay-view").textContent=disc?"Testar voo":"Ver nave";
    this.dialog.classList.toggle("has-ovni",disc);
    byId("nave-classica").setAttribute("aria-pressed",String(!disc));
    const button=byId("nave-ovni");
    const connection=globalThis.MathNexusConnection;
    const canPreview=locked&&connection?.session?.student?.role==="student";
    button.setAttribute("aria-pressed",String(disc));button.setAttribute("aria-disabled",String(locked&&!canPreview));
    button.title=!locked?"Escolher o OVNI":canPreview&&!connection.journey.ovniVisits?.preview?
      "Ver prévia do OVNI por 5 segundos":"Conclua o primeiro sistema solar para liberar o OVNI";
    byId("ovni-cadeado").toggleAttribute("hidden",!locked);
    this.animateDisc();
  }
  animateDisc(){
    const active=this.phase==="edit"&&this.draft?.model==="ovni"&&this.dialog.classList.contains("bay-clean")&&!this.scene.reduced.matches;
    if(!active){cancelAnimationFrame(this.discFrame);this.discFrame=0;return}
    if(this.discFrame)return;
    const loop=now=>{
      this.discFrame=0;
      if(this.phase!=="edit"||this.draft.model!=="ovni"||!this.dialog.classList.contains("bay-clean")||this.scene.reduced.matches)return;
      if(!this.turning&&now-(this.discLast||0)>=(this.renderer.ready?30:64)){
        this.discLast=now;this.preview();
      }
      this.discFrame=requestAnimationFrame(loop);
    };
    this.discFrame=requestAnimationFrame(loop);
  }
  // Each model keeps its own geometry, palette and stickers. The color picker,
  // decal editor, purchase confirmation and undo stack belong to the whole bay.
  useModelTabs(){
    const disc=this.draft.model==="ovni",tabs=disc?this.discTabs:this.classicTabs;
    if(!tabs||tabs===this.tabs)return;
    for(const tab of this.tabs){
      tab.slide.setAttribute("aria-hidden","true");
      tab.field.hidden=true;
    }
    this.currentTab=null;this.tabs=tabs;
    this.paintTarget="all";this.activeColor=null;this.decals.selected=-1;
    this.wingTools.hidden=true;
    this.panel.dataset.category="paint";
    this.showCategory("paint");
  }
  offer(part,item,host,input,label=input){
    const badge=document.createElement("small");
    badge.className="part-price";host.append(badge);
    this.offers.push({part,item,badge,input,label});
  }
  setupDiscTab(tab,choices){
    const {part,field}=tab;
    if(part==="drive"||part==="accessory"){
      const drives=part==="drive";
      const groups=drives?{1:"Individuais",2:"Duplos",3:"Triplos"}:{turbines:"Turbinas",crystals:"Cristais",sensors:"Sensores"};
      const nav=document.createElement("nav");
      nav.className="drive-tabs";nav.setAttribute("aria-label",drives?"Quantidade de propulsores":"Tipo de acessório");
      field.prepend(nav);
      tab.family=id=>drives?String(DRIVES[id].ports.length):accessoryFamily(id)||tab.group||"turbines";
      tab.filter=group=>{
        tab.group=group;
        for(const b of nav.children)b.setAttribute("aria-pressed",String(group===b.dataset.group));
        for(const label of choices.children){
          const id=label.dataset.accessory||label.firstElementChild.value;
          label.hidden=tab.family(id)!==group;
        }
        byId("category-options").scrollTop=0;
        const selected=choices.querySelector("label:not([hidden]) input:checked")?.parentElement;
        choices.scrollLeft=selected?Math.max(0,selected.offsetLeft-choices.clientWidth/2+selected.clientWidth/2):0;
        this.discThumbnails(tab);
      };
      for(const [key,title] of Object.entries(groups)){
        const b=document.createElement("button");
        b.type="button";b.dataset.group=key;b.textContent=title;
        b.onclick=()=>tab.filter(key);nav.append(b);
      }
    }
    if(part==="lights"){
      const row=this.lamps=document.createElement("section");
      row.className="lamp-colors paint-bar";row.setAttribute("aria-label","Cor das luzes");
      field.prepend(row);
      for(const {name,color} of OVNI_GLOWS){
        const button=document.createElement("button");
        button.type="button";button.title=name;button.setAttribute("aria-label",name);
        button.style.setProperty("--lamp",color);button.dataset.hex=color;
        button.onclick=()=>this.changeDisc("glowColor",color);
        row.append(button);
      }
      const picker=this.lampPicker=document.createElement("input");
      picker.type="color";picker.setAttribute("aria-label","Outra cor de luz");
      picker.onchange=()=>this.changeDisc("glowColor",picker.value);row.append(picker);
    }
    if(part==="accessory"){
      const hint=document.createElement("p");hint.className="accessory-hint";hint.setAttribute("aria-live","polite");
      field.append(hint);
      for(const item of OVNI_OPTIONS.accessory){
        if(!item.family)continue;
        const add=document.createElement("button"),canvas=document.createElement("canvas");
        add.type="button";add.dataset.accessory=item.id;add.className="accessory-add";
        add.setAttribute("aria-label","Adicionar "+item.name);
        canvas.setAttribute("aria-hidden","true");
        add.append(canvas,document.createTextNode(item.name));
        this.offer(part,item,add,add);choices.append(add);
      }
      return;
    }
    for(const item of OVNI_OPTIONS[part]){
      const label=document.createElement("label"),input=document.createElement("input"),option=document.createElement("span");
      input.type="radio";input.name="oficina-"+part;input.value=item.id;
      input.setAttribute("aria-label",item.name);label.title=item.name;
      input.onchange=()=>{if(input.checked)this.changeDisc(part,item.id)};
      const canvas=document.createElement("canvas");canvas.setAttribute("aria-hidden","true");
      option.append(canvas,document.createTextNode(item.name));
      this.offer(part,item,option,input,label);
      label.append(input,option);choices.append(label);
    }
  }
  discThumbnails(tab){
    // Build only visible options, one per frame. Keep the finished canvases for
    // the next visit, not the meshes or an extra WebGL context for each card.
    cancelAnimationFrame(this.catalogFrame);
    const queue=[...tab.field.querySelectorAll(":is(label,button):not([hidden]) canvas:not([data-ready])")];
    const draw=()=>{
      if(this.phase!=="edit"||tab!==this.currentTab||!queue.length)return;
      const canvas=queue.shift(),part=tab.part,id=canvas.parentNode.dataset.accessory||canvas.parentNode.previousElementSibling.value;
      const accessory=part==="accessory";
      const model=ovniGeometry(false,accessory?"eclipse":"azul",accessory?{accessories:{slot1:{type:id}}}:{[part]:id});
      const [pitch,yaw,shift,zoom]={
        disc:[.64,-.38,-.07,22],canopy:id==="beacon"?[.21,-.64,-.59,42]:[.21,-.64,-.49,47],lights:[.02,0,.055,62],
        pattern:[1.13,-.32,0,17],accessory:[.36,-.42,0,20],drive:[-1.18,-.28,.15,34]
      }[part];
      const orientation=mul3(rotX(pitch),rotY(yaw));
      let meshes=[model.hull,model.belt];
      if(part==="drive"||part==="canopy"){
        const {vertices,indices}=model.hull;
        const j=model.zones.findIndex(z=>z.part===(part==="drive"?"engine":"cockpit"));
        meshes=[{vertices,indices:indices.subarray(model.zones[j].start,model.zones[j+1]?.start)}];
      }
      const solid=meshes.map(mesh=>({mesh,orientation,kind:MATERIAL.ship,light:[-.38,.62,.68],
        center:[0,shift,-6],size:1,alpha:1,thrust:0}));
      if(accessory){
        // A single full-size module is recognizable even on the phone palette.
        const mount=model.mounts.slot1;
        const {vertices,indices}=model.hull;
        const first=model.zones.findIndex(z=>z.mount===mount.id);
        const mesh={vertices,indices:indices.subarray(model.zones[first].start,model.zones[first+1].start)};
        const focus=apply3(orientation,mount.grip);
        const cmd={...solid[0],center:[-focus[0],-focus[1],-6-focus[2]],mesh};
        solid.splice(0,solid.length,cmd,...ovniMovingParts(mount,cmd,0,0));
        new OrbitRaster(canvas,[]).render(112,68,6*105,solid,[],0,true);
      }else new OrbitRaster(canvas,[]).render(68,40,6*zoom,solid,[],0,true);
      canvas.dataset.ready="true";
      if(queue.length)this.catalogFrame=requestAnimationFrame(draw);
    };
    this.catalogFrame=requestAnimationFrame(draw);
  }
  changeDisc(key,value){
    if(this.phase!=="edit"||this.saving||this.draft.model!=="ovni")return;
    if(key==="accessory")return this.accessoryEditor.add(value);
    const reset=key==="glowColor"&&value===OVNI_GLOWS[0].color;
    if(this.draft.ovniKit?.[key]===(reset?undefined:value))return;
    this.remember();this.draft.ovniKit={...this.draft.ovniKit};
    if(reset)delete this.draft.ovniKit[key];else this.draft.ovniKit[key]=value;
    this.refreshFit();
  }
  paintDisc(target,hex){
    if(target==="accessoryColor"&&this.paintMount){
      const kit=this.draft.ovniKit,parts=ovniAccessories(kit),item=parts[this.paintMount];
      if(!item||item.color===hex){this.syncControls();return;}
      this.remember();
      const {accessory,...next}=kit;
      next.accessories={...parts,[this.paintMount]:{...item,color:hex}};
      this.draft.ovniKit=next;this.refreshFit();return;
    }
    if(target!=="all"){
      if(this.draft.ovniKit?.[target]===hex)this.syncControls();
      else this.changeDisc(target,hex);
      return;
    }
    const preset=SHIP_OPTIONS.paint.find(p=>p.color.toLowerCase()===hex.toLowerCase());
    const kit={...this.draft.ovniKit};
    if(kit.accessories)kit.accessories=Object.fromEntries(Object.entries(kit.accessories).map(([id,{type}])=>[id,{type}]));
    for(const key of Object.keys(OVNI_TINTS)){
      if(key==="glowColor")continue;
      if(preset)delete kit[key];else kit[key]=hex;
    }
    if((this.draft.ovniPaint||"solar")===(preset?.id||"solar")&&JSON.stringify(kit)===JSON.stringify(this.draft.ovniKit||{})){
      this.syncControls();return;
    }
    this.remember();
    this.draft.ovniPaint=preset?.id||"solar";
    this.draft.ovniKit=kit;this.refreshFit();
  }
  syncDisc(){
    const kit=this.draft.ovniKit||{};
    const paint=SHIP_OPTIONS.paint.find(p=>p.id===(this.draft.ovniPaint||"solar"));
    const custom=Object.keys(OVNI_TINTS).some(k=>k!=="glowColor"&&kit[k])||Object.values(kit.accessories||{}).some(p=>p.color);
    const hex=this.activeColor||(custom?kit.bodyColor:paint.color);
    this.colorPicker.value=hex||paint.color;
    for(const input of this.panel.querySelectorAll('input[name="oficina-paint"]')){
      input.checked=SHIP_OPTIONS.paint.some(p=>p.id===input.value&&p.color===hex);
    }
    const glow=kit.glowColor||OVNI_GLOWS[0].color;
    this.lampPicker.value=glow;
    for(const button of this.lamps.querySelectorAll("button"))button.setAttribute("aria-pressed",String(button.dataset.hex===glow));
    for(const tab of this.tabs){
      const {part,value,field}=tab;
      if(part==="decals")continue;
      if(part==="paint"){value.textContent=custom?"Personalizada":paint.name;continue;}
      if(part==="accessory"){
        const pieces=ovniAccessories(kit),total=Object.keys(pieces).length;
        const type=pieces[this.accessoryEditor?.id]?.type;
        value.textContent=total?total+" de "+OVNI_MOUNTS.length+" peças":"Sem acessórios";
        if(tab===this.currentTab&&tab.selection==null){
          tab.selection=true;tab.filter(tab.family(type));
        }
        continue;
      }
      const options=OVNI_OPTIONS[part],item=options.find(item=>item.id===kit[part])||options[0];
      value.textContent=item.name;
      for(const input of field.querySelectorAll("input[type=radio]"))input.checked=input.value===item.id;
      if(tab.filter&&tab===this.currentTab&&tab.selection!==item.id){
        tab.selection=item.id;tab.filter(tab.family(item.id));
      }
    }
  }
  makeControls(){
    const panel=this.panel=byId("oficina-opcoes"),menu=panel.querySelector(".oficina-categorias");
    this.axes={wings:["wingX","wingY","span","wingSweep","wingBank","wingRoll","wingFlip","wingCurve","wingWidth"],engine:["motorX","motorY","powerSize"],fin:["finX","finY","finSize"],cockpit:["glassX","glassY","glassSize"],nose:[null,null,"noseSize"]};
    const categories={
      paint:["Pintura","M12 3a9 9 0 1 0 0 18c4 0-1-6 4-6h2c6 0 3-12-6-12Z M7 11h1m2-4h1m4 1h1"],
      decals:["Adesivos","M14 21H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v7l-7 7Zm0 0v-4a3 3 0 0 1 3-3h4M7 10h1m5 0h1m-6 4q1.5 1.5 3 0"],
      wings:["Asas","M12 4 2 18l8-3 2-7 2 7 8 3Z M12 13v7"],
      engine:["Propulsores","M2 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M6 12h2m8 0h2"],
      cockpit:["Cabine","M3 16C3 1 21 1 21 16Z M2 19h20 M7 12q1-3 4-3"],
      nose:["Ponta","M3 6q11-1 19 6-8 7-19 6Z M8 6v12"],
      fin:["Cauda","M3 19h18l-7-4L8 4H4l2 11Z M6 15h8"]
    };
    const reel=menu.querySelector(".category-window");
    const options=byId("category-options");
    this.tabs=[];this.offers=[];
    const discCategories={
      disc:["Disco","M2 13Q12 4 22 13Q12 22 2 13ZM7 10a5 5 0 0 1 10 0M6 18q6 3 12 0M7 13h.2m4.8 0h.2m4.8 0h.2"],
      canopy:categories.cockpit,
      lights:["Luzes","M4 7Q12 10 20 7l2 8Q12 19 2 15ZM6 12h.2m5.8 1h.2m5.8-1h.2M12 2v2m-6-1 1 2m11-2-1 2"],
      pattern:["Grafismo","M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4Z M19 3v4m-2-2h4"],
      accessory:["Acessórios","M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v3"],drive:categories.engine
    };
    for(const [part,[name,path]] of Object.entries({...categories,...discCategories})){
      const slide=document.createElement("div");
      slide.className="category-slide";slide.setAttribute("aria-hidden","true");
      slide.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg><div>'+name+'<small></small></div>';
      reel.append(slide);
      const field=document.createElement("fieldset");
      field.hidden=true;field.dataset.part=part;field.setAttribute("aria-label",name);
      const choices=document.createElement("div");field.append(choices);options.append(field);
      const tab={part,slide,field,value:slide.querySelector("small")};
      this.tabs.push(tab);
      if(Object.hasOwn(discCategories,part)){
        this.setupDiscTab(tab,choices);continue;
      }
      if(part==="decals"){
        this.decals=new DecalEditor(this,field,choices);
        continue;
      }
      if(part==="wings"){
        const tabs=document.createElement("nav");
        tabs.className="drive-tabs";tabs.setAttribute("aria-label","Família de asas");
        field.prepend(tabs);
        this.showWings=family=>{
          for(const b of tabs.children)b.setAttribute("aria-pressed",String(b.dataset.family===family));
          for(const label of choices.children)label.hidden=wingFamily(label.firstElementChild.value)!==family;
          options.scrollTop=0;
        };
        for(const [family,title] of Object.entries({flecha:"Flecha",arco:"Arco",outras:"Outras"})){
          const b=document.createElement("button");
          b.type="button";b.dataset.family=family;b.textContent=title;
          b.onclick=()=>this.showWings(family);tabs.append(b);
        }
      }
      if(part==="engine"||part==="fin"){
        const tails=part==="fin";
        const tabs=document.createElement("nav");
        tabs.className="drive-tabs";tabs.setAttribute("aria-label",tails?"Tipo de cauda":"Quantidade de propulsores");
        field.prepend(tabs);
        const showGroup=count=>{
          for(const button of tabs.children)button.setAttribute("aria-pressed",String(+button.dataset.count===count));
          for(const label of choices.children){
            const id=label.firstElementChild.value;
            label.hidden=(tails?tailCount(id):DRIVES[id].ports.length)!==count;
          }
          options.scrollTop=0;
        };
        if(tails)this.showTails=showGroup;else this.showDrives=showGroup;
        (tails?["Simples","Duplas","Triplas"]:["Individuais","Duplos","Triplos"]).forEach((name,i)=>{
          const button=document.createElement("button");
          button.type="button";button.textContent=name;button.dataset.count=i+1;
          button.onclick=()=>showGroup(i+1);tabs.append(button);
        });
      }
      if(part==="paint"){
        const bar=document.createElement("section");
        bar.className="paint-bar";
        bar.setAttribute("aria-label","Ferramentas de pintura");
        bar.innerHTML=`
          <button type="button" data-tool="bucket" title="Pintar a nave inteira" aria-label="Balde">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 12 8-8 9 9-8 8a2 2 0 0 1-3 0l-6-6a2 2 0 0 1 0-3Z M3 13h17 M5 2l7 7"/><path fill="currentColor" stroke="none" d="M20 15c-.6 1.1-2.4 3.3-2.4 4.6a2.4 2.4 0 0 0 4.8 0C22.4 18.3 20.6 16.1 20 15Z"/></svg>
            <span>Balde</span>
          </button>
          <button type="button" data-tool="brush" title="Escolher uma peça na nave" aria-label="Pincel">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 13 18.7 2.9a1.8 1.8 0 0 1 2.5 2.5L13 16l-4-3Z M9 13c-5 0-2.5 6-7 7 6 3 11 .4 11-4 M12 10l3.5 3"/></svg>
            <span>Pincel</span>
          </button>
          <label><input type="color" aria-label="Outra cor"></label>`;
        this.paintTools=bar.querySelectorAll("button");
        for(const button of this.paintTools)button.onclick=()=>this.choosePaintTool(button.dataset.tool);
        this.colorPicker=bar.querySelector("input");
        this.colorPicker.onchange=()=>this.applyColor(this.colorPicker.value);
        this.paintHint=document.createElement("output");
        this.paintHint.className="paint-hint";
        field.prepend(bar,this.paintHint);
      }
      for(const item of SHIP_OPTIONS[part]){
        const label=document.createElement("label"),input=document.createElement("input"),option=document.createElement("span");
        input.type="radio";input.name="oficina-"+part;input.value=item.id;input.setAttribute("aria-label",item.name);
        label.title=item.name;
        if(part==="paint")option.style.setProperty("--tone",item.color);
        else{
          option.append(this.miniature(item,part));
          option.append(document.createTextNode(item.name));
          this.offer(part,item,option,input,label);
        }
        if(part==="paint")input.onclick=()=>this.applyColor(item.color);
        else input.onchange=()=>{
          if(this.phase!=="edit"||this.saving||!input.checked)return;
          this.remember();this.draft[part]=item.id;this.refreshFit();
        };
        label.append(input,option);choices.append(label);
      }
    }
    const tools=this.wingTools=document.createElement("div");
    tools.className="wing-tools";tools.hidden=true;
    tools.innerHTML='<button type="button" data-axis="wingFlip">⇄ Inverter</button><button type="button" data-axis="wingSweep">↔ Direção</button><button type="button" data-axis="wingBank">↕ Inclinar</button><button type="button" data-axis="wingRoll">⟳ Girar</button><button type="button" data-axis="wingWidth" data-shape>↔ Largura</button><button type="button" data-axis="wingCurve" data-shape>↕ Curvar</button><button type="button" data-axis="reset" title="Restaurar orientação" aria-label="Restaurar orientação">↺</button>';
    this.dialog.querySelector(".oficina-painel").append(tools);
    for(const button of tools.children){
      const key=button.dataset.axis;
      if(key==="wingFlip"||key==="reset"){
        button.onclick=()=>{
          if(this.saving)return;
          this.remember();
          if(key==="reset")Object.assign(this.draft,{wingFlip:0,wingSweep:0,wingBank:0,wingRoll:0,wingWidth:0,wingCurve:0});
          else this.draft.wingFlip=1-this.draft.wingFlip;
          this.refreshFit();
        };
        continue;
      }
      let start=null;
      const update=value=>{
        const n=Math.round(value);
        this.draft[key]=key==="wingRoll"?((n+100)%200+200)%200-100:limit(n,-100,100);
        this.queueFit();
      };
      button.title=(key==="wingBank"||key==="wingCurve")?"Arraste para cima ou para baixo":"Arraste para a esquerda ou para a direita";
      button.onpointerdown=e=>{
        if(this.saving||e.button!==0||!e.isPrimary)return;
        this.stopCamera();button.setPointerCapture(e.pointerId);
        start={x:e.clientX,y:e.clientY,id:e.pointerId,value:this.draft[key]};
      };
      button.onpointermove=e=>{
        if(!start||start.id!==e.pointerId||this.saving)return;
        const dx=e.clientX-start.x,dy=start.y-e.clientY;
        const change=(key==="wingBank"||key==="wingCurve")?dy:dx;
        if(!start.moved&&Math.abs(change)<3)return;
        if(!start.moved){start.moved=true;this.remember()}
        update(start.value+change*.85);
      };
      button.onpointerup=()=>{
        if(start&&!start.moved&&!this.saving){this.remember();update(start.value>=100?0:start.value+20)}
        start=null;
      };
      button.onlostpointercapture=()=>{start=null};
      button.onkeydown=e=>{
        if(this.saving||!["ArrowLeft","ArrowDown","ArrowUp","ArrowRight","Enter"," "].includes(e.key))return;
        e.preventDefault();this.remember();update(this.draft[key]+(["ArrowLeft","ArrowDown"].includes(e.key)?-5:5));
      };
    }
    this.setupCarousel(menu,reel);
    this.bench.insertAdjacentHTML("beforeend",'<div class="bay-tip">Arraste a nave para girar a câmera</div>');
    byId("leave-bay").onclick=()=>this.depart(false);
    byId("bay-view").onclick=()=>{
      this.clearDecalHover();
      const clean=this.dialog.classList.toggle("bay-clean");
      this.testStart=performance.now();
      this.animateDisc();
      byId("bay-view").textContent=clean?"Editar nave":this.draft.model==="ovni"?"Testar voo":"Ver nave";
      this.preview();
    };
    byId("undo-bay").onclick=()=>{
      if(!this.history.length||this.saving)return;
      if(this.paintTarget!=="all")this.paintTarget=null;
      this.clearDecalHover();
      const index=this.decals.selected,previous=this.decals.list,model=this.draft.model;
      this.draft=this.history.pop();
      if(model!==this.draft.model){this.stopCamera();this.resetAngle();this.useModelTabs();this.choose("paint");}
      if(index>=0&&model===this.draft.model&&previous.length===this.decals.list.length&&previous[index]?.id===this.decals.list[index]?.id){
        this.decals.select(index);
      }else this.decals.selected=-1;
      this.refreshFit();
    };
    byId("oficina-salvar").insertAdjacentHTML("afterend",'<details class="part-credit"><summary>Créditos 3D</summary><div><a href="https://sketchfab.com/3d-models/spore-spaceship-creator-parts-998ce6899c954de1814dfc0ed73b412d" target="_blank" rel="noopener">Spore Spaceship Creator parts</a> · <a href="https://sketchfab.com/OgYrEchNaA_PoPkA" target="_blank" rel="noopener">OgYrEchNaA_PoPkA</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Modelos separados, compactados e adaptados para o Zenith.</div></details>');
    this.setupScale();
    this.pins=[];
    for(const [part,side,name] of [["wings",1,"Asa direita"],["wings",-1,"Asa esquerda"],["engine",1,"Propulsores"],["fin",1,"Cauda"],["cockpit",1,"Cabine"],["nose",1,"Ponta"],["body",1,"Corpo"]]){
      const pin=document.createElement("button");
      pin.className="bay-pin";pin.type="button";pin.title=name;
      pin.setAttribute("aria-label","Ajustar "+name.toLowerCase());
      this.bench.append(pin);this.pins.push({pin,part,side});
      pin.onclick=()=>this.isBrushing()?this.choosePaintPart(part):this.choose(part);
      if(!this.axes[part])continue;
      const sizeKey=this.axes[part][2];

      pin.onkeydown=e=>{
        const [x,y]=this.axes[part],delta={ArrowLeft:[x,-5],ArrowRight:[x,5],ArrowUp:[y,5],ArrowDown:[y,-5],"+":[sizeKey,5],"-":[sizeKey,-5]}[e.key];
        if(!delta?.[0]||this.saving||this.isBrushing())return;
        e.preventDefault();this.choose(part);this.remember();
        this.draft[delta[0]]=limit(this.draft[delta[0]]+delta[1],-100,100);this.queueFit();
      };
      let drag;
      pin.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0||this.saving||this.isBrushing())return;
        this.stopCamera();this.choose(part);
        pin.setPointerCapture(e.pointerId);
        drag={began:e.timeStamp,id:e.pointerId,x:e.clientX,y:e.clientY,base:{...this.draft},moved:false};
      };
      pin.onpointermove=e=>{
        if(!drag||drag.id!==e.pointerId||this.saving)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(!drag.moved&&Math.hypot(dx,dy)<3)return;
        if(!drag.moved){
          this.remember();drag.moved=true;
          drag.resize=e.pointerType==="touch"&&e.timeStamp-drag.began>350;
        }
        const [a,b]=this.axes[part],base=drag.base;
        if(sizeKey&&(!a||e.shiftKey||drag.resize)){
          this.draft[sizeKey]=limit(Math.round(base[sizeKey]-dy*1.7),-100,100);this.queueFit();return;
        }
        const project=(x,y)=>this.projectGrip(part,side,{...base,[a]:x,[b]:y});
        const o=project(base[a],base[b]),u=project(base[a]+1,base[b]),v=project(base[a],base[b]+1);
        const ax=u.x-o.x,ay=u.y-o.y,bx=v.x-o.x,by=v.y-o.y;
        const det=ax*by-ay*bx;
        const horizontal=Math.abs(det)>.003?(dx*by-dy*bx)/det:dx*1.4;
        const vertical=Math.abs(det)>.003?(dy*ax-dx*ay)/det:-dy*1.4;
        this.draft[a]=limit(Math.round(base[a]+horizontal),-100,100);
        this.draft[b]=limit(Math.round(base[b]+vertical),-100,100);
        this.queueFit();
      };
      pin.onlostpointercapture=()=>{drag=null};
    }
  }
  setupScale(){
    const activeKey=()=>this.axes[this.panel.dataset.category]?.[2];
    let lastWheel=0,previousKey;
    const change=(key,n)=>{
      if(!key||this.saving||this.phase!=="edit")return;
      this.draft[key]=limit(Math.round(n),-100,100);
      this.queueFit();
    };
    this.bench.addEventListener("wheel",e=>{
      const key=activeKey();
      if(!key||this.dialog.classList.contains("bay-clean")||this.saving||e.ctrlKey||!e.deltaY)return;
      e.preventDefault();
      const now=performance.now();
      if(previousKey!==key||now-lastWheel>300)this.remember();
      previousKey=key;lastWheel=now;
      change(key,this.draft[key]-Math.sign(e.deltaY)*Math.min(12,Math.max(2,Math.abs(e.deltaY)*.12)));
    },{passive:false});
  }
  // Select the closest visible triangle, including the fuselage as an occluder.
  pickPart(event){return this.pickSurface(event)?.part||null;}
  pickSurface(event,bare=false){
    const model=this.renderer.ship,rect=this.bench.getBoundingClientRect();
    const x=event.clientX-rect.left-rect.width/2,y=rect.top+rect.height/2-event.clientY;
    // The belt rotates independently in flight. In edit mode it shares the
    // hull's transform and occludes it for both the brush and the decal tool.
    const cam=this.camera;
    // Pointer hover can run every frame. Reuse the projected vertices until
    // either the mesh or its view changes, including resizing and clean view.
    const cache=bare?"baseProjection":"projection";
    const inserts=!bare&&model.movingParts?.length&&this.panel?.dataset.category!=="decals";
    const view=[cam.focal,...cam.orientation,...cam.eye(BAY_SHIP.position),bare?null:this.renderer.mountPoseKey,inserts].join("/");
    if(this[cache]?.hull!==model.hull||this[cache].view!==view){
      const layers=[];
      const project=(mesh,pose,zone)=>{
        const v=mesh.vertices,points=[];
        for(let j=0;j<v.length;j+=VERTEX_SIZE){
          const p=pose?apply3(pose.orientation,v.subarray(j,j+3)):null;
          const [a,b,c]=cam.eye(BAY_SHIP.position.map((n,k)=>n+BAY_SHIP.size*
            (pose?pose.center[k]+p[k]*pose.size:v[j+k])));
          points.push([-a*cam.focal/c,-b*cam.focal/c,-1/c]);
        }
        layers.push({mesh,points,zone});
      };
      project(model.hull);
      if(model.belt)project(model.belt);
      // The antenna tips, lenses and rotors are separate flight meshes. In
      // the workshop they are stationary and select the same part as the base.
      if(inserts){
        const base={orientation:IDENTITY3,center:[0,0,0],size:1};
        for(const [i,z] of model.zones.entries()){
          if(!z.mount)continue;
          for(const pose of ovniMovingParts(model.mounts[z.mount],base,0,0))project(pose.mesh,pose,i);
        }
      }
      this[cache]={hull:model.hull,view,layers};
    }
    let depth=0,hit=null;
    for(const {mesh,points,zone:mountZone} of this[cache].layers){
      const faces=mesh.indices,belt=mesh===model.belt;
      let zone=mountZone??-1;
      for(let i=0;i<faces.length;i+=3){
        if(mesh===model.hull)while(model.zones[zone+1]?.start<=i)zone++;
        if(bare&&model.zones[zone]?.mount)continue;
        const a=points[faces[i]],b=points[faces[i+1]],c=points[faces[i+2]];
        const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-by*cx;
        if(Math.abs(det)<.00001)continue;
        const u=((x-a[0])*cy-(y-a[1])*cx)/det,w=(bx*(y-a[1])-by*(x-a[0]))/det;
        if(u<0||w<0||u+w>1)continue;
        const d=(1-u-w)*a[2]+u*b[2]+w*c[2];
        if(d>depth){
          depth=d;
          hit=mountZone!=null?{zone,part:"accessory",insert:true}:
            {zone,part:belt?"lights":model.zones[zone]?.part??"body",start:i,
              belt,weights:[(1-u-w)*a[2]/d,u*b[2]/d,w*c[2]/d]};
        }
      }
    }
    if(!hit||hit.insert||(!bare&&hit.part==="lights"))return hit;
    // Undo perspective before interpolating the local position and surface normal.
    const mesh=hit.belt?model.belt:model.hull;
    const sample=k=>hit.weights.reduce((x,q,j)=>x+q*mesh.vertices[mesh.indices[hit.start+j]*VERTEX_SIZE+k],0);
    hit.point=[0,1,2].map(sample);hit.normal=unit([3,4,5].map(sample));
    return hit;
  }
  miniature(item,part){
    const canvas=document.createElement("canvas");canvas.width=136;canvas.height=80;
    const ctx=canvas.getContext("2d");
    {
      const model=shuttleGeometry(false,shipOutfit({[part]:item.id,paint:"azul"}));
      const j=model.zones.findIndex(z=>z.part===part),v=model.hull.vertices,f=model.hull.indices;
      const tris=[];
      for(let i=model.zones[j].start;i<(model.zones[j+1]?.start??f.length);i+=3){
        const pts=[f[i],f[i+1],f[i+2]].map(k=>{
          const n=k*VERTEX_SIZE;
          if(part==="fin"){
            const x=v[n]+.77;
            return [66+x*73+v[n+2]*64,86-v[n+1]*92+x*18-v[n+2]*14,v[n+2]-x*.85+v[n+1]*.32];
          }
          if(part==="wings"){
            return [91+v[n]*61,85+v[n+2]*50-v[n+1]*31,v[n+1]-.34*v[n+2]];
          }
          if(part==="engine"){
            const x=v[n]+1.14;
            return [68+v[n+2]*104+x*27,39-v[n+1]*97-x*21,-x+.19*v[n+1]-.23*v[n+2]];
          }
          if(part==="nose"){
            const x=v[n]-.77;
            return [41+x*161-v[n+2]*106,34-v[n+1]*163+x*8+v[n+2]*39,v[n+2]+x*.66+v[n+1]*.25];
          }
          return [65+v[n]*91-v[n+2]*29,88-v[n+1]*91+v[n+2]*25,v[n+2]+v[n]*.32+v[n+1]*.25];
        });
        const n=f[i]*VERTEX_SIZE;
        const light=(part==="engine"?.83-.16*v[n+3]:.7)+.42*v[n+4]+.2*v[n+5]-.16*v[n+3];
        const color=Array.from(v.slice(n+8,n+11),q=>Math.round(255*Math.sqrt(q)*light));
        tris.push([pts.reduce((s,a)=>s+a[2],0),pts,"rgb("+color.join(",")+")"]);
      }
      for(const [,pts,fill] of tris.sort((a,b)=>a[0]-b[0])){
        ctx.beginPath();for(const [x,y] of pts)ctx.lineTo(x,y);
        ctx.closePath();ctx.strokeStyle=ctx.fillStyle=fill;ctx.lineWidth=.7;ctx.fill();ctx.stroke();
      }
      return canvas;
    }
  }
  showPrices(){
    const connection=globalThis.MathNexusConnection,journey=connection?.journey;
    // The standalone demo has no student account or spendable balance.
    this.workshop=journey?.workshop||{unlimited:!connection,purchases:{}};
    this.ovniAllowed=!connection||this.workshop.ovniUnlocked===true;
    this.balance=journey?.credits??0;
    byId("oficina-saldo").innerHTML=this.workshop.unlimited?"Acesso livre":CREDIT_ICON+creditLabel(this.balance);
    for(const offer of this.offers)this.showOffer(offer);
    this.updateOrder();
  }
  showOffer({part,item,badge,input,label}){
    const {unlimited,purchases}=this.workshop;
    const price=shipPrice(part,item.id,this.workshop);
    const owned=!unlimited&&Object.hasOwn(purchases,productKey(part,item.id));
    const disc=Object.hasOwn(OVNI_OPTIONS,part);
    const status=owned?(disc?"Comprado":part==="decals"?"Adquirido":"Adquirida"):
      price?creditLabel(price):disc?"Padrão":"Grátis";
    const paid=price>0&&!owned;
    badge.classList.toggle("paid",paid);
    badge.innerHTML=paid?CREDIT_ICON+price:status;
    const shared=(price||owned)&&sharedProduct(part,item.id);
    label.title=item.name+" · "+status+(shared?" · Clássica e OVNI":"");
    input.setAttribute("aria-label",(part==="accessory"?"Adicionar ":"")+label.title);
  }
  updateOrder(){
    const total=orderTotal(shipOrder(this.draft,this.workshop));
    const button=byId("oficina-salvar");
    if(this.saving||button.dataset.total===String(total))return;
    button.dataset.total=total;
    button.innerHTML=total?'Comprar <span>'+CREDIT_ICON+total+'</span>':"Salvar e decolar";
    button.setAttribute("aria-label",total?"Comprar por "+creditLabel(total)+" · Revisar compra":"Salvar e decolar");
  }
  reviewOrder(items){
    const list=byId("compra-itens"),total=orderTotal(items),remaining=this.balance-total;
    list.replaceChildren();
    for(const [key,price] of Object.entries(items)){
      const [part,id]=key.split(":");
      const catalog=part==="decals"?DECAL_DESIGNS:OVNI_OPTIONS[part]||SHIP_OPTIONS[part];
      const item=catalog.find(item=>item.id===id);
      const category={decals:"Adesivo",disc:"Disco",canopy:"Cabine",pattern:"Grafismo",lights:"Luzes",
        turbines:"Turbina",sensors:"Sensor",crystals:"Cristal"};
      const row=document.createElement("li"),label=document.createElement("span"),amount=document.createElement("b");
      label.textContent=(category[item.family||part]||SHIP_TINTS[part+"Color"])+" · "+item.name;
      if(sharedProduct(part,id)){
        const ships=document.createElement("small");
        ships.textContent="Clássica e OVNI";label.append(ships);
      }
      amount.innerHTML=CREDIT_ICON+price;
      row.append(label,amount);list.append(row);
    }
    byId("compra-titulo").textContent=remaining<0?"Saldo insuficiente":"Confirmar compra";
    byId("compra-total").innerHTML=CREDIT_ICON+creditLabel(total);
    const after=remaining<0?(remaining===-1?"Falta ":"Faltam ")+creditLabel(-remaining):"Você ficará com "+creditLabel(remaining);
    byId("compra-saldo").textContent="Seu saldo é de "+creditLabel(this.balance)+". "+after+".";
    byId("compra-erro").textContent="";
    const confirm=byId("compra-confirmar");
    confirm.hidden=remaining<0;
    confirm.onclick=()=>this.buyParts(items);
    byId("compra-retirar").hidden=remaining>=0&&this.draft.model!=="ovni";
    if(!this.checkout.open)this.checkout.showModal();
  }
  async buyParts(purchase){
    if(this.previewVisit||this.phase!=="edit"||this.saving||!this.checkout.open)return;
    const connection=globalThis.MathNexusConnection;
    const confirm=byId("compra-confirmar"),back=byId("compra-voltar");
    this.saving=true;confirm.disabled=true;back.disabled=true;
    confirm.textContent="Comprando…";byId("compra-erro").textContent="";
    let failure;
    try{
      const result=await connection.request('/outfit',{...this.draft,purchase,purchaseOnly:true});
      Object.assign(connection.journey,result);
    }catch(error){
      // A second tab may have spent credits, or the original response was lost.
      failure=error;
      try{connection.journey=await connection.request('/journey');}catch{}
    }finally{
      this.saving=false;confirm.disabled=false;back.disabled=false;confirm.textContent="Comprar";
    }
    this.showPrices();
    const pending=shipOrder(this.draft,this.workshop);
    if(failure&&orderTotal(pending)){
      this.reviewOrder(pending);
      byId("compra-erro").textContent=failure.message;
      return;
    }
    byId("oficina-erro").textContent="";
    this.checkout.close();
  }
  removeOrder(){
    if(this.saving)return;
    const pending=shipOrder(this.draft,this.workshop);
    this.remember();
    const disc=this.draft.model==="ovni";
    const selected=(disc?this.draft.ovniKit:this.draft)?.decals?.[this.decals.selected];
    if(disc){
      this.draft=withoutPendingOvni(this.draft,pending,this.equipped);
      this.activeColor=null;this.paintMount=null;this.paintTarget="all";
    }else{
      for(const part of Object.keys(SHIP_PRICES)){
        if(pending[part+":"+this.draft[part]])this.draft[part]=this.equipped[part];
      }
      const keep=this.draft.decals?.filter(d=>!pending["decals:"+d.id]);
      if(keep?.length)this.draft.decals=keep;else delete this.draft.decals;
    }
    const stickers=(disc?this.draft.ovniKit:this.draft)?.decals;
    this.decals.selected=stickers?.indexOf(selected)??-1;
    this.checkout.close();this.refreshFit();
  }
  setupCarousel(menu,reel){
    byId("category-prev").onclick=()=>this.stepCategory(-1);
    byId("category-next").onclick=()=>this.stepCategory(1);
    menu.addEventListener("keydown",e=>{
      if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;
      e.preventDefault();
      this.stepCategory(e.key==="ArrowLeft"?-1:1);
    });
    let wheel=0,last=0,blockedUntil=0;
    menu.addEventListener("wheel",e=>{
      if(e.ctrlKey)return;
      e.preventDefault();
      if(e.timeStamp<blockedUntil)return;
      const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
      if(e.timeStamp-last>180||wheel*delta<0)wheel=0;
      last=e.timeStamp;wheel+=delta*(e.deltaMode?24:1);
      if(Math.abs(wheel)<24)return;
      this.stepCategory(Math.sign(wheel));wheel=0;blockedUntil=last+340;
    },{passive:false});

    let drag;
    reel.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||this.saving)return;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,tab:this.currentTab};
      reel.setPointerCapture(e.pointerId);
    };
    reel.onpointermove=e=>{
      if(drag?.id!==e.pointerId||drag.tab!==this.currentTab||this.scene.reduced.matches)return;
      const shift=limit(e.clientX-drag.x,-reel.clientWidth,reel.clientWidth);
      drag.tab.slide.style.transform="translateX("+shift+"px)";
    };
    reel.onpointerup=reel.onpointercancel=reel.onlostpointercapture=e=>{
      if(drag?.id!==e.pointerId)return;
      const {tab,x,y}=drag;drag=null;
      const dx=e.clientX-x,dy=e.clientY-y;
      const from=tab.slide.style.transform;
      tab.slide.style.transform="";
      if(tab!==this.currentTab)return;
      if(e.type==="pointerup"&&Math.abs(dx)>Math.max(26,Math.abs(dy)))this.stepCategory(dx<0?1:-1,from);
      else if(from&&!this.scene.reduced.matches)tab.slide.animate([{transform:from},{transform:"none"}],160);
    };
  }
  stepCategory(direction,from){
    const count=this.tabs.length,index=this.tabs.indexOf(this.currentTab);
    this.selectCategory(this.tabs[(index+direction+count)%count].part,direction,from);
  }
  selectCategory(part,direction,from){
    if(this.phase!=="edit"||this.saving||this.currentTab?.part===part)return;
    this.choose(part,direction,from);
    this.focusPart(part);
  }
  showCategory(part,direction,from){
    const prior=this.currentTab,active=this.tabs.find(t=>t.part===part);
    if(prior===active)return;
    this.currentTab=active;
    for(const tab of this.tabs){
      tab.slide.setAttribute("aria-hidden",String(tab!==active));
      tab.field.hidden=tab!==active;
    }
    byId("category-options").scrollTop=0;
    for(const animation of this.categoryMotion||[])animation.cancel();
    this.categoryMotion=[];
    if(!prior||this.scene.reduced.matches)return;
    const sign=direction||Math.sign(this.tabs.indexOf(active)-this.tabs.indexOf(prior));
    const slide=n=>"translateX("+n*sign+"%)";
    const timing={duration:320,easing:"cubic-bezier(.22,.72,.24,1)"};
    this.categoryMotion=[
      prior.slide.animate([{transform:from||"none",opacity:1},{transform:slide(-100),opacity:0}],timing),
      active.slide.animate([{transform:slide(100),opacity:0},{transform:"none",opacity:1}],timing),
      active.field.animate([{transform:slide(15),opacity:0},{transform:"none",opacity:1}],timing)
    ];
  }
  choose(part,direction,from){
    if(this.panel.dataset.category==="decals")this.clearDecalHover?.();
    this.useModelTabs();
    this.showCategory(part,direction,from);
    this.panel.dataset.category=part;
    if(this.draft.model==="ovni"){
      const tab=this.currentTab;
      if(tab.filter)tab.selection=null;
      else if(Object.hasOwn(OVNI_OPTIONS,part))this.discThumbnails(tab);
    }else if(part!=="decals")this.pitch=limit(this.pitch,.28,.83);
    if(part==="fin")this.showTails(tailCount(this.draft.fin));
    if(part==="wings")this.showWings(wingFamily(this.draft.wings));
    if(part==="engine")this.showDrives(DRIVES[this.draft.engine].ports.length);
    this.wingTools.hidden=part!=="wings";
    const touch=matchMedia("(pointer:coarse)").matches;
    const tip=this.bench.querySelector(".bay-tip");
    delete tip.dataset.locked;
    tip.textContent=this.axes[part]?
      (touch?"Segure o ponto e arraste para ajustar o tamanho.":part==="wings"?"Arraste os botões para ajustar as asas. Role para redimensionar.":"Role o mouse para ajustar o tamanho da peça.") :
      "Arraste o cenário para girar a câmera";
    this.syncControls();
    if(this.phase==="edit")this.preview();
  }
  remember(){
    if(this.history.length>=40)this.history.shift();
    this.history.push({...this.draft});
  }
  queueFit(){
    if(!this.fitFrame)this.fitFrame=requestAnimationFrame(()=>{this.fitFrame=0;if(this.phase==="edit")this.refreshFit()});
  }
  refreshFit(){
    this.syncControls();this.renderer.setShuttle(this.draft);this.preview();
  }
  projectGrip(part,side,o){
    const fit=shipFit(o);
    let point;
    const mount=partMount(o,part,side);
    if(mount)point=mount.center.slice();
    else if(part==="body")point=[-.08,.17,.40*Math.sign(Math.cos(this.yaw))];
    else if(part==="wings"){
      const [z,a,b,y]=fit.wing(WING_PROFILES[o.wings][4]);
      point=[(a+b)/2,y,side*z];
    }else if(part==="cockpit"){
      const {x,length,lean,rise}=canopyFit(o);
      point=[x+length*lean*.65,.405+rise*.55,0];
    }
    else if(part==="nose")point=[.77+noseLength(o)*.82,-.03,0];
    else if(part==="engine")point=[driveMount(o).x-.065,fit.y,0];
    else{
      const sections=tailProfiles(o)[0].sections;
      const [y,a,b,,z]=sections[Math.floor(sections.length/2)];
      point=[(a+b)/2,y,Math.abs(z)*Math.sign(Math.cos(this.yaw)||1)];
    }
    if(part==="wings")point=wingPose(o)(point,side);
    const [x,y,z]=this.camera.eye(point.map((n,i)=>BAY_SHIP.position[i]+n*BAY_SHIP.size));
    return {x:this.bench.clientWidth/2-x*this.camera.focal/z,y:this.bench.clientHeight/2+y*this.camera.focal/z};
  }
  isBrushing(){
    return this.panel.dataset.category==="paint"&&this.paintTarget!=="all";
  }
  choosePaintTool(tool){
    if(this.phase!=="edit"||this.saving)return;
    this.paintTarget=tool==="bucket"?"all":null;
    this.paintSelection();
  }
  choosePaintPart(part,mount){
    if(!this.isBrushing()||this.phase!=="edit"||this.saving)return;
    const disc=this.draft.model==="ovni";
    const target=disc?{body:"bodyColor",rim:"rimColor",mark:"markColor",accessory:"accessoryColor",cockpit:"glassColor",engine:"driveColor",lights:"glowColor"}[part]:part+"Color";
    if(!(disc?OVNI_TINTS:SHIP_TINTS)[target])return;
    this.paintMount=mount;
    this.paintTarget=target;
    this.paintSelection();
  }
  applyColor(hex){
    if(this.phase!=="edit"||this.saving)return;
    // A first color can fill a waiting part. Later colors start a new stroke.
    if(this.paintTarget!=="all"&&this.activeColor)this.paintTarget=null;
    this.activeColor=hex;
    this.paintSelection();
  }
  paintSelection(){
    const target=this.paintTarget,hex=this.activeColor;
    if(!target||!hex){this.syncControls();return;}
    if(this.draft.model==="ovni")return this.paintDisc(target,hex);
    const keys=target==="all"?Object.keys(SHIP_TINTS):[target];
    if(keys.every(k=>this.draft[k]===hex)){this.syncControls();return;}
    this.remember();
    for(const key of keys)this.draft[key]=hex;
    this.refreshFit();
  }
  syncControls(){
    this.syncFleet();this.updateOrder();this.accessoryEditor?.sync();
    const disc=this.draft.model==="ovni";
    byId("undo-bay").disabled=!this.history.length;
    const hex=this.activeColor,brush=this.isBrushing();
    this.bench.classList.toggle("brushing",brush);
    const stamping=this.panel.dataset.category==="decals";
    this.bench.classList.toggle("stamping",stamping);
    if(stamping)this.decals.sync();
    for(const button of this.paintTools)button.setAttribute("aria-pressed",String(button.dataset.tool===(brush?"brush":"bucket")));
    const hint=!brush?"Escolha uma cor para a nave inteira.":
      this.paintTarget?(disc?OVNI_TINTS:SHIP_TINTS)[this.paintTarget]+(hex?" · Toque em outra peça.":" · Escolha uma cor."):
      hex?"Toque nas peças que quer pintar.":"Escolha uma cor e toque nas peças.";
    if(this.paintHint.textContent!==hint)this.paintHint.textContent=hint;
    if(disc)return this.syncDisc();
    if(this.lastTail!==this.draft.fin){
      this.lastTail=this.draft.fin;this.showTails(tailCount(this.lastTail));
    }
    if(this.lastWings!==this.draft.wings){
      this.lastWings=this.draft.wings;
      const family=wingFamily(this.lastWings);
      this.showWings(family);
      for(const b of this.wingTools.querySelectorAll("[data-shape]"))b.hidden=family==="outras";
    }
    if(this.lastEngine!==this.draft.engine){
      this.lastEngine=this.draft.engine;this.showDrives(DRIVES[this.lastEngine].ports.length);
    }
    this.wingTools.firstElementChild.setAttribute("aria-pressed",String(!!this.draft.wingFlip));
    const colors=Object.keys(SHIP_TINTS).map(k=>this.draft[k]);
    const uniform=colors.every(c=>c===colors[0]);
    for(const {pin,part} of this.pins){
      if(part==="body")pin.hidden=!brush;
      pin.classList.toggle("selected",brush?this.paintTarget===part+"Color":this.panel.dataset.category===part);
      pin.setAttribute("aria-label",(brush?"Pintar ":"Ajustar ")+pin.title.toLowerCase());
    }
    const swatch=SHIP_OPTIONS.paint.find(item=>item.color===hex);
    this.colorPicker.value=hex||SHIP_OPTIONS.paint.find(item=>item.id===this.draft.paint).color;
    for(const input of this.dialog.querySelectorAll('input[type="radio"]')){
      input.checked=input.name==="oficina-paint"?swatch?.id===input.value:this.draft[input.name.slice(8)]===input.value;
    }
    for(const {part,value} of this.tabs){
      if(part==="decals")continue;
      const name=part==="paint"&&colors.some(Boolean)?
        (uniform?(SHIP_OPTIONS.paint.find(item=>item.color===colors[0])?.name||"Personalizada"):"Multicor"):
        SHIP_OPTIONS[part].find(item=>item.id===this.draft[part]).name;
      if(value.textContent!==name)value.textContent=name;
    }
  }
  setPhase(phase){
    this.phase=phase;this.scene.workshopPhase=phase;
    if(phase!=="edit"){
      if(this.renderer)this.renderer.ovniPaused=false;
      if(this.discFrame)this.animateDisc();
    }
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
    this.paintTarget="all";
    const preview=globalThis.MathNexusConnection?.journey?.workshop?.ovniPreview;
    this.draft={...this.equipped,...preview};this.saved=false;
    this.decals.selected=-1;
    this.showPrices();
    this.activeColor=this.draft.model!=="ovni"&&Object.keys(SHIP_TINTS).every(key=>this.draft[key]===this.draft.bodyColor)?this.draft.bodyColor:null;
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
    // Ease into the tunnel's scale before the widest parts reach its guides.
    const extent=this.equipped?.model==="ovni"?0:Math.max(0,...SHIP_AXES.map(key=>Math.abs(this.equipped?.[key]||0)));
    const approach=this.phase==="in"?(progress-align)/(1-align):1-progress;
    const fit=1-.36*extent/100*smootherstep((approach-.12)/.42);
    scene.workshopShip={...ship,size:SHIP_SCALE*fit,light:scene.lightAt({x:cam.x+x,y:cam.y-y,z:cam.z-z})};
    scene.render();
  }
  finishTransit(skipped=false){
    if(this.phase!=="in"&&this.phase!=="out")return;
    cancelAnimationFrame(this.frame);this.course=null;this.scene.workshopShip=null;
    this.sound.finishDoor(skipped);
    if(this.phase==="in"){
      this.setPhase("edit");this.dialog.setAttribute("aria-labelledby","oficina-titulo");
      if(this.accessoryEditor)this.accessoryEditor.id=OVNI_MOUNTS[0];
      this.alignFrom=null;this.scene.workshopTurn=null;this.scene.workshopGate=0;this.scene.render();
      if(this.workshop?.ovniPreview&&this.draft?.model==="ovni")this.renderer.setShuttle(this.draft);
      this.history=[];this.dialog.classList.remove("bay-clean");byId("bay-view").textContent="Ver nave";
      this.currentTab=null;this.resetAngle();this.choose("paint");this.sound.setView("quiz");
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
    if(this.previewVisit){
      if(!save)this.closeOvniPreview();
      return;
    }
    if(this.clearDecalHover?.())this.preview();
    const connection=globalThis.MathNexusConnection;
    const disc=this.draft.model==="ovni";
    const choice=disc?{model:"ovni",ovniPaint:this.draft.ovniPaint||"solar",ovniKit:this.draft.ovniKit}:{...this.draft};
    if(!disc){
      // A pending preview on the other ship must never be equipped by this save.
      choice.ovniKit=this.equipped.ovniKit;
      choice.ovniPaint=this.equipped.ovniPaint;
    }
    if(save&&connection){
      const items=shipOrder(this.draft,this.workshop);
      if(orderTotal(items))return this.reviewOrder(items);
      const button=byId("oficina-salvar");
      this.saving=true;this.panel.inert=true;button.disabled=true;button.textContent="Salvando…";
      try{
        const result=await connection.request('/outfit',{...choice});
        Object.assign(connection.journey,result);
      }catch(error){
        byId("oficina-erro").textContent=error.message;
        return;
      }finally{
        this.saving=false;this.panel.inert=false;button.disabled=false;
        delete button.dataset.total;this.updateOrder();
      }
    }
    byId("oficina-erro").textContent="";
    cancelAnimationFrame(this.fitFrame);this.fitFrame=0;
    this.stopCamera();
    this.saved=save;
    if(save){
      this.equipped=connection?equippedOutfit():shipOutfit(disc?{...this.equipped,...choice}:choice);
      if(!connection)try{localStorage.setItem(OUTFIT_KEY,JSON.stringify({v:1,outfit:this.equipped}));}catch{this.storageIssue();}
      this.scene.planets.setShuttle(this.equipped);
    }
    this.renderer.setShuttle(this.equipped);
    this.setPhase("out");this.startTransit();
  }
  resetAngle(){this.yaw=-.46;this.pitch=this.bench.clientWidth<this.bench.clientHeight?.58:.42;}
  enableRotation(){
    const zone=byId("oficina-giro");
    let grip=null,frame=0,move=null,hover=null;
    const stamping=()=>this.panel.dataset.category==="decals"&&!this.dialog.classList.contains("bay-clean");
    const canStamp=()=>this.phase==="edit"&&!this.saving&&!this.checkout?.open&&stamping();
    this.clearDecalHover=()=>{
      hover=null;
      this.bench.classList?.remove("over-decal");
      return this.renderer?.decalPreview&&this.renderer.setDecalPreview(null);
    };
    const elevation=p=>stamping()||this.draft?.model==="ovni"?limit(p,-1.5,1.5):limit(p,.28,.83);
    const draw=now=>{
      frame=0;
      if(this.phase!=="edit")return;
      if(hover&&!move&&!grip){
        const event=hover;hover=null;
        if(canStamp()&&!this.decals.hover(event)&&!this.turning)return;
      }
      if(grip?.dragPoint&&stamping()){
        this.decals.preview(grip.sticker,grip.dragPoint);
        grip.dragPoint=null;
      }
      if(move){
        const t=limit((now-move.start)/240,0,1);
        this.yaw=mix(move.yaw,move.endYaw,ease(t));this.pitch=mix(move.pitch,move.endPitch,ease(t));
        if(t===1)move=null;
      }
      this.turning=Boolean(grip||move);this.preview();
      if(move||hover)frame=requestAnimationFrame(draw);
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(draw);};
    this.stopCamera=()=>{
      this.clearDecalHover();
      cancelAnimationFrame(frame);frame=0;move=null;
      if(grip?.dragging)this.renderer.setShuttle(this.draft);
      const id=grip?.id;grip=null;this.turning=false;
      if(id!==undefined&&zone.hasPointerCapture(id))zone.releasePointerCapture(id);
    };
    const turn=(yaw,pitch)=>{
      if(this.phase!=="edit")return;
      this.clearDecalHover();
      const endYaw=(move?.endYaw??this.yaw)+yaw,endPitch=elevation((move?.endPitch??this.pitch)+pitch);
      if(this.scene.reduced.matches){this.yaw=endYaw;this.pitch=endPitch;this.preview();return;}
      move={start:performance.now(),yaw:this.yaw,pitch:this.pitch,endYaw,endPitch};schedule();
    };
    this.focusPart=part=>{
      this.stopCamera();
      const [yaw,pitch]={
        paint:[-.46,this.bench.clientWidth<this.bench.clientHeight?.58:.42],
        decals:this.draft.model==="ovni"?[-.37,.82]:[-.27,.39],
        disc:[-.42,.57],canopy:[.75,.26],lights:[-.13,.155],
        pattern:[-.32,1.08],accessory:[0,.55],drive:[-.24,-1.04],
        wings:[.27,.82],engine:[-1.23,.29],cockpit:[.28,.54],nose:[.86,.36],fin:[-.78,.39]
      }[part];
      const delta=yaw-this.yaw;
      turn(Math.atan2(Math.sin(delta),Math.cos(delta)),pitch-this.pitch);
    };
    zone.addEventListener("pointerdown",e=>{
      if(this.phase!=="edit"||e.button!==0||!e.isPrimary)return;
      this.clearDecalHover();
      const editing=!this.dialog.classList.contains("bay-clean")&&!this.saving;
      const brushTap=editing&&this.isBrushing();
      const stampTap=editing&&stamping();
      const sticker=stampTap?ShipDecals.find(this.renderer.ship,this.pickSurface(e)):-1;
      if(sticker>=0)this.decals.select(sticker);
      const hit=editing&&this.draft.model!=="ovni"&&!brushTap&&!stampTap&&this.pickPart(e);
      if(hit&&hit!=="body")this.choose(hit);
      move=null;grip={id:e.pointerId,x:e.clientX,y:e.clientY,brushTap,stampTap,sticker};zone.setPointerCapture(e.pointerId);
    });
    const nearStart=e=>Math.hypot(e.clientX-grip.x,e.clientY-grip.y)<6;
    zone.addEventListener("pointermove",e=>{
      if(!grip&&canStamp()&&e.isPrimary&&!e.buttons&&(e.pointerType==="mouse"||e.pointerType==="pen")){
        hover=e;schedule();return;
      }
      if(grip?.id!==e.pointerId)return;
      if((grip.brushTap||grip.stampTap)&&nearStart(e)&&!grip.dragging)return;
      if(grip.sticker>=0){
        grip.dragging=true;grip.dragPoint=e;schedule();return;
      }
      grip.brushTap=false;grip.stampTap=false;
      const dx=e.clientX-grip.x,dy=e.clientY-grip.y;grip.x=e.clientX;grip.y=e.clientY;
      const gain=TAU/Math.max(540,this.bench.clientWidth*.88);
      this.yaw-=dx*gain;this.pitch=elevation(this.pitch+dy*.0055);schedule();
    });
    zone.addEventListener("pointerleave",()=>{
      if(this.clearDecalHover())this.preview();
    });
    zone.addEventListener("wheel",e=>{
      if(grip||move||!canStamp()||!e.deltaY||e.ctrlKey||e.metaKey)return;
      const index=ShipDecals.find(this.renderer.ship,this.pickSurface(e));
      if(index<0)return;
      e.preventDefault();
      this.clearDecalHover();
      if(this.decals.selected!==index)this.decals.select(index);
      this.decals.rotateTo(this.decals.brush.angle+Math.sign(e.deltaY),e.timeStamp);
    },{passive:false});
    const release=e=>{
      if(grip?.id!==e.pointerId)return;
      const tap=grip.brushTap&&e.type==="pointerup"&&nearStart(e)&&!this.dialog.classList.contains("bay-clean");
      if(grip.dragging)this.decals.drop(grip.sticker,e.type==="pointerup"&&stamping()?e:null);
      else if(grip.stampTap&&grip.sticker<0&&e.type==="pointerup"&&nearStart(e)&&stamping())this.decals.drop(-1,e);
      grip=null;
      if(tap){
        const hit=this.pickSurface(e);
        this.choosePaintPart(hit?.part,this.renderer.ship.zones[hit?.zone]?.mount);
      }
      schedule();
    };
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
    if(this.previewVisit)return this.drawOvniPreview(w,h);
    const roomPitch=limit(this.pitch,.28,.83);
    const camera=workshopCamera(this.yaw,roomPitch,w,h),still=!this.turning;
    const compact=matchMedia("(max-width:740px) and (orientation:portrait)").matches;
    const clean=this.dialog.classList.contains("bay-clean");
    const eye=camera.eye;
    const editingWings=!clean&&this.panel.dataset.category==="wings";
    const wide=editingWings?.755-.0009*Math.max(0,this.draft.span):.93;
    // Leave space for the palette above the ship and the selector and wing tools below.
    const disc=this.draft.model==="ovni";
    const stacked=compact&&!clean;
    const heightLimit=stacked?Math.max(h*.4,h-304):h*1.34;
    const kit=disc&&this.draft.ovniKit;
    const wideDisc=kit&&(kit.disc==="stellar"||kit.disc==="manta");
    const extended=kit&&(["saturn","reactor"].includes(kit.disc)||Object.keys(ovniAccessories(kit)).length);
    const editingAccessory=!clean&&this.accessoryEditor?.open;
    const accessoryScale=editingAccessory ? (compact ? .79 : .805) : (kit?.mountPoses ? .79 : 0);
    camera.focal=Math.min(w*(compact?1.12:.86),heightLimit)*(wideDisc?.775:accessoryScale||(extended?.81:wide));
    const dx=clean||compact?0:Math.min(w*.16,244);
    let dy=editingAccessory?-h*.052:stacked?(disc?-h*.125:(editingWings?61:39)-h*.16):0;
    if(editingAccessory&&compact){
      const top=this.accessoryEditor.bar.getBoundingClientRect().bottom;
      const bottom=this.panel.querySelector(".oficina-categorias").getBoundingClientRect().top-(h>770?24:0);
      camera.focal=Math.min(camera.focal,Math.max(125,(bottom-top)*1.18));
      dy=h/2-(top+bottom)/2+6;
    }
    // Leave room for the nose and its handle even at full extension.
    const end=.77+noseLength(this.draft);
    const [nx,,nz]=eye(BAY_SHIP.position.map((value,k)=>value+BAY_SHIP.size*[end,-.03,0][k]));
    const margin=Math.min(66,w*.07);
    if(!disc&&nx>.001&&nz<0){
      const available=(-nz*(w/2-margin)-dx*5.35)/nx;
      camera.focal=Math.min(camera.focal,Math.max(available,camera.focal*.66));
    }
    camera.eye=p=>{
      const v=eye(p);v[0]+=dx*5.35/camera.focal;v[1]+=dy*5.35/camera.focal;return v;
    };
    // Tilt the ship around its own center to reach the underside while keeping
    // the hangar camera above the floor. Hit testing uses this same transform.
    if(this.baseProjection&&this.baseProjection.hull!==this.renderer.ship.hull)this.baseProjection=null;
    if(this.projection&&this.projection.hull!==this.renderer.ship.hull)this.projection=null;
    this.camera=camera;
    if(roomPitch!==this.pitch){
      const orientation=mul3(rotX(this.pitch),rotY(-this.yaw)),center=camera.eye(BAY_SHIP.position);
      this.camera={...camera,orientation,eye:p=>{
        const q=apply3(orientation,p.map((x,i)=>x-BAY_SHIP.position[i]));
        return q.map((x,i)=>x+center[i]);
      }};
    }
    for(const {pin,part,side} of this.pins){
      if(disc){pin.hidden=true;continue}
      const {x,y}=this.projectGrip(part,side,this.draft);
      // Both wings share their mount. Keep the near grip accessible on narrow screens.
      const facing=Math.sin(this.yaw);
      const occluded=(part==="nose"&&facing<-.62)||(part==="engine"&&facing>.56)||
        (part==="wings"&&side*Math.cos(this.yaw)<0&&(compact||Math.abs(Math.cos(this.yaw))>.9));
      pin.hidden=this.panel.dataset.category==="decals"||(part==="body"?!this.isBrushing():occluded&&!pin.matches(":active"));
      pin.style.transform="translate("+x+"px,"+y+"px) translate(-50%,-50%)";
    }
    this.accessoryEditor?.placePins();
    renderer.begin(w,h,camera.focal,-1);
    renderer.workshop(this.interior,camera);
    let position=camera.eye(BAY_SHIP.position),charge=0;
    let orientation=this.camera.orientation;
    renderer.ovniPaused=disc&&!clean;
    if(disc&&clean&&!this.scene.reduced.matches){
      orientation=camera.orientation;
      const t=performance.now()/1000;
      const test=ovniTestFlight(renderer,camera,orientation,t-this.testStart/1000,w/h);
      position=test.center;orientation=test.tilt;charge=test.beam;
      position[1]+=.055+.046*Math.sin(1.79*t);
      orientation=mul3(rotZ(.035*Math.sin(t*1.5)),orientation);
    }
    // Keep the inspection model in front of the platform even when the outer
    // edge points straight down. Scaling position and size preserves projection.
    const depth=disc?.52:1;
    renderer.shuttle(position.map(x=>x*depth),BAY_SHIP.size*depth,orientation,0,camera.light,still,charge);
    const cache=still&&!renderer.ready?[w,h,this.yaw,this.pitch,camera.focal,dx,dy,renderer.shadowKey,renderer.textures[0].naturalWidth].join("/"):null;
    renderer.finish(still,cache);
  }
}
