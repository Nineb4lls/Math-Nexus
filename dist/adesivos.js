"use strict";

// An original set of racing graphics. The picker, hit testing and both
// renderers all use the same transparent artwork, including its outline.
const ShipDecals=(()=>{
  const designs=new Map(DECAL_DESIGNS.map(item=>[item.id,item]));
  const palette=new Map(),pixels=new WeakMap();
  function artwork({id,color}){
    const key=id+(color||"");
    if(palette.has(key))return palette.get(key);
    const design=designs.get(id),ink=color||design.color;
    const canvas=document.createElement("canvas");
    canvas.width=512;canvas.height=256;
    const ctx=canvas.getContext("2d");
    ctx.scale(2.56,2.56);
    ctx.lineJoin="round";ctx.lineCap="round";
    const navy="#101831",white="#fffef1";
    const path=(d,fill,stroke,width=2)=>{
      const p=new Path2D(d);
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke(p);}
      if(fill){ctx.fillStyle=fill;ctx.fill(p);}
    };
    const badge=(d,fill)=>{
      path(d,null,white,7);
      path(d,fill,navy,4);
    };
    const star=(x,y,r)=>{
      let d="";
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5-Math.PI/2,b=(i%2?.43:1)*r;
        d+=(i?"L":"M")+(x+b*Math.cos(a))+" "+(y+b*Math.sin(a))+" ";
      }
      return d+"Z";
    };
    switch(id){
      case "fire":
        badge("M6 58 C48 60 39 32 83 42 Q69 31 34 23 C86 13 91 36 118 29 Q110 19 87 9 C142 4 159 40 179 27 Q177 35 168 39 C198 38 204 73 166 83 C138 92 113 74 84 89 Q87 77 102 71 C70 63 62 92 20 82 Q50 75 52 62 Q22 71 6 58Z","#ed3032");
        path("M45 53 C76 37 92 62 123 47 L90 25 Q128 29 144 44 L136 24 Q156 49 175 46 C201 52 174 85 147 75 Q120 65 103 79 L115 65 Q87 54 61 69 L79 54Z","#ff9120");
        path("M102 55 Q133 57 140 47 L161 58 L156 45 Q194 55 166 68 Q142 71 125 61Z","#ffe653");
        path("M134 58 Q183 56 164 65Z",white);
        break;
      case "bolt":
        badge("M12 57 L102 9 H160 L108 40 L191 30 L73 92 L106 56 L40 80 L70 54Z",ink);
        path("M33 51 L106 14 H140 L82 27Z M129 45 L172 37 L110 69Z","#ffffffa6");
        path("M14 77 L46 64 L28 78Z M160 12 H186 L153 25Z",navy);
        break;
      case "dragon":
        // Swept horns, a curling tail, open jaw and a cut-out eye.
        badge("M6 77 Q33 24 82 49 C102 59 117 75 136 63 Q128 50 114 48 L75 44 L88 37 L43 19 L92 25 L72 9 L122 26 L110 6 L154 29 L181 21 L168 38 L194 47 L185 64 L174 57 L168 64 L151 52 L143 54 L153 68 L178 70 L159 81 L146 76 Q133 97 102 88 Q110 85 108 79 L85 87 L89 76 L60 78 L72 67 Q36 53 6 77Z",ink);
        path("M58 27 L110 36 L94 39Z M95 20 L130 34 L117 34Z M127 21 L148 33 L142 36Z M174 45 L188 48 L182 52Z",navy);
        path("M120 36 L163 39 L153 48 L140 45Z",navy);
        path("M140 40 L156 41 L151 45Z","#ff4d30");
        path("M31 59 Q59 42 88 57 T133 72 Q117 83 87 64 T31 59Z",navy);
        path("M100 46 L120 41 L133 49Z M138 58 L144 70 L132 76Z",navy);
        break;
      case "race":
        ctx.transform(1,0,-.36,1,18,0);
        path("M27 10 H172 V90 H27Z",navy,white,4);
        for(let r=0;r<4;r++)for(let c=r%2;c<8;c+=2){
          ctx.fillStyle=white;ctx.fillRect(28+c*18,11+r*19.5,18,19.5);
        }
        path("M20 11 H25 V89 H20Z M175 11 H180 V89 H175Z","#ff4052");
        break;
      case "rally":
        badge("M25 7 H192 L173 93 H7Z",navy);
        path("M28 14 H183 L181 23 H26Z","#fe314b");
        path("M28 80 L37 36 L46 29 H94 L101 36 L93 78 L83 86 H34Z",ink);
        path("M51 73 L57 42 H78 L72 73Z",navy);
        path("M111 29 H170 L167 45 L130 86 H104 L146 42 H108Z",ink);
        break;
      case "claw":
        for(const [x,y] of [[0,6],[48,0],[97,-5]]){
          ctx.save();ctx.translate(x,y);
          badge("M9 87 L32 54 L27 54 L64 19 L91 12 L60 38 L68 36 L43 60 L47 62Z",ink);
          ctx.restore();
        }
        break;
      case "single": case "double": case "triple":{
        const count={single:1,double:2,triple:3}[id],h=(84-(count-1)*10)/count;
        for(let i=0;i<count;i++){
          const y=8+i*(h+10);
          path("M5 "+y+" H195 v"+h+" H5Z",ink,navy,3);
        }
        break;
      }
      case "comet":
        path("M6 55 L135 42 L122 56 Z M32 81 L130 59 L135 68Z M43 23 L127 32 L122 39Z",ink,navy,3);
        badge(star(149,50,45),ink);
        path(star(149,50,20),white);
        path(star(77,15,10),white,navy,2);
        break;
      case "wings":
        badge("M6 12 L78 24 L100 39 L122 24 L194 12 L174 35 L135 42 L163 44 L144 60 L115 65 L130 67 L100 92 L70 67 L85 65 L56 60 L37 44 L65 42 L26 35Z",ink);
        path("M27 22 L76 33 L100 53 L124 33 L173 22 L128 42 L100 73 L72 42Z",navy);
        path("M82 33 L100 12 L119 33 L100 45Z",white,navy,4);
        break;
      case "orbit":
        badge("M56 50 A44 42 0 1 0 144 50 A44 42 0 1 0 56 50Z","#8853fe");
        path("M59 47 Q74 0 129 26 Q89 20 65 54Z","#65ddff");
        path("M65 29 Q-43 99 106 61 Q247 20 134 26 L139 34 Q216 31 108 50 Q23 79 60 40Z","#ffce41",navy,3);
        path("M85 78 L108 76 L136 56 Q123 90 85 78Z","#45259c");
        path(star(161,78,15),white,navy,2);
        break;
    }
    if(palette.size>=36)palette.delete(palette.keys().next().value);
    palette.set(key,canvas);
    return canvas;
  }
  function texels(canvas){
    if(!pixels.has(canvas)){
      const w=canvas.width,h=canvas.height;
      pixels.set(canvas,{w,h,pixels:canvas.getContext("2d").getImageData(0,0,w,h).data});
    }
    return pixels.get(canvas);
  }

  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const blend=(a,b,x,y)=>[a[0]*x+b[0]*y,a[1]*x+b[1]*y,a[2]*x+b[2]*y];
  const project=(axes,p)=>axes.map(axis=>vdot(p,axis));
  const meshes=new WeakMap();
  function slot(model,zone){
    const part=model.zones[zone]?.part||"body";
    if(model.belt)return model.zones[zone]?.blade||(part==="cockpit"||part==="engine"?part:"body");
    if(part!=="wings")return part;
    return zone===model.zones.findIndex(z=>z.part==="wings")?"leftWing":"rightWing";
  }
  // The attachment coordinates follow the individual wing even after banking,
  // mirroring or resizing it. The two detail levels need not share triangles.
  function surface(model,outfit,part){
    let parts=meshes.get(model);
    if(!parts){parts=new Map();meshes.set(model,parts);}
    const blade=model.blades?.[part];
    if(parts.has(part)&&parts.get(part).rotation===blade?.rotation)return parts.get(part);
    const side=part==="leftWing"?-1:part==="rightWing"?1:0;
    const axes=[[1,0,0],[0,1,0],[0,0,1]];
    const pose=side&&wingPose(outfit);
    const basis=blade?axes.map(axis=>apply3(blade.rotation,axis)):side?axes.map(axis=>pose(axis,side,true)):axes;
    const {vertices:v,indices:idx}=model.hull;
    const index=new Map(),points=[],triangles=[],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    function vertex(i){
      if(index.has(i))return index.get(i);
      const p=VERTEX_SIZE*i,xyz=project(basis,v.subarray(p,p+3));
      for(let k=0;k<3;k++){min[k]=Math.min(min[k],xyz[k]);max[k]=Math.max(max[k],xyz[k]);}
      const j=points.length;
      points.push({p,xyz,n:unit(project(basis,v.subarray(p+3,p+6)))});
      index.set(i,j);return j;
    }
    for(let z=-1;z<model.zones.length;z++){
      if(slot(model,z)!==part)continue;
      const start=model.zones[z]?.start||0,end=model.zones[z+1]?.start??idx.length;
      for(let i=start;i<end;i+=3)triangles.push([vertex(idx[i]),vertex(idx[i+1]),vertex(idx[i+2])]);
    }
    // Earlier OVNI stamps used the full, unadjusted silhouette as their
    // coordinate range. Retain that range without binding paint on the deck
    // to moving wings.
    if(part==="body"&&model.blades)for(const {index,source} of Object.values(model.blades)){
      const {place}=ovniBladeFrame(index);
      for(let j=0;j<source.length;j+=VERTEX_SIZE){
        const q=place(source.subarray(j,j+3));
        for(let k=0;k<3;k++){min[k]=Math.min(min[k],q[k]);max[k]=Math.max(max[k],q[k]);}
      }
    }
    const span=max.map((x,i)=>Math.max(1e-6,x-min[i]));
    const result={points,triangles,basis,min,span,rotation:blade?.rotation};
    parts.set(part,result);
    return result;
  }
  function anchor(model,outfit,hit){
    if(!hit||hit.part==="engine"||hit.part==="lights")return null;
    const part=slot(model,hit.zone);
    if(part==="engine")return null;
    const {basis,min,span}=surface(model,outfit,part);
    const p=project(basis,hit.point).map((x,i)=>Math.round(1000*Math.min(1,Math.max(0,(x-min[i])/span[i]))));
    const n=unit(project(basis,hit.normal)).map(x=>Math.round(1000*x));
    return {part,p,n};
  }
  // Find the closest point on a triangle, including its edges. This also
  // reattaches a stamp when the wearer replaces a part with another shape.
  function closest(p,a,b,c){
    const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a);
    const d1=vdot(ab,ap),d2=vdot(ac,ap);
    if(d1<=0&&d2<=0)return a;
    const bp=sub(p,b),d3=vdot(ab,bp),d4=vdot(ac,bp);
    if(d3>=0&&d4<=d3)return b;
    const z=d1*d4-d3*d2;
    if(z<=0&&d1>=0&&d3<=0)return blend(a,ab,1,d1/(d1-d3||1));
    const cp=sub(p,c),d5=vdot(ab,cp),d6=vdot(ac,cp);
    if(d6>=0&&d5<=d6)return c;
    const y=d5*d2-d1*d6;
    if(y<=0&&d2>=0&&d6<=0)return blend(a,ac,1,d2/(d2-d6||1));
    const x=d3*d6-d5*d4;
    if(x<=0&&d4>=d3&&d5>=d6)return blend(b,sub(c,b),1,(d4-d3)/(d4-d3+d5-d6||1));
    const sum=x+y+z||1;
    return blend(a,blend(ab,ac,y,z),1,1/sum);
  }
  // Intersect a line through the tap with the nearby surface. Only continuous
  // sections count, so a gap between two tail fins cannot increase the size.
  function section(triangles,axis){
    const cross=1-axis,intervals=[];
    for(const tri of triangles){
      let lo=Infinity,hi=-Infinity;
      for(let i=0;i<3;i++){
        const a=tri[i],b=tri[(i+1)%3];
        if(a[cross]*b[cross]>0)continue;
        const t=a[cross]/(a[cross]-b[cross]||1);
        const q=a[axis]+t*(b[axis]-a[axis]);
        lo=Math.min(lo,q);hi=Math.max(hi,q);
      }
      if(hi>=lo)intervals.push([lo,hi]);
    }
    let lo=0,hi=-Infinity;
    for(const [a,b] of intervals.sort((a,b)=>a[0]-b[0])){
      if(a>hi+.008){
        if(a>.008)break;
        lo=a;hi=b;
      }else hi=Math.max(hi,b);
    }
    if(hi<-.008)return 0;
    return Math.min(hi-lo,Math.max(.035,2.2*Math.min(-lo,hi)));
  }
  function patch(model,outfit,decal){
    const {points,triangles,min,span,basis}=surface(model,outfit,decal.part);
    const design=designs.get(decal.id),target=decal.p.map((q,i)=>min[i]+span[i]*q/1000);
    let origin,normal=unit(decal.n),best=Infinity,nearest;
    for(const [i,j,k] of triangles){
      const a=points[i],b=points[j],c=points[k];
      const facing=(vdot(normal,a.n)+vdot(normal,b.n)+vdot(normal,c.n))/3;
      const point=closest(target,a.xyz,b.xyz,c.xyz);
      const d=sub(target,point),score=vdot(d,d)+.003*Math.max(0,.65-facing);
      if(score<best){best=score;origin=point;nearest=[a,b,c];}
      if(best<1e-9)break;
    }
    if(!origin)return null;
    if(best>.0001)normal=unit(nearest[0].n.map((q,i)=>q+nearest[1].n[i]+nearest[2].n[i]));
    const along=Math.abs(normal[1])>.68?
      unit(blend([1,0,0],normal,1,-normal[0])):unit(vcross([0,1,0],normal));
    const across=unit(vcross(normal,along));
    const angle=decal.angle*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
    const right=blend(along,across,cs,-sn),up=blend(along,across,sn,cs);
    const plane=points.map(({xyz,n,p})=>{
      const d=sub(xyz,origin);
      return [vdot(d,right),vdot(d,up),vdot(d,normal),vdot(n,normal),p];
    });
    const visible=[];
    for(const [i,j,k] of triangles){
      const a=plane[i],b=plane[j],c=plane[k];
      if(model.belt&&Math.max(a[2],b[2],c[2])<-.155)continue;
      if(a[3]+b[3]+c[3]<.34||Math.max(a[2],b[2],c[2])<-.34||Math.min(a[2],b[2],c[2])>.11)continue;
      visible.push([a,b,c]);
    }
    const aspect=design.aspect,acrossX=section(visible,0),acrossY=section(visible,1);
    const blade=model.blades?.[decal.part];
    const cap=blade ? .46*blade.scale : model.belt ? (decal.part==="body" ? .84 : .64) :
      decal.part==="body"?1.32:decal.part==="cockpit"?.85:decal.part==="nose"?.46:decal.part==="fin"?.64:1.06;
    const reach=Math.max(.12,Math.min(cap,acrossX,acrossY*aspect));
    const width=reach*(aspect>=3?.98:.85)*decal.scale/100,height=width/aspect;
    const uv=p=>[.5+(decal.flip?-p[0]:p[0])/width,.5-p[1]/height];
    const mesh=new MeshBuilder(),seen=new Map(),v=model.hull.vertices;
    for(const tri of visible){
      if(tri.every(p=>p[0]<-width/2)||tri.every(p=>p[0]>width/2)||
        tri.every(p=>p[1]<-height/2)||tri.every(p=>p[1]>height/2)||
        tri.every(p=>Math.abs(p[2])>Math.max(.05,width*.42)))continue;
      for(const p of tri){
        const i=p[4];
        if(!seen.has(i)){
          seen.set(i,mesh.vertices.length/VERTEX_SIZE);
          // Identical positions allow a depth-equal overlay without a floating quad.
          mesh.vertices.push(...v.subarray(i,i+6),...uv(p),1,1,1,.26);
        }
        mesh.indices.push(seen.get(i));
      }
    }
    if(!mesh.indices.length)return null;
    return {mesh:mesh.finish(),width,height,part:decal.part,
      contains(hit){
        const d=sub(project(basis,hit.point),origin);
        if(vdot(project(basis,hit.normal),normal)<.1||Math.abs(vdot(d,normal))>width*.45)return false;
        const [u,v]=uv([vdot(d,right),vdot(d,up)]);
        if(u<0||u>=1||v<0||v>=1)return false;
        // Touching a gap between stripes or the hollow center of a badge
        // should select it instead of stacking another copy in the same spot.
        if(decal.id==="single"||decal.id==="double"||decal.id==="triple")return true;
        if(Math.abs(u-.5)<.14&&Math.abs(v-.5)<.18)return true;
        const img=texels(artwork(decal));
        return img.pixels[4*(Math.floor(v*img.h)*img.w+Math.floor(u*img.w))+3]>30;
      }};
  }
  function find(model,hit){
    if(!hit||hit.part==="engine"||hit.part==="lights")return -1;
    const part=slot(model,hit.zone),list=model.decals||[];
    for(let i=list.length-1;i>=0;i--)if(list[i]?.part===part&&list[i].contains(hit))return i;
    return -1;
  }
  return {designs,artwork,texels,anchor,patch,find};
})();

