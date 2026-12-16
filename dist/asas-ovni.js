"use strict";

// Resolve the drag in screen space. At a fixed angle the grip travels along
// a straight segment on the sloped deck. Find the nearest segment, then refine
// to one degree. This also works with the camera below or level with the rim.
function closestBladePose(frame,pose,project,x,y){
  const {orbit=0,reach=0}=pose;
  const local=apply3(rotY(-frame.index*TAU/3-.14-orbit*Math.PI/180),frame.grip);
  let best=Infinity,angle=orbit,depth=reach;
  function sample(degrees){
    const mount=rotY(frame.index*TAU/3+.14+degrees*Math.PI/180);
    const endpoint=n=>project(apply3(mount,[local[0],local[1]-.00062*(n-reach),local[2]+.002*(n-reach)]));
    const a=endpoint(-100),b=endpoint(100),dx=b.x-a.x,dy=b.y-a.y;
    const t=limit(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
    const d=(a.x+t*dx-x)**2+(a.y+t*dy-y)**2;
    const score=d+.0003*(degrees-orbit)**2;
    if(score>=best)return;
    best=score;angle=degrees;
    depth=Math.round(200*t*a.z/((1-t)*b.z+t*a.z)-100);
  }
  for(let a=orbit-180;a<orbit+180;a+=10)sample(a);
  const coarse=angle;
  for(let a=coarse-6;a<=coarse+6;a++)sample(a);
  return {orbit:(angle+540)%360-180,reach:depth};
}

class OvniBladeEditor{
  constructor(shop){
    this.shop=shop;this.id=OVNI_BLADES[0];
    const bar=this.bar=document.createElement("section");
    bar.className="blade-control";bar.hidden=true;bar.setAttribute("aria-label","Ajustar cada asa do OVNI");
    bar.innerHTML=`
      <div class="blade-row">
        <strong>Asa</strong>
        <div class="blade-choices" role="group" aria-label="Selecionar asa"></div>
        <span>Arraste a asa para mover</span>
        <button type="button" class="blade-reset"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 11a8 8 0 1 1 2 7M4 4v7h7"/></svg> Restaurar</button>
      </div>
      <div class="blade-axes"></div>`;
    byId("category-options").after(bar);
    this.reset=bar.querySelector(".blade-reset");
    this.reset.onclick=()=>this.update({},null,true);
    this.controls=[];
    for(const [key,name] of Object.entries({tilt:"Inclinação",direction:"Direção",roll:"Giro",size:"Tamanho"})){
      const group=document.createElement("div"),unit=key==="size"?"%":"°";
      const [lo,hi]=OVNI_BLADE_LIMITS[key],base=key==="size"?100:0;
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
      bar.querySelector(".blade-axes").append(group);
    }
    this.pins=OVNI_BLADES.map((id,index)=>{
      const button=document.createElement("button"),pin=document.createElement("button");
      button.type=pin.type="button";button.textContent=String(index+1);
      button.setAttribute("aria-label","Asa "+(index+1));button.dataset.blade=id;
      button.onclick=()=>this.select(id);
      bar.querySelector(".blade-choices").append(button);
      pin.className="blade-pin";pin.hidden=true;pin.dataset.blade=id;
      pin.innerHTML="<span>"+(index+1)+"</span>";
      pin.title="Mover asa "+(index+1)+" · Use as setas ou arraste";
      pin.setAttribute("aria-label","Mover asa "+(index+1));
      pin.onclick=()=>this.select(id);
      pin.onkeydown=e=>{
        const axis={ArrowLeft:["orbit",-3],ArrowRight:["orbit",3],ArrowUp:["reach",5],ArrowDown:["reach",-5]}[e.key];
        if(!axis)return;
        e.preventDefault();this.select(id);this.nudge(...axis);
      };
      shop.bench.append(pin);this.bindDrag(pin,()=>id);
      return {id,button,pin};
    });
    // Capture actual wing hits before the orbit control. Empty space and the
    // rest of the disc still rotate the camera normally.
    const surface=byId("oficina-giro");
    this.bindDrag(surface,e=>this.pick(e));
    shop.bench.addEventListener("wheel",e=>{
      if(!this.enabled||this.drag||!e.deltaY||e.ctrlKey||e.metaKey)return;
      e.preventDefault();
      const wing=e.target.closest(".blade-pin")?.dataset.blade||this.pick(e);
      if(wing)this.select(wing);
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
    return s.phase==="edit"&&s.draft.model==="ovni"&&s.panel.dataset.category==="blades"&&!!kit?.blades&&kit.blades!=="none";
  }
  get enabled(){
    return this.active&&!this.shop.saving&&!this.shop.dialog.classList.contains("bay-clean")&&!this.shop.checkout?.open;
  }
  get pose(){return this.shop.draft.ovniKit?.bladePoses?.[this.id]||{};}
  pick(e){
    const s=this.shop,hit=s.pickSurface(e);
    return hit?.part==="blade"?s.renderer.ship.zones[hit.zone]?.blade:null;
  }
  select(id){
    if(!this.enabled||this.id===id)return;
    this.id=id;this.wheel=null;this.sync();
  }
  nudge(key,dx,group){
    this.update({[key]:(this.pose[key]||0)+dx},group);
  }
  update(changes,group,reset=false){
    if(!this.enabled)return;
    const s=this.shop,kit=s.draft.ovniKit,poses={...kit.bladePoses};
    const pose=reset?{}:{...this.pose};
    for(const [key,x] of Object.entries(changes)){
      const [lo,hi]=OVNI_BLADE_LIMITS[key],n=limit(Math.round(x),lo,hi);
      if(n)pose[key]=n;else delete pose[key];
    }
    if(JSON.stringify(this.pose)===JSON.stringify(pose))return;
    if(!group?.started){s.remember();if(group)group.started=true;}
    if(Object.keys(pose).length)poses[this.id]=pose;else delete poses[this.id];
    const next={...kit};
    if(Object.keys(poses).length)next.bladePoses=poses;else delete next.bladePoses;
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
      const frame=s.renderer.ship.blades[id];
      const grip=this.project(frame.grip);
      this.drag={node,pointer:e.pointerId,id,x:e.clientX,y:e.clientY,frame:{index:frame.index,grip:frame.grip},
        grip,pose:this.pose,initial:s.draft.ovniKit};
      node.setPointerCapture(e.pointerId);
    },true);
    node.addEventListener("pointermove",e=>{
      const d=this.drag;
      if(d?.node!==node||d.pointer!==e.pointerId||d.id!==this.id||!this.enabled)return;
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(!d.started&&Math.hypot(dx,dy)<3)return;
      if(key)this.update({[key]:(d.pose[key]||0)+dx*.8-dy*.6},d);
      else this.update(closestBladePose(d.frame,d.pose,p=>this.project(p),d.grip.x+dx,d.grip.y+dy),d);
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
    this.shop.dialog.classList.toggle("editing-blades",visible);
    if(this.shop.panel.dataset.category==="blades"){
      const tip=this.shop.bench.querySelector(".bay-tip");
      const message=visible?"Arraste cada asa para mudar a posição.":"Escolha um modelo para colocar as asas.";
      if(tip.textContent!==message)tip.textContent=message;
    }
    if(!visible){
      this.drag=this.wheel=null;
      for(const {pin} of this.pins)pin.hidden=true;
      return;
    }
    for(const {id,button,pin} of this.pins){
      const selected=String(this.id===id);
      button.setAttribute("aria-pressed",selected);pin.setAttribute("aria-pressed",selected);
    }
    this.reset.setAttribute("aria-label","Restaurar asa "+(OVNI_BLADES.indexOf(this.id)+1));
    this.syncValues();
  }
  placePins(){
    if(!this.active)return;
    for(const {id,pin} of this.pins){
      const blade=this.shop.renderer.ship.blades?.[id];
      pin.hidden=!blade;
      if(!blade)continue;
      const {x,y}=this.project(blade.grip);
      pin.style.transform="translate("+x+"px,"+y+"px) translate(-50%,-50%)";
    }
  }
}
