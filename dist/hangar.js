"use strict";

// Metres in the workshop. The pad, service stands and shuttle share this frame.
const BAY_SHIP={position:[0,.93,0],size:1.36};
const BAY_KEY=unit([-.46,.84,.30]);
const BAY_FINISH={
  rock:[.42,.405,.393,-1], floor:[.23,.263,.284,.08], pad:[.345,.385,.397,.83],
  iron:[.19,.22,.24,.22], edge:[.48,.51,.51,.43], black:[.074,.093,.109,.12],
  ochre:[.76,.46,.20,.21], stripe:[.79,.63,.39,.18], teal:[.23,.37,.38,.25],
  pale:[.79,.79,.70,.28], amber:[1,.74,.40,2], lamp:[.82,.93,.93,2]
};

function bayGeometry(){
  const mesh=new MeshBuilder(),p=BAY_FINISH,random=generator(814),feet=[];
  let origin=[0,0],yaw=0;
  const point=([x,y,z])=>[origin[0]+Math.cos(yaw)*x+Math.sin(yaw)*z,y,origin[1]-Math.sin(yaw)*x+Math.cos(yaw)*z];
  function place(x,z,angle,build){
    const previous=origin,turn=yaw,base=point([x,0,z]);
    origin=[base[0],base[2]];yaw+=angle;build();origin=previous;yaw=turn;
  }
  function tone(material,factor){return [material[0]*factor,material[1]*factor,material[2]*factor,material[3]];}
  function contact(x,z,rx,rz,strength){
    const [wx,,wz]=point([x,0,z]),sideways=Math.abs(Math.sin(yaw))>.5;
    feet.push([wx+.09,wz-.08,sideways?rz:rx,sideways?rx:rz,strength]);
  }
  function face(corners,material){
    const pts=corners.map(point),a=pts[0],b=pts[1],c=pts[2];
    const normal=unit(vcross(b.map((v,i)=>v-a[i]),c.map((v,i)=>v-a[i])));
    const first=mesh.vertices.length/VERTEX_SIZE;
    for(let i=0;i<pts.length;i++){
      const q=pts[i],local=corners[i];
      let uv;
      if(material[3]<0)uv=[local[0]*.18,local[1]*.27];
      else if(material===p.pad)uv=[.5+q[0]/4.68,.5+q[2]/4.68];
      else if(Math.abs(normal[1])>.75)uv=[q[0]*.37,q[2]*.46];
      else uv=[(Math.abs(normal[0])>Math.abs(normal[2])?q[2]:q[0])*.37,q[1]*.52];
      // Fixed lamps illuminate the rough stone from below, beside each bay.
      const warm=Math.min(1,.6/(1+.43*((q[0]+3.2)**2+(q[1]-2.5)**2+(q[2]+5.72)**2))+
        .92/(1+.34*((q[0]-4.4)**2+(q[1]-2.15)**2+(q[2]-2.4)**2))+
        .7/(1+.38*((q[0]+4.9)**2+(q[1]-2.4)**2+(q[2]-2.7)**2)));
      const day=.68/(1+.10*((q[0]-.65)**2+(q[1]-2.1)**2+(q[2]+6.15)**2));
      const diffuse=Math.max(0,vdot(normal,BAY_KEY)),up=Math.max(0,normal[1]);
      const base=.43+.47*diffuse+.14*up;
      const oc=material[3]<0?.77+.23*Math.min(1,Math.max(0,q[1])/.82):1;
      const lit=material[3]>1.5?material:[
        material[0]*oc*(base+.57*warm+.07*day),material[1]*oc*(base+.27*warm+.17*day),
        material[2]*oc*(base+.07*warm+.30*day+.045),material[3]];
      mesh.vertices.push(...q,...normal,...uv,...lit);
    }
    for(let i=1;i+1<pts.length;i++)mesh.indices.push(first,first+i,first+i+1);
  }
  function box(x,y,z,w,h,d,mat){
    const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h;
    if(Math.min(w,h,d)>.085){
      const bevel=Math.min(.042,w*.11,h*.14,d*.11);
      const loop=(inset,height)=>{
        const l=a+inset,r=b-inset,far=c+inset,near=e-inset,k=bevel*.80;
        return [[l+k,height,near],[r-k,height,near],[r,height,near-k],[r,height,far+k],
          [r-k,height,far],[l+k,height,far],[l,height,far+k],[l,height,near-k]];
      };
      const bottom=loop(0,y),shoulder=loop(0,t-bevel),top=loop(bevel*.68,t);
      for(let i=0;i<8;i++){
        const j=(i+1)%8;
        face([bottom[i],bottom[j],shoulder[j],shoulder[i]],mat);
        face([shoulder[i],shoulder[j],top[j],top[i]],tone(mat,1.08));
      }
      face(top,mat);
      if(y>.05)face(bottom.reverse(),mat);
      return;
    }
    face([[a,y,e],[b,y,e],[b,t,e],[a,t,e]],mat);
    face([[b,y,c],[a,y,c],[a,t,c],[b,t,c]],mat);
    face([[b,y,e],[b,y,c],[b,t,c],[b,t,e]],mat);
    face([[a,y,c],[a,y,e],[a,t,e],[a,t,c]],mat);
    face([[a,t,e],[b,t,e],[b,t,c],[a,t,c]],mat);
    if(y>.05)face([[a,y,c],[b,y,c],[b,y,e],[a,y,e]],mat);
  }
  function beam(a,b,r,mat,sides=8){
    const along=unit(b.map((v,i)=>v-a[i]));
    const side=unit(vcross(along,Math.abs(along[1])>.92?[0,0,1]:[0,1,0])),up=vcross(along,side);
    const rim=(v,i)=>v.map((n,k)=>n+r*(side[k]*Math.cos(TAU*i/sides)+up[k]*Math.sin(TAU*i/sides)));
    for(let i=0;i<sides;i++)face([rim(a,i),rim(a,i+1),rim(b,i+1),rim(b,i)],mat);
    face(Array.from({length:sides},(_,i)=>rim(b,i)),mat);
  }
  const polar=(r,y,t)=>[r*Math.cos(t),y,r*Math.sin(t)];
  function band(r0,y0,r1,y1,mat,n=64,start=0,end=TAU){
    for(let i=0;i<n;i++){
      const a=mix(start,end,i/n),b=mix(start,end,(i+1)/n);
      if(r0===0)face([[0,y0,0],polar(r1,y1,b),polar(r1,y1,a)],mat);
      else{
        const corners=[polar(r0,y0,a),polar(r0,y0,b),polar(r1,y1,b),polar(r1,y1,a)];
        face(r1<r0?corners.reverse():corners,mat);
      }
    }
  }
  // A grouted metal floor meets the rock and the recessed circular service pad.
  for(let x=-5;x<5;x++)for(let z=-5;z<5;z++){
    const x0=x*1.48,z0=z*1.48,x1=x0+1.48,z1=z0+1.48,g=.008;
    face([[x0,0,z1],[x1,0,z1],[x1,0,z0],[x0,0,z0]],p.black);
    const color=tone(p.floor,.90+.13*random());
    for(let i=0;i<5;i++)for(let j=0;j<5;j++){
      const l=mix(x0+g,x1-g,i/5),r=mix(x0+g,x1-g,(i+1)/5);
      const a=mix(z0+g,z1-g,j/5),b=mix(z0+g,z1-g,(j+1)/5);
      face([[l,.009,b],[r,.009,b],[r,.009,a],[l,.009,a]],color);
    }
  }
  band(2.79,.016,3.00,.016,p.black);
  for(let i=0;i<32;i++){
    const a=i*TAU/32;
    band(2.845,.020,2.925,.020,i%4===0?p.stripe:tone(p.ochre,.76),3,a+.01,a+.135);
  }
  band(2.76,.018,2.66,.16,p.iron,32);
  band(2.66,.16,2.63,.235,p.black,32);
  band(2.63,.235,2.55,.274,p.edge,32);
  band(2.55,.274,2.34,.274,p.iron,32);
  band(2.34,.274,2.32,.268,p.black);
  // Concentric strips provide enough samples for the contact shadow in software.
  for(let j=0;j<22;j++)band(j*2.32/22,.268,(j+1)*2.32/22,.268,p.pad);
  band(1.99,.272,2.005,.272,p.edge);
  for(let i=0;i<12;i++){
    const a=i*TAU/12;
    band(2.36,.277,2.52,.277,p.black,4,a-.096,a+.096);
    band(2.393,.281,2.478,.281,i%3===0?p.lamp:p.stripe,4,a-.067,a+.067);
    band(2.08,.271,2.28,.271,p.iron,1,a+.197,a+.205);
  }
  // A low maintenance cradle carries the hull at three rubber contact points.
  for(const [x,z] of [[-.68,-.34],[-.68,.34],[.42,0]]){
    box(x,.272,z,.33,.075,.29,p.black);
    box(x,.347,z,.19,.09,.17,p.ochre);
    box(x,.437,z,.11,.064,.11,p.edge);
    box(x,.501,z,.23,.078,.20,p.black);
  }
  for(const side of [-1,1]){
    beam([.83,.30,side*.45],[.53,.62,side*.15],.069,p.iron);
    box(.83,.275,side*.45,.30,.07,.21,p.ochre);
    box(.55,.59,side*.12,.22,.073,.20,p.black);
  }
  function stone(x0,x1,y0,y1,cols,rows){
    const points=[];
    for(let j=0;j<=rows;j++){
      const row=[];points.push(row);
      for(let i=0;i<=cols;i++){
        const x=mix(x0,x1,i/cols)+(i>0&&i<cols?(random()-.5)*(x1-x0)/cols*.59:0);
        const y=mix(y0,y1,j/rows)+(j>0&&j<rows?(random()-.5)*(y1-y0)/rows*.53:0);
        const relief=.14+.20*Math.sin(1.18*x+.72*y)+.14*Math.sin(x*.64-y*2.5)+.23*random();
        row.push([x,y,relief]);
      }
    }
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const a=points[j][i],b=points[j][i+1],c=points[j+1][i+1],d=points[j+1][i];
      const color=tone(p.rock,.86+.16*random());
      if((i+j)%2){face([a,b,c],color);face([a,c,d],tone(color,.96+.07*random()));}
      else{face([a,b,d],color);face([b,c,d],tone(color,.96+.07*random()));}
    }
  }
  // The opening is a real tunnel. Each metal bevel has its own depth.
  function portal(){
    const arch=(w,h,cut,z)=>[[-w,0,z],[-w,h-cut,z],[-w+cut,h,z],[w-cut,h,z],[w,h-cut,z],[w,0,z]];
    const rings=[arch(3.03,3.55,.73,.73),arch(2.94,3.48,.70,.90),arch(2.70,3.22,.66,.92),
      arch(2.63,3.14,.63,.78),arch(2.56,3.07,.61,-.68)];
    for(let r=0;r<rings.length-1;r++)for(let i=0;i<5;i++){
      const a=rings[r],b=rings[r+1];
      face([a[i],b[i],b[i+1],a[i+1]],[p.iron,p.edge,p.ochre,p.black][r]);
    }
    for(const s of [-1,1]){
      face([[s*3.05,2.78,.76],[s*3.05,3.58,.76],[s*2.19,3.58,.76]],p.iron);
      box(s*2.80,.65,.93,.09,.72,.06,p.black);box(s*2.80,.70,.98,.044,.60,.026,p.amber);
    }
    box(0,3.25,.95,1.18,.13,.13,p.black);box(0,3.275,1.022,.91,.063,.025,p.lamp);
    box(0,-.05,-.15,5.55,.082,3.0,p.iron);
    for(const s of [-1,1])for(let i=0;i<4;i++)box(s*2.48,.025,.7+i*.59,.045,.010,.35,p.pale);
  }
  function chest(x,z,w){
    contact(x,z,w*.66,.52,.62);
    for(const sx of [-1,1])for(const sz of [-1,1])box(x+sx*w*.37,.025,z+sz*.22,.12,.13,.12,p.black);
    box(x,.15,z,w,.80,.64,p.teal);
    box(x,.95,z,w+.07,.08,.71,p.edge);
    for(let i=0;i<4;i++){
      box(x,.21+i*.18,z+.333,w-.13,.155,.034,p.iron);
      box(x,.30+i*.18,z+.362,w*.55,.027,.038,p.edge);
    }
  }
  function cases(x,z){
    contact(x,z,.73,.53,.62);
    for(const [offset,bottom,w] of [[0,.02,.99],[.09,.60,.73]]){
      box(x+offset,bottom,z,w,.50,.70,tone(p.ochre,.71));
      box(x+offset,bottom+.46,z,w+.035,.065,.735,p.iron);
      for(const s of [-1,1])box(x+offset+s*w*.30,bottom+.02,z,.056,.48,.714,p.black);
    }
  }
  function bench(){
    contact(0,1.32,1.75,.62,.52);
    for(const x of [-1.38,1.38])for(const z of [.98,1.64])box(x,.03,z,.10,.97,.10,p.iron);
    box(0,.98,1.31,3.18,.12,.91,p.ochre);box(0,1.1,1.31,3.24,.075,.95,p.edge);
    box(-.72,.52,1.32,1.03,.46,.56,p.teal);
    box(-.72,.74,1.61,.79,.16,.035,p.iron);box(-.72,.85,1.65,.40,.029,.032,p.edge);
    box(0,.22,1.30,2.87,.045,.64,p.iron);
    // Vice, jaws and a handwheel on the worktop.
    box(.83,1.175,1.42,.45,.08,.37,p.black);box(.83,1.255,1.42,.33,.19,.26,p.teal);
    for(const x of [.69,.98])box(x,1.445,1.42,.075,.075,.30,p.edge);
    beam([.99,1.34,1.42],[1.19,1.34,1.42],.027,p.edge);
    beam([1.18,1.25,1.42],[1.18,1.43,1.42],.017,p.edge);
    box(-.62,1.176,1.12,.56,.19,.28,p.black);box(-.62,1.362,1.12,.46,.04,.21,p.stripe);
    beam([-.22,1.24,1.41],[.33,1.24,1.41],.064,p.edge,12);
  }
  function serviceTank(x,z){
    contact(x,z,.39,.36,.60);
    beam([x,.09,z],[x,1.13,z],.265,p.teal,16);
    beam([x,.15,z],[x,.22,z],.281,p.iron,16);beam([x,.87,z],[x,.93,z],.28,p.iron,16);
    beam([x,1.12,z],[x,1.18,z],.22,p.edge,16);beam([x,1.17,z],[x,1.27,z],.085,p.iron,12);
    beam([x,1.255,z],[x,1.30,z],.115,p.ochre,12);
  }
  function grate(x,z){
    box(x,.009,z,.67,.024,2.06,p.iron);box(x,.033,z,.55,.008,1.93,p.black);
    for(let i=-7;i<=7;i++)box(x,.041,z+i*.121,.48,.012,.032,p.edge);
  }
  for(const side of [-1,1]){grate(side*3.70,-1.1);grate(side*3.70,1.18);}
  for(let wall=0;wall<4;wall++){
    const angle=-wall*Math.PI/2;
    place(-6.5*Math.sin(angle),-6.5*Math.cos(angle),angle,()=>{
      if(wall===0){
        stone(-7.05,-2.73,-.2,5.52,5,7);stone(2.73,7.05,-.2,5.52,5,7);
        stone(-2.80,2.80,3.39,5.52,7,3);portal();cases(-4.10,1.18);chest(4.1,1.36,1.38);
      }else{
        stone(-7.05,7.05,-.20,5.52,17,7);
        if(wall===1){bench();cases(-3.23,1.19);}
        if(wall===2){chest(-2.1,1.34,1.48);cases(1.83,1.28);serviceTank(.37,1.13);serviceTank(.98,1.13);}
        if(wall===3){bench();chest(3.02,1.32,1.04);}
      }
      for(const x of [-3.39,3.39]){
        contact(x,.62,.39,.49,.52);
        box(x,.012,.62,.24,3.44,.34,p.iron);box(x-.002,.018,.66,.46,.25,.52,p.black);
        beam([x,3.34,.66],[x,4.58,1.45],.145,p.iron);
        box(x,2.40,.85,.39,.20,.26,p.black);box(x,2.43,.995,.28,.09,.056,p.amber);
      }
      if(wall!==0){
        for(const y of [2.66,2.79])beam([-3.42,y,.76],[3.42,y,.76],.042,p.iron);
        for(const x of [-1.85,.12,1.93])box(x,2.59,.76,.07,.30,.16,p.edge);
        box(0,2.46,.86,1.44,.13,.29,p.black);box(0,2.45,1.01,1.18,.053,.04,p.lamp);
      }
    });
  }
  for(let i=-3;i<=3;i++){
    box(i*2.04,4.85,0,.15,.22,13.3,p.iron);
    for(const s of [-1,1])box(i*2.04,4.83,s*3.8,.055,.03,.73,p.lamp);
  }
  for(let z=-3;z<3;z++)for(let x=-3;x<3;x++)
    box(x*2.4+1.2,5.10,z*2.4+1.2,2.4,.12,2.4,tone(p.rock,.68));
  // Stars lie well beyond the walls. The doorframe occludes them as the eye moves.
  for(let i=0;i<780;i++){
    const x=(random()-.5)*46,y=(random()-.40)*23,z=-22-random()*15;
    const r=.014+.041*random()**3,brightness=.47+.49*random();
    const color=[.88*brightness,.94*brightness,brightness,2];
    face([[x-r,y,z],[x,y-r,z],[x+r,y,z],[x,y+r,z]],color);
  }
  for(let i=0;i<mesh.vertices.length;i+=VERTEX_SIZE){
    const x=mesh.vertices[i],y=mesh.vertices[i+1],z=mesh.vertices[i+2];
    if(y!==.009)continue;
    let light=1;
    for(const [cx,cz,rx,rz,strength] of feet){
      const u=(x-cx)/rx,v=(z-cz)/rz;
      if(Math.abs(u)<2.3&&Math.abs(v)<2.3)light*=1-strength*Math.exp(-1.4*(u*u+v*v));
    }
    for(let channel=8;channel<=10;channel++)mesh.vertices[i+channel]*=light;
  }
  return mesh.finish();
}

