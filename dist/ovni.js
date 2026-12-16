"use strict";

// Project the shoulder triangles into a small XZ grid. Only equipped discs
// need this lookup. Dragging a socket samples the same surface as the paint.
function ovniDeckHeight({vertices:v,indices:ix},start,end){
  const bins=new Map(),cell=n=>Math.floor((n+1.6)*16);
  for(let n=start;n<end;n+=3){
    const a=ix[n]*VERTEX_SIZE,b=ix[n+1]*VERTEX_SIZE,c=ix[n+2]*VERTEX_SIZE;
    const x=v[a],z=v[a+2],u=v[b]-x,w=v[b+2]-z,s=v[c]-x,t=v[c+2]-z;
    if(w*s-u*t<=1e-10)continue; // Keep only upward facing triangles.
    const l=cell(x+Math.min(0,u,s)),r=cell(x+Math.max(0,u,s));
    const f=cell(z+Math.min(0,w,t)),h=cell(z+Math.max(0,w,t));
    for(let j=f;j<=h;j++)for(let i=l;i<=r;i++){
      const key=64*j+i;
      if(!bins.has(key))bins.set(key,[]);
      bins.get(key).push(n);
    }
  }
  return (x,z)=>{
    for(const n of bins.get(64*cell(z)+cell(x))||[]){
      const a=ix[n]*VERTEX_SIZE,b=ix[n+1]*VERTEX_SIZE,c=ix[n+2]*VERTEX_SIZE;
      const u=v[b]-v[a],w=v[b+2]-v[a+2],s=v[c]-v[a],t=v[c+2]-v[a+2];
      const dx=x-v[a],dz=z-v[a+2],det=u*t-w*s;
      const p=(dx*t-dz*s)/det,q=(dz*u-dx*w)/det;
      if(p>=-1e-5&&q>=-1e-5&&p+q<=1.00001)return v[a+1]*(1-p-q)+v[b+1]*p+v[c+1]*q;
    }
    return .12;
  };
}

// Store a point in ship space, never a triangle index. The workshop, flight
// and low-detail meshes have different triangulation. A local search fits
// the socket to the current disc, canopy or underside in all three views.
function ovniSurface(model){
  const {vertices:v,indices:ix}=model.hull,S=VERTEX_SIZE;
  const bins=new Map(),cell=x=>Math.floor((x+1.6)*8);
  for(const [i,zone] of model.zones.entries()){
    if(zone.mount||zone.part==="mark")continue;
    const end=model.zones[i+1]?.start??ix.length;
    for(let n=zone.start;n<end;n+=3){
      const a=S*ix[n],b=S*ix[n+1],c=S*ix[n+2];
      const left=cell(Math.min(v[a],v[b],v[c])),right=cell(Math.max(v[a],v[b],v[c]));
      const near=cell(Math.min(v[a+2],v[b+2],v[c+2])),far=cell(Math.max(v[a+2],v[b+2],v[c+2]));
      for(let z=near;z<=far;z++)for(let x=left;x<=right;x++){
        const key=z*32+x;
        if(!bins.has(key))bins.set(key,[]);
        bins.get(key).push(n);
      }
    }
  }
  return point=>{
    const [x,y,z]=point,r=Math.hypot(x,z);
    // The light strip moves relative to the hull. Fit to its continuous
    // bearing rather than a specific lamp which would rotate away.
    const bandY=Math.max(-.089,Math.min(.025,y));
    let best=(r-1.216)**2+(y-bandY)**2;
    let normal=r?[x/r,0,z/r]:[1,0,0],root=[1.216*normal[0],bandY,1.216*normal[2]];
    const seen=new Set(),cx=cell(x),cz=cell(z);
    for(let ring=0;ring<5;ring++){
      for(let j=-ring;j<=ring;j++)for(let i=-ring;i<=ring;i++){
        if(Math.max(Math.abs(i),Math.abs(j))!==ring)continue;
        const faces=bins.get((cz+j)*32+cx+i);
        if(!faces)continue;
        for(const n of faces){
          if(seen.has(n))continue;
          seen.add(n);
          const a=ix[n]*S,b=ix[n+1]*S,c=ix[n+2]*S;
          const dy=y-Math.min(Math.max(y,Math.min(v[a+1],v[b+1],v[c+1])),Math.max(v[a+1],v[b+1],v[c+1]));
          if(dy*dy>best)continue;
          const u=v[b]-v[a],w=v[b+1]-v[a+1],t=v[b+2]-v[a+2];
          const l=v[c]-v[a],m=v[c+1]-v[a+1],h=v[c+2]-v[a+2];
          const dx=x-v[a],dz=z-v[a+2],ey=y-v[a+1];
          const uu=u*u+w*w+t*t,vv=l*l+m*m+h*h,uv=u*l+w*m+t*h;
          const du=dx*u+ey*w+dz*t,dv=dx*l+ey*m+dz*h,det=uu*vv-uv*uv;
          if(det<1e-16)continue;
          const p=(du*vv-dv*uv)/det,q=(dv*uu-du*uv)/det;
          const consider=(f,g)=>{
            const dist=(dx-u*f-l*g)**2+(ey-w*f-m*g)**2+(dz-t*f-h*g)**2;
            if(dist>=best)return;
            best=dist;
            const interp=k=>v[a+k]*(1-f-g)+v[b+k]*f+v[c+k]*g;
            root=[interp(0),interp(1),interp(2)];
            normal=unit([interp(3),interp(4),interp(5)]);
          };
          if(p>=0&&q>=0&&p+q<=1)consider(p,q);
          else{
            if(q<0)consider(Math.max(0,Math.min(1,du/uu)),0);
            if(p<0)consider(0,Math.max(0,Math.min(1,dv/vv)));
            if(p+q>1){
              const f=Math.max(0,Math.min(1,(du-dv+vv-uv)/(uu+vv-2*uv)));
              consider(f,1-f);
            }
          }
        }
      }
      if(best<(ring/8)**2)break;
    }
    const outward=[root[0],root[1]*2,root[2]];
    if(vdot(normal,normal)<.1)normal=unit(outward);
    if(vdot(normal,outward)<0)normal=normal.map(n=>-n);
    return {root,normal};
  };
}

function ovniSeat(mount,at,scale){
  const key=at.join(",")+":"+scale;
  if(mount.seat?.key===key)return mount.seat;
  const {root,normal}=mount.snap(at.map(x=>x/1000));
  const yaw=Math.atan2(normal[0],normal[2]);
  const basis=mul3(rotY(yaw),mul3(rotX(Math.acos(Math.min(1,Math.max(-1,normal[1])))),rotY(-yaw)));
  // Sample the perimeter once per relocation. Rounded edges and the dome
  // fall away from the tangent plane, so sink the rim by that local offset.
  const n=16,r=mount.radius*scale,dips=[];
  for(let i=0;i<n;i++){
    const a=TAU*i/n;
    const edge=apply3(basis,[r*Math.sin(a),0,r*Math.cos(a)]).map((v,j)=>root[j]+v);
    const contact=mount.snap(edge).root;
    const delta=vdot(normal,contact.map((v,j)=>v-edge[j]));
    dips.push(Math.min(.048*scale,Math.max(-.12*scale,delta)));
  }
  return mount.seat={key,root,basis,dips};
}

function ovniMountFrame(mount,pose={}){
  const deg=Math.PI/180;
  const {orbit=0,reach=0,tilt=0,direction=0,roll=0,size=0}=pose;
  const scale=1+size/100,angle=mount.azimuth+orbit*deg;
  const travel=Math.min(.14,.265-mount.radius*scale);
  const radius=.91+travel*reach/100;
  const x=Math.sin(angle)*radius,z=Math.cos(angle)*radius;
  const seat=pose.at?ovniSeat(mount,pose.at,scale):null;
  const root=seat?.root||[x,mount.height(x,z),z],basis=seat?.basis||IDENTITY3;
  const pivot=root.map((v,i)=>v+basis[3+i]*mount.lift*scale);
  const gem=mount.family==="crystals";
  const yaw=(gem?(seat?Math.atan2(root[0],root[2]):angle):orbit*deg+mount.toe)+direction*deg;
  const bank=gem?rotY(roll*deg):rotZ(roll*deg);
  const rotation=mul3(basis,mul3(rotY(yaw),mul3(rotX(-mount.pitch-tilt*deg),bank)));
  const place=p=>apply3(rotation,p).map((v,i)=>pivot[i]+v*scale);
  return {root,pivot,rotation,scale,place,grip:place(mount.handle),seat};
}

