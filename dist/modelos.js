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
  wings:[{id:"delta",name:"Delta"},{id:"flecha",name:"Flecha"},{id:"arco",name:"Arco"},
    {id:"flechaRaio",name:"Raio"},
    {id:"flechaFalcao",name:"Falcão"},
    {id:"flechaJato",name:"Jato"},
    {id:"flechaEco",name:"Eco"},
    {id:"arcoLua",name:"Lua"},
    {id:"arcoOnda",name:"Onda"},
    {id:"arcoConcha",name:"Concha"},
    {id:"arcoSatelite",name:"Satélite"}],
  engine:[{"id":"central","name":"Central"},{"id":"sp559","name":"Pulso"},{"id":"sp602","name":"Fluxo"},{"id":"sp604","name":"Rotor"},{"id":"sp622","name":"Halo"},{"id":"duplo","name":"Duplo"},{"id":"eclipse2","name":"Eclipse"},{"id":"vetor2","name":"Vetor"},{"id":"orbita2","name":"Órbita"},{"id":"triplo","name":"Triplo"},{"id":"delta3","name":"Tríade"},{"id":"arco3","name":"Arco"},{"id":"prisma3","name":"Prisma"}]
};
SHIP_OPTIONS.paint.push(
  {"id":"eclipse","name":"Eclipse","color":"#29273f","finish":{"ivory":[0.082,0.09,0.173,0.44],"orange":[0.655,0.541,1,0.46],"tip":[0.161,0.153,0.247,0.55]}},
  {"id":"ouro","name":"Ouro","color":"#ffbc40","finish":{"ivory":[1,0.855,0.439,0.44],"orange":[0.612,0.286,0.063,0.46],"tip":[1,0.737,0.251,0.55]}},
  {"id":"gelo","name":"Gelo","color":"#d9f8ff","finish":{"ivory":[0.918,0.98,1,0.44],"orange":[0.376,0.647,0.808,0.46],"tip":[0.851,0.973,1,0.55]}},
  {"id":"magma","name":"Magma","color":"#f44322","finish":{"ivory":[0.204,0.118,0.176,0.44],"orange":[1,0.286,0.129,0.46],"tip":[0.957,0.263,0.133,0.55]}},
  {"id":"jade","name":"Jade","color":"#148965","finish":{"ivory":[0.11,0.251,0.294,0.44],"orange":[0.282,0.957,0.639,0.46],"tip":[0.078,0.537,0.396,0.55]}},
  {"id":"rosa","name":"Chiclete","color":"#ff76bf","finish":{"ivory":[1,0.686,0.835,0.44],"orange":[0.996,0.137,0.545,0.46],"tip":[1,0.463,0.749,0.55]}},
  {"id":"cosmos","name":"Cosmos","color":"#5540d8","finish":{"ivory":[0.157,0.133,0.349,0.44],"orange":[0.529,0.4,0.98,0.46],"tip":[0.333,0.251,0.847,0.55]}},
  {"id":"abissal","name":"Abissal","color":"#00bded","finish":{"ivory":[0.035,0.18,0.345,0.44],"orange":[0.02,0.898,0.988,0.46],"tip":[0,0.741,0.929,0.55]}},
  {"id":"cobre","name":"Cobre","color":"#b86641","finish":{"ivory":[0.753,0.482,0.337,0.44],"orange":[0.325,0.2,0.259,0.46],"tip":[0.722,0.4,0.255,0.55]}},
  {"id":"limonada","name":"Limonada","color":"#c0ec48","finish":{"ivory":[0.153,0.267,0.278,0.44],"orange":[0.733,0.929,0.216,0.46],"tip":[0.753,0.925,0.282,0.55]}},
  {"id":"rubi","name":"Rubi","color":"#a92351","finish":{"ivory":[0.62,0.075,0.216,0.44],"orange":[0.992,0.784,0.549,0.46],"tip":[0.663,0.137,0.318,0.55]}},
  {"id":"perola","name":"Pérola","color":"#fff8e6","finish":{"ivory":[1,0.976,0.937,0.44],"orange":[0.761,0.6,0.404,0.46],"tip":[1,0.973,0.902,0.55]}}
);

// Mesh IDs refer to object groups in the supplied OBJ, normalized around their bounding boxes.
const importedParts={"wings":[[717,727,749,760,764,775,778],"Brisa Vento Vórtice Estrela Orion Coral Dragão"]};
SHIP_OPTIONS.cockpit=[{id:"bolha",name:"Bolha"},{id:"sp469",name:"Cometa"},
  {id:"sp480",name:"Atlas"},{id:"sp486",name:"Órbita"},{id:"sp496",name:"Aurora"}];
SHIP_OPTIONS.nose=[{id:"original",name:"Clássica"},{id:"sp7",name:"Vega"},{id:"sp39",name:"Farol"},
  {id:"manta",name:"Manta"},{id:"polar",name:"Polar"}];