function workshopCamera(yaw,pitch,w,h){
  const orientation=mul3(rotX(pitch),rotY(-yaw));
  const targetY=.82,distance=5.35;
  function eye(position){
    const result=apply3(orientation,[position[0]+.24,position[1]-targetY,position[2]]);
    result[2]-=distance;return result;
  }
  return {orientation,eye,focal:Math.min(w*.92,h*1.1),light:apply3(orientation,BAY_KEY)};
}

// Project the installed parts onto the deck from the work light. The wide,
// overhead silhouette adds contact shading beneath the landing cradle.
function workshopShadow(hull){
  const width=256,span=5.6,mask=document.createElement("canvas"),soft=document.createElement("canvas");
  mask.width=mask.height=soft.width=soft.height=width;
  const ink=mask.getContext("2d"),out=soft.getContext("2d",{willReadFrequently:true});
  out.fillStyle="black";out.fillRect(0,0,width,width);
  function project(light,blur,opacity){
    const vertices=hull.vertices,indices=hull.indices,coords=new Float32Array(vertices.length/VERTEX_SIZE*2);
    for(let i=0,j=0;i<vertices.length;i+=VERTEX_SIZE,j+=2){
      const height=BAY_SHIP.position[1]+vertices[i+1]*BAY_SHIP.size-.268;
      coords[j]=width*(.5+(vertices[i]*BAY_SHIP.size-light[0]/light[1]*height)/span);
      coords[j+1]=width*(.5+(vertices[i+2]*BAY_SHIP.size-light[2]/light[1]*height)/span);
    }
    ink.clearRect(0,0,width,width);ink.beginPath();ink.fillStyle="white";
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i]*2,b=indices[i+1]*2,c=indices[i+2]*2;
      const area=(coords[b]-coords[a])*(coords[c+1]-coords[a+1])-(coords[c]-coords[a])*(coords[b+1]-coords[a+1]);
      if(area<.035)continue;
      ink.moveTo(coords[a],coords[a+1]);ink.lineTo(coords[b],coords[b+1]);ink.lineTo(coords[c],coords[c+1]);ink.closePath();
    }
    ink.fill();out.globalAlpha=opacity;out.filter="blur("+blur+"px)";out.drawImage(mask,0,0);
  }
  project([0,1,0],8,.65);project(BAY_KEY,4.1,.76);
  const rgba=out.getImageData(0,0,width,width).data,pixels=new Uint8Array(width*width);
  for(let i=0;i<pixels.length;i++)pixels[i]=rgba[i*4];
  return {width,span,pixels};
}