function positionOvniMounts(model,poses){
  const changed=[];
  for(const mount of Object.values(model.mounts)){
    const pose=poses?.[mount.id],signature=JSON.stringify(pose||{});
    if(mount.signature===signature)continue;
    const {root,pivot,rotation,scale,place,grip,seat}=ovniMountFrame(mount,pose);
    const {source,offset}=mount,v=model.hull.vertices;
    // Keep the foot planted even when the head tilts or turns. The lower
    // lip follows the relief all the way around, including on the ring.
    for(let i=0;i<mount.fixed;i+=VERTEX_SIZE){
      if(seat){
        const {basis,dips}=seat;
        const x=source[i],z=source[i+2],y=source[i+1],rad=Math.hypot(x,z)/mount.radius;
        const t=(Math.atan2(x,z)/TAU+1)*dips.length,j=Math.floor(t);
        const drop=mix(dips[j%dips.length],dips[(j+1)%dips.length],t-j);
        const delta=apply3(basis,[x*scale,y*scale+drop*rad*rad*(y<=.065?1:0),z*scale]);
        v.set(delta.map((n,k)=>root[k]+n),offset+i);
        v.set(apply3(basis,source.subarray(i+3,i+6)),offset+i+3);
        continue;
      }
      v.set(source.subarray(i+3,i+6),offset+i+3);
      const x=root[0]+scale*source[i],y=scale*source[i+1],z=root[2]+scale*source[i+2];
      const contact=mount.height(x,z),blend=source[i+1]<=.018?1:source[i+1]<=.065?.62:0;
      v[offset+i]=x;v[offset+i+1]=mix(root[1],contact,blend)+y;v[offset+i+2]=z;
    }
    for(let i=mount.fixed;i<source.length;i+=VERTEX_SIZE){
      v.set(place(source.subarray(i,i+3)),offset+i);
      v.set(apply3(rotation,source.subarray(i+3,i+6)),offset+i+3);
    }
    Object.assign(mount,{signature,root,pivot,rotation,scale,grip});
    changed.push(mount);
  }
  return changed;
}

// Rotors and optical lenses use one reusable local mesh per design. The
// workshop and catalogue use the same transforms with the animation stopped.
function ovniMovingParts(mount,base,phase,spin){
  if(!mount.movingPart)return [];
  const sensor=mount.family==="sensors";
  const orientation=mul3(base.orientation,mount.rotation);
  const anchor=apply3(base.orientation,mount.pivot).map((v,i)=>base.center[i]+v*base.size);
  const scale=base.size*mount.scale;
  return mount.ports.map(([x,y,z,k],i)=>{
    const center=apply3(orientation,[x,y,z]).map((v,j)=>anchor[j]+v*scale);
    const sweep=mount.type==="binocular"?.13:mount.type==="antenna"?.82:.41;
    const animation=sensor?rotY(sweep*Math.sin(phase*(mount.index%2+1))):rotZ((i?-1:1)*spin);
    return {...base,mesh:mount.movingPart,center,size:scale*k,orientation:mul3(orientation,animation)};
  });
}

