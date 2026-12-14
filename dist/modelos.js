"use strict";
const TAU=2*Math.PI;
const IDENTITY3=[1,0,0,0,1,0,0,0,1];
const vdot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const vcross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function unit(v){const n=Math.hypot(...v)||1;return [v[0]/n,v[1]/n,v[2]/n];}
function apply3(m,v){return [m[0]*v[0]+m[3]*v[1]+m[6]*v[2],m[1]*v[0]+m[4]*v[1]+m[7]*v[2],m[2]*v[0]+m[5]*v[1]+m[8]*v[2]];}
function mul3(a,b){return [...apply3(a,b.slice(0,3)),...apply3(a,b.slice(3,6)),...apply3(a,b.slice(6,9))];}
function rotX(t){const c=Math.cos(t),s=Math.sin(t);return [1,0,0,0,c,s,0,-s,c];}
function rotY(t){const c=Math.cos(t),s=Math.sin(t);return [c,0,-s,0,1,0,s,0,c];}
function rotZ(t){const c=Math.cos(t),s=Math.sin(t);return [c,s,0,-s,c,0,0,0,1];}
const RING_ORIENTATION=mul3(rotZ(.26),rotX(.39));
function asQuaternion(m){
  let x,y,z,w;const trace=m[0]+m[4]+m[8];
  if(trace>0){const s=2*Math.sqrt(trace+1);w=s/4;x=(m[5]-m[7])/s;y=(m[6]-m[2])/s;z=(m[1]-m[3])/s;}
  else if(m[0]>m[4]&&m[0]>m[8]){const s=2*Math.sqrt(1+m[0]-m[4]-m[8]);x=s/4;y=(m[3]+m[1])/s;z=(m[6]+m[2])/s;w=(m[5]-m[7])/s;}
  else if(m[4]>m[8]){const s=2*Math.sqrt(1+m[4]-m[0]-m[8]);y=s/4;x=(m[3]+m[1])/s;z=(m[7]+m[5])/s;w=(m[6]-m[2])/s;}
  else{const s=2*Math.sqrt(1+m[8]-m[0]-m[4]);z=s/4;x=(m[6]+m[2])/s;y=(m[7]+m[5])/s;w=(m[1]-m[3])/s;}
  return [x,y,z,w];
}
function blendRotation(a,b,t){
  if(t<=0)return a;if(t>=1)return b;
  const q=asQuaternion(a),r=asQuaternion(b);
  const sign=q.reduce((n,v,i)=>n+v*r[i],0)<0?-1:1;
  return quaternionRotation(q.map((n,i)=>n*(1-t)+r[i]*t*sign));
}
function quaternionRotation(q){
  const length=Math.hypot(...q);
  if(length<1e-10)return IDENTITY3;
  const [x,y,z,w]=q.map(n=>n/length);
  return [1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)];
}

