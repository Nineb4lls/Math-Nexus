"use strict";

// Same vertex layout as the original spacecraft. Separate meshes keep the feet
// steady as the upper body turns and the lamp band counter-rotates.
function ovniGeometry(polished,paintId){
  const {sin,cos,PI,abs,pow,max,min}=Math;
  const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),times=(a,k)=>a.map(x=>x*k),
     rp=(a,r,y)=>[sin(a)*r,y,cos(a)*r], at=(o,m,p)=>add(o,apply3(m,p)), O=[0,0,0], I=IDENTITY3;
  const mat=(h,f=.25)=>[...h.match(/../g).map(x=>parseInt(x,16)/255),f],
    tint=(m,k)=>[m[0]*k,m[1]*k,m[2]*k,m[3]];

   const hull=new MeshBuilder(),belt=new MeshBuilder(),foot=new MeshBuilder(),lights=[];
   // Materiais do casco e da cabine da nave inicial do Zenith.
   const finish=SHIP_OPTIONS.paint.find(p=>p.id===paintId)?.finish;
   const {ivory,glass,graphite,alloy,orange:accent,stripe}={...SHUTTLE_PAINT,...finish};
   const silver=mat('a6b5d5',.68),titan=mat('7486a6',.71),
         navy=mat('202041',.43),gasket=mat('10142c',.15),slate=mat('414974',.55),
         apricot=mat('ffce50',.47),cyan=mat('39ffdf',2),hot=mat('edfff5',2),
         plasma=mat('45efe8',2.3),cold=mat('0fadba',2);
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
   lathe([[0,-.400],[.116,-.396],[.20,-.383],[.263,-.362],[.315,-.338],[.329,-.312]],j=>[hot,hot,plasma,cyan,cold,cold][j],96);
   lathe([[.302,-.332],[.325,-.345],[.356,-.344],[.381,-.334],[.392,-.308]],graphite,96);
   lathe([[.363,-.335],[.401,-.335],[.484,-.329],[.638,-.303],[.825,-.258],[.977,-.204],[1.046,-.181]],i=>tint(ivory,[.52,.72,.91,1,1,1,1][i]),144);
   lathe([[1.046,-.181],[1.148,-.149],[1.209,-.128],[1.228,-.108],[1.227,-.093],[1.217,-.086],[1.183,-.085],[1.16,-.105]],i=>tint(accent,[.88,.98,1,1,.91,.81,.45,.35][i]),144);
   // A rotating row of inset position lamps, with individual bezels.
   mesh=belt;
   lathe([[1.142,-.094],[1.204,-.095],[1.211,-.087],[1.214,-.067],[1.214,.006],[1.208,.026],[1.18,.038]],j=>tint(navy,[.39,.57,.79,1,1,.65,.6][j]),160);
   const count=16;
   for(let i=0;i<count;i++){
     const a=TAU*i/count,base=rp(a,1.203,-.034),R=mul3(rotY(a),rotX(PI*.5)),len=1.65;
     lathe([[.062,-.018],[.066,.001],[.063,.017],[.055,.028],[.047,.029],[.043,.024]],j=>[gasket,gasket,slate,titan,silver,navy][j],28,base,R,0,TAU,len,1);
     lathe([[.044,.021],[.043,.028],[.035,.036],[.027,.041],[0,.044]],j=>[gasket,cold,cyan,hot,hot][j],28,base,R,0,TAU,len,1);
     lights.push(rp(a,1.248,-.034));
     if(polished)for(let k=-1;k<=1;k++){
       let beta=a+PI/count+k*.032;
       orb(rp(beta,1.214,-.034),[.007,.019,.003],k===0?apricot:titan,rotY(beta),8,6,.59)
     }
   }
   mesh=hull;
   // Smooth upper surface, with the ivory fuselage and orange lip of the starter.
   lathe([[1.172,.022],[1.205,.017],[1.229,.023],[1.236,.035],[1.234,.048],[1.22,.065],[1.184,.083]],i=>tint(accent,[.45,.74,.94,1,1,1,1][i]),144);
   const roof=[[1.184,.083],[1.162,.092],[1.099,.119],[1.025,.15],[.94,.184],[.861,.213],[.77,.242],[.692,.261],[.612,.272],[.562,.277],[.49,.279],[0,.279]];
   lathe(roof,i=>tint(ivory,[.97,1,1,1,1,1,1,.985,.845,.72,.64,.65][i]),144);
   // Short swept markings echo the teal slivers on the stock fuselage.
   for(const side of [-1,1]){
     const n=polished?52:21;
     hull.grid(2,n,(i,j)=>{
       const t=j/n,a=side*(.32+1.63*t),neck=sin(PI*t);
       const r=1.073-.218*t+(i-1)*.034*neck;
       let z=1;while(z<roof.length-1&&roof[z][0]>r)z++;
       const [r0,h0]=roof[z-1],[r1,h1]=roof[z],f=(r-r0)/(r1-r0);
       let point=rp(a,r,mix(h0,h1,f)+.0019);
       point.normal=unit(rp(a,-(h1-h0)/(r1-r0),1));return point;
     },stripe,{flip:side===-1})
   }
   // Opaque cabin. Its geometry is part of the main depth pass.
   lathe([[.632,.264],[.621,.28],[.604,.297],[.578,.306],[.536,.308],[.508,.295]],i=>tint(accent,[.82,.97,1,1,.86,.49][i]),128);
   lathe([[.569,.297],[.559,.316],[.546,.325],[.514,.327],[.495,.311]],graphite,128);
   lathe(seq(polished?33:12,t=>[.534*cos(t*PI/2),.318+.421*sin(t*PI/2)]),glass,128);
   // One leg is instanced three times only when landing.
   mesh=foot;
   const p0=[0,-.238,.73],p1=[0,-.421,.832],p2=[0,-.561,.915];
   rod(p0,p1,.052,graphite,18);rod(p1,p2,.036,alloy,18);
   orb(p0,[.095,.054,.09],graphite,I,20,12);
   orb(p1,[.061,.058,.06],graphite,I,18,12);
   orb(p2,[.102,.049,.122],accent,I,24,12,.76);
   orb([0,-.59,.915],[.103,.031,.124],graphite,I,24,12,.63);
   return {hull:hull.finish(),belt:belt.finish(),foot:foot.finish(),lights,p0};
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
  const hull=mul3(orientation,rotY(m.body)),belt=mul3(orientation,rotY(m.band));
  const base={...command,kind:MATERIAL.ship,ovni:true,thrust:power,whiteGlow,bayPlane};
  renderer.solid.push({...base,mesh:model.hull,orientation:hull},{...base,mesh:model.belt,orientation:belt});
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
  glow(eye(orientation,[0,-.378,0]),.53+power*.28,[.05,1,.87],.29+.28*power);
  if(renderer.ready&&size*renderer.focal/Math.max(.11,-center[2])>37){
    for(const pos of model.lights){
      const at=eye(belt,pos);
      if(at[2]>center[2])glow(at,.185,[.03,.91,1],.32+.085*Math.sin(m.phase*4));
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
    renderer.glow(foot,.72,[.07,1,.85],.40*beam);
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
        tint:[.075,.99,.88],alpha:beam*(.37+.04*Math.sin(4*t))});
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
