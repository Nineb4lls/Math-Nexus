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
        <div class="mount-choices" role="group" aria-label="Selecionar peça">
          <button type="button" aria-label="Peça anterior">‹</button>
          <strong aria-live="polite"></strong>
          <button type="button" aria-label="Próxima peça">›</button>
        </div>
        <button type="button" class="mount-reset"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 11a8 8 0 1 1 2 7M4 4v7h7"/></svg> Restaurar</button>
        <button type="button" class="mount-remove"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg> Remover</button>
      </div>
      <div class="mount-axes"></div>`;
    byId("category-options").after(bar);
    this.reset=bar.querySelector(".mount-reset");
    this.reset.onclick=()=>this.update({},null,true);
    this.caption=bar.querySelector(".mount-choices strong");
    [this.prev,this.next]=bar.querySelectorAll(".mount-choices button");
    this.prev.onclick=()=>this.step(-1);this.next.onclick=()=>this.step(1);
    this.trash=bar.querySelector(".mount-remove");this.trash.onclick=()=>this.remove();
    this.target=document.createElement("span");this.target.hidden=true;this.target.className="mount-drop";
    this.target.textContent="+";this.target.setAttribute("aria-hidden","true");shop.bench.append(this.target);
    this.catalog=shop.panel.querySelectorAll(".accessory-add");
    this.hint=shop.panel.querySelector(".accessory-hint");
    for(const add of this.catalog)this.bindAdd(add);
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
      const pin=document.createElement("button");
      pin.type="button";
      pin.className="mount-pin";pin.hidden=true;pin.dataset.mount=id;
      pin.innerHTML="<span>"+(index+1)+"</span>";
      pin.title="Mover peça "+(index+1)+" · Use as setas ou arraste";
      pin.setAttribute("aria-label","Mover peça "+(index+1));
      pin.onclick=()=>this.select(id);
      pin.onkeydown=e=>{
        const axis={ArrowLeft:["orbit",-3],ArrowRight:["orbit",3],ArrowUp:["reach",5],ArrowDown:["reach",-5]}[e.key];
        if(!axis)return;
        e.preventDefault();this.select(id);
        const frame=shop.renderer.ship.mounts[id],p=this.project(frame.root);
        const d=e.shiftKey?12:4;
        const at=this.atScreen(p.x+({ArrowLeft:-d,ArrowRight:d}[e.key]||0),p.y+({ArrowUp:-d,ArrowDown:d}[e.key]||0));
        if(at)this.update({at});
        else if(!this.pose.at)this.nudge(...axis);
      };
      shop.bench.append(pin);this.bindDrag(pin,()=>id);
      return {id,pin};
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
  get open(){
    const s=this.shop;
    return s.phase==="edit"&&s.draft?.model==="ovni"&&s.panel.dataset.category==="accessory";
  }
  get parts(){return ovniAccessories(this.shop.draft?.ovniKit);}
  get ids(){const parts=this.parts;return OVNI_MOUNTS.filter(id=>Object.hasOwn(parts,id));}
  get active(){return this.open&&this.ids.length>0;}
  get editable(){
    return this.open&&!this.shop.saving&&!this.shop.dialog.classList.contains("bay-clean")&&!this.shop.checkout?.open;
  }
  get enabled(){return this.active&&this.editable;}
  // A tap places a single part in a free area, facing the camera. An explicit
  // drop always wins, including when another part is already nearby.
  defaultPoint(type){
    const s=this.shop,others=Object.values(s.renderer.ship.mounts||{});
    const step=TAU/OVNI_MOUNTS.length,y=s.pitch<-.12?-.21:.191;
    const preferred=s.yaw+step*({turbines:-2,crystals:0,sensors:2}[accessoryFamily(type)]);
    let best=-Infinity,at;
    for(let i=0;i<OVNI_MOUNTS.length;i++){
      const a=s.yaw+i*step,x=.93*Math.sin(a),z=.93*Math.cos(a);
      const gap=Math.min(.52,...others.map(m=>Math.hypot(x-m.root[0],y-m.root[1],z-m.root[2])));
      const score=gap+.075*Math.cos(a-preferred)+.018*Math.cos(a-s.yaw);
      if(score>best){best=score;at=[x,y,z].map(v=>Math.round(v*1000));}
    }
    return at;
  }
  add(type,at){
    if(!this.editable||!accessoryFamily(type))return;
    const s=this.shop,kit=s.draft.ovniKit||{},parts=this.parts;
    const id=OVNI_MOUNTS.find(key=>!Object.hasOwn(parts,key));
    if(!id)return;
    s.stopCamera();s.remember();
    const {accessory,...next}=kit;
    next.accessories={...parts,[id]:{type}};
    next.mountPoses={...kit.mountPoses,[id]:{at:at||this.defaultPoint(type)}};
    s.draft.ovniKit=next;
    this.id=id;this.wheel=null;s.decals.selected=-1;
    s.refreshFit();
  }
  remove(){
    if(!this.enabled||this.drag)return;
    const s=this.shop,ids=this.ids,items={...this.parts};
    if(!items[this.id])return;
    const {accessory,...next}=s.draft.ovniKit;
    delete items[this.id];
    if(Object.keys(items).length)next.accessories=items;else delete next.accessories;
    trimAccessory(next);
    s.remember();s.draft.ovniKit=next;s.decals.selected=-1;
    this.id=ids[ids.indexOf(this.id)-1]||ids[1]||OVNI_MOUNTS[0];
    this.wheel=null;s.refreshFit();
  }
  step(dir){
    const ids=this.ids;
    if(ids.length)this.select(ids[(ids.indexOf(this.id)+dir+ids.length)%ids.length]);
  }
  atScreen(x,y){
    const b=this.shop.bench.getBoundingClientRect();
    const hit=this.shop.pickSurface({clientX:x+b.left,clientY:y+b.top},true);
    return hit?.point?.map(v=>Math.round(v*1000));
  }
  bindAdd(button){
    const s=this.shop,type=button.dataset.accessory;
    let start=null,dragged=false;
    button.addEventListener("pointerdown",e=>{
      if(!this.editable||this.drag||!e.isPrimary||e.button!==0)return;
      s.stopCamera();dragged=false;
      start={pointer:e.pointerId,x:e.clientX,y:e.clientY};
      button.setPointerCapture(e.pointerId);
    });
    button.addEventListener("pointermove",e=>{
      if(!start||e.pointerId!==start.pointer||!this.editable)return;
      if(!dragged&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<6)return;
      dragged=true;
      const b=s.bench.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
      this.target.hidden=false;
      this.target.classList.toggle("on-hull",!!this.atScreen(x,y));
      this.target.style.transform="translate("+x+"px,"+y+"px) translate(-50%,-50%)";
    });
    const end=e=>{
      if(!start||e.pointerId!==start.pointer)return;
      start=null;this.target.hidden=true;
      if(e.type!=="pointerup"||!this.editable)return;
      // Some touch browsers suppress the click immediately after a drag.
      // End taps and drops here once, leaving click for keyboard activation.
      if(!dragged)return this.add(type);
      const b=s.bench.getBoundingClientRect();
      const at=this.atScreen(e.clientX-b.left,e.clientY-b.top);
      if(at)this.add(type,at);
    };
    for(const name of ["pointerup","pointercancel","lostpointercapture"])button.addEventListener(name,end);
    button.onclick=e=>{if(!e.detail&&!e.pointerType)this.add(type);};
  }
  get pose(){return this.shop.draft.ovniKit?.mountPoses?.[this.id]||{};}
  pick(e){
    const s=this.shop,hit=s.pickSurface(e);
    return hit?.part==="accessory"?s.renderer.ship.zones[hit.zone]?.mount:null;
  }
  select(id){
    if(!this.enabled||this.id===id||!this.ids.includes(id))return;
    this.id=id;this.wheel=null;this.sync();
  }
  nudge(key,dx,group){
    this.update({[key]:(this.pose[key]||0)+dx},group);
  }
  update(changes,group,reset=false){
    if(!this.enabled)return;
    const s=this.shop,kit=s.draft.ovniKit,poses={...kit.mountPoses};
    const pose=reset?(this.pose.at?{at:this.pose.at}:{}):{...this.pose};
    for(const [key,x] of Object.entries(changes)){
      if(key==="at"){
        delete pose.orbit;delete pose.reach;pose.at=x.slice();continue;
      }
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
      const grip=this.project(frame.root);
      this.drag={node,pointer:e.pointerId,id,x:e.clientX,y:e.clientY,
        grip,pose:this.pose,initial:s.draft.ovniKit};
      node.setPointerCapture(e.pointerId);
    },true);
    node.addEventListener("pointermove",e=>{
      const d=this.drag;
      if(d?.node!==node||d.pointer!==e.pointerId||d.id!==this.id||!this.enabled)return;
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(!d.started&&Math.hypot(dx,dy)<3)return;
      if(key)this.update({[key]:(d.pose[key]||0)+dx*.8-dy*.6},d);
      else{
        // Keep the initial offset for small nudges. For a long drag the
        // pointer itself becomes the desired contact point.
        const b=s.bench.getBoundingClientRect(),offset=Math.hypot(d.x-b.left-d.grip.x,d.y-b.top-d.grip.y);
        const weight=Math.min(1,Math.hypot(dx,dy)/Math.max(70,offset+20));
        const x=mix(d.grip.x+dx,e.clientX-b.left,weight),y=mix(d.grip.y+dy,e.clientY-b.top,weight);
        const at=this.atScreen(x,y)||this.atScreen(d.grip.x+dx,d.grip.y+dy);
        if(at)this.update({at},d);
      }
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
    this.reset.disabled=!Object.keys(pose).some(k=>k!=="at");
  }
  sync(){
    const ids=this.ids,visible=this.active;
    this.bar.hidden=!this.open;
    this.bar.classList.toggle("empty",!visible);
    this.shop.dialog.classList.toggle("editing-accessory",this.open);
    if(this.open){
      const full=ids.length===OVNI_MOUNTS.length;
      this.hint.textContent=full?"Limite de "+ids.length+" peças. Remova uma para adicionar outra.":"Toque para adicionar ou arraste para a nave.";
      for(const button of this.catalog)button.disabled=full;
      this.shop.bench.querySelector(".bay-tip").textContent=visible?"Arraste a peça ou o número para mover.":"Arraste o cenário para girar a câmera.";
    }
    if(!visible){
      this.drag=this.wheel=null;this.target.hidden=true;
      for(const {pin} of this.pins)pin.hidden=true;
      return;
    }
    if(!ids.includes(this.id))this.id=ids[0];
    for(const {id,pin} of this.pins){
      pin.hidden=!ids.includes(id);
      pin.setAttribute("aria-pressed",String(this.id===id));
    }
    const n=OVNI_MOUNTS.indexOf(this.id)+1;
    const type=this.parts[this.id].type;
    this.caption.textContent=n+" · "+OVNI_OPTIONS.accessory.find(p=>p.id===type).name;
    this.prev.disabled=this.next.disabled=ids.length===1;
    this.reset.setAttribute("aria-label","Restaurar ajustes da peça "+n);
    this.trash.setAttribute("aria-label","Remover peça "+n);
    this.syncValues();
  }
  placePins(){
    if(!this.active)return;
    const {bench,camera}=this.shop;
    const center=this.project([0,.22,0]),placed=[];
    const {width,height,top,left}=bench.getBoundingClientRect(),panel=this.bar.getBoundingClientRect();
    const spacing=width<height?40:46,handles=[];
    for(const {id,pin} of this.pins){
      const mount=this.shop.renderer.ship.mounts?.[id];
      pin.hidden=!mount;
      if(mount)handles.push({pin,mount,...this.project(mount.grip)});
    }
    for(const {pin,mount,x,y,z} of handles){
      // Put the handles outside the optics and fan blades.
      const angle=Math.atan2(y-center.y,x-center.x);
      const distance=19+mount.scale*camera.focal*BAY_SHIP.size*.23/Math.max(1,-z);
      // Resolve collisions in slot order, so selecting a different number
      // never moves its neighbours or changes the actual attachment points.
      let px,py;
      search:for(let ring=0;ring<4;ring++)for(let j=0;j<12;j++){
        const a=angle+Math.ceil(j/2)*(j%2?1:-1)*TAU/12,r=distance+ring*spacing;
        px=limit(x+r*Math.cos(a),23,width-23);
        py=limit(y+r*Math.sin(a),px>panel.left-left-23?panel.bottom-top+23:23,height-23);
        if(placed.some(p=>Math.hypot(px-p.x,py-p.y)<spacing))continue;
        if(ring<2&&handles.some(p=>p.pin!==pin&&Math.hypot(px-p.x,py-p.y)<spacing))continue;
        break search;
      }
      placed.push({x:px,y:py});
      pin.style.transform="translate("+px+"px,"+py+"px) translate(-50%,-50%)";
      pin.style.setProperty("--link",Math.max(0,Math.hypot(x-px,y-py)*.55)+"px");
      pin.style.setProperty("--angle",Math.atan2(y-py,x-px)+"rad");
    }
  }
}