// Same vertex layout as the original spacecraft. Separate meshes keep the feet
// steady as the upper body turns and the lamp band counter-rotates.
function ovniGeometry(polished,paintId,kit={}){
  const {sin,cos,PI,abs,pow,max,min}=Math;
  const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),times=(a,k)=>a.map(x=>x*k),
     rp=(a,r,y)=>[sin(a)*r,y,cos(a)*r], at=(o,m,p)=>add(o,apply3(m,p)), O=[0,0,0], I=IDENTITY3;
  const mat=(h,f=.25)=>[...h.replace(/^#/,"").match(/../g).map(x=>parseInt(x,16)/255),f],
    tint=(m,k)=>[m[0]*k,m[1]*k,m[2]*k,m[3]];

   const hull=new MeshBuilder(),belt=new MeshBuilder(),foot=new MeshBuilder(),lights=[];
   // Materiais do casco e da cabine da nave inicial do Zenith.
   const finish=SHIP_OPTIONS.paint.find(p=>p.id===paintId)?.finish;
   const base={...SHUTTLE_PAINT,...finish};
   const {ivory,graphite,alloy}=tintedFinish(base,kit.bodyColor);
   const accent=tintedFinish(base,kit.rimColor).orange;
   const stripe=kit.markColor?mat(kit.markColor,.39):base.stripe;
   const glass=kit.glassColor?mat(kit.glassColor,1.12):base.glass;
   const drive=tintedFinish(base,kit.driveColor);
   const silver=mat('a6b5d5',.68),titan=mat('7486a6',.71),
         navy=mat('202041',.43),gasket=mat('10142c',.15),slate=mat('414974',.55),
         apricot=mat('ffce50',.47),cyan=mat(kit.glowColor||'39ffdf',2);
   const glow=cyan.slice(0,3),hot=kit.glowColor?[...glow.map(v=>.5+.5*v),2]:mat('edfff5',2);
   const plasma=kit.glowColor?cyan:mat('45efe8',2.3),cold=kit.glowColor?tint(cyan,.44):mat('0fadba',2);
   const zones=[],zone=part=>zones.push({part,start:hull.indices.length});
   const {disc="classic",lights:lamp="oval",pattern="sweep",canopy="bolha"}=kit;
   let mesh=hull;
   // Cross sections in ascending Y. The local axis can point in any direction.
   function lathe(profile,paint,n=96,org=O,R=I,lo=0,hi=TAU,scaleX=1,scaleZ=1){
     if(!polished)n=max(8,Math.round(n/3));
     const full=hi-lo>=TAU-.0001;
     mesh.grid(profile.length-1,n,(r,c)=>{
       const [rad,y]=profile[r],a=mix(lo,hi,c/n);
       let point=at(org,R,[rad*sin(a)*scaleX,y,rad*cos(a)*scaleZ]);
       if(rad<1e-6)point.normal=apply3(R,[0,r===0?-1:1,0]);
       return point;
     },paint,{wrap:full})
   }
   function orb(o,s,p,R=I,n=28,m=16,opt=1){
     if(!polished){n=8;m=5}
     mesh.grid(m,n,(i,c)=>{
       const a=TAU*c/n,v=(i/m-.5)*PI,k=cos(v),w=sin(v),b=pow(k,opt),x=b*sin(a),y=Math.sign(w)*pow(abs(w),opt),z=b*cos(a);
       const pt=at(o,R,[s[0]*x,s[1]*y,s[2]*z]);
       if(opt===1||!i||i===m)pt.normal=apply3(R,unit([x/s[0],y/s[1],z/s[2]]));return pt;
     },p,{wrap:true});
   }
   function tube(points,r,p,n=10){
     const frame=points.map((q,i)=>{
       const d=unit(sub(points[min(i+1,points.length-1)],points[max(i-1,0)])),a=unit(vcross(abs(d[2])<.88?[0,0,1]:[0,1,0],d)),b=vcross(d,a);return [a,b]});
     mesh.grid(points.length-1,n,(i,c)=>{
       const t=c/n*TAU,[a,b]=frame[i],normal=add(times(a,cos(t)),times(b,sin(t))),q=add(points[i],times(normal,typeof r==='function'?r(i/(points.length-1)):r));q.normal=normal;return q;
     },p,{wrap:true,flip:true})
   }
   function rod(a,b,r,p,n=10){tube([a,b],r,p,n)}
   const seq=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i));
   // Single continuous lower shell, one central light and one coloured lip.
   zone("engine");
   if(!kit.drive||kit.drive==="central"){
     lathe([[0,-.400],[.116,-.396],[.20,-.383],[.263,-.362],[.315,-.338],[.329,-.312]],j=>[hot,hot,plasma,cyan,cold,cold][j],96);
     lathe([[.302,-.332],[.325,-.345],[.356,-.344],[.381,-.334],[.392,-.308]],drive.graphite,96);
   }else{
     // Fit the existing drive to a recessed circular socket, with no forward plume.
     const mount={engine:kit.drive},unitMesh=new MeshBuilder(),{x,y}=driveMount(mount);
     const multi=DRIVES[kit.drive].ports.length>1;
     const offset=hull.vertices.length/VERTEX_SIZE;
     buildDrive(unitMesh,null,null,mount,{...drive,core:hot,glow:cyan},polished);
     const v=unitMesh.vertices,k=multi?.96:1.16;
     for(let n=0;n<v.length;n+=VERTEX_SIZE){
       hull.vertices.push(v[n+2]*k,(v[n]-x)*.73-.392,(v[n+1]-y)*k,v[n+5],v[n+3],v[n+4],...v.slice(n+6,n+VERTEX_SIZE));
     }
     for(const ix of unitMesh.indices)hull.indices.push(ix+offset);
     lathe([[0,-.369],[.374,-.369],[.414,-.354],[.44,-.318],[.42,-.295]],i=>[navy,navy,drive.alloy,drive.graphite,navy][i],96);
     lathe([[.433,-.34],[.485,-.33],[.52,-.319]],drive.orange,96);
   }
   zone("body");
   lathe([[.363,-.335],[.401,-.335],[.484,-.329],[.638,-.303],[.825,-.258],[.977,-.204],[1.046,-.181]],i=>tint(ivory,[.52,.72,.91,1,1,1,1][i]),144);
   zone("rim");
   lathe([[1.046,-.181],[1.148,-.149],[1.209,-.128],[1.228,-.108],[1.227,-.093],[1.217,-.086],[1.183,-.085],[1.16,-.105]],i=>tint(accent,[.88,.98,1,1,.91,.81,.45,.35][i]),144);
   // A rotating row of inset position lamps, with individual bezels.
   mesh=belt;
   lathe([[1.142,-.094],[1.204,-.095],[1.211,-.087],[1.214,-.067],[1.214,.006],[1.208,.026],[1.18,.038]],j=>tint(navy,[.39,.57,.79,1,1,.65,.6][j]),160);
   const count=({oval:16,pulse:12,arc:8,twin:10,star:12,ion:16})[lamp];
   if(lamp==="ion"){
     lathe([[1.211,-.065],[1.219,-.058],[1.222,-.043],[1.222,-.023],[1.219,-.010],[1.211,-.003]],j=>[gasket,cold,cyan,hot,cyan,cold][j],160);
   }
   for(let i=0;i<count;i++){
     const a=TAU*i/count,base=rp(a,1.203,-.034),R=mul3(rotY(a),rotX(PI*.5));
     if(lamp==="oval"){
       lathe([[.062,-.018],[.066,.001],[.063,.017],[.055,.028],[.047,.029],[.043,.024]],j=>[gasket,gasket,slate,titan,silver,navy][j],28,base,R,0,TAU,1.65,1);
       lathe([[.044,.021],[.043,.028],[.035,.036],[.027,.041],[0,.044]],j=>[gasket,cold,cyan,hot,hot][j],28,base,R,0,TAU,1.65,1);
     }else if(lamp==="arc"){
       for(const [r,d,h,p] of [[1.218,.293,.046,slate],[1.223,.28,.034,cold],[1.229,.27,.025,cyan],[1.233,.255,.010,hot]]){
         lathe([[r,-.034-h],[r+.002,-.034],[r,-.034+h]],p,20,O,I,a-d,a+d);
       }
     }else if(lamp==="star"){
       const n=20;
       belt.grid(3,n,(j,c)=>{
         const t=c*TAU/n,s=(c%4===0?1:c%2?.61:.43)*[1,.90,.62,0][j];
         const q=rp(a+.086*sin(t)*s,1.216+j*.011,-.034+.055*cos(t)*s);
         q.normal=rp(a,1,0);return q;
       },j=>[slate,cyan,hot,hot][j],{wrap:true});
     }else if(lamp==="pulse"){
       orb(rp(a,1.217,-.034),[.163,.048,.016],accent,rotY(a),24,10,.49);
       orb(rp(a,1.232,-.034),[.146,.033,.013],cyan,rotY(a),24,10,.45);
       orb(rp(a,1.243,-.034),[.114,.012,.009],hot,rotY(a),20,8,.47);
     }else if(lamp==="twin"){
       for(const b of [a-.053,a+.053]){
         orb(rp(b,1.21,-.034),[.06,.054,.026],titan,rotY(b),16,10);
         orb(rp(b,1.233,-.034),[.043,.039,.018],cyan,rotY(b),16,10);
         orb(rp(b,1.248,-.034),[.025,.024,.007],hot,rotY(b),12,8);
       }
     }else{
       orb(rp(a,1.219,-.034),[.027,.059,.016],titan,rotY(a),12,8,.58);
     }
     lights.push(rp(a,1.248,-.034));
     if(polished&&lamp!=="ion")for(let k=-1;k<=1;k++){
       const beta=a+PI/count+k*.032;
       orb(rp(beta,1.214,-.034),[.007,.019,.003],k===0?apricot:titan,rotY(beta),8,6,.59);
     }
   }
   mesh=hull;
   // One continuous set of rings from the canopy seal to the light belt.
   // Each style changes the shape of this skin, including its rolled edge.
   // No second saucer, floating panels or hidden roof underneath it.
   const saturn=disc==="saturn",prism=disc==="prism";
   const lotus=disc==="lotus",vortex=disc==="vortex",titanDeck=disc==="titan";
   const stellar=disc==="stellar",manta=disc==="manta",reactor=disc==="reactor";
   const columns=polished?192:96,steps=polished?32:16,step=TAU/columns;
   const rings=[],wrap=j=>(j+columns)%columns;
   const smooth=x=>{x=min(1,max(0,x));return x*x*(3-2*x)};
   const range=(x,lo,hi)=>smooth((x-lo)/(hi-lo));
   const sectors=vortex?3:lotus?8:prism||stellar?6:manta?2:reactor?12:4;
   const sector=columns/sectors;
   const phase=j=>((j+sector/2)%sector)-sector/2;
   const ring=(points,face)=>rings.push({points,face});
   const circle=(r,y,face)=>ring(Array.from({length:columns},(_,j)=>rp(j*step,r,y)),face);
   const edgeRim=tint(accent,.86),rimShadow=tint(accent,.52),dark=tint(graphite,.43);
   const seam=tint(ivory,.54),recess=tint(ivory,.77);
   // The socket has a gasket, a chamfer and a narrow contact line. All
   // canopies share the same first ring at radius .534 and height .314.
   circle(.534,.314,gasket);
   circle(.541,.319,graphite);
   circle(.552,.319,graphite);
   circle(.565,.307,graphite);
   circle(.571,.304,accent);
   circle(.591,.302,accent);
   circle(.608,.294,accent);
   circle(.621,.28,edgeRim);
   circle(.625,.272,rimShadow);
   circle(.631,.269,dark);
   circle(.64,.268,ivory);
   const startDeck=rings.length-1;
   const shoulder=[];
   for(let j=0;j<columns;j++){
     const a=step*j,u=phase(j)/sector;
     const lobe=.5-.5*cos(TAU*u);
     let extent=0,raise=0;
     if(saturn)extent=-.093;
     if(prism){
       // Flat faces meet at rounded hexagonal corners rather than sharp caps.
       const face=TAU/6*(.5-Math.sqrt(u*u+.002));
       extent=.012+.91*(1/cos(face)-1);
       raise=.012+.034*(1-lobe);
     }
     if(lotus){
       extent=.002+.108*lobe;
       raise=.066*pow(lobe,.86)-.014*pow(1-lobe,7);
     }
     if(vortex){
       extent=.022+.055*lobe;
       raise=.030+.044*sin(TAU*u-.45)-.013*cos(2*TAU*u);
     }
     if(titanDeck){
       const armor=range(lobe,.015,.30);
       extent=.008+.102*armor+.023*lobe;
       raise=.05*armor;
     }
     if(stellar){
       // Six softly pointed rays. The ridges taper into the valleys.
       extent=.238*pow(lobe,2.25);
       raise=.09*pow(lobe,2)-.026*(1-lobe);
     }
     if(manta){
       const fin=pow(lobe,1.7);
       extent=.014+.224*fin;
       raise=.042-.074*fin+.03*cos(a);
     }
     if(reactor){
       extent=.084;
       raise=.084-.02*range(lobe,.18,.38);
     }
     shoulder.push({a,u,lobe,extent,raise});
   }
   function deckPoint(t,j){
     const {a,u,lobe,extent,raise}=shoulder[j];
     const rise=sin(PI*t)**2;
     const r=.64+.542*t+extent*t*t*(2-t);
     const baseY=.268-.055*t-.13*t*t;
     let y=baseY+rise*raise,angle=a;
     if(stellar){
       // Converge the mesh columns smoothly to taper the lights, without
       // stair steps from switching painted columns along the ray.
       const d=Math.sign(u)*.5-u;
       angle+=d*TAU/sectors*.59*range(t,.2,.94)*Math.exp(-((d*5)**2));
       y+=.035*t*t*lobe-.014*rise*Math.exp(-((u*10)**2));
     }
     if(manta){
       // Sweep both sides back. The bearing below uses the same longitudes.
       angle-=.36*sin(a)*smooth(t);
       const ridge=range(lobe,.27,.49)*(1-range(lobe,.49,.89));
       y+=.057*rise*ridge+.019*t*t*(1-lobe);
     }
     if(reactor){
       const well=range(t,.47,.56)*(1-range(t,.69,.78))*range(lobe,.12,.39);
       y+=.044*t*t-.031*well-.022*rise*Math.exp(-((u*11)**2));
     }
     if(saturn)y+=.026*t*t;
     if(prism||lotus){
       // Narrow flutes separate the petals and facets, fading into both seals.
       const flute=Math.exp(-((u*(prism?21:12))**2));
       y+=t*t*(prism?.018:.016*lobe)-rise*(prism?.014:.019)*flute;
       const narrow=(polished?.56:.29)*rise*Math.exp(-((u*9)**2));
       angle-=u*TAU/sectors*narrow;
     }
     if(titanDeck){
       const vent=range(t,.50,.59)*(1-range(t,.72,.80))*range(abs(u),.17,.24);
       y+=.038*t*t-.018*vent-.011*rise*Math.exp(-((u*16)**2));
     }
     if(vortex){
       // Twist the tessellation itself, keeping the channel on the same
       // column from the cockpit to the rim. Ease it closed at both ends.
       const shoulderFade=range(t,.025,.32)*(1-range(t,.68,.99));
       const width=polished?.72:.30;
       const compress=(1-width)*shoulderFade*Math.exp(-((u*12)**2));
       angle+=1.10*smooth(t)-u*TAU/3*compress;
       y+=.014*t*t-.013*shoulderFade*Math.exp(-((u*24)**2));
     }
     return rp(angle,r,y);
   }
   const deckPaint=(i,j)=>{
     const t=(i+.5)/steps,b=abs(phase(j+.5)),f=b/sector;
     if(stellar){
       if(f<.04&&t>.12)return seam;
       if(t>.32&&t<.91){
         if(f>.435&&t<.84&&t>.39)return cyan;
         if(f>.402)return dark;
         if(f>.37)return accent;
       }
     }
     if(manta){
       if(f>.268&&f<.305&&t>.17&&t<.96)return f>.278&&f<.295&&t<.86?cyan:dark;
       if(f>.32&&t>.24&&t<.88){
         const rib=Math.floor(t*16);
         if(rib===6||rib===8||rib===10)return f<.475?recess:seam;
       }
       if(f<.021&&t>.18&&t<.9)return edgeRim;
       if(f<.04&&t>.18&&t<.9)return recess;
     }
     if(reactor){
       if(t>.835&&t<.91)return accent;
       if(t>.455&&t<.775&&f>.12){
         if(f>.18&&t>.55&&t<.68)return cyan;
         return dark;
       }
       if(f<.055&&t>.12&&t<.84)return seam;
       if(t>.26&&t<.33)return edgeRim;
     }
     if(vortex&&t>.12&&t<.89){
       if(b<1&&t>.19&&t<.825)return cyan;
       if(b<2)return dark;
       if(b<3)return recess;
     }
     if(lotus&&b<1&&t>.24&&t<.81)return recess;
     if(prism&&b<1&&t>.14)return t>.79?accent:recess;
     if(titanDeck){
       if(b<1&&t>.14)return seam;
       if(f<.063&&t>.14)return recess;
       if(f>.22&&t>.52&&t<.815){
         const groove=Math.floor(t*16);
         if(groove===10)return cyan;
         if(groove===9||groove===11)return dark;
       }
     }
     return ivory;
   };
   for(let i=1;i<=steps;i++){
     ring(shoulder.map((_,j)=>deckPoint(i/steps,j)),j=>deckPaint(i,j));
   }
   // Cross-sections of the outer shoulder. The last two rings always meet
   // the circular bearing above the counter-rotating belt at the same height.
   const endDeck=rings.length-1;
   if(saturn){
     // The ring now grows out of the hull as a machined double lip.
     for(const [r,y,p] of [
       [1.107,.102,ivory],[1.117,.094,accent],[1.125,.078,rimShadow],
       [1.133,.075,dark],[1.159,.075,cyan],[1.171,.075,dark],
       [1.182,.079,edgeRim],[1.197,.095,accent],[1.222,.105,ivory],
       [1.254,.104,ivory],[1.291,.092,ivory],[1.321,.074,accent],
       [1.332,.059,edgeRim],[1.333,.048,graphite],[1.326,.039,graphite],
       [1.308,.032,rimShadow],[1.241,.023,dark]
     ])circle(r,y,p);
   }else{
     const outer=rings[endDeck].points;
     const roll=(dr,dy,ratio,p)=>ring(outer.map(([x,y,z])=>{
       const r=Math.hypot(x,z);
       const k=(1.182+dr+(r-1.182)*ratio)/r;
       return [x*k,y*ratio+.083*(1-ratio)+dy,z*k];
     }),p);
     roll(.012,-.006,1,ivory);
     roll(.021,-.011,1,accent);
     roll(.038,-.020,1,accent);
     roll(.049,-.032,1,edgeRim);
     roll(.054,-.044,1,edgeRim);
     roll(.053,-.052,.98,rimShadow);
     roll(.047,-.060,.92,titanDeck?graphite:rimShadow);
     roll(.037,-.064,.70,dark);
     roll(.028,-.066,.28,dark);
   }
   const bearing=rings[endDeck].points.map(([x,,z])=>Math.atan2(x,z));
   ring(bearing.map(a=>rp(a,1.204,.017)),dark);
   ring(bearing.map(a=>rp(a,1.194,.012)),dark);

   // Share positions and normals at every color boundary. Separate vertex
   // indices keep glass, metal and luminous materials from bleeding together.
   for(let i=0;i<rings.length;i++){
     const prev=rings[max(0,i-1)].points,next=rings[min(rings.length-1,i+1)].points;
     const {points}=rings[i];
     for(let j=0;j<columns;j++){
       points[j].normal=unit(vcross(sub(next[j],prev[j]),sub(points[wrap(j+1)],points[wrap(j-1)])));
     }
   }
   const deckZones={body:[],rim:[],lights:[]};
   const cache=new Map();
   function vertex(i,j,p){
     const pt=rings[i].points[j];
     let table=cache.get(p);
     if(!table){table=new Map();cache.set(p,table);}
     const index=i*columns+j;
     if(table.has(index))return table.get(index);
     const id=hull.vertices.length/VERTEX_SIZE;
     hull.vertices.push(...pt,...pt.normal,j/columns,i/rings.length,...p);
     table.set(index,id);return id;
   }
   for(let i=0;i<rings.length-1;i++){
     const paint=rings[i].face;
     for(let j=0;j<columns;j++){
       const p=typeof paint==="function"?paint(j):paint,k=wrap(j+1);
       const group=p===cyan?"lights":p===accent||p===edgeRim||p===rimShadow||i<startDeck?"rim":"body";
       const a=vertex(i,j,p),b=vertex(i,k,p),c=vertex(i+1,j,p),d=vertex(i+1,k,p);
       deckZones[group].push(a,c,b,b,c,d);
     }
   }
   const firstDeck=hull.indices.length;
   for(const [part,indices] of Object.entries(deckZones)){
     if(!indices.length)continue;
     zone(part);
     for(const index of indices)hull.indices.push(index);
   }

   // Cut the graphic ribbons at each deck triangle. All resulting points
   // lie on the actual metal, even across flutes and the low-detail mesh.
   const lastDeck=hull.indices.length;
   zone("mark");
   function cut(poly,axis,bound,sign){
     const out=[];
     const distance=q=>sign*((axis===2?q[0]+q[1]:q[axis])-bound);
     if(!poly.length)return out;
     let prev=poly.at(-1),d=distance(prev);
     for(const q of poly){
       const e=distance(q);
       if((d<0)!==(e<0)){
         const t=d/(d-e);
         out.push([mix(prev[0],q[0],t),mix(prev[1],q[1],t)]);
       }
       if(e>=0)out.push(q);
       prev=q;d=e;
     }
     return out;
   }
   const inks=new Map();
   function ink(poly,paint){
     let indices=inks.get(paint);
     if(!indices){indices=new Map();inks.set(paint,indices);}
     const xs=poly.map(q=>q[0]),ys=poly.map(q=>q[1]);
     for(let x=Math.floor(min(...xs));x<max(...xs);x++){
       const col=cut(cut(poly,0,x,1),0,x+1,-1);
       if(col.length<3)continue;
       const j=wrap(x),k=wrap(x+1);
       for(let y=max(0,Math.floor(min(...ys)));y<min(steps,max(...ys));y++){
         const pigment=deckPaint(y,j);
         if(pigment===cyan||pigment===dark)continue;
         const rect=cut(cut(col,1,y,1),1,y+1,-1);
         if(rect.length<3)continue;
         const top=rings[startDeck+y].points,bot=rings[startDeck+y+1].points;
         for(const side of [-1,1]){
           const part=cut(rect,2,x+y+1,side);
           if(part.length<3)continue;
           const p=side<0?top[j]:bot[k],q=side<0?top[k]:bot[j],r=side<0?bot[j]:top[k];
           // Adjacent triangles and ribbon segments share their cut points.
           // Coordinates are in grid units, well below the safe integer limit.
           function atPoint([a,b]){
             const key=Math.round(a*1e5)*1e7+Math.round(b*1e5);
             if(indices.has(key))return indices.get(key);
             const u=side<0?a-x:1-a+x,v=side<0?b-y:1-b+y;
             const blend=(x,y,z)=>x.map((n,i)=>n*(1-u-v)+y[i]*u+z[i]*v);
             const normal=unit(blend(p.normal,q.normal,r.normal));
             const pos=add(blend(p,q,r),times(normal,.00075));
             const id=hull.vertices.length/VERTEX_SIZE;
             indices.set(key,id);
             hull.vertices.push(...pos,...normal,0,0,...paint);
             return id;
           }
           for(let i=2;i<part.length;i++){
             const a=part[0],b=part[i-1],c=part[i];
             const cross=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
             if(abs(cross)<.00002)continue;
             hull.indices.push(atPoint(a),atPoint(cross<0?b:c),atPoint(cross<0?c:b));
           }
         }
       }
     }
   }
   function stroke(a,b,center,width,color=stripe,n=24){
     let last;
     for(let i=0;i<=n;i++){
       const f=i/n,x=mix(a,b,f)/step,y=center(f)*steps,w=width(f)*steps;
       const pair=[[x,y-w],[x,y+w]];
       if(last)ink([last[0],last[1],pair[1],pair[0]],color);
       last=pair;
     }
   }
   const pitch=TAU/sectors;
   if(pattern==="sweep"){
     if(stellar||reactor){
       for(let j=0;j<sectors;j++){
         const a=(j+.5)*pitch;
         stroke(a-.32*pitch,a+.32*pitch,t=>(stellar?.17:.09)+.09*sin(PI*t),t=>.042*sin(PI*t));
       }
     }else if(manta){
       for(const side of [-1,1])for(const a of [0,PI]){
         stroke(a+side*.19,a+side*.79,t=>.31+.375*t,t=>.051*sin(PI*t));
       }
     }else if(lotus||vortex){
       for(let j=0;j<sectors;j++){
         const a=j*pitch;
         stroke(a+.19*pitch,a+.79*pitch,t=>.66-.32*t,t=>.048*sin(PI*t));
       }
     }else for(const side of [-1,1]){
       stroke(side*.32,side*1.95,t=>(titanDeck?.48:.796)-(titanDeck?.235:.395)*t,t=>.061*sin(PI*t));
     }
   }
   if(pattern==="wave")for(const j of [0,1]){
     stroke(0,TAU,t=>.40+.20*sin(t*TAU*4)+j*.115,()=>j?.016:.045,j?accent:stripe,polished?144:72);
   }
   if(pattern==="rays"||pattern==="compass"||pattern==="circuit"){
     const count=pattern==="compass"?8:pattern==="rays"?12:6;
     for(let i=0;i<count;i++){
       const a=i*TAU/count;
       if(pattern==="rays"){
         stroke(a+.03,a+.42,t=>.11+.76*t,t=>.105*pow(sin(PI*t),.77),i%3?stripe:accent);
       }else if(pattern==="compass"){
         const major=i%2===0,d=major?.18:.115;
         stroke(a-d,a+d,t=>.46+.10*abs(2*t-1),t=>(major?.34:.19)*(1-abs(t*2-1)),major?stripe:accent);
       }else{
         stroke(a-.27,a+.65,t=>.645-.34*min(1,max(0,(t-.51)*5)),()=>.021,stripe,36);
         for(const [b,r] of [[a-.27,.645],[a+.65,.305]]){
           stroke(b-.033,b+.033,()=>r,t=>.057*Math.sqrt(max(0,1-(2*t-1)**2)),stripe,12);
         }
       }
     }
   }
   const mounts={},inserts=new Map();
   const accessories=ovniAccessories(kit);
   for(const [id,part] of Object.entries(accessories)){
     const index=OVNI_MOUNTS.indexOf(id),accessory=part.type,family=accessoryFamily(accessory);
     const paint=part.color||kit.accessoryColor,finishPart=tintedFinish(base,paint);
     const insertKey=accessory+(paint||"");
     let movingPart=inserts.get(insertKey);
     const turbine=family==="turbines",gem=family==="crystals";
     const twin=accessory==="twinFan",jet=accessory==="jet",radar=accessory==="radar",visor=accessory==="visor";
     const binocular=accessory==="binocular",antenna=accessory==="antenna",satellite=accessory==="satellite";
     const trio=accessory==="triFan",ringFan=accessory==="ringFan",pulse=accessory==="pulseJet";
     const port=rotX(PI/2),trim=paint?finishPart.tip:accent;
     const shell=finishPart.ivory,edge=tint(trim,.62),shade=tint(shell,.64);
     const fanColor=kit.glowColor||"24f6e3";
     const irisColor=kit.glowColor||(visor?"54e9ff":radar?"baff32":binocular?"36edff":antenna?"ff7b3d":satellite?"c684ff":"ff9e1c");
     const light=mat(turbine?fanColor:irisColor,2);
     const gems={diamond:"38c1ff",cluster:"38ffc9",sunstone:"ffac22",moonstone:"78aeff",ruby:"ff2452"};
     const jewel=mat(paint||gems[accessory]||"b455ff",.78);
     const ports=trio?[[-.101,-.057,.087,.48],[.101,-.057,.087,.48],[0,.116,.087,.48]]:
       twin?[[-.108,0,.119,.63],[.108,0,.119,.63]]:[[0,0,ringFan?.065:jet?.242:pulse?.191:turbine?.181:0,1]];
     // Identical parts share rotor or lens geometry, but have independent frames.
     if(!gem&&!movingPart){
       mesh=new MeshBuilder();
       if(ringFan){
         // Short curved blades run along the inside of the open annular duct.
         for(let j=0;j<5;j++){
           mesh.grid(4,8,(i,k)=>{
             const t=i/4,f=k/8,a=TAU/5*(j+.26*t+.57*f);
             const r=.126+.031*t+.022*(2*f-1)**2*(1-t);
             return [r*sin(a),r*cos(a),.012*sin(PI*t)-.019*f];
           },i=>[hot,light,light,cold,graphite][i]);
         }
       }else if(turbine){
         const count=jet?6:pulse?5:10;
         for(let n=0;n<count;n++){
           mesh.grid(4,3,(r,c)=>{
             const t=r/4,f=c/3,a=(n+(pulse?-.36:.43)*t*t+(.69-.13*t)*f)*TAU/count;
             const rad=.023+.106*t;
             const q=[sin(a)*rad,cos(a)*rad,.012*sin(f*PI)+.013*(1-t)];
             q.normal=unit([.5*cos(a)*(2*f-1),-.5*sin(a)*(2*f-1),1]);return q;
           },(r,c)=>[cold,mat(fanColor,.64),light,light][c]);
         }
         lathe([[.044,-.009],[.043,.01],[.035,.028],[.026,.034],[0,.035]],
           i=>[graphite,trim,silver,jet?hot:cyan,cyan][i],30,O,port);
       }else if(binocular||satellite){
         const lens=(x,r,z)=>{
           const profile=[[1,-.065],[1,-.01],[.95,.004],[.79,.01],[.74,.006],[.66,.013],
             [.61,.019],[.54,.018],[.51,.022],[.38,.032],[0,.041]];
           lathe(profile.map(([a,h])=>[a*r,h]),i=>[shade,edge,trim,trim,gasket,light,light,graphite,
             mat(irisColor,1.13),mat(irisColor,1.13),mat(irisColor,1.13)][i],32,[x,0,z],port);
           orb([x-r*.2,r*.24,z+.035],[.011,.009,.004],hot,I,12,8);
         };
         if(binocular)for(const side of [-1,1])lens(side*.102,.095,.095);
         else lens(0,.099,.146);
       }else if(antenna){
         // The two curved receivers pivot around a single illuminated mast.
         lathe([[.071,-.044],[.066,.006],[.044,.034],[.026,.045],[.022,.144],[.034,.151]],
           i=>[edge,shell,trim,silver,edge,trim][i],24);
         orb([0,.177,0],[.046,.046,.046],light,I,24,14);
         for(const side of [-1,1]){
           const arm=seq(polished?14:7,t=>[side*(.028+.123*sin(1.95*t)),.158*t*t-.02,0]);
           tube(arm,t=>.022-.01*t,trim,10);
           orb(arm.at(-1),[.022,.022,.022],light,I,14,10);
         }
       }else if(visor){
         // Wide scanner with a luminous slit and two separate status dots.
         orb([0,.008,.111],[.158,.074,.051],gasket,I,32,16,.53);
         orb([0,.009,.155],[.126,.019,.013],light,I,26,12,.57);
         for(const x of [-.14,.14])orb([x,-.023,.15],[.008,.008,.009],hot,I,12,8);
       }else if(radar){
         lathe([[.061,.037],[.088,.049],[.132,.093],[.166,.144],[.169,.16],[.159,.17],
           [.144,.164],[.126,.138],[.082,.094],[.041,.075],[0,.075]],
           i=>[shade,shell,shell,trim,edge,light,trim,alloy,slate,graphite,graphite][i],48,O,port);
         rod([0,0,.066],[0,0,.185],.013,silver,12);
         orb([0,0,.19],[.036,.036,.036],light);
       }else{
         // A convex amber lens is seated inside a dark bevel. The optical
         // cap turns on the spherical housing without exposing its inside.
         lathe([[.121,.062],[.126,.081],[.124,.097],[.115,.114],[.104,.119],[.097,.116],
           [.091,.112],[.082,.126],[.064,.141],[.041,.15],[0,.156]],
           i=>[edge,trim,graphite,gasket,light,light,tint(light,.48),mat(irisColor,1.12),
             mat(irisColor,1.12),mat(irisColor,1.12),mat(irisColor,1.12)][i],52,O,port);
         orb([-.039,.045,.145],[.016,.012,.006],hot,I,14,8);
         orb([-.016,.062,.141],[.006,.006,.004],hot,I,10,6);
       }
       movingPart=mesh.finish();inserts.set(insertKey,movingPart);mesh=hull;
     }
     function pod([x,y,z,k]){
       if(ringFan){
         lathe([[.151,-.078],[.167,-.1],[.193,-.088],[.215,-.054],[.222,-.024],
           [.222,.017],[.214,.048],[.205,.062],[.196,.079],[.171,.081],[.159,.076],
           [.15,.061],[.15,.025],[.149,-.044],[.151,-.078]],
           i=>[graphite,trim,edge,shell,shell,edge,light,trim,trim,silver,gasket,light,graphite,graphite,graphite][i],
           60,O,port);
         return;
       }
       if(pulse){
         // The luminous bands are inset into the flared exhaust.
         lathe([[0,-.297],[.074,-.295],[.098,-.252],[.114,-.24],[.117,-.219],[.107,-.21],[.115,-.183],
           [.132,-.166],[.133,-.141],[.117,-.13],[.126,-.105],[.146,-.086],[.149,-.06],[.137,-.045],
           [.155,.032],[.193,.13],[.209,.144],[.21,.17],[.198,.197],[.16,.209],[.15,.201],
           [.139,.18],[.137,.147],[0,.14]],
           i=>[cold,light,trim,edge,graphite,light,trim,shell,graphite,light,trim,shell,graphite,light,
             shell,shell,trim,trim,edge,light,light,gasket,gasket,gasket][i],48,O,port);
         return;
       }
       const rows=jet?
         [[0,-.30],[.077,-.291],[.095,-.27],[.115,-.236],[.136,-.227],[.139,-.201],
           [.141,-.195],[.145,-.19],[.161,.078],[.184,.111],[.192,.164],[.182,.19],
           [.178,.226],[.164,.25],[.138,.261],[.131,.245],[.131,.211],[0,.205]]:
         [[0,-.247],[.062,-.234],[.101,-.214],[.128,-.183],[.148,-.139],[.16,-.087],
           [.166,-.035],[.169,.051],[.17,.093],[.176,.104],[.18,.125],[.179,.172],
           [.17,.193],[.151,.202],[.136,.195],[.132,.166],[.13,.139],[0,.138]];
       const paints=jet?
         [cold,edge,graphite,edge,trim,light,edge,shell,shade,trim,edge,light,trim,edge,titan,gasket,gasket,gasket]:
         [graphite,shade,shade,shell,shell,shell,shell,shell,edge,trim,trim,trim,trim,edge,graphite,gasket,gasket,gasket];
       lathe(rows.map(([r,h])=>[r*k,h*k]),i=>paints[i],trio?30:48,[x,y,0],port);
     }
     // Flat faces with light and dark cuts, including a translucent-looking
     // core simulated with vertex colors in both versions of the renderer.
     function face(a,b,c,shade,tone=jewel){
       const normal=unit(vcross(sub(b,a),sub(c,a)));
       const index=hull.vertices.length/VERTEX_SIZE;
       for(const pt of [a,b,c]){
         const light=range(pt[1],.01,.34);
         const color=tone.slice(0,3).map(v=>min(1,v*shade*(.96+.44*light)+.39*light*light*shade));
         hull.vertices.push(...pt,...normal,0,0,...color,.81);
       }
       hull.indices.push(index,index+1,index+2);
     }
     function shard(rows,sides,offset,rot,tone){
       const bands=[.57,1.17,.78,1.22,.74,1.03,.63,1.13];
       for(let j=0;j<sides;j++){
         const point=(i,c)=>{
           const [r,h,twist]=rows[i];
           return at(offset,rot,rp(TAU*(j+c+twist)/sides,r,h));
         };
         for(let i=0;i<rows.length-1;i++){
           const a=point(i,0),b=point(i,1),c=point(i+1,0),d=point(i+1,1);
           face(a,b,c,bands[(j+3*i)%8],tone);
           if(rows[i+1][0])face(b,d,c,bands[(j+3*i+1)%8],tone);
         }
       }
     }
     function crystal(){
       if(accessory==="sunstone"||accessory==="moonstone"){
         const sun=accessory==="sunstone";
         // A faceted setting bridges the bottom point to the adjustable base.
         lathe([[.076,-.026],[.089,.004],[.079,.026],[.066,.04],[.059,.052],[0,.053]],
           i=>[graphite,edge,trim,trim,edge,edge][i],28);
         for(const side of [-1,1]){
           const facet=(a,b,c,k)=>side>0?face(a,b,c,k):face(a,c,b,k);
           const point=(a,r,z)=>[r*cos(a),.19+r*sin(a),side*z];
           if(sun){
             for(let j=0;j<16;j++){
               const a=j*TAU/16,b=(j+1)*TAU/16;
               const p=point(a,j%2?.109:.18,0),q=point(b,j%2?.18:.109,0);
               const u=point(a,.083,.065),v=point(b,.083,.065);
               facet(p,q,u,j%2?.72:1.15);
               facet(q,v,u,j%2?.88:1.32);
               facet(u,v,point(0,0,.091),j%2?1.12:1.38);
             }
           }else{
             // Both arcs meet at the tips. A raised ridge splits the crescent
             // into bevels on both sides so it also reads from behind.
             const n=16;
             const arc=i=>{
               const t=2*i/n-1,a=2.18*t;
               const outer=point(PI-a,.175,0);
               const inner=[.115-.148*cos(1.47*t),.19+.144*sin(1.47*t),0];
               const mid=times(add(outer,inner),.5);
               mid[2]=side*.065*(1-t*t);
               return i===0||i===n?[outer,outer,outer]:[outer,mid,inner];
             };
             for(let j=0;j<n;j++){
               const [a,b,c]=arc(j),[d,e,f]=arc(j+1);
               if(j){facet(a,b,d,j%2?.74:.88);facet(b,c,e,1.19);}
               if(j<n-1){facet(d,b,e,1.05);facet(e,c,f,j%2?.85:1.28);}
             }
           }
         }
       }else if(accessory==="ruby"){
         const cut=rotX(.41),center=[0,.02,-.048];
         shard([[.036,-.036,0],[.164,.126,0],[.169,.154,0],[.134,.205,.5],[.091,.233,0],[0,.233,0]],9,center,cut,jewel);
         for(let i=0;i<4;i++){
           const a=TAU*i/4+PI*.25,tip=at(center,cut,rp(a,.165,.138));
           rod(rp(a,.063,-.015),tip,.012,trim,10);
           orb(tip,[.017,.02,.017],silver,I,12,8);
         }
       }else if(accessory==="diamond"){
         shard([[.067,-.024,0],[.143,.118,0],[.142,.14,0],[.083,.23,.5],[0,.235,.5]],8,O,I,jewel);
       }else if(accessory==="cluster"){
         shard([[.048,-.016,0],[.066,.232,0],[0,.364,.27]],6,O,I,jewel);
         for(const side of [-1,1]){
           shard([[.036,-.016,0],[.052,.123,.04],[0,side===1?.202:.244,.33]],5,
             [side*.049,0,.024],rotZ(-side*.38),paint?jewel:mat(side===1?"6fc8ff":"afffe0"));
         }
       }else{
         shard([[.078,-.026,0],[.111,.075,0],[.104,.225,.03],[0,.354,.44]],6,O,I,jewel);
       }
     }
     zones.push({part:"accessory",mount:id,start:hull.indices.length});
     const offset=hull.vertices.length;
     const radius=turbine?.169:gem?.153:.131;
     const lift=gem?.062:turbine?(twin?.183:trio?.204:ringFan?.298:.234):.254;
     const profile=[[1,-.026],[1,.003],[.974,.017],[.89,.038],[.78,.048],[.695,.046],[.61,.036],[0,.036]];
     lathe(profile.map(([r,h])=>[r*radius,h]),i=>[gasket,edge,trim,trim,edge,graphite,gasket,gasket][i],48);
     if(!gem){
       if(ringFan)lathe([[.116,.012],[.108,.058],[.086,.09],[.071,.119]],i=>i===1?edge:shade,32);
       else if(turbine)lathe([[.111,.004],[.119,.055],[.11,.089],[.084,lift-.016]],i=>i<2?shade:graphite,32);
       else lathe([[.075,.012],[.077,.056],[.053,.081],[.052,.113],[.06,.128],[.06,.207]],
         i=>[graphite,edge,silver,trim,graphite,graphite][i],32);
     }
     const fixed=hull.vertices.length-offset,headStart=hull.indices.length;
     if(gem)crystal();
     else if(turbine){
       for(const port of ports)pod(port);
       if(trio)orb([0,-.019,-.023],[.157,.139,.076],shade,I,24,14,.76);
       if(twin)orb(O,[.175,.081,.122],shade,I,24,14,.7);
     }else if(binocular){
       orb([0,-.031,-.013],[.16,.074,.079],shade,I,20,12,.66);
       for(const side of [-1,1])orb([side*.102,0,0],[.101,.105,.103],shell,I,28,16,.72);
     }else if(antenna){
       orb([0,-.048,0],[.092,.061,.092],shell,I,24,12,.72);
     }else if(satellite){
       orb(O,[.113,.118,.143],shell,I,28,18,.66);
       const panel=mat("263988",.53),cell=mat("566eff",.72),line=mat("8ac4ff",.82);
       for(const side of [-1,1]){
         const turn=mul3(rotZ(side*.21),rotX(-.32)),p=q=>apply3(turn,q);
         const mid=side*.215;
         rod(p([side*.083,0,0]),p([mid,0,0]),.02,trim,12);
         orb(p([mid,0,0]),[.088,.125,.019],trim,turn,24,14,.22);
         // Six blue solar cells with a thin silver grid, attached to the hinge.
         for(const face of [-1,1]){
           const tile=(x,y,w,h,depth,color)=>mesh.grid(1,1,(i,j)=>
             p([mid+x+(j-.5)*w,y+(i-.5)*h,face*depth]),color,{flip:face<0});
           tile(0,0,.149,.22,.0195,line);
           for(let row=-1;row<=1;row++)for(const col of [-1,1]){
             tile(col*.036,row*.072,.068,.067,.021,row*col===-1?cell:panel);
           }
         }
       }
     }else{
       const dims=visor?[.19,.108,.137]:radar?[.112,.112,.112]:[.146,.146,.146];
       orb(O,dims,shell,I,40,24,visor?.61:1);
       if(!radar)for(const side of [-1,1]){
         lathe([[.054,-.014],[.056,.003],[.049,.018],[.035,.024],[0,.025]],
           i=>[edge,trim,trim,shade,shade][i],24,[side*dims[0],0,0],rotZ(-side*PI/2));
       }
     }
     mounts[id]={id,index,type:accessory,family,offset,fixed,headStart,radius,lift,ports,movingPart,
       source:new Float32Array(hull.vertices.slice(offset)),color:jewel.slice(0,3),
       azimuth:index>2?index*TAU/9:gem?[0,-1.835,1.835][index]:(index?1:-1)*1.52,toe:(index?1:-1)*.09,
       pitch:gem?.26:turbine?.115:.17,handle:[0,gem?(accessory==="diamond"?.115:.168):0,0]};
   }
   zone("cockpit");
   if(canopy==="bolha"){
     hull.grid(polished?32:14,columns,(i,j)=>{
       const a=j*step,t=PI*.5*i/(polished?32:14);
       const pt=rp(a,.534*cos(t),.314+.425*sin(t));
       pt.normal=unit(rp(a,.425*cos(t),.534*sin(t)));return pt;
     },glass,{wrap:true});
   }else if(canopy==="horizon"||canopy==="triad"||canopy==="beacon"){
     // Each row gives the radius, height and material of the strip above it.
     // Split at material changes while keeping the same contact circle and normals.
     const triad=canopy==="triad";
     const profile=canopy==="horizon"?[
       [.534,.314,graphite],[.54,.335,glass],[.546,.37,glass],[.542,.405,glass],
       [.51,.461,glass],[.451,.514,glass],[.415,.534,gasket],[.414,.542,accent],
       [.422,.55,accent],[.405,.559,ivory],[.348,.573,ivory],[.185,.591,ivory],
       [.129,.591,edgeRim],[.11,.582,graphite],[.094,.583,cyan],[.082,.587,glass],
       [0,.593]
     ]:triad?[
       [.534,.314,glass],[.528,.354,glass],[.487,.456,glass],[.436,.557,glass],
       [.368,.654,glass],[.292,.731,glass],[.207,.78,glass],[.13,.8,gasket],
       [.122,.811,accent],[.107,.82,accent],[.077,.824,cyan],[0,.827]
     ]:[
       [.534,.314,ivory],[.504,.358,ivory],[.452,.388,edgeRim],[.426,.4,graphite],
       [.415,.42,cyan],[.415,.438,graphite],[.422,.452,accent],[.418,.47,glass],
       [.407,.52,glass],[.401,.69,glass],[.39,.751,gasket],[.393,.763,accent],
       [.4,.778,accent],[.387,.795,ivory],[.335,.828,ivory],[.251,.852,ivory],
       [.159,.867,graphite],[.143,.874,accent],[.118,.885,cyan],[.098,.922,cyan],
       [.06,.949,hot],[0,.956]
     ];
     const shape=(i,a)=>{
       const [radius,y]=profile[i];
       if(!triad)return rp(a,radius,y);
       const t=range(y,.314,.8);
       return rp(a,radius*(1+.135*sin(PI*t)*cos(3*a)),y);
     };
     for(let lo=0,hi;lo<profile.length-1;lo=hi){
       const paint=profile[lo][2];
       hi=lo+1;
       while(profile[hi][2]===paint)hi++;
       hull.grid(hi-lo,columns,(i,j)=>{
         const k=lo+i,a=j*step,p=shape(k,a);
         const slope=sub(shape(min(k+1,profile.length-1),a),shape(max(0,k-1),a));
         p.normal=profile[k][0]?unit(vcross(sub(shape(k,a+step),shape(k,a-step)),slope)):[0,1,0];
         return p;
       },paint,{wrap:true});
     }
     if(triad){
       for(let i=0;i<3;i++){
         const a=PI*(2*i+1)/3;
         const arc=profile.slice(0,9).map((_,j)=>shape(j,a));
         tube(arc,t=>.045-.022*t,accent,polished?14:8);
         tube(arc.slice(1,7).map((p,j)=>add(p,rp(a,.039-.0027*j,.009+j*.0025))),.008,cyan,8);
       }
     }
   }else if(canopy==="crystal"){
     // Circular seat transitions into the eight flat panes of the crystal.
     const rows=[[.521,.358],[.48,.5],[.306,.698],[.142,.791],[0,.793]];
     hull.grid(1,columns,(i,j)=>{
       const sector=j*8/columns,edge=Math.floor(sector),angle=edge*TAU/8;
       if(!i)return rp(j*step,.534,.314);
       const a=rp(angle,...rows[0]),b=rp(angle+TAU/8,...rows[0]);
       return a.map((x,k)=>mix(x,b[k],sector-edge));
     },graphite,{wrap:true});
     for(let j=0;j<8;j++){
       const a=j*TAU/8,b=a+TAU/8;
       hull.grid(4,1,(i,k)=>rp(k?b:a,...rows[i]),glass);
       tube(rows.slice(0,4).map(([r,y])=>rp(a,r,y)),.013,alloy,8);
     }
     lathe([[.143,.785],[.146,.795],[.12,.807],[0,.81]],i=>[graphite,accent,accent,cyan][i],32);
   }else{
     const [,width,rise,lean,plan,roofCurve,taper]=CANOPIES[canopy];
     const lift=rise*1.55,n=polished?32:16,m=columns;
     const power=(x,k)=>Math.sign(x)*pow(abs(x),k);
     const shape=(t,a)=>{
       const theta=PI*.5*t,r=.534*max(0,cos(theta))**roofCurve;
       const v=sin(theta),exp=1+(plan-1)*sin(PI*t);
       return [power(sin(a),exp)*r*(1+(width-.315)*v),.314+lift*v,lean*.64*v*v+r*power(cos(a),exp)*(1+taper*v*.58)];
     };
     if(canopy==="sp486"){
       // Follow the actual asymmetric glass rather than intersecting a torus.
       const bands=[[0,.274,0,0,glass],[.274,.283,0,.009,graphite],
         [.283,.29,.009,.012,edgeRim],[.29,.305,.012,.012,accent],
         [.305,.312,.012,.009,edgeRim],[.312,.321,.009,0,graphite],[.321,1,0,0,glass]];
       for(const [lo,hi,d0,d1,paint] of bands){
         const rows=max(1,Math.round(n*(hi-lo)));
         hull.grid(rows,m,(i,j)=>{
           const t=i/rows,a=j*step;
           return add(shape(mix(lo,hi,t),a),rp(a,mix(d0,d1,t),0));
         },paint,{wrap:true});
       }
     }else hull.grid(n,m,(i,j)=>shape(i/n,j*TAU/m),glass,{wrap:true});
     if(canopy==="sp496"){
       for(const side of [-1,1])tube(seq(n,t=>shape(t,side*1.05)),t=>.032-.017*t,accent,12);
     }else if(canopy==="sp480"){
       for(let i=0;i<4;i++)tube(seq(n,t=>shape(.75*t,PI*.25+i*PI*.5)),.017,alloy,10);
     }
   }
   // One leg is instanced three times only when landing.
   mesh=foot;
   const p0=[0,-.238,.73],p1=[0,-.421,.832],p2=[0,-.561,.915];
   rod(p0,p1,.052,graphite,18);rod(p1,p2,.036,alloy,18);
   orb(p0,[.095,.054,.09],graphite,I,20,12);
   orb(p1,[.061,.058,.06],graphite,I,18,12);
   orb(p2,[.102,.049,.122],accent,I,24,12,.76);
   orb([0,-.59,.915],[.103,.031,.124],graphite,I,24,12,.63);
   const movingParts=[...inserts.values()];
   const model={hull:hull.finish(),belt:belt.finish(),foot:foot.finish(),lights,p0,zones,glow,mounts,movingParts};
   if(Object.keys(mounts).length){
     const height=ovniDeckHeight(model.hull,firstDeck,lastDeck);
     let surface;
     const snap=point=>(surface??=ovniSurface(model))(point);
     for(const mount of Object.values(mounts))Object.assign(mount,{height,snap});
     positionOvniMounts(model,kit.mountPoses);
   }
   return model;
}