// Interleaved position, outward normal, UV, and surface colour/gloss.
const VERTEX_SIZE=12;
class MeshBuilder {
  constructor(){this.vertices=[];this.indices=[];}
  grid(rows,cols,position,paint,options={}){
    const offset=this.vertices.length/VERTEX_SIZE,stride=cols+1,points=[];
    for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++)points.push(position(r,c));
    const at=(r,c)=>points[r*stride+c];
    for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){
      const p=at(r,c);
      let n=p.normal;
      if(!n){
        const left=at(r,c===0&&options.wrap?cols-1:Math.max(0,c-1)),right=at(r,c===cols&&options.wrap?1:Math.min(cols,c+1));
        const top=at(Math.max(0,r-1),c),bottom=at(Math.min(rows,r+1),c);
        const col=right.map((s,j)=>s-left[j]),row=bottom.map((s,j)=>s-top[j]);
        n=unit(options.flip?vcross(row,col):vcross(col,row));
      }
      const surface=typeof paint==="function"?paint(r,c):paint;
      this.vertices.push(...p,...n,...(p.uv||[c/cols,r/rows]),...surface);
      if(r<rows&&c<cols){
        const a=offset+r*stride+c,b=a+1,k=a+stride,d=k+1;
        if(options.flip)this.indices.push(a,k,b,b,k,d);else this.indices.push(a,b,k,b,d,k);
      }
    }
  }
  finish(){return {vertices:new Float32Array(this.vertices),indices:new Uint16Array(this.indices)};}
}
const WHITE_PAINT=[1,1,1,.26];
function heightAt(field,u,v){
  if(!field)return 0;
  const {pixels,w,h}=field;
  const x=((u%1+1)%1)*w-.5,y=Math.max(0,Math.min(h-1,v*h-.5));
  const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0;
  const l=(x0+w)%w,r=(l+1)%w,b=Math.min(h-1,y0+1);
  const value=(pixels[y0*w+l]*(1-fx)+pixels[y0*w+r]*fx)*(1-fy)+(pixels[b*w+l]*(1-fx)+pixels[b*w+r]*fx)*fy;
  return (value/255-.5)*.2;
}
function planetGeometry(field,cols,rows){
  const builder=new MeshBuilder();
  builder.grid(rows,cols,(r,c)=>{
    const u=c/cols,v=r/rows,theta=(u-.5)*TAU,phi=(.5-v)*Math.PI;
    const cs=Math.cos(theta),sn=Math.sin(theta),cp=Math.cos(phi),sp=Math.sin(phi);
    const pole=r===0||r===rows;
    const height=heightAt(field,pole?.5:u,v),radius=1+height;
    const su=pole?0:(heightAt(field,u+1/cols,v)-heightAt(field,u-1/cols,v))*cols/(2*TAU*Math.max(cp,.05));
    const sv=pole?0:(heightAt(field,u,v+1/rows)-heightAt(field,u,v-1/rows))*rows/(2*Math.PI);
    const n=[cp*sn,sp,cp*cs],p=n.map(a=>a*radius);
    p.normal=unit([n[0]-su*cs-sv*sp*sn,n[1]+sv*cp,n[2]+su*sn-sv*sp*cs]);
    return p;
  },WHITE_PAINT,{flip:true});return builder.finish();
}
function ringGeometry(){
  const mesh=new MeshBuilder(),radial=34,segments=208;
  mesh.grid(radial,segments,(r,c)=>{
    const radius=1.24+.49*r/radial,theta=TAU*c/segments;
    const p=[radius*Math.cos(theta),0,radius*Math.sin(theta)];p.normal=[0,1,0];p.uv=[radius,c/segments];return p;
  },WHITE_PAINT,{wrap:true});return mesh.finish();
}
const SHUTTLE_PAINT={
  ivory:[.96,.91,.78,.30],orange:[.99,.335,.074,.38],tip:[1,.56,.15,.35], graphite:[.12,.16,.195,.57],
  alloy:[.50,.57,.60,.66],trim:[.83,.78,.64,.54],stripe:[.19,.41,.44,.4],glass:[.025,.27,.32,.97],glow:[.17,.89,1,2.0],core:[.78,.98,1,2.0]
};
const SHIP_OPTIONS={
  paint:[
    {id:"solar",name:"Solar",color:"#fa8340",finish:{}},
    {id:"azul",name:"Azul lunar",color:"#5aaaff",finish:{ivory:[.38,.62,.89,.35],orange:[.08,.32,.77,.40],tip:[.44,.84,1,.35]}},
    {id:"menta",name:"Aurora",color:"#50d6b6",finish:{ivory:[.65,.90,.83,.34],orange:[.08,.62,.51,.38],tip:[.58,.99,.76,.34]}},
    {id:"violeta",name:"Nebulosa",color:"#af87fa",finish:{ivory:[.70,.61,.87,.34],orange:[.43,.22,.74,.40],tip:[.90,.63,1,.35]}},
    {id:"coral",name:"Coral",color:"#fa6d7c",finish:{ivory:[.95,.71,.67,.33],orange:[.83,.14,.24,.40],tip:[1,.56,.52,.35]}},
    {id:"grafite",name:"Grafite",color:"#758494",finish:{ivory:[.28,.34,.40,.52],orange:[.11,.17,.23,.58],tip:[.99,.74,.24,.34]}}
  ],
  wings:[{id:"delta",name:"Delta"},{id:"flecha",name:"Flecha"},{id:"arco",name:"Arco"}],
  engine:[{id:"duplo",name:"Duplo"},{id:"central",name:"Central"},{id:"triplo",name:"Triplo"}]
};
const SHIP_AXES=["wingX","wingY","span","motorX","motorY","powerSize","finX","finY"];
function shipOutfit(input){
  const outfit={};
  for(const [part,options] of Object.entries(SHIP_OPTIONS)){
    outfit[part]=(options.find(item=>item.id===input?.[part])||options[0]).id;
  }
  for(const key of SHIP_AXES)outfit[key]=Number.isInteger(input?.[key])?Math.max(-100,Math.min(100,input[key])):0;
  return outfit;
}
const WING_PROFILES={
  delta:[[.29,-.68,.48,-.040,.093],[.45,-.76,.37,-.040,.092],[.63,-.80,.12,-.040,.077],[.83,-.84,-.13,-.029,.057],[.99,-.87,-.37,-.005,.043],[1.04,-.86,-.47,.009,.032],[1.075,-.82,-.59,.022,.020],[1.09,-.75,-.67,.026,.008]],
  flecha:[[.29,-.67,.55,-.04,.094],[.47,-.76,.34,-.035,.09],[.72,-.88,.02,-.027,.066],[.96,-1.06,-.36,-.018,.055],[1.12,-1.21,-.69,-.006,.041],[1.21,-1.29,-.91,.035,.029],[1.28,-1.34,-1.10,.09,.019],[1.33,-1.33,-1.27,.15,.007]],
  arco:[[.29,-.70,.39,-.045,.106],[.49,-.80,.45,-.04,.10],[.76,-.81,.38,-.018,.083],[.96,-.74,.24,.014,.068],[1.08,-.59,.11,.065,.057],[1.15,-.44,.035,.17,.042],[1.19,-.31,-.015,.29,.029],[1.20,-.18,-.09,.36,.010]]
};
// Fit each cross section without overshooting the defined hull and wing dimensions.
function roundedProfile(stations,steps){
  if(steps===1)return stations;
  const widths=stations.slice(1).map((row,i)=>row[0]-stations[i][0]);
  const secants=widths.map((span,i)=>stations[i].slice(1).map((v,k)=>(stations[i+1][k+1]-v)/span));
  const tangents=stations.map((row,i)=>row.slice(1).map((_,k)=>{
    if(i===0)return secants[0][k];
    if(i===stations.length-1)return secants[i-1][k];
    const a=secants[i-1][k],b=secants[i][k];
    if(a*b<=0)return 0;
    const p=2*widths[i]+widths[i-1],q=widths[i]+2*widths[i-1];return (p+q)/(p/a+q/b);
  }));
  const result=[];
  for(let i=0;i<widths.length;i++)for(let j=0;j<steps;j++){
    const t=j/steps,t2=t*t,t3=t2*t,span=widths[i];
    result.push([stations[i][0]+t*span,...stations[i].slice(1).map((v,k)=>
      (2*t3-3*t2+1)*v+(t3-2*t2+t)*span*tangents[i][k]+(3*t2-2*t3)*stations[i+1][k+1]+(t3-t2)*span*tangents[i+1][k])]);
  }
  result.push(stations[stations.length-1]);return result;
}
// Shared local coordinates for the mesh and its on-screen grips.
function shipFit(o){
  const x=(o.motorX||0)*.00125,y=-.036+(o.motorY||0)*.00145;
  const size=1+(o.powerSize||0)*.0017;
  const wing=([z,a,b,h,r])=>{
    const t=Math.min(1,(z-.29)/.55);
    const offset=(o.wingX||0)*.0032;
    return [.29+(z-.29)*(1+(o.span||0)*.0029),a+offset,b+offset,h+(o.wingY||0)*(.00085+.0018*t),r];
  };
  const fin=([h,a,b,r])=>{
    const offset=(o.finX||0)*(.0009+.0022*(h-.16));
    return [.16+(h-.16)*(1+(o.finY||0)*.0042),a+offset,b+offset,r];
  };
  return {x,y,size,wing,fin};
}
function shuttleGeometry(polished=true,outfit=shipOutfit()){
  const paint=SHIP_OPTIONS.paint.find(item=>item.id===outfit.paint);
  const hull=new MeshBuilder(),jet=new MeshBuilder(),p={...SHUTTLE_PAINT,...paint.finish};
  const steps=polished?3:1,arc=polished?56:32,ribs=polished?34:20;
  function loft(sections,paint,z0=0,y0=0,cols=arc){
    hull.grid(sections.length-1,cols,(i,c)=>{
      const [x,center,width,height]=sections[i],angle=c/cols*TAU;
      return [x,y0+center+height*Math.cos(angle),z0+width*Math.sin(angle)];
    },paint,{wrap:true});
  }
  const body=[[-1.03,-.045,.17,.17],[-.97,-.032,.41,.27],[-.78,-.010,.49,.32],[-.48,.01,.51,.355],[-.15,.025,.49,.365],[.16,.025,.425,.335],[.41,.005,.352,.276],[.64,-.018,.277,.202],[.77,-.029,.213,.151]];
  const skin=roundedProfile(body,steps);
  loft(skin,p.ivory);
  loft(roundedProfile([[.765,-.029,.214,.152],[.85,-.035,.170,.124],[.98,-.036,.095,.074],[1.055,-.030,.035,.033],[1.071,-.028,.002,.002]],steps),p.orange);
  function dome(length,width,base,rise,paint){
    const rows=polished?22:14,cols=polished?72:40;
    hull.grid(rows,cols,(i,c)=>{
      const t=i/rows*Math.PI/2,a=c/cols*TAU,ex=Math.cos(t)*Math.cos(a),ez=Math.cos(t)*Math.sin(a);
      const q=[.035+length*ex,base+rise*Math.sin(t)-.125*ex*ex,width*ez];
      if(i===rows)q.normal=[0,1,0];return q;
    },paint,{wrap:true,flip:true});
  }
  dome(.61,.373,.315,.115,p.trim);
  dome(.568,.347,.343,.11,p.graphite);
  dome(.542,.321,.357,.275,p.glass);
  const fit=shipFit(outfit),stations=WING_PROFILES[outfit.wings].map(fit.wing);
  const wingSkin=roundedProfile(stations,steps).slice();
  const [tipSpan,tail,nose,tipY,tipThickness]=stations[stations.length-1];
  const tipX=(tail+nose)/2,capRows=polished?4:2;
  // Close the outer edge with a rounded continuation of the same skin.
  for(let i=1;i<=capRows;i++){
    const angle=i/capRows*Math.PI/2,radius=i===capRows?0:Math.cos(angle);
    const halfChord=(nose-tail)*.5*radius;
    wingSkin.push([tipSpan+tipThickness*Math.sin(angle),tipX-halfChord,tipX+halfChord,tipY,tipThickness*radius]);
  }
  const paintStart=stations[5][0],paintEnd=stations[6][0];
  // The fuselage blocks ambient light where each wing meets the hull.
  const wingPaint=wingSkin.map(([span])=>{
    const tint=Math.min(1,Math.max(0,(span-paintStart)/(paintEnd-paintStart)));
    const paint=p.orange.map((base,i)=>base+(p.tip[i]-base)*tint);
    const distance=(span-.36)/.31;
    const shade=1-.28*Math.exp(-distance*distance);
    return [paint[0]*shade,paint[1]*shade,paint[2]*shade,paint[3]];
  });
  for(const side of [-1,1]){
    hull.grid(5*steps,2,(r,c)=>{
      const [x,y,width,height]=skin[r+2*steps],row=r/steps,taper=Math.min(1,.14+.87*Math.min(row,5-row));
      const angle=1.20+(c/2-.5)*.125*taper;
      const q=[x,y+(height+.004)*Math.cos(angle),side*(width+.004)*Math.sin(angle)];
      q.normal=[0,Math.cos(angle),side*Math.sin(angle)];return q;
    },p.stripe);
    hull.grid(wingSkin.length-1,ribs,(r,c)=>{
      const [z,tail,nose,y,thick]=wingSkin[r],a=TAU*c/ribs;
      const point=[(tail+nose)/2+(nose-tail)*Math.cos(a)/2,y+thick*Math.sin(a),side*z];
      if(r===wingSkin.length-1)point.normal=[0,0,side];
      return point;
    },r=>wingPaint[r],{wrap:true,flip:side<0});
  }
  const pods=outfit.engine==="central"?[[0,1.55]]:outfit.engine==="triplo"?[[-.43,.79],[0,1.12],[.43,.79]]:[[-.288,1],[.288,1]];
  for(const [offset,factor] of pods){
    const scale=factor*fit.size,z=offset*fit.size;
    const nozzle=(stations,material)=>loft(stations.map(([x,r])=>[x+fit.x,0,r*scale,r*scale]),material,z,fit.y);
    nozzle([[-1.215,.19],[-1.174,.206],[-1.05,.225],[-.91,.231],[-.79,.208],[-.74,.174]],p.graphite);
    nozzle([[-1.052,.225],[-1.046,.230],[-1.020,.231],[-1.014,.227]],p.alloy);
    nozzle([[-1.237,.182],[-1.225,.202],[-1.183,.208],[-1.163,.202]],p.alloy);
    if(outfit.engine==="central")nozzle([[-.96,.229],[-.95,.239],[-.91,.239],[-.90,.23]],p.orange);
    const bands=[[-1.238,.184],[-1.246,.162],[-1.228,.145],[-1.198,.128],[-1.185,.082],[-1.183,.002]];
    hull.grid(bands.length-1,arc,(r,c)=>{
      const [x,rad]=bands[r],a=TAU*c/arc,q=[x+fit.x,fit.y+rad*scale*Math.cos(a),z+rad*scale*Math.sin(a)];q.normal=[-1,0,0];return q;
    },r=>r<2?p.alloy:r===2?p.graphite:r<5?p.glow:p.core,{wrap:true,flip:true});
    jet.grid(10,22,(r,c)=>{
      const u=r/10,a=TAU*c/22,rad=scale*(.123*Math.pow(1-u,.65)+.0003),q=[-1.231+fit.x-u*1.5,fit.y+rad*Math.cos(a),z+rad*Math.sin(a)];
      q.normal=[0,Math.cos(a),Math.sin(a)];q.uv=[u,c/22];return q;
    },p.glow,{wrap:true,flip:true});
  }
  const fin=[[.16,-.96,-.30,.091],[.31,-.99,-.40,.079],[.52,-1.025,-.57,.059],[.68,-1.04,-.72,.042],[.74,-1.026,-.78,.03],[.77,-.981,-.856,.012]];
  const tailSkin=roundedProfile(fin.map(fit.fin),steps);
  hull.grid(tailSkin.length-1,ribs,(r,c)=>{
    const [y,tail,nose,width]=tailSkin[r],a=TAU*c/ribs;
    return [(tail+nose)/2+(nose-tail)*Math.cos(a)/2,y,width*Math.sin(a)];
  },r=>r>3*steps?p.tip:p.orange,{wrap:true,flip:true});
  return {hull:hull.finish(),exhaust:jet.finish()};
}