class DecalEditor {
  constructor(shop,field,choices){
    this.shop=shop;
    this.buttons=new Map();
    this.selected=-1;
    this.colors=new Map();
    this.brush={id:"fire",angle:0,scale:100,flip:false};
    choices.className="decal-grid";
    const tools=document.createElement("section");
    tools.className="decal-tools";
    tools.innerHTML=`
      <div class="decal-actions">
        <label title="Cor do adesivo">Cor<input type="color" aria-label="Cor do adesivo"></label>
        <small>Cor fixa</small>
        <button type="button" data-tool="less" aria-label="Diminuir adesivo" title="Diminuir adesivo">−</button>
        <button type="button" data-tool="more" aria-label="Aumentar adesivo" title="Aumentar adesivo">+</button>
        <button type="button" data-tool="flip" aria-label="Espelhar adesivo" title="Espelhar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20 M8 6 2 18h6z M16 6l6 12h-6z"/></svg></button>
        <button type="button" data-tool="remove" aria-label="Retirar adesivo" title="Retirar adesivo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7m4-7v7"/></svg></button>
      </div>
      <label class="decal-angle">Girar
        <input type="range" min="0" max="359" step="1" value="0" aria-label="Girar adesivo">
        <b aria-hidden="true">0°</b>
      </label>
      <output aria-live="polite"></output>`;
    field.prepend(tools);
    this.hint=tools.querySelector("output");
    this.color=tools.querySelector("input[type=color]");
    this.fixed=tools.querySelector("small");
    this.color.onchange=()=>this.edit("color",this.color.value);
    this.angle=tools.querySelector("input[type=range]");
    this.degrees=tools.querySelector(".decal-angle b");
    this.angle.oninput=()=>this.rotateTo(this.angle.valueAsNumber);
    this.angle.onchange=this.angle.onblur=this.angle.onpointercancel=()=>{this.rotation=null;};
    this.tools={};
    for(const button of tools.querySelectorAll("button")){
      const key=button.dataset.tool;
      this.tools[key]=button;
      button.onclick=()=>this.edit(key);
    }
    for(const design of DECAL_DESIGNS){
      const button=document.createElement("button"),pic=document.createElement("canvas");
      button.type="button";button.title=design.name;
      pic.width=180;pic.height=84;pic.setAttribute("aria-hidden","true");
      const badge=document.createElement("small");
      badge.className="part-price";
      button.append(pic,document.createTextNode(design.name),badge);
      shop.offers.push({part:"decals",item:design,badge,input:button,label:button});
      button.onclick=()=>{
        if(shop.saving)return;
        this.rotation=null;
        this.selected=-1;
        this.brush={id:design.id,angle:0,scale:100,flip:false};
        if(design.color)this.brush.color=this.colors.get(design.id)||design.color;
        this.sync();
      };
      this.buttons.set(design.id,{button,pic});choices.append(button);
    }
  }
  get list(){
    const d=this.shop.draft;
    return (d.model==="ovni"?d.ovniKit?.decals:d.decals)||[];
  }
  withDecals(next){
    const d=this.shop.draft,disc=d.model==="ovni",target={...(disc?d.ovniKit:d)};
    if(next.length)target.decals=next;
    else delete target.decals;
    return disc?{...d,ovniKit:target}:target;
  }
  sync(message){
    const d=this.brush,chosen=this.list[this.selected];
    if(!chosen||chosen.id!==d.id)this.selected=-1;
    for(const design of DECAL_DESIGNS){
      const {button,pic}=this.buttons.get(design.id);
      const active=design.id===d.id;
      button.setAttribute("aria-pressed",String(active));
      const color=active?d.color:this.colors.get(design.id)||design.color;
      const angle=active?d.angle:0,flip=active&&d.flip;
      const preview=[color,angle,flip].join("/");
      if(pic.dataset.preview!==preview){
        // Fit the rotated artwork inside the canvas, leaving the caption clear.
        const rad=angle*Math.PI/180,c=Math.abs(Math.cos(rad)),s=Math.abs(Math.sin(rad));
        const h=Math.min((pic.width-6)/(design.aspect*c+s),(pic.height-4)/(design.aspect*s+c));
        const w=h*design.aspect,ctx=pic.getContext("2d");
        ctx.clearRect(0,0,pic.width,pic.height);
        ctx.save();
        ctx.translate(pic.width/2,pic.height/2);
        ctx.rotate(rad);
        if(flip)ctx.scale(-1,1);
        ctx.drawImage(ShipDecals.artwork({id:design.id,color}),-w/2,-h/2,w,h);
        ctx.restore();
        pic.dataset.preview=preview;
      }
    }
    this.color.parentElement.hidden=!d.color;this.fixed.hidden=!!d.color;
    if(d.color)this.color.value=d.color;
    this.angle.value=d.angle;
    this.degrees.textContent=d.angle+"°";
    this.angle.setAttribute("aria-valuetext",d.angle+(d.angle===1?" grau":" graus"));
    this.tools.remove.disabled=this.selected<0;
    this.tools.less.disabled=d.scale<=40;this.tools.more.disabled=d.scale>=200;
    this.tools.flip.setAttribute("aria-pressed",String(d.flip));
    const name=ShipDecals.designs.get(d.id).name;
    const current=this.shop.currentTab;
    if(current?.part==="decals")current.value.textContent=name+" · "+this.list.length+"/"+DECAL_LIMIT;
    const mouse=matchMedia("(any-hover: hover)").matches;
    const hint=this.selected<0?
      (mouse?"Passe o mouse na nave e clique para colar.":"Toque na nave para colar ou no adesivo para editar."):
      (mouse?"Arraste para mover. Role o mouse sobre o adesivo para girar.":"Arraste o adesivo para mover. Use a barra para girar.");
    if(this.hint.textContent!==(message||hint))this.hint.textContent=message||hint;
  }
  select(index){
    const d=this.list[index];
    if(!d)return;
    this.rotation=null;
    this.selected=index;
    this.brush={id:d.id,angle:d.angle,scale:d.scale,flip:d.flip};
    if(d.color)this.brush.color=d.color;
    this.sync();
  }
  commit(next,index){
    this.rotation=null;
    this.shop.remember();
    this.selected=index;
    this.shop.draft=this.withDecals(next);
    this.shop.refreshFit();
  }
  edit(tool,value){
    if(this.shop.saving||this.shop.phase!=="edit")return;
    const i=this.selected;
    if(tool==="remove"){
      if(i>=0)this.commit(this.list.filter((_,j)=>j!==i),-1);
      return;
    }
    const b=this.brush;
    if(tool==="color"&&b.color){
      b.color=value;this.colors.set(b.id,value);
    }else if(tool==="less"||tool==="more")b.scale=limit(b.scale+(tool==="more"?20:-20),40,200);
    else if(tool==="flip")b.flip=!b.flip;
    else return;
    if(i>=0)this.commit(this.list.map((item,j)=>j===i?{...item,...b}:item),i);
    else this.sync();
    if(tool==="more"||tool==="less")this.hint.textContent="Tamanho ajustado para "+b.scale+"%.";
  }
  rotateTo(value,wheelTime=null){
    const shop=this.shop,index=this.selected,current=this.list[index];
    if(shop.phase!=="edit"||shop.saving||!Number.isFinite(value))return;
    const angle=(Math.round(value)%360+360)%360;
    if(angle===this.brush.angle)return;
    this.brush.angle=angle;
    if(!current){this.sync();return;}
    // A complete slider gesture or a burst of wheel events is one undo step.
    const last=this.rotation;
    const continued=last?.item===current&&(wheelTime===null?
      last.wheelTime===null:last.wheelTime!==null&&wheelTime-last.wheelTime<350);
    if(!continued)shop.remember();
    const item={...current,angle};
    shop.draft=this.withDecals(this.list.map((d,i)=>i===index?item:d));
    this.rotation={item,wheelTime};
    shop.queueFit();
  }
  hover(event){
    const shop=this.shop,renderer=shop.renderer;
    const hit=shop.pickSurface(event);
    const existing=ShipDecals.find(renderer.ship,hit)>=0;
    shop.bench.classList.toggle("over-decal",existing);
    const location=!existing&&this.list.length<DECAL_LIMIT&&ShipDecals.anchor(renderer.ship,shop.draft,hit);
    return renderer.setDecalPreview(location?{...this.brush,...location}:null);
  }
  move(index,location){
    return this.list.map((d,i)=>i===index?{...d,...location}:d);
  }
  preview(index,event){
    const shop=this.shop,location=ShipDecals.anchor(shop.renderer.ship,shop.draft,shop.pickSurface(event));
    shop.renderer.setShuttle(location?this.withDecals(this.move(index,location)):shop.draft);
  }
  drop(index,event){
    const shop=this.shop;
    shop.renderer.setShuttle(shop.draft);
    if(!event||shop.phase!=="edit"||shop.saving)return;
    const hit=shop.pickSurface(event);
    if(!hit)return;
    const location=ShipDecals.anchor(shop.renderer.ship,shop.draft,hit);
    if(!location){this.sync(hit.part==="lights"?"Escolha o disco ou a cabine para colar.":"Os propulsores não aceitam adesivos. Escolha outra parte.");return;}
    if(index>=0){
      this.commit(this.move(index,location),index);
    }else if(this.list.length<DECAL_LIMIT){
      this.commit([...this.list,{...this.brush,...location}],this.list.length);
    }else this.sync("Limite de "+DECAL_LIMIT+" adesivos. Selecione um para retirar.");
  }
}
