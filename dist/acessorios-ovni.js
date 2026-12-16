"use strict";

// Search the actual relief under the grip. Its height changes across
// the flutes and channels, especially on Lótus and Vórtice.
function closestMountPose(mount,pose,project,x,y){
  const {orbit=0,reach=0}=pose;
  let best=Infinity,angle=orbit,depth=reach;
  function sample(a,r){
    const p=project(ovniMountFrame(mount,{...pose,orbit:a,reach:r}).grip);
    const score=(p.x-x)**2+(p.y-y)**2+.00001*((a-orbit)**2+(r-reach)**2);
    if(score<best){best=score;angle=a;depth=r;}
  }
  sample(orbit,reach);
  for(let a=orbit-180;a<orbit+180;a+=12)for(let r=-100;r<=100;r+=50)sample(a,r);
  for(const [da,dr] of [[4,15],[2,5],[1,2],[1,1]]){
    const a=angle,r=depth;
    for(let i=-2;i<=2;i++)for(let j=-3;j<=3;j++)sample(a+da*i,limit(r+dr*j,-100,100));
  }
  return {orbit:(angle+540)%360-180,reach:depth};
}

class OvniAccessoryEditor{
  constructor(shop){
    this.shop=shop;this.id=OVNI_MOUNTS[0];
    const bar=this.bar=document.createElement("section");
    bar.className="mount-control";bar.hidden=true;bar.setAttribute("aria-label","Ajustar cada peça do OVNI");
    bar.innerHTML=`
      <div class="mount-row">
        <strong>Peça</strong>
        <div class="mount-choices" role="group" aria-label="Selecionar peça"></div>
        <span>Arraste a peça para mover</span>
        <button type="button" class="mount-reset"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 11a8 8 0 1 1 2 7M4 4v7h7"/></svg> Restaurar</button>
      </div>
      <div class="mount-axes"></div>`;
    byId("category-options").after(bar);
    this.reset=bar.querySelector(".mount-reset");
    this.reset.onclick=()=>this.update({},null,true);
    this.controls=[];
    for(const [key,name] of Object.entries({tilt:"Inclinação",direction:"Direção",roll:"Giro",size:"Tamanho"})){
      const group=document.createElement("div"),unit=key==="size"?"%":"°";
      const [lo,hi]=OVNI_MOUNT_LIMITS[key],base=key==="size"?100:0;
      group.dataset.axis=key;
      group.innerHTML=`<span>${name}</span>
        <button type="button" aria-label="Diminuir ${name.toLowerCase()}">−</button>
        <strong role="spinbutton" tabindex="0" aria-label="${name}" aria-valuemin="${lo+base}" aria-valuemax="${hi+base}" title="Arraste para ajustar"></strong>
        <button type="button" aria-label="Aumentar ${name.toLowerCase()}">+</button>`;
      const [minus,plus]=group.querySelectorAll("button"),value=group.querySelector("strong");
      minus.onclick=()=>this.nudge(key,-5);plus.onclick=()=>this.nudge(key,5);
      value.onkeydown=e=>{
        const delta={ArrowLeft:-1,ArrowRight:1,ArrowDown:-1,ArrowUp:1}[e.key];
        if(!delta)return;
        e.preventDefault();this.nudge(key,delta*(e.shiftKey?5:1));
      };
      this.bindDrag(value,()=>this.id,key);
      this.controls.push({key,unit,lo,hi,base,minus,plus,value});
      bar.querySelector(".mount-axes").append(group);
    }
    this.pins=OVNI_MOUNTS.map((id,index)=>{
      const button=document.createElement("button"),pin=document.createElement("button");
      button.type=pin.type="button";button.textContent=String(index+1);
      button.setAttribute("aria-label","Peça "+(index+1));button.dataset.mount=id;
      button.onclick=()=>this.select(id);
      bar.querySelector(".mount-choices").append(button);
      pin.className="mount-pin";pin.hidden=true;pin.dataset.mount=id;
      pin.innerHTML="<span>"+(index+1)+"</span>";
      pin.title="Mover peça "+(index+1)+" · Use as setas ou arraste";
      pin.setAttribute("aria-label","Mover peça "+(index+1));
      pin.onclick=()=>this.select(id);
      pin.onkeydown=e=>{
        const axis={ArrowLeft:["orbit",-3],ArrowRight:["orbit",3],ArrowUp:["reach",5],ArrowDown:["reach",-5]}[e.key];
        if(!axis)return;
        e.preventDefault();this.select(id);this.nudge(...axis);
      };
      shop.bench.append(pin);this.bindDrag(pin,()=>id);
      return {id,button,pin};
    });
    // Capture actual accessory hits before the orbit control. Empty space and the
    // rest of the disc still rotate the camera normally.
    const surface=byId("oficina-giro");
    this.bindDrag(surface,e=>this.pick(e));
    shop.bench.addEventListener("wheel",e=>{
      if(!this.enabled||this.drag||!e.deltaY||e.ctrlKey||e.metaKey)return;
      e.preventDefault();
      const target=e.target.closest(".mount-pin")?.dataset.mount||this.pick(e);
      if(target)this.select(target);
      const history=shop.history,now=performance.now();
      if(!this.wheel||now-this.wheel.time>320||this.wheel.id!==this.id||this.wheel.last!==history.at(-1)){
        this.wheel={id:this.id};
      }
      this.nudge("size",e.deltaY>0?-5:5,this.wheel);
      this.wheel.time=now;this.wheel.last=history.at(-1);
    },{passive:false});
  }
  get active(){
    const s=this.shop,kit=s.draft?.ovniKit;
    return s.phase==="edit"&&s.draft.model==="ovni"&&s.panel.dataset.category==="accessory"&&!!kit?.accessory&&kit.accessory!=="none";
  }
  get enabled(){
    return this.active&&!this.shop.saving&&!this.shop.dialog.classList.contains("bay-clean")&&!this.shop.checkout?.open;
  }
  get pose(){return this.shop.draft.ovniKit?.mountPoses?.[this.id]||{};}
  pick(e){
    const s=this.shop,hit=s.pickSurface(e);
    return hit?.part==="accessory"?s.renderer.ship.zones[hit.zone]?.mount:null;
  }
  select(id){
    if(!this.enabled||this.id===id||!accessorySlots(this.shop.draft.ovniKit.accessory).includes(id))return;
    this.id=id;this.wheel=null;this.sync();
  }
  nudge(key,dx,group){
    this.update({[key]:(this.pose[key]||0)+dx},group);
  }
  update(changes,group,reset=false){
    if(!this.enabled)return;
    const s=this.shop,kit=s.draft.ovniKit,poses={...kit.mountPoses};
    const pose=reset?{}:{...this.pose};
    for(const [key,x] of Object.entries(changes)){
      const [lo,hi]=OVNI_MOUNT_LIMITS[key],n=limit(Math.round(x),lo,hi);
      if(n)pose[key]=n;else delete pose[key];
    }
    if(JSON.stringify(this.pose)===JSON.stringify(pose))return;
    if(!group?.started){s.remember();if(group)group.started=true;}
    if(Object.keys(pose).length)poses[this.id]=pose;else delete poses[this.id];
    const next={...kit};
    if(Object.keys(poses).length)next.mountPoses=poses;else delete next.mountPoses;
    s.draft.ovniKit=next;
    this.syncValues();s.queueFit();
  }
  project(p){
    const {camera,bench}=this.shop;
    const [x,y,z]=camera.eye(p.map((v,i)=>BAY_SHIP.position[i]+v*BAY_SHIP.size));
    return {x:bench.clientWidth/2-x*camera.focal/z,y:bench.clientHeight/2+y*camera.focal/z,z};
  }
  bindDrag(node,identify,key){
    const s=this.shop;
    node.addEventListener("pointerdown",e=>{
      if(!this.enabled||this.drag||!e.isPrimary||e.button!==0)return;
      const id=identify(e);
      if(!id)return;
      e.stopImmediatePropagation();s.stopCamera();this.select(id);this.wheel=null;
      const frame=s.renderer.ship.mounts[id];
      const grip=this.project(frame.grip);
      this.drag={node,pointer:e.pointerId,id,x:e.clientX,y:e.clientY,frame,
        grip,pose:this.pose,initial:s.draft.ovniKit};
      node.setPointerCapture(e.pointerId);
    },true);
    node.addEventListener("pointermove",e=>{
      const d=this.drag;
      if(d?.node!==node||d.pointer!==e.pointerId||d.id!==this.id||!this.enabled)return;
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(!d.started&&Math.hypot(dx,dy)<3)return;
      if(key)this.update({[key]:(d.pose[key]||0)+dx*.8-dy*.6},d);
      else this.update(closestMountPose(d.frame,d.pose,p=>this.project(p),d.grip.x+dx,d.grip.y+dy),d);
    });
    const end=e=>{
      const d=this.drag;
      if(d?.node!==node||d.pointer!==e.pointerId)return;
      this.drag=null;
      if(e.type==="pointercancel"&&d.started&&s.history.at(-1)?.ovniKit===d.initial){
        s.draft.ovniKit=d.initial;s.history.pop();s.queueFit();
      }
    };
    for(const event of ["pointerup","pointercancel","lostpointercapture"])node.addEventListener(event,end);
  }
  syncValues(){
    const pose=this.pose;
    for(const {key,unit,lo,hi,base,minus,plus,value} of this.controls){
      const n=pose[key]||0,label=(n+base)+unit;
      if(value.textContent!==label){
        value.textContent=label;value.setAttribute("aria-valuenow",n+base);
        value.setAttribute("aria-valuetext",label);
      }
      minus.disabled=n<=lo;plus.disabled=n>=hi;
    }
    this.reset.disabled=!Object.keys(pose).length;
  }
  sync(){
    const visible=this.active;
    this.bar.hidden=!visible;
    this.shop.dialog.classList.toggle("editing-accessory",visible);
    if(this.shop.panel.dataset.category==="accessory"){
      const tip=this.shop.bench.querySelector(".bay-tip");
      const message=visible?"Arraste cada peça para mudar a posição.":"Escolha um acessório para o OVNI.";
      if(tip.textContent!==message)tip.textContent=message;
    }
    if(!visible){
      this.drag=this.wheel=null;
      for(const {pin} of this.pins)pin.hidden=true;
      return;
    }
    const slots=accessorySlots(this.shop.draft.ovniKit.accessory);
    if(!slots.includes(this.id))this.id=slots[0];
    for(const {id,button,pin} of this.pins){
      button.hidden=pin.hidden=!slots.includes(id);
      const selected=String(this.id===id);
      button.setAttribute("aria-pressed",selected);pin.setAttribute("aria-pressed",selected);
    }
    this.reset.setAttribute("aria-label","Restaurar peça "+(OVNI_MOUNTS.indexOf(this.id)+1));
    this.syncValues();
  }
  placePins(){
    if(!this.active)return;
    const {bench,camera}=this.shop;
    const center=this.project([0,.22,0]);
    for(const {id,pin} of this.pins){
      const mount=this.shop.renderer.ship.mounts?.[id];
      pin.hidden=!mount;
      if(!mount)continue;
      const {x,y,z}=this.project(mount.grip);
      // Put the handles outside the optics and fan blades.
      const angle=Math.atan2(y-center.y,x-center.x);
      const distance=19+mount.scale*camera.focal*BAY_SHIP.size*.23/Math.max(1,-z);
      const px=limit(x+distance*Math.cos(angle),22,bench.clientWidth-22);
      const py=limit(y+distance*Math.sin(angle),22,bench.clientHeight-22);
      pin.style.transform="translate("+px+"px,"+py+"px) translate(-50%,-50%)";
      pin.style.setProperty("--link",Math.max(0,Math.hypot(x-px,y-py)*.55)+"px");
      pin.style.setProperty("--angle",Math.atan2(y-py,x-px)+"rad");
    }
  }
}