// Time-based rotation is independent of the camera and the frame rate. The
// elapsed-time cap prevents big jumps on tab changes and between scenes.
function submitOvni(renderer,model,command,heat,gear,suspension,whiteGlow,bayPlane){
  const {orientation,center,size,thrust}=command;
  const now=performance.now()/1000;
  const m=renderer.ovniMotion??={
    time:now,spin:0,body:.23,band:.11,phase:0,
    reduced:globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")
  };
  const dt=renderer.ovniPaused||m.reduced?.matches?0:Math.max(0,Math.min(.10,now-m.time));
  m.time=now;
  m.phase=(m.phase+dt)%TAU;
  const airborne=1-gear*gear*(3-2*gear);
  const power=Math.min(1,Math.max(0,heat,thrust*.62));
  m.body=(m.body-dt*(.89+.105*Math.cos(m.phase*2)+power*.69)*airborne)%TAU;
  m.band=(m.band+dt*(.282+.052*Math.sin(m.phase)+power*.13))%TAU;
  m.spin=(m.spin+dt*airborne*(3.2+power*8.4))%TAU;
  const hull=renderer.ovniPaused?orientation:mul3(orientation,rotY(m.body));
  const belt=renderer.ovniPaused?orientation:mul3(orientation,rotY(m.band));
  const base={...command,kind:MATERIAL.ship,ovni:true,thrust:power,whiteGlow,bayPlane};
  renderer.solid.push({...base,mesh:model.hull,orientation:hull},{...base,mesh:model.belt,orientation:belt});
  if(model.movingParts.length){
    const frame={...base,orientation:hull};
    const phase=renderer.ovniPaused?0:m.phase;
    for(const mount of Object.values(model.mounts)){
      renderer.solid.push(...ovniMovingParts(mount,frame,phase,renderer.ovniPaused?0:m.spin));
    }
  }
  for(const patch of model.decals||[]){
    if(patch)renderer.solid.push({...base,mesh:patch.mesh,orientation:hull,decal:patch.image});
  }
  const preview=renderer.decalPreview;
  if(preview&&model===renderer.ship)renderer.solid.push({...base,mesh:preview.mesh,orientation:hull,decal:preview.image,alpha:.72});
  const eye=(matrix,q)=>apply3(matrix,q).map((v,i)=>center[i]+v*size);
  if(gear>0){
    const fold=rotX(2.065*(1-gear)),pivot=model.p0;
    const delta=apply3(fold,pivot).map((v,i)=>pivot[i]-v+(i===1?suspension:0));
    for(let i=0;i<3;i++){
      const root=mul3(orientation,rotY(Math.PI+i*TAU/3));
      renderer.solid.push({...base,mesh:model.foot,orientation:mul3(root,fold),center:eye(root,delta)});
    }
  }
  const glow=(at,radius,color,strength)=>{
    renderer.glow(at,radius*size,color,strength);
    renderer.transparent[renderer.transparent.length-1].shuttle=true;
  };
  if(whiteGlow>0)glow(center,2.12,[1,1,1],.40*whiteGlow);
  glow(eye(orientation,[0,-.378,0]),.53+power*.28,model.glow,.29+.28*power);
  if(renderer.ready&&size*renderer.focal/Math.max(.11,-center[2])>37){
    for(const mount of Object.values(model.mounts)){
      if(mount.family!=="crystals")continue;
      const pulse=renderer.ovniPaused?0:Math.sin(3*m.phase+mount.index*TAU/3);
      glow(eye(hull,mount.grip),.255*mount.scale,mount.color,.41+.19*pulse);
    }
    for(const pos of model.lights){
      const at=eye(belt,pos);
      if(at[2]>center[2])glow(at,.185,model.glow,.32+.085*Math.sin(m.phase*4));
    }
  }
}

