"use strict";

// A wing moves in its own local frame. Its root follows the sloped deck
// while the blade can tilt, turn and roll about that root independently.
function ovniBladeFrame(index,pose={}){
  const deg=Math.PI/180;
  const {orbit=0,reach=0,tilt=0,direction=0,roll=0,size=0}=pose;
  const mount=rotY(index*TAU/3+.14+orbit*deg);
  const turn=mul3(rotY(direction*deg),mul3(rotX(-tilt*deg),rotZ(roll*deg)));
  const rotation=mul3(mount,turn),scale=1+size/100;
  const root=apply3(mount,[0,.136-.00062*reach,.83+.002*reach]);
  const place=([x,y,z])=>apply3(rotation,[x,y-.136,z-.83]).map((v,i)=>root[i]+v*scale);
  return {place,rotation,scale};
}
function positionOvniBlades(model,poses){
  const changed=[];
  for(const blade of Object.values(model.blades)){
    const pose=poses?.[blade.id],signature=JSON.stringify(pose||{});
    if(blade.signature===signature)continue;
    const {place,rotation,scale}=ovniBladeFrame(blade.index,pose);
    const {source,offset}=blade,v=model.hull.vertices;
    // Always start with the unmodified profile, never with the prior frame.
    for(let i=0;i<source.length;i+=VERTEX_SIZE){
      v.set(place(source.subarray(i,i+3)),offset+i);
      v.set(apply3(rotation,source.subarray(i+3,i+6)),offset+i+3);
    }
    Object.assign(blade,{signature,rotation,scale,grip:place(blade.handle)});
    changed.push(blade);
  }
  return changed;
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
   const drive=tintedFinish(base,kit.driveColor),fin=tintedFinish(base,kit.bladeColor);
   const silver=mat('a6b5d5',.68),titan=mat('7486a6',.71),
         navy=mat('202041',.43),gasket=mat('10142c',.15),slate=mat('414974',.55),
         apricot=mat('ffce50',.47),cyan=mat(kit.glowColor||'39ffdf',2);
   const glow=cyan.slice(0,3),hot=kit.glowColor?[...glow.map(v=>.5+.5*v),2]:mat('edfff5',2);
   const plasma=kit.glowColor?cyan:mat('45efe8',2.3),cold=kit.glowColor?tint(cyan,.44):mat('0fadba',2);
   const zones=[],zone=part=>zones.push({part,start:hull.indices.length});
   const {disc="classic",lights:lamp="oval",pattern="sweep",canopy="bolha",blades="none"}=kit;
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
   // Smooth upper surface, with the ivory fuselage and orange lip of the starter.
   lathe([[1.172,.022],[1.205,.017],[1.229,.023],[1.236,.035],[1.234,.048],[1.22,.065],[1.184,.083]],i=>tint(accent,[.45,.74,.94,1,1,1,1][i]),144);
   zone("body");
   const roof=[[1.184,.083],[1.162,.092],[1.099,.119],[1.025,.15],[.94,.184],[.861,.213],[.77,.242],[.692,.261],[.612,.272],[.562,.277],[.49,.279],[0,.279]];
   lathe(roof,i=>tint(ivory,[.97,1,1,1,1,1,1,.985,.845,.72,.64,.65][i]),144);
   const height=r=>{
     let z=1;while(z<roof.length-1&&roof[z][0]>r)z++;
     const [r0,h0]=roof[z-1],[r1,h1]=roof[z];
     return mix(h0,h1,(r-r0)/(r1-r0));
   };
   // Markings follow the domed surface, including on the lighter flight mesh.
   zone("mark");
   const paneled=disc==="lotus"||disc==="vortex";
   const print=paneled?"clean":pattern;
   const roofRadius=r=>disc==="prism"||disc==="titan"?.645+(r-.64)*.55:r;
   const line=(a0,a1,path,width,p=stripe,n=polished?44:20)=>{
     hull.grid(2,n,(i,j)=>{
       const t=j/n,a=mix(a0,a1,t),rad=path(t)+(i-1)*width(t);
       const r=roofRadius(rad);
       const point=rp(a,r,height(r)+.003);
       point.normal=unit(rp(a,(height(r-.001)-height(r+.001))*500,1));return point;
     },p,{flip:a1<a0});
   };
   if(print==="sweep")for(const side of [-1,1])
     line(side*.32,side*1.95,t=>1.073-.218*t,t=>.034*sin(PI*t));
   if(print==="wave")for(const j of [0,1])
     line(0,TAU,t=>.884+.130*sin(t*TAU*4)+j*.069,()=>j?.011:.034,j?accent:stripe,polished?192:80);
   if(print==="rays"||print==="compass"||print==="circuit"){
     const count=print==="compass"?8:print==="rays"?12:6;
     for(let i=0;i<count;i++){
       const a=i*TAU/count;
       if(print==="rays"){
         line(a,a+.42,t=>.69+.42*t,t=>.074*pow(sin(PI*t),.77),i%3?stripe:accent);
       }else if(print==="compass"){
         const major=i%2===0,d=major?.18:.115;
         line(a-d,a+d,t=>.88+.065*abs(2*t-1),t=>(major?.221:.12)*(1-abs(t*2-1)),major?stripe:accent);
       }else{
         line(a-.27,a+.22,()=>.985,()=>.014);
         line(a+.22,a+.41,t=>.99-.2*t,()=>.018);
         line(a+.41,a+.65,()=>.79,()=>.013);
         for(const [b,v] of [[a-.27,.985],[a+.65,.79]]){
           const r=roofRadius(v);
           orb(rp(b,r,height(r)+.005),[.038,.013,.038],stripe,mul3(rotY(b),rotX(.32)),12,6);
         }
       }
     }
   }
   // Raised decks and an independent outer rim give each disc a different silhouette.
   zone("rim");
   if(disc==="saturn"){
     lathe([[1.336,-.004],[1.40,-.003],[1.425,.009],[1.428,.021],[1.4,.035],[1.341,.033],[1.32,.021],[1.336,-.004]],i=>[graphite,graphite,accent,accent,ivory,ivory,accent,graphite][i],160);
     lathe([[1.425,.009],[1.43,.012],[1.43,.019],[1.425,.022]],cyan,160);
     for(let i=0;i<6;i++){
       const a=TAU*i/6;
       orb(rp(a,1.281,.017),[.061,.026,.08],alloy,rotY(a),20,10,.59);
     }
   }
   if(disc!=="classic"&&disc!=="saturn"){
     const count={prism:6,lotus:8,vortex:3,titan:4}[disc],n=polished?40:18;
     const lotus=disc==="lotus",curve=disc==="vortex",plate=disc==="titan";
     for(let j=0;j<count;j++){
       const center=j*TAU/count+(plate?PI/4:0);
       function shell(t,u,h){
         const bulge=pow(max(0,cos(t*PI*.5)),lotus?.66:.43);
         const edge=lotus?1.06+.275*bulge:curve?1.17+.155*bulge:plate?1.26+.06*bulge:1.15/cos(t*.49);
         const a=center+t*(PI/count)*(curve?.66:plate?.67:.96)+(curve?u*.92:lotus?u*.11:0);
         const r=mix(plate?.92:curve?.81:lotus?.645:.975,edge,u);
         const rise=lotus?.157:curve?.125:plate?.082:.061;
         const y=height(min(1.18,r))+(rise*bulge+.022)*sin(PI*.9*u)+h;
         return rp(a,r,y);
       }
       // Join the top panels, inlaid rim and lower faces along the same stations.
       const rows=[0,.08,.18,.28,.38,.48,.58,.68,.77,.81,.92,.971,1];
       const deck=(i,k,h=0)=>shell(2*k/n-1,rows[i],h+(i===0?-.018:0));
       zone("body");
       hull.grid(8,n,(i,k)=>deck(i,k),i=>!i?graphite:i===1?alloy:ivory,{flip:true});
       zone("rim");
       hull.grid(4,n,(i,k)=>deck(8+i,k),i=>[ivory,accent,accent,ivory,alloy][i],{flip:true});
       hull.grid(1,n,(i,k)=>deck(12,k,-i*.066),i=>i?graphite:alloy,{flip:true});
       hull.grid(12,n,(i,k)=>deck(i,k,-.066),graphite);
       for(const side of [0,n])hull.grid(1,12,(i,k)=>deck(k,side,-i*.066),graphite,{flip:side===n});
       if(plate||curve)for(let g=0;g<3;g++){
         const u=.32+g*.12;
         hull.grid(1,n,(i,k)=>shell((2*k/n-1)*.57,u+i*.052,.005),g===1?cyan:graphite,{flip:true});
       }
       // The original roof is hidden under these panels. Fit the graphic to
       // each petal or spiral so changing the pattern is always visible.
       if(paneled&&pattern!=="clean"){
         zone("mark");
         const path=(offset,width,p=stripe)=>{
           hull.grid(2,n,(i,k)=>{
             const f=k/n,u=offset(f)+(i-1)*width(f),t=(f*2-1)*.80;
             return shell(t,curve?.12+.17*u:.15+.56*u,.006);
           },p,{flip:true});
         };
         if(pattern==="sweep")path(f=>.24+.45*f,f=>.1*sin(PI*f));
         if(pattern==="wave")for(const i of [0,1])path(f=>.42+.2*sin(TAU*f)+i*.19,()=>i?.035:.076,i?accent:stripe);
         if(pattern==="rays")for(const i of [0,1,2])path(f=>.14+i*.27+f*.18,f=>.069*sin(PI*f),i===1?accent:stripe);
         if(pattern==="compass")path(()=>.48,f=>.43*(1-abs(2*f-1)));
         if(pattern==="circuit"){
           path(f=>.31+.37*min(1,max(0,(f-.39)*4.5)),()=>.051);
           for(const t of [-.8,.8]){
             const u=t<0?.31:.68;
             orb(shell(t,curve?.12+.17*u:.15+.56*u,.008),[.036,.014,.036],stripe,I,12,6);
           }
         }
       }
     }
   }
   const mounts={};
   if(blades!=="none"){
     const profile=WING_PROFILES[blades],last=profile.at(-1)[0],cols=polished?24:12;
     const center=(i,c)=>{
       const [r,back,front,h,w]=profile[i],t=(r-.29)/(last-.29);
       const x=(back+front+(c===null?0:(front-back)*cos(c)))*.235;
       return [x,.162+(.32*t+.055)*t*.28+h*.64+(c===null?0:sin(c)*w*.68),.83+.565*t];
     };
     const handleIndex=profile.findIndex(row=>row[0]>=.29+.7*(last-.29));
     for(const [index,id] of OVNI_BLADES.entries()){
       zones.push({part:"blade",blade:id,start:hull.indices.length});
       const offset=hull.vertices.length;
       hull.grid(profile.length+1,cols,(i,j)=>{
         const cap=i===0||i>profile.length;
         const pt=center(max(0,min(i-1,profile.length-1)),cap?null:TAU*j/cols);
         if(cap){pt[2]+=i?.005:-.005;pt.normal=[0,0,i?1:-1];}
         return pt;
       },(i,c)=>i>=profile.length-1?fin.orange:c===2||c===3?fin.stripe:fin.ivory,{wrap:true});
       mounts[id]={id,index,offset,source:new Float32Array(hull.vertices.slice(offset)),handle:center(handleIndex,null)};
     }
   }
   zone("rim");
   lathe([[.632,.264],[.621,.28],[.604,.297],[.578,.306],[.536,.308],[.508,.295]],i=>tint(accent,[.82,.97,1,1,.86,.49][i]),128);
   lathe([[.569,.297],[.559,.316],[.546,.325],[.514,.327],[.495,.311]],graphite,128);
   zone("cockpit");
   if(canopy==="bolha"){
     lathe(seq(polished?33:12,t=>[.534*cos(t*PI/2),.318+.421*sin(t*PI/2)]),glass,128);
   }else if(canopy==="crystal"){
     const rows=[[.53,.3],[.48,.5],[.306,.698],[.142,.791],[0,.793]];
     for(let j=0;j<8;j++){
       const a=j*TAU/8,b=a+TAU/8;
       hull.grid(4,1,(i,k)=>rp(k?b:a,...rows[i]),glass);
       tube(rows.slice(0,4).map(([r,y])=>rp(a,r,y)),.013,alloy,8);
     }
     lathe([[.143,.785],[.146,.795],[.12,.807],[0,.81]],i=>[graphite,accent,accent,cyan][i],32);
   }else{
     const [,width,rise,lean,plan,roofCurve,taper]=CANOPIES[canopy];
     const lift=rise*1.55,n=polished?28:12,m=polished?96:36;
     const power=(x,k)=>Math.sign(x)*pow(abs(x),k);
     const shape=(t,a)=>{
       const theta=PI*.5*t,r=.534*max(0,cos(theta))**roofCurve;
       const v=sin(theta),exp=1+(plan-1)*sin(PI*t);
       return [power(sin(a),exp)*r*(1+(width-.315)*v),.314+lift*v,lean*.64*v*v+r*power(cos(a),exp)*(1+taper*v*.58)];
     };
     hull.grid(n,m,(i,j)=>shape(i/n,j*TAU/m),glass,{wrap:true});
     if(canopy==="sp486"){
       lathe([[.475,.51],[.519,.536],[.52,.554],[.476,.565]],i=>[graphite,accent,ivory,graphite][i],96);
     }else if(canopy==="sp496"){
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
   const model={hull:hull.finish(),belt:belt.finish(),foot:foot.finish(),lights,p0,zones,glow,blades:mounts};
   positionOvniBlades(model,kit.bladePoses);
   return model;
}

// Time-based rotation is independent of the camera and the frame rate. The
// elapsed-time cap prevents big jumps on tab changes and between scenes.
function submitOvni(renderer,model,command,heat,gear,suspension,whiteGlow,bayPlane){
  const {orientation,center,size,thrust}=command;
  const now=performance.now()/1000;
  const m=renderer.ovniMotion??={
    time:now,body:.23,band:.11,phase:0,
    reduced:globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")
  };
  const dt=renderer.ovniPaused||m.reduced?.matches?0:Math.max(0,Math.min(.10,now-m.time));
  m.time=now;
  m.phase=(m.phase+dt)%TAU;
  const airborne=1-gear*gear*(3-2*gear);
  const power=Math.min(1,Math.max(0,heat,thrust*.62));
  m.body=(m.body-dt*(.89+.105*Math.cos(m.phase*2)+power*.69)*airborne)%TAU;
  m.band=(m.band+dt*(.282+.052*Math.sin(m.phase)+power*.13))%TAU;
  const hull=renderer.ovniPaused?orientation:mul3(orientation,rotY(m.body));
  const belt=renderer.ovniPaused?orientation:mul3(orientation,rotY(m.band));
  const base={...command,kind:MATERIAL.ship,ovni:true,thrust:power,whiteGlow,bayPlane};
  renderer.solid.push({...base,mesh:model.hull,orientation:hull},{...base,mesh:model.belt,orientation:belt});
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

// Display the newly earned model in the existing result screen. Closing or
// reviewing the challenge stops the animation. The student's choice stays intact.
function showOvniReward(unlocked){
  const slot=document.getElementById("ovni-recompensa");
  slot.hidden=!unlocked;
  cancelAnimationFrame(slot.drawFrame);
  if(!unlocked)return;
  const [canvas,fallback]=slot.querySelectorAll("canvas");
  const renderer=slot.renderer??=new OrbitRenderer(canvas,fallback,[],[],null,{modelsOnly:true});
  renderer.setShuttle({model:"ovni"});
  const reduced=matchMedia("(prefers-reduced-motion: reduce)"),start=performance.now();
  const draw=now=>{
    if(slot.hidden||!slot.closest("dialog").open||slot.closest(".lesson-result").hidden)return;
    const w=slot.clientWidth,h=slot.clientHeight;
    if(!w||!h)return;
    const t=reduced.matches?1.5:(now-start)/1000;
    if(w!==renderer.w||h!==renderer.h)renderer.resize(w,h,Math.min(devicePixelRatio,2));
    const zoom=1-.53*(1-Math.min(1,t/1.1))**3;
    renderer.begin(w,h,Math.min(w*2.14,h*3.98)*zoom,0);
    renderer.shuttle([0,-.135+.083*Math.sin(2*t),-6.5],1,mul3(rotZ(.094*Math.cos(t)),rotX(.151+.074*Math.sin(t))),.22,SUN,true);
    renderer.finish(true);
    if(!reduced.matches)slot.drawFrame=requestAnimationFrame(draw);
  };
  slot.drawFrame=requestAnimationFrame(draw);
}