SHIP_OPTIONS.fin=[{"id":"reta","name":"Clássica"},{"id":"sp727","name":"Vento"},{"id":"sp753","name":"Planador"},{"id":"sp764","name":"Orion"},{"id":"vela","name":"Vela"},{"id":"lince","name":"Lince"},{"id":"gemini","name":"Gêmeas"},{"id":"auroraV","name":"Aurora"},{"id":"tesoura","name":"Tesoura"},{"id":"andorinha","name":"Andorinha"},{"id":"coroa","name":"Coroa"},{"id":"tridente","name":"Tridente"},{"id":"leque","name":"Leque"}];
for(const [part,[ids,names]] of Object.entries(importedParts)){
  ids.forEach((mesh,i)=>SHIP_OPTIONS[part].push({id:"sp"+mesh,name:names.split(" ")[i],mesh}));
}
const SHIP_AXES=["wingX","wingY","span","wingRoll","wingBank","wingSweep","wingFlip","wingCurve","wingWidth","motorX","motorY","powerSize","finX","finY","finSize","glassX","glassY","glassSize","noseSize"];
const decodedParts=new Map();
function partData(id){
  if(decodedParts.has(id))return decodedParts.get(id);
  const [dims,encoded]=SHIP_PACK[id],alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes=new Uint8Array(Math.floor(encoded.replace(/=+$/,"").length*6/8));
  let bits=0,acc=0,i=0;
  for(const c of encoded){
    if(c==="=")break;
    acc=(acc<<6)|alphabet.indexOf(c);bits+=6;
    if(bits>=8){bits-=8;bytes[i++]=(acc>>bits)&255;}
  }
  const n=bytes[0]+256*bytes[1],vertices=[],indices=[];
  for(let j=2;j<2+n*7;j+=7)vertices.push([bytes[j]/255-.5,bytes[j+1]/255-.5,bytes[j+2]/255-.5,
    bytes[j+3]/127-1,bytes[j+4]/127-1,bytes[j+5]/127-1,bytes[j+6]]);
  for(let j=2+7*n;j<bytes.length;j+=2)indices.push(bytes[j]+256*bytes[j+1]);
  const result={vertices,indices,dims};decodedParts.set(id,result);return result;
}
// Per silhouette: chord, span, thickness, leading-edge direction, root offset.
const wingCuts={
  717:[.93,.98,.115,-1,.02],727:[.68,1.06,.125,1,0],
  749:[1.06,.84,.11,-1,.04],760:[.92,.90,.16,-1,.02],
  764:[.82,.81,.115,-1,-.12],775:[1.02,.80,.19,1,.025],
  778:[.72,.93,.115,1,-.15]
};
// Work in one local frame for both sides. Rotate around the root, not the ship.
function wingPose(o){
  const rotation=mul3(rotX(-o.wingBank*.0052),mul3(rotY(o.wingSweep*.008),rotZ(o.wingRoll*Math.PI/100)));
  const flip=o.wingFlip?-1:1;
  const x=-.19+.0026*o.wingX,y=-.03+.0011*o.wingY;
  return (v,side,normal=false)=>{
    const [a,b,c]=apply3(rotation,[(v[0]-(normal?0:x))*flip,v[1]-(normal?0:y),side*v[2]-(normal?0:.28)]);
    if(normal)return [a,b,side*c];
    // Ease the outer edge inside the landing gear and hangar clearance envelope.
    const limit=(n,start,margin)=>n<=start?n:start+margin*Math.tanh((n-start)/margin);
    const u=a+x,h=b+y;
    return [u<0?-limit(-u,1.23,.16):limit(u,1.1,.22),
      h<0?-limit(-h,.36,.16):limit(h,.72,.15),side*limit(c+.28,1.52,.16)];
  };
}
function partMount(o,part,side=1){
  if(part!=="wings")return null;
  const id=Number(o[part]?.slice(2));
  if(!id||!SHIP_PACK[id])return null;
  const data=partData(id),[dx,dy,dz]=data.dims;
  let axes,scale,center;
  if(part==="wings"){
    const [chord,reach,thick,dir,offset]=wingCuts[id];
    const span=reach*(1+.004*o.span);
    axes=[0,2,1];scale=[dir*chord*(1+.0026*o.span),-thick,-span*side];
    center=[-.19+.0026*o.wingX+offset,-.03+.0011*o.wingY,side*(.26+span/2)];
  }else return null;
  return {data,axes,scale,center};
}
function addPart(builder,o,part,p,side=1){
  const mount=partMount(o,part,side);
  if(!mount)return false;
  const {data,axes,scale,center}=mount;
  const start=builder.vertices.length/VERTEX_SIZE;
  for(const vertex of data.vertices){
    const q=axes.map((a,j)=>center[j]+scale[j]*vertex[a]);
    const normal=unit(axes.map((a,j)=>vertex[a+3]/scale[j]));
    const group=vertex[6];
    let paint=[p.orange,p.tip,p.ivory,p.trim,p.alloy,p.graphite][group%6];
    if(part==="wings")paint=vertex[1]<-.38?p.tip:group===3?p.stripe:p.orange;
    builder.vertices.push(...q,...normal,0,0,...paint);
  }
  for(const i of data.indices)builder.indices.push(start+i);
  return true;
}
// Resolve discontinued meshes on read, preserving the student's paint and adjustments.
const replacementPart={
  wings:{sp753:"sp775",sp757:"sp778",sp768:"sp778",sp771:"sp764",sp784:"sp727"},
  fin:{sp717:"sp753",sp749:"sp753",sp760:"sp727",sp771:"sp764",sp775:"sp753"},
  engine:{sp561:"sp559",sp596:"sp604",sp598:"sp604",sp600:"sp604",sp606:"sp622",sp608:"sp602",sp610:"sp622"},
  cockpit:{sp465:"sp469",sp474:"sp480",sp488:"sp486",sp498:"sp496"},
  nose:{sp15:"sp7",sp23:"sp39",sp28:"sp7",sp34:"sp39",sp46:"sp7",sp54:"sp39"}
};
const SHIP_TINTS={bodyColor:"Corpo",wingsColor:"Asas",engineColor:"Propulsores",cockpitColor:"Cabine",noseColor:"Ponta",finColor:"Cauda"};
// Decals use coordinates in a part's local frame. Never accept an image or a
// URL from a saved outfit. The same list of designs is used by the API.
const DECAL_LIMIT=12;
const DECAL_DESIGNS=[
  {id:"fire",name:"Fogo",price:200,aspect:2.05},
  {id:"bolt",name:"Trovão",price:175,aspect:1.68,color:"#ffcf26"},
  {id:"dragon",name:"Dragão",price:250,aspect:1.62,color:"#f5f8ff"},
  {id:"race",name:"Corrida",price:150,aspect:2.4},
  {id:"rally",name:"Rali 07",price:175,aspect:1.55,color:"#fff343"},
  {id:"claw",name:"Garras",price:200,aspect:1.7,color:"#f83253"},
  {id:"single",name:"Listra única",price:100,aspect:5.4,color:"#ff334d"},
  {id:"double",name:"Dupla",price:125,aspect:4.2,color:"#299bff"},
  {id:"triple",name:"Tripla",price:150,aspect:3.5,color:"#ffcf29"},
  {id:"comet",name:"Cometa",price:175,aspect:2.35,color:"#28edda"},
  {id:"wings",name:"Falcão",price:225,aspect:2.05,color:"#67aaff"},
  {id:"orbit",name:"Órbita",price:200,aspect:1.75}
];
function readDecals(list,disc=false){
  const parts=disc?["body","cockpit",...OVNI_MOUNTS]:["body","nose","cockpit","leftWing","rightWing","fin"];
  if(!Array.isArray(list)||list.length>DECAL_LIMIT)return null;
  const result=[];
  const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
  const triple=(v,min)=>Array.isArray(v)&&v.length===3&&v.every(x=>integer(x,min,1000));
  for(const d of list){
    const design=DECAL_DESIGNS.find(item=>item.id===d?.id);
    if(!design||!parts.includes(d.part)||
      !triple(d.p,0)||!triple(d.n,-1000)||Math.abs(Math.hypot(...d.n)-1000)>2||
      !integer(d.angle,0,359)||!integer(d.scale,40,200)||typeof d.flip!=="boolean")return null;
    const decal={id:d.id,part:d.part,p:d.p.slice(),n:d.n.slice(),angle:d.angle,scale:d.scale,flip:d.flip};
    if(design.color){
      if(typeof d.color!=="string"||!/^#[0-9a-f]{6}$/i.test(d.color))return null;
      decal.color=d.color.toLowerCase();
    }else if(d.color!==undefined)return null;
    result.push(decal);
  }
  return result;
}
// The disc has its own fittings, but shared designs keep their original unlock keys.
const OVNI_OPTIONS={
  disc:[{id:"classic",name:"Clássico"},{id:"saturn",name:"Saturno"},{id:"prism",name:"Prisma"},
    {id:"lotus",name:"Lótus"},{id:"vortex",name:"Vórtice"},{id:"titan",name:"Titã"},
    {id:"stellar",name:"Estelar"},{id:"manta",name:"Arraia"},{id:"reactor",name:"Reator"}],
  canopy:[...SHIP_OPTIONS.cockpit,{id:"crystal",name:"Cristal"},
    {id:"horizon",name:"Horizonte"},{id:"triad",name:"Tríade"},{id:"beacon",name:"Farol"}],
  lights:[{id:"oval",name:"Ovais"},{id:"pulse",name:"Pulso"},{id:"arc",name:"Arcos"},
    {id:"twin",name:"Gêmeas"},{id:"star",name:"Estrelas"},{id:"ion",name:"Íon"}],
  pattern:[{id:"sweep",name:"Rastro"},{id:"clean",name:"Liso"},{id:"rays",name:"Raios"},
    {id:"compass",name:"Bússola"},{id:"circuit",name:"Circuito"},{id:"wave",name:"Ondas"}],
  accessory:[
    {id:"none",name:"Nenhum"},
    {id:"fan",name:"Hélice",family:"turbines"},
    {id:"jet",name:"Impulso",family:"turbines"},
    {id:"twinFan",name:"Dupla",family:"turbines"},
    {id:"ringFan",name:"Aro",family:"turbines"},
    {id:"pulseJet",name:"Pulso",family:"turbines"},
    {id:"triFan",name:"Trio",family:"turbines"},
    {id:"amethyst",name:"Ametista",family:"crystals"},
    {id:"diamond",name:"Diamante",family:"crystals"},
    {id:"cluster",name:"Aurora",family:"crystals"},
    {id:"sunstone",name:"Sol",family:"crystals"},
    {id:"moonstone",name:"Lua",family:"crystals"},
    {id:"ruby",name:"Rubi",family:"crystals"},
    {id:"orb",name:"Órbita",family:"sensors"},
    {id:"visor",name:"Visor",family:"sensors"},
    {id:"radar",name:"Radar",family:"sensors"},
    {id:"binocular",name:"Binóculo",family:"sensors"},
    {id:"antenna",name:"Antena",family:"sensors"},
    {id:"satellite",name:"Satélite",family:"sensors"}
  ],
  drive:SHIP_OPTIONS.engine
};
const OVNI_SHARED={canopy:"cockpit",drive:"engine"};
const OVNI_TINTS={bodyColor:"Disco",rimColor:"Aro",glassColor:"Cabine",markColor:"Grafismo",accessoryColor:"Acessórios",driveColor:"Propulsores",glowColor:"Luzes"};
// Stable IDs let a repeated design keep its pose, paint and stickers when
// its neighbour is removed. Nine full twin fans fit the 16-bit hull mesh.
const OVNI_MOUNTS=Array.from({length:9},(_,i)=>"slot"+(i+1));
const OVNI_MOUNT_LIMITS={orbit:[-180,180],reach:[-100,100],tilt:[-30,55],direction:[-180,180],roll:[-180,180],size:[-40,50]};
function accessoryFamily(id){return OVNI_OPTIONS.accessory.find(item=>item.id===id)?.family;}
function accessorySlots(id){
  const family=accessoryFamily(id);
  return !family?[]:OVNI_MOUNTS.slice(0,family==="crystals"?3:2);
}
// A saved pair or trio expands in place. Until the first edit it still
// uses its original representation, including the old socket numbering.
function ovniAccessories(kit){
  if(kit?.accessories)return kit.accessories;
  return Object.fromEntries(accessorySlots(kit?.accessory).map(id=>[id,{type:kit.accessory}]));
}
function readAccessories(input){
  if(!input||typeof input!=="object"||Array.isArray(input))return null;
  const entries=Object.entries(input);
  if(entries.length>OVNI_MOUNTS.length)return null;
  const items={};
  for(const [id,part] of entries){
    if(!OVNI_MOUNTS.includes(id)||!part||typeof part!=="object"||!accessoryFamily(part.type)||
       Object.keys(part).some(k=>k!=="type"&&k!=="color"))return null;
    items[id]={type:part.type};
    if(part.color!==undefined){
      if(typeof part.color!=="string"||!/^#[0-9a-f]{6}$/i.test(part.color))return null;
      items[id].color=part.color.toLowerCase();
    }
  }
  return items;
}
function readMountPoses(input,slots){
  if(!input||typeof input!=="object"||Array.isArray(input))return null;
  const poses={};
  for(const [id,axes] of Object.entries(input)){
    if(!slots.includes(id)||!axes||typeof axes!=="object"||Array.isArray(axes))return null;
    for(const [key,value] of Object.entries(axes)){
      if(key==="at"){
        // Millimetre precision in local ship coordinates. Snap to the actual
        // surface again at render time, even after a change of canopy or hull.
        if(!Array.isArray(value)||value.length!==3||!value.every(Number.isInteger)||
           Math.hypot(value[0],value[2])>1500||value[1]<-950||value[1]>1050||
           Object.hasOwn(axes,"orbit")||Object.hasOwn(axes,"reach"))return null;
        (poses[id]??={}).at=value.slice();continue;
      }
      if(!Object.hasOwn(OVNI_MOUNT_LIMITS,key)||!Number.isInteger(value))return null;
      const [lo,hi]=OVNI_MOUNT_LIMITS[key];
      if(value<lo||value>hi)return null;
      if(value)(poses[id]??={})[key]=value;
    }
  }
  return poses;
}
function trimAccessory(kit){
  const slots=Object.keys(ovniAccessories(kit));
  if(kit.mountPoses){
    const poses=Object.entries(kit.mountPoses).filter(([id])=>slots.includes(id));
    if(poses.length)kit.mountPoses=Object.fromEntries(poses);else delete kit.mountPoses;
  }
  if(kit.decals){
    const keep=kit.decals.filter(d=>!OVNI_MOUNTS.includes(d.part)||slots.includes(d.part));
    if(keep.length)kit.decals=keep;else delete kit.decals;
  }
}
// Read older saves without applying a wing pose or its decals to a different
// object. Purchases and the classic ship's own wings live outside this kit.
function restoreOvniKit(input){
  if(!input||!["blades","bladePoses","bladeColor"].some(k=>Object.hasOwn(input,k)))return input;
  const {blades,bladePoses,bladeColor,...kit}=input;
  if(Array.isArray(kit.decals)){
    kit.decals=kit.decals.filter(d=>!/^wing[123]$/.test(d?.part));
    if(!kit.decals.length)delete kit.decals;
  }
  return kit;
}
function readOvniKit(input){
  if(!input||typeof input!=="object"||Array.isArray(input))return null;
  const kit={};
  if(Object.hasOwn(input,"accessories")){
    if(Object.hasOwn(input,"accessory"))return null;
    const parts=readAccessories(input.accessories);
    if(!parts)return null;
    if(Object.keys(parts).length)kit.accessories=parts;
  }
  const slots=Object.keys(ovniAccessories(input));
  for(const [k,v] of Object.entries(input)){
    if(k==="accessories")continue;
    if(Object.hasOwn(OVNI_OPTIONS,k)){
      if(!OVNI_OPTIONS[k].some(item=>item.id===v))return null;
      kit[k]=v;
    }else if(Object.hasOwn(OVNI_TINTS,k)){
      if(typeof v!=="string"||!/^#[0-9a-f]{6}$/i.test(v))return null;
      if(k!=="glowColor"||v.toLowerCase()!==OVNI_GLOWS[0].color)kit[k]=v.toLowerCase();
    }else if(k==="mountPoses"){
      const poses=readMountPoses(v,slots);
      if(!slots.length||!poses)return null;
      if(Object.keys(poses).length)kit.mountPoses=poses;
    }else if(k==="decals"){
      const decals=readDecals(v,true);
      if(!decals||decals.some(d=>OVNI_MOUNTS.includes(d.part)&&!slots.includes(d.part)))return null;
      if(decals.length)kit.decals=decals;
    }else return null;
  }
  return kit;
}
function shipOutfit(input){
  const outfit={};
  if(input?.model==="ovni")outfit.model="ovni";
  const kit=readOvniKit(restoreOvniKit(input?.ovniKit));
  if(kit&&Object.keys(kit).length)outfit.ovniKit=kit;
  if(SHIP_OPTIONS.paint.some(p=>p.id===input?.ovniPaint))outfit.ovniPaint=input.ovniPaint;
  for(const [part,options] of Object.entries(SHIP_OPTIONS)){
    const choice=replacementPart[part]?.[input?.[part]]||input?.[part];
    outfit[part]=(options.find(item=>item.id===choice)||options[0]).id;
  }
  for(const key of SHIP_AXES)outfit[key]=Number.isInteger(input?.[key])?Math.max(-100,Math.min(100,input[key])):0;
  for(const key of Object.keys(SHIP_TINTS)){
    const hex=input?.[key];
    outfit[key]=typeof hex==="string"&&/^#[0-9a-f]{6}$/i.test(hex)?hex.toLowerCase():undefined;
  }
  outfit.wingFlip=Number(outfit.wingFlip===1);
  const decals=readDecals(input?.decals);
  if(decals?.length)outfit.decals=decals;
  return outfit;
}

// Base prices in credits. The original ship and one extra per category are free.
const SHIP_PRICES={
  wings:{delta:0,flecha:150,arco:150,flechaRaio:180,flechaFalcao:180,flechaJato:210,flechaEco:150,
    arcoLua:180,arcoOnda:210,arcoConcha:210,arcoSatelite:250,sp717:150,sp727:180,sp749:250,sp760:250,sp764:250,sp775:210,sp778:350},
  engine:{central:0,sp559:150,sp602:180,sp604:180,sp622:210,duplo:180,eclipse2:210,vetor2:210,orbita2:250,
    triplo:150,delta3:210,arco3:250,prisma3:350},
  cockpit:{bolha:0,sp469:150,sp480:150,sp486:180,sp496:250},
  nose:{original:0,sp7:150,sp39:150,manta:180,polar:210},
  fin:{reta:0,sp727:150,sp753:150,sp764:210,vela:150,lince:180,gemini:180,auroraV:210,tesoura:180,andorinha:210,coroa:210,tridente:250,leque:300}
};
const SHIP_BONUS={wings:"arco",engine:"triplo",cockpit:"sp469",nose:"sp7",fin:"sp727"};
// The two ships share purchases, but the Clássica's welcome bonuses only
// cover that ship. Only the original OVNI configuration has a zero price.
const OVNI_PRICES={
  disc:{classic:0,saturn:250,prism:210,lotus:250,vortex:300,titan:300,stellar:350,manta:300,reactor:350},
  canopy:{crystal:250,horizon:210,triad:300,beacon:350},
  lights:{oval:0,pulse:150,arc:180,twin:210,star:250,ion:300},
  pattern:{sweep:0,clean:150,rays:180,compass:210,circuit:250,wave:250},
  accessory:{none:0,fan:180,jet:210,twinFan:250,ringFan:300,pulseJet:300,triFan:350,
    amethyst:180,diamond:210,cluster:250,sunstone:300,moonstone:300,ruby:250,
    orb:180,visor:210,radar:250,binocular:250,antenna:210,satellite:350},
  ovniPaint:{solar:0,azul:150,menta:150,violeta:180,coral:150,grafite:180,eclipse:250,ouro:250,gelo:180,
    magma:210,jade:210,rosa:180,cosmos:250,abissal:210,cobre:210,limonada:180,rubi:250,perola:250,orange:150,custom:350},
  glow:{turquoise:0,blue:150,violet:180,pink:180,red:180,gold:210,white:150,custom:300}
};
const OVNI_GLOWS=[
  {id:"turquoise",name:"Turquesa",color:"#39ffdf"},{id:"blue",name:"Azul",color:"#3997ff"},
  {id:"violet",name:"Violeta",color:"#9656ff"},{id:"pink",name:"Rosa",color:"#ff51b7"},
  {id:"red",name:"Vermelho",color:"#ff4339"},{id:"gold",name:"Dourado",color:"#ffb929"},
  {id:"white",name:"Branco",color:"#ffffff"},{id:"custom",name:"Cores personalizadas"}
];
// Solar is the original two-tone finish. With the brush the same swatch
// applies solid orange. Arbitrary shades use a single permanent unlock.
const OVNI_PAINTS=[...SHIP_OPTIONS.paint,{id:"orange",name:"Laranja"},{id:"custom",name:"Cores personalizadas"}];
function ovniTintProduct(hex,glow=false){
  // The brush can also reach the lights. A palette paint keeps its price
  // and unlock there, independent of which surface the pilot picked first.
  const color=hex.toLowerCase();
  const paint=SHIP_OPTIONS.paint.find(p=>p.color===color);
  if(paint)return ["ovniPaint",paint.id==="solar"?"orange":paint.id];
  return glow?["glow",OVNI_GLOWS.find(p=>p.color===color)?.id||"custom"]:["ovniPaint","custom"];
}
function productPart(part,id){
  const shared=OVNI_SHARED[part];
  return shared&&Object.hasOwn(SHIP_PRICES[shared],id)?shared:part;
}
function shipPrice(part,id,workshop){
  if(part==="decals")return DECAL_DESIGNS.find(design=>design.id===id)?.price;
  const source=productPart(part,id);
  if(source!==part)return SHIP_PRICES[source][id];
  if(Object.hasOwn(OVNI_PRICES,part))return OVNI_PRICES[part][id];
  const starter=workshop?.starter?.[part]??SHIP_BONUS[part];
  return id===starter?0:SHIP_PRICES[part][id];
}
function productKey(part,id){return productPart(part,id)+":"+id;}
function shipOrder(outfit,workshop){
  const items={};
  if(workshop.unlimited)return items;
  // A design is unlocked once, regardless of the number of copies.
  function add(part,id){
    if(!id)return;
    const key=productKey(part,id);
    if(Object.hasOwn(workshop.purchases,key)||Object.hasOwn(items,key))return;
    const price=shipPrice(part,id,workshop);
    if(price>0)items[key]=price;
  }
  const disc=outfit.model==="ovni",active=disc?outfit.ovniKit||{}:outfit;
  if(disc){
    for(const part of Object.keys(OVNI_OPTIONS))if(part!=="accessory")add(part,active[part]);
    add("ovniPaint",outfit.ovniPaint);
    for(const field of Object.keys(OVNI_TINTS)){
      const hex=active[field];
      if(hex)add(...ovniTintProduct(hex,field==="glowColor"));
    }
    for(const item of Object.values(ovniAccessories(active))){
      add("accessory",item.type);
      if(item.color)add(...ovniTintProduct(item.color));
    }
  }else for(const part of Object.keys(SHIP_PRICES))add(part,active[part]);
  for(const decal of active.decals||[])add("decals",decal.id);
  return items;
}

// Used by the server for old test builds and by the workshop's "Usar só
// itens liberados". Preserve slot IDs, paid paint, poses and valid decals.
function withoutPendingOvni(outfit,items,equipped={}){
  const next={...outfit},kit={...outfit.ovniKit},prior=equipped.ovniKit||{};
  const pending=(part,id)=>id&&Object.hasOwn(items,productKey(part,id));
  if(pending("ovniPaint",next.ovniPaint))next.ovniPaint=equipped.ovniPaint||"solar";
  for(const part of Object.keys(OVNI_OPTIONS)){
    if(part==="accessory"||!pending(part,kit[part]))continue;
    if(prior[part]&&!pending(part,prior[part]))kit[part]=prior[part];else delete kit[part];
  }
  for(const field of Object.keys(OVNI_TINTS)){
    const glow=field==="glowColor";
    if(kit[field]&&pending(...ovniTintProduct(kit[field],glow)))delete kit[field];
  }
  if(pending("accessory",kit.accessory))delete kit.accessory;
  if(kit.accessories){
    const kept={};
    for(const [id,part] of Object.entries(kit.accessories)){
      if(pending("accessory",part.type))continue;
      kept[id]=part.color&&pending(...ovniTintProduct(part.color))?{type:part.type}:part;
    }
    if(Object.keys(kept).length)kit.accessories=kept;else delete kit.accessories;
  }
  if(kit.decals)kit.decals=kit.decals.filter(d=>!pending("decals",d.id));
  trimAccessory(kit);
  if(Object.keys(kit).length)next.ovniKit=kit;else delete next.ovniKit;
  return next;
}
if(typeof module!=="undefined")module.exports={SHIP_OPTIONS,SHIP_AXES,SHIP_TINTS,SHIP_PRICES,SHIP_BONUS,shipOutfit,shipPrice,shipOrder,productKey,withoutPendingOvni,OVNI_PRICES,OVNI_PAINTS,OVNI_GLOWS,DECAL_DESIGNS,DECAL_LIMIT,readDecals,OVNI_OPTIONS,OVNI_SHARED,OVNI_TINTS,OVNI_MOUNTS,OVNI_MOUNT_LIMITS,accessorySlots,ovniAccessories,trimAccessory,restoreOvniKit,readOvniKit};
function wingFamily(id){
  return id.startsWith("flecha")?"flecha":id.startsWith("arco")?"arco":"outras";
}
const WING_PROFILES={
  flechaRaio:[[0.29,-0.67,0.55,-0.04,0.09],[0.4715,-0.67,0.3,-0.03,0.082],[0.7136,-0.78,-0.03,0,0.06],[0.7741,-0.79,-0.12,0.01,0.057],[0.8,-0.56,-0.17,0.018,0.05],[0.9643,-0.84,-0.49,0.03,0.04],[1.1286,-1.11,-0.91,0.08,0.027],[1.215,-1.25,-1.22,0.13,0.006]],
  flechaFalcao:[[.29,-.6,.52,-.04,.09],[.48,-.72,.35,-.025,.084],[.64,-.96,.24,.006,.072],[.81,-1.05,.08,.025,.062],[.98,-1.03,-.19,.04,.052],[1.08,-1.04,-.46,.055,.045],[1.11,-1.09,-.69,.2,.03],[1.12,-1.21,-1.12,.36,.009]],
  flechaJato:[[0.29,-0.69,0.5,-0.045,0.097],[0.4468,-0.74,0.17,-0.027,0.081],[0.5487,-0.71,-0.05,0.004,0.06],[0.6819,-0.68,-0.27,0.015,0.046],[0.8387,-0.77,-0.49,0.014,0.035],[0.9877,-0.93,-0.71,0.006,0.027],[1.1288,-1.07,-0.92,-0.04,0.019],[1.215,-1.17,-1.14,-0.115,0.006]],
  flechaEco:[[.29,-.69,.46,-.04,.094],[.46,-.8,.35,-.03,.088],[.65,-1.12,.19,-.02,.068],[.72,-.75,.12,.005,.06],[.8,-.71,-.025,.02,.056],[.96,-.88,-.36,.054,.046],[1.13,-1.16,-.83,.09,.024],[1.2,-1.26,-1.22,.105,.006]],
  arcoLua:[[0.29,-0.67,0.42,-0.04,0.1],[0.4679,-0.78,0.34,-0.04,0.087],[0.6458,-0.77,0.01,-0.02,0.074],[0.877,-0.66,-0.17,0.025,0.058],[1.0371,-0.47,-0.115,0.056,0.046],[1.1527,-0.23,0.055,0.082,0.035],[1.2061,0.02,0.27,0.105,0.023],[1.215,0.38,0.435,0.123,0.006]],
  arcoOnda:[[0.29,-0.7,0.39,-0.045,0.098],[0.431,-0.81,0.41,-0.018,0.093],[0.6336,-0.84,0.31,0.1,0.079],[0.7833,-0.81,0.19,0.128,0.063],[0.9419,-0.73,0.09,0.026,0.052],[1.0564,-0.57,-0.015,-0.052,0.039],[1.1621,-0.43,-0.092,-0.018,0.03],[1.215,-0.31,-0.23,0.11,0.01]],
  arcoConcha:[[.29,-.69,.38,-.04,.105],[.47,-.77,.5,-.03,.1],[.72,-.77,.54,.008,.095],[.91,-.67,.51,.046,.081],[1,-.54,.43,.124,.065],[1.045,-.39,.32,.244,.054],[1.066,-.23,.19,.385,.032],[1.07,-.09,.035,.464,.009]],
  arcoSatelite:[[.29,-.68,.43,-.04,.094],[.48,-.66,.4,-.04,.09],[.62,-.48,.29,-.018,.07],[.78,-.38,.18,.026,.061],[.92,-.46,.12,.075,.056],[1.05,-.68,.036,.109,.048],[1.14,-.88,-.19,.13,.03],[1.17,-.98,-.83,.15,.009]],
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
  const x=(o.motorX||0)*.00125,y=-.036+(o.motorY||0)*.00145*(1-.005*Math.max(0,o.powerSize||0));
  const size=1+(o.powerSize||0)*(o.powerSize>0?.0023:.0038);
  const wing=([z,a,b,h,r])=>{
    const t=Math.min(1,(z-.29)/.55);
    const offset=(o.wingX||0)*.0032;
    // Adjust the chord around its centre and bend progressively from the socket.
    if(wingFamily(o.wings||"delta")!=="outras"){
      const profile=WING_PROFILES[o.wings];
      const u=(z-.29)/(profile[profile.length-1][0]-.29);
      const widen=(b-a)*u*(o.wingWidth||0)*.0029;
      a-=widen;b+=widen;
      h+=.0031*(o.wingCurve||0)*u*u;
    }
    return [.29+(z-.29)*(1+(o.span||0)*.004),a+offset+(a+.22)*o.span*.0025,b+offset+(b+.22)*o.span*.0025,h+(o.wingY||0)*(.00085+.0018*t),r];
  };
  return {x,y,size,wing};
}
// Sections: fraction of height, trailing and leading x, half-thickness.
// End the loft at a single point, with a rounded shoulder just below it.
const FIN_SECTIONS={
  classic:[[0,-.94,-.32,.103],[.23,-.98,-.41,.082],[.59,-1.02,-.61,.059],[.84,-1.04,-.74,.043],[.96,-1.01,-.82,.026],[1,-.92,-.92,0]],
  wind:[[0,-.93,-.39,.106],[.25,-.9,-.455,.079],[.54,-.89,-.53,.06],[.86,-.885,-.59,.045],[.97,-.851,-.632,.026],[1,-.74,-.74,0]],
  glider:[[0,-.94,-.29,.1],[.27,-1,-.43,.074],[.52,-1.075,-.62,.056],[.8,-1.17,-.86,.04],[.965,-1.21,-1.07,.018],[1,-1.16,-1.16,0]],
  crescent:[[0,-.94,-.32,.108],[.22,-.95,-.54,.081],[.48,-.935,-.7,.06],[.69,-.95,-.744,.049],[.89,-1.085,-.819,.033],[.977,-1.198,-1.006,.016],[1,-1.18,-1.18,0]],
  sail:[[0,-.95,-.305,.097],[.22,-.96,-.39,.084],[.48,-.941,-.472,.073],[.73,-.87,-.532,.058],[.91,-.752,-.565,.034],[1,-.593,-.593,0]],
  lynx:[[0,-.91,-.345,.1],[.25,-1,-.45,.07],[.41,-1.156,-.562,.054],[.5,-.926,-.62,.051],[.69,-.948,-.731,.039],[.94,-1.119,-.954,.023],[1,-1.132,-1.132,0]]
};
// Each arrangement has its own span, sweep, cant and accent placement.
// The paired fins use a mirrored centreline for the entire adjustment range.
const FIN_LAYOUTS={
  reta:[["classic",.77,0,0,0,"tip"]],
  sp727:[["wind",.734,0,0,0,"band"]],
  sp753:[["glider",.646,0,0,0,"edge"]],
  sp764:[["crescent",.73,0,0,0,"tip"]],
  vela:[["sail",.752,0,0,0,"edge"]],
  lince:[["lynx",.77,0,0,0,"band"]],
  gemini:[["wind",.71,.209,.074,0,"tip"]],
  auroraV:[["glider",.638,.145,.424,0,"band"]],
  tesoura:[["lynx",.747,.267,-.138,0,"edge"]],
  andorinha:[["crescent",.675,.246,.24,.075,"tip"]],
  coroa:[["sail",.751,0,0,0,"tip"],["classic",.545,.245,.149,.046,"band"]],
  tridente:[["lynx",.578,0,0,0,"band"],["wind",.739,.235,.038,.046,"edge"]],
  leque:[["classic",.706,0,0,0,"edge"],["glider",.577,.154,.407,.034,"tip"]]
};
function tailCount(id){
  return FIN_LAYOUTS[id].reduce((sum,spec)=>sum+(spec[2]?2:1),0);
}
function tailProfiles(o){
  const profiles=[],size=1+.0031*o.finSize;
  for(const [shape,height,root,cant,bow,accent] of FIN_LAYOUTS[o.fin]){
    for(const side of root?[-1,1]:[0]){
      const sections=FIN_SECTIONS[shape].map(([t,back,front,radius])=>{
        const shift=.0013*o.finX+(.00052*o.finX)*t;
        const chord=(root?.78:1)*(1+.0021*o.finSize);
        const along=x=>{
          const u=-.706+(x+.706)*chord+shift;
          return u< -1.16 ? -1.16-.205*Math.tanh((-1.16-u)/.205):u;
        };
        const lift=size+.0016*o.finY;
        const rise=.155+t*((height-.155)*lift+.158*Math.max(0,1-lift));
        const y=rise>.81?.81+.119*Math.tanh((rise-.81)/.119):rise;
        const z=side*(root+size*(cant*t+bow*Math.sin(t*Math.PI)));
        return [y,along(back),along(front),radius*(root?.76:1)*Math.sqrt(size),z,t];
      });
      profiles.push({sections,accent,side});
    }
  }
  return profiles;
}
function buildTail(hull,skin,o,p,steps,ribs){
  for(const {sections,accent} of tailProfiles(o)){
    const start=hull.vertices.length,rows=roundedProfile(sections,steps);
    hull.grid(rows.length-1,ribs,(r,c)=>{
      const [y,back,front,width,z]=rows[r],a=TAU*c/ribs;
      const q=[(back+front)/2+(front-back)*Math.cos(a)/2,y,z+width*Math.sin(a)];
      if(r===rows.length-1)q.normal=[0,1,0];
      return q;
    },(r,c)=>{
      const t=rows[r][5],edge=Math.cos(TAU*c/ribs);
      if(t<.20)return p.stripe;
      if(accent==="edge"&&edge>.61)return p.ivory;
      if(accent==="band"&&t>=.59&&t<.78)return p.stripe;
      if(accent==="tip"&&t>=.77)return p.tip;
      if(t>=.9)return p.tip;
      return p.orange;
    },{wrap:true,flip:true});
    fitSocket(hull,skin,"fin",start,ribs);
  }
}
// Sample the same elliptical sections as the rendered hull. A small overlap
// keeps the contact inside even the coarsest polygonal version of the skin.
function hullSocket(skin,point,part){
  const [px,py,pz]=point;
  const x=part==="engine"?-.74:Math.max(-.93,Math.min(.61,px));
  let i=1;
  while(i<skin.length-1&&skin[i][0]<x)i++;
  const a=skin[i-1],b=skin[i],t=(x-a[0])/(b[0]-a[0]);
  const at=k=>a[k]+(b[k]-a[k])*t;
  const cy=at(1),r=Math.hypot((py-cy)/at(3),pz/at(2));
  const scale=Math.min(1,.82/Math.max(.001,r));
  return [x,cy+(py-cy)*scale,pz*scale];
}

// Extend the actual rim instead of placing a fixed-size cover over the gap.
// Procedural parts have an ordered rim. For imported meshes, intersect each
// triangle with a plane in the part's original frame, after posing its vertices.
function fitSocket(builder,skin,part,start,segments,mount=null){
  const v=builder.vertices,f=builder.indices;
  const read=i=>v.slice(start+i*VERTEX_SIZE,start+(i+1)*VERTEX_SIZE);
  const join=(a,b)=>{
    const innerA=hullSocket(skin,a,part),innerB=hullSocket(skin,b,part);
    const index=v.length/VERTEX_SIZE;
    v.push(...a,...b,...innerA,...a.slice(3),...innerB,...b.slice(3));
    f.push(index,index+1,index+2,index+1,index+3,index+2);
  };
  if(!mount){
    for(let i=0;i<segments;i++)join(read(i),read(i+1));
    return;
  }
  const {vertices,indices}=mount.data;
  const depth=vertices.map(q=>.5+(-q[1]));
  const cut=part==="wings"?.16:.135;
  for(let i=0;i<indices.length;i+=3){
    let first=null;
    for(let k=0;k<3;k++){
      const a=indices[i+k],b=indices[i+(k+1)%3];
      if((depth[a]<cut)===(depth[b]<cut))continue;
      const t=(cut-depth[a])/(depth[b]-depth[a]),end=read(b);
      const p=read(a).map((value,j)=>value+(end[j]-value)*t);
      if(first)join(first,p);
      else first=p;
    }
  }
}
// Native canopies keep the original outfit keys so saved ships keep their selection.
// Half-length, width, rise, peak offset, plan exponent, roof exponent, taper.
const CANOPIES={
  bolha:[.535,.315,.27,0,1,1,0],
  sp469:[.605,.268,.195,-.38,.89,1.08,.22],
  sp480:[.49,.336,.248,.13,.68,.66,-.08],
  sp486:[.39,.32,.34,.015,1,1.05,0],
  sp496:[.563,.299,.223,.32,.79,.83,-.23]
};
function canopyFit(o){
  const [length,width,rise,lean,plan,roof,taper]=CANOPIES[o.cockpit];
  const size=1+.00235*o.glassSize;
  const x=.025+.00122*o.glassX;
  return {x,length:Math.min(length*size,.716-x),width:width*size,
    rise:rise*(1+.003*o.glassSize)+o.glassY*.0007,lean,plan,roof,taper};
}
function buildCanopy(hull,skin,o,p,polished){
  const {x,length,width,rise,lean,plan,roof,taper}=canopyFit(o);
  const cols=polished?72:40,rows=polished?22:12;
  const power=(v,k)=>Math.sign(v)*Math.pow(Math.abs(v),k);
  const lower=[[.965,-.056],[1,-.012],[1,.009],[.979,.028],[.929,.044],[.914,.046],[.902,.062],[.89,.063]];
  const paint=[p.ivory,p.ivory,p.trim,p.orange,p.orange,p.graphite,p.graphite];
  const color=p.tintedGlass||{bolha:p.glass,sp469:[.022,.21,.38,.98],sp480:[.063,.19,.315,.99],
    sp486:[.028,.36,.37,.98],sp496:[.065,.135,.32,.99]}[o.cockpit];
  // Drape every perimeter over the same piecewise elliptical skin used by the ship.
  function seat(u,z){
    let i=1;
    while(i<skin.length-1&&skin[i][0]<u)i++;
    const a=skin[i-1],b=skin[i],t=(u-a[0])/(b[0]-a[0]);
    const at=k=>a[k]+t*(b[k]-a[k]);
    const side=Math.max(-.86,Math.min(.86,z/at(2)));
    return [u,at(1)+at(3)*Math.sqrt(1-side*side),side*at(2)];
  }
  const edge=lower.length-1;
  hull.grid(edge+rows,cols,(r,c)=>{
    const a=TAU*(c%cols)/cols,dx=power(Math.cos(a),plan),dz=power(Math.sin(a),plan);
    const t=Math.max(0,r-edge)/rows;
    const h=Math.sin(t*Math.PI/2),radius=r<=edge?lower[r][0]:.89*Math.pow(Math.cos(t*Math.PI/2),roof);
    const u=x+length*(radius*dx+lean*(1-radius/.89)*(r>edge?1:0));
    const q=seat(u,width*radius*dz*(1-taper*dx*radius));
    if(r<=edge)q[1]+=lower[r][1];
    else{
      const peak=seat(x+length*lean,0)[1]+.063+rise;
      q[1]+=.063+(peak-q[1]-.063)*h;
      if(r===edge+rows){q[0]=x+length*lean;q[1]=peak;q[2]=0;q.normal=[0,1,0];}
    }
    return q;
  },(r,c)=>{
    if(r<edge)return paint[r];
    const angle=TAU*Math.min(c,cols-c)/cols;
    if(o.cockpit==="sp480"&&angle>2.36&&r<edge+rows*.65)return p.ivory;
    if(o.cockpit==="sp496"&&angle>2.04&&r<edge+rows*.72)return p.orange;
    if(o.cockpit==="sp486"&&r===edge)return p.alloy;
    return color;
  },{wrap:true,flip:true});
}
// Each profile starts at the fuselage rim. Coordinates after the first ring
// are fractional length, vertical offset, half-width and half-height.
const NOSE_LINES={
  original:[.312,[[.22,-.005,.179,.124],[.58,-.008,.109,.081],[.88,-.006,.048,.039],[.97,-.004,.023,.019],[1,-.004,0,0]]],
  sp7:[.48,[[.15,-.007,.18,.121],[.38,-.015,.139,.08],[.73,-.024,.074,.046],[.94,-.023,.03,.018],[1,-.018,0,0]]],
  sp39:[.245,[[.18,-.003,.194,.142],[.44,-.005,.167,.129],[.62,-.006,.136,.114],[.69,-.006,.119,.105],[.73,-.006,.098,.096],[.79,-.006,.09,.089],[.94,-.006,.056,.056],[1,-.006,0,0]]],
  manta:[.354,[[.13,-.004,.202,.126],[.36,-.007,.214,.087],[.64,.001,.216,.061],[.87,.019,.161,.043],[.98,.025,.069,.019],[1,.026,0,0]]],
  polar:[.28,[[.15,-.004,.198,.137],[.49,-.008,.176,.121],[.74,-.009,.155,.106],[.87,-.008,.13,.088],[.95,-.007,.098,.06],[1,-.007,0,0]]]
};
function noseLength(o){return NOSE_LINES[o.nose][0]*(1+o.noseSize*.004);}
function buildNose(hull,skin,o,p,arc,steps){
  const key=o.nose,len=noseLength(o),[root,y,w,h]=skin[skin.length-1];
  const lines=roundedProfile([[0,0,w,h],...NOSE_LINES[key][1]],steps);
  const rim=hull.vertices.length-(arc+1)*VERTEX_SIZE;
  const power=(v,e)=>Math.sign(v)*Math.pow(Math.abs(v),e);
  hull.grid(lines.length-1,arc,(r,c)=>{
    if(!r){
      const k=rim+c*VERTEX_SIZE,q=hull.vertices.slice(k,k+3);
      q.normal=hull.vertices.slice(k+3,k+6);
      return q;
    }
    const [t,dy,width,height]=lines[r],a=TAU*c/arc;
    const factor=Math.min(1,t*2),exponent=1-factor*(key==="polar"?.38:key==="manta"?.21:0);
    const z=width*power(Math.sin(a),exponent);
    const q=[root+len*t,y+dy+height*power(Math.cos(a),exponent),z];
    if(r===lines.length-1)q.normal=[1,0,0];
    return q;
  },(r,c)=>{
    const t=lines[r][0],a=TAU*c/arc,side=Math.abs(Math.cos(a));
    if(key==="sp7")return t<.15?p.ivory:t<.38&&side<.3?p.tip:t>=.94?p.tip:p.orange;
    if(key==="sp39")return t<.44?p.orange:t<.62?p.graphite:t<.69?p.alloy:t<.73?p.glow:t<.79?p.graphite:p.glass;
    if(key==="manta")return t<.36?p.ivory:side<.32&&t<.87?p.stripe:Math.cos(a)<0?p.tip:p.orange;
    if(key==="polar"){
      if(t<.49)return p.orange;
      if(t<.74)return p.alloy;
      if(t<.95&&side<.26)return p.glow;
      return t<.95?p.graphite:p.glass;
    }
    return p.orange;
  },{wrap:true});
}
// Port coordinates are relative to a shared mount, in the ship's local frame.
// z, y, half-width, half-height, rearward reach, contour, cant
const DRIVES={
  central:{ports:[[0,0,.32,.32,.09,"round"]]},
  sp559:{ports:[[0,0,.336,.29,.075,"hex"]]},
  sp602:{ports:[[0,0,.433,.203,.07,"slot"]]},
  sp604:{ports:[[0,0,.316,.316,.105,"flute"]]},
  sp622:{ports:[[0,0,.328,.328,.068,"ring"]]},
  duplo:{case:[.385,.16,"oval"],ports:[[-.278,0,.218,.218,.09,"round"],[.278,0,.218,.218,.09,"round"]]},
  eclipse2:{case:[.495,.213,"slot"],ports:[[-.226,0,.211,.143,.066,"slot"],[.226,0,.211,.143,.066,"slot"]]},
  vetor2:{case:[.394,.165,"oval"],ports:[[-.316,.012,.152,.257,.094,"blade",-.49],[.316,.012,.152,.257,.094,"blade",.49]]},
  orbita2:{case:[.318,.322,"oval"],ports:[[0,.136,.237,.123,.052,"oval"],[0,-.115,.183,.107,.103,"slot"]]},
  triplo:{case:[.504,.151,"slot"],ports:[[-.423,0,.153,.153,.055,"round"],[0,0,.241,.241,.108,"round"],[.423,0,.153,.153,.055,"round"]]},
  delta3:{case:[.395,.32,"tri"],ports:[[0,.14,.141,.141,.098,"round"],[-.183,-.115,.141,.141,.081,"round"],[.183,-.115,.141,.141,.081,"round"]]},
  arco3:{case:[.536,.204,"arch"],ports:[[-.34,-.058,.139,.1,.049,"oval",.42],[0,.064,.202,.115,.096,"slot"],[.34,-.058,.139,.1,.049,"oval",-.42]]},
  prisma3:{case:[.476,.248,"slot"],ports:[[-.277,0,.117,.152,.054,"blade",-.23],[0,0,.139,.211,.1,"hex"],[.277,0,.117,.152,.054,"blade",.23]]}
};
function driveMount(o){
  const fit=shipFit(o);
  return {x:-1.157+fit.x*.78,y:fit.y,size:fit.size,layout:DRIVES[o.engine]};
}
function buildDrive(hull,jet,skin,o,p,polished){
  const {x,y,size,layout}=driveMount(o);
  const cols=polished?48:24;
  const power=(v,e)=>Math.sign(v)*Math.pow(Math.abs(v),e);
  function contour(a,style){
    const s=Math.sin(a),c=Math.cos(a);
    if(style==="slot"||style==="blade"){
      const n=style==="slot"?.56:.72;
      return [power(c,n),power(s,n)*(style==="blade"?1+.14*c:1)];
    }
    if(style==="hex"){
      const r=Math.cos(Math.PI/6)/Math.cos((a%(Math.PI/3))-Math.PI/6);
      return [c*r,s*r];
    }
    if(style==="arch")return [power(c,.78)+.27-.7*s*s,power(s,.85)];
    const r=style==="tri"?1+.17*Math.cos(3*a):style==="flute"?1+.052*Math.cos(12*a):1;
    return [c*r,s*r];
  }
  // A continuous face, bevel and shoulder, with the final rim seated in the skin.
  function shell(spec,rows,attach){
    const [z0,y0,w,h,reach,style,cant=0]=spec;
    const sa=Math.sin(cant),ca=Math.cos(cant);
    function point(a,r,dx){
      const [cy,cz]=contour(a,style==="flute"&&r<.75?"round":style),dy=cy*h*r,dz=cz*w*r;
      return [x-reach+dx,y+size*(y0+dy*ca-dz*sa),size*(z0+dz*ca+dy*sa)];
    }
    const start=hull.vertices.length;
    hull.grid(rows.length-1,cols,(i,c)=>{
      const [dx,r]=rows[i],q=point(TAU*c/cols,r,dx);
      if(i===0)q.normal=[-1,0,0];
      return q;
    },(i,c)=>{
      const paint=rows[i][2];
      return paint==="vanes"?(c%(cols/12)<cols/24?p.alloy:p.graphite):paint;
    },{wrap:true});
    if(attach&&skin)fitSocket(hull,skin,"engine",start+(rows.length-1)*(cols+1)*VERTEX_SIZE,cols);
    return point;
  }
  if(layout.case){
    const [w,h,style]=layout.case;
    shell([0,0,w,h,0,style],[[0,0,p.graphite],[0,.84,p.alloy],[.006,.89,p.orange],
      [.023,.98,p.orange],[.058,1,p.ivory],[.154,.96,p.graphite],[.248,.8,p.ivory]],true);
  }
  for(const spec of layout.ports){
    const style=spec[5],halo=style==="ring",rotor=style==="flute";
    const trim=layout.case?p.alloy:p.orange;
    const face=halo?[[.022,0,p.graphite],[.022,.32,p.alloy],[.012,.4,p.core]]:
      [[.024,0,p.core],[.021,.28,p.glow],[.015,.49,p.glow]];
    const rows=[...face,[.01,.59,p.graphite],[.002,.68,halo?p.glow:p.alloy],
      [0,.78,rotor?"vanes":trim],[.009,.89,rotor?"vanes":trim],[.028,.98,p.graphite],
      [.055,1,p.graphite]];
    if(layout.case)rows.push([spec[4]+.15,.88,p.graphite]);
    else rows.push([.148,.96,p.alloy],[.168,.97,p.orange],[.194,.97,p.graphite],[.31,.83,p.ivory]);
    const point=shell(spec,rows,!layout.case);
    if(!jet)continue;
    // The two renderers shorten the plume by texcoord.x * 1.5 at low thrust.
    jet.grid(10,cols,(r,c)=>{
      const u=r/10,a=TAU*c/cols,q=point(a,.575*Math.pow(1-u,.65)+.0001,.016-1.5*u);
      q.normal=[0,Math.cos(a),Math.sin(a)];q.uv=[u,c/cols];return q;
    },p.glow,{wrap:true,flip:true});
  }
}
// Keep the original finish on untouched parts. Preserve metallic highlights and jet light.
function tintedFinish(base,hex){
  if(!hex)return base;
  const rgb=hex.slice(1).match(/../g).map(v=>Math.pow(parseInt(v,16)/255,1.7));
  const mix=(scale,white,shine)=>[...rgb.map(c=>c*scale+white),shine];
  return {...base,orange:mix(.98,.012,.38),ivory:mix(.91,.08,.34),tip:mix(.68,.31,.42),
    stripe:mix(.48,.015,.44),trim:mix(.62,.26,.55),alloy:mix(.46,.27,.68),
    graphite:mix(.28,.04,.58),tintedGlass:mix(.52,.022,1.1)};
}
function shuttleGeometry(polished=true,outfit=shipOutfit()){
  outfit=shipOutfit(outfit);
  const paint=SHIP_OPTIONS.paint.find(item=>item.id===outfit.paint);
  const hull=new MeshBuilder(),jet=new MeshBuilder(),base={...SHUTTLE_PAINT,...paint.finish};
  const bodyPaint=tintedFinish(base,outfit.bodyColor),p=tintedFinish(base,outfit.wingsColor);
  const steps=polished?3:1,arc=polished?56:32,ribs=polished?34:20;
  function loft(sections,paint,z0=0,y0=0,cols=arc){
    hull.grid(sections.length-1,cols,(i,c)=>{
      const [x,center,width,height]=sections[i],angle=c/cols*TAU;
      return [x,y0+center+height*Math.cos(angle),z0+width*Math.sin(angle)];
    },paint,{wrap:true});
  }
  const body=[[-1.03,-.045,.17,.17],[-.97,-.032,.41,.27],[-.78,-.010,.49,.32],[-.48,.01,.51,.355],[-.15,.025,.49,.365],[.16,.025,.425,.335],[.41,.005,.352,.276],[.64,-.018,.277,.202],[.77,-.029,.213,.151]];
  const skin=roundedProfile(body,steps);
  // A solid rear bulkhead seals the first section, including between the pods.
  const [rear,cy,ry,rh]=skin[0];
  hull.grid(1,arc,(row,col)=>{
    const theta=TAU*col/arc;
    const pt=[rear,cy+row*rh*Math.cos(theta),row*ry*Math.sin(theta)];
    pt.normal=[-1,0,0];return pt;
  },bodyPaint.ivory,{wrap:true});
  loft(skin,bodyPaint.ivory);
  const zones=[];
  const mark=part=>zones.push({part,start:hull.indices.length});
  mark("nose");
  const socket=(part,start,count,side=1)=>fitSocket(hull,skin,part,start,count,partMount(outfit,part,side));
  buildNose(hull,skin,outfit,tintedFinish(base,outfit.noseColor),arc,steps);
  mark("cockpit");
  buildCanopy(hull,skin,outfit,tintedFinish(base,outfit.cockpitColor),polished);
  const fit=shipFit(outfit),stations=(WING_PROFILES[outfit.wings]||WING_PROFILES.delta).map(fit.wing);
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
    mark(null);
    hull.grid(5*steps,2,(r,c)=>{
      const [x,y,width,height]=skin[r+2*steps],row=r/steps,taper=Math.min(1,.14+.87*Math.min(row,5-row));
      const angle=1.20+(c/2-.5)*.125*taper;
      const q=[x,y+(height+.004)*Math.cos(angle),side*(width+.004)*Math.sin(angle)];
      q.normal=[0,Math.cos(angle),side*Math.sin(angle)];return q;
    },bodyPaint.stripe);
    mark("wings");
    const start=hull.vertices.length;
    if(!addPart(hull,outfit,"wings",p,side))
    hull.grid(wingSkin.length-1,ribs,(r,c)=>{
      const [z,tail,nose,y,thick]=wingSkin[r],a=TAU*c/ribs;
      const point=[(tail+nose)/2+(nose-tail)*Math.cos(a)/2,y+thick*Math.sin(a),side*z];
      if(r===wingSkin.length-1)point.normal=[0,0,side];
      return point;
    },(r,c)=>{
      const id=outfit.wings,edge=Math.cos(TAU*c/ribs);
      if((id==="flechaRaio"||id==="arcoOnda")&&r>=4*steps&&r<5*steps)return p.ivory;
      if((id==="flechaFalcao"||id==="arcoConcha")&&r>=5*steps&&r<6*steps)return p.stripe;
      if((id==="flechaJato"||id==="arcoLua")&&edge>.87&&r<6*steps)return p.tip;
      if((id==="flechaEco"||id==="arcoSatelite")&&edge<-.75&&r<5*steps)return p.ivory;
      return wingPaint[r];
    },{wrap:true,flip:side<0});
    const transform=wingPose(outfit),v=hull.vertices;
    const imported=partMount(outfit,"wings",side);
    const inner=stations[0][0],reach=tipSpan-inner;
    for(let i=start;i<v.length;i+=VERTEX_SIZE){
      const local=v.slice(i,i+3),pos=transform(local,side);
      const normal=transform(v.slice(i+3,i+6),side,true);
      // Correct shading after a tip bends at a travel limit.
      if(pos[0]<-1.23||pos[0]>1.1||pos[1]<-.36||pos[1]>.72||Math.abs(pos[2])>1.52){
        const slope=(d,m)=>Math.max(.015,1-Math.pow(Math.max(0,d)/m,2));
        const n=unit([normal[0]/(pos[0]<0?slope(-pos[0]-1.23,.16):slope(pos[0]-1.1,.22)),
          normal[1]/(pos[1]<0?slope(-pos[1]-.36,.16):slope(pos[1]-.72,.15)),
          normal[2]/slope(Math.abs(pos[2])-1.52,.16)]);
        normal.splice(0,3,...n);
      }
      // Blend the inboard section into the fuselage after all user transforms.
      // Use original span coordinates so turning a wing never moves its socket.
      const along=imported?.data.vertices[(i-start)/VERTEX_SIZE];
      const fraction=along ? .5-along[1] : (Math.abs(local[2])-inner)/reach;
      const u=Math.max(0,Math.min(1,fraction/.36));
      if(u<1){
        const seat=hullSocket(skin,pos,"wings"),mix=u*u*(3-2*u);
        for(let j=0;j<3;j++)pos[j]=seat[j]+(pos[j]-seat[j])*mix;
      }
      for(let j=0;j<3;j++){v[i+j]=pos[j];v[i+3+j]=normal[j];}
    }
    if(imported)socket("wings",start,ribs,side);
  }
  mark("engine");
  buildDrive(hull,jet,skin,outfit,tintedFinish(base,outfit.engineColor),polished);
  mark("fin");
  buildTail(hull,skin,outfit,tintedFinish(base,outfit.finColor),steps,ribs);
  return {hull:hull.finish(),exhaust:jet.finish(),zones};
}


// "Spore Spaceship Creator parts" by OgYrEchNaA_PoPkA (https://sketchfab.com/OgYrEchNaA_PoPkA)
// https://sketchfab.com/3d-models/spore-spaceship-creator-parts-998ce6899c954de1814dfc0ed73b412d
// CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
// Extracted, regrouped and quantized from the supplied OBJ. Materials and mounts adapted for Zenith.
// Per mesh: normalized dimensions, then base64 of u16 vertex count, 7 bytes per vertex (XYZ, normal, group), u16 indices.
const SHIP_PACK={"717":[[0.95,1,0.12],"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AAoABAANAAoABQAHABAAEAAHABIAGAAWABQAIQAaABgAFgAYABoAFAAOABMALgAtACwADgAUABYANAA5AFAAUABLAFIASwBQADkARgBFAEkAMgA4ADQAOQA0ADgAQQA5AD4APgA5ADgARQBOAEkASQBMAEsARgBJAEsAPQBGAEsAQwBAADoASQBSAEwATgBSAEkATABSAEsAOgA8AD0ANQA8ADoAPQBFAEYANQA6ADcAMwA1ADcANwA6AEAAOwA/AEQASABEAD8ANgBCAE0AQgBTAE0APwBHAEgAUQBIAEcAVABRAEoAUQBHAEoAVABKAFUAVQBKAE8ATQBTAE8AUwBVAE8ASgA2AE0ASgBHADYAPwA2AEcAOwA2AD8AOQA6AD0ASwA5AD0AQQBDADkAOgA5AEMAPABFAD0ASgBNAE8ARABCADsANgA7AEIAoQCdAI8AqQChAI8AewCDAH4AfgCDAIkAiQCLAJUAiwCPAJUArQCpAKsAqwCpAI8AjACEAIUAjQCEAIwAigCCAIQAjQCKAIQAigCDAIIAiwCDAIoAgwCLAIkAagBeAGwAXABsAF4AWgBsAFwAcgBqAGwAdgByAGwAWABsAFoAlQCPAJkAjwCdAJkAVgBsAFgAegB2AHcAewB2AHoAcwB+AH8AcgB+AHMAggB7AHoAgwB7AIIAqgCPAI4AqwCPAKoArQCrAKoArACtAKoAqACtAKwAqQCtAKgAoQCpAKgAoAChAKgAnQChAKAAnACdAKAAmQCdAJwAmACZAJwAfwCJAIgAfgCJAH8AXgBqAGsAXwBeAGsAXABeAF8AXQBcAF8AWgBcAF0AWwBaAF0AWQBaAFsAWABaAFkAVwBYAFkAVgBYAFcAbABWAFcAbQBsAFcAdgBsAG0AdwB2AG0AbgB0AHAAcAB0AHUAbwBxAHgAeQB4AHEAYABlAG8AcQBvAGUAZgBlAGEAZQBgAGEAZwBmAGIAZgBhAGIAYgBjAGcAZwBjAGgAYwBkAGgAaABkAGkAZABuAGkAaQBuAHAAgACHAIEAgQCHAIYAmwCaAJcAlgCXAJoAnwCeAJsAmgCbAJ4ApQCiAJ8AngCfAKIApwCkAKUAogClAKQApACnAKMApwCmAKMApgCTAKMAowCTAJEAfAB9AIQAhQCEAH0AdACAAHUAdQCAAIEAeAB5AHwAfQB8AHkAawBzAG4AbgBzAHQAbQBvAHcAeAB3AG8AVwBgAG0AbwBtAGAAYQBgAFkAYABXAFkAYgBhAFsAYQBZAFsAWwBdAGIAYgBdAGMAXQBfAGMAYwBfAGQAXwBrAGQAZABrAG4AiACHAH8AgAB/AIcAnACbAJgAlwCYAJsAoACfAJwAmwCcAJ8AqAClAKAAnwCgAKUArACnAKgApQCoAKcApwCsAKYArACqAKYAqgCOAKYApgCOAJMAhACCAHwAggB6AHwAcwB/AHQAdAB/AIAAdwB4AHoAfAB6AHgAawBqAHMAagByAHMAmACXAJQAkgCWAJAAlwCWAJIAlACXAJIAlQCZAJQAmQCYAJQAdgB7AHIAfgByAHsAkgCQAIcAhwCQAIYAkQCNAIwAkwCNAJEAjgCKAI0AkwCOAI0AjgCLAIoAjwCLAI4AiQCUAIgAlQCUAIkAiACSAIcAlACSAIgAvAC4ALsAuwC4ALkAuAC3ALkAuQC3ALUAtgC0ALMAtwC2ALMAugC2ALcAuAC6ALcAvQC6ALgAvAC9ALgAvwC9ALwAwAC9AL8AwwDCAMAAvwDDAMAA0wDSANYA0ADXANUA1wDYANUA1gDSANQA1ADSANEA0QDSAM4AzQDQANUAyADLAM0A1QDIAM0AygDJAMYAxQDKAMYAyQDHAMYAxADGAMcAvgC8ALsAvwC8AL4AwQDDAL8AvgDBAL8AzADJAMoAzgDJAMwA1gDUANMAsgC0ALAArgCyALAAxgDEAMMAxADCAMMAxgDDAMUAxQDDAMEArwCxALIArgCvALIAtACyALMA0gDHAM4AzgDHAMkAzADPAM4AzwDRAM4AzwDTANEA0wDUANEAsgCxALMAtwCzALUAtQCzALEA"],"727":[[0.582,1,0.129],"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VgBUAHEAYgBvAG8AYgBgAIAAcQB+AH4AcQBvAIAAfgCTAI0AkwB+AJMAjQCaAJoAjQCUAJ8AmgCXAJcAmgCUAJ8AlwCYAJcAkgCYAJgAkgCQAIwAkACSAJAAjAB/AH8AjAB9AIYAgQB3AIEAcgB3AHcAcgBoAGgAcgBjAGgAYwBZAFcAWQBjAFkAVwBBAEEAVwBGAEEARgAyADcAMgBGACMAMgAoACgAMgA3AA4AIwATABMAIwAoAAYADgALAAsADgATAAYACwAHAAwABwALAAgABwANAAwADQAHABQADwANAA0ADwAIAA8AFAAkACQAFAApACQAKQAzADgAMwApAEIAMwBHAEcAMwA4AFoAQgBYAFgAQgBHAGkAWgBkAGQAWgBYAHgAaQBzAHMAaQBkAIcAeACCAIIAeABzAJsAhwCWAJYAhwCCAJYAoACbAKIAmwCgAKIAoACoAKUAqACgAKgApQChAKUAnAChAKEAnACZAJUAmQCcAJkAlQCGAIYAlQCBABEAEgAMAA0ADAASABEADAAQAAsAEAAMABAAEwAVAAsAEwAQABUAKAAqABMAKAAVACoANwA5ACgANwAqADkARgBIADcARgA5AEgAVwBVAEYAVwBIAGEAVwBjAFUAVwBhAGMAcgBwAGEAYwBwAIEAcAByAH8AcACBAGwAbgB7AH0AewBuAH0AigB7AIwAigB9AI4AjACSAIoAjACOAJEAjgCSAJcAkQCSAJEAlACPAJcAlACRAJQAjQCPAIsAjwCNAIsAfgB8AI0AfgCLADMAMAAkACIAJAAwAG0AYABeAG8AYABtAHgAawBpAHoAawB4AFIASwBNAFQASwBSAEsAPgBNADwAPgBLAD4APAAvAC0ALwA8AC0AIAAvAB4AIAAtABwAHgAZACAAHgAcABsAHAAYABkAGAAcABsAGAAaABcAGgAYABoAHQAfABcAHQAaAB8ALAAuAB0ALAAfAC4AOwA9ACwAOwAuAD0ASgBMADsASgA9AEoAUQBMAFMAUQBKAFEAUwBdAF8AXQBTAF8AbABdAG4AbABfAAIACgAEAAQABQACAAEAAgAFAAUAAwAAAAEABQAAAAMACQAAAIkAngCFAKMAhQCeAIQAhQCjAKoAhACjAIQApgCDAKoApgCEAIMAnQCIAKYAnQCDACcAJgAEACYABQAEADYANQAnACYAJwA1AAAADgAGAAkADgAAAAcACAABAAIAAQAIAA8AAgAIAAoAAgAPAKgAoQCkAKkAqACkAKEAnQCkAJkAnQChAKkApwCoAKgApwCiAGsAZwBcAFAAXABnAHoAdgBrAGsAdgBnAKYAqgCkAKoAqQCkAHQAdQCDAIQAgwB1AIYAdwB5AIgAhgB5ADQAIQAlADEAIQA0AHQAagBlAHkAagB0AHYAegCFAIkAhQB6AFsAQABOAE4AQABDAEAAMQBDAEMAMQA0AFsAagBZAFkAagBoAHkAdwBqAGoAdwBoAIgAmQCGAJ0AmQCIAEQANAA1AEMANABEAEQATwBDAE4AQwBPACYANQAlADQAJQA1ACYAAwAFACUAAwAmACEACQAlAAMAJQAJAGYAdQB0AGUAZgB0AGYATgBPAGUATgBmAGUAWwBOAGoAWwBlAIMAeQB0AIgAeQCDAKQAnQCmAGYAdgB1AGcAdgBmAGYATwBQAGcAZgBQAIQAdQCFAHYAhQB1AKoApwCpAKMApwCqAKMAngCnADIAQABBADEAQAAyAD8AQgBcAFoAXABCADYAPwBFADAAPwA2AAAABgABAAcAAQAGAEEAWwBZAEAAWwBBACMAMQAyACEAMQAjAA4AIQAjAAkAIQAOAEQANQA2AEUARAA2AEQARQBPAFAATwBFAEUAXABQAD8AXABFACIANgAnADAANgAiACcACgAiAAQACgAnAMoAyADkAOsABwHpAOkABwEFAcoAsADIANYAvADUALwAugDUANsA2QDBANkAvwDBAFEBUAFOAVMBUAFRAVABUgFPAVMBUgFQAUwBRwFPAVIBTAFPAUcBLgEnAUwBLgFHAfwA+gAnAS4B/AAnAeIA5ADIAEgBTQFKAUUBSAFKATkBOwE2AT4BOwE5ATsBLAE2ATMBLAE7AUcBQgFKAU8BRwFKAbMAtQDNAM8AzQC1AD0BQgEcARwBQgEhAREBCwEYARIBGAELAR8BGAEZARgBEgEZAfcACQHxAPEACQEDAQkBEgEDAQMBEgELATUBKwE6AToBKwEyAUkBRAFBATwBQQFEAQ4B7AAIAe4A7AAOAcgAsACuAOMA/QDhAOEA/QD3AMgArgDGAK4ArADGAMkAxwCvAK0ArwDHAMkA4wDHAMcA4wDhANEAzwC3ALUAtwDPANEA6wDPAM8A6wDpAMsA5QDJAOUA4wDJAL0AvwDXANkA1wC/ACYB9QD5ACAB9QAmAUYBIAEmAUEBIAFGAd4AxADcAMQAwgDcAPwA3gD6APoA3gDcAP0A4wD/AOUA/wDjABYBDwH9AP8AFgH9AAUBKwEkAQcBKwEFAdsA9QDZAPkA9QDbAOEA3wDFAMcA4QDFABEBGAEMARMBDAEYAUoBQgFFAUUBQgE9AQ4BCAEzAQgBLAEzAb4AvADWANgAvgDWANYA9ADYAPAA9ADWABwB8AAVAfQA8AAcARUBPQEcATgBPQEVAT0BOAFAAUUBPQFAAUMBSAFFAUABQwFFARwBIQH0ACEB9gD0ACMBFwEaARcBEAEaARsBPAEUATcBFAE8ATcBMgENARQBNwENATIBNwE6AT8BOgE3AT8BPgE6AUMBPgE/Af4A+AAQAQoBEAH4AOQA4gD+AP4A4gD4ACUBLAEGAQYBLAEIAewA6gAIAQgB6gAGAeYA5AAAAQAB5AD+ANIAuADQANAAuAC2AMwAsgDKALIAsADKAMwAygDmAMoA5ADmADABKQEkAR0BJAEpATQBLwEwAS8BKQEwAfoA9gAnAScB9gAhATEBJQEqASUBHgEqAdwAwgDaAMIAwADaANwA2gD6ANoA9gD6ANQAugDSALoAuADSANQA0gDuANIA7ADuAPQA9gDYANgA9gDaAPMA7wDVANcA8wDVACABQQEbARsBQQE8AdMA7QDRAO0A6wDRANsAwwDdAMEAwwDbAN0A+QDbAPsA+QDdAEQBPwE8ATcBPAE/AUgBQwFEAUMBPwFEAU0BTwFKAVABTwFNASYB+QD7AC0BJgH7AD4BQAE7AUMBQAE+ATgBMwE7AUABOAE7AR8BGgEYARgBGgETATEBNAE2ATQBOQE2ASgBIwEfAR8BIwEaAQ4BOAEVATMBOAEOAQkBDwESARIBDwEZATABJAE1ASQBKwE1ATkBNAE1ATQBMAE1ASgBHwEiASIBHwEZAR0BFgH/AAEBHQH/ACIBHQEpARYBHQEiAVABTQFOAU4BTQFJAT4BOQE6AToBOQE1AU0BSAFJAUgBRAFJASkBKAEiAS8BKAEpASgBKgEjAS8BKgEoAeAA4gDGAMgAxgDiAPgA4ADyAOIA4AD4ANcA9QDzANkA9QDXAB4BFwEjASoBHgEjAdEAtwC5ANMA0QC5APMA9QAgARsB8wAgAQ0B6wDtAAcB6wANATIBKwEHAQ0BMgEHARUB7gAOAfAA7gAVAe4A8ADUANYA1ADwAOEA9wDfAN8A9wDxABcBHgEAAQIBAAEeAQIB5gAAAegA5gACAeYA6ADMAM4AzADoALQAsgDMAM4AtADMAP0ADwH3APcADwEJAcUArQDHAKsArQDFAMsAyQCxAMkArwCxAFEBTgFLAUYBSwFOAUsBRgEtAS0BRgEmAQ0B7QAUARQB7QDvANUA7wDTAO8A7QDTANUA0wC7ALkAuwDTAAQBCgHyAPgA8gAKARMBBAEMAQoBBAETAQAB/gAXAf4AEAEXAdIA0ADsAOoA7ADQALEAswDLAM0AywCzAOcA5QDLAM0A5wDLAP8A5QABAecAAQHlAOcABQEBAekABQHnAOkA5wDNAM8A6QDNALYAtADOAO8AGwEUAUIBRwEhASEBRwEnAdcA1QC9AEkBQQFGAdoAwADYANgAwAC+ACIBGQEWARMBEAEKARoBEAETATYBLAElATEBNgElAR0BAQEkAQUBJAEBASoBLwExAS8BNAExARkBDwEWAU4BSQFGAeoA6AAGAQYB6AACAbsAvQDVAOgA6gDOANAAtgDOAPMAGwHvAAIBJQEGAdAAzgDqAB4BJQECAbkBuwGYAZgBuwGfAbwBoAG+Ab4BoAGiAboBuAGSAZkBugGSAW8BdAGZAZIBbwGZAd0B5wHfAd8B5wHlAWgBbAFtAWcBbAFoAWwBZgFrAWcBZgFsAcwBzgH6Ac4B+AH6AZgBbgGRAXMBbgGYAWQBXwGGAYYBXwF/AbkBtwHTAdEB0wG3Ac0B9wHPAc8B9wH1AfoB/AHMAcoBzAH8AaoBlwGwAbABlwGeAa4BrAGAAXkBgAGsAdwB3gHqAd4B6AHqAWABWwFZAVYBWQFbAY4BlwGFAYUBlwGQAVgBVAFXAVUBVAFYAVoBXwFXAVQBWgFXAV8BeAF/AVoBeAFfAasBrQF/AXgBqwF/Aa0ByQHLAasByQGtAckB+QHLAfsB+QHJAeoB7AHcAdoB3AHsAcABwgHcAdoBwAHcAcIBpgGoAcABpgHCAeUB4wHhAd8B5QHhAacBqQGPAakBlgGPAdUB1wG7Ab0BuwHXAccBxQHhAd8B4QHFAa8BxwG1AcUBxwGvAaMBnQG1Aa8BtQGdAZ0BowGaAZMBnQGaAcEBvwHbAdkB2wG/AesB6QHbAdkB6wHbAe0B6wHZAdcB7QHZAb8BvQHZAdcB2QG9AaEBvwGlAb0BvwGhAaUBgQGhAYgBgQGlAYcBZQGLAYsBZQFqAdQBugHWAboBvAHWAX0BfgF3AXYBfQF3AYkBggF3AX4BiQF3AYIBpgGiAYkBpgGCAVkBXgFgAV4BZQFgAWEBXAFpAVwBZAFpAYwBlgGTAZMBlgGdAY0BgwGMAYQBgwGNAXUBcQFwAXYBcQF1AZgBnwFzAZ8BegFzAWkBZAGKAYoBZAGGAYoBhgGzAYYBsQGzAZsBkwGaAZQBkwGbAZsBnAGVAZQBmwGVAaABewGiAaIBewGCAagBkAGqAZABlwGqAcIBqAHEAaoBxAGoAdABsgG0Ac4BsgHQAfYB+AHQAc4B0AH4AZwBngGVAaQBngGcAZQBlQGNAY0BlQGOAZkBvAG6AaABvAGZAXQBewGgAZkBdAGgAYABsgGuAYcBsgGAAWABhwGAAWUBhwFgAdAB0gH2AfQB9gHSAdABtAHSAbQBuAHSAbQBiwG4AbgBiwGSAW8BkgFqAWoBkgGLAd0BwwHBAdsB3QHBAekB5wHdAdsB6QHdAdcB7wHtAdUB7wHXAacBwwGpAcEBwwGnAZ4BpAG2AbABngG2AcgBsAG2AcYBsAHIAd0B3wHDAcUBwwHfAcYByAHiAeABxgHiAeIB5gHgAeQB5gHiAWcBaAFiAWIBaAFjAWcBYgFmAWYBYgFhAWYBYQFuAWkBbgFhAYUBjQGOAYQBjQGFAXYBdwFyAXEBdgFyAYIBewFyAXcBggFyAZUBlwGOAZ4BlwGVAW4BaQGRAZEBaQGKAcIBxAHeAdwBwgHeAdgBvAG+AdYBvAHYAdgB8AHWAe4B8AHYAeABxAHGAd4BxAHgAa4BsgHMAcwBsgHOAbMBtwGKAYoBtwGRAcYBqgGwAcQBqgHGAbcBswHRAdEBswHPAc8B9QHRAfUB8wHRAbMBsQHPAc0BzwGxAdUBuwG5AdMB1QG5AXIBewFtAW0BewF0AWMBagFeAWoBZQFeAcsB9wHNAfkB9wHLAVgBVwFdAV0BVwFcAXUBcAGBAXABegGBAY8BlgGDAYMBlgGMAZABfgGFAYkBfgGQAfIB9AHUAdIB1AH0AbgBugHUAdIBuAHUAXwBjwGDAYgBjwF8AdEB8wHTAfMB8QHTAXQBbwFoAW0BdAFoAaUBwQGnAVgBXQFZAa0BsQF/AX8BsQGGAVkBXQFeAWwBcQFtAWYBcwFrAW4BcwFmAcsBzQGtAc0BsQGtAdMB8QHVAfEB7wHVAW0BcQFyAWIBYwFdAV0BYwFeAW8BagFjAWgBbwFjAVcBXwFcAV8BZAFcAXMBegFrAdgB2gHuAewB7gHaAdgBvgHaAb4BwAHaAb4BogHAAcABogGmAWsBegFwAWwBawFxAXEBawFwAWIBXQFhAYsBtAGHAbQBsgGHAX0BdgF8AXwBdgF1Ad4B4AHoAeYB6AHgAYEBiAF1AXUBiAF8AZEBuQGYAbcBuQGRAdQB1gHyAdYB8AHyAWEBXQFcAakBrwGWAZ0BlgGvAcMBxQGpAakBxQGvAawBrgHKAcoBrgHMAZQBjQGTAZMBjQGMAYEBegGhAaEBegGfAbsBvQGfAVUBWAFWAVYBWAFZAZ8BvQGhAX4BhAGFAVsBYAF5AXkBYAGAAb8BwQGlAaYBiQGoAaUBpwGIAY8BiAGnAX0BhAF+AYQBfAGDAYkBkAGoAX0BfAGEAQMC/QECAv4B/QEDAgACBQICAv0BAAICAj8COAI9AjoCOAI/AkECQAI8AjsCQQI8Aj4COQJAAjwCQAI5AjcCOQI+AjUCOQI3AhMCGwIUAhoCGwITAhsCHQIeAhoCHQIbAgwCFAINAhMCFAIMAgMCDQIEAgwCDQIDAgoCBgIEAg0CCgIEAiQCLAIlAisCLAIkAh0CJQIeAiQCJQIdAicCIAIeAiUCJwIeAjMCLgIsAjUCLgIzAjwCOQI1AjMCPAI1AiQCIwIqAisCJAIqAiMCHQIcAiQCHQIjAjECKwIqAjICKwIxAjsCMQI6AjICMQI7AjQCOAI6AjECNAI6AgcCBQIAAgkCBQIHAiYCIQIoAh8CIQImAjQCLwI2Ai0CLwI0Aj0COAI2AjQCNgI4AgQCBgIBAv8BBAIBAhgCIgIWAiACIgIYAgoCDwIIAhECDwIKAgECBgIIAgoCCAIGAhkCEwISAhoCEwIZAh0CGQIcAhoCGQIdAhkCHwIcAhcCHwIZAgsCEAISAgkCEAILAgICBQIJAgsCAgIJAkECOgI/AjsCOgJBAikCLgIwAicCLgIpAiICJwIpAiACJwIiAhgCEQIUAhsCGAIUAh4CIAIbAhgCGwIgAisCMwIsAjICMwIrAjMCOwI8AjICOwIzAiMCLQIqAiYCLQIjAhwCHwImAiMCHAImAhUCEAIOAhcCEAIVAiECFwIVAh8CFwIhAv8BAwIEAv4BAwL/AQwCCwISAhMCDAISAgsCAwICAgwCAwILAjACNQI3Ai4CNQIwAg0CEQIKAhQCEQINAiwCLgIlAicCJQIuAjECLQI0AioCLQIxAg4CCQIHAhACCQIOAi8CLQIoAiYCKAItAg8CEQIWAhgCFgIRAhICEAIXAhkCEgIXAg=="],"749":[[1,0.915,0.082],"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KgA2ACoALQA2ABkAHgAXABAAGQAXADoASABAAFEATwA/ACAALQAqAB0AIAAqACYAMwAtACAAJgAtADEAOgAzACYAMQAzADgAIgAvABsALwAiAE4AOABKAC8ASgA4AE8ASwA5ADAAOQBLADkAMAAjABwAIwAwACMAHAAaABMAGgAcAA0AJAAUACQAKwAUACoALgAhAEoALwBGACsARgAvAE4AUAA+ADgATgA+ADIAOwBDAEkAQwA7AEMASQBTAFUAUwBJAEgATABAAA4AFQAlACwAJQAVABUAHAAsADAALAAcACMAKQA5AD8AOQApACIAGQAbABIAGwAZABAAFwAWAA8AEAAWAAAAAwACAAwABwAFAAIABQAHABYAHQAYAB0AIQAYAAYACwAEAAEABgAEAAgACgAFAAMACAAFABMADAAKAAUACgAMAD8AQwBRAFMAUQBDABIACQALAAQACwAJAE0ASQBBADsAQQBJAEEAOwA9ADQAPQA7AD0ANAA3AC4ANwA0ABYAGAARAA8AFgARAB8AGgAYABEAGAAaADMAOgA8ADoAQAA8AC0AMwA2AAEABAADAAAAAQADABkAIgAeACIAKAAeAAsAFAASABsAEgAUAAMABAAIAAQACQAIADcALgAqADUANwAqAEgAVABMAEIAUgBIAFIAVABIADEAQgA6ACkAIwAfABoAHwAjABwAFQATAAwAEwAVABUADgAMAAcADAAOAA0AFAALAAYADQALAC8AGwArABQAKwAbADgAPgAoACIAOAAoAAkAEgAQABYAFwAdAD4AQgAxACgAPgAxAFAAUgBCAD4AUABCADIAKQAnACkAMgA/AEMAPwAyAFcAVQBNAEkATQBVACEALgAnADQAJwAuACcANAAyADsAMgA0AFQAVgBMAEIASAA6AB4AKAAmACgAMQAmAB8AJwApACcAHwAhABgAIQAfAAoAEQATAAoADwARABcAIAAdAAkAEAAPAAgACQAPABkAEAASABoAEwARAB4AJgAgAAgADwAKABcAHgAgAGAAaQBkAGkAbwBkAI4AigCMAI8AjgCMAHYAfgB6AG0AdgB6AKAAlQChAFwAYwBhAGUAYQBjAIwAigCLAIoAhQCLAI0AjACJAGgAZgByAHMAcgBmAGYAZwBxAHMAZgBxAJwAkACSAJ0AnACSAJYAlAB9AHkAfQCUAGQAbwBtAG8AdgBtAI8AjACNAJUAkwChAJEAmwCSAJsAnQCSAHEAdACCAHQAhACCAHQAegCEAIkAhAB6AHoAfgCJAI0AiQB+AHgAfABvAGkAeABvAJAAjgCPAJIAkACPAGsAdABxAGcAawBxAG0AegB0AGsAbQB0AH0AeQBwAGoAcAB5AGgAcgBsAHUAbAByAGwAdQBuAHsAbgB1AHgAkwB8AJMAlQB8AKAAmACfAJYAmACgAJgAlgCBAH0AgQCWAGEAZQBqAHAAagBlAIoAewCFAHsAdQCFAFkAXgBYAF0AWABeAIQAhgCCAIsAhgCEAIkAiwCEAIwAiwCJAI4AfwCKAH8AewCKAJEAjwCNAJIAjwCRAJYAoAChAJQAlgChAJwAmgCQAJoAiACQAFgAXwBaAF0AXwBYAGIAZABrAGQAbQBrAF4AYgBnAGIAawBnAGMAXABfAFoAXwBcAIUAgwCGAIsAhQCGAFsAYgBeAFkAWwBeAFsAYABiAGAAZABiAH4AhwCNAJEAjQCHAIcAmQCRAJsAkQCZAJsAmQCeAJ0AmwCeAJ4AnACdAJoAnACeAF8AXQBoAGYAaABdAIgAfwCOAJAAiACOAJ8AlwCgAJcAlQCgAHwAlQCAAJUAlwCAAHUAcgCDAIUAdQCDAHIAcwCDAIYAgwBzAHMAcQCCAIYAcwCCAJ8AmACaAJ4AnwCaAJoAmACIAIEAiACYAIgAgQB/AHcAfwCBAH8AdwB7AG4AewB3AHwAgAB2AG8AfAB2AF0AXgBnAIEAfQB3AHAAdwB9AHcAcABuAGUAbgBwAG4AZQBsAGMAbABlAGwAYwBoAJ4AmQCfAJkAlwCfAIAAlwCHAJcAmQCHAHYAgAB+AIAAhwB+AF8AaABjAGYAXQBnALIAtADBAMUAvQDEAK4AtACwAMkAxgDHAMYAvgDHAMAAsgDBALMAtQCxAK8AsQC1ALQAsgCwALUAtwCvAK0ArwC3ALwAugCoAKYAvACoAMQAugC8AMUAxAC8AL0AuwDEAL4AvACmAKQAvgCmALoAuACqAKgAugCqAMYAxQC+AMUAvAC+AMMAuADEALgAugDEAKcAqQC9ALsAvQCpALkAuwCrAKkAqwC7AL0AvwCnAKUApwC/AL8AowClAMgAowC/AL4ApACiAMcAvgCiAMEAwgC1AMIAtwC1AMEAtADCALQAtgDCAKwAtgCuALYAtACuAMgAvwDGAMkAyADGAL8AvQDFAMYAvwDFAMEAtQCzAMAAwQCzALsAuQDEAMMAxAC5AKsArQC5ALcAuQCtAMIAwwC3AMMAuQC3AMIAtgDDALYAuADDAKoAuACsALgAtgCsAMsA1ADOANQA1gDOAPMA9gDsAOoA7AD2APYA6ADqAPcA6AD2APUA8gDrANEA0ADOAM4A0ADNAMoAywDNAMsAzgDNAMoA0wDLAMwAzwDVANcA1QDPAMoAzADTANUA0wDMAMoAzQDMAM0AzwDMANMA1ADLANMA2gDUANoA2wDUANoA4QDbAPMA9AD2APYA9AD3AOEA4gDbAOAA3gDZANcA2QDeAN4A3ADXANUA1wDcANwA2gDVANMA1QDaANsA3QDWANQA2wDWAN0A3wDYANYA3QDYAOEA6ADiAOgA6QDiAPcA9QDoAPUA6QDoAPIA9QD0APQA9QD3AO8A8gDxAPEA8gD0APIA7wDrAM4A1gDRANYA2ADRAPAA8QDzAPMA8QD0AM8A0gDXANkA1wDSANIAzwDQAM0A0ADPAN4A4ADlAOcA5QDgAOQA6wDmAOsA7QDmAOIA6QDkAOkA6wDkAOEA4wDoAOoA6ADjAOMA5QDqAOwA6gDlAOUA5wDsAO4A7ADnANsA4gDdAOIA5ADdANoA3ADhAOMA4QDcANwA3gDjAPAA7ADuAPMA7ADwAOQA5gDfAN0A5ADfAOUA4wDeAOkA9QDrAO8A7QDrAA=="],"753":[[1,0.557,0.089],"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AE0AWgBPAFYASQBWAE8AMQAgAC0AIAAaAC0AagBlAGMAbgBlAGoAFQAlAA4ALwAlABUAHwATAA0ADQATAAcAEwAfACoAMwAqAB8AGAAJABMAKgAYABMAKgAmABgANwAmACoAMwAfACgAOwAzACgAOwBDADMASgBDADsAEQAfAA0AKAAfABEAQAAxAC0ARgAxAEAARgBAAFMAVQBGAFMAPwBSAEAAUwBAAFIAGQAsABoALQAaACwACgAIAAQAFwAIAAoADgAXAAoAJQAXAA4AVwBZAE4AZABZAFcAOwAuAEEAKAAuADsAYABYAFEAUQBYAEcATwA+AEkASQA+ADoAJwA6ACsAPgArADoAOgAnADIAJwAeADIAUgBbAFMAUwBbAFwAZwBcAGYAWwBmAFwAMAAmADcATgBFAEMAaABpAHEAdABxAGkAVABKAEEAOwBBAEoAMQBBAC4ARgBBADEARgBVAFQAQQBGAFQAYgBoAF0APAA0ACMAIwA0ABwAMAAdABYAPgBPAD8AUgA/AE8APwAsAD4AKwA+ACwAGQArACwAagBjAGAAYwBYAGAAZwBwAGkAawBxAHUAbABrAHUAUABfAEwAYQBfAFAAbgByAG8AcwBvAHIAbgBmAGUAbwBmAG4AYQBZAGQAUAA9AEgAWwBSAFoATwBaAFIAPQA1AEgARQAwADcANwBDAEUAaQBoAGIAFAArABkAWQBIAE4ATgBIAEUAawBhAGQAdABpAHAANQAdADAAswCjAKUAqwC7AK0AqgCaAJgAwQCvAL8AtwCzAKUAnQCNAI8AnwCBAJkAmQCBAIYAmwCGAI0ArACqAJgArQCZAKsArQCfAJkArwCfAK0AywDJANMA1wDLANMAnACaAKgAtgDGAMoAewCGAHkArgCsAJ4AmACeAKwAwAC+AK4AmwCNAJ0AxgDUAMoAiACLAKUApQCLAKcAfQCKAJAAigCXAJAAzgDMAMAAvgDAAMwApQCjAIgAhACIAKMAjACUAI4AjgCUAJUA1QDLANcAxwDLANUAsADAAK4AwgDAALAAtACwAKYAoACmALAAyADCALQAtADCALAArAC6AKoAvgC6AKwArgC+AKwApACWAKIAlgCTAKIAtQCnALEAsQCnAKEAqgCoAJoAuwCrALkAuQCrAKkAhgCCAI0AewCCAIYAeQCGAIEA0QDDAM8AwwDBAM8AlgCkAJcApACmAJcAqwCbAKkAqQCbAJ0AvwCvAK0AmQCGAJsAkACXAKAAoACXAKYAoACeAJAAkACeAJIAkQCSAJgAmACSAJ4AmACaAJEAkQCaAJQAlQCUAJwAnACUAJoAggCJAI0AiwCIAH8AfAB/AIgAeAB5AH4AvwCtALsAmQCbAKsAeAB+AH8A0gDQAMgAzgDAAMIAhwCWAIoAlgCXAIoAkACSAH0AsgDGALYAygDUANYAeQB9AIAAigB9AH8AeAB/AH0AewCFAIIAhQB5AIAAewB5AIUAiQCMAI4AggCMAIkAtgCkALIApACiALIAlgCHAJMAgwCTAIcAggCFAIwAegCDAHwAfACDAIcAegB8AIQAfACIAIQAygDIALYAtgDIALQAswC3AMcAywDHALcAeAB9AHkAfQCSAIAA1gDSAMoA0gDIAMoAqgC4AKgAwwC1ALEA0ADOAMIAyQC1AMMArwDBALEAwgDIANAAwwCxAMEAoQCfAK8AsQChAK8AtQDJALcAiwB/AH4AfgB5AIEAywC3AMkApQCnALUAuAC6ALwAxAC8ALoAtwClALUAugC4AKoA0wDJANEAzADEAL4AiQCPAI0AxAC6AL4A0QDJAMMAfgChAIsArgCeAKAAsACuAKAAfACHAH8AgACSAIUAkQCUAIwAhQCRAIwAvwC7AMUAzQC/AMUAhQCSAJEAoQB+AJ8AnwB+AIEAzwDBAM0AtgC0AKQAigB/AIcApwCLAKEAxQC7AL0AzQDBAL8AtACmAKQAvQC7ALkATAE2AUoBNQFKATYBUwFMAUoBWAFTAUoBWgFYAUoBXAFYAVoBNgE0ASsBKwEgASoBKgEgAR4BNgErATUBKwEqATUBSAFEATQBRAEyATQBMQEzASYBEgEPAQcBDQEWAQsBAAECAQsBBAEHAQ8BKAEmATMBMwExAUsBSwExAUcBHQEbASgBKAEbASYBKAEzATUBKgEoATUBHgEdASgBKgEeASgBHwEpARwBJwEcASkBKwEpASABIAEpAR8B8QD6APIA+wDyAPoAQAEwAUQBMgFEATABEAEGAQUBEQEGARABGwEdARABEQEQAR0BJwElARwBGgEcASUBMgEwAScBJwEwASUBUgFZAVABVwFQAVkBPgE8AUUBPAE/AUUBPwFGAUUBPQFDAT8BPwFDAUYBOwFCAT0BPQFCAUMBQQE6ATkBOQE6ATgBLgE5ASwBOAEsATkBJQEwASMBIwEwAS4BJQEjARoBGAEaASMBGgEYAQ8BDwEYAQ0BAgEEAQ0BDQEEAQ8B9wD5AAIB+QAEAQIB7QDwAPcA9wDwAPkA5gDcAOsA4QDrANwA3gDhANsA2wDhANwA3gDbAOIA2wDdAOIA7gDxAN0A4gDdAPEA7gD4APEA+gDxAPgABQH6AAMBAwH6APgAEAEFAQ4BDgEFAQMBGwEQARkBGQEQAQ4BJgEbASQBJAEbARkBMQEmAS8BLwEmASQBMQEvAUcBRwEvAT4BPgFFAUcBRwFFAVABRgFSAUUBRQFSAVABQwFPAUYBRgFPAVIBTwFDAU0BQgFNAUMBSQFBAUABQAFBATkBMAFAAS4BOQEuAUABNwE8AT4BNwEvAS0BPgEvATcBLQEkASIBLwEkAS0BIgEZARcBJAEZASIBFwEOAQwBGQEOARcBDAEDAQEBDgEDAQwBAQH4APYAAwH4AAEB+ADuAPYA6gD2AO4A3QDaAO4A6gDuANoA2ADdANsA2gDdANgA2ADbANwA2QDYANwA3ADmANkA3wDZAOYA9QDtAPcA6QDtAPUA9wAAAfUAAgEAAfcACwECAQ0BCQEGAREBFAEJAREBGAEWAQ0BIQEYASMBFgEYASEBIQEuASwBIwEuASEBCgETAQgBFQETAQoBFQEfARMBIAEfARUB/wAIAf0ACgEIAf8A/wD9APQA9ADkAP8A9ADvAOQA5wDkAO8AKwE0ASkBRAFIAU4BUQFOAUgBSAFMAVEBTAFTAVEBWwFWAVUBVQFWAVQBWwFcAVYBWQFWAVwBWgFXAVwBVwFZAVwBSgFLAVoBVwFaAUsB5QDhAOAA3gDgAOEA3gDiAOAA4ADiAOMA4wDyAOgA6ADkAOMA4ADjAOQA5wDlAOQA5QDgAOQA8wD0APwA/AD0AP0A8wDwAOwA7ADwAOsA5gDrAO0A7QDrAPAA3wDmAOkA6QDmAO0ABgH7AAUBBQH7APoARwFQAUsBVwFLAVABUgFPAVkBVgFZAU8BVgFPAVQBTQFUAU8BSwFKATMBNQEzAUoBNAEyASkBKQEyAScBCAEHAf0A/QAHAfwARAFOAUkBQAFEAUkBDwEcARoBEgEcAQ8B/AAEAfkABwEEAfwA+QDzAPwA8ADzAPkA5QDrAOEA7ADrAOUA8QDjAOIA8gDjAPEAFAEKAQkBFQEKARQBFQEUAR4BIAEVAR4BEQEdARQBHgEUAR0B+wAGAf4ACQH+AAYB/gDyAPsA6ADyAP4A5ADoAP8A/wDoAP4ACgH/AAkB/wD+AAkBEgEHAQgBEwESAQgBEwEcARIBHwEcARMBNgFIATQBTAFIATYBWAFcAVsBVQFYAVsBOgFBATsBOwFBAUIBTQFCAUkBQQFJAUIBVAFNAU4BTgFNAUkBVQFUAVEBUQFUAU4BUQFTAVUBUwFYAVUB7wDsAOcA7ADlAOcA7ADvAPMA8wDvAPQAXQFeAWABpAGXAaIBdAFuAXEBbgFrAXEBfwF9AYUBlwGRAaIBigGBAZ4BoAGKAZ4BkwGOAZEBkwGXAZsBlwGcAZsBmwGcAacBpwGcAaYBnQGaAZQBlwGTAZEBlgGNAXoBjQF0AXoBigGOAYYBkQGOAYoBmAGQAZoBmAGSAZABkgGJAZABiwGCAYUBggF/AYUBegGCAZYBgwGFAX0BhQGDAYkBgwGHAYkBhgGAAYEBnwGWAYIBZQF7AWcBeAF2AXIBcAFyAXYBbQFnAXsBbgF0AXwBkwGPAY4BiAGOAY8BoAGRAYoBogGRAaABpgGcAaQBlwGkAZwBqAGbAacBYAFeAWIBigGGAYEBngGBAZUBlQGBAXkBlQF5AYwBeQFzAYwBqgGdAagBqAGdAZkBoQGfAYsBnwGCAYsBZAFjAWcBZQFnAWMBeQGAAXgBgQGAAXkBowGhAZIBiwGSAaEBXgFfAWEBXQFfAV4BYwFkAWEBXwFjAWEBmQGbAagBZgFoAXwBfAFoAW4BjQF8AXQBbAFnAW0BZAFnAWwBggF6AX8BegF3AX8BkgGFAYkBiwGFAZIBegF0AXcBdAFxAXcBnQGpAZoBqgGpAZ0BmgGlAZgBqQGlAZoBlAGQAYkBhwGUAYkBlAGaAZABlAGIAY8BhwGIAZQBlAGPAZkBnQGUAZkBkwGbAZkBjwGTAZkBdgFvAXABdQFvAXYBdQF2AX4BfQF1AX4BeAF+AXYBgAF+AXgBagFyAXABbAFyAWoBYQFkAWwBagFhAWwBbwF3AXEBZgFiAWgBYAFiAWYBhAGOAYgBhgGOAYQBjAFzAXsBewFzAW0BfgGAAYQBhgGEAYABaQFqAXABbwFpAXABagFeAWEBYgFrAWgBaAFrAW4BaQFrAV4BXgFrAWIBbwFxAWkBaQFxAWsBfQF/AXUBdQF/AXcBdQF3AW8BfgGEAX0BeAFyAXMBeQF4AXMBbQFyAWwBcwFyAW0BowGSAZgBpQGjAZgBaQFeAWoBgwGIAYcBhAGIAYMBgwF9AYQB"],"760":[[0.846,1,0.197],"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AFAASABAAEAASAA6AHYAdQBtAHgAdQB2AG0AZwBrAHYAbQBrAEAAOgAsADoAKgAsABkAFwAtABcAKwAtACEAHwA2ADEANgAfAAgABQAhACEABQAfAFEAQQBJADwASQBBAGkAUwBkAGQAUwBMAFMANgBMAEwANgAxAFQAOAA+AFsAVAA+AFsAawBUAHAAawBbAFoAbwBzAFUAbwBaACUAEgATACIAEgAlAD4AIgAlADgAIgA+ACQANQA7ABwANQAkADkAPwAjACMAPwAnAB0AJgA3AD0ANwAmACYAHQAQAB0ACQAQAHIAXQBsAFYAbABdAFcAXABxAHQAcQBcAFwAVwA9AFcANwA9AHwAgQB/AHkAfAB/AH8AgQB+AHoAfwB+AH4AdAByAHoAfgByAHIAdABdAFwAXQB0AA4AHgAMAAwAHgAaAB4AMAAaADAALgAaAEUASgBOAEoATwBOAFkAUQBOAFEASQBOAGAAWQBPAE4ATwBZAHUAbgBqAGoAbgBoAHoAcgB3AHIAbAB3AH8AegB4AHcAeAB6AH4AgQB9AIEAgAB9AEsARgAwAC4AMABGAGMAXgBLAEsAXgBGAEYAQAAuAEAALAAuABoALgAYAC4ALAAYAEIASABEAEQASABNAGAATwBYAFgATwBNAFgATQBQAE0ASABQAG0AZgBnAGMAZwBmAH8AeAB5AHkAeAB2AHkAdgBwAHYAawBwAHwAcwB7AHMAbwB7AAwAGgAKAAoAGgAYACgAKgAyADoAMgAqAFsAPgBaAD4AOwBaAAoAGAAHABYABwAYAAQABwAWABUABAAWACQAOwAlACUAOwA+AGUAYgBgAGAAYgBZAGUAYABhAGEAYABYAFAAXgBYAFgAXgBhAF4AUABGAEYAUABAAB8AAwAbAAUAAwAfADAANABLAFIASwA0AA4AIAAeABEAIAAOAF8ATABHAGQATABfAGQAXwBiAGgAZABiADsANQBVAFoAOwBVAA8ABgAcACQADwAcAF4AYwBhAGYAYQBjAFQAZwBSAGsAZwBUAAMAAgAbABsAAgAZADgAIAAiADQAIAA4ABsAGQAvAC0ALwAZAA8AJAATABMAJAAlAEEALQA8AC0AKwA8AEcALwBBAC8ALQBBAF8ARwBRAFEARwBBAAsACAAjACEAIwAIACEAOQAjADYAOQAhAGIAXwBZAF8AUQBZAHwAgACBAHsAgAB8AG0AagBmAHUAagBtAE0ASgBEAE8ASgBNAH0AdAB+AHEAdAB9AGgAaQBkAG4AaQBoAEUASQBDAE4ASQBFAA0AJwAQACYAEAAnAD8APQAnACcAPQAmAF0AXAA/AFwAPQA/ALYAkwCtAJMAhQCtAMgA3ADKAMoA3ADuANcA1QDDAMEAwwDVAMEArADDAKcArADBAJwAvAChAKEAvAC+ANAA6ADSANIA6ADmAKMAngCfAKQAowCfAKYAqwCkAJ8ApgCkALAAxAC0ALQAxADGANgA4ADaANoA4ADeANYA5ADiANQA5ADWAPwA+gDiAOQA/ADiAP4A/ADkAOYA/gDkANQA5gDkANIA5gDUANIA1ADAAL4A0gDAAKYAvgDAAKEAvgCmAKEApgCfAJoAoQCfAJ4AlQCaAJ8AngCaAJsAngCgAJUAngCbAKAAogCbAKcAogCgAL8ApwDBAKIApwC/ANUA0wDBAL8AwQDTAOcA1QDlANMA1QDnAOUA9QDnAPMA9QDlAKwAsQDDAMMAsQDFANcA2QDjAOMA2QDhAM4A0AC8ALoAzgC8ALoAnACYALwAnAC6ALsAuQCZAJcAmQC5AM0AzwDtAO0AzwDrAJAAjgCSAIsAjgCQAJIAnQCZAJAAkgCZAJkAnQC7AL0AuwCdAL0A0QDPALsAvQDPAOsA0QDpAM8A0QDrAOkA+wDrAPgA+wDpAO0AAAHvAP0AAAHtAO8AzQDtAMsAzQDvALkAywC3AM0AywC5ALkAlACXALcAlAC5AI0AlACJAJcAlACNAIkAhwCKAI0AiQCKAIoAiACMAIcAiACKAKUAqgCsAKoAsQCsAI0AkACXAJAAmQCXALgAygDMALYAygC4AMwA7gDsAMoA7gDMAKkAqACkAKQAqACjAIoAjACLAI8AiwCMAIgAhQCTAIMAhQCIAIcAggCDAIgAhwCDAKsAsACpAKQAqwCpAJoAnAChAJEAnACaAJUAjgCRAJoAlQCRALIAsAC0AKkAsACyAK8AqQCyAKgAqQCvAI0AiwCQAIoAiwCNAIQAggCHAIkAhACHAMoAtgDIAK0AyAC2ALgAzAC6AMwAzgC6ALoAmAC4ALgAmACWANwA9gDuAO4A9gD/AAIB6gADAQMB6gDsAMwA7ADOAOoAzgDsAN0AywDvAMkAywDdAAAB+QDvAN0A7wD5AOsA/QDtAPsA/QDrAK4AhgCUALcArgCUALcAyQCuAMsAyQC3ALsAzwDNALkAuwDNALwA0AC+AL4A0ADSAMIA1gDEANYA2ADEAKsAwgCwAMQAsADCAOgAAQHmAOYAAQH+AOIA+gDgAPoA9wDgANYA4gDYAOAA2ADiAOEA2wDfANkA2wDhAN8A8QDhAPAA8QDfAMUAtQDHALEAtQDFANsA2QDHAMUAxwDZAN4A9wD0AOAA9wDeAMYA2ADaAMQA2ADGAOkA0wDnANEA0wDpAOcA+ADpAPUA+ADnAOEA8QDyAOMA4QDyAL0AogC/AJ0AogC9ANMA0QC/AL0AvwDRAMUA2QDXAMMAxQDXALUAsQCzALMAsQCqAKgArwCqAKoArwCzAJIAmwCdAKIAnQCbAJsAkgCVAJIAjgCVAIwAkwCWAIgAkwCMAJYAkwC2ALgAlgC2AMAA1ADCANQA1gDCAKYAwACrAKsAwADCAIsAjwCOAJEAjgCPAI8AmACRAJgAnACRAO4A/wDsAAMB7AD/AOUA4wDzAPIA8wDjAM4A6gDQAOgA0ADqAAEB6AACAQIB6ADqAKUAqACqAJQAhgCJAJYAmACPAIwAlgCPAKAAowClAKwApwClAKUApwCgANUA1wDlAOUA1wDjAKMAqAClAJ4AowCgAIkAhgCEACUBLwEnASUBJwEbAREBJQEbARsBDAERAQcBEQEMAQcBDAEKAQUBBwEKATMBJwEvAU4BWAFNATwBTgE7ATsBTgFNATEBPAEvAS8BPAE7ASYBMQElASUBMQEvASUBEQEmARIBJgERAREBBwESAQgBEgEHAQcBBQEIAQYBCAEFAQQBBgEFAVcBTQFYAXoBewF5AXABegF5AXMBegFwAWIBcwFwAWEBYgFwAVcBYgFhAVgBYgFXAV8BVQFXAWEBXwFXAU0BVQFLAVcBVQFNAUsBPQFNATsBTQE9ATsBPQEzAS8BOwEzAVIBUAFaAVwBUgFaAUgBRAFGAUIBRAFIATgBMgE6AS4BMgE4AR4BIAEkASoBJAEgAQoBCQEFAQQBBQEJAQYBCQELAQQBCQEGAQsBDQEIAQYBCwEIARIBDQEcAQgBDQESARwBKAEmARIBHAEmATEBKAE0ASYBKAExATQBPgE8ATEBNAE8ATwBPgFMAU4BPAFMAUwBVgFOAVgBTgFWAVgBVgFgAWIBWAFgAWABbAFiAXMBYgFsAXMBbAF2AXoBcwF2AXYBeAF6AXsBegF4AXkBeAF1AXsBeAF5AXUBawFwAXkBdQFwAWEBawFfAXABawFhAVsBUQFdAVMBXQFRAUkBUQFHAVMBUQFJAUcBQQFJAT8BSQFBAT8BQQE3ATUBPwE3ATcBLQE1ASsBNQEtASsBLQEjASEBKwEjASMBHQEhARMBIQEdARMBHQEWAQ8BEwEWARYBFQEPAQ4BDwEVARABFQEXAQ4BFQEQARcBHgEUARABFwEUASIBHgEkARQBHgEiASQBLgEsASIBJAEsATYBLgE4ASwBLgE2ATgBQgFAATYBOAFAAUoBQgFIAUABQgFKAUgBUgFUAUoBSAFUAV4BUgFcAVQBUgFeAVwBZgFeAWgBXgFmAWgBZgFvAXIBaAFvAW8BdAFyAXcBcgF0AXEBdAFuAXcBdAFxAW4BZQFnAXEBbgFnAWcBZQFbAV0BZwFbAV0BUwFVAV8BXQFVAUsBUwFJAVUBUwFLAUkBPwFLAT0BSwE/AT0BPwE1ATMBPQE1ATUBKwEzAScBMwErAScBKwEhARsBJwEhASEBEwEbAQwBGwETAQwBEwEPAQoBDAEPAQ8BDgEKAQkBCgEOAQkBEAELAQ4BEAEJARABFAENAQsBEAENARwBFAEiAQ0BFAEcASIBLAEoARwBIgEoATQBLAE2ASgBLAE0ATYBQAE+ATQBNgE+AUwBQAFKAT4BQAFMAUoBVAFMAVYBTAFUAWABVAFeAVYBVAFgAV4BaAFgAWwBYAFoAWwBaAFyAXYBbAFyAXIBdwF4AXYBcgF4AXUBdwFxAXgBdwF1AXEBZwFrAXUBcQFrAV8BZwFdAWsBZwFfARcBGgEeARoBIAEeAR0BHwEZARYBHQEZARUBFgEYARkBGAEWASMBLQEpAS0BMAEpASkBHwEjASMBHwEdATcBQQE5AUEBQwE5AS0BNwEwATkBMAE3AVEBTwFHAUcBTwFFAUEBRwFDAUUBQwFHARcBGAEaARUBGAEXAVsBZQFZAWUBYwFZAVsBWQFRAVkBTwFRAWkBYwFlAW4BaQFlAW4BbQFpAXQBbQFuAWoBbQFvAXQBbwFtAWYBZAFqAW8BZgFqAVoBZAFcAWYBXAFkAUYBUAFIAVIBSAFQAToBRAFCATgBOgFCASoBMgEuASQBKgEuAaQBrgGiAa4BrQGiAbUBrQG3Aa0BrgG3AbcBvwG1Ab8BvQG1AcoBxgG/Ab0BvwHGAccByQHQAcUByQHHAbMBvAG+AbQBswG+AaEBqQGqAaMBoQGqAZEBmgGXAY4BkQGXAcIBvAG5AcUBvAHCAc0ByQHFAcIBzQHFAcMBzQHCAc4BzQHDAbMBqQGnAbEBswGnAdQBzwHKAcoBzwHGAc8B1AHRAdEB1AHWAdgB0wHWAdYB0wHRAdIB0wHXAdMB2AHXAYMBiAGFAYgBigGFAdcB1QHSAdUB0AHSAYcBhgGCAYIBhgF/AdUBzAHQAdABzAHHAcwBwAHHAcABvgHHAb4BwAG0AbQBwAG2AawBqgG2AbYBqgG0AaUBowGsAaoBrAGjAZUBlwGlAaUBlwGjAYQBiQGHAYIBhAGHAYwBjgGVAZcBlQGOAYEBhQGMAYwBhQGOAX4BgwGBAYUBgQGDAXwBfwF+AX4BfwGDAYIBfwF9AX8BfAF9AYMBhgGIAX8BhgGDAX0BgAGCAYABhAGCAYABiwGEAYQBiwGNAdEByAHPAcsByAHRAdMBzgHLAdEB0wHLAYsBlAGNAZQBlgGNAZQBpAGWAZYBpAGiAc0BzgHTAdIBzQHTAdAByQHNAdIB0AHNAYcBiQGSAZIBiQGQAZkBoAGbAZsBoAGeAbABpgGvAaYBqwGvAcQBwQG7AbgBuwHBAY8BkwGGAYgBhgGTAZgBnQGcAZwBnQGfAbIBsQGoAacBqAGxAboBwwG5AbkBwwHCAZEBjgGKAYUBigGOAZcBmgGjAaMBmgGhAbMBtAGpAaoBqQG0AccBvgHFAb4BvAHFAbkBvAGxAbMBsQG8AbEBugG5AbIBugGxAaEBnAGfAZoBnAGhAacBqQGfAaEBnwGpAZ0BpwGfAagBpwGdAZEBigGTAYgBkwGKAZwBmgGTAZEBkwGaAY8BnAGTAZgBnAGPAcMBuAHBAboBuAHDAcsBzgHBAcMBwQHOAcQByAHLAcEBxAHLAbABqAGmAbIBqAGwAbgBsgGwAboBsgG4AbABuwG4Aa8BuwGwAZ0BmwGeAZgBmwGdAaYBqAGeAZ0BngGoAZ4BqwGmAaABqwGeAZIBhgGHAY8BhgGSAZsBjwGSAZgBjwGbAZIBmQGbAZABmQGSAZYBmQGQAZABiQGNAY0BiQGEAaIBrQGgAa0BqwGgAZYBogGZAaABmQGiAY0BlgGQAcQBuwG9AcYBxAG9Ac8ByAHGAcQBxgHIAbUBqwGtAa8BqwG1Ab0BuwGvAbUBvQGvAQ=="],"764":[[1,0.495,0.105],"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A9Eue4qsCQPRLpuKsfMD0Rdsg3wAA9EXroOB/gPSImyFkAED0iKshZX8A9IziqD6fAPnKIuX+mwD5x1yhpcCA+cepoaZ+wPnDYeSBGgD5xdyhX0AA+cXqISB/gPnDZ2UErwD5yR/jbsQA+ckmYzB6wPnEHSGbgED5xCnhXf+A+gOd5MVPAPoDqSRJ9kD6AyVlAJ9A/wVhZdJDwP8FZuOY/oD/BWYmRG5A/0ZfZFtAwP9GZyJgf4D/R1+i44BA/0dm4qr9gP9FYuZBmID/RWVmxK6A/0fhYu8EAP9IJOOxOgD/iGMk+28A/8dj/ubfgP/GZL2U38DLgAZADMADQAfAAsAGwApADgARABCAEsASQBQAFIAQwA8AEUAPAA+AEUATABTAEoAUwBRAEoALQAkADEAJAAvADEAOwA+ADcAPAA3AD4AIgArACQAJAArAC8ANwAyADsANgA7ADIAFgAaABwAHAAaACgAMgA3ABoAMgAaABgALQAyABgAGAAUAC0AJAAtABQAFAASACQAIgAkABIAIgASACAADgAgABIAIAAOAB4ADAAeAA4ADAAKAB4AEAAYABYAQgBJAEsAPQA6AEQAQgBEADoAOAApAD0ALAAwACcAHwAsACcAHwAPACEAJwALAB8ASABGAEEASgBDAEwATABDAEUAAwAFAA0ABwATAA8ABQAHAA8AKgAjACsAIQAjACoAVQBTAFIATwBYAE0AVgBNAFgAWgBUAFMAVABRAFMASwBMAEQASQBCAEcAIAAqACIAKgArACIABAAOAAYABgAOABIAEQAXABkAHQApABsAFwAdABsANgAzADsAOAA7ADMAJQAvACsAIwAlACsAPQA+ADgAOwA4AD4AMQAvACUAAgAMAAQADgAEAAwAHgAsACAAKgAgACwARABFAD0ATgBQAEkARwBOAEkAQgA6AEAAOgA9ACkAMwAbADgAHgAmACwAJgAwACwAGQAbADMAJQAVAC4AGQAuABUAIwATACUAFQAlABMADwATACEAIQATACMADQAPAB8AAQADAAsADQALAAMACQAVAAcAFQATAAcAAAAKAAIADAACAAoACAAGABQABgASABQAQwBKAEEANgAyAC0ASgBIAEEASgBRAEgACQARABUAGQAVABEAHQA1ACkANQA6ACkAUQBPAEgATwBRAFgAWABRAFQAUABZAFIACAAUABAAGAAQABQAHAAoADQANAAoADkANQBAADoAWQBVAFIASwBJAFIAGwAZABcAMQAuADYAPwBBAEYANgAuADMAQQA5AEMAPABDADkANAA5AD8AQQA/ADkARgBIAE0ATQBIAE8AOQAoADwAKgAsACEAHwAhACwADwANAAUANwA8ACgAQABHAEIANwAoABoAVwBZAE4ATABFAEQARQA+AD0AJgAeAAoALgAxACUASwBSAFMATABLAFMAMQA2AC0AGgAWABgAUABOAFkAWgBTAFUAwgC/AMsApQCcAJsAhQCEAHgAhAB3AHgApAClAJsAuADDAMEAvwDCALYAdwB7AHEAdABrAGYAcQB0AGYAZwBiAGoArQClAKQAsACtALkAuQCtALYAuQC2AMIAggBvAH4AbAB+AG8AyADLAL8AagBjAG8AugDDALgAqACxAKYArwCmALEAqACqALEApwCwAKkAxADGAL0AuwDEAL0AqQCyAKsAagBiAGMAYgBdAGMAXgBjAF0AqQCrAKIAoACpAKIAlQCOAIwAgQCMAI4AdACBAHYAewCBAHQAXwBkAGkAkwCgAJcAngCgAJMAoACiAJkAlwCgAJkAdQCCAIkAbwB1AGoAagB1AHMAcgBnAHMAZwBqAHMAwQDKAL4AbABvAGMAtwC2AK4AtgCtAK4AywDNAMIAwgDNAMQAxADNAMYAzQDPAMYAewB0AHEAdwBxAG4AeAB3AG4AzADFAM4AwADJAL8AyQDIAL8AwwDFAMwAwQDMAMoArgCtAKQAvwC2ALcAwAC/ALcAdgCKAIMAcABrAHYAawB0AHYAbgBxAGUAcQBmAGUAawBwAGQAbQBkAHAAbQBwAH8AgwB/AHAAtQCsALgAwwC8AMUAugC8AMMAswCxAKoAYQBgAGYAZgBgAGUAYABhAFsAXABbAGEAtACrALIAvAC6ALMAsQCzALoAsQC6AK8AeABuAHkAZQBnAHIAbgBlAHIAZwBgAGIAZQBgAGcAYgBbAF0AYABbAGIAaQBkAG0AuACvALoAaQBtAH0AfwB9AG0AdgCBAIoAgQCOAIoAaAB8AGwAfgBsAHwAdQCJAIAAgACJAI0AYwBeAGwAaABsAF4AegBzAIAAcwB1AIAAiACMAHsAgQB7AIwAbgByAHkAhQB4AIYAhgB4AHkAkACFAJEAkQCFAIYAkACRAJsAmwCRAJoAmwCaAKQApACaAKMArgCkAKwApACjAKwAtwCuALUAtQCuAKwAwAC3AL4AtwC1AL4AyQDAAMcAwAC+AMcAngCTAI8AnACeAI8AkwCIAIQAjwCTAIQAcAB2AIMAuACsAK8AwwDMAMEAmACWAJQAiwCUAJYAiwCWAJIAhwCLAJIAkgCGAIcAkQCGAJIAmgCRAJ0AkgCdAJEAkgCWAJ8AnQCSAJ8AnwCYAKEAlgCYAJ8AxwC+AMoAvQC0ALsAsgC7ALQAsgC5ALsAsAC5ALIAbwCCAHUAmQCVAJcAjACXAJUAjACTAJcAiACTAIwAjwCEAIUAlACLAI0AnwChAKgAqAChAKoAhwB6AIsAgACLAHoApgCdAKgAnQCfAKgAqQCwALIAkACPAIUAmwCcAJAAjwCQAJwArQCwAKUApwCeAJwApQCnAJwAiAB7AHcAcgBzAHoAeQByAHoAhwB5AHoAhgB5AIcAmgCdAKYAowCaAKYAowCmAK8ArACjAK8AvgC1AMEAuADBALUAsACnAKUAgACNAIsApwCpAKAAhACIAHcAngCnAKAAawBhAGYAZABhAGsAXwBcAGQAYQBkAFwAuQDCALsAwgDEALsA+ADzAPQA8wDxAPQA7QDrAOcA6QDnAOsA4QDnAOMA4wDnAOkA2ADhAN8A4QDjAN8A0QDSANAA1gDSANEA1wDSANYA3gDXANYA3QDeANYA5gDeAN0A5QDmAN0A7wDwAOUA5gDlAPAA9gDwAO8A9wDwAPYA+QD3APYA4QDmAOcA3gDmAOEA5wDmAO0A8ADtAOYA9wD0AO0A8AD3AO0A+QD4APQA9wD5APQA+QD1APgA9gD1APkA9gDuAPUA7wDuAPYA7gDlAOgA7wDlAO4A6ADlAOIA3QDiAOUA2QDiAN0A1gDZAN0A2QDRANQA1gDRANkA1ADQANMA0QDQANQA0wDQANUA0gDVANAA1QDSANgA1wDYANIA3gDhANgA1wDeANgA4ADZANsA1ADbANkA7gDsAPIA9QDuAPIA9ADxAO0A1ADTANsA2wDTANoA4ADkAOIA2QDgAOIA5ADqAOgA4gDkAOgA6gDsAOgA7gDoAOwA9QDyAPMA+AD1APMA1QDYANwA3wDcANgA8QDrAO0A3ADaANMA1QDcANMADAERAQMBFgERARkBEwH9ABEBDAEZAREB/wADAREBCAEQASEBCAEHARABEAEgASEB/wARAf0AHQETARYB+gD9AAsBCwEdARUBCwH8APoAFQH8AAsBCAEPAQcBIQEfAQgBCAEfAQ8BEwELAf0A+wD8ABUBDgH7ABUBCwETAR0BEwERARYBFAEXARIBAAH+ABIB/gD7ABQBFAH7AA4BDgEYARQBGAEXARQBGQEMARsBCQEbAQwBCQEDAQUBDAEDAQkBFAESAf4AFwEaARIBDQESARoBDQEEARIBAAESAQQBGgEKAQ0BHAEKARoBCgEEAQ0BBgEEAQoBFQEeAQ4BHgEYAQ4BAgEGAQoBEAECAQoBEAEKARwBIAEQARwBHwEbAQkBDwEfAQkBCQEFAQEBDwEJAQEBHgEVAR0BAQEHAQ8BAgEQAQcBFwEYASMBIwEYAR4BHAEaASIBIgEaASMBIQEgASIBIAEcASIBGwEfASIBIQEiAR8BIwEZASIBIwEaARcBIwEeAR0BFgEjAR0BGQEjARYBGwEiARkB"],"775":[[1,0.649,0.319],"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AM4AxQDLAMIAzgDLAMUAwgDAALkAywDAAMIAuQCzAKgAwACzALkAagBbAFkATQBZAFsAgQB1AG4AbgB1AGUAmgCKAIUAewCFAIoAsQCnAJgAmACnAI0AqACmAJkAswCmAKgAmQCMAIQApgCMAJkAhABTAEsAjABTAIQASwBTACsAJwArAFMAUQBHAEUARQBHAD8AJwAQACsADQAQACcAEAANAAgACQAQAAgACQAIABYAFQAWAAgAFgAVACgALAAWACgALABUAEwAKABUACwATABUAIUAjQCFAFQAhQCNAJoApwCaAI0AmgCnAKkAtACpAKcAtAC6AKkAwQC6ALQAwwC6AMEAzADDAMEAoACRAI4AmwCgAI4AkQClAJYAoAClAJEAlgCfAJAApQCfAJYAkACcAI8AnwCcAJAAjwCTAIcAnACTAI8AhwCJAHoAkwCJAIcAjwCHAH4AfgCHAHgARAAyAEIAMgAwAEIAegB2AGsAiQB2AHoAawBmAFoAdgBmAGsAPgA8AFoATgBaADwAWgBCAD4AZgBCAFoAPgAwACoAQgAwAD4AlQCCAIkAggB2AIkAcQBpAGIAYgBpAFYAFAAbACoAMAAUACoAGwAUAA8AHQAbAA8ASwArAEoANABKACsAHQAPABwAGgAcAA8AvgCwALMAsACmALMAHAAaACkALwApABoABAABABkAGQABAAoAKQAvAD0AQQA9AC8AxgDFAL0AvQDFALwAPQBBAFkAZQBZAEEAWQBlAGoAdQBqAGUAagB1AHkAiAB5AHUAegBrAG0AXABtAGsAXgBSAFAASABQAFIAiACGAHkAkgCGAIgAjgCGAJIAmwCOAJIA2ADUANMA2QDUANgA2QDWANQA2wDWANkA1gDaANUA2wDaANYAPgAqADwAJgA8ACoAOgAkADgAJAAiADgARgA6AEAAQAA6ADgA1QDXANIA2gDXANUAVwAtAFMALQAnAFMAlwBXAIwAjABXAFMAbwBEAGYAZgBEAEIAhABLAHwAfABLAEoA0gDJAMsAywDJAMAAqwCiAJwAnACiAJMAwgC5ALgAuAC5AK0AqACZAJ4AiwCeAJkABwADAA0ADQADAAgADgAPABMAEwAPABQACQALABAACwASABAA0gDQAMkA1wDQANIAyQDHAL4A0ADHAMkAIAAeAB0AHQAeABsAtQCwAL4AxwC1AL4AlgCQAIMAgwCQAH8AYwBnAHIAdAByAGcAowCXALAAtQCjALAA1gDVAM8AzwDVAM4AsgCvAKUApQCvAJ8AaQBeAFYAVgBeAFAAhwB6AHgAeAB6AG0AogCVAJMAkwCVAIkAuQCoAK0ArQCoAJ4AyQC+AMAAwAC+ALMAlwBfAFcAowBfAJcAXwAtAFcANQAtAF8ANQAHAC0ABQAHADUABwAAAAMABQAAAAcAWgBOAGsATgBcAGsAggBvAHYAbwBmAHYAmQCEAIsAfACLAIQAsACXAKYAlwCMAKYABgAMAAMAAAAGAAMANgAuAAwABgA2AAwALgBgAFgANgBgAC4AYACYAFgApACYAGAAUgBGAEgARgBAAEgApACxAJgAtgCxAKQAtgC/ALEAyAC/ALYAyADKAL8A0QDKAMgA0QDTAMoA2ADTANEAgABzAHAAfQCAAHAAgwB0AHMAgACDAHMAdAB/AHIAgwB/AHQAcgB+AHEAfwB+AHIAcQB4AGkAfgB4AHEAaQBtAF4AeABtAGkAXgBcAFIAbQBcAF4ATgBGAFIAXABOAFIARgA8ADoATgA8AEYAJgAkADoAPAAmADoAJgAKACQAHgAKACYAHgAZAAoAIAAZAB4AIAAfABkAEQAZAB8AEQAfACUAIwARACUAIwA7ADkAJQA7ACMAWwBRAE0ATQBRAEUATQBFADsAOwBFADkAMQAvABgAGgAYAC8AKQAlABwAHwAcACUAIQACACMAAgARACMAKwASADQABwANAC0AnQCUAIoAigCUAIEAUQBbAF0AbABdAFsAbABoAF0AdwBoAGwAdwBwAGgAfQBwAHcAuwCuAKoAtwC7AKoAvQCyAK4AuwC9AK4AsgC8AK8AvQC8ALIAbwBKAEQAiwB8AIIAqwCtAKIAuACtAKsAcABzAGEAcwBkAGEAjgCRAH0AkQCAAH0AJAABACIACgABACQAvADCALgAxQDCALwAGAAXADMAEAASACsALQANACcAfABKAG8AewCBAG4AigCBAHsAfABvAIIACwATABIADgATAAsAfwCPAH4AkACPAH8AMQAYADMA8AD7APoAJQEqASkBBgH6AAcBJwEgASgB8QD7APAA+AD7APIA5gDpAOcA7ADnAOkACgECAQgBHAEaARkB6gD0APIA5ADqAPIAIQEoASABFAEMARIBEgEMAQoBBAH4AAIBAgH4APwADwEHAQwBBAEMAQcBFwEPARQBFAEPAQwBFAEiARcBIgElARcBKwEqASgBKAEqAScB3QDcAOIA4gDcAOEA4ADkAPEA8gDxAOQA8QDyAPsA5wDiAOYA4QDmAOIAAgEKAQQBDAEEAQoBAAEIAQIBAgH8AAAB/gAAAfwAHwEaARwBGwEUARIBIgEUARsB/AD4APQA8gD0APgA+wAHAfoAFwElARYBFgElASQBJAElASkB/wD9AAEBAwEBAf0AAQEDAQkBCwEJAQMBCwERAQkBEwERAQsBGQERARMBHAEZARMBHgEaAR8BIQEeAR8B7QDpAOgA5gDoAOkA7wDrAPUA9wDvAPUA/wD3AP0A9QD9APcABQH5APoABgEFAfoA+QDzAPoA8AD6APMA8wDlAPAA3wDwAOUA4wDhANwA3gDjANwAKAEmASkBKwEoASkBIwEWASQBFQEWASMBDgEVAQ0BFgEVAQ4BBQEGAQ0BDgENAQYBBwH7AAQBBAH7APgA9AD2APwA/gD8APYA6gDuAPQA7gD2APQAAwH9APkABQEDAfkAIQEgAR4BHgEgAR0BGwESARgBGAESARABEgEKARABCgEIARABDQETAQsBFQETAQ0BIQEfASYBKAEhASYB4wDeAOUA5QDeAN8A5QDrAOMA6wDoAOMA6ADrAO0A7wDtAOsA6wDzAPUA5QDzAOsAJgEfASMBIwEfARwBIwEkASYBKQEmASQBIgEnASUBJwEqASUBIgEbAScBIAEnARsBIAEbAR0BHQEbARgB5wDsAOoA7gDqAOwA5ADiAOoA6gDiAOcA4gDkAN0A5ADgAN0A8ADfAPEA4ADxAN8A6ADmAOEA4wDoAOEAAwEFAQsBDQELAQUBDgEGAQ8BBwEPAQYBDwEXAQ4BDgEXARYBHAETARUBIwEcARUB/QD1APkA8wD5APUAKgErASkB3wDeAOAA3QDgAN4A3ADdAN4AigF9AYABkwGGAY8BhgGCAY8BaQFhAWABWgFTAVcBVwFTAVABegFuAWkBfwFuAXoBOwE6AUQBSgE7AUQBOgEuAS0BOwEuAToBgQGFAXgBjgGFAYEBkgGOAYsBiwGOAYEBYgFzAWoBewFqAXMBbwFYAWQBdwFvAWQBXQE9AU0BdQGAAX0BkQGKAY0BgAGNAYoBNwFCATUBPwE1AUIBLgEwAS0BMQEwAS4BbgFhAWkBlwGeAZwBNAFBATwBPAFBAUkBSAFkAUABQAFkAVgBOAE9ATIBTQE9ATgBZgFbAVQBcQFbAWYBlQGXAZwBlQGbAZQBnAGbAZUBSwE9AV0BiQF/AXoBjAF/AYkBiAF5AX8BjAGIAX8BhwF8AYgBeQGIAXwBhwGDAXwBdAF8AYMBgwF+AXQBcgF0AX4BdgFnAXIBfgF2AXIBcAFeAWcBdgFwAWcBXgFZAU4BcAFZAV4BQQE5AU4BWQFBAU4BNAE5AUEBLwE5ATQBNAExAS8BNwExATQBMQE1ATABNwE1ATEBcwGCAXsBhgF7AYIBcQF9AXMBggFzAX0BfQFxAXUBdQFxAWYBdQFmAW8BbwFmAV0BbwFdAVgBWAFdAU0BWAFNAUABQAFNATgBNQFAATABMAFAATgBkwGdAZYBmgGdAZMBlwGdAZ4BlgGdAZcBXAFjAXIBcgFnAVwBZwFVAVwBPgFOATMBlAGZAZABmwGZAZQBkAGSAYsBmQGSAZABOQEzAU4BXgFMAVUBgQF4AXYBcAF2AXgBeAFtAWUBhQFtAXgBZQFSAUkBbQFSAWUBRQE8AUkBUgFFAUkBPAFFAUcBQgE8AUcBegF7AYkBhgGJAXsBOQEsATMBLwEsATkBPgEzATYBLAE2ATMBNgFDAT4BTAE+AUMBTwFMAUMBVQFMAU8BVQFWAVwBTwFWAVUBYwFcAV8BVgFfAVwBYwFoAWsBXwFoAWMBfAFrAXkBaAF5AWsBhwGIAZQBlQGUAYgBQgFHAT8BRgE/AUcBPwFGAUgBUQFIAUYBSAFRAWQBbAFkAVEBZAFsAXcBhAF3AWwBdwGEAYABjQGAAYQBLQEyAToBXgFOAUwBhgGTAZYBiQGGAZYBegFqAXsBaQFqAXoBaQFiAWoBYAFiAWkBYgFgAVsBVwFbAWABVwFUAVsBUAFUAVcBSwFQAUQBVAFQAUsBRAE6AT0BSwFEAT0BPQE6ATIBMQEuAS8BLQE4ATIBMAE4AS0BNQE/AUABSAFAAT8BkQGPAYoBmAGPAZEBkwGPAZgBmgGTAZgBiQGWAYwBjAGWAZcBTAFOAT4BeAFlAXABcAFlAVkBLwEuASwBVwFgAVoBYAFhAVoBWwFxAWIBcwFiAXEBjwGCAYoBigGCAX0BNwE0AUIBQgE0ATwBRAFQAUoBUAFTAUoBZgFUAV0BXQFUAUsBgAF1AXcBbwF3AXUBiAGMAZUBfwF5AW4BeQFoAW4BYwFrAXQBfAF0AWsBlAGQAYcBhwGQAYMBiwGBAX4BdgF+AYEBOwE2AS4BNgEsAS4BNgE7AUMBOwFKAUMBbgFoAWEBlQGMAZcBZQFJAVkBQQFZAUkBZwFeAVUBTwFKAVMBQwFKAU8BYQFoAV8BWgFWAVMBgwGLAX4BkAGLAYMBdAFyAWMBUwFWAU8BXwFWAVoBYQFfAVoB"],"778":[[0.529,1,0.123],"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AGMAXQBjAC8AUABWAHgAhAB4AFYANwAbABcADwAqABIAKgA3ABIAEgA3ABcAjgCTAIIAkwCGAIIAHQAZAD4AOwA+ABkAXgBhACcAYgAnAGEAXABWAC8AVgAwAC8AUABHAC4AOgAmAEcAngB9AKEAVwAwAFEAPgBDAB0AfQBaAGkASgBpAFoAaQBKAEEABQADABcAEgAXAAMAZgBaAJ4AngBaAH0AjgCCAHkAQwA+AHAAcAA+AGQAPgA7AGQAGwAIABcAFwAIAAUANQA7ABUAGQAVADsAOwA1AGQAZAA1AFQAMwBUADUAcgCOAHkAIgAbAD8APwAbADcAfQBpAHcAoQB9AHcAhABWAFwAhwCEAFwAkABhAF4AnACQAF4AiQBSAIAAWABSAIkAHwBSAFgAFABSAB8AoACAAJsAawBHAFAAeABrAFAARwAmAC4AFgAmADoAOgBHAGsAFgA6AA0AcABkAIIAeQCCAGQAVAByAGQAZAByAHkAPwA3AGYAWgBmADcANwAqAFoAWgAqAEoAFgA5ACYASAAmADkAOQBqAEgAdQBRAGoAagBRAEgAnQCZAH8AUwAUAFkAWQAUAB8AiAB/AFkAWQB/AFMAmgBfAI0AjQBfAGAAhQBdAIEAgQBdAFcAogB2AH4AfgB2AGgAfgBoAFsAWwBoAEsAQgBLAGgAAwAFABMAEwAFABgAZwCfAFsAWwCfAH4AjwB6AIMARABxAD0APAA9AGUAcQBlAD0ACAAcAAUAHAAYAAUANgAVADwAGQA8ABUAPABlADYAVQA0AGUAZQA0ADYAjwBzAHoAIwBAABwAQAA4ABwAHAA4ABgAEAATACsAKwATADgAOAATABgAHQA9ABkAPAAZAD0AXwAnAGAAYwBgACcAXQAvAFcAVwAvADAAUQAuAEgASAAuACYAOQAWAA0AnwCiAH4AcQCDAGUAZQCDAHoAVQBlAHMAcwBlAHoAQABnADgAOABnAFsAOABbACsASwArAFsAnACJAKAAoACJAIAAmgCdAIgAfwCIAJ0AdABwAIYAggCGAHAATgBJAHsAcAB0AEkAewBJAHQAcABJAEMAGgAeAEkAHgBDAEkARAAeABoAfABxAE8AcQBEAE8AMwAxAFQAVAAxAEwALABMADEAVABMAHIAcgBMAG4AkgBvAI8AjwBvAHMAbwBNAHMAcwBNAFUANABVADIALQAyAE0ATQAyAFUADgARADIAEQA0ADIADgAxABEAMwARADEABAAJACgAJAAoAAkAKQAlAAQAJQAJAAQAKQBGACUAIwAlAEAAQAAlAEYAQABGAGcAZwBGAG0AngCXAGYAZgCXAGwARQA/AGwAbAA/AGYAKAAkAEUARQAkAD8AIgA/ACQAKwBLACEAIQBLAEIABgAMACEAIQAMACsAEAArAAwAAAABAAYAAQAMAAYAAAAHAAEACwABAAcABwAgAAsADwALACoAKgALACAAIABBACoASgAqAEEAAgADABAAEAADABMAAgAPAAMADwASAAMACgAjAAgAIwAcAAgACgAIACIAIgAIABsAAQACAAwAAgAQAAwAAQALAAIADwACAAsABAAOAC0AMgAtAA4ABAAsAA4ADgAsADEACQAlAAoAIwAKACUACQAKACQACgAiACQANAARADYANgARABUAMwA1ABEAFQARADUAFABPABoAGgBPAEQAFAAaAE4ASQBOABoARAA9AB4AHQAeAD0AHgAdAEMAkQCOAG4AbgCOAHIAUQAwAC4AgQBXAHUAdQBXAFEAfACWAHEAcQCWAIMAjwCDAJQAgwCWAJQAXwCaAFkAmgCIAFkAnwBnAJgAmABnAG0AWABeAB8AJwAfAF4AewB0AIwAhgCMAHQAkwCVAIYAlQCMAIYAigBjAIUAigBgAGMAjQBgAIoAhQBjAF0AiwBiAGEAkACLAGEALwBiAFwAJwBiAC8AXABiAIcAiwCHAGIAHgIdAgECHQIAAgECAAJcAQECAQJcAV0BXAE9AV0BXQE9AT4BPQEuAT4BPgEuAS8BLgE6AS8BLwE6ATsBOwE6AUsBOgFKAUsBoQEXAqIBogEXAhgCFwIfAhgCGAIfAiACIAIfAi8CHwIuAi8CLwIuAh4CLgIdAh4CHQIZAgAC7AEAAhkCXAEAAnIBcgEAAuwBPQFcAU8BTwFcAXIBTwE8AT0BPAEuAT0BLgE8AToBPwE6ATwBZgFKAT8BPwFKAToBFwKhAfwB/AGhAbAB/AEcAhcCHAIfAhcCLgIfAiECIQIfAhwCGQIdAiECIQIdAi4CHgIBAqABAQJdAaABXQE+AaABPgEvAaABLwE7AaABOwFLAaABSwGiAaABoAGiARgCGAIgAqABIAIvAqABLwIeAqABGQIUAuwB7AEUAt0B7AHdAXIBcgHdAX4BTwFyAVgBcgF+AVgBPAFPAUIBTwFYAUIBPwE8AU4BPAFCAU4BPwFOAWYBZgFOAXEB/AGwAe8BsAGvAe8BHAL8ARoC/AHvARoCHAIaAiECIQIaAhsCIQIbAhkCGQIbAhQCGgKuARsC7wGuARoCrwGuAe8BTgGuAXEBQgGuAU4BWAGuAUIBfgGuAVgB3QGuAX4BFAKuAd0BGwKuARQCcQGuAa8BZgFxAbABsAFxAa8BSgFmAaEBsAGhAWYBSwFKAaIBSgGhAaIBvwA1Ab0AvQA1ASABvQAgAbsAuwAgAS0BOAG+ADABvAAwAb4AOQHAADgBvgA4AcAAwAA5Ab8AvwA5ATUBrACoAK4AqwCoAKwArQCoAKsArwCoAK0ArgCoAK8AFQLLAQYCBgLLAc0BzAFGAcsBywFGAUQBFQIFAssBBQLMAcsB4AGYAfUBmAG7AfUBjwGMAbkBjAGtAbkB2wHxAYwBjAHxAa0BDwLxAfcB9wHxAdsB9wHgAQ8C4AH1AQ8CowCmAKcAUQE4AUcBMAFHATgBQQEtAUABIAFAAS0BNQFQASABIAFQAUABOQFVATUBNQFVAVABVQE5AVEBOAFRATkB/QHDAfMBwwG6AfMBrAG4Ab0BvQG4Ab4B8AGsAfkB+QGsAb0BDgLwARACEALwAfkBEAL9AQ4C/QHzAQ4CagFXAYsBVwFnAYsBYgFjAVQBVAFjAVYBZAGDAVQBVAGDAWIBdwGkAWQBZAGkAYMBpAF3AYsBagGLAXcBzgDPAB8BzwAeAR8BvwHOAf4B/gHOAQkCHwEeAUUBHgFDAUUBwAHPAcEBwQHPAdABwAH/Ac8B/wEKAs8B/wESAgoCEgIWAgoC/gEJAhICEgIJAhYCCQLOAQUCzgHMAQUCRQFDAUYBQwFEAUYB0AHPAcsBzwHNAcsBCgIGAs8BzwEGAs0BFgIVAgoCCgIVAgYCFgIJAhUCCQIFAhUC5wAWARgB5QAWAecApwCxAKoAqgCxALMA6wAaARwB6QAaAesA6gAcARsB6wAcAeoA6AAbARkB6gAbAegA5gAZARcB6AAZAeYA5AAXARUB5gAXAeQAZQJxAnACZAJlAnACZgJwAnICzgFFAcwBzAFFAUYB0AHLAUMBywFEAUMB5AGUAeUB5QGUAZ0BAgLkAQMCAwLkAeUBAwLmAQIC5gHjAQIC5gGbAeMBmwGTAeMBvwC9AK4AvQCsAK4AqwCsALsAuwCsAL0AvgCtALwAvACtAKsAwACvAL4AvgCvAK0AvwCuAMAAwACuAK8AVwJlAmECVgJkAmYCzgAfAdwAWAJmAmgCqgGeATEBMQGeATMBowCnAKQApACnAKoApQC1ALcAXgJsAm0CXAJsAl4CYAJtAm8CXgJtAmACMwGeATYBngGZATYBXQJuAmsCsAD4AP4AWwJrAmoCXQJrAlsCWQJqAmcCpQC3ALkAuQC3APQA9AC3APAAcAJ2AnICcQJ2AnACcwJ2AnECdQJ2AnMCeAJ2AnUCegJ2AngCfAJ2AnoCewJ2AnwCtwC1APAA8AC1AOwAdAJ2AncCcgJ2AnQCwgDNAMwAzADNAMEAwQDNAMMAwwDNAMUApgCyAKcApwCyALEATAH+AEgBSAH+APgAsQFMAYUBSAGFAUwBxgDNAMQAxADNAMIAzADRAMIA2wDRAMwAwQDQAMwA2wDMANAAwwDSAMEA0ADBANIAxQDVAMMA0gDDANUAxwDWAMUA1QDFANYAyQDWAMcA2ADWAMkAywDYAMkA2gDYAMsAygDZAMsAMwE2AfAA8AA2AfQA7AAxAfAAMwHwADEB1wDIANQAxADTAMYA1ADGANMAwgDTAMQAsQDOALMAswDOANwATQJIAkMCUwJIAk0CUQJIAlMCpgCpALIAqQC0ALIAPQJLAj8CPwJLAk8CTwJLAmMCTQFSAawBUgG4AawBRQJLAj0CPQJDAkECPwJDAj0CPwJNAkMCTwJNAj8CTwJTAk0CYwJTAk8CYwJRAlMCVQJRAmMCVQJHAlECRQJHAlUCRQJBAkcCzwDdAB4B1QGIAfsBqwEyAZ8BnwEyATQBowCkAKYApgCkAKkApQC4ALYA6AGNAckBdQGNAegBeQGnAYIBpgGnAXkBnwE0AZoBNwGaATQBsgGEAbcBsAD/APkAhAGSAbYBtwGEAbYBtgGRAbUBpQC6ALgAuAC6APEAugD1APEAtAGIAbMBhwGIAbQBxAHZAcUB2gHZAcQBlwHFAZYBxAHFAZcBlwGWAX8BgAGXAX8BuADxALYA8QDtALYAfAFzAXsBdAFzAXwBfAF7AZEBkgF8AZEBxwG1AcYBtgG1AccBSQH5AE0BTQH5AP8AqAFJAawBrAFJAU0B2gHtAdkB7gHtAdoB2QHIAcUB6QHIAdkBxQHIAZYBjgGWAcgBlgGOAX8BdgF/AY4BfwF2AXMBYAFzAXYBcwFpAXsBYAFpAXMBewGHAZEBaQGHAXsB8QD1ADQBNAH1ADcBMgHtADQBNAHtAPEA4QH6Ae0BDQLtAfoB7QHpAdkBDQLpAe0BsgC0AM8AzwC0AN0AsQCyAM4AsgDPAM4ABAH+AFMBUwH+AEwB/gAEAbAA/wCwAAUBUgFNAQUBBQFNAf8AYQF0AXwBWgF0AWEB9QG7Af0BuwHDAf0BDwL1ARAC9QH9ARACEAL5AQ8CDwL5AfEB+QG9AfEB8QG9Aa0BrQG9AbkBuQG9Ab4BDQIMAugB6QENAugB6QHoAckByAHpAckByAGNAY4ByQGNAcgBjgGNAXUBdgGOAXUBYAF1AV8BdgF1AWABaQFfAWgBYAFfAWkBhwFoAYgBaQFoAYcB1AGzAdUBtAGzAdQB+gHVAfsB1AHVAfoBmQGeAeoBAgLjAQcC4wHqAQcC5AECAusBAgIHAusBlAHkAZ8B5AHrAZ8BnwGaAZQBlAGaAZUBXgFhAYEBXgFaAWEBWQFaAV4BbAFtAVoBWQFsAVoBiQGKAW0BbAGJAW0BiQHRAYoB0gHRAYkB0gH0AdEB9gH0AdIB5wHcAaUB3wHnAaUB0wHfAaUBggGnAaUB0wGlAacBeAGCAaUBbgF4AaUBfQFuAaUBkAF9AaUBnwHrAcAB6wH/AcAB6wEHAv8BBwISAv8B6gH+AQcCBwL+ARIC/gHqAb8BqgG/AeoB2AGmAbIB3gGmAdgBXgF5AWUBgQF5AV4BWQFlAVsBXgFlAVkBWQFbAWsBbAFZAWsBbAGGAYkBawGGAWwB0gGGAcoBiQGGAdIB0gHKAfYB8gH2AcoBCALcAecB8gHcAQgC3wEIAucB+AEIAt8B0wH4Ad8B3gH4AdMBpwHeAdMBpgHeAacBZQGCAXgBeQGCAWUBWwF4AW4BZQF4AVsBfQFbAW4BawFbAX0BkAFrAX0BhgFrAZABygGQAcIBhgGQAcoB8gHCAdwBygHCAfIBCgECAQwB/AACAQoB8gACAfwA9gACAfIABgECAfYADAECAQYBEAEAAQ4BDgEAAfoA+gAAAd4A3gAAAe4A7gAAAQgBCAEAARABEAEKAQwBDgEKARABDgH8AAoB+gD8AA4B+gDyAPwA3gDyAPoA3gD2APIA7gD2AN4A7gAGAfYACAEGAe4ACAEMAQYBQQFAAVYBQAFUAVYBUAFkAUABQAFkAVQBVQF3AVABUAF3AWQBdwFVAWoBUQFqAVUBagFRAVcBRwFXAVEBPAJKAj4CPgJKAk4CTgJKAmICYgJQAlICVAJQAmICVAJGAlACRAJGAlQCRAJAAkYCPAJAAkQCPAJCAkACPgJCAjwCPgJMAkICTgJMAj4CTgJSAkwCYgJSAk4CcAGMAY8BcAFvAWIBYgFvAWMBqQFwAYMBgwFwAWIBpAHWAYMBgwHWAakBpAGLAdYBiwG8AdYBiwFnAbwBZwF6AbwBqAGdAZwBrAGdAagB8AGdAawB5QGdAfABDgLlAfABAwLlAQ4CvAF6AeABegGYAeAB1gG8AfcBvAHgAfcB9wHbAdYB1gHbAakBqQHbAXABcAHbAYwBbwFwAY8B8wHmAQ4CAwIOAuYBowGbAeYB8wGjAeYBbgJ8AnoCbwJtAnwCWwJqAlkCVwJnAmUCqwHAAcEBnwHAAasBbQJsAnsCbAJ5AnsCnAGUAZUBnQGUAZwBaAJ0AmkCaQJ0AncCZgJyAmgCeQJ2AnsCRAJKAjwCVAJKAkQCYgJKAlQCUgJJAkwCTAJJAkICQgJJAkACQAJJAkYCRgJJAlACUAJJAlICEAEMAQgBngGqAeoBkwGZAeoB4wGTAeoB4gASAeMA4wASARQBsQGjAfMBsQGFAaMBUwGxAboBTAGxAVMBugGxAfMB9wADAfMABwEDAfcADQEDAQcBCwEDAQ0B/QADAQsB8wADAf0A3wABAe8A7wABAQkBCQEBAREBEQEBAQ8BDwEBAfsA+wABAd8A3wD3APMA7wD3AN8A7wAHAfcACQEHAe8ACQENAQcBEQENAQkBEQELAQ0BDwELAREBDwH9AAsB+wD9AA8B+wDzAP0A3wDzAPsAIQEkAiICIwEkAiEBIgEiAiMCIQEiAiIBJAEjAiUCIgEjAiQBJgElAicCJAElAiYBKAEnAikCJgEnAigBKwEpAiwCKAEpAisBLAEsAi0CKwEsAiwBKgEtAisCLAEtAioBKQErAioCKgErAikBJwEqAigCKQEqAicBJQEoAiYCJwEoAiUBIwEmAiQC2AELAt4BCwL4Ad4BCwITAvgBEwIIAvgB9gHyARMCEwLyAQgC3AHCAaUBwgGQAaUBJQEmAiMBEwEjASEBHQETASEBEgEhASIBHQEhARIBFAEiASQBEgEiARQBFgEkASYBFAEkARYBFgEmASgBGAEWASgBGAEoASsBGgEYASsBGgErASwBHAEaASwBGwEsASoBHAEsARsBGQEqASkBGwEqARkBFwEpAScBgQFhAYQB2AGyAdcBsgG3AdcBCwLYAQQC2AHXAQQCEwILAhECCwIEAhECEwIRAvYB9gERAvQBGQEpARcBFwEnASUBFQEXASUBFQElASMBEwEVASMBMAJXAmECMgJXAjACMQJhAlYCMAJhAjECMwJWAlgCMQJWAjMCNQJYAloCMwJYAjUCNwJaAlwCNQJaAjcCNwJcAl4COQI3Al4COwJeAmAC+gH7AQ0CDQL7AQwCEQIEAu4BBALiAe4B1wHHAQQCBALHAeIBtwG2AdcB1wG2AccBYQF8AYQBhAF8AZIBOQJeAjsCOgJgAl8CWgFtAXQBbQGAAXQBbQGKAYABigGXAYAB0QHEAYoBigHEAZcB9AHaAdEB0QHaAcQB9AERAtoBEQLuAdoBOwJgAjoCOAJfAl0COgJfAjgCNgJdAlsC+gHhAdQBxgHUAeEB1AHGAbQBtQG0AcYBOAJdAjYCNAJbAlkCNgJbAjQCNAJZAlcCMgI0AlcCJAIyAiICMAIiAjICIgIxAiMCMAIxAiICIwIzAiUCMQIzAiMCJQIzAicCNQInAjMCJwI1AikC7gHiAe0B4gHhAe0BxwHGAeIB4gHGAeEBNwIpAjUCKQI3AiwCOQIsAjcCLAI5Ai0COwItAjkCLQI6AisCgAF/AXQBdAF/AXMBOwI6Ai0CKwI4AioCOgI4AisCKgI4AigCNgIoAjgCKAI2AiYCNAImAjYCJgI0AiQChwG0AZEBkQG0AbUBkgGRAbYBMgIkAjQC0ADhANsA4ADbAOEAgQGEAbIB2wDgANEAeQGBAaYBsgGmAYEB4gDRAOAA0QDjANMA4gDjANEA0wDjANQAXwF1AQwCDAJ1AegBXwEMAmgB+wFoAQwCaAH7AYgB5QDUAOMAPQJBAkUC1ADlANcA5wDXAOUA1wDnANkA6QDZAOcA2QDpANoA6wDaAOkA2gDrANgA6gDYAOsA2ADoANYA6gDoANgA1gDoANUA5gDVAOgAVQJLAkUCYwJLAlUC1QDmANIA5ADSAOYA0gDkANAAQQJIAkcCRwJIAlEC4QDQAOQA4QAVARMB5AAVAeEAQwJIAkEC0QDTAMIA4AATAR0B4QATAeAA4gAdARIB4AAdAeIAxgDUAMgA2QDKANcAyADXAMoA2gDLANkAYQJlAmQCZQJnAnEC5QAUARYB4wAUAeUAZwJzAnECYQJkAlYC6QAYARoB5wAYAekAZwJqAnMCVgJmAlgCWgJoAmkCWAJoAloCXAJpAmwCWgJpAlwCagJ1AnMCawJ4AmoCagJ4AnUCyADNAMYAygDNAMgAywDNAMoAyQDNAMsAxwDNAMkAxQDNAMcAbgJ6AmsCXwJvAm4CYAJvAl8CawJ6AngCZAJwAmYCaAJyAnQCdwJ2AnkCXwJuAl0CbwJ8Am4CWQJnAlcCbQJ7AnwCaQJ3AnkCbAJpAnkC"]};