// A short indoor test flight. The lamp projects along the pad's vertical
// axis while the body banks, with the same camera and depth as the hangar.
function ovniTestFlight(renderer,camera,orientation,t,aspect){
  const easeIn=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
  const move=easeIn(t/4.1),phase=move*TAU;
  const beam=easeIn((t-3.45)/.9)*(1-easeIn((t-6.5)/1.1));
  const drift=Math.min(1,aspect*.76);
  const x=.81*drift*Math.sin(phase),z=.36*(Math.cos(phase)-1);
  const rise=.27*(1-Math.cos(phase))+.46*beam;
  const center=camera.eye([x,BAY_SHIP.position[1]+rise,z]);
  const tilt=mul3(rotZ(.19*Math.sin(phase)),mul3(rotX(-.17*beam),orientation));
  if(beam>0){
    const foot=camera.eye([x,.286,z]);
    renderer.glow(foot,.72,renderer.ship.glow,.40*beam);
    if(renderer.ready){
      if(!renderer.beamMesh){
        const light=new MeshBuilder();
        light.grid(1,48,(j,i)=>{
          const radius=j?.58:.12,a=TAU*i/48;
          return [radius*Math.sin(a),-j,radius*Math.cos(a)];
        },WHITE_PAINT,{wrap:true});
        renderer.beamMesh=light.finish();
      }
      const projection=[...camera.orientation];
      for(let j=3;j<6;j++)projection[j]*=BAY_SHIP.position[1]+rise-.286;
      renderer.transparent.push({kind:MATERIAL.beam,center,mesh:renderer.beamMesh,
        size:1,orientation:projection,light:[0,0,1],ringAxis:[0,1,0],thrust:0,
        tint:renderer.ship.glow,alpha:beam*(.37+.04*Math.sin(4*t))});
    }
  }
  return {center,tilt,beam};
}

// Fly in from the far side of the system, bank into the turn and brake just
// in front of the camera. Screen-relative waypoints keep the arc in portrait.
function ovniRewardPose(t,w,h){
  const approach=smootherstep((t-.50)/1.66),brake=ease((t-2.10)/.58);
  const turn=ease((t-.48)/.88),center=ease((t-1.29)/.94);
  const focal=Math.min(w*2.1,h*3.68),distance=6.5/(.065+.99*approach-.055*brake);
  const unit=distance/focal,hover=Math.max(0,t-2.16);
  const x=w*(.29-.445*turn+.155*center);
  const y=h*(-.21+.36*ease((t-.54)/.64)-.19*center+.04*brake);
  const bank=.38*(turn-center)-.17*(center-brake)+.034*Math.sin(hover*1.6);
  const pitch=-.14+.46*turn-.18*center+.054*Math.sin(hover*1.42);
  return {focal,position:[x*unit,y*unit-.135+.048*Math.sin(hover*2.1),-distance],
    attitude:mul3(rotZ(bank),rotX(pitch)),power:.23+.70*(turn-brake)};
}

function showOvniReward(done){
  const dialog=document.getElementById("ovni-recompensa"),root=document.getElementById("universo");
  const stage=dialog.querySelector(".ovni-voo"),[canvas,fallback]=stage.querySelectorAll("canvas");
  const renderer=dialog.renderer??=new OrbitRenderer(canvas,fallback,[],[],null,{modelsOnly:true});
  renderer.setShuttle({model:"ovni"});
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let frame,start;
  const draw=now=>{
    if(!dialog.open)return;
    start??=now;
    const t=reduced.matches?2.68:(now-start)/1000;
    if(!reduced.matches)frame=requestAnimationFrame(draw);
    if(t<.48)return;
    const w=stage.clientWidth,h=stage.clientHeight;
    if(!w||!h)return;
    if(w!==renderer.w||h!==renderer.h)renderer.resize(w,h,Math.min(devicePixelRatio,2));
    const pose=ovniRewardPose(t,w,h);
    renderer.begin(w,h,pose.focal,0);
    renderer.shuttle(pose.position,1,pose.attitude,pose.power,SUN,true);
    renderer.finish(reduced.matches);
    if(!dialog.classList.contains("flying"))dialog.classList.add("flying");
    if(t>=2.06&&!dialog.classList.contains("arrived"))dialog.classList.add("arrived");
  };
  const redraw=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);};
  const resize=new ResizeObserver(()=>{if(reduced.matches)redraw();});
  dialog.onclose=()=>{
    cancelAnimationFrame(frame);
    resize.disconnect();reduced.removeEventListener("change",redraw);
    root.classList.remove("ovni-reveal");
    dialog.classList.remove("flying","arrived");
    done(dialog.returnValue==="workshop");
  };
  dialog.returnValue="";
  root.classList.add("ovni-reveal");
  dialog.showModal();
  resize.observe(stage);reduced.addEventListener("change",redraw);
  frame=requestAnimationFrame(draw);
}
